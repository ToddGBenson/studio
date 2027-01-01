/* Studio — actions: what every button, chip, dropdown, slider and text box does. Each control on the page names an
   action (data-a) and may carry a value (data-v); the page looks the action up here and runs it.
   An action changes the settings or the saved lists, and may make a sound; the page then redraws,
   unless the action answers 'norender' (it has already shown its own small change).
   No DOM: anything on the page is reached through the host. Exposed as window.ST.actions (see expose.ts). */
import { T, type Interval, type KeyVoicing, type Midi, type NoteName } from './theory';
import type { Audio, Part, SoundSettings } from './audio';
import {
  NB_TOOLS,
  TRACKS,
  GROOVES,
  PRESETS,
  PARTS,
  IMP_NOTES,
  IMP_LABS,
  IMP_DRILLS,
  IMP_SHEETS,
  READ_TOPICS,
  READ_SHOWS,
  READ_PATS,
  READ_NUMS,
  READ_DRILLS,
  READ_CLEFS,
  READ_RANGES,
  READ_ACCS,
  WRITE_IDEAS,
  WRITE_XF,
  WRITE_ARCS,
  WRITE_LENS,
  WRITE_MOTIFS,
  JAM_ROLES,
  JAM_BANDS,
  JAM_UNDER,
  JAM_TLENS,
  JAM_ANSWERS,
  JAM_MEMBERS,
  JAM_INOUT,
  JAM_SOLOISTS,
  JAM_SLENS,
  JAM_COUNTS,
  JAM_ENDINGS,
  JAM_SHEETS,
  JAM_KEYIN,
  JAM_CHORUSES,
  BASSLINES,
  JAM_PART_BASS,
  JAM_PART_CHORDS,
  JAM_PART_ARPS,
  JAM_PART_SHOW,
  type Groove,
  type Preset
} from './data';
import {
  clone,
  cleanJam,
  DEF,
  NB_MAX,
  type AppState,
  type Channel,
  type PartPlan,
  type ProgItem,
  type SavedJam,
  type View,
  VIEWS
} from './state';
import type { Player } from './play';
import type { Builder, OwnArp, PanelCtx, SavedProg, UserSound } from './panels';
import * as PN from './panels';
import * as R from './rhythm';
import * as PG from './prog';
import * as SH from './shapes';
import * as STG from './stage';
import * as IM from './improv';
import * as RD from './reading';
import * as WR from './write';
import * as JM from './jam';
import { helpFor } from './help';
import * as JP from './jamparts';
import * as JB from './jambook';
import * as NB from './notebook';
import * as SG from './songs';
import * as SM from './songmap';
import * as SHT from './sheet';
import * as EX from './exercises';
import * as EXV from './exview';

/* ---------------- Types ---------------- */
/** A saved sound: the part it is for and its settings. */
export interface SavedSound extends UserSound {
  s: SoundSettings;
}
/** A saved progression, with the tempo it was saved at. */
export interface KeptProg extends SavedProg {
  tempo?: number;
}
/** Everything a visit holds besides what is drawn: the settings, the saved lists, and what is open or typed just now.
 *  The settings object S must stay the same object for the life of the actions made from it. */
export interface Session {
  S: AppState;
  shapes: SH.SavedShape[];
  arps: OwnArp[];
  progs: KeptProg[];
  grooves: Groove[];
  sounds: SavedSound[];
  /** the saved jam set-ups, and the name typed for the next one */
  jams: SavedJam[];
  jamName: string;
  /** the practice routine of the Jam page: when its clock started, in milliseconds (0: it is not running) */
  routine: number;
  /** the arpeggio being built, or null */
  builder: Builder | null;
  /** the written arpeggios (each written note by note on a blank neck or keyboard), and the one on show on the Arpeggios page, or null */
  sheets: SHT.Sheet[];
  sheet: SHT.SheetOpen | null;
  /** progression undo stack: the chord list before each change, as JSON */
  hist: string[];
  /** the voicing pop-up: open, and its own filters */
  vpick: boolean;
  pvReg: string;
  pvInv: boolean;
  /** the chord pop-up's tab: 'voicing', 'ideas', 'build' or 'scales' */
  vtab: string;
  /** what stands in the middle in place of the instrument: '' (the instrument), the Repertoire, the Library, the Mix, or an instrument's Rig page */
  page: '' | 'repertoire' | 'rig' | 'library' | 'mix' | 'help';
  /** the guide's section Help opened at: the one about the page it was opened from */
  helpAt: string;
  /** the rail's Reference group is folded open (rigOpen: the same for its Rig group) */
  refOpen: boolean;
  /** the rail's Repertoire group (Saved, Notebook) is folded open */
  repOpen: boolean;
  /** the rail's Band group (the instruments, Mix, Jam) is folded open */
  rigOpen: boolean;
  /** the library search box and the four name boxes */
  libQuery: string;
  progName: string;
  grooveName: string;
  soundName: string;
  shapeName: string;
  /** a section just switched on, to bring into view after the next redraw */
  scrollTo: string | null;
  /** the page showing before the drums, to go back to */
  back?: string;
  /** the lick idea drawn on the instrument on the Improvise page (−1: none) */
  lick: number;
  /** the Reading page: the note on show, and the trainer's question, answer and count */
  read: RD.ReadSession;
  /** the session key's pop-over (the circle of fifths) is open, and what its circle shows: 'chords' or 'sig' */
  keyPop: boolean;
  keyShow: string;
  /** the Write page: the chord and variant picked for the tool on show, the skeleton's chords, the library progression */
  write: WR.WriteSession;
  /** the Songwriter's Notebook: its dictionary, the title prompts on show, the title being typed */
  nb: NB.NbSession;
}
/** The control an action came from: its data- attributes. The host knows the rest of it. */
export interface ActEl {
  dataset: Record<string, string | undefined>;
}
/** What an action answers: 'norender' when the page need not redraw. */
export type ActResult = 'norender' | void;
export type Action = (v: string, el: ActEl) => ActResult;
/** The part of the sound engine the actions use. */
export type ActAudio = Pick<
  Audio,
  'init' | 'now' | 'play' | 'pluck' | 'withBus' | 'seq' | 'hit' | 'setTempo' | 'soundDefaults' | 'setSound'
>;
/** What the actions ask of the page. */
export interface ActHost {
  toast(msg: string): void;
  /** keep the settings */
  save(): void;
  /** keep one of the saved lists */
  keep(key: 'shapes' | 'arps' | 'progs' | 'grooves' | 'sounds' | 'jams' | 'sheets' | 'songs', list: unknown): void;
  /** show a page in the address bar (the action sets the settings itself) */
  go(view: View): void;
  /** run after the current redraw */
  later(fn: () => void): void;
  /** the time now in ms, and four random characters: for the ids of saved items */
  clock(): number;
  rand(): string;
  /** a random number from 0 up to 1, for the trainer's next question (Math.random when left out) */
  random?(): number;
  /** save the progression as MIDI files */
  exportProg(): void;
  /** redraw only the drum grid, or only the library */
  redrawSteps(): void;
  redrawLibrary(): void;
  /** empty the shape name box (it was typed into, not set by a redraw) */
  clearShapeName(): void;
  /** small changes shown at once, without a redraw: the number beside a slider, a rhythm box… */
  echo: {
    tempo(v: string): void;
    grooveTempo(v: string): void;
    /** the note under a part's typed pattern */
    customNote(part: PG.BandPart, text: string): void;
    mix(el: ActEl, v: string): void;
    sound(el: ActEl, v: string): void;
    swing(el: ActEl, text: string): void;
    /** a box of the custom rhythm grid: 0 rest, 1 hit, 2 accent; onBeat: it starts a beat */
    rhythmStep(el: ActEl, value: number, onBeat: boolean): void;
  };
}
export interface Actions {
  /** every action by name */
  ACT: Record<string, Action>;
  /** remember the chord list so the next change can be undone */
  pushHist(): void;
  /** save the scale or arpeggio on show as a shape */
  saveShape(kind: SH.ShapeKind): void;
  /** sound the chord voicing on show on the Chords page */
  playVoicing(): void;
  /** which kind of run the page on screen has */
  runKind(): SH.ShapeKind | null;
}

/* ---------------- Helpers ---------------- */
/** The rail's Library entry is the Progression page showing only these sections. */
export const LIBSECS = ['p-lib', 'p-saved'];
export const libLens = (S: AppState, M?: Session): boolean =>
  M ? M.page === 'library' : S.view === 'progressions' && LIBSECS.includes(S.prog.psel[0]);
/** Make one of the player's own arpeggios known to the chord tables. */
export const regArp = (a: OwnArp): void => {
  T.prepChord({ id: a.id, sym: ' ' + a.name, name: a.name, g: 'Your arpeggios', iv: a.iv, opt: [] });
};
/** What the panels need from the session. */
export const panelCtx = (M: Session): PanelCtx => ({
  shapes: M.shapes,
  arps: M.arps,
  progs: M.progs,
  grooves: M.grooves,
  sounds: M.sounds,
  builder: M.builder,
  sheets: M.sheets,
  canUndo: !!M.hist.length,
  pvReg: M.pvReg,
  pvInv: M.pvInv,
  libQuery: M.libQuery,
  progName: M.progName,
  grooveName: M.grooveName,
  soundName: M.soundName,
  shapeName: M.shapeName
});
/** A new session around the settings S and the saved lists. */
export const newSession = (
  S: AppState,
  lists: Pick<Session, 'shapes' | 'arps' | 'progs' | 'grooves' | 'sounds'> & { jams?: SavedJam[]; sheets?: SHT.Sheet[] }
): Session => ({
  S,
  ...lists,
  jams: lists.jams || [],
  sheets: lists.sheets || [],
  sheet: null,
  jamName: '',
  routine: 0,
  builder: null,
  hist: [],
  vpick: false,
  vtab: 'voicing',
  page: '',
  helpAt: '',
  refOpen: true,
  repOpen: false,
  pvReg: 'all',
  pvInv: false,
  rigOpen: false,
  libQuery: '',
  progName: '',
  grooveName: '',
  soundName: '',
  shapeName: '',
  scrollTo: null,
  lick: -1,
  read: RD.newRead(),
  keyPop: false,
  keyShow: 'chords',
  write: WR.newWrite(),
  nb: NB.newNb()
});
const has = (list: string[][], v: string): boolean => list.some(x => x[0] === v);
const parseSQ = (v: string): { semi: number; q: string } => {
  const [s, q] = v.split('|');
  return { semi: +s, q };
};
/** Compound intervals (9, 11, 13) sort above the octave. */
const ivOrder = (a: Interval): number => T.semi(a) + (T.deg(a) > 7 ? 12 : 0);

/** The last thing Undo would take back is a tune loaded to jam on (the Jam page offers Undo for that, and for nothing else). */
export const jamUndo = (M: Session): boolean => {
  const h = M.hist[M.hist.length - 1];
  return !!h && h.startsWith('{"jam":1,');
};
export function createActions(M: Session, A: ActAudio, P: Player, H: ActHost): Actions {
  const S = M.S,
    NOW = P.now;
  const save = (): void => H.save();
  const ctx = (): PG.ProgCtx => STG.progCtx(S);
  const ivFor = (semi: number): Interval => PG.ivFor(S.prog.mode, semi);
  const vKey = (): string => PG.vKey(ctx());
  const runPart = (): PG.BandPart | null => PG.runPart(ctx());
  const runKind = (): SH.ShapeKind | null => (S.view === 'scales' ? 'scale' : S.view === 'arpeggios' ? 'arp' : null);
  const chan = (b: string): Channel => (S.prog.mix as unknown as Record<string, Channel>)[b];
  // going to a page also puts the instrument back in the middle (the Repertoire and Rig pages stand in for it)
  const go = (v: View): void => {
    if (S.view !== 'rhythm') M.back = S.view;
    // the band plays differently on the Improvise page (its lead run sits out) and on the Jam page (the jam's own band)
    const band = (x: View): string => (x === 'improvise' || x === 'jam' ? x : ''),
      solo = band(S.view) !== band(v);
    // a rhythm example of the Reading page stops when the page is left
    if (NOW.playing === 'read' && v !== 'reading') P.stopAll();
    // so does anything the Write page is playing
    if (NOW.playing === 'alt' && v !== 'write') P.stopAll();
    // and an exercise
    if (NOW.playing === 'ex' && v !== 'exercises') P.stopAll();
    H.go(v);
    S.view = v;
    if (v === 'write' || v === 'improvise') S.shop = v;
    M.page = '';
    // a band that is playing takes the change at once
    if (solo) replan();
  };
  /** An exercise that is playing stops (another one was chosen). */
  const stopEx = (): void => {
    if (NOW.playing === 'ex') P.stopAll();
  };
  /** The choices kept for the exercise on show, made when there are none yet. */
  const exOpt = (): EX.ExOpt => {
    const k = EXV.shown(S).key;
    return (S.ex.opt[k] = S.ex.opt[k] || { v: {} });
  };
  /** Load a section of the song on show into the session (undoably) and open a page to play it on. */
  const sendSection = (v: string, to: 'progressions' | 'jam'): void => {
    const song = SG.songAt(M.nb.book, S.nb.cur),
      sec = song.sections[+v],
      sess: SM.Sess = { key: S.prog.key, mode: S.prog.mode, tempo: S.prog.tempo, items: S.prog.items },
      items = sec ? SM.itemsOf(song, sec, sess) : [];
    if (!sec || !items.length) {
      H.toast('This section has no chords yet');
      return;
    }
    if (NOW.playing === 'song') P.stopAll();
    pushFull(to === 'jam');
    const k = SM.keyOf(song, sess);
    Object.assign(S.prog, { key: k.key, mode: k.mode, tempo: SM.tempoOf(song, sess), items: clone(items), sel: 0 });
    S.prog.from = `${song.name || 'Song'}: ${SM.names(song)[+v]}`.slice(0, 80);
    if (to === 'jam') {
      S.jam.form = '';
      M.rigOpen = true;
    } else showPSec('p-prog');
    go(to);
    replan();
    H.toast(`${SM.names(song)[+v]} is in the session — Undo brings the old one back`);
  };
  const pushHist = (): void => {
    M.hist.push(JSON.stringify(S.prog.items));
    if (M.hist.length > 60) M.hist.shift();
  };
  /** Remember everything a tool or a loaded form can change (chords, key, tempo, the band's feel), so that Undo puts it all back. */
  const pushFull = (jam = false): void => {
    const Pr = S.prog;
    M.hist.push(
      JSON.stringify({
        ...(jam ? { jam: 1 } : {}),
        full: 1,
        key: Pr.key,
        mode: Pr.mode,
        sev: Pr.sev,
        sel: Pr.sel,
        tempo: Pr.tempo,
        items: Pr.items,
        bass: Pr.bass,
        from: Pr.from,
        gc: Pr.parts.guitar.comp,
        kc: Pr.parts.keys.comp,
        dm: Pr.mix.drums.m,
        groove: S.groove,
        jf: S.jam.form,
        jp: S.jam.parts
      })
    );
    if (M.hist.length > 60) M.hist.shift();
  };
  const newItem = (semi: number, q: string, b = 4): ProgItem => ({ semi, iv: ivFor(semi), q, b });
  /** Put a library progression into the session (its own chords, or the ones given), with its feel when that is switched on.
   *  Answers the line to show. */
  const loadLib = (p: Preset, items?: ProgItem[]): string => {
    S.prog.mode = p.mode;
    S.prog.items = items || p.items.map(([s, q, b]) => newItem(s, q, b));
    S.prog.sel = 0;
    S.prog.from = p.name;
    S.prog.sev = p.items.some(([, q]) => T.CH[q].pcset.length > 3);
    let msg = `Loaded “${p.name}”`;
    if (S.prog.feel) {
      S.prog.tempo = p.feel.tempo;
      S.prog.bass = p.feel.bass;
      S.prog.parts.guitar.comp = p.feel.gc;
      S.prog.parts.keys.comp = p.feel.kc;
      const g = GROOVES.find(x => x.name === p.feel.g);
      if (g) {
        S.groove = clone(g);
        S.prog.mix.drums.m = false;
      } else S.prog.mix.drums.m = true;
      P.applyMix();
      msg += ` · ${g ? g.name.toLowerCase() : 'no drums'}, ${p.feel.tempo} bpm`;
    }
    return msg;
  };
  const stopAlt = (): void => {
    if (NOW.playing === 'alt') P.stopAll();
  };
  const stopRead = (): void => {
    if (NOW.playing === 'read') P.stopAll();
  };
  /** The written parts a tune starts with when it is loaded to jam on: a form's standard ones, or generated ones;
   *  the instrument shows the player's part. */
  const jamParts = (): void => {
    S.jam.parts = { ...JP.formDefaults(JM.formOf(S)), show: 'part' };
  };
  const replan = (): void => {
    if (NOW.playing === 'prog') {
      P.buildPlan();
      P.warmPlan();
    }
  };

  /* ---- sounds made along the way ---- */
  function playVoicing(): void {
    const list = STG.chordList(S);
    const v = S.inst === 'keys' ? (list as KeyVoicing[]).find(x => x.id === S.kv) || list[0] : list[S.vsel];
    if (v) A.play(PG.vMidis(v), S.inst);
  }
  /** Hear a chord of the key (semitones above the key note, chord type) in its first shape. */
  function hearSQ(semi: number, q: string): void {
    const root = T.spell(S.prog.key, ivFor(semi)),
      pc = T.pc(root);
    const v = S.inst === 'keys' ? T.keyVoicings(pc, q)[0] : PG.guitarVoicings(ctx(), pc, q, { inv: false, open: true, mask: null })[0];
    if (v) A.play(PG.vMidis(v), S.inst);
  }
  /** Brief audible feedback when the root or chord type changes. */
  function previewCurrent(kind?: string): void {
    if (S.view === 'chords') H.later(playVoicing);
    else if (kind === 'arp' && S.view === 'arpeggios')
      H.later(() => {
        if (!NOW.playing) P.playRun('arp', true, true);
      });
  }
  /** The bass line of chord i, plucked now. */
  const hearBass = (it: ProgItem, next: ProgItem, beats: number, bus?: string): void => {
    const sec = 60 / S.prog.tempo,
      t0 = A.now() + 0.05;
    const i = S.prog.items.indexOf(it),
      start = i > 0 ? PG.chordBeats(S.prog.items)[i] : 0;
    PG.bassEvents(S.prog, it, next, beats, { start, groove: S.groove }).forEach(e => {
      const pl = () => A.pluck(e.m, t0 + e.at * sec, 0.85, true, e.len * sec * 0.95);
      if (bus) A.withBus(bus as Parameters<ActAudio['withBus']>[0], pl);
      else pl();
    });
  };

  /* ---- the arpeggio builder ---- */
  /** Show the arpeggio being built on the instrument, as a draft. */
  function syncDraft(): void {
    const b = M.builder as Builder;
    T.prepChord({ id: 'udraft', sym: ' (draft)', name: b.name || 'draft', g: 'Draft', iv: ['1'].concat(b.iv), opt: [] });
    S.arp = 'udraft';
    M.sheet = null;
  }

  /* ---- written arpeggios: one written note by note on a blank neck or keyboard (see sheet.ts) ---- */
  const place = (): SHT.Place => STG.sheetPlace(S);
  const stopRun = (): void => {
    if (NOW.playing === 'run') P.stopAll();
  };
  /** The page's root follows the root of the sheet being written, so that it is named and shown from there. */
  const sheetRoot = (o: SHT.SheetOpen): void => {
    const pc = SHT.rootPc(o.cur, SHT.openOf(o.cur));
    if (pc != null) S.root = SHT.rootName(pc, S.root);
  };
  /** The sheet being written, when it can be written on the instrument on show; null otherwise. */
  const writing = (): SHT.SheetOpen | null => {
    const o = M.sheet;
    return o && o.edit && !SHT.problem(o.cur, place()) ? o : null;
  };
  /** Put a saved sheet on show, where it was written. */
  function showSheet(sh: SHT.Sheet): void {
    stopRun();
    M.builder = null;
    if (S.arp === 'udraft') S.arp = 'm7';
    M.sheet = SHT.openSheet(sh);
    if (!SHT.problem(sh, place())) sheetRoot(M.sheet);
  }

  /* ---- panel sections ---- */
  /** A tab: show its section in place of the one showing (one at a time), from its top. */
  function pickSec(cur: string[], v: string): void {
    cur.splice(0, cur.length, v);
    M.scrollTo = v;
  }
  /** Show a section of the Progression panel. */
  function showPSec(v: string): void {
    const Pr = S.prog;
    Pr.ptab = v;
    pickSec(Pr.psel, v);
  }

  /* ---- saved shapes: a scale or arpeggio exactly as set up (position, fingering, the notes switched off or added) ---- */
  function saveShape(kind: SH.ShapeKind): void {
    const at = H.clock(),
      r = SH.saveShape(S, kind, M.shapes, M.shapeName, at, 'sh' + at.toString(36) + H.rand());
    if (!r) return;
    H.keep('shapes', M.shapes);
    M.shapeName = '';
    H.clearShapeName();
    H.toast(r.updated ? `Updated “${r.name}”` : `Saved “${r.name}”`);
  }
  function loadShape(id: string): void {
    const o = M.shapes.find(x => x.id === id);
    if (!o) return;
    const bad = SH.shapeProblem(o);
    if (bad) {
      H.toast(bad);
      return;
    }
    if (NOW.playing === 'run') P.stopAll();
    if (M.builder) M.builder = null;
    M.sheet = null;
    SH.openShape(S, o);
    go(o.kind === 'scale' ? 'scales' : 'arpeggios');
    H.toast(`Opened “${o.name}”`);
  }

  /* ---- what guitar and keys play in the backing (action names start with g or k) ---- */
  const PART_ACT: Record<string, Action> = {};
  PARTS.forEach(([part]) => {
    const x = part[0],
      cfg = (): PartPlan => S.prog.parts[part];
    const follow = (run: boolean): string => (run ? 'run' : runPart() || S.prog.follow === 'bass' ? S.prog.follow : 'chords');
    const pats = (): number[][] => S.prog.items.map(it => PN.rhythmOf(it, part));
    const setPat = (it: ProgItem, pat: number[]): void => {
      it.rh = it.rh || {};
      it.rh[part] = pat;
    };
    PART_ACT[x + 'plays'] = v => {
      const c = cfg();
      if (v === 'arp') {
        c.role = 'run';
        c.lead = 'arp';
      } else if (v === 'scale') {
        c.role = 'run';
        if (c.lead === 'arp') c.lead = 'scale';
      } else c.role = v;
      NOW.lead = null;
      S.prog.follow = follow(c.role === 'run');
    };
    (['role', 'lead', 'lpat', 'lrate', 'lcustom'] as const).forEach(key => {
      PART_ACT[x + key] = v => {
        cfg()[key] = v;
        NOW.lead = null;
        if (key === 'lcustom') {
          save();
          replan();
          H.echo.customNote(part, PG.customNote(cfg()));
          return 'norender';
        }
        if (key === 'role') S.prog.follow = follow(v === 'run');
      };
    });
    // choosing Custom for the first time writes the style you had onto the grid, so it starts as that rhythm and not silence
    PART_ACT[x + 'comp'] = v => {
      const c = cfg(),
        prev = c.comp;
      if (v === 'custom' && prev !== 'custom' && !pats().some(R.hasHits))
        S.prog.items.forEach(it => setPat(it, R.styleToPattern(prev, it.b)));
      c.comp = v;
      NOW.lead = null;
    };
    // a box of the custom rhythm grid: rest → hit → accent → rest
    PART_ACT[x + 'rstep'] = (v, el) => {
      const [ci, i] = v.split('|').map(Number),
        it = S.prog.items[ci];
      if (!it) return 'norender';
      pushHist();
      const pat = PN.rhythmOf(it, part);
      pat[i] = R.cycleStep(pat[i]);
      setPat(it, pat);
      H.echo.rhythmStep(el, pat[i], i % R.GRID === 0);
      if (NOW.playing === 'prog') replan();
      else if (pat[i] && A.init()) {
        const ms = PG.partChord(ctx(), part, ci, PG.progVoicings(ctx()));
        if (ms.length) A.play(ms, part, { dur: 0.5, vel: R.level(pat[i]) === 2 ? 0.66 : 0.48, bus: part });
      }
      save();
      return 'norender';
    };
    // the arrow under a hit: strum it the other way (down ↔ up)
    PART_ACT[x + 'rdir'] = v => {
      const [ci, i] = v.split('|').map(Number),
        it = S.prog.items[ci];
      if (!it) return 'norender';
      const pat = PN.rhythmOf(it, part);
      if (!pat[i]) return 'norender';
      pushHist();
      pat[i] = R.flipDir(pat[i], i);
      setPat(it, pat);
      replan();
    };
    PART_ACT[x + 'rfill'] = v => {
      pushHist();
      S.prog.items.forEach(it => setPat(it, R.styleToPattern(v, it.b)));
      replan();
    };
    PART_ACT[x + 'rclear'] = () => {
      pushHist();
      S.prog.items.forEach(it => setPat(it, R.fitPattern(null, it.b)));
      replan();
    };
  });

  const ACT: Record<string, Action> = {
    /* ---- instrument and rig ---- */
    inst: v => {
      S.inst = v as AppState['inst'];
      S.vsel = 0;
    },
    // Guitar, Bass or Keys chosen while the drums are showing: that instrument, on the page you were on
    instgo: v => {
      if (v !== 'guitar' && v !== 'bass' && v !== 'keys') return;
      S.inst = v;
      S.vsel = 0;
      M.vpick = false;
      if (S.view === 'rhythm') go((M.back && M.back !== 'rhythm' ? M.back : 'chords') as View);
    },
    tuning: v => {
      (S.tun as Record<string, string>)[S.inst] = v;
      S.vsel = 0;
    },
    frets: v => {
      S.frets = +v;
      S.rstart = Math.min(S.rstart, S.frets - 3);
    },
    lab: v => {
      S.lab = v;
    },
    lefty: () => {
      S.lefty = !S.lefty;
    },
    rig: () => {
      M.rigOpen = !M.rigOpen;
    },
    // a root button: the root, or on the Progression page the key; tapping the current one again swaps its spelling (C♯ / D♭)
    root: v => {
      const pc = +v,
        names = T.ROOTS[pc],
        key = S.view === 'progressions';
      const cur = key ? S.prog.key : S.root;
      let nm = names[0];
      if (T.pc(cur) === pc && names.length > 1) nm = names[(names.indexOf(cur) + 1) % names.length];
      if (key) S.prog.key = nm;
      else {
        S.root = nm;
        S.vsel = 0;
      }
      if (!key) previewCurrent();
    },

    /* ---- chords ---- */
    chord: v => {
      S.chord = v;
      S.vsel = 0;
      previewCurrent();
    },
    reg: v => {
      S.reg = v;
      S.vsel = 0;
    },
    sset: v => {
      S.sset = v;
      S.vsel = 0;
    },
    inv: () => {
      S.inv = !S.inv;
      S.vsel = 0;
    },
    open: () => {
      S.open = !S.open;
      S.vsel = 0;
    },
    ghost: () => {
      S.ghost = !S.ghost;
    },
    vsel: v => {
      S.vsel = +v;
      playVoicing();
    },
    kv: v => {
      S.kv = v;
      playVoicing();
    },
    vstep: v => {
      const n = STG.chordList(S).length;
      if (n) {
        S.vsel = (S.vsel + +v + n) % n;
        playVoicing();
      }
    },
    playv: () => playVoicing(),
    toarp: () => {
      if (T.CH[S.chord]) {
        S.arp = S.chord;
        S.apos = '0';
      }
      M.sheet = null;
      go('arpeggios');
    },
    tochord: () => {
      S.chord = S.arp;
      S.vsel = 0;
      go('chords');
    },
    addprog: () => {
      pushHist();
      const semi = (T.pc(S.root) - T.pc(S.prog.key) + 12) % 12;
      S.prog.items.push(newItem(semi, S.chord));
      S.prog.sel = S.prog.items.length - 1;
      H.toast(`Added ${T.chordName(S.root, S.chord)} to your progression`);
    },

    /* ---- scales ---- */
    toscale: v => {
      S.scale = v;
      S.spos = 'all';
      go('scales');
    },
    scale: v => {
      S.scale = v;
      const n = SH.scalePosList(S).length;
      if (S.spos !== 'all' && S.spos !== 'range' && +S.spos >= n) S.spos = n ? '0' : 'all';
    },
    ssys: v => {
      S.ssys = v;
      if (S.spos !== 'all' && S.spos !== 'range') S.spos = SH.scalePosList(S).length ? '0' : 'all';
    },
    sov: () => {
      S.sov = !S.sov;
    },
    relmode: v => {
      const [r, id] = v.split('|');
      S.root = r;
      S.scale = id;
    },
    spos: v => {
      S.spos = v;
    },
    pstep: v => {
      const n = SH.scalePosList(S).length;
      if (!n) return;
      const cur = S.spos === 'all' || S.spos === 'range' ? -1 : +S.spos;
      S.spos = String((((cur + +v) % n) + n) % n);
    },
    rstart: v => {
      S.rstart = +v;
    },
    rwidth: v => {
      S.rwidth = +v;
    },
    gochord: v => {
      const [r, q] = v.split('|');
      S.root = r;
      S.chord = q;
      S.vsel = 0;
      go('chords');
      playVoicing();
    },
    playscale: () => {
      P.playRun('scale');
      return 'norender';
    },
    // how scales and arpeggios play
    rpat: v => {
      S.rpat = v;
    },
    rspeed: v => {
      S.rspeed = v;
    },
    rswing: v => {
      S.rswing = +v;
    },
    pswing: v => {
      S.groove.swing = +v;
    },
    rloop: () => {
      S.rloop = !S.rloop;
      if (NOW.run) NOW.run.once = !S.rloop;
    },
    // switch every note of the shape back on
    nreset: () => {
      const k = runKind();
      if (k) SH.resetNotes(S, k);
    },

    /* ---- arpeggios and the builder ---- */
    arp: v => {
      // one of the written ones ("w:" and its id; the one not saved yet has no id): it goes on show in place of a stock one
      if (v.startsWith('w:')) {
        const sh = M.sheets.find(x => 'w:' + x.id === v);
        if (sh && !(M.sheet && M.sheet.cur.id === sh.id)) showSheet(sh);
        return;
      }
      if (M.sheet) stopRun();
      M.sheet = null;
      S.arp = v;
      if (M.builder) M.builder = null;
      previewCurrent('arp');
    },
    apos: v => {
      S.apos = v;
    },
    aw: v => {
      S.aw = +v;
    },
    astep: v => {
      const n = T.CH[S.arp].pcset.length,
        cur = S.apos === 'all' ? -1 : +S.apos;
      S.apos = String((((cur + +v) % n) + n) % n);
    },
    playarp: () => {
      P.playRun('arp');
      return 'norender';
    },
    bnew: () => {
      M.builder = { name: '', iv: ['3', '5'], prevArp: S.arp };
      syncDraft();
    },
    btog: v => {
      const b = M.builder as Builder,
        i = b.iv.indexOf(v);
      if (i >= 0) b.iv.splice(i, 1);
      else b.iv.push(v);
      b.iv.sort((p, q) => ivOrder(p) - ivOrder(q));
      syncDraft();
    },
    bname: v => {
      (M.builder as Builder).name = v;
      return 'norender';
    },
    bsave: () => {
      const b = M.builder;
      if (!b || b.iv.length < 2) return;
      const name = b.name.trim() || 'Custom ' + (M.arps.length + 1);
      const iv = ['1'].concat(b.iv);
      if (b.editId) {
        const a = M.arps.find(x => x.id === b.editId) as OwnArp;
        a.name = name;
        a.iv = iv;
        regArp(a);
        S.arp = a.id;
      } else {
        const a = { id: 'u' + H.clock().toString(36), name, iv };
        M.arps.push(a);
        regArp(a);
        S.arp = a.id;
      }
      H.keep('arps', M.arps);
      M.builder = null;
      H.toast(`Saved “${name}”`);
    },
    bcancel: () => {
      S.arp = (M.builder as Builder).prevArp;
      M.builder = null;
    },
    bedit: v => {
      const a = M.arps.find(x => x.id === v) as OwnArp;
      M.builder = { name: a.name, iv: a.iv.filter(x => x !== '1'), prevArp: S.arp, editId: a.id };
      syncDraft();
    },
    bdel: v => {
      M.arps = M.arps.filter(x => x.id !== v);
      H.keep('arps', M.arps);
      if (S.arp === v) S.arp = 'm7';
      H.toast('Arpeggio deleted');
    },

    /* ---- written arpeggios ---- */
    // a blank sheet for the instrument on show; the dots number the notes in the order written
    shtnew: () => {
      stopRun();
      M.builder = null;
      if (S.arp === 'udraft') S.arp = 'm7';
      M.sheet = { cur: SHT.blank(place()), edit: true, sel: -1, ask: false };
      S.lab = 'seq';
    },
    // a tap on the neck or the keyboard while writing: the next note, or the last one taken off again
    shttap: v => {
      const o = M.sheet;
      if (!o || !o.edit) return 'norender';
      // a blank sheet is for whatever instrument is on show when its first note is written
      if (!o.cur.notes.length) Object.assign(o.cur, { ...SHT.blank(place()), id: o.cur.id, name: o.cur.name, at: o.cur.at });
      const at = place(),
        m = SHT.midiOf(v, at.open);
      if (SHT.problem(o.cur, at) || m == null) return 'norender';
      const r = SHT.tap(o.cur, v);
      if (r === 'full') {
        H.toast(`A written arpeggio holds ${SHT.SHEET_MAX.notes} notes at most`);
        return 'norender';
      }
      o.sel = -1;
      sheetRoot(o);
      if (r === 'add') A.play([m], S.inst, { vel: 0.8 });
    },
    shtundo: () => {
      const o = writing();
      if (!o) return;
      SHT.undo(o.cur);
      o.sel = -1;
      sheetRoot(o);
    },
    shtclear: () => {
      const o = writing();
      if (!o) return;
      stopRun();
      SHT.clear(o.cur);
      o.sel = -1;
    },
    // a note picked in the list above the instrument (again: let go of it); then what is done to it
    shtsel: v => {
      const o = writing(),
        i = +v;
      if (!o || !Number.isInteger(i) || i < 0 || i >= o.cur.notes.length) return;
      o.sel = o.sel === i ? -1 : i;
      const m = SHT.midiOf(o.cur.notes[i], place().open);
      if (o.sel === i && m != null) A.play([m], S.inst, { vel: 0.8 });
    },
    shtroot: () => {
      const o = writing();
      if (!o || o.sel < 0) return;
      SHT.setRoot(o.cur, o.sel);
      sheetRoot(o);
    },
    shtfing: v => {
      const o = writing();
      if (o && o.sel >= 0) SHT.setFinger(o.cur, o.sel, +v);
    },
    shtdel: () => {
      const o = writing();
      if (!o || o.sel < 0) return;
      SHT.removeAt(o.cur, o.sel);
      o.sel = -1;
      sheetRoot(o);
    },
    shtname: v => {
      if (M.sheet) M.sheet.cur.name = v.slice(0, SHT.SHEET_MAX.name);
      return 'norender';
    },
    // keep it: a new one joins the list, a saved one is replaced; then it is shown, and follows the root
    shtsave: () => {
      const o = writing();
      if (!o || o.cur.notes.length < 2) return;
      const i = M.sheets.findIndex(x => x.id === o.cur.id);
      if (i < 0 && M.sheets.length >= SHT.SHEET_MAX.count) {
        H.toast(`You have ${SHT.SHEET_MAX.count} written arpeggios, the most Studio keeps — delete one first`);
        return;
      }
      const at = H.clock(),
        name = SHT.freeName(o.cur.name.trim() || SHT.defaultName(SHT.look(o, place(), S.root)), M.sheets, o.cur.id);
      const sh: SHT.Sheet = { ...o.cur, name, at, id: i < 0 ? 'w' + at.toString(36) + H.rand() : o.cur.id };
      if (i < 0) M.sheets.push(sh);
      else M.sheets[i] = sh;
      H.keep('sheets', M.sheets);
      M.sheet = SHT.openSheet(sh);
      sheetRoot(M.sheet);
      H.toast(i < 0 ? `Saved “${name}”` : `Updated “${name}”`);
    },
    // change a saved one: it goes back to where it was written
    shtedit: () => {
      const o = M.sheet;
      if (!o || o.edit || SHT.problem(o.cur, place())) return;
      stopRun();
      o.edit = true;
      o.ask = false;
      sheetRoot(o);
    },
    // stop writing: a saved one goes back to how it was saved, a new one is dropped
    shtcancel: () => {
      const o = M.sheet;
      if (!o) return;
      stopRun();
      const sh = M.sheets.find(x => x.id === o.cur.id);
      if (sh) showSheet(sh);
      else M.sheet = null;
    },
    shtdup: () => {
      const o = M.sheet,
        sh = o && M.sheets.find(x => x.id === o.cur.id);
      if (!sh) return;
      if (M.sheets.length >= SHT.SHEET_MAX.count) {
        H.toast(`You have ${SHT.SHEET_MAX.count} written arpeggios, the most Studio keeps — delete one first`);
        return;
      }
      const at = H.clock(),
        copy = SHT.copyOf(sh, M.sheets, 'w' + at.toString(36) + H.rand(), at);
      M.sheets.push(copy);
      H.keep('sheets', M.sheets);
      const root = S.root;
      showSheet(copy);
      S.root = root; // the copy stays on the root the original was showing on
      H.toast(`Copied as “${copy.name}”`);
    },
    // Delete asks first, in the page; then Delete again, or Keep
    shtask: () => {
      if (M.sheet && M.sheets.some(x => x.id === (M.sheet as SHT.SheetOpen).cur.id)) M.sheet.ask = true;
    },
    shtkeep: () => {
      if (M.sheet) M.sheet.ask = false;
    },
    shtdelete: () => {
      const o = M.sheet;
      if (!o || !o.ask) return;
      stopRun();
      M.sheets = M.sheets.filter(x => x.id !== o.cur.id);
      H.keep('sheets', M.sheets);
      M.sheet = null;
      H.toast(`Deleted “${o.cur.name}”`);
    },
    // set the instrument up the way the sheet on show was written: the instrument, its tuning, enough frets
    shtfit: () => {
      const o = M.sheet;
      if (!o || !o.cur.notes.length) return;
      S.inst = o.cur.inst;
      S.vsel = 0;
      if (o.cur.inst !== 'keys') {
        if (o.cur.tun) (S.tun as Record<string, string>)[o.cur.inst] = o.cur.tun;
        const top = Math.max(...o.cur.notes.map(k => (SHT.parse(k) as { f: number }).f));
        if (top > S.frets) S.frets = [12, 15, 17, 22, 24].find(n => n >= top) || 24;
      }
      if (!SHT.problem(o.cur, place())) sheetRoot(o);
    },

    /* ---- saved shapes ---- */
    shname: v => {
      M.shapeName = v;
      return 'norender';
    },
    shsave: v => {
      saveShape(v as SH.ShapeKind);
    },
    shload: v => {
      loadShape(v);
    },
    shdel: v => {
      const o = M.shapes.find(x => x.id === v);
      M.shapes = M.shapes.filter(x => x.id !== v);
      H.keep('shapes', M.shapes);
      if (o) H.toast(`Deleted “${o.name}”`);
    },

    /* ---- the progression: its chords ---- */
    pmode: v => {
      S.prog.mode = v;
      S.prog.items.forEach(it => (it.iv = ivFor(it.semi)));
    },
    psev: v => {
      S.prog.sev = v === '1';
    },
    ptrans: v => {
      const pc = (T.pc(S.prog.key) + +v + 12) % 12;
      S.prog.key = T.ROOTS[pc][0];
    },
    // add a chord after the selected one
    padd: v => {
      const { semi, q } = parseSQ(v);
      pushHist();
      const at = S.prog.items.length ? S.prog.sel + 1 : 0;
      S.prog.items.splice(at, 0, newItem(semi, q));
      S.prog.sel = at;
      hearSQ(semi, q);
    },
    pnext: (v, el) => ACT.padd(v, el),
    // replace the selected chord
    psub: v => {
      const { semi, q } = parseSQ(v);
      pushHist();
      const it = S.prog.items[S.prog.sel];
      Object.assign(it, { semi, q, iv: ivFor(semi) });
      delete it.vo;
      hearSQ(semi, q);
    },
    // insert a chord before the selected one
    pbefore: v => {
      const { semi, q } = parseSQ(v);
      pushHist();
      const it = S.prog.items[S.prog.sel];
      let nb = 2;
      if (it.b >= 2) {
        nb = Math.floor(it.b / 2);
        it.b -= nb;
      } // steal half the time from the target chord
      S.prog.items.splice(S.prog.sel, 0, newItem(semi, q, nb));
      S.prog.sel += 1;
      hearSQ(semi, q);
    },
    hear: v => {
      const { semi, q } = parseSQ(v);
      hearSQ(semi, q);
      return 'norender';
    },
    psel: v => {
      S.prog.sel = +v;
      const it = S.prog.items[+v];
      if (it && NOW.playing !== 'prog') A.play(PG.vMidis(PG.progVoicings(ctx())[+v]), S.inst);
    },
    pbeats: (v, el) => {
      pushHist();
      S.prog.items[+(el.dataset.i as string)].b = +v;
    },
    pmove: v => {
      const [i, d] = v.split('|').map(Number),
        j = i + d,
        it = S.prog.items;
      if (j < 0 || j >= it.length) return;
      pushHist();
      [it[i], it[j]] = [it[j], it[i]];
      S.prog.sel = j;
    },
    pdel: v => {
      pushHist();
      S.prog.items.splice(+v, 1);
      S.prog.sel = Math.max(0, Math.min(S.prog.sel, S.prog.items.length - 1));
    },
    pundo: () => {
      if (M.hist.length) {
        const h = JSON.parse(M.hist.pop() as string);
        if (Array.isArray(h)) {
          S.prog.items = h;
          S.prog.sel = Math.min(S.prog.sel, Math.max(0, S.prog.items.length - 1));
        } else {
          // a tool of the Write page, or a jam form: everything it changed goes back
          const Pr = S.prog;
          Object.assign(Pr, {
            key: h.key,
            mode: h.mode,
            sev: h.sev,
            sel: h.sel,
            tempo: h.tempo,
            items: h.items,
            bass: h.bass,
            from: h.from
          });
          Pr.parts.guitar.comp = h.gc;
          Pr.parts.keys.comp = h.kc;
          Pr.mix.drums.m = h.dm;
          S.groove = h.groove;
          if (typeof h.jf === 'string') S.jam.form = h.jf;
          if (h.jp) S.jam.parts = cleanJam({ parts: h.jp }).parts;
          P.applyMix();
        }
      }
    },
    pclear: () => {
      if (!S.prog.items.length) return;
      pushHist();
      S.prog.items = [];
      S.prog.sel = 0;
      P.stopAll();
      H.toast('Cleared — Undo brings it back');
    },
    // the strip's Play: the progression; on the Song map, the song on show. While a song plays it is Stop, on any page.
    pplay: () => {
      if (NOW.playing === 'song') {
        P.stopAll();
        return;
      }
      if (S.view === 'songmap' && !M.page) P.playSong();
      else P.playProg();
      return 'norender';
    },
    // the Song map: play the song from a section (v: its number), or stop it (v: '')
    smplay: v => {
      if (v === '') {
        if (NOW.playing === 'song') P.stopAll();
        return;
      }
      P.playSong(Math.max(0, Math.floor(+v) || 0));
      return 'norender';
    },
    // a section of the song on show goes to the session, with the song's key and tempo, and Rehearsal (or Jam) opens.
    // Undo brings the session back.
    smsend: v => sendSection(v, 'progressions'),
    smjam: v => sendSection(v, 'jam'),
    pexport: () => {
      H.exportProg();
      return 'norender';
    },
    pchord: () => {
      const it = S.prog.items[S.prog.sel];
      if (it) A.play(PG.vMidis(PG.progVoicings(ctx())[S.prog.sel]), S.inst);
      return 'norender';
    },
    openchord: () => {
      const it = S.prog.items[NOW.idx >= 0 ? NOW.idx : S.prog.sel];
      if (!it) return;
      S.root = PG.chordRoot(S.prog.key, it);
      S.chord = it.q;
      S.vsel = 0;
      go('chords');
    },

    /* ---- the voicing pop-up: pick the shape a chord of the progression uses ---- */
    pvpick: () => {
      M.vpick = !M.vpick;
    },
    pvclose: () => {
      M.vpick = false;
    },
    pvreg: v => {
      M.pvReg = v;
    },
    pvinv: () => {
      M.pvInv = !M.pvInv;
    },
    pvstep: (v, el) => {
      const n = S.prog.items.length;
      if (n) S.prog.sel = (((S.prog.sel + +v) % n) + n) % n;
      ACT.pchord(v, el);
    },
    pvset: v => {
      const it = S.prog.items[S.prog.sel];
      if (!it) return;
      pushHist();
      it.vo = Object.assign({}, it.vo, { [vKey()]: v });
      const open = SH.tuningOf(S).midi;
      A.play(
        v
          .split(',')
          .map(Number)
          .map((f, s) => (f < 0 ? null : open[s] + f))
          .filter((m): m is Midi => m != null),
        S.inst
      );
    },
    pvauto: (v, el) => {
      const it = S.prog.items[S.prog.sel];
      if (!it || !it.vo || !it.vo[vKey()]) return;
      pushHist();
      it.vo = Object.assign({}, it.vo);
      delete it.vo[vKey()];
      ACT.pchord(v, el);
    },
    pvautoall: () => {
      pushHist();
      S.prog.items.forEach(it => {
        if (it.vo) {
          it.vo = Object.assign({}, it.vo);
          delete it.vo[vKey()];
        }
      });
    },

    /* ---- the progression: how it plays ---- */
    ptempo: v => {
      S.prog.tempo = +v;
      A.setTempo(+v);
      H.echo.tempo(v);
      save();
      return 'norender';
    },
    ploop: () => {
      S.prog.loop = !S.prog.loop;
    },
    pbass: v => {
      S.prog.bass = v;
      if (v === 'off' && S.prog.follow === 'bass') S.prog.follow = 'chords';
      if (v !== 'off' && !NOW.playing) {
        const it = S.prog.items[S.prog.sel];
        if (it) hearBass(it, S.prog.items[S.prog.sel + 1] || it, 4);
      }
    },
    // what the instrument follows; asking for a part that is not playing switches it on
    pfollow: v => {
      if (v === 'bass' && S.prog.bass === 'off') {
        S.prog.bass = 'rootfifth';
        S.prog.mtab = 'bass';
        H.toast('Bass now plays root & fifth — pick another line on the Bass page, under Band');
      }
      if (v === 'run' && !runPart()) {
        const k = S.inst === 'keys' ? 'keys' : 'guitar';
        Object.assign(S.prog.parts[k], { role: 'run', lead: 'arp' });
        S.prog.mtab = k;
        H.toast(`${k === 'keys' ? 'Keys' : 'Guitar'} now plays arpeggios — change it under Mix & backing`);
      }
      S.prog.follow = v;
      NOW.lead = null;
    },
    mtab: v => {
      S.prog.mtab = v;
    },
    pbhear: () => {
      const i = NOW.idx >= 0 ? NOW.idx : S.prog.sel,
        it = S.prog.items[i];
      if (!it) return 'norender';
      hearBass(it, S.prog.items[(i + 1) % S.prog.items.length], it.b, 'bass~');
      return 'norender';
    },
    plrun: () => {
      const ci = NOW.idx >= 0 ? NOW.idx : S.prog.sel,
        L = PG.leadFor(ctx(), ci);
      A.seq(PG.runSeqFor(ctx(), ci, L.part), L.part, 0.18);
      return 'norender';
    },

    /* ---- the library and saved progressions ---- */
    preset: v => {
      const p = PRESETS[+v];
      pushHist();
      P.stopAll();
      const msg = loadLib(p);
      showPSec('p-prog');
      H.toast(msg);
    },
    libappend: v => {
      const p = PRESETS[+v];
      pushHist();
      p.items.forEach(([s, q, b]) => S.prog.items.push(newItem(s, q, b)));
      H.toast(`Added “${p.name}” to the end`);
    },
    libhear: v => {
      P.audition(+v);
      return 'norender';
    },
    libcat: v => {
      S.prog.libcat = v;
    },
    libq: v => {
      M.libQuery = v;
      H.redrawLibrary();
      return 'norender';
    },
    pfeel: () => {
      S.prog.feel = !S.prog.feel;
    },
    pname: v => {
      M.progName = v;
      return 'norender';
    },
    psave: () => {
      if (!S.prog.items.length) {
        H.toast('Add some chords first');
        return;
      }
      const name = M.progName.trim() || `${T.pretty(S.prog.key)} progression ${M.progs.length + 1}`;
      const ex = M.progs.findIndex(p => p.name === name),
        rec = { name, key: S.prog.key, mode: S.prog.mode, items: clone(S.prog.items), tempo: S.prog.tempo };
      if (ex >= 0) M.progs[ex] = rec;
      else M.progs.push(rec);
      H.keep('progs', M.progs);
      M.progName = '';
      H.toast(`Saved “${name}”`);
    },
    pload: v => {
      const p = M.progs[+v];
      pushHist();
      P.stopAll();
      Object.assign(S.prog, { key: p.key, mode: p.mode, items: clone(p.items), tempo: p.tempo || S.prog.tempo, sel: 0 });
      PARTS.forEach(([k]) => {
        if (S.prog.items.some(it => R.hasHits(it.rh && it.rh[k]))) S.prog.parts[k].comp = 'custom';
      });
    },
    pdelsaved: v => {
      M.progs.splice(+v, 1);
      H.keep('progs', M.progs);
    },

    /* ---- pages and panel sections ---- */
    // the panel's tabs, and links to a section ("Browse library")
    ptab: v => {
      showPSec(v);
    },
    dtab: v => pickSec(PN.dSel(S, S.view), v),
    // a chord chip in the session strip: on the Progression page it selects the chord (again: its voicings);
    // on other pages it opens that chord's voicings straight away
    sgo: (v, el) => {
      const i = +v,
        Pr = S.prog,
        same = M.vpick && Pr.sel === i;
      if (!M.vpick) M.vtab = 'voicing'; // a chord opens on its voicing (on the keyboard: its ideas)
      if (S.view === 'progressions' && !M.page && Pr.sel !== i) ACT.psel(v, el);
      else Pr.sel = i;
      M.vpick = !same;
    },
    // the pop-up's tabs: Voicing, Ideas, Build from the key, Scales & next steps
    vtab: v => {
      M.vtab = v;
    },
    // from the pop-up: a scale that fits the chord, its arpeggio, or the chord itself, on its own page
    pvscale: v => {
      const it = S.prog.items[S.prog.sel];
      if (!it || !T.SC[v]) return;
      S.root = PG.chordRoot(S.prog.key, it);
      S.scale = v;
      S.spos = 'all';
      M.vpick = false;
      M.refOpen = true;
      go('scales');
    },
    pvarp: () => {
      const it = S.prog.items[S.prog.sel];
      if (!it) return;
      S.root = PG.chordRoot(S.prog.key, it);
      if (T.CH[it.q]) {
        S.arp = it.q;
        S.apos = '0';
      }
      M.vpick = false;
      M.refOpen = true;
      M.sheet = null;
      go('arpeggios');
    },
    pvchord: () => {
      const it = S.prog.items[S.prog.sel];
      if (!it) return;
      S.root = PG.chordRoot(S.prog.key, it);
      S.chord = it.q;
      S.vsel = 0;
      M.vpick = false;
      M.refOpen = true;
      go('chords');
    },
    // "+ chord": the pop-up, on Build from the key
    sadd: () => {
      M.vtab = 'build';
      M.vpick = true;
    },
    sopen: () => {
      M.vpick = false;
      showPSec('p-prog');
      go('progressions');
    },
    nav: v => {
      M.vpick = false;
      M.keyPop = false;
      // the Repertoire, the Library and the Mix stand in the middle, in place of the instrument (again: back to the page)
      if (v === 'saved') v = 'repertoire';
      // Help opens at the guide's section about the page it was asked from
      if (v === 'help' && M.page !== 'help') M.helpAt = helpFor(S.view, M.page);
      if (v === 'repertoire' || v === 'library' || v === 'mix' || v === 'help') {
        M.page = M.page === v ? '' : v;
        // each sits in a group of the rail, which shows open: Progressions in Reference, Saved in Repertoire, the Mix in Band
        if (v === 'library') M.refOpen = true;
        if (v === 'repertoire') M.repOpen = true;
        if (v === 'mix') M.rigOpen = true;
        return;
      }
      // the Workshop opens on the part of it last on show
      if (v === 'workshop') v = S.shop === 'improvise' ? 'improvise' : 'write';
      if (!VIEWS.includes(v as View)) return;
      if (v === 'progressions') showPSec('p-prog'); // the Progression entry always shows the progression itself
      if (v === 'chords' || v === 'scales' || v === 'arpeggios' || v === 'reading' || v === 'exercises') M.refOpen = true;
      if (v === 'notebook' || v === 'songmap') M.repOpen = true;
      if (v === 'jam') M.rigOpen = true;
      go(v as View);
    },
    // the rail's Reference group (Chords, Scales, Arpeggios, Progressions, Reading), its Repertoire group (Saved, Notebook)
    // and its Band group (the four instruments, Mix, Jam) fold open and shut
    ref: () => {
      M.refOpen = !M.refOpen;
    },
    rep: () => {
      M.repOpen = !M.repOpen;
    },
    // an instrument picked under Rig: it becomes the instrument on show, and its page (set-up, sound, what it plays
    // in the band) stands in the middle. The drums' page is the step grid.
    rigsel: v => {
      M.vpick = false;
      M.rigOpen = true;
      if (v === 'drums') {
        S.prog.mtab = 'drums';
        // (the Exercises page follows: it shows the drums' exercises until another instrument is picked)
        S.ex.drums = true;
        go('rhythm');
        return;
      }
      if (v !== 'guitar' && v !== 'bass' && v !== 'keys') return;
      S.ex.drums = false;
      if (S.view === 'rhythm') go((M.back && M.back !== 'rhythm' ? M.back : 'chords') as View);
      S.inst = v;
      S.vsel = 0;
      S.prog.mtab = v;
      M.page = 'rig';
    },
    pageclose: () => {
      M.page = '';
    },
    // opened from the Repertoire
    repprog: (v, el) => {
      if (!M.progs[+v]) return;
      ACT.pload(v, el);
      showPSec('p-prog');
      go('progressions');
    },
    repshape: (v, el) => {
      M.page = '';
      M.refOpen = true;
      ACT.shload(v, el);
    },
    // a written arpeggio picked in the Repertoire: it goes on show on the Arpeggios page
    repsheet: (v, el) => {
      if (!M.sheets.some(x => x.id === v)) return;
      M.refOpen = true;
      go('arpeggios');
      ACT.arp('w:' + v, el);
    },
    reparp: (v, el) => {
      if (!T.CH[v]) return;
      M.refOpen = true;
      go('arpeggios');
      ACT.arp(v, el);
    },
    repnew: (v, el) => {
      M.refOpen = true;
      go('arpeggios');
      ACT.bnew(v, el);
    },
    repedit: (v, el) => {
      if (!M.arps.some(x => x.id === v)) return;
      M.refOpen = true;
      go('arpeggios');
      ACT.bedit(v, el);
    },
    goedit: () => {
      go('rhythm');
    },
    // a saved groove picked in the Library: load it and show the drums
    libgroove: (v, el) => {
      if (!M.grooves[+v]) return;
      ACT.gload(v, el);
      go('rhythm');
    },
    goprog: () => {
      S.prog.mix.drums.m = false;
      P.applyMix();
      go('progressions');
    },

    /* ---- the session key's pop-over: the circle of fifths, on every page ---- */
    keypop: () => {
      M.keyPop = !M.keyPop;
      M.vpick = false;
    },
    kshow: v => {
      M.keyShow = v === 'sig' ? 'sig' : 'chords';
    },
    // a slice of the circle: a major key (outside) or a minor key (inside) becomes the session's key
    ckey: (v, el) => {
      const k = RD.sessionKeyFor(v);
      if (!k) {
        H.toast('Studio has no key of that name: it is the same notes as B major');
        return;
      }
      S.prog.key = k.tonic;
      ACT.pmode(k.mode, el);
    },

    /* ---- the Reading page: the reference (Learn) and the trainer (Practise) ---- */
    rmode: v => {
      if (v !== 'learn' && v !== 'quiz') return;
      S.read.mode = v;
      stopRead();
    },
    rtopic: v => {
      if (!has(READ_TOPICS, v)) return;
      S.read.topic = v;
      stopRead();
    },
    rshow: v => {
      if (has(READ_SHOWS, v)) S.read.show = v;
    },
    rnames: () => {
      S.read.names = !S.read.names;
    },
    rpos: v => {
      S.read.pos = v === 'all' || RD.positions(S).some(p => p.id === v) ? v : 'all';
    },
    rpat2: v => {
      if (!READ_PATS.some(p => p.id === v)) return;
      S.read.pat = v;
      stopRead();
    },
    rcount: () => {
      S.read.count = !S.read.count;
    },
    rnums: v => {
      if (has(READ_NUMS, v)) S.read.nums = v;
    },
    rplay: () => P.playRead(),
    // a key tapped on the Key signatures circle is only looked at ('' goes back to the session's key)
    rksig: v => {
      S.read.ksig = RD.sectorKey(v) ? v : '';
    },
    // … until it is made the session's key
    rkuse: (_, el) => {
      const K = RD.lookKey(S),
        k = RD.sessionKeyFor((K.mode === 'major' ? 'M:' : 'm:') + K.fifths);
      if (!k) {
        H.toast('Studio has no key of that name: it is the same notes as B major');
        return;
      }
      S.prog.key = k.tonic;
      ACT.pmode(k.mode, el);
      S.read.ksig = '';
    },
    // a note tapped on the staff: it becomes the note on show, and sounds
    rpick: v => {
      const m = +v;
      if (!RD.range(S, null).includes(m)) return;
      M.read.pick = m;
      A.play([m], S.inst, { vel: 0.8 });
    },
    rtab: v => {
      const ph = RD.tabPhrase(S),
        i = Math.floor(+v);
      if (!ph[i]) return;
      M.read.tabsel = i;
      A.play([ph[i].m], S.inst, { vel: 0.8 });
    },
    // a fret or key tapped on the instrument ("2:3" string and fret, "k:60" a key): the answer to Find it, or the note on show
    rtap: v => {
      const m = RD.tapMidi(S, v);
      if (m == null) return;
      A.play([m], S.inst, { vel: 0.8 });
      if (RD.quizOn(S)) RD.answerTap(S, M.read, v, H.clock());
      else if (RD.topicOf(S) === 'notes') M.read.pick = m;
    },
    rdrill: v => {
      if (has(READ_DRILLS, v)) S.read.drill = v;
    },
    rclef: v => {
      if (has(READ_CLEFS, v)) S.read.clef = v;
    },
    rrange: v => {
      if (has(READ_RANGES, v)) S.read.range = v;
    },
    racc: v => {
      if (has(READ_ACCS, v)) S.read.acc = v;
    },
    // an answer chip: a note name or a key
    rans: v => {
      const q = M.read.q;
      if (!q || M.read.ans) return;
      RD.answerChip(S, M.read, v, H.clock());
      if (q.drill === 'name') A.play([q.m], S.inst, { vel: 0.8 });
    },
    rnext: () => {
      RD.ensure(S, M.read, H.random ? H.random() : Math.random(), H.clock(), true);
    },
    rreset: () => {
      S.read.spots = {};
      H.toast('Slow spots cleared');
    },

    /* ---- the Improvise page: what the instrument shows, the drill, the reference panel ---- */
    // the notes on show; pentatonic and blues have their own positions, so the one nearest the old one is kept
    inotes: v => {
      if (!has(IMP_NOTES, v)) return;
      const was = IM.position(S);
      S.imp.notes = v;
      if (was) {
        const ps = IM.positions(S);
        S.imp.pos = ps.length
          ? String(ps.map((p, i) => [Math.abs(p.lo - was.lo), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1])
          : 'all';
      }
    },
    ipos: v => {
      S.imp.pos = v === 'all' || IM.positions(S)[+v] ? v : 'all';
    },
    iahead: () => {
      S.imp.ahead = !S.imp.ahead;
    },
    ipass: () => {
      S.imp.pass = !S.imp.pass;
    },
    ilab: v => {
      if (has(IMP_LABS, v)) S.imp.lab = v;
    },
    idrill: v => {
      if (has(IMP_DRILLS, v)) S.imp.drill = v;
    },
    // a sheet of the reference panel (a lick on the instrument goes with the sheet it came from)
    isheet: v => {
      if (S.view === 'jam') {
        if (has(JAM_SHEETS, v)) S.jam.sheet = v;
        return;
      }
      if (!has(IMP_SHEETS, v)) return;
      S.imp.sheet = v;
      M.lick = -1;
    },
    // fold the reference panel away, or open it: the control says which
    iref: v => {
      S.imp.ref = v === 'open' ? 'open' : 'shut';
    },
    // a lick idea: draw it on the instrument (again: take it off)
    ilick: v => {
      const i = +v;
      if (!Number.isInteger(i) || i < 0) return;
      M.lick = M.lick === i ? -1 : i;
    },
    // a chord of the lane, or a row of a sheet: the instrument and the cards turn to it (and it sounds, when the band is not playing)
    isel: v => {
      const i = +v;
      if (!S.prog.items[i]) return;
      S.prog.sel = i;
      if (NOW.playing !== 'prog') A.play(PG.vMidis(PG.progVoicings(ctx())[i]), S.inst);
    },

    /* ---- the Write page: the idea on show, its choices, hearing a version, putting it in the session ---- */
    whalf: v => {
      if (v !== 'prog' && v !== 'solo') return;
      stopAlt();
      S.write.half = v;
      M.write.target = -1;
      M.write.opt = 0;
    },
    widea: v => {
      if (!WRITE_IDEAS.some(x => x[0] === S.write.half && x[2] === v)) return;
      stopAlt();
      if (S.write.half === 'prog') S.write.pidea = v;
      else S.write.sidea = v;
      M.write.target = -1;
      M.write.opt = 0;
    },
    // a chord of the Before row: the tool works on that one
    wtarget: v => {
      stopAlt();
      M.write.target = +v;
      M.write.opt = 0;
    },
    wopt: v => {
      stopAlt();
      M.write.opt = +v || 0;
    },
    // a chord for one step of the skeleton ("step.choice"): it sounds
    wsk: v => {
      const [i, j] = v.split('.').map(Number),
        row = WR.skelRows(S.prog)[i],
        it = row && row.items[j];
      if (!it) return;
      stopAlt();
      M.write.sk[i] = j;
      hearSQ(it.semi, it.q);
    },
    wlib: v => {
      if (!PRESETS[+v]) return;
      stopAlt();
      M.write.lib = +v;
      M.write.chg = 0;
    },
    wchg: v => {
      stopAlt();
      M.write.chg = +v || 0;
    },
    // hear a version once through with the band (again: stop). The session is left as it is.
    whear: v => {
      if (v === 'motif') P.playLine('motif', WR.motifLine(S));
      else if (v === 'arc') P.playAlt('arc', WR.arcProg(S.prog));
      else if (v.startsWith('cad:')) {
        const c = WR.cadences(S.prog)[+v.slice(4)];
        if (c) P.playAlt(v, WR.cadenceProg(S.prog, c));
      } else if (v === 'before' || v === 'after') {
        const t = WR.toolOf(S, M.write);
        if (t && t.ok) P.playAlt(v, { ...t.P, ...(v === 'after' ? t.set : {}), items: v === 'before' ? t.before : t.after, sel: 0 });
      }
      return 'norender';
    },
    // put the tool's result into the session; Undo takes it back
    wapply: () => {
      const t = WR.toolOf(S, M.write),
        id = S.write.pidea;
      if (!t || !t.ok || !t.after.length) return;
      pushFull();
      P.stopAll();
      const items = clone(t.after);
      if (id === 'lib') {
        loadLib(PRESETS[M.write.lib] || PRESETS[0], items);
        if (t.set.from) S.prog.from = t.set.from;
      } else {
        S.prog.items = items;
        if (t.set.bass) S.prog.bass = t.set.bass;
        if (id === 'skel') S.prog.from = 'Skeleton';
        S.prog.sel = Math.max(0, Math.min(items.length - 1, t.chg.length ? t.chg[0] : S.prog.sel));
      }
      Object.assign(M.write, { applied: id, target: -1, opt: 0, chg: 0 });
      H.toast('In the session now. Undo puts back what was there.');
    },
    wundo: (v, el) => {
      stopAlt();
      ACT.pundo(v, el);
      M.write.applied = '';
      M.write.target = -1;
    },
    // the motif: what is done to it, a starting motif, the length a tap adds, and a tap on its grid ("sixteenth|scale step")
    wxf: v => {
      if (!has(WRITE_XF, v)) return;
      stopAlt();
      S.write.xf = v;
    },
    wlen: v => {
      if (has(WRITE_LENS, v)) S.write.len = v;
    },
    wmotif: v => {
      const m = WRITE_MOTIFS.find(x => x[0] === v);
      if (!m) return;
      stopAlt();
      S.write.motif = m[2].map(([s, l, d]) => ({ s, l, d }));
    },
    wcell: v => {
      const [s, d] = v.split('|').map(Number),
        r = WR.editMotif(S.write.motif, s, d, +S.write.len);
      stopAlt();
      if (r.msg) {
        H.toast(r.msg);
        return;
      }
      if (r.motif.some(n => n.s === s && n.d === d)) A.play([WR.motifBase(S) + WR.degSemi(S.prog, d)], S.inst, { vel: 0.8 });
      S.write.motif = r.motif;
    },
    warc: v => {
      if (!WRITE_ARCS.some(x => x[0] === v)) return;
      stopAlt();
      S.write.arc = v;
    },
    // a link out of the Workshop's solo tips: a drill or a sheet of its Improvise part, or trading on the Jam page
    wgo: v => {
      const [k, x] = v.split(':'),
        t = /^t([1248])$/.exec(x || '');
      if (k === 'drill' && has(IMP_DRILLS, x)) S.imp.drill = x;
      else if (k === 'jam' && t) {
        S.jam.band = 'trade';
        S.jam.tlen = t[1];
        if (!S.jam.open.includes('trade')) S.jam.open.push('trade');
        go('jam');
        return;
      } else if (k === 'sheet' && has(IMP_SHEETS, x)) {
        S.imp.sheet = x;
        S.imp.ref = 'open';
      } else return;
      go('improvise');
    },
    // the Workshop's three parts: writing a progression, writing a solo, improvising
    shop: (v, el) => {
      if (v === 'imp') go('improvise');
      else if (v === 'prog' || v === 'solo') {
        ACT.whalf(v, el);
        go('write');
      }
    },

    /* ---- the Jam page ---- */
    // what to jam on: '' the session's chords as they are; a jam form, in its usual key or the session's, with its tempo and
    // feel; "lib:3" a library progression, in the session's key. The band starts. Undo puts back what was there.
    jamform: v => {
      const f = JM.formById(v),
        lib = /^lib:(\d+)$/.exec(v),
        p = lib ? PRESETS[+lib[1]] : null;
      if (p) {
        pushFull(true);
        P.stopAll();
        const msg = loadLib(p);
        S.jam.form = '';
        jamParts();
        P.applyMix();
        H.toast(`${msg} in ${T.pretty(S.prog.key)}. Undo puts back what was there.`);
        P.playProg();
        return;
      }
      // "your own chords": the chords stay, the form's advice goes
      if (!f) {
        if (v === '') S.jam.form = '';
        return;
      }
      pushFull(true);
      P.stopAll();
      const Pr = S.prog,
        key = S.jam.keyIn === 'session' ? Pr.key : f.key;
      Object.assign(Pr, { key, mode: f.mode, items: JM.formItems(f), sel: 0, from: f.name, tempo: f.tempo, bass: f.bass });
      Pr.sev = f.items.some(([, q]) => T.CH[q].pcset.length > 3);
      Pr.parts.guitar.comp = f.gc;
      Pr.parts.keys.comp = f.kc;
      const g = GROOVES.find(x => x.name === f.groove);
      if (g) {
        S.groove = clone(g);
        Pr.mix.drums.m = false;
      }
      S.jam.form = f.id;
      jamParts();
      P.applyMix();
      H.toast(`${f.name} in ${T.pretty(key)} · ${f.groove.toLowerCase()}, ${f.tempo} bpm. Undo puts back what was there.`);
      P.playProg();
    },
    jamundo: (v, el) => {
      if (!jamUndo(M)) return;
      P.stopAll();
      ACT.pundo(v, el);
    },
    // the groove of the jam: a band that is playing starts again with it
    jamgroove: (v, el) => {
      const was = NOW.playing === 'prog';
      if (was) P.stopAll();
      ACT.pgroove(v, el);
      if (was) P.playProg();
    },
    // a feeling to play for: the groove and the bass line that come nearest; the chords, the key and the tempo stay.
    // Undo puts back what was there.
    jamfeel: (v, el) => {
      const f = JB.feelById(v),
        g = f ? JB.feelGroove(f) : '';
      if (!f || !g || !has(BASSLINES, f.line)) return;
      const was = NOW.playing === 'prog';
      pushFull(true);
      if (was) P.stopAll();
      ACT.pgroove(g, el);
      S.prog.bass = f.line;
      S.jam.parts.bass = '';
      H.toast(
        `${f.name}: ${f.groove}, ${(BASSLINES.find(b => b[0] === f.line) as string[])[1].toLowerCase()}. Undo puts back what was there.`
      );
      if (was) P.playProg();
    },
    // the practice routine: "start" and "stop" its clock, "next" for the stage after this one, "go|3" from the fourth stage.
    // Starting it starts the band.
    jamroutine: v => {
      const now = H.clock(),
        go = /^go\|(\d)$/.exec(v);
      if (v === 'stop') M.routine = 0;
      else if (v === 'start') M.routine = now;
      else if (go && JB.ROUTINE[+go[1]]) M.routine = JB.routineFrom(+go[1], now);
      else if (v === 'next' && M.routine) {
        const at = JB.routineAt(M.routine, now);
        M.routine = at.done || at.stage >= JB.ROUTINE.length - 1 ? 0 : JB.routineFrom(at.stage + 1, now);
      } else return;
      if (M.routine && v !== 'next' && NOW.playing !== 'prog' && S.prog.items.length) P.playProg();
    },
    jamkeyin: v => {
      if (has(JAM_KEYIN, v)) S.jam.keyIn = v;
    },
    // the key of the jam: a note name, or "+1" and "-1" to move it a semitone. The chords keep their places in the key.
    jamkey: v => {
      const step = v === '+1' ? 1 : v === '-1' ? 11 : 0,
        key = step ? T.ROOTS[(T.pc(S.prog.key) + step) % 12][0] : v;
      if (!T.ROOTS.some(names => names.includes(key as NoteName))) return;
      S.prog.key = key as NoteName;
      replan();
    },
    // the player's place in the band: that member sits out (the saved band is not changed)
    jamrole: v => {
      if (!has(JAM_ROLES, v)) return;
      S.jam.role = v;
      replan();
    },
    jamband: v => {
      if (has(JAM_BANDS, v)) S.jam.band = v;
      if (v !== 'all' && v !== 'stop' && !S.jam.open.includes(v === 'shape' ? 'shape' : 'trade'))
        S.jam.open.push(v === 'shape' ? 'shape' : 'trade');
    },
    jamunder: v => {
      if (has(JAM_UNDER, v)) S.jam.under = v;
    },
    jamtlen: v => {
      if (has(JAM_TLENS, v)) S.jam.tlen = v;
    },
    jamfirst: v => {
      if (v === 'you' || v === 'band') S.jam.first = v;
    },
    jamanswer: v => {
      if (has(JAM_ANSWERS, v)) S.jam.answer = v;
    },
    // one member of the band for this jam ("bass|out"): in, out, or as the Band pages and the role say
    jammember: v => {
      const [id, x] = v.split('|');
      if (!has(JAM_MEMBERS, id) || !has(JAM_INOUT, x)) return;
      S.jam.members[id] = x;
      replan();
    },
    // the solo order: "add|keys" puts a soloist at the end, "del|2" takes the third one out (one always stays)
    jamorder: v => {
      const [k, x] = v.split('|'),
        o = S.jam.order;
      if (k === 'add' && has(JAM_SOLOISTS, x) && o.length < 8) o.push(x);
      else if (k === 'del' && o[+x] && o.length > 1) o.splice(+x, 1);
    },
    // a section of the long jam: "3|on" switches it in or out (one always stays); its length and its level come from dropdowns
    jamsec: (v, el) => {
      const k = el.dataset.k,
        i = k === undefined ? +v.split('|')[0] : +(el.dataset.i as string),
        sec = S.jam.shape[i];
      if (!sec) return;
      if (k === 'len' && has(JAM_SLENS, v)) sec.len = v;
      else if (k === 'level' && +v >= 1 && +v <= 5) sec.level = Math.round(+v);
      else if (k === undefined && (sec.on ? S.jam.shape.filter(x => x.on).length > 1 : true)) sec.on = !sec.on;
    },
    jamshapereset: () => {
      S.jam.shape = clone(DEF.jam.shape);
    },
    jamcount: v => {
      if (has(JAM_COUNTS, v)) S.jam.count = +v;
    },
    jamending: v => {
      if (has(JAM_ENDINGS, v)) S.jam.ending = v;
    },
    jamchoruses: v => {
      if (JAM_CHORUSES.includes(+v)) S.jam.choruses = +v;
    },
    // the bass line of the jam: "p:std" a line written for the form; anything else one of the band's styles
    jambass: v => {
      const m = /^p:(\w+)$/.exec(v);
      if (m && JAM_PART_BASS.includes(m[1])) S.jam.parts.bass = m[1];
      else if (has(BASSLINES, v)) {
        S.prog.bass = v;
        S.jam.parts.bass = '';
      } else return;
      replan();
    },
    // the chord voicings and rhythm of the jam ('' the band's own), its arpeggios, and what the instrument shows
    jamchords: v => {
      if (v !== '' && !JAM_PART_CHORDS.includes(v)) return;
      S.jam.parts.chords = v;
      replan();
    },
    jamarps: v => {
      if (JAM_PART_ARPS.includes(v)) S.jam.parts.arps = v;
    },
    jamshow: v => {
      if (JAM_PART_SHOW.includes(v)) S.jam.parts.show = v;
      replan();
    },
    // fold a group of the Jam controls open or shut
    jamgrp: v => {
      const o = S.jam.open,
        i = o.indexOf(v);
      if (i >= 0) o.splice(i, 1);
      else if (['parts', 'band', 'trade', 'shape', 'saved'].includes(v)) o.push(v);
    },
    // every choice of the Jam page back to how it starts (the tune and the saved set-ups stay)
    jamreset: () => {
      // (the written parts go back to what the tune was loaded with; a page that never had any stays without)
      const had = S.jam.parts.chords !== '' || S.jam.parts.show !== 'notes';
      S.jam = { ...clone(DEF.jam), form: S.jam.form, open: S.jam.open };
      if (JM.formOf(S) || had) jamParts();
      replan();
    },
    // "last time": the band ends at the end of this time through the form
    jamend: () => {
      P.lastTime();
    },
    // a jam set-up kept under a name: the tune and every choice of the page
    jamname: v => {
      M.jamName = v;
      return 'norender';
    },
    jamsave: () => {
      const Pr = S.prog;
      if (!Pr.items.length) {
        H.toast('Add some chords first');
        return;
      }
      const name = (M.jamName.trim() || `${Pr.from || 'Jam'} in ${T.pretty(Pr.key)}`).slice(0, 60),
        rec: SavedJam = {
          name,
          key: Pr.key,
          mode: Pr.mode,
          items: clone(Pr.items),
          tempo: Pr.tempo,
          bass: Pr.bass,
          gc: Pr.parts.guitar.comp,
          kc: Pr.parts.keys.comp,
          from: Pr.from,
          groove: clone(S.groove),
          jam: clone(S.jam)
        },
        ex = M.jams.findIndex(x => x.name === name);
      if (ex >= 0) M.jams[ex] = rec;
      else M.jams.push(rec);
      H.keep('jams', M.jams);
      M.jamName = '';
      H.toast(`Saved the jam “${name}”`);
    },
    jamload: v => {
      const j = M.jams[+v];
      if (!j) return;
      pushFull(true);
      P.stopAll();
      const Pr = S.prog,
        open = S.jam.open;
      Object.assign(Pr, { key: j.key, mode: j.mode, items: clone(j.items), sel: 0, from: j.from, tempo: j.tempo, bass: j.bass });
      Pr.sev = j.items.some(it => T.CH[it.q].pcset.length > 3);
      Pr.parts.guitar.comp = j.gc;
      Pr.parts.keys.comp = j.kc;
      if (j.groove) S.groove = clone(j.groove);
      // (checked again: a set-up kept from before there were written parts has none)
      S.jam = { ...cleanJam(clone(j.jam)), open };
      H.toast(`Loaded the jam “${j.name}”. Undo puts back the tune that was there.`);
    },
    jamdel: v => {
      const j = M.jams.splice(+v, 1)[0];
      H.keep('jams', M.jams);
      if (j) H.toast(`Deleted the jam “${j.name}”`);
    },

    /* ---- the Songwriter's Notebook: the song on show, its rhymes, its lyric draft, and the title bank ---- */
    nbtool: v => {
      if (NB_TOOLS.some(t => t[0] === v)) S.nb.tool = v;
    },
    nbword: v => {
      S.nb.word = v.slice(0, 40);
    },
    // look a word up from somewhere else on the page: the end of a lyric line, a kept rhyme
    nblook: v => {
      if (!v) return;
      S.nb.word = v.slice(0, 40);
      S.nb.tool = 'rhyme';
    },
    // keep a rhyme with the song, or let it go (the songs are kept under their own key: see songs.ts)
    nbkeep: v => {
      if (!/^[a-z'-]{1,40}$/.test(NB.tidy(v))) return;
      if (SG.keepWord(NB.songOf(S, M.nb), v) === null) H.toast('That is as many rhymes as one song keeps');
      else H.keep('songs', M.nb.book);
    },
    nbsong: v => {
      const i = v === '' ? -1 : +v;
      if (Number.isInteger(i) && i >= 0 && i < M.nb.book.songs.length) S.nb.cur = i;
    },
    nbsongadd: () => {
      const i = SG.addSong(M.nb.book);
      if (i < 0) {
        H.toast('That is as many songs as the Notebook keeps: delete one first');
        return;
      }
      S.nb.cur = i;
      H.keep('songs', M.nb.book);
    },
    nbsongdel: () => {
      const ds = M.nb.book.songs;
      if (ds.length < 2) return;
      if (NOW.playing === 'song') P.stopAll();
      const d = ds.splice(Math.min(ds.length - 1, Math.max(0, S.nb.cur)), 1)[0];
      S.nb.cur = Math.min(S.nb.cur, ds.length - 1);
      H.keep('songs', M.nb.book);
      H.toast(`Deleted “${d.name}”`);
    },
    nbsongname: v => {
      NB.songOf(S, M.nb).name = v.slice(0, 60);
      H.keep('songs', M.nb.book);
    },
    // the whole lyric as one text (the meter check's box): the song's sections are set from it
    nbtext: v => {
      SG.applyText(NB.songOf(S, M.nb), v.slice(0, NB_MAX.text));
      H.keep('songs', M.nb.book);
    },
    nbtitletyped: v => {
      M.nb.typed = v;
      return 'norender';
    },
    // add a title: the one typed, or the prompt or phrase that was tapped
    nbtitleadd: v => {
      const t = (v || M.nb.typed).trim().slice(0, NB_MAX.title),
        ts = S.nb.titles;
      if (!t) return;
      if (ts.some(x => x.t.toLowerCase() === t.toLowerCase())) H.toast('That title is in the bank already');
      else if (ts.length >= NB_MAX.titles) H.toast('The title bank is full: delete one first');
      else ts.unshift({ t, star: false, note: '' });
      if (!v) M.nb.typed = '';
    },
    nbtitleedit: (v, el) => {
      const t = S.nb.titles[+(el.dataset.i as string)];
      if (t) t.t = v.slice(0, NB_MAX.title);
    },
    nbtitlenote: (v, el) => {
      const t = S.nb.titles[+(el.dataset.i as string)];
      if (t) t.note = v.slice(0, NB_MAX.note);
    },
    nbtitlestar: v => {
      const t = v === '' ? undefined : S.nb.titles[+v];
      if (t) t.star = !t.star;
    },
    nbtitledel: v => {
      if (v !== '' && S.nb.titles[+v]) S.nb.titles.splice(+v, 1);
    },
    // the shape of the title prompts, and a new handful of them
    nbshape: v => {
      if (!NB.TITLE_SHAPES.some(x => x[0] === v)) return;
      M.nb.shape = v;
      M.nb.ideas = NB.titleIdeas(v, H.random || Math.random);
    },
    nbideas: () => {
      M.nb.ideas = NB.titleIdeas(M.nb.shape, H.random || Math.random);
    },
    // try loading the dictionary again
    nbload: () => {
      if (M.nb.load === 'failed') M.nb.load = 'idle';
    },

    /* ---- the mixer ---- */
    mixv: (v, el) => {
      const b = el.dataset.bus as string;
      if (b === 'master') S.prog.mix.master = +v / 100;
      else chan(b).v = +v / 100;
      P.applyMix();
      H.echo.mix(el, v);
      save();
      return 'norender';
    },
    mixm: v => {
      chan(v).m = !chan(v).m;
      P.applyMix();
    },
    mixs: v => {
      chan(v).s = !chan(v).s;
      P.applyMix();
    },
    mixreset: () => {
      S.prog.mix = clone(DEF.prog.mix);
      P.applyMix();
    },
    // the drums channel's groove: a stock one (g3) or a saved one (s0)
    pgroove: v => {
      const g = v[0] === 'g' ? GROOVES[+v.slice(1)] : v[0] === 's' ? M.grooves[+v.slice(1)] : null;
      if (!g) return;
      S.groove = clone(g);
      TRACKS.forEach(([id]) => {
        if (!S.groove.tracks[id]) S.groove.tracks[id] = Array(S.groove.steps).fill(0);
      });
      if (NOW.playing === 'prog') {
        P.stopAll();
        H.toast('Groove changed — press Play to restart');
      }
    },

    /* ---- sounds ---- */
    sndp: v => {
      const [part, id] = v.split('|') as [Part, string];
      S.sound[part] = A.soundDefaults(part, id);
      P.applySound();
      if (NOW.playing === 'prog') P.warmPlan();
      P.hearSound(part);
    },
    sndv: (v, el) => {
      const part = el.dataset.part as Part;
      (S.sound[part] as unknown as Record<string, number>)[el.dataset.k as string] = +v;
      A.setSound(part, S.sound[part]);
      H.echo.sound(el, v);
      save();
      return 'norender';
    },
    sndhear: v => {
      P.hearSound(v as Part);
      return 'norender';
    },
    sndreset: v => {
      S.sound[v as Part] = A.soundDefaults(v as Part, S.sound[v as Part].preset);
      P.applySound();
      P.hearSound(v as Part);
    },
    sndname: v => {
      M.soundName = v;
      return 'norender';
    },
    sndsave: v => {
      const name = M.soundName.trim() || `My ${v} ${M.sounds.filter(u => u.part === v).length + 1}`;
      const ex = M.sounds.findIndex(u => u.part === v && u.name === name),
        rec = { name, part: v, s: clone(S.sound[v as Part]) };
      if (ex >= 0) M.sounds[ex] = rec;
      else M.sounds.push(rec);
      H.keep('sounds', M.sounds);
      M.soundName = '';
      H.toast(`Saved “${name}”`);
    },
    sndload: v => {
      const u = M.sounds[+v];
      if (!u) return;
      const part = u.part as Part;
      S.sound[part] = Object.assign(A.soundDefaults(part, u.s.preset), clone(u.s));
      P.applySound();
      P.hearSound(part);
    },
    snddel: v => {
      const u = M.sounds.splice(+v, 1)[0];
      H.keep('sounds', M.sounds);
      if (u) H.toast(`Deleted “${u.name}”`);
    },
    gsnd: v => {
      S.sound.drums = A.soundDefaults('drums', v);
      P.applySound();
      P.hearSound('drums');
    },

    /* ---- drums ---- */
    gplay: () => {
      P.playGroove();
      return 'norender';
    },
    gtempo: v => {
      S.gtempo = +v;
      A.setTempo(+v);
      H.echo.grooveTempo(v);
      save();
      return 'norender';
    },
    gswing: (v, el) => {
      S.groove.swing = +v / 100;
      H.echo.swing(el, v + '%');
      save();
      return 'norender';
    },
    gkit: v => {
      S.gkit = v;
    },

    /* ---- the Exercises page: the hand, the instrument, the exercise and its choices; playing it; the note kept about it ---- */
    exhand: v => {
      if (v !== 'l' && v !== 'r' && v !== 'b') return;
      S.ex.hand = v;
      stopEx();
    },
    // the instrument is the one on show on every page (as when it is picked under Band); the drums are the page's own
    exinst: v => {
      if (v === 'drums') S.ex.drums = true;
      else if (v === 'guitar' || v === 'bass' || v === 'keys') {
        S.ex.drums = false;
        if (S.inst !== v) {
          S.inst = v;
          S.vsel = 0;
          S.prog.mtab = v;
        }
      } else return;
      stopEx();
    },
    expick: v => {
      const x = EXV.shown(S);
      if (!EX.listFor(x.env.inst, x.role).some(d => d.id === v)) return;
      S.ex.pick[x.env.inst + ':' + S.ex.hand] = v;
      stopEx();
    },
    // a variation: "which|value"
    exvar: v => {
      const [id, val] = v.split('|'),
        x = EXV.shown(S),
        vr = EX.varsOf(x.def, x.env).find(q => q.id === id);
      if (vr && vr.items.some(i => i[0] === val)) exOpt().v[id] = val;
    },
    expos: v => {
      const x = EXV.shown(S),
        [lo, hi] = EX.posRangeOf(x.def, x.c);
      if (v !== '' && Number.isInteger(+v) && +v >= lo && +v <= hi) exOpt().pos = +v;
    },
    exstr: v => {
      const x = EXV.shown(S),
        [lo, hi] = EX.strRangeOf(x.def, x.c);
      if (v !== '' && Number.isInteger(+v) && +v >= lo && +v <= hi) exOpt().str = +v;
    },
    exkey: v => {
      const x = EXV.shown(S);
      if (v !== '' && EX.keysOf(x.def, x.c).includes(+v)) exOpt().key = +v;
    },
    extempo: v => {
      if (isFinite(+v)) exOpt().bpm = Math.min(EX.TEMPO_HI, Math.max(EX.TEMPO_LO, Math.round(+v)));
    },
    // Loop is always on while the speed-up is: switching Loop off switches the speed-up off with it
    exloop: () => {
      if (S.ex.up) S.ex.up = S.ex.loop = false;
      else S.ex.loop = !S.ex.loop;
    },
    exup: () => {
      S.ex.up = !S.ex.up;
      if (S.ex.up) S.ex.loop = true;
    },
    exby: v => {
      if (EX.UP_BY.includes(+v)) S.ex.by = +v;
    },
    exevery: v => {
      if (EX.UP_EVERY.includes(+v)) S.ex.every = +v;
    },
    extop: v => {
      if (Number.isInteger(+v) && +v >= EX.TEMPO_LO && +v <= EX.TEMPO_HI) S.ex.top = +v;
    },
    explay: () => P.playEx(),
    // "done today": marks the day and keeps the tempo when it is the best so far (the tempo it has reached, when it is
    // playing with a speed-up); a second tap takes the day's mark off again
    exdone: () => {
      const x = EXV.shown(S),
        today = EX.dayOf(H.clock()),
        l = S.ex.log[x.key] || { best: 0, day: '' };
      if (l.day === today) l.day = '';
      else {
        l.day = today;
        l.best = Math.max(l.best, NOW.playing === 'ex' && NOW.ex ? NOW.ex.bpm : x.bpm);
      }
      if (l.day || l.best) S.ex.log[x.key] = l;
      else delete S.ex.log[x.key];
    },
    // 16 steps ↔ 12: keep each hit at the nearest place
    gsteps: v => {
      const n = +v,
        g = S.groove;
      if (g.steps === n) return;
      TRACKS.forEach(([id]) => {
        const a = g.tracks[id];
        g.tracks[id] = Array.from({ length: n }, (_, i) => a[Math.round((i * g.steps) / n)] || 0);
      });
      g.steps = n;
    },
    gclear: () => {
      TRACKS.forEach(([id]) => (S.groove.tracks[id] = Array(S.groove.steps).fill(0)));
      S.groove.name = 'New groove';
      S.groove.feel = 'Your groove';
    },
    gpreset: v => {
      const g = clone(GROOVES[+v]);
      S.groove = g;
      S.gtempo = g.tempo;
    },
    // a box of the drum grid: rest → hit → accent → rest
    step: v => {
      const [id, i] = v.split('|');
      const a = S.groove.tracks[id];
      a[+i] = (a[+i] + 1) % 3;
      if (a[+i]) A.hit(id, 0, a[+i] === 2 ? 1 : 0.6);
      // a bass line that doubles the bass drum follows the grid as it is edited
      if (id === 'kick' && S.prog.bass === 'kick') replan();
      H.redrawSteps();
      save();
      return 'norender';
    },
    audition: v => {
      A.hit(v, 0, 1);
      return 'norender';
    },
    gname: v => {
      M.grooveName = v;
      return 'norender';
    },
    gsave: () => {
      const name = M.grooveName.trim() || S.groove.name,
        rec = clone(S.groove);
      rec.name = name;
      rec.tempo = S.gtempo;
      const ex = M.grooves.findIndex(x => x.name === name);
      if (ex >= 0) M.grooves[ex] = rec;
      else M.grooves.push(rec);
      S.groove.name = name;
      H.keep('grooves', M.grooves);
      M.grooveName = '';
      H.toast(`Saved “${name}”`);
    },
    gload: v => {
      const g = clone(M.grooves[+v]);
      TRACKS.forEach(([id]) => {
        if (!g.tracks[id]) g.tracks[id] = Array(g.steps).fill(0);
      });
      S.groove = g;
      S.gtempo = g.tempo || S.gtempo;
    },
    gdel: v => {
      M.grooves.splice(+v, 1);
      H.keep('grooves', M.grooves);
    },

    ...PART_ACT
  };
  return { ACT, pushHist, saveShape, playVoicing, runKind };
}
