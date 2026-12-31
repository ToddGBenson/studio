/* Studio — the page around the instrument and panels: what the rail, the session strip, the root row and the panel bar
   show, how the window is shared between the instrument and the panel, and the progression as a song for MIDI export.
   All worked out as plain data; the page (app.ts) measures, draws and listens. No DOM, no audio. */
import { T, type Cell, type NoteName } from './theory';
import { KEYMODES, LEADS, BUSES, PARTS, DTABS, SYSTEMS, SHOP_TABS } from './data';
import type { AppState, Channel } from './state';
import type { NowPlaying, SongNow } from './play';
import type { MidiSong } from './midi';
import type { MiniMap, Opt, OptGroup, PanelChip, RailProps, RootsProps, SessionProps } from './ui/types';
import type { Session } from './actions';
import * as PN from './panels';
import * as PG from './prog';
import * as SH from './shapes';
import * as STG from './stage';
import * as IM from './improv';
import * as JP from './jamparts';
import * as RD from './reading';
import * as WR from './write';
import * as SHT from './sheet';
import * as EXV from './exview';
import * as SM from './songmap';

/* ---------------- The rail and its Rig menu ---------------- */
/** The rail: which page is current, which of its three groups are open, and the instrument's set-up. */
export function rig(S: AppState, M: Session): RailProps {
  const t = SH.tuningOf(S);
  return {
    lens: M.page === 'library' ? 'library' : S.view,
    saved: M.page === 'repertoire',
    page: M.page || '',
    refOpen: !!M.refOpen,
    repOpen: !!M.repOpen,
    inst: S.inst,
    open: M.rigOpen,
    tuningName: t.name,
    tuningId: (S.tun as Record<string, string>)[S.inst] || t.id,
    frets: S.frets,
    lefty: !!S.lefty,
    tunings:
      S.inst === 'keys' ? [] : T.TUNINGS[S.inst].map((x): Opt => [x.id, `${x.name} · ${x.notes.map(n => n.replace(/-?\d/, '')).join(' ')}`])
  };
}

/* ---------------- The session strip: the progression, on show (and playable) from every page ---------------- */
export function session(S: AppState, M: Session, now: NowPlaying): SessionProps {
  const P = S.prog,
    page = S.view === 'progressions',
    can = S.inst !== 'keys',
    c = STG.progCtx(S),
    vk = PG.vKey(c);
  // on the Scales page each chord is marked by whether it fits the scale on show
  let fit: Set<number> | null = null;
  if (S.view === 'scales') {
    const sc = T.SC[S.scale],
      r = T.pc(S.root);
    fit = new Set(sc.semis.map(x => (x + r) % 12));
  }
  const chords = P.items.map(it => {
    const r = PG.chordRoot(P.key, it),
      ch = T.CH[it.q],
      pc = T.pc(r),
      f = fit;
    return {
      numeral: T.numeral(it.iv, it.q),
      name: T.chordName(r, it.q),
      fits: f ? ch.pcset.every(x => f.has((x + pc) % 12)) : null,
      own: can && !!(it.vo && it.vo[vk])
    };
  });
  const rp = PG.runPart(c),
    rpLabel = rp ? (LEADS.find(l => l[0] === P.parts[rp].lead) || LEADS[0])[1].toLowerCase() : 'arpeggios';
  // a song from the Song map is playing: the strip follows it. Its chords are those of the section sounding, in the
  // song's key; they are for reading, so none is selected and none opens.
  const sn = now.playing === 'song' ? now.song : null;
  if (sn) {
    const keyName = `${T.pretty(sn.key as NoteName)} ${PN.modeName(sn.mode)}`;
    return {
      tool: '',
      chords: sn.items.map(it => ({ numeral: SM.chordNumeral(it), name: SM.chordName(sn.key, it), fits: null, own: false })),
      summary: `${keyName} · ${Math.round(sn.tempo)} bpm`,
      scaleName: '',
      sel: -1,
      now: sn.ci,
      playing: true,
      loop: !!P.loop,
      page: false,
      follow: 'chords',
      followOpts: [],
      pop: -1,
      canVoice: false,
      keyOpen: !!M.keyPop,
      keyName,
      song: miniMap(sn)
    };
  }
  return {
    tool: '',
    chords,
    summary: chords.length ? `${T.pretty(P.key)} ${PN.modeName(P.mode)} · ${P.tempo} bpm` : 'no chords yet',
    scaleName: fit ? T.pretty(S.root) + ' ' + T.SC[S.scale].name : '',
    sel: P.sel,
    now: now.idx,
    playing: now.playing === 'prog',
    loop: !!P.loop,
    page,
    follow: P.follow === 'run' || P.follow === 'bass' ? P.follow : 'chords',
    followOpts: [
      ['chords', 'chords'],
      ['run', rpLabel],
      ['bass', 'bass line']
    ],
    pop: M.vpick && P.items[P.sel] ? P.sel : -1,
    canVoice: can,
    keyOpen: !!M.keyPop,
    keyName: `${T.pretty(P.key)} ${PN.modeName(P.mode)}`
  };
}

/** The mini-map of the song that is playing: its sections by length, and where the band is. */
export function miniMap(sn: SongNow): MiniMap {
  const s = sn.song,
    nm = SM.names(s),
    { at, total } = SM.starts(s),
    sec = s.sections[sn.si],
    span = sec ? sec.map.bars : 1,
    n = Math.min(total, (at[sn.si] || 0) + sn.rep * span + sn.bar);
  return {
    name: s.name,
    secs: s.sections.map((x, i) => ({ kind: x.kind, name: nm[i], w: SM.spanOf(x), on: i === sn.si })),
    pos:
      sn.phase === 'count'
        ? (at[sn.si] || 0) / Math.max(1, total)
        : Math.min(1, (n + (sn.phase === 'end' ? 1 : Math.max(0, sn.beat) / 4)) / Math.max(1, total)),
    here:
      sn.phase === 'count'
        ? `Count-in · ${nm[sn.si] || ''} next`
        : sn.phase === 'end'
          ? 'Last chord'
          : `${nm[sn.si] || ''} · bar ${sn.bar + 1} of ${span}${sec && sec.map.times > 1 ? ` · time ${sn.rep + 1} of ${sec.map.times}` : ''}`,
    bar: sn.phase === 'count' ? `${total} bars` : `bar ${Math.min(total, n + 1)} of ${total}`
  };
}

/* ---------------- The root row above the instrument ---------------- */
type RailSelect = RootsProps['selects'][number];
const byGroup = (pairs: [string, Opt][]): OptGroup[] => {
  const g: Record<string, Opt[]> = {};
  pairs.forEach(([k, o]) => (g[k] = g[k] || []).push(o));
  return Object.entries(g).map(([label, items]) => ({ label, items }));
};
const fretSpan = (c: Cell[]): string => {
  const fr = c.map(x => x[1]);
  return `frets ${Math.min(...fr)}–${Math.max(...fr)}`;
};
/** The dropdowns that change what is on the instrument, in one line right above it. */
export function railSelects(S: AppState, M: Session): RailSelect[] {
  const out: RailSelect[] = [],
    gtr = S.inst !== 'keys';
  const f = (field: string, id: string, options: (Opt | OptGroup)[], value: string, action: string) => {
    out.push({ field, id, action, value, options } as RailSelect);
  };
  if (S.view === 'chords') {
    f('Chord', 'rchord', byGroup(T.CHORDS.map(c => [c.g, [c.id, T.pretty(S.root) + c.sym + ' · ' + c.name]])), S.chord, 'chord');
    if (gtr) {
      f(
        'Neck region',
        'rreg',
        STG.REG.map(([v, l]): Opt => [v, l]),
        S.reg,
        'reg'
      );
      f('Strings', 'rsset', ([['all', 'Any']] as Opt[]).concat(STG.stringSets(S).map((x): Opt => [x.id, x.lab])), S.sset, 'sset');
    }
  } else if (S.view === 'scales') {
    f('Scale', 'rscale', byGroup(T.SCALES.map(x => [x.g, [x.id, x.name]])), S.scale, 'scale');
    if (gtr) {
      const pl = SH.scalePosList(S),
        sys = SH.scaleSys(S);
      if (S.inst === 'guitar')
        f(
          'Fingering',
          'rssys',
          SYSTEMS.filter(([v]) => v !== 'caged' || SH.tuningOf(S).id === 'std' || sys === 'caged').map(([v, l]): Opt => [v, l]),
          sys,
          'ssys'
        );
      f(
        sys === 'caged' ? 'CAGED shape' : sys === 'segovia' ? (pl.some(p => p.run) ? 'Direction' : 'Fingering') : 'Position',
        'rspos',
        ([['all', 'Whole neck']] as Opt[]).concat(
          pl.map((p, i): Opt => [String(i), `${p.short || i + 1} · ${fretSpan(p.cells)}`]),
          [['range', 'Fret range']]
        ),
        S.spos,
        'spos'
      );
    }
  } else if (S.view === 'arpeggios') {
    const groups = byGroup(T.CHORDS.map(c => [c.g, [c.id, T.pretty(S.root) + c.sym]]));
    const put = (label: string, items: Opt[]) => {
      const g = groups.find(x => x.label === label);
      if (g) g.items = items;
      else groups.push({ label, items });
    };
    if (M.arps.length)
      put(
        'Your arpeggios',
        M.arps.map((x): Opt => [x.id, x.name])
      );
    if (S.arp === 'udraft') put('Draft', [['udraft', 'Draft (being built)']]);
    // the written ones (and the one being written, until it is saved): each says so when it is not for this instrument
    const o = M.sheet || null,
      sheets = M.sheets || [],
      at = STG.sheetPlace(S),
      mine = sheets.map((x): Opt => {
        const why = SHT.misfit(x, at);
        return ['w:' + x.id, x.name + (why ? ` (${why})` : '')];
      });
    if (o && !sheets.some(x => x.id === o.cur.id)) mine.push(['w:', (o.cur.name.trim() || 'New arpeggio') + ' (not saved)']);
    if (mine.length) put('My arpeggios', mine);
    f('Arpeggio', 'rarp', groups, o ? 'w:' + o.cur.id : S.arp, 'arp');
    if (gtr && !o) {
      const ws = SH.arpCells(S).ws || [];
      f(
        'Position',
        'rapos',
        ([['all', 'Whole neck']] as Opt[]).concat(ws.map((c, i): Opt => [String(i), `${i + 1} · ${fretSpan(c)}`])),
        S.apos,
        'apos'
      );
      f(
        'Shape width',
        'raw',
        [3, 4, 5, 6].map((w): Opt => [String(w), w + 1 + ' frets']),
        String(+S.aw),
        'aw'
      );
    }
  } else if (S.view === 'progressions') {
    f(
      'Mode',
      'rmode',
      KEYMODES.map((k): Opt => [k[0], k[1]]),
      S.prog.mode,
      'pmode'
    );
  }
  return out;
}
/** The twelve root buttons (the key, on the Progression page) and the dropdowns beside them. The Drums page has only dropdowns. */
export function roots(S: AppState, M: Session): RootsProps {
  const tg = (action: string, label: string, on: boolean) => ({ action, label, on });
  if (S.view === 'rhythm') {
    // the drums have no root: the row holds their dropdowns (groove, which rows show, the grid, the kit sound)
    const d = PN.drums(S, { grooves: [], grooveName: '' } as unknown as PN.PanelCtx),
      pick = (l: { value: string; on: boolean }[]) => (l.find(x => x.on) || { value: '' }).value;
    const opts = (l: { value: string; label: string }[]) => l.map((x): Opt => [x.value, x.label]);
    const grooves: (Opt | OptGroup)[] = d.feels.map(g => ({ label: g.label, items: opts(g.items) })),
      cur = pick(d.feels.flatMap(g => g.items));
    if (!cur) grooves.unshift(['', S.groove.name + ' (yours)']);
    const sel = (field: string, id: string, action: string, value: string, options: (Opt | OptGroup)[]) => ({
      field,
      id,
      action,
      value,
      options,
      label: field
    });
    return {
      show: true,
      label: '',
      roots: [],
      formula: [],
      toggles: [tg('gclear', 'Clear all', false)],
      selects: [
        sel('Groove', 'rgroove', 'gpreset', cur, grooves),
        sel('Show', 'rgkit', 'gkit', pick(d.show), opts(d.show)),
        sel('Grid', 'rgsteps', 'gsteps', pick(d.grid), opts(d.grid)),
        sel('Kit sound', 'rgsnd', 'gsnd', pick(d.kits), opts(d.kits))
      ]
    };
  }
  // Reading: Learn or Practise, the topic or the drill, and that page's own choices (worked out in reading.ts)
  if (S.view === 'reading') return RD.roots(S);
  // Exercises: the hand, the instrument, the exercise and where it starts (worked out in exview.ts)
  if (S.view === 'exercises') return EXV.roots(S);
  // the Workshop's writing parts: the idea on show (worked out in write.ts)
  if (S.view === 'write') return WR.roots(S);
  // the Notebook and the Song map have no instrument, so nothing to choose for it
  if (S.view === 'notebook' || S.view === 'songmap') return { show: false, label: '', roots: [], formula: [], selects: [], toggles: [] };
  // the Jam page with a written part on show: the part says where every note goes, so there is nothing to choose
  if (JP.mode(S)) return { show: false, label: '', roots: [], formula: [], selects: [], toggles: [] };
  if (S.view === 'improvise' || S.view === 'jam') {
    // no roots here (the key is the session's): the row holds what the instrument shows (its two switches are beside Play)
    const I = S.imp,
      ps = IM.positions(S),
      selects: RailSelect[] = [];
    // (a player who is not the soloist sees the notes of the job, so there is nothing to choose)
    if (IM.jamRole(S) === 'lead')
      selects.push({ field: 'Notes', id: 'inotes', action: 'inotes', value: I.notes, options: IM.noteOpts(S.prog), label: 'Notes' });
    if (S.inst !== 'keys')
      selects.push({
        field: 'Position',
        id: 'ipos',
        action: 'ipos',
        value: IM.position(S) ? I.pos : 'all',
        options: ([['all', 'Whole neck']] as Opt[]).concat(ps.map((p, i): Opt => [String(i), `${i + 1} · ${p.label}`])),
        label: 'Position'
      });
    selects.push({ field: 'Dots', id: 'ilab', action: 'ilab', value: I.lab, options: IM.labOpts(), label: 'Dots' });
    return {
      show: true,
      label: '',
      roots: [],
      formula: [],
      selects,
      toggles: []
    };
  }
  // Chords on a fretted instrument: two switches for the list of voicings; Scales with CAGED or Segovia fingering: the overlay;
  // Arpeggios: a blank sheet to write one of your own on
  const toggles =
    S.view === 'chords' && S.inst !== 'keys'
      ? [tg('inv', 'Inversions', !!S.inv), tg('open', 'Open strings', !!S.open)]
      : S.view === 'scales' && S.inst === 'guitar' && SH.scaleSys(S) !== 'nps'
        ? [tg('sov', 'Show overlay', !!S.sov)]
        : S.view === 'arpeggios'
          ? [tg('shtnew', 'New blank', false)]
          : [];
  const cur = S.view === 'progressions' ? S.prog.key : S.root,
    cpc = T.pc(cur);
  // a written arpeggio has no root to choose while it is being written (its root is one of its notes), or while it cannot be shown
  const sheet = S.view === 'arpeggios' ? M.sheet || null : null,
    noRoots = !!sheet && (sheet.edit || !!SHT.problem(sheet.cur, STG.sheetPlace(S)));
  return {
    show: true,
    label: S.view === 'progressions' ? 'Key' : 'Root',
    selects: railSelects(S, M),
    toggles,
    formula: S.view === 'scales' ? PN.scaleFormula(S) : [],
    roots: (noRoots ? [] : T.ROOTS).map((names, pc) => {
      const on = pc === cpc;
      return {
        pc,
        name: T.pretty(on ? cur : names[0]),
        on,
        alt: names.length > 1,
        title: names.map(T.pretty).join(' / ') + (names.length > 1 && on ? ' — click again to switch spelling' : '')
      };
    })
  };
}

/** The Workshop's switch between its three parts (null on every other page). */
export function shopTabs(S: AppState, M: Session): { value: string; label: string; on: boolean }[] | null {
  if (M.page || (S.view !== 'write' && S.view !== 'improvise')) return null;
  const cur = S.view === 'improvise' ? 'imp' : S.write.half;
  return SHOP_TABS.map(([value, label]) => ({ value, label, on: value === cur }));
}

/* ---------------- The panel under the instrument ---------------- */
/** The smallest and largest share of the window the panel can be dragged to. It never folds away. */
export const DH_MIN = 0.15,
  DH_MAX = 0.75;
/** Settle the panel's saved size setting: older saves could fold it away ('min') or set it tall. */
export function settleDrawer(S: AppState): void {
  if (S.drawer === 'tall') S.dh = 0.54;
  S.drawer = 'open';
}
/** The panel's share of the window height: what it was dragged to, or less on a short window. */
export const drawerFrac = (S: AppState, winH: number): number => S.dh || (winH < 820 ? 0.3 : 0.36);
/** The Progression page with the guitar or the keys on show, and that instrument set to play chords in the band:
 *  "Your progression" (its chord cards, with that instrument's diagrams) stands in the middle, in place of the neck or the keyboard.
 *  With any other role, and for the bass (it has no chords role), the instrument stays and the cards are not shown
 *  (the session strip across the top still lists the chords). */
export const progMid = (S: AppState, M: Session): boolean =>
  !M.page && S.view === 'progressions' && S.inst !== 'bass' && S.prog.parts[S.inst].role === 'chords';
/** Only an arpeggio being built has a panel at the bottom. Chords, Scales and the Progression page keep everything
 *  in the middle; the Repertoire, Library, Mix and Rig pages fill it. */
export const noDrawer = (S: AppState, M: Session): boolean => !!M.page || S.view !== 'arpeggios' || !M.builder;
/** Chords shows its voicings right under the diagram; Scales only the two fret-range sliders, when that position is chosen;
 *  the Progression page its chord cards, when they stand in the middle. */
export const underInst = (S: AppState, M: Session): boolean =>
  !M.page && (S.view === 'chords' || (S.view === 'scales' && S.inst !== 'keys' && S.spos === 'range') || progMid(S, M));
/** The panel's tabs: one is on. have: the sections the page on screen has drawn (not needed on the Progression page). */
export function panelChips(S: AppState, have: Set<string>): PanelChip[] {
  if (S.view === 'progressions') return []; // its sections open from the rail and the session strip
  const cur = PN.dSel(S, S.view);
  // Saved opens from the rail, not a tab; a page with one section has no tabs
  const tabs = (DTABS[S.view] || [])
    .filter(([id]) => id !== 'saved' && id !== 'save' && have.has(id))
    .map(([id, label]) => ({ action: 'dtab', id, label, on: cur[0] === id }));
  return tabs.length > 1 ? tabs : [];
}

/* ---------------- Sharing the window between the instrument and the panel ---------------- */
/** What the page measured. Heights in px. */
export interface FitIn {
  /** window height */
  winH: number;
  /** the panel's grip and tab bar together */
  bar: number;
  /** the session strip above the stage */
  above: number;
  /** the stage's content, instrument included */
  content: number;
  /** the instrument as it stands, and the height it would draw at full size (330 when it cannot be measured) */
  instH: number;
  natural: number;
  /** the Drums page has no instrument */
  rhythm: boolean;
  /** the panel's share of the window, and the height it is being dragged to (null when not dragging) */
  frac: number;
  dragPx: number | null;
}
/** The instrument's natural height from its drawing's proportions and the width it has. */
export const naturalHeight = (width: number, vbW: number, vbH: number): number =>
  vbW ? Math.round((Math.max(760, width) * vbH) / vbW) : 330;
/** The heights to give the instrument (null on the Drums page) and the panel. The panel keeps the share it was dragged to;
 *  the instrument gets the rest: never taller than it can draw, never so small it cannot be read. */
export function fit(o: FitIn): { nh: number | null; dh: number } {
  const bar = o.bar;
  const rest = o.content - (o.rhythm ? 0 : o.instH); // the stage without the instrument
  let nh = 0;
  if (!o.rhythm) {
    const want = Math.max(bar + 120, o.dragPx != null ? o.dragPx : Math.round(o.winH * o.frac));
    nh = Math.max(120, Math.min(o.natural, 400, o.winH - o.above - rest - want));
  }
  const stageH = o.rhythm ? Math.min(o.content, Math.round(o.winH * 0.62)) : rest + nh;
  // the panel takes every pixel the stage doesn't need
  return { nh: o.rhythm ? null : nh, dh: Math.max(bar + 100, o.winH - o.above - stageH) };
}

/* ---------------- The progression as a song, for MIDI export ---------------- */
/** Every part of the progression as it plays now. plan: the notes of the backing, chord by chord (from the player). */
export function song(S: AppState, plan: PG.ProgPlan[]): MidiSong {
  const P = S.prog,
    g = S.groove,
    c = STG.progCtx(S),
    pv = PG.progVoicings(c),
    ch = (b: string): Channel => (P.mix as unknown as Record<string, Channel>)[b];
  const anySolo = BUSES.some(([b]) => ch(b).s),
    on = (b: string): boolean => !ch(b).m && (!anySolo || ch(b).s);
  return {
    title: P.from || 'Studio progression',
    tempo: P.tempo,
    plan,
    chords: P.items.map((it, ci) => ({
      name: T.chordName(PG.chordRoot(P.key, it), it.q),
      beats: it.b,
      held: PG.partChord(c, 'keys', ci, pv)
    })),
    parts: PARTS.map(([part, label]) => ({ part, label, on: P.parts[part].role !== 'off' && on(part) })),
    bassOn: P.bass !== 'off' && on('bass'),
    drums: { on: on('drums'), steps: g.steps, swing: g.swing || 0, tracks: g.tracks }
  };
}
/** The name the export is saved under (before it is made safe for a file name). */
export const exportName = (S: AppState): string => {
  const P = S.prog;
  return `${P.from || 'Progression'} - ${T.pretty(P.key)} ${PN.modeName(P.mode)} ${P.tempo} bpm`;
};
