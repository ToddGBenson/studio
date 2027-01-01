/* Studio — everything the app remembers: the settings object (S), its defaults, and loading it from an older save.
   Kept in the browser's localStorage under keys starting "studio.". */
import { T } from './theory';
import { cleanSheets, type Sheet } from './sheet';
import { cleanEx, EX_DEF, type ExState } from './exercises';
import { soundDefaults, SOUNDS, type Part, type SoundSettings } from './audio';
import {
  GROOVES,
  PRESETS,
  PSECTIONS,
  BUSES,
  PARTS,
  SYSTEMS,
  RUN_PATS,
  TRACKS,
  KEYMODES,
  BASSLINES,
  LEADS,
  LPATS,
  LRATES,
  COMPS,
  SPEEDS,
  IMP_NOTES,
  IMP_LABS,
  IMP_DRILLS,
  IMP_SHEETS,
  READ_TOPICS,
  READ_SHOWS,
  READ_NUMS,
  READ_PATS,
  READ_DRILLS,
  READ_CLEFS,
  READ_RANGES,
  READ_ACCS,
  WRITE_IDEAS,
  WRITE_XF,
  WRITE_ARCS,
  WRITE_LENS,
  WRITE_MOTIFS,
  type Groove,
  JAM_FORMS,
  JAM_ROLES,
  JAM_BANDS,
  JAM_UNDER,
  JAM_TLENS,
  JAM_ANSWERS,
  JAM_MEMBERS,
  JAM_SOLOISTS,
  JAM_ENDINGS,
  JAM_SHEETS,
  JAM_SLENS,
  JAM_KEYIN,
  JAM_PART_BASS,
  JAM_PART_CHORDS,
  JAM_PART_ARPS,
  JAM_PART_SHOW,
  NB_TOOLS,
  NB_LOOKS,
  NB_SHOWS,
  NB_STEPS
} from './data';

/* ---------------- Types ---------------- */
/** The pages with an address. Write and Improvise are the two halves of the Workshop; Jam and Notebook have their own rail entries. */
export type View =
  | 'chords'
  | 'scales'
  | 'arpeggios'
  | 'progressions'
  | 'improvise'
  | 'reading'
  | 'exercises'
  | 'write'
  | 'jam'
  | 'notebook'
  | 'songmap'
  | 'rhythm';
export type Inst = 'guitar' | 'bass' | 'keys';
/** One chord of a progression: semitones above the key note, how that degree is spelled ("b3"), chord type, beats;
 *  vo is a voicing the player picked for it, per instrument and tuning. */
export interface ProgItem {
  semi: number;
  iv: string;
  q: string;
  b: number;
  vo?: Record<string, string>;
  /** custom chord rhythm for this chord, per part (guitar / keys): one value per 16th note, 0 rest, 1 hit, 2 accent */
  rh?: Record<string, number[]>;
}
/** What guitar or keys plays in the backing: chords with a rhythm, a lead run, or nothing. */
export interface PartPlan {
  role: string;
  comp: string;
  lead: string;
  lpat: string;
  lrate: string;
  lcustom: string;
}
/** A mixer channel: volume 0..1, mute, solo. */
export interface Channel {
  v: number;
  m: boolean;
  s: boolean;
}
export interface Mix {
  master: number;
  guitar: Channel;
  keys: Channel;
  bass: Channel;
  drums: Channel;
}
export interface ProgState {
  key: string;
  mode: string;
  sev: boolean;
  sel: number;
  tempo: number;
  loop: boolean;
  drums: boolean;
  items: ProgItem[];
  bass: string;
  follow: string;
  from: string;
  libcat: string;
  feel: boolean;
  mtab: string;
  /** the section last asked for by a link, and the sections showing in the panel */
  ptab: string;
  psel: string[];
  parts: { guitar: PartPlan; keys: PartPlan };
  mix: Mix;
}
/** The Improvise page's choices. */
export interface ImpState {
  /** which notes are on the instrument: the scale for each chord, the key scale, pentatonic, blues, or chord tones only */
  notes: string;
  /** 'all' (the whole neck) or the number of one position */
  pos: string;
  /** ring the next chord's targets; mark the notes to pass through */
  ahead: boolean;
  pass: boolean;
  /** what the dots say: 'none', 'note', 'key' (degree in the key) or 'chord' (degree of the chord sounding) */
  lab: string;
  drill: string;
  /** the reference panel: the sheet on show, and 'open', 'shut' or 'auto' (open where it fits beside the instrument) */
  sheet: string;
  ref: string;
}
/** The Reading page's choices, and what its trainer has learned about the player. */
export interface ReadState {
  /** 'learn' (the reference) or 'quiz' (the trainer) */
  mode: string;
  topic: string;
  /** Notes on the staff: which notes are written, and whether their names are printed under them */
  show: string;
  names: boolean;
  /** the hand position on the neck: 'all', 'open' or a position number */
  pos: string;
  /** Rhythm: the example on show, and whether the counting is printed */
  pat: string;
  count: boolean;
  /** Charts: how the chords are named */
  nums: string;
  /** Key signatures: the key being looked at ('' follows the session; "M:3" a major key of three sharps, "m:-2" a minor key of two flats) */
  ksig: string;
  /** the trainer: its drill, the hand (keys), the range, and which sharps and flats come up */
  drill: string;
  clef: string;
  range: string;
  acc: string;
  /** slow spots: for each note or signature asked, [times asked, times missed, ms spent on right answers] */
  spots: Record<string, number[]>;
}
/** One note of a motif: where it starts in the bar and how long it lasts (both in sixteenths), and its scale step above the key note. */
export interface MotifNote {
  s: number;
  l: number;
  d: number;
}
/** One section of a long jam: whether it is played, how long it is ('auto', a number of bars, or "2c" for two choruses) and how loud (1 to 5). */
export interface JamSection {
  on: boolean;
  len: string;
  level: number;
}
/** The Jam page's choices: the form last loaded ('' none) and the key it loads in, the player's place in the band, what the band
 *  does bar by bar, and how the jam starts and ends. */
export interface JamState {
  form: string;
  /** a form loads in its 'usual' key or in the 'session' key */
  keyIn: string;
  role: string;
  /** 'all', 'trade', 'stop', 'solos' or 'shape' */
  band: string;
  /** trading: the length of each side ('1', '2', '4', '8' or 'chorus'), who goes first ('you' or 'band'), who answers,
   *  and what is under the player's bars */
  tlen: string;
  first: string;
  answer: string;
  under: string;
  /** each member of the band for this jam: 'auto' (as the Band pages and the role say), 'in' or 'out' */
  members: Record<string, string>;
  /** who takes each chorus when the band solos in turn; it goes round */
  order: string[];
  /** the eight sections of the long jam */
  shape: JamSection[];
  /** bars counted in (0, 1 or 2), how the tune ends, and how many times through the form before it ends by itself (0: never) */
  count: number;
  ending: string;
  choruses: number;
  /** the groups of controls that are folded open */
  open: string[];
  /** the written parts: the bass line ('' the band's own style), the chord voicings ('' the band's own) and the arpeggios
   *  chosen, and what the instrument shows ('notes', 'part' or 'arps') */
  parts: JamParts;
  /** the sheet of the reference panel on show */
  sheet: string;
}
export interface JamParts {
  bass: string;
  chords: string;
  arps: string;
  show: string;
}
/** A jam set-up saved under a name: the tune (key, mode, chords, tempo and feel) and every choice of the Jam page. */
export interface SavedJam {
  name: string;
  key: string;
  mode: string;
  items: ProgItem[];
  tempo: number;
  bass: string;
  gc: string;
  kc: string;
  from: string;
  groove: Groove | null;
  jam: JamState;
}
/** One song of the Notebook as the build before sections kept it (with the settings): its name, its lyric as one text, and
 *  the rhymes kept for it. Songs are now kept under their own key (see songs.ts), and these are made into them once. */
export interface NbDraft {
  name: string;
  text: string;
  rhymes: string[];
}
/** A title idea. */
export interface NbTitle {
  t: string;
  star: boolean;
  note: string;
}
/** The Songwriter's Notebook: the tool on show, the word last looked up, which song is being worked on, and the title bank.
 *  look: the view of the song ('page', 'board' or 'path'); show: what the lyric shows besides its words (some of 'counts',
 *  'stress', 'chords', 'map'); step: the step of the Path on show. The songs themselves are kept under their own key. */
export interface NotebookState {
  tool: string;
  word: string;
  cur: number;
  titles: NbTitle[];
  look: string;
  show: string[];
  step: string;
}
/** The Write page's choices. */
export interface WriteState {
  /** 'prog' (writing a progression) or 'solo', and the idea on show in each */
  half: string;
  pidea: string;
  sidea: string;
  /** the motif, what is done to it, and the length of a note added by a tap on its grid (in sixteenths) */
  motif: MotifNote[];
  xf: string;
  len: string;
  /** the shape of the solo in the arc tool */
  arc: string;
}
/** The Song map's choices: the view on show ('timeline', 'chart' or 'list'), the practise speed as a share of the song's
 *  tempo, when "go next" jumps ('bar' the next bar line, 'end' the end of the section), whether the band's part for the
 *  player's own instrument is muted, and whether a loop counts a bar in each time round. */
export interface MapState {
  look: string;
  speed: number;
  when: string;
  mine: boolean;
  lcount: boolean;
}
export interface AppState {
  view: View;
  inst: Inst;
  tun: { guitar: string; bass: string };
  root: string;
  /** dot labels: notes, intervals, fingers … */
  lab: string;
  frets: number;
  lefty: boolean;
  chord: string;
  reg: string;
  sset: string;
  inv: boolean;
  open: boolean;
  ghost: boolean;
  vsel: number;
  kv: string;
  scale: string;
  spos: string;
  rstart: number;
  rwidth: number;
  /** fingering system (nps / caged / segovia) and whether its overlay shows */
  ssys: string;
  sov: boolean;
  arp: string;
  apos: string;
  aw: number;
  /** how scales and arpeggios play, and the notes switched off or added (by shape) */
  rpat: string;
  rspeed: string;
  rloop: boolean;
  rswing: number;
  edits: Record<string, { off: string[]; add: string[] }>;
  prog: ProgState;
  imp: ImpState;
  read: ReadState;
  write: WriteState;
  /** the half of the Workshop last on show: 'write' or 'improvise' */
  shop: string;
  jam: JamState;
  nb: NotebookState;
  /** the Song map's choices */
  sm: MapState;
  /** the Exercises page's choices (see exercises.ts) */
  ex: ExState;
  groove: Groove;
  gtempo: number;
  gkit: string;
  sound: Record<Part, SoundSettings>;
  /** the lower panel: 'open' | 'min', its height as a fraction of the window, and the sections showing per page */
  drawer?: string;
  dh?: number;
  dsel?: Record<string, string[]>;
  dtab?: Record<string, string>;
}

/* ---------------- Storage ---------------- */
export const clone = <X>(o: X): X => JSON.parse(JSON.stringify(o));
export const store = {
  get<X>(k: string, d: X): X {
    try {
      const v = localStorage.getItem('studio.' + k);
      return v ? JSON.parse(v) : d;
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown): void {
    try {
      localStorage.setItem('studio.' + k, JSON.stringify(v));
    } catch {
      if (store.failed) store.failed();
    }
  },
  /** called when something could not be saved (a private window, or the browser's storage is full) */
  failed: null as null | (() => void)
};

/* ---------------- Defaults ---------------- */
const FIRST = 'I–vi–ii–V turnaround';
export const DEF: AppState = {
  view: 'chords',
  inst: 'guitar',
  tun: { guitar: 'std', bass: 'std4' },
  root: 'C',
  lab: 'iv',
  frets: 17,
  lefty: false,
  chord: 'maj7',
  reg: 'all',
  sset: 'all',
  inv: false,
  open: true,
  ghost: true,
  vsel: 0,
  kv: 'inv0',
  scale: 'dorian',
  spos: 'all',
  rstart: 5,
  rwidth: 5,
  ssys: 'nps',
  sov: true,
  arp: 'm7',
  apos: '0',
  aw: 4,
  rpat: 'updown',
  rspeed: 'med',
  rloop: false,
  rswing: 0,
  edits: {},
  prog: {
    key: 'C',
    mode: 'major',
    sev: true,
    sel: 0,
    tempo: 92,
    loop: true,
    drums: true,
    items: (PRESETS.find(p => p.name === FIRST) as (typeof PRESETS)[number]).items.map(([semi, q, b]) => ({
      semi,
      iv: T.DEFAULT_IV[semi],
      q,
      b
    })),
    bass: 'rootfifth',
    follow: 'chords',
    from: FIRST,
    libcat: 'All',
    feel: true,
    mtab: 'guitar',
    ptab: 'p-prog',
    psel: ['p-prog'],
    // guitar and keys each play chords (with a rhythm) or a lead run (arpeggios / scales), or sit out
    parts: {
      guitar: { role: 'chords', comp: 'strum', lead: 'arp', lpat: 'updown', lrate: '2', lcustom: '1 3 5 8 5 3' },
      keys: { role: 'chords', comp: 'pad', lead: 'scale', lpat: 'updown', lrate: '2', lcustom: '1 2 3 5 6 5 3 2' }
    },
    mix: {
      master: 0.8,
      guitar: { v: 0.75, m: false, s: false },
      keys: { v: 0.6, m: false, s: false },
      bass: { v: 0.85, m: false, s: false },
      drums: { v: 0.8, m: false, s: false }
    }
  },
  imp: { notes: 'chord', pos: 'all', ahead: true, pass: true, lab: 'note', drill: 'free', sheet: 'scales', ref: 'auto' },
  read: {
    mode: 'learn',
    topic: 'notes',
    show: 'key',
    names: true,
    pos: 'all',
    pat: 'basic',
    count: true,
    nums: 'names',
    ksig: '',
    drill: 'name',
    clef: 'both',
    range: 'staff',
    acc: 'key',
    spots: {}
  },
  write: {
    half: 'prog',
    pidea: 'tritone',
    sidea: 'motif',
    motif: WRITE_MOTIFS[0][2].map(([s, l, d]) => ({ s, l, d })),
    xf: 'seqdown',
    len: '2',
    arc: 'build'
  },
  shop: 'write',
  jam: {
    form: '',
    keyIn: 'usual',
    role: 'lead',
    band: 'all',
    tlen: '4',
    first: 'you',
    answer: 'auto',
    under: 'band',
    members: { drums: 'auto', bass: 'auto', keys: 'auto', guitar: 'auto', lead: 'auto' },
    order: ['you', 'keys'],
    shape: [2, 3, 3, 4, 5, 1, 4, 4].map(level => ({ on: true, len: 'auto', level })),
    count: 0,
    ending: 'home',
    choruses: 0,
    open: [],
    parts: { bass: '', chords: '', arps: '', show: 'notes' },
    sheet: 'jam'
  },
  nb: { tool: 'rhyme', word: '', cur: 0, titles: [], look: 'page', show: ['counts', 'stress'], step: 'spark' },
  sm: { look: 'timeline', speed: 1, when: 'bar', mine: false, lcount: false },
  ex: clone(EX_DEF),
  groove: clone(GROOVES[0]),
  gtempo: 100,
  gkit: 'all',
  // each instrument's sound: a preset plus tone shaping and effects (used everywhere in Studio)
  sound: {
    guitar: soundDefaults('guitar', 'clean'),
    bass: soundDefaults('bass', 'finger'),
    keys: soundDefaults('keys', 'epiano'),
    drums: soundDefaults('drums', 'acoustic')
  }
};

/** Settings from a save (possibly an old or damaged one) filled out with defaults, so every field can be relied on. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadState(saved?: any): AppState {
  if (!isObj(saved)) saved = null;
  if (saved) {
    delete saved.__proto__;
    if (!isObj(saved.prog)) delete saved.prog;
    else delete saved.prog.__proto__;
  }
  const s: AppState = Object.assign(clone(DEF), saved || {});
  s.tun = Object.assign(clone(DEF.tun), (saved && saved.tun) || {});
  s.prog = Object.assign(clone(DEF.prog), (saved && saved.prog) || {});
  const sm = (saved && saved.prog && saved.prog.mix) || {};
  s.prog.mix = clone(DEF.prog.mix);
  if (typeof sm.master === 'number') s.prog.mix.master = sm.master;
  BUSES.forEach(([b]) => Object.assign(s.prog.mix[b], sm[b] || {}));
  const sp = (saved && saved.prog && saved.prog.parts) || {};
  s.prog.parts = clone(DEF.prog.parts);
  PARTS.forEach(([k]) => Object.assign(s.prog.parts[k], sp[k] || {}));
  if (![...BUSES.map(b => b[0] as string), 'rhythm'].includes(s.prog.mtab)) s.prog.mtab = 'guitar';
  if (!PSECTIONS.some(x => x[0] === s.prog.ptab)) s.prog.ptab = 'p-prog';
  if (!(saved && saved.prog && Array.isArray(saved.prog.psel))) s.prog.psel = [s.prog.ptab]; // older saves had one section at a time
  const had = s.prog.psel.filter(id => PSECTIONS.some(x => x[0] === id)); // older saves could show several, or none
  s.prog.psel = [had.includes(s.prog.ptab) ? s.prog.ptab : had[0] || s.prog.ptab];
  s.prog.ptab = s.prog.psel[0];
  if (s.drawer === 'min') s.drawer = 'open'; // the panel no longer folds away
  const ss = (saved && saved.sound) || {};
  s.sound = clone(DEF.sound);
  BUSES.forEach(([b]) => {
    const x = ss[b];
    if (x && SOUNDS[b].some(p => p[0] === x.preset)) s.sound[b] = Object.assign(soundDefaults(b, x.preset), x);
  });
  if (!s.edits || typeof s.edits !== 'object' || Array.isArray(s.edits)) s.edits = {};
  if (!SYSTEMS.some(x => x[0] === s.ssys)) s.ssys = 'nps';
  if (!RUN_PATS.some(p => p[0] === s.rpat)) s.rpat = 'updown';
  if (!s.groove || !s.groove.tracks) s.groove = clone(GROOVES[0]);
  // every choice must be one the app still offers, and every number a number: a save can be old, or damaged
  s.view = one(s.view, VIEWS, DEF.view);
  s.inst = one(s.inst, INSTS, DEF.inst);
  s.root = one(s.root, NOTE_NAMES, DEF.root);
  if (!T.SC[s.scale]) s.scale = DEF.scale;
  (['guitar', 'bass'] as const).forEach(k => {
    if (typeof s.tun[k] !== 'string') s.tun[k] = DEF.tun[k];
  });
  (['lab', 'chord', 'reg', 'sset', 'kv', 'spos', 'apos', 'arp'] as const).forEach(k => {
    if (typeof s[k] !== 'string') s[k] = DEF[k];
  });
  s.rspeed = one(
    s.rspeed,
    SPEEDS.map(x => x[0]),
    DEF.rspeed
  );
  s.frets = num(s.frets, DEF.frets, 12, 24);
  s.vsel = Math.floor(num(s.vsel, 0, 0, 9999));
  s.rwidth = num(s.rwidth, DEF.rwidth, 3, 7);
  s.rstart = num(s.rstart, DEF.rstart, 0, s.frets - 3);
  s.aw = num(s.aw, DEF.aw, 3, 6);
  s.rswing = num(s.rswing, 0, 0, 1);
  s.gtempo = num(s.gtempo, DEF.gtempo, 30, 300);
  Object.keys(s.edits).forEach(k => {
    const e = s.edits[k];
    if (!isObj(e) || !strings(e.off) || !strings(e.add)) delete s.edits[k];
  });
  const P = s.prog,
    DP = DEF.prog;
  P.key = one(P.key, NOTE_NAMES, DP.key);
  P.mode = one(
    P.mode,
    KEYMODES.map(x => x[0]),
    DP.mode
  );
  P.bass = one(
    P.bass,
    BASSLINES.map(x => x[0]),
    DP.bass
  );
  P.follow = one(P.follow, ['chords', 'run', 'bass'], DP.follow);
  P.tempo = num(P.tempo, DP.tempo, 30, 300);
  P.items = cleanItems(P.items, clone(DP.items));
  P.sel = Math.floor(num(P.sel, 0, 0, Math.max(0, P.items.length - 1)));
  (['from', 'libcat'] as const).forEach(k => {
    if (typeof P[k] !== 'string') P[k] = DP[k];
  });
  PARTS.forEach(([k]) => {
    const c = P.parts[k],
      d = DP.parts[k];
    c.role = one(c.role, ['chords', 'run', 'off'], d.role);
    c.comp = one(
      c.comp,
      COMPS.map(x => x[0]),
      d.comp
    );
    c.lead = one(
      c.lead,
      LEADS.map(x => x[0]),
      d.lead
    );
    c.lpat = one(
      c.lpat,
      LPATS.map(x => x[0]),
      d.lpat
    );
    c.lrate = one(
      c.lrate,
      LRATES.map(x => x[0]),
      d.lrate
    );
    if (typeof c.lcustom !== 'string') c.lcustom = d.lcustom;
  });
  P.mix.master = num(P.mix.master, DP.mix.master, 0, 1);
  BUSES.forEach(([b]) => {
    const c = P.mix[b];
    c.v = num(c.v, DP.mix[b].v, 0, 1);
    c.m = !!c.m;
    c.s = !!c.s;
  });
  // the Improvise page: each choice one it offers (the position is checked against the neck when it is drawn)
  const I = (s.imp = sameTypes(DEF.imp, saved && saved.imp)),
    DI = DEF.imp;
  I.notes = one(I.notes, ids(IMP_NOTES), DI.notes);
  I.lab = one(I.lab, ids(IMP_LABS), DI.lab);
  I.drill = one(I.drill, ids(IMP_DRILLS), DI.drill);
  I.sheet = one(I.sheet, ids(IMP_SHEETS), DI.sheet);
  I.ref = one(I.ref, ['auto', 'open', 'shut'], DI.ref);
  if (I.pos !== 'all' && !/^\d{1,2}$/.test(I.pos)) I.pos = DI.pos;
  // the Reading page: each choice one it offers, and the slow spots whole (the position is checked against the neck when it is drawn)
  const R = (s.read = sameTypes(DEF.read, saved && saved.read)),
    DR = DEF.read;
  R.mode = one(R.mode, ['learn', 'quiz'], DR.mode);
  R.topic = one(R.topic, ids(READ_TOPICS), DR.topic);
  R.show = one(R.show, ids(READ_SHOWS), DR.show);
  R.nums = one(R.nums, ids(READ_NUMS), DR.nums);
  R.pat = one(
    R.pat,
    READ_PATS.map(p => p.id),
    DR.pat
  );
  R.drill = one(R.drill, ids(READ_DRILLS), DR.drill);
  R.clef = one(R.clef, ids(READ_CLEFS), DR.clef);
  R.range = one(R.range, ids(READ_RANGES), DR.range);
  R.acc = one(R.acc, ids(READ_ACCS), DR.acc);
  if (R.pos !== 'all' && R.pos !== 'open' && !/^\d{1,2}$/.test(R.pos)) R.pos = DR.pos;
  if (!/^[Mm]:-?[0-7]$/.test(R.ksig)) R.ksig = '';
  R.spots = cleanSpots(R.spots);
  // the Write page: each choice one it offers, and the motif whole
  const W = (s.write = sameTypes(DEF.write, saved && saved.write)),
    DW = DEF.write;
  W.half = one(W.half, ['prog', 'solo'], DW.half);
  W.pidea = one(
    W.pidea,
    WRITE_IDEAS.filter(x => x[0] === 'prog').map(x => x[2]),
    DW.pidea
  );
  W.sidea = one(
    W.sidea,
    WRITE_IDEAS.filter(x => x[0] === 'solo').map(x => x[2]),
    DW.sidea
  );
  W.xf = one(W.xf, ids(WRITE_XF), DW.xf);
  W.len = one(W.len, ids(WRITE_LENS), DW.len);
  W.arc = one(
    W.arc,
    WRITE_ARCS.map(x => x[0]),
    DW.arc
  );
  W.motif = cleanMotif(W.motif) || clone(DW.motif);
  s.shop = one(s.shop, ['write', 'improvise'], s.view === 'improvise' ? 'improvise' : 'write');
  if (s.view === 'write' || s.view === 'improvise') s.shop = s.view;
  s.jam = cleanJam(saved && saved.jam);
  s.nb = cleanNotebook(saved && saved.nb);
  s.sm = cleanMapState(saved && saved.sm);
  s.ex = cleanEx(saved && saved.ex);
  s.groove = cleanGroove(s.groove) || clone(GROOVES[0]);
  BUSES.forEach(([b]) => {
    s.sound[b] = sameTypes(soundDefaults(b, s.sound[b].preset), s.sound[b]);
  });
  return s;
}

/* ---------------- Checking what was saved ---------------- */
export const VIEWS: View[] = [
  'chords',
  'scales',
  'arpeggios',
  'progressions',
  'improvise',
  'reading',
  'exercises',
  'write',
  'jam',
  'notebook',
  'songmap',
  'rhythm'
];
const INSTS: Inst[] = ['guitar', 'bass', 'keys'];
const NOTE_NAMES: string[] = T.ROOTS.flat();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const ids = (list: string[][]): string[] => list.map(x => x[0]);
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every(v => typeof v === 'string');
const one = <X extends string>(v: unknown, list: readonly X[], d: X): X => ((list as readonly unknown[]).includes(v) ? (v as X) : d);
const num = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const isIv = (iv: unknown): iv is string => typeof iv === 'string' && Object.prototype.hasOwnProperty.call(T.IV, iv);
/** x, with every field whose type differs from the pattern's replaced by the pattern's. */
function sameTypes<X extends object>(pattern: X, x: unknown): X {
  const out = { ...pattern } as Record<string, unknown>,
    src = isObj(x) ? x : {};
  Object.keys(out).forEach(k => {
    const d = out[k],
      v = src[k];
    if (
      typeof v === typeof d &&
      (typeof v !== 'number' || isFinite(v)) &&
      Array.isArray(v) === Array.isArray(d) &&
      (v !== null || d === null)
    )
      out[k] = v;
  });
  return out as X;
}
/** The trainer's slow spots from a save: at most 400 of them, each three counts that make sense. */
export function cleanSpots(x: unknown): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!isObj(x)) return out;
  Object.keys(x)
    .filter(k => k !== '__proto__' && k.length <= 40)
    .slice(0, 400)
    .forEach(k => {
      const v: unknown = x[k];
      if (Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && isFinite(n) && n >= 0) && v[1] <= v[0])
        out[k] = [Math.floor(v[0]), Math.floor(v[1]), Math.round(v[2])];
    });
  return out;
}
/** The Jam page's choices from a save: each one that is offered, the lists whole. An older save named the trade length in
 *  the band's setting ('t4') and kept the count-in as a switch. */
export function cleanJam(x: unknown): JamState {
  const src = isObj(x) ? { ...x } : {},
    D = DEF.jam;
  const old = typeof src.band === 'string' ? /^t([248])$/.exec(src.band) : null;
  if (old) {
    src.band = 'trade';
    src.tlen = old[1];
  }
  if (typeof src.count === 'boolean') src.count = src.count ? 1 : 0;
  const J = sameTypes(D, src);
  J.form = one(J.form, ids(JAM_FORMS).concat(''), '');
  J.keyIn = one(J.keyIn, ids(JAM_KEYIN), D.keyIn);
  J.role = one(J.role, ids(JAM_ROLES), D.role);
  J.band = one(J.band, ids(JAM_BANDS), D.band);
  J.tlen = one(J.tlen, ids(JAM_TLENS), D.tlen);
  J.first = one(J.first, ['you', 'band'], D.first);
  J.answer = one(J.answer, ids(JAM_ANSWERS), D.answer);
  J.under = one(J.under, ids(JAM_UNDER), D.under);
  J.ending = one(J.ending, ids(JAM_ENDINGS), D.ending);
  J.sheet = one(J.sheet, ids(JAM_SHEETS), D.sheet);
  J.count = Math.floor(num(J.count, 0, 0, 2));
  J.choruses = Math.floor(num(J.choruses, 0, 0, 99));
  const m = isObj(src.members) ? src.members : {};
  J.members = {};
  JAM_MEMBERS.forEach(([id]) => (J.members[id] = one(m[id], ['auto', 'in', 'out'], 'auto')));
  const who = ids(JAM_SOLOISTS);
  J.order = Array.isArray(src.order) ? src.order.filter((v: unknown): v is string => who.includes(v as string)).slice(0, 8) : [];
  if (!J.order.length) J.order = clone(D.order);
  const sh: unknown[] = Array.isArray(src.shape) ? src.shape : [];
  J.shape = D.shape.map((d, i) => {
    const v = sh[i];
    return isObj(v)
      ? { on: v.on !== false, len: one(v.len, ids(JAM_SLENS), 'auto'), level: Math.round(num(v.level, d.level, 1, 5)) }
      : { ...d };
  });
  if (!J.shape.some(v => v.on)) J.shape = clone(D.shape);
  J.open = Array.isArray(src.open) ? ['parts', 'band', 'trade', 'shape', 'saved'].filter(g => src.open.includes(g)) : [];
  const p = isObj(src.parts) ? src.parts : {};
  J.parts = {
    bass: one(p.bass, JAM_PART_BASS.concat(''), ''),
    chords: one(p.chords, JAM_PART_CHORDS.concat(''), ''),
    arps: one(p.arps, JAM_PART_ARPS.concat(''), ''),
    show: one(p.show, JAM_PART_SHOW, D.parts.show)
  };
  return J;
}
/** The saved jam set-ups with anything that is not a whole one left out. */
export function cleanJams(x: unknown): SavedJam[] {
  if (!Array.isArray(x)) return [];
  const out: SavedJam[] = [];
  x.filter(isObj)
    .slice(0, 60)
    .forEach(o => {
      const items = cleanItems(o.items);
      if (typeof o.name !== 'string' || !o.name || !NOTE_NAMES.includes(o.key) || !KEYMODES.some(k => k[0] === o.mode) || !items.length)
        return;
      out.push({
        name: o.name.slice(0, 60),
        key: o.key,
        mode: o.mode,
        items,
        tempo: num(o.tempo, DEF.prog.tempo, 30, 300),
        bass: one(o.bass, ids(BASSLINES), DEF.prog.bass),
        gc: one(o.gc, ids(COMPS), DEF.prog.parts.guitar.comp),
        kc: one(o.kc, ids(COMPS), DEF.prog.parts.keys.comp),
        from: typeof o.from === 'string' ? o.from.slice(0, 80) : '',
        groove: cleanGroove(o.groove),
        jam: cleanJam(o.jam)
      });
    });
  return out;
}
/** The most songs and titles the Notebook keeps, and the longest a lyric draft, a title or a note can be. */
/** The Song map's choices from a save, each one it offers. */
export function cleanMapState(x: unknown): MapState {
  const m = sameTypes(DEF.sm, x);
  m.look = one(m.look, ['timeline', 'chart', 'list'], 'timeline');
  m.speed = [1, 0.85, 0.7, 0.5].includes(m.speed) ? m.speed : 1;
  m.when = one(m.when, ['bar', 'end'], 'bar');
  return m;
}
export const NB_MAX = { drafts: 24, text: 20000, rhymes: 200, titles: 300, title: 120, note: 300 };
/** The Notebook's settings from a save: each title whole, nothing longer than it may be. (Its songs: cleanBook in songs.ts.) */
export function cleanNotebook(x: unknown): NotebookState {
  const src = isObj(x) ? x : {},
    str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
  const titles: NbTitle[] = (Array.isArray(src.titles) ? src.titles : [])
    .filter(isObj)
    .filter((t: Record<string, unknown>) => typeof t.t === 'string' && !!t.t.trim())
    .slice(0, NB_MAX.titles)
    .map((t: Record<string, unknown>) => ({ t: str(t.t, NB_MAX.title), star: t.star === true, note: str(t.note, NB_MAX.note) }));
  return {
    tool: one(src.tool, ids(NB_TOOLS), DEF.nb.tool),
    word: str(src.word, 40),
    cur: Math.floor(num(src.cur, 0, 0, NB_MAX.drafts - 1)),
    titles,
    look: one(src.look, ids(NB_LOOKS), DEF.nb.look),
    show: Array.isArray(src.show) ? NB_SHOWS.map(x => x[0]).filter(v => src.show.includes(v)) : clone(DEF.nb.show),
    step: one(src.step, ids(NB_STEPS), DEF.nb.step)
  };
}
/** The lowest and highest scale step a motif's note can have (the rows of its grid), and the most notes it can hold. */
export const MOTIF_LO = -2,
  MOTIF_HI = 8,
  MOTIF_MAX = 6;
/** A motif from a save: one to six notes inside one bar and inside the grid, in order, none on top of another; or null. */
export function cleanMotif(x: unknown): MotifNote[] | null {
  if (!Array.isArray(x) || !x.length || x.length > MOTIF_MAX) return null;
  const out: MotifNote[] = [];
  let end = 0;
  for (const n of x) {
    if (!isObj(n) || ![n.s, n.l, n.d].every(Number.isInteger)) return null;
    if (n.s < end || n.l < 1 || n.s + n.l > 16 || n.d < MOTIF_LO || n.d > MOTIF_HI) return null;
    out.push({ s: n.s, l: n.l, d: n.d });
    end = n.s + n.l;
  }
  return out;
}
/** The chords of a progression from a save: each one whole, or left out; the fallback when it is not a list at all. */
export function cleanItems(x: unknown, fallback: ProgItem[] = []): ProgItem[] {
  if (!Array.isArray(x)) return fallback;
  return x
    .filter(it => isObj(it) && Number.isInteger(it.semi) && it.semi >= 0 && it.semi < 12 && typeof it.q === 'string' && !!T.CH[it.q])
    .map(it => {
      const o: ProgItem = {
        semi: it.semi,
        iv: isIv(it.iv) && T.semi(it.iv) === it.semi ? it.iv : T.DEFAULT_IV[it.semi],
        q: it.q,
        b: num(it.b, 4, 1, 32)
      };
      if (isObj(it.vo) && Object.values(it.vo).every(v => typeof v === 'string')) o.vo = it.vo;
      if (isObj(it.rh) && Object.values(it.rh).every(a => Array.isArray(a) && a.every(n => typeof n === 'number'))) o.rh = it.rh;
      return o;
    });
}
/** A drum groove from a save with every row present and as long as the grid, or null when it is not a groove. */
export function cleanGroove(x: unknown): Groove | null {
  if (!isObj(x) || !isObj(x.tracks) || (x.steps !== 12 && x.steps !== 16)) return null;
  const steps: number = x.steps,
    tracks: Record<string, number[]> = {};
  TRACKS.forEach(([id]) => {
    const a: unknown = x.tracks[id];
    tracks[id] = Array.from({ length: steps }, (_, i) => (Array.isArray(a) && (a[i] === 1 || a[i] === 2) ? a[i] : 0));
  });
  return {
    ...x,
    name: typeof x.name === 'string' ? x.name : 'Groove',
    feel: typeof x.feel === 'string' ? x.feel : '',
    steps,
    swing: num(x.swing, 0, 0, 1),
    tempo: num(x.tempo, 100, 30, 300),
    tracks
  } as Groove;
}
/** The saved lists (shapes, arpeggios, progressions, grooves, sounds, jam set-ups, written arpeggios) with anything that is not a whole item left out. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function cleanSaved(raw: {
  shapes?: unknown;
  arps?: unknown;
  progs?: unknown;
  grooves?: unknown;
  sounds?: unknown;
  jams?: unknown;
  sheets?: unknown;
}): {
  shapes: any[];
  arps: any[];
  progs: any[];
  grooves: any[];
  sounds: any[];
  jams: SavedJam[];
  sheets: Sheet[];
} {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list = (x: unknown): Record<string, any>[] => (Array.isArray(x) ? x.filter(isObj) : []);
  const arps = list(raw.arps).filter(
    a => typeof a.id === 'string' && typeof a.name === 'string' && Array.isArray(a.iv) && a.iv.length > 0 && a.iv.every(isIv)
  );
  const shapes = list(raw.shapes).filter(
    o =>
      (o.kind === 'scale' || o.kind === 'arp') &&
      INSTS.includes(o.inst) &&
      NOTE_NAMES.includes(o.root) &&
      strings(o.cells) &&
      typeof o.name === 'string' &&
      typeof o.id === 'string' &&
      typeof o.frets === 'number' &&
      isFinite(o.frets) &&
      (o.kind === 'scale' ? !!T.SC[o.scale] : typeof o.arp === 'string')
  );
  const progs = list(raw.progs)
    .filter(p => typeof p.name === 'string' && NOTE_NAMES.includes(p.key) && KEYMODES.some(k => k[0] === p.mode))
    .map(p => ({ ...p, items: cleanItems(p.items) }))
    .filter(p => p.items.length > 0);
  const grooves = list(raw.grooves)
    .map(cleanGroove)
    .filter(g => !!g);
  const sounds = list(raw.sounds)
    .filter(
      o =>
        typeof o.name === 'string' &&
        BUSES.some(b => b[0] === o.part) &&
        isObj(o.s) &&
        SOUNDS[o.part as Part].some(p => p[0] === o.s.preset)
    )
    .map(o => ({ ...o, s: sameTypes(soundDefaults(o.part as Part, o.s.preset), o.s) }));
  return { shapes, arps, progs, grooves, sounds, jams: cleanJams(raw.jams), sheets: cleanSheets(raw.sheets) };
}
