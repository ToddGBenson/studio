/* Studio — the page: it holds the session, draws it, and listens.
   Everything it shows is worked out as data elsewhere (stage.ts, panels.ts, chrome.ts) and handed to the components;
   every control's meaning lives in actions.ts; playback in play.ts. What is left here is the part that needs the
   browser: measuring and fitting the layout, drawing, the event listeners, the level meters, the file download
   and start-up. */
import { T, type Midi } from './theory';
import { A } from './audio';
import { D } from './draw';
import { BUSES, SHOP_NAME } from './data';
import { store, clone, DEF, loadState, type AppState, type View, cleanSaved, VIEWS } from './state';
import { createPlayer } from './play';
import { createActions, newSession, regArp, panelCtx, jamUndo, type ActEl, type Actions } from './actions';
import { UI } from './ui/bridge.svelte';
import * as MIDI from './midi';
import * as SH from './shapes';
import * as STG from './stage';
import * as R from './rhythm';
import * as PG from './prog';
import * as PN from './panels';
import * as CH from './chrome';
import * as IM from './improv';
import * as JP from './jamparts';
import * as JB from './jambook';
import * as RD from './reading';
import * as WR from './write';
import * as NB from './notebook';
import * as SG from './songs';
import { sigOf } from './lyrics';
import * as LY from './ui/lyrics/ui.svelte';
import * as SMU from './ui/songmap/sm.svelte';
import { GROOVES } from './data';
import * as SHT from './sheet';
import * as EX from './exercises';
import * as EXV from './exview';
import { helpFor } from './help';

/* ---------------- The page's fixed elements ---------------- */
const find = <E extends Element = HTMLElement>(q: string): E | null => document.querySelector<E>(q);
const $ = (q: string): HTMLElement => {
  const el = find(q);
  if (!el) throw new Error('Studio: missing page element ' + q);
  return el;
};
const isView = (v: string): v is View => (VIEWS as string[]).includes(v);
/** The address of a page: the two halves of the Workshop share one. */
const addrOf = (v: View): string => (v === 'write' || v === 'improvise' ? 'workshop' : v === 'reading' ? 'notation' : v);
/** The page an address names (null: none). "#workshop" is the half of the Workshop last on show; the old addresses of
 *  its halves, "#write" and "#improvise", still open them. The Notation page is the view 'reading', and "#reading" still opens it. */
const viewAt = (h: string): View | null =>
  h === 'workshop' ? (S.shop === 'improvise' ? 'improvise' : 'write') : h === 'notation' ? 'reading' : isView(h) ? h : null;
/** Show the page's own address, without adding a step to the browser's history. */
const settleAddr = (): void => {
  // (the Mix stands in the middle of whatever page is open, and has an address of its own)
  const a = M.page === 'mix' || M.page === 'help' ? M.page : addrOf(S.view);
  if (location.hash.slice(1) !== a) history.replaceState(null, '', '#' + a);
};
/** What the hosting page may offer: saving files, and keeping the settings across a hot reload. */
interface Host {
  use?: (what: string) => Promise<{ save(o: { filename: string; data: Blob }): Promise<void> } | null>;
  hot?: { snapshot?: (f: () => unknown) => void; ready?: (f: (data?: { S?: unknown }) => void) => void; data?: { S?: unknown } };
}
const claude = (window as unknown as { claude?: Host }).claude;

/* ---------------- State ---------------- */
let S: AppState = clone(DEF);
// the session (actions.ts): the settings, the saved lists, and what is open or typed just now
const LISTS = ['shapes', 'arps', 'progs', 'grooves', 'sounds', 'jams', 'sheets'] as const;
const M = newSession(
  S,
  cleanSaved({
    shapes: store.get('shapes', []),
    arps: store.get('arps', []),
    progs: store.get('progs', []),
    grooves: store.get('grooves', []),
    sounds: store.get('sounds', []),
    jams: store.get('jams', []),
    sheets: store.get('sheets', [])
  })
);
M.arps.forEach(regArp);
const save = (): void => store.set('prefs', S);

let toastT = 0;
function toast(msg: string): void {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = window.setTimeout(() => t.classList.remove('show'), 2200);
}

const runKind = (): SH.ShapeKind | null => (S.view === 'scales' ? 'scale' : S.view === 'arpeggios' ? 'arp' : null);
/** The written arpeggio on show on the Arpeggios page (null: a stock one, or another page). */
const sheetOn = (): SHT.SheetOpen | null => (S.view === 'arpeggios' && !M.page ? M.sheet : null);
/** The notes a run plays, in order: a written arpeggio's as they were written, a stock shape's low to high. */
const runSeq = (k: SH.ShapeKind, once?: boolean) => {
  const o = k === 'arp' && S.view === 'arpeggios' ? M.sheet : null;
  return o ? SHT.runNotes(o, STG.sheetPlace(S), S.root, S.rpat, once) : SH.runNotes(S, k, once);
};
// playback (play.ts): it plays and keeps what is sounding now in NOW; the page hands it these ways to show it
const PLAY = createPlayer(A, {
  state: () => S,
  ctx: () => STG.progCtx(S),
  runNotes: (k, once) => runSeq(k as SH.ShapeKind, once),
  runKind,
  render: () => render(),
  renderStage: () => renderStage(),
  paintProg: ci => paintProg(ci),
  toast,
  setNow: ci => UI.setNow(ci),
  live: on => {
    document.body.classList.toggle('live', on);
  },
  meters: () => meters(),
  // the playhead on the custom-rhythm grid, if it is showing
  rhythmHead: (ci, n) => {
    if (find('.crg')) {
      const k = ci + '|' + n;
      document.querySelectorAll<HTMLElement>('.crs .stp').forEach(b => b.classList.toggle('now', b.dataset.k === k));
    }
  },
  grooveHead: step => {
    document.querySelectorAll('.stp.now').forEach(e => e.classList.remove('now'));
    document.querySelectorAll('.stp[data-v$="|' + step + '"]').forEach(e => e.classList.add('now'));
  },
  // the Improvise page's beat marker and its Now and Next cards
  beat: (ci, beat) => {
    impBeat = beat;
    if ((S.view === 'improvise' || S.view === 'jam') && !M.page) UI.setImpBeat(ci, beat);
  },
  // the Reading page's rhythm example: its notes for the player, and its playhead on the staff and the step grid
  readPat: () => {
    if (S.view !== 'reading' || RD.quizOn(S) || RD.topicOf(S) !== 'rhythm') return null;
    return { ...RD.patSteps(RD.patOf(S)), note: S.inst === 'keys' ? 71 : S.inst === 'bass' ? 47 : 59 };
  },
  readHead: () => renderRead(),
  // the Write page: the chord card (or the beat of the motif's grid) being heard, and the instrument under it
  altHead: () => {
    if (S.view === 'write' && !M.page) renderStage();
  },
  // the Exercises page: the exercise on show for the player, and its playhead on the instrument and in the notation
  // the Jam page: the written part on show lights its next note, on the instrument and under it
  jamHead: () => {
    if (S.view === 'jam' && !M.page) {
      renderStage();
      renderImp();
    }
  },
  // the Song map: the song on show, the drum grooves a section can name, and the playhead in the strip and on the map
  song: () => SG.songAt(M.nb.book, S.nb.cur),
  grooves: () => M.grooves,
  songHead: () => {
    renderSession();
    SMU.tick();
  },
  exPlay: () => (S.view === 'exercises' ? EXV.playOf(S) : null),
  exHead: () => {
    if (S.view === 'exercises' && !M.page) renderExHead();
  }
});
const NOW = PLAY.now;

/* ---------------- Drawing ---------------- */
const neck = new D.Neck($('#neck'), (m, s, f) => noteClick(m, s + ':' + f));
const keys = new D.Keys($('#keys'), m => noteClick(m, 'k:' + m));

/** Redraw everything from the settings, and keep them. */
function render(): void {
  save();
  if (NOW.playing === 'prog') {
    PLAY.buildPlan();
    PLAY.warmPlan();
  } // setting changes take effect while playing
  if (NOW.playing === 'run' && NOW.run) {
    const k = runKind(),
      sq = k && k === NOW.run.kind ? runSeq(k, NOW.run.once) : [];
    if (sq.length) {
      NOW.run.seq = sq;
      if (NOW.run.i >= sq.length) NOW.run.i = -1;
    } else PLAY.stopAll();
  }
  const b = document.body;
  b.dataset.view = S.view;
  if (M.page) b.dataset.page = M.page;
  else delete b.dataset.page;
  if (CH.noDrawer(S, M)) b.dataset.nodrawer = '1';
  else delete b.dataset.nodrawer;
  // the trainer always has a question up: a new one when there is none, or its settings changed
  if (S.view === 'reading' && RD.quizOn(S)) RD.ensure(S, M.read, Math.random(), Date.now());
  renderRig();
  renderSession();
  UI.setRoots(CH.roots(S, M));
  renderStage();
  renderMid();
  renderPanel();
  renderDrawer();
  fitNeck();
  renderVpop();
  renderKpop();
  settleAddr();
}
const renderRig = (): void => UI.setRig(CH.rig(S, M));
const PAGE_NAMES: Record<string, string> = {
  chords: 'Chords',
  scales: 'Scales',
  arpeggios: 'Arpeggios',
  progressions: 'Rehearsal',
  improvise: SHOP_NAME,
  reading: 'Notation',
  exercises: 'Exercises',
  write: SHOP_NAME,
  jam: 'Jam',
  notebook: 'Notebook',
  songmap: 'Song map',
  rhythm: 'Drums'
};
/** The middle of the page: the instrument, or in its place the Repertoire or an instrument's Rig page. */
function renderMid(): void {
  const C = panelCtx(M),
    back = PAGE_NAMES[S.view];
  $('#mid').hidden = !M.page;
  if (M.page === 'rig') {
    S.prog.mtab = S.inst;
    UI.setMid({ page: 'rig', rig: PN.rigPage(S, C), setup: CH.rig(S, M), back });
  } else if (M.page === 'repertoire') UI.setMid({ page: 'repertoire', rep: PN.repertoire(S, C), back });
  else if (M.page === 'library') UI.setMid({ page: 'library', lib: { ...PN.prog(S, C, NOW.idx), shown: ['p-lib'] }, back });
  else if (M.page === 'mix') UI.setMid({ page: 'mix', mix: PN.mix(S, C), tempo: S.prog.tempo, back });
  else if (M.page === 'help') UI.setMid({ page: 'help', helpAt: M.helpAt, back });
  else UI.setMid({ page: '' });
}
const renderSession = (): void => UI.setSession(CH.session(S, M, NOW));

/* ---- the Improvise page: its lane and cards above the instrument, the legend under it, the reference panel beside it (worked out in improv.ts) ---- */
// the reference panel stands beside the instrument only where there is room for both
const SIDEQ = matchMedia('(min-width: 1260px) and (min-height: 560px)');
let impBeat = -1, // the beat the band is on within the chord sounding
  impOn = false;
function renderImp(): void {
  const on = (S.view === 'improvise' || S.view === 'jam') && !M.page,
    b = document.body;
  if (!on && !impOn) return;
  impOn = on;
  ['#imptop', '#implegend', '#impref'].forEach(q => ($(q).hidden = !on));
  if (!on) {
    UI.setImp(null);
    delete b.dataset.impref;
    return;
  }
  if (NOW.playing !== 'prog') impBeat = -1;
  const n: IM.ImpNow = {
      playing: NOW.playing === 'prog',
      idx: NOW.idx,
      beat: impBeat,
      lick: M.lick,
      jam: NOW.jam || null,
      undo: jamUndo(M),
      jams: M.jams,
      name: M.jamName,
      grooves: M.grooves,
      note: NOW.jamNote || null,
      routine: S.view === 'jam' && M.routine ? JB.routineAt(M.routine, Date.now()) : null
    },
    r = IM.ref(S, n, SIDEQ.matches);
  b.dataset.impref = r.open ? 'open' : 'shut';
  // the written part of a jam is drawn to the width it has
  const parts = JP.view(S, n, $('#implegend').clientWidth || $('#imptop').clientWidth || 600);
  UI.setImp({ top: IM.top(S, n), legend: { ...IM.legend(S, n), parts }, ref: r });
}
SIDEQ.addEventListener('change', () => {
  if (impOn) render();
});
// the practice routine's clock: once a second while it runs the Jam page shows the time left, and at the end it says so
setInterval(() => {
  if (!M.routine) return;
  if (JB.routineAt(M.routine, Date.now()).done) {
    M.routine = 0;
    toast(`The routine is done: ${JB.ROUTINE_MIN} minutes. Listen back for ideas worth keeping.`);
  }
  renderImp();
}, 1000);

/* ---- the Reading page: the staff, or the trainer's question, above the instrument and a line under it (worked out in reading.ts) ---- */
let readOn = false;
function renderRead(): void {
  const on = S.view === 'reading' && !M.page;
  if (!on && !readOn) return;
  readOn = on;
  ['#readtop', '#readunder'].forEach(q => ($(q).hidden = !on));
  if (!on) {
    UI.setRead(null);
    return;
  }
  // notation is drawn to the width it has, so a narrow screen gets fewer notes to a line and not smaller ones
  const env: RD.ReadEnv = {
    w: $('#readtop').clientWidth || 600,
    step: NOW.playing === 'read' ? NOW.step : -1,
    idx: NOW.playing === 'prog' ? NOW.idx : -1
  };
  UI.setRead({ top: RD.top(S, M.read, env), under: RD.under(S, M.read) });
}
/* ---- the Exercises page: how to practise above the instrument, the exercise written out under it (worked out in exview.ts) ---- */
let exOn = false;
function renderEx(): void {
  const on = S.view === 'exercises' && !M.page;
  if (!on && !exOn) return;
  exOn = on;
  ['#extop', '#exunder'].forEach(q => ($(q).hidden = !on));
  // (the notation is drawn to the width it has, like the Reading page's)
  UI.setEx(on ? EXV.top(S, NOW, $('#exunder').clientWidth || $('#extop').clientWidth || 600, EX.dayOf(Date.now())) : null);
}
/** While an exercise plays: only the dots and the notation are redrawn, to light the note sounding. */
function renderExHead(): void {
  const v = EXV.stage(S, NOW);
  if (v.inst === 'neck') neck.set(v.dots as Parameters<typeof neck.set>[0], offLab());
  if (v.inst === 'keys') keys.set(v.dots as Parameters<typeof keys.set>[0], offLab());
  renderEx();
}
/* ---- the Write page: its tools and tips above the instrument and a line under it (worked out in write.ts) ---- */
let writeOn = false;
function renderWrite(cap = ''): void {
  const on = S.view === 'write' && !M.page;
  if (!on && !writeOn) return;
  writeOn = on;
  $('#writetop').hidden = !on;
  const under = $('#writeunder');
  under.hidden = !on || !cap;
  under.textContent = on ? cap : '';
  UI.setWrite(on ? WR.top(S, M.write, (NOW.playing === 'alt' && NOW.alt) || null, !!M.hist.length) : null);
}
/* ---- the Songwriter's Notebook stands in the middle; its dictionary is loaded the first time the page is opened ---- */
let nbOn = false;
function loadWords(): void {
  M.nb.load = 'loading';
  import('./words')
    .then(
      m => {
        M.nb.dict = NB.parseDict(m.default);
        M.nb.load = 'ready';
      },
      () => {
        M.nb.load = 'failed';
      }
    )
    .then(renderNb);
}
function renderNb(): void {
  const on = S.view === 'notebook' && !M.page;
  if (!on && !nbOn) return;
  nbOn = on;
  $('#nbtop').hidden = !on;
  if (on && M.nb.load === 'idle') loadWords();
  if (on && !M.nb.ideas.length) M.nb.ideas = NB.titleIdeas(M.nb.shape, Math.random);
  // (the three older tools are worked out only while they are on show, under the Board's Tools)
  UI.setNotebook(on ? NB.view(S, M.nb, S.nb.look === 'board') : null);
  if (on) LY.bump();
}
/* ---- the Song map stands in the middle too; it shows the Notebook's song as a timeline, a chart and a list ---- */
let smOn = false;
function renderSm(): void {
  const on = S.view === 'songmap' && !M.page;
  if (!on && !smOn) return;
  smOn = on;
  $('#smtop').hidden = !on;
  UI.setSongMap(on);
  if (on) SMU.bump();
}
SMU.setHost({
  book: () => M.nb.book,
  cur: () => S.nb.cur,
  setCur: i => {
    S.nb.cur = Math.max(0, Math.min(M.nb.book.songs.length - 1, i));
    render();
  },
  prefs: () => S.sm,
  sess: () => ({ key: S.prog.key, mode: S.prog.mode, tempo: S.prog.tempo, items: S.prog.items }),
  inst: () => S.inst,
  progs: () => M.progs.map(p => ({ name: p.name, items: p.items })),
  grooves: () => [...new Set([...GROOVES.map(g => g.name), ...M.grooves.map(g => g.name)])],
  steer: () => PLAY.steer,
  now: () => (NOW.playing === 'song' && NOW.song) || null,
  changed: () => {
    store.set('songs', M.nb.book);
    renderSm();
    if (NOW.playing === 'song') renderSession();
  },
  prefsChanged: () => {
    save();
    renderSm();
  },
  toast: msg => toast(msg),
  play: from => {
    A.init();
    PLAY.playSong(from);
  },
  stop: () => {
    if (NOW.playing === 'song') {
      PLAY.stopAll();
      render();
    }
  },
  act: (name, v) => {
    act(name, v);
    render();
  }
});
/** The chords of a progression by name, each once, for the chords placed over a lyric's words. */
const chordNames = (key: string, items: AppState['prog']['items']): string[] => [
  ...new Set(items.map(it => T.chordName(PG.chordRoot(key as Parameters<typeof PG.chordRoot>[0], it), it.q)))
];
/* the Notebook's lyric views read the songs and the session through this, and say when they changed something */
LY.setHost({
  book: () => M.nb.book,
  dict: () => M.nb.dict,
  prefs: () => S.nb,
  sig: () => sigOf(S.groove.steps),
  chords: () => chordNames(S.prog.key, S.prog.items),
  progs: () => M.progs.map(p => ({ name: p.name, chords: chordNames(p.key, p.items) })),
  changed: () => {
    store.set('songs', M.nb.book);
    renderNb();
  },
  prefsChanged: () => {
    save();
    renderNb();
  },
  toast: msg => toast(msg)
});
/* ---- the session key's pop-over (the circle of fifths) hangs under the key in the session strip ---- */
function renderKpop(): void {
  const el = $('#kpop');
  UI.setKeyPop(RD.keyPop(S, !!M.keyPop, M.keyShow));
  el.hidden = !M.keyPop;
  if (!M.keyPop) return;
  const btn = find('#session .skey'),
    col = $('#col').getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(btn ? btn.getBoundingClientRect().left - col.left : 8, col.width - el.offsetWidth - 8)) + 'px';
  el.style.top = Math.round($('#session').getBoundingClientRect().bottom - col.top + 6) + 'px';
}

/* ---- sharing the window: desktop splits it between the stage (instrument) and the panel below it (sums in chrome.ts) ---- */
const APPQ = matchMedia('(min-width: 900px) and (min-height: 560px)');
function fitNeck(dragPx: number | null = null): void {
  const w = $('#instwrap'),
    b = document.body;
  if (!APPQ.matches) {
    b.style.removeProperty('--nh');
    b.style.removeProperty('--dhpx');
    return;
  }
  // the Repertoire, Library, Mix and Rig pages fill the column; so do the progression's cards when they stand in for the instrument
  if (M.page || CH.progMid(S, M)) {
    b.style.setProperty('--dhpx', '0px');
    return;
  }
  const st = $('.stage'),
    kids = [...st.children].filter(
      x => !['under', 'mid', 'impref'].includes(x.id) && ((x as HTMLElement).offsetParent !== null || x === w)
    ),
    cs = getComputedStyle(st);
  const content = Math.round(
    kids[kids.length - 1].getBoundingClientRect().bottom -
      kids[0].getBoundingClientRect().top +
      parseFloat(cs.paddingTop) +
      parseFloat(cs.paddingBottom)
  );
  const rhythm = S.view === 'rhythm',
    sv = rhythm ? null : w.querySelector<SVGSVGElement>(S.inst === 'keys' ? '#keys svg' : '#neck svg'),
    vb = sv && sv.viewBox.baseVal;
  const r = CH.fit({
    winH: innerHeight,
    bar: $('#dgrip').offsetHeight + $('.dtop').offsetHeight + 1,
    above: $('#session').offsetHeight, // the rail is beside the column, not above it
    content,
    instH: w.offsetHeight,
    natural: vb ? CH.naturalHeight(w.clientWidth, vb.width, vb.height) : 330,
    rhythm,
    frac: CH.drawerFrac(S, innerHeight),
    dragPx
  });
  // no panel at the bottom: the instrument takes what it can use; on Chords and Scales it leaves room for what is under it
  if (CH.noDrawer(S, M)) {
    const room = innerHeight - $('#session').offsetHeight - (content - w.offsetHeight),
      under = CH.underInst(S, M),
      read = S.view === 'reading' || S.view === 'write' || S.view === 'exercises',
      imp = S.view === 'improvise' || S.view === 'jam' || read;
    // (Improvise and Reading: the page scrolls when what is above the instrument leaves too little room, so it stays readable)
    b.style.setProperty(
      '--nh',
      Math.max(
        imp ? 170 : 120,
        Math.min(
          vb ? CH.naturalHeight(w.clientWidth, vb.width, vb.height) : 330,
          under ? 340 : read ? 300 : imp ? 380 : 460,
          room - (under ? Math.round(innerHeight * 0.3) : 0)
        )
      ) + 'px'
    );
    b.style.setProperty('--sessh', $('#session').offsetHeight + 'px');
    b.style.setProperty('--dhpx', '0px');
    return;
  }
  if (r.nh == null) b.style.removeProperty('--nh');
  else b.style.setProperty('--nh', r.nh + 'px');
  b.style.setProperty('--dhpx', r.dh + 'px');
}
// the grip on top of the panel: drag (or the up and down arrow keys) to resize. The panel never folds away.
{
  const g = $('#dgrip');
  let drag: { y: number; off: number; moved: boolean } | null = null;
  const size = (f: number): void => {
    S.dh = Math.min(CH.DH_MAX, Math.max(CH.DH_MIN, f));
    save();
    render();
  };
  g.addEventListener('pointerdown', e => {
    if (!APPQ.matches || e.button) return;
    drag = { y: e.clientY, off: innerHeight - e.clientY - $('#drawer').getBoundingClientRect().height, moved: false };
    g.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging');
    e.preventDefault();
  });
  g.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
    if (!drag.moved) return;
    fitNeck(Math.max(innerHeight * CH.DH_MIN, innerHeight - e.clientY - drag.off));
  });
  const end = (e: PointerEvent): void => {
    if (!drag) return;
    const d = drag;
    drag = null;
    document.body.classList.remove('dragging');
    if (d.moved) size((innerHeight - e.clientY - d.off) / innerHeight);
  };
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation();
    size(CH.drawerFrac(S, innerHeight) + (e.key === 'ArrowUp' ? 0.05 : -0.05));
  });
}
addEventListener('resize', () => {
  if (readOn) renderRead();
  if (exOn) renderEx();
  fitNeck();
});

/* ---- the voicing pop-up hangs under the chord chip it belongs to ---- */
function renderVpop(): void {
  const el = $('#vpop'),
    P = S.prog,
    has = !!P.items[P.sel],
    on = M.vpick && (has || M.vtab === 'build');
  if (!on) {
    M.vpick = false;
    UI.setVpop({ open: false });
    el.hidden = true;
    return;
  }
  const data = PN.chordPop(S, panelCtx(M), M.vtab),
    sig = P.sel + '|' + data.tab,
    same = el.dataset.i === sig;
  M.vtab = data.tab;
  UI.setVpop(data);
  el.hidden = false;
  el.dataset.i = sig;
  if (!same) {
    const sc = el.querySelector('.vscroll');
    if (sc) sc.scrollTop = 0;
  }
  const chip = find(has ? `#session .sc[data-i="${P.sel}"]` : '#session .sc.add'),
    col = $('#col').getBoundingClientRect();
  if (chip) {
    const r = chip.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(r.left - col.left, col.width - el.offsetWidth - 8)) + 'px';
    el.style.top = Math.round($('#session').getBoundingClientRect().bottom - col.top + 6) + 'px';
    if (r.left < col.left || r.right > col.right) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/* ---- the panel under the instrument: a row of tabs for the page, one section showing ---- */
function renderDrawer(): void {
  CH.settleDrawer(S);
  $('#dgrip').setAttribute('aria-valuenow', String(Math.round(CH.drawerFrac(S, innerHeight) * 100)));
  const have = new Set([...$('#panel').querySelectorAll<HTMLElement>('section[data-tab]')].map(x => x.dataset.tab as string));
  let chips = M.page ? [] : CH.panelChips(S, have);
  // the chosen tab is not on this page as it stands (keys have no fretboard positions): show the first one
  if (
    !M.page &&
    S.view !== 'progressions' &&
    chips.length &&
    !chips.some(c => c.on) &&
    !['saved', 'save'].includes(PN.dSel(S, S.view)[0])
  ) {
    PN.dSel(S, S.view).splice(0, 1, chips[0].id);
    renderPanel();
    chips = CH.panelChips(S, have);
  }
  // a tab just chosen starts from its top
  if (M.scrollTo) {
    const el = find(S.view === 'progressions' ? '#' + M.scrollTo : `#panel section[data-tab="${M.scrollTo}"]`);
    M.scrollTo = null;
    if (el)
      requestAnimationFrame(() =>
        el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      );
  }
  UI.setPanel({ chips });
}

/* ---- the stage: instrument, title and transport (worked out in stage.ts) ---- */
/** The name an unlit fret or key shows when pointed at; none in the trainer, where it would give the answer away. */
const offLab = (): ((m: Midi) => string) => (S.view === 'reading' && RD.quizOn(S) ? () => '' : STG.offLab(S));
function show(v: STG.Shown): void {
  $('#neck').hidden = v.inst !== 'neck';
  $('#keys').hidden = v.inst !== 'keys';
  // Progression, with the instrument on show playing chords: the chord cards stand in the middle, in its place
  $('#instwrap').hidden = v.inst === 'none' || CH.progMid(S, M);
  $('#seq').hidden = S.view !== 'rhythm';
  if (v.inst === 'neck') {
    neck.build(SH.tuningOf(S).midi, S.frets, S.lefty, S.inst === 'bass');
    neck.set(v.dots as Parameters<typeof neck.set>[0], offLab());
  }
  if (v.inst === 'keys') {
    keys.build(36, 83);
    keys.set(v.dots as Parameters<typeof keys.set>[0], offLab());
  }
}
/** The instrument for progression chord i (called on its own while playing, so only the dots are redrawn). */
function paintProg(i: number): void {
  show(STG.progShown(S, NOW, i));
}
let headSig = ''; // the last title drawn, so playback only repaints the instrument
function renderStage(): void {
  const o = sheetOn(),
    v = STG.stage(S, NOW, M.lick, M.read, M.write, o),
    sig = JSON.stringify(v.head);
  if (headSig !== sig) {
    UI.setHead(v.head);
    headSig = sig;
  }
  UI.setTransport({ items: v.acts });
  show(v);
  // Chords: the chosen voicing's own diagram stands in the middle, in place of the neck or the keyboard
  const big = $('#vbig'),
    box = S.view === 'chords';
  big.hidden = !box;
  if (box) {
    $('#neck').hidden = true;
    $('#keys').hidden = true;
    big.classList.toggle('kb', S.inst === 'keys');
    const c = PN.chords(S).cards.find(x => x.on);
    big.innerHTML = c
      ? c.html + '<div class="vbl"><b></b><small></small><span></span></div>'
      : '<p class="empty">No voicing with these choices — try another neck region or string set, or turn on inversions.</p>';
    if (c) {
      const t = big.querySelectorAll('.vbl > *');
      t[0].textContent = c.label;
      t[1].textContent = c.small;
      t[2].textContent = S.inst === 'keys' ? 'Keyboard' : SH.tuningOf(S).name + ' tuning';
    }
  }
  if (S.view === 'rhythm') renderSeq();
  neck.overlay(v.overlay);
  const tabs = CH.shopTabs(S, M);
  $('#shoptop').hidden = !tabs;
  UI.setShop(tabs);
  renderImp();
  renderRead();
  renderWrite(v.cap || '');
  renderNb();
  renderSm();
  renderEx();
  // a written arpeggio: its bar stands above the instrument and its notes under it, with the note sounding lit among them
  const run = o && NOW.run && NOW.run.kind === 'arp' ? (NOW.run.seq[NOW.run.i] as SHT.SheetRunNote | undefined) : undefined;
  $('#sheetbar').hidden = $('#sheetunder').hidden = !o;
  UI.setSheet(
    o
      ? SHT.bar(
          o,
          STG.sheetPlace(S),
          S.root,
          M.sheets.some(x => x.id === o.cur.id),
          run && run.at != null ? run.at : -1
        )
      : null
  );
  if (S.view === 'progressions' && NOW.playing) fitNeck();
}
/** Tap a note on the Scales or Arpeggios page: switch it off, or back on; tap a faint note to add it. Elsewhere, or outside the scale: just hear it. */
function noteClick(m: Midi, key: string): void {
  // Reading: the tap is the note to show on the staff, or the answer to the trainer's question
  if (S.view === 'reading') {
    A.init();
    act('rtap', key);
    render();
    return;
  }
  // a written arpeggio: while it is being written the tap is its next note; when it is only on show the tap is just heard
  const o = sheetOn();
  if (o) {
    if (!o.edit) {
      A.play([m], S.inst, { vel: 0.8 });
      return;
    }
    A.init();
    if (act('shttap', key) !== 'norender') render();
    return;
  }
  const kind = runKind(),
    r = kind ? SH.toggleNote(S, kind, m, key) : 'outside';
  if (r !== 'off') A.play([m], S.inst, { vel: 0.8 });
  if (r !== 'outside') render();
}

/* ---- the lower panels (worked out in panels.ts): each is handed its data, or null when its page is not showing ---- */
function renderPanel(): void {
  const C = panelCtx(M);
  const inst = !M.page; // the instrument is in the middle: the panel belongs to its page
  UI.setScales(inst && S.view === 'scales' ? PN.scales(S, C) : null);
  UI.setArps(inst && S.view === 'arpeggios' ? PN.arps(S, C) : null);
  UI.setChords(inst && S.view === 'chords' ? PN.chords(S) : null);
  // the Progression page's cards stand in the middle when the instrument on show plays chords; otherwise they are not shown
  UI.setProg(CH.progMid(S, M) ? { ...PN.prog(S, C, NOW.idx), shown: ['p-prog'] } : null);
  $('#under').hidden = !CH.underInst(S, M);
  if (NOW.playing !== 'prog') document.querySelectorAll('.crs .stp.now').forEach(b => b.classList.remove('now'));
  UI.setDrums(null); // the drums' choices are dropdowns above the step grid now
  // a name box is emptied once its name has been used (the components only redraw a box when its value changes)
  (
    [
      ['#shname', M.shapeName],
      ['#shname2', M.shapeName],
      ['#pname', M.progName],
      ['[data-a=sndname]', M.soundName],
      ['#gname', M.grooveName],
      ['#jname', M.jamName],
      ['#nbtitle', M.nb.typed],
      ['#shtname', M.sheet ? M.sheet.cur.name : '']
    ] as const
  ).forEach(([q, v]) => {
    const el = find<HTMLInputElement>(q);
    if (el && el.value !== v) el.value = v;
  });
}
/** The drum step grid above the panel. */
function renderSeq(): void {
  UI.setSteps(PN.stepGrid(S));
  if (NOW.playing !== 'groove') document.querySelectorAll('#seq .stp.now').forEach(b => b.classList.remove('now'));
}

/* ---------------- Live level meters on the mixer ---------------- */
// (clip-path only repaints the bar, ~30 times a second, and only when it moved: no page layout while playing)
let meterRAF = 0,
  meterT = 0;
const peaks: Record<string, number> = {},
  shown: Record<string, number> = {};
function meters(): void {
  cancelAnimationFrame(meterRAF);
  const setBar = (b: string, v: number): void => {
    const el = find(`.meter[data-bus="${b}"] i`);
    if (!el) return;
    const pct = Math.round(v * 100);
    if (shown[b] === pct && el.dataset.p === String(pct)) return;
    shown[b] = pct;
    el.dataset.p = String(pct);
    el.style.clipPath = `inset(${100 - pct}% 0 0 0)`;
  };
  const tick = (now: number): void => {
    meterRAF = 0;
    if (now - meterT >= 32) {
      meterT = now;
      let mx = 0;
      BUSES.forEach(([b]) => {
        peaks[b] = Math.max(NOW.playing === 'prog' || NOW.playing === 'song' ? A.meter(b) : 0, (peaks[b] || 0) * 0.78);
        mx = Math.max(mx, peaks[b]);
        setBar(b, peaks[b]);
      });
      setBar('master', mx);
      peaks.master = mx;
    }
    if (NOW.playing === 'prog' || NOW.playing === 'song' || peaks.master > 0.01) meterRAF = requestAnimationFrame(tick);
  };
  meterRAF = requestAnimationFrame(tick);
}

/* ---------------- Export: the progression as MIDI files, packed in a .zip (the writing is in midi.ts) ---------------- */
async function exportProg(): Promise<void> {
  const P = S.prog;
  if (!P.items.length) {
    toast('Add some chords first');
    return;
  }
  const base = MIDI.fileSafe(CH.exportName(S));
  PLAY.buildPlan();
  const blob = new Blob([MIDI.zipBytes(MIDI.midiFiles(base, MIDI.progressionMidi(CH.song(S, NOW.plan)))) as BlobPart]),
    filename = base + ' (MIDI).zip';
  try {
    const dl = claude && claude.use ? await claude.use('downloads') : null;
    if (dl) {
      await dl.save({ filename, data: blob });
      toast('Saved — unzip it and drag the .mid files into Ableton');
      return;
    }
    if (claude && claude.use) {
      toast('Downloads aren’t available in this view');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Saved — unzip it and drag the .mid files into Ableton');
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    toast(
      code === 'declined'
        ? 'Export cancelled'
        : code === 'rate_limited'
          ? 'A save is already waiting for you — try again in a moment'
          : 'Couldn’t save the file here'
    );
  }
}

/* ---------------- Actions (actions.ts): these are the ways they reach the page ---------------- */
/** Change a readout in place, keeping the text node a component drew (it updates that same node later). */
const setText = (el: Element | null | undefined, v: string): void => {
  if (!el) return;
  if (el.firstChild && el.firstChild.nodeType === 3) (el.firstChild as Text).data = String(v);
  else el.textContent = v;
};
const asEl = (el: ActEl): HTMLElement => el as unknown as HTMLElement;
let ACTX: Actions; // made in start(), once the saved settings are loaded
function makeActions(): void {
  ACTX = createActions(M, A, PLAY, {
    toast,
    save,
    keep: (key, list) => store.set(key, list),
    exportProg: () => {
      void exportProg();
    },
    go: v => {
      if (location.hash !== '#' + addrOf(v)) location.hash = addrOf(v);
    },
    later: fn => {
      setTimeout(fn, 0);
    },
    clock: () => Date.now(),
    rand: () => Math.random().toString(36).slice(2, 6),
    random: () => Math.random(),
    redrawSteps: renderSeq,
    redrawLibrary: () => {
      const C = panelCtx(M);
      if (M.page === 'library') renderMid();
      else UI.setProg({ library: PN.library(S, C), mine: PN.mine(S, C) });
    },
    clearShapeName: () => {
      const box = find<HTMLInputElement>('#shname');
      if (box) box.value = '';
    },
    // small changes shown at once, without a redraw
    echo: {
      tempo: v => {
        document.querySelectorAll('#ptv, .ptv').forEach(e => setText(e, v));
        renderSession();
      },
      grooveTempo: v => setText(find('#gtv'), v),
      customNote: (part, text) => setText(document.getElementById(part[0] + 'lcnote'), text),
      mix: (el, v) => setText(asEl(el).closest('.strip')?.querySelector('.mv'), v),
      sound: (el, v) => setText(asEl(el).parentNode?.querySelector('b'), v),
      swing: (el, text) => setText(asEl(el).nextElementSibling, text),
      rhythmStep: (el, val, beat) => {
        const b = asEl(el);
        const lv = R.level(val),
          i = +(b.dataset.v || '0|0').split('|')[1];
        b.className = 'stp' + (lv ? ' v' + lv : '') + (beat ? ' beat' : '');
        b.setAttribute(
          'aria-label',
          (b.getAttribute('aria-label') || '').replace(/: \w+$/, ': ' + (lv === 2 ? 'accent' : lv ? 'hit' : 'rest'))
        );
        // its strum arrow, in the row underneath (guitar)
        const d =
          b.parentElement && b.parentElement.parentElement
            ? b.parentElement.parentElement.querySelector<HTMLButtonElement>(`.dir[data-v="${b.dataset.v}"]`)
            : null;
        if (d) {
          d.disabled = !lv;
          d.textContent = lv ? (R.isUp(val, i) ? '↑' : '↓') : '';
        }
      }
    }
  });
}
/** Run an action by name from the keyboard, where there is no control to hand it. */
const act = (name: string, v = ''): ReturnType<Actions['ACT'][string]> => ACTX.ACT[name](v, { dataset: {} });

/* ---------------- Events ---------------- */
const near = (e: Event, q: string): HTMLElement | null => (e.target instanceof Element ? e.target.closest<HTMLElement>(q) : null);
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
// Safari on iPhone and iPad only lets sound start from inside a touch, and stops it again when the page is left:
// wake the sound on every touch that ends on the page, whatever was touched.
document.addEventListener('touchend', () => A.init(), { passive: true });
// a click on anything that names an action (data-a) runs it; then the page redraws
document.addEventListener('click', e => {
  let shut = false;
  if (M.vpick && !near(e, '#vpop,#session .sc')) {
    M.vpick = false;
    shut = true;
  }
  if (M.keyPop && !near(e, '#kpop,#session .skey')) {
    M.keyPop = false;
    shut = true;
  }
  if (near(e, '.vtab'))
    requestAnimationFrame(() => {
      const t = find<HTMLElement>('#vpop .vtab.on');
      if (t) t.focus();
    });
  const el = near(e, '[data-a]'),
    f =
      el && !(el.tagName === 'SELECT' || el.tagName === 'INPUT' || (el as HTMLButtonElement).disabled)
        ? ACTX.ACT[el.dataset.a as string]
        : undefined;
  if (!el || !f) {
    if (shut) {
      renderSession();
      renderVpop();
      renderKpop();
    }
    return;
  }
  if (el.dataset.a === 'psel' && near(e, 'select,button')) return;
  A.init();
  const r = f(el.dataset.v as string, el);
  if (r !== 'norender') render();
});
// dropdowns act when changed; text boxes and sliders as they are typed in or dragged
const onField = (e: Event): void => {
  const el = near(e, '[data-a]') as Field | null;
  if (!el || !/SELECT|INPUT|TEXTAREA/.test(el.tagName)) return;
  const f = ACTX.ACT[el.dataset.a as string];
  if (!f) return;
  if (el.tagName === 'SELECT' && e.type !== 'change') return;
  if ((el.type === 'text' || el.type === 'textarea' || el.type === 'range') && e.type !== 'input') return;
  const live = el.type === 'range';
  const r = f(el.value, el);
  if (r === 'norender') return;
  // typing in the Notebook redraws only the Notebook, so a long lyric stays quick to type
  if (S.view === 'notebook' && e.type === 'input') {
    save();
    renderNb();
    return;
  }
  // the fret-range sliders redraw only the instrument, so dragging stays smooth
  if (live && ['rstart', 'rwidth'].includes(el.dataset.a as string)) {
    if (el.nextElementSibling) el.nextElementSibling.textContent = el.dataset.a === 'rwidth' ? el.value + ' frets' : el.value;
    save();
    renderStage();
  } else render();
};
document.addEventListener('change', onField);
// letting go of a sound slider: hear the result
document.addEventListener('change', e => {
  const el = e.target as HTMLElement;
  if (el.dataset && el.dataset.a === 'sndv') {
    if (NOW.playing === 'prog') PLAY.warmPlan();
    PLAY.hearSound(el.dataset.part as Parameters<typeof PLAY.hearSound>[0]);
  }
});
document.addEventListener('input', onField);
document.addEventListener('keydown', e => {
  const t = e.target as HTMLElement;
  // a note on a staff or a slice of the circle of fifths acts as a button: Enter or Space presses it
  if (
    (e.key === 'Enter' || e.key === ' ') &&
    t.tagName !== 'BUTTON' &&
    t.getAttribute &&
    t.getAttribute('role') === 'button' &&
    t.dataset.a
  ) {
    e.preventDefault();
    t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return;
  }
  if (e.key === 'Escape' && M.keyPop) {
    M.keyPop = false;
    renderSession();
    renderKpop();
    find('#session .skey')?.focus();
    return;
  }
  if (e.key === 'Escape' && M.vpick) {
    const i = S.prog.sel;
    M.vpick = false;
    renderSession();
    renderVpop();
    const c = find(`#session .sc[data-i="${i}"]`);
    if (c) c.focus();
    return;
  }
  if (e.key === 'Escape' && M.page) {
    act('pageclose');
    render();
    return;
  }
  if (e.key === 'Enter' && t.id === 'nbtitle') {
    e.preventDefault();
    act('nbtitleadd');
    render();
    return;
  }
  if (e.key === 'Enter' && t.id === 'shtname') {
    e.preventDefault();
    act('shtsave');
    render();
    return;
  }
  if (e.key === 'Enter' && t.id === 'shname') {
    e.preventDefault();
    const k = runKind();
    if (k) {
      ACTX.saveShape(k);
      render();
    }
    return;
  }
  const tag = (t.tagName || '').toLowerCase();
  if (/input|select|textarea/.test(tag)) return;
  // ?: the guide, at the section about this page (again: back to the page)
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    act('nav', 'help');
    render();
    return;
  }
  // Space: play or stop what the page plays
  if (e.key === ' ' && (S.view === 'progressions' || S.view === 'improvise' || S.view === 'jam' || S.view === 'rhythm')) {
    e.preventDefault();
    A.init();
    if (S.view === 'rhythm') PLAY.playGroove();
    else PLAY.playProg();
    return;
  }
  // (on the Song map Space plays the song, but a button that has the focus keeps its own Space)
  if (e.key === ' ' && S.view === 'songmap' && !M.page && !/^(button|a)$/.test(tag)) {
    e.preventDefault();
    A.init();
    PLAY.playSong();
    return;
  }
  if (e.key === ' ' && S.view === 'exercises' && !M.page) {
    e.preventDefault();
    A.init();
    PLAY.playEx();
    return;
  }
  if (e.key === ' ' && S.view === 'reading' && !RD.quizOn(S) && RD.topicOf(S) === 'rhythm') {
    e.preventDefault();
    A.init();
    PLAY.playRead();
    return;
  }
  const rk = runKind();
  if (e.key === ' ' && rk) {
    e.preventDefault();
    A.init();
    PLAY.playRun(rk);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && (S.view === 'progressions' || S.view === 'write' || (S.view === 'jam' && jamUndo(M)))) {
    e.preventDefault();
    act(S.view === 'write' ? 'wundo' : S.view === 'jam' ? 'jamundo' : 'pundo');
    render();
    return;
  }
  if (e.key === 'Enter' && t.classList && t.classList.contains('pc')) {
    act('psel', t.dataset.v);
    render();
    return;
  }
  // arrows: the next or previous voicing or position
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const d = e.key === 'ArrowRight' ? '1' : '-1';
    if (S.view === 'chords' && S.inst !== 'keys') {
      act('vstep', d);
      render();
    } else if (S.view === 'scales' && S.inst !== 'keys') {
      act('pstep', d);
      render();
    } else if (S.view === 'arpeggios' && S.inst !== 'keys' && !M.sheet) {
      act('astep', d);
      render();
    }
  }
});
// drag & drop progression cards
let dragI = -1;
document.addEventListener('dragstart', e => {
  const c = near(e, '.pc');
  if (!c || !e.dataTransfer) return;
  dragI = +(c.dataset.i as string);
  c.classList.add('drag');
  e.dataTransfer.effectAllowed = 'move';
  try {
    e.dataTransfer.setData('text/plain', String(dragI));
  } catch {
    /* ignore */
  }
});
document.addEventListener('dragover', e => {
  const c = dragI >= 0 ? near(e, '.pc') : null;
  if (c) {
    e.preventDefault();
    document.querySelectorAll('.pc.over').forEach(x => x.classList.remove('over'));
    c.classList.add('over');
  }
});
document.addEventListener('dragend', () => {
  dragI = -1;
  document.querySelectorAll('.pc.drag,.pc.over').forEach(x => x.classList.remove('drag', 'over'));
});
document.addEventListener('drop', e => {
  const c = near(e, '.pc');
  if (!c || dragI < 0) return;
  e.preventDefault();
  const j = +(c.dataset.i as string);
  if (j !== dragI) {
    ACTX.pushHist();
    const [it] = S.prog.items.splice(dragI, 1);
    S.prog.items.splice(j, 0, it);
    S.prog.sel = j;
  }
  dragI = -1;
  render();
});
/* ---- hover (or tab to) a voicing card: the instrument shows that shape until you move away. Nothing is chosen or played. ---- */
{
  let peek: HTMLElement | null = null;
  const end = (): void => {
    if (!peek) return;
    peek = null;
    $('#instwrap').classList.remove('peek');
    renderStage();
  };
  const start = (e: Event): void => {
    const c = near(e, '.vcard');
    if (!c || c === peek || NOW.playing) return;
    const a = c.dataset.a,
      v = c.dataset.v || '';
    if ((a === 'vsel' || a === 'kv') && S.view === 'chords') {
      const kv = S.kv,
        vs = S.vsel;
      if (a === 'vsel') S.vsel = +v;
      else S.kv = v;
      renderStage();
      S.kv = kv;
      S.vsel = vs;
    } else if (a === 'pvset' && S.view === 'progressions') {
      const it = S.prog.items[S.prog.sel];
      if (!it) return;
      const keep = it.vo;
      it.vo = Object.assign({}, keep, { [PG.vKey(STG.progCtx(S))]: v });
      renderStage();
      if (keep) it.vo = keep;
      else delete it.vo;
    } else return;
    peek = c;
    $('#instwrap').classList.add('peek');
  };
  const leave = (e: Event): void => {
    const to = (e as MouseEvent).relatedTarget;
    if (peek && !(to instanceof Node && peek.contains(to))) end();
  };
  document.addEventListener('mouseover', start);
  document.addEventListener('focusin', start);
  document.addEventListener('mouseout', leave);
  document.addEventListener('focusout', leave);
  document.addEventListener(
    'click',
    () => {
      peek = null;
      $('#instwrap').classList.remove('peek');
    },
    true
  );
}
window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1),
    v = viewAt(h);
  if (h === 'mix' || h === 'help') {
    if (M.page !== h) {
      act('nav', h);
      render();
    }
  } else if (v && (v !== S.view || M.page === 'mix' || M.page === 'help')) {
    // (the same way a tap on the rail gets there, so what the page left behind stops playing)
    act('nav', v);
    render();
  }
  settleAddr();
});

/* ---------------- Start ---------------- */
function start(data?: { S?: unknown }): void {
  const saved = (data && data.S) || store.get('prefs', null),
    songs = store.get<unknown>('songs', null);
  M.S = S = loadState(saved);
  // the Notebook's songs have their own key; the first time, the drafts that were kept with the settings are made into songs
  M.nb.book = SG.loadBook(songs, saved && (saved as { nb?: unknown }).nb);
  // (they are written under the new key at once, before the settings are next saved without them)
  const oldNb = saved && (saved as { nb?: { drafts?: unknown } }).nb;
  if (songs === null && oldNb && Array.isArray(oldNb.drafts) && oldNb.drafts.length) store.set('songs', M.nb.book);
  S.nb.cur = Math.min(S.nb.cur, M.nb.book.songs.length - 1);
  if (S.arp === 'udraft' || !T.CH[S.arp]) S.arp = 'm7';
  PLAY.applyMix();
  PLAY.applySound();
  if (!T.CH[S.chord]) S.chord = 'maj7';
  const h = viewAt(location.hash.slice(1));
  if (h) S.view = h;
  if (S.view === 'write' || S.view === 'improvise') S.shop = S.view;
  // the rail's group that holds the page opened shows open: the Notebook's, the Jam's, the Mix's
  if (location.hash === '#mix') M.page = 'mix';
  if (location.hash === '#help') {
    M.helpAt = helpFor(S.view, '');
    M.page = 'help';
  }
  if (S.view === 'notebook' || S.view === 'songmap') M.repOpen = true;
  if (S.view === 'jam' || M.page === 'mix') M.rigOpen = true;
  settleAddr();
  makeActions();
  UI.mount();
  // the help text names the Workshop: its name is kept in one place
  document.querySelectorAll('[data-name=shop]').forEach(e => (e.textContent = SHOP_NAME));
  try {
    render();
  } catch (err) {
    recover(err);
  }
}
/** The page could not be drawn from what was saved: put the saved settings aside (under "studio.bad.…") and start from the defaults;
 *  if that is not enough, put the saved lists aside too. Nothing is thrown away, and the page always comes up. */
function recover(err: unknown): void {
  console.error('Studio could not open the saved settings', err);
  store.set('bad.prefs', store.get('prefs', null));
  M.S = S = loadState(null);
  makeActions();
  try {
    render();
  } catch (err2) {
    console.error('Studio could not open the saved lists', err2);
    LISTS.forEach(k => {
      store.set('bad.' + k, store.get(k, []));
      (M[k] as unknown[]).length = 0;
    });
    render();
  }
  toast('Your saved settings could not be opened, so Studio started fresh');
}
let warned = false;
store.failed = () => {
  if (!warned) {
    warned = true;
    toast('This browser is not saving your changes (private window, or storage is full)');
  }
};
const hot = claude && claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ S }));
if (hot && hot.ready) hot.ready(start);
else start(hot && hot.data);
