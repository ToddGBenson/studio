/* Studio — music theory engine: notes, intervals, chords, scales, tunings,
   guitar/bass voicing search, scale & arpeggio positions, harmony helpers.
   Pure functions and data: no DOM, no audio. Exposed to the rest of the app as window.ST.T (see expose-theory.ts). */

/* ---------------- Types ---------------- */
/** A note name: letter plus accidentals, e.g. "C", "F#", "Bb", "Cbb". */
export type NoteName = string;
/** An interval name, e.g. "1", "b3", "#11". Must be a key of IV. */
export type Interval = string;
/** Pitch class, 0 (C) … 11 (B). */
export type PitchClass = number;
/** MIDI note number (60 = middle C). */
export type Midi = number;
/** A fretboard cell: [string index (0 = lowest), fret]. */
export type Cell = [number, number];
/** Interval colour family, "k1" … "k7". */
export type ColourKey = string;

export interface Chord {
  id: string;
  sym: string;
  name: string;
  g: string;
  iv: Interval[];
  /** intervals that may be left out of a voicing */
  opt: Interval[];
  semis: number[];
  /** semitones a voicing must contain */
  req: number[];
  /** sorted pitch classes relative to the root */
  pcset: PitchClass[];
}
/** What prepChord accepts: a chord without its derived fields (custom arpeggios are added this way at runtime). */
export type ChordInput = Omit<Chord, 'semis' | 'req' | 'pcset' | 'opt'> & { opt?: Interval[] } & Partial<
    Pick<Chord, 'semis' | 'req' | 'pcset'>
  >;

export interface Scale {
  id: string;
  name: string;
  g: string;
  iv: Interval[];
  semis: number[];
  /** index of the mode within the major scale (0 = Ionian) */
  mode?: number;
  /** pentatonic parent for the blues scales: positions are built from the parent's boxes */
  parent?: string;
}

export interface Tuning {
  id: string;
  name: string;
  notes: string[];
  midi: Midi[];
}

export interface Barre {
  fret: number;
  from: number;
  to: number;
}
export interface Fingering {
  fingers: (number | null)[];
  barre: Barre | null;
}

export interface Voicing {
  /** fret per string, -1 = muted */
  frets: number[];
  fingers: (number | null)[];
  barre: Barre | null;
  played: number[];
  gaps: number;
  bass: PitchClass;
  minF: number;
  maxF: number;
  /** 0 for an open-position shape, else its lowest fret */
  pos: number;
  open: boolean;
  midi: Midi[];
}
export interface VoicingOptions {
  span?: number;
  maxFret?: number;
  open?: boolean;
  inv?: boolean;
  min?: number;
  gaps?: number | null;
  /** which strings must sound (true) or be muted (false) */
  mask?: boolean[] | null;
}

export interface KeyNote {
  iv: Interval;
  m: Midi;
}
export interface KeyVoicing {
  id: string;
  name: string;
  notes: KeyNote[];
}

export interface CagedShape {
  name: string;
  short: string;
  cells: Cell[];
  chord: Cell[];
  lo: number;
  hi: number;
}
export interface SegoviaShape {
  name: string;
  short: string;
  cells: Cell[];
  route: Cell[];
  lo: number;
  hi: number;
  oct: number;
}
export interface DiatonicChord {
  semi: number;
  iv: Interval;
  q: string;
}

/* ---------------- Notes ---------------- */
const LET = 'CDEFGAB',
  LPC = [0, 2, 4, 5, 7, 9, 11];
const mod12 = (x: number) => ((x % 12) + 12) % 12;

/** Root choices per pitch class (first = default spelling, second = enharmonic). */
export const ROOTS: NoteName[][] = [
  ['C'],
  ['C#', 'Db'],
  ['D'],
  ['Eb', 'D#'],
  ['E'],
  ['F'],
  ['F#', 'Gb'],
  ['G'],
  ['Ab', 'G#'],
  ['A'],
  ['Bb', 'A#'],
  ['B']
];
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const pc = (n: NoteName): PitchClass => {
  const li = LET.indexOf(n[0]);
  let a = 0;
  for (const c of n.slice(1)) a += c === '#' ? 1 : c === 'b' ? -1 : 0;
  return mod12(LPC[li] + a);
};
export const isFlatName = (n: NoteName): boolean => /b/.test(n.slice(1)) || n === 'F';
export const pcName = (p: PitchClass, flat?: boolean): NoteName => (flat ? FLAT : SHARP)[mod12(p)];
export const midiName = (m: Midi, flat?: boolean): string => pcName(m % 12, flat) + (Math.floor(m / 12) - 1);
export const noteMidi = (s: string): Midi => {
  const m = s.match(/^([A-G][#b]?)(-?\d)$/);
  if (!m) throw new Error('Not a note: ' + s);
  return pc(m[1]) + (+m[2] + 1) * 12;
};
/** "Bb" → "B♭", "F#" → "F♯". */
export const pretty = (n: NoteName | null | undefined): string => (n ? n[0] + n.slice(1).replace(/#/g, '♯').replace(/b/g, '♭') : '');
export const prettyIv = (iv: Interval): string => iv.replace(/b/g, '♭').replace(/#/g, '♯');

/* ---------------- Intervals ---------------- */
/** interval name → [semitones, scale degree number] */
export const IV: Record<Interval, [number, number]> = {
  '1': [0, 1],
  b2: [1, 2],
  '2': [2, 2],
  '#2': [3, 2],
  b3: [3, 3],
  '3': [4, 3],
  '4': [5, 4],
  '#4': [6, 4],
  b5: [6, 5],
  '5': [7, 5],
  '#5': [8, 5],
  b6: [8, 6],
  '6': [9, 6],
  bb7: [9, 7],
  b7: [10, 7],
  '7': [11, 7],
  b9: [1, 9],
  '9': [2, 9],
  '#9': [3, 9],
  '11': [5, 11],
  '#11': [6, 11],
  b13: [8, 13],
  '13': [9, 13]
};
/** The usual interval name for each semitone above the root. */
export const DEFAULT_IV: Interval[] = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
export const semi = (iv: Interval): number => IV[iv][0];
export const deg = (iv: Interval): number => IV[iv][1];
/** Colour family 1..7 for an interval (9 colours like 2, 11 like 4, …). */
export const kOf = (iv: Interval): ColourKey => 'k' + (((IV[iv][1] - 1) % 7) + 1);

/** Correct letter spelling of root + interval: spell('Eb', '3') → 'G', spell('C', 'b3') → 'Eb'. */
export const spell = (root: NoteName, iv: Interval): NoteName => {
  const li0 = LET.indexOf(root[0]),
    [s, d] = IV[iv];
  const li = (li0 + d - 1) % 7,
    target = (pc(root) + s) % 12;
  let acc = mod12(target - LPC[li]);
  if (acc > 6) acc -= 12;
  return LET[li] + (acc > 0 ? '#'.repeat(acc) : '') + (acc < 0 ? 'b'.repeat(-acc) : '');
};

/* ---------------- Chords ---------------- */
const mkChord = (id: string, sym: string, name: string, g: string, iv: Interval[], opt?: Interval[]): ChordInput => ({
  id,
  sym,
  name,
  g,
  iv,
  opt: opt || []
});
/** Every chord type, by id. Custom arpeggios are added at runtime through prepChord. */
export const CH: Record<string, Chord> = {};
/** Fill in a chord's derived fields and register it in CH. Returns the same object. */
export function prepChord(input: ChordInput): Chord {
  const c = input as Chord;
  if (!c.opt) c.opt = [];
  c.semis = c.iv.map(semi);
  c.req = c.iv.filter(i => !c.opt.includes(i)).map(semi);
  c.pcset = [...new Set(c.semis.map(s => s % 12))].sort((a, b) => a - b);
  CH[c.id] = c;
  return c;
}
export const CHORDS: Chord[] = [
  mkChord('maj', '', 'major', 'Triads', ['1', '3', '5']),
  mkChord('min', 'm', 'minor', 'Triads', ['1', 'b3', '5']),
  mkChord('dim', 'dim', 'diminished', 'Triads', ['1', 'b3', 'b5']),
  mkChord('aug', 'aug', 'augmented', 'Triads', ['1', '3', '#5']),
  mkChord('sus2', 'sus2', 'suspended 2nd', 'Triads', ['1', '2', '5']),
  mkChord('sus4', 'sus4', 'suspended 4th', 'Triads', ['1', '4', '5']),
  mkChord('5', '5', 'power chord', 'Triads', ['1', '5']),
  mkChord('6', '6', 'major sixth', 'Sixths & adds', ['1', '3', '5', '6'], ['5']),
  mkChord('m6', 'm6', 'minor sixth', 'Sixths & adds', ['1', 'b3', '5', '6'], ['5']),
  mkChord('add9', 'add9', 'added ninth', 'Sixths & adds', ['1', '3', '5', '9']),
  mkChord('madd9', 'm(add9)', 'minor added ninth', 'Sixths & adds', ['1', 'b3', '5', '9']),
  mkChord('69', '6/9', 'six-nine', 'Sixths & adds', ['1', '3', '5', '6', '9'], ['5']),
  mkChord('maj7', 'maj7', 'major seventh', 'Sevenths', ['1', '3', '5', '7'], ['5']),
  mkChord('7', '7', 'dominant seventh', 'Sevenths', ['1', '3', '5', 'b7'], ['5']),
  mkChord('m7', 'm7', 'minor seventh', 'Sevenths', ['1', 'b3', '5', 'b7'], ['5']),
  mkChord('m7b5', 'm7♭5', 'half-diminished', 'Sevenths', ['1', 'b3', 'b5', 'b7']),
  mkChord('dim7', 'dim7', 'diminished seventh', 'Sevenths', ['1', 'b3', 'b5', 'bb7']),
  mkChord('mmaj7', 'm(maj7)', 'minor-major seventh', 'Sevenths', ['1', 'b3', '5', '7'], ['5']),
  mkChord('7sus4', '7sus4', 'dominant 7 suspended 4th', 'Sevenths', ['1', '4', '5', 'b7'], ['5']),
  mkChord('aug7', '7♯5', 'augmented seventh', 'Sevenths', ['1', '3', '#5', 'b7']),
  mkChord('maj7s5', 'maj7♯5', 'augmented major seventh', 'Sevenths', ['1', '3', '#5', '7']),
  mkChord('9', '9', 'dominant ninth', 'Extended & altered', ['1', '3', '5', 'b7', '9'], ['5']),
  mkChord('maj9', 'maj9', 'major ninth', 'Extended & altered', ['1', '3', '5', '7', '9'], ['5']),
  mkChord('m9', 'm9', 'minor ninth', 'Extended & altered', ['1', 'b3', '5', 'b7', '9'], ['5']),
  mkChord('7b9', '7♭9', 'dominant flat nine', 'Extended & altered', ['1', '3', '5', 'b7', 'b9'], ['5']),
  mkChord('7s9', '7♯9', 'dominant sharp nine', 'Extended & altered', ['1', '3', '5', 'b7', '#9'], ['5']),
  mkChord('11', '11', 'dominant eleventh', 'Extended & altered', ['1', '3', '5', 'b7', '9', '11'], ['3', '5', '9']),
  mkChord('m11', 'm11', 'minor eleventh', 'Extended & altered', ['1', 'b3', '5', 'b7', '9', '11'], ['5', '9']),
  mkChord('maj7s11', 'maj7♯11', 'lydian major seventh', 'Extended & altered', ['1', '3', '5', '7', '#11'], ['5']),
  mkChord('13', '13', 'dominant thirteenth', 'Extended & altered', ['1', '3', '5', 'b7', '9', '13'], ['5', '9'])
].map(prepChord);

export const chordName = (root: NoteName, q: string): string => pretty(root) + CH[q].sym;
export const chordNotes = (root: NoteName, q: string) => CH[q].iv.map(iv => ({ iv, n: spell(root, iv), k: kOf(iv) }));
/** The built-in chord with exactly these pitch classes (semitones above any root), or null. */
export const identify = (semis: number[]): Chord | null => {
  const set = [...new Set(semis.map(mod12))].sort((a, b) => a - b).join(',');
  return CHORDS.find(c => c.pcset.join(',') === set) || null;
};
export const isDom = (q: string): boolean => {
  const p = CH[q].pcset;
  return p.includes(4) && p.includes(10);
};
export const isMinor = (q: string): boolean => {
  const p = CH[q].pcset;
  return p.includes(3) && !p.includes(4);
};

/* ---------------- Scales ---------------- */
const mkScale = (id: string, name: string, g: string, iv: Interval[], extra?: Partial<Scale>): Scale =>
  Object.assign({ id, name, g, iv, semis: iv.map(semi) }, extra || {});
export const SCALES: Scale[] = [
  mkScale('ionian', 'Major (Ionian)', 'Modes of the major scale', ['1', '2', '3', '4', '5', '6', '7'], { mode: 0 }),
  mkScale('dorian', 'Dorian', 'Modes of the major scale', ['1', '2', 'b3', '4', '5', '6', 'b7'], { mode: 1 }),
  mkScale('phrygian', 'Phrygian', 'Modes of the major scale', ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'], { mode: 2 }),
  mkScale('lydian', 'Lydian', 'Modes of the major scale', ['1', '2', '3', '#4', '5', '6', '7'], { mode: 3 }),
  mkScale('mixolydian', 'Mixolydian', 'Modes of the major scale', ['1', '2', '3', '4', '5', '6', 'b7'], { mode: 4 }),
  mkScale('aeolian', 'Natural minor (Aeolian)', 'Modes of the major scale', ['1', '2', 'b3', '4', '5', 'b6', 'b7'], { mode: 5 }),
  mkScale('locrian', 'Locrian', 'Modes of the major scale', ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7'], { mode: 6 }),
  mkScale('majpent', 'Major pentatonic', 'Pentatonic & blues', ['1', '2', '3', '5', '6']),
  mkScale('minpent', 'Minor pentatonic', 'Pentatonic & blues', ['1', 'b3', '4', '5', 'b7']),
  mkScale('blues', 'Blues (minor)', 'Pentatonic & blues', ['1', 'b3', '4', 'b5', '5', 'b7'], { parent: 'minpent' }),
  mkScale('majblues', 'Major blues', 'Pentatonic & blues', ['1', '2', 'b3', '3', '5', '6'], { parent: 'majpent' }),
  mkScale('harmmin', 'Harmonic minor', 'Minor family', ['1', '2', 'b3', '4', '5', 'b6', '7']),
  mkScale('melmin', 'Melodic minor (jazz)', 'Minor family', ['1', '2', 'b3', '4', '5', '6', '7']),
  mkScale('phrygdom', 'Phrygian dominant', 'Minor family', ['1', 'b2', '3', '4', '5', 'b6', 'b7']),
  mkScale('lyddom', 'Lydian dominant', 'Minor family', ['1', '2', '3', '#4', '5', '6', 'b7']),
  mkScale('altered', 'Altered (super-Locrian)', 'Minor family', ['1', 'b2', '#2', '3', 'b5', '#5', 'b7']),
  mkScale('hungmin', 'Hungarian minor', 'Exotic & symmetric', ['1', '2', 'b3', '#4', '5', 'b6', '7']),
  mkScale('dblharm', 'Double harmonic', 'Exotic & symmetric', ['1', 'b2', '3', '4', '5', 'b6', '7']),
  mkScale('hirajoshi', 'Hirajoshi', 'Exotic & symmetric', ['1', '2', 'b3', '5', 'b6']),
  mkScale('wholetone', 'Whole tone', 'Exotic & symmetric', ['1', '2', '3', '#4', '#5', 'b7']),
  mkScale('dimhw', 'Diminished (half–whole)', 'Exotic & symmetric', ['1', 'b2', '#2', '3', '#4', '5', '6', 'b7']),
  mkScale('dimwh', 'Diminished (whole–half)', 'Exotic & symmetric', ['1', '2', 'b3', '4', 'b5', '#5', '6', '7']),
  mkScale('bebopdom', 'Bebop dominant', 'Exotic & symmetric', ['1', '2', '3', '4', '5', '6', 'b7', '7'])
];
export const SC: Record<string, Scale> = Object.fromEntries(SCALES.map(s => [s.id, s]));
export const MODES: Scale[] = SCALES.filter(s => s.mode !== undefined);
export const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

/** Relationship text for modes, e.g. D Dorian → { parent: 'C', text: '2nd mode of C major' }. Null for Ionian and non-modes. */
export const modeParent = (root: NoteName, sid: string): { parent: NoteName; text: string } | null => {
  const s = SC[sid];
  if (s.mode === undefined || s.mode === 0) return null;
  const off = SC.ionian.iv[s.mode]; // degree of the major scale this mode starts on
  const parent = ROOTS[mod12(pc(root) - semi(off))][0];
  return { parent, text: `${ORD[s.mode + 1]} mode of ${pretty(parent)} major` };
};

/** The chords built on each degree of a seven-note scale (triads, or sevenths when sev). */
export const diatonic = (sid: string, sev?: boolean): DiatonicChord[] => {
  const sc = SC[sid];
  if (sc.iv.length !== 7) return [];
  const s = sc.semis;
  return s.map((r, i) => {
    const tones = [0, 2, 4].concat(sev ? [6] : []).map(k => mod12(s[(i + k) % 7] - r));
    let ch = identify(tones);
    if (!ch && sev) ch = identify(tones.slice(0, 3));
    return { semi: r, iv: sc.iv[i], q: ch ? ch.id : 'maj' };
  });
};

/** Scales (on the same root) that contain every note of chord type q. */
export const fitScales = (q: string): Scale[] => {
  const p = CH[q].pcset;
  return SCALES.filter(s => {
    const ss = new Set(s.semis);
    return p.every(x => ss.has(x));
  });
};

/* ---------------- Roman numerals ---------------- */
const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Roman numeral for a chord on a scale degree: numeral('b7', '7') → '♭VII7', numeral('2', 'm7') → 'ii7'. */
export const numeral = (iv: Interval, q: string): string => {
  const d = (deg(iv) - 1) % 7,
    acc = prettyIv(iv.replace(/\d+/g, ''));
  const c = CH[q],
    min = isMinor(q) || q === 'dim' || q === 'm7b5' || q === 'dim7';
  let r = ROM[d];
  if (min) r = r.toLowerCase();
  const suf = ({ maj: '', min: '', dim: '°', m7b5: 'ø7', dim7: '°7', aug: '+', aug7: '+7' } as Record<string, string>)[q];
  const s = suf !== undefined ? suf : min && c.sym.startsWith('m') ? c.sym.slice(1) : c.sym;
  return acc + r + s;
};

/* ---------------- Tunings ---------------- */
const mkTuning = (id: string, name: string, notes: string[]): Tuning => ({ id, name, notes, midi: notes.map(noteMidi) });
export const TUNINGS: Record<'guitar' | 'bass', Tuning[]> = {
  guitar: [
    mkTuning('std', 'Standard', ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']),
    mkTuning('dropd', 'Drop D', ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']),
    mkTuning('opene', 'Open E', ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4']),
    mkTuning('openg', 'Open G', ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']),
    mkTuning('dadgad', 'DADGAD', ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']),
    mkTuning('opend', 'Open D', ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4']),
    mkTuning('halfdown', 'Half step down', ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4']),
    mkTuning('dropc', 'Drop C', ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'])
  ],
  bass: [
    mkTuning('std4', 'Standard 4-string', ['E1', 'A1', 'D2', 'G2']),
    mkTuning('dropd4', 'Drop D', ['D1', 'A1', 'D2', 'G2']),
    mkTuning('std5', '5-string (low B)', ['B0', 'E1', 'A1', 'D2', 'G2']),
    mkTuning('std6', '6-string', ['B0', 'E1', 'A1', 'D2', 'G2', 'C3']),
    mkTuning('half4', 'Half step down', ['Eb1', 'Ab1', 'Db2', 'Gb2'])
  ]
};

/* ---------------- Chord fingering ---------------- */
/** Fingers for a chord shape (null when it needs more than four fingers). A barre goes on the lowest fret when it can. */
export const finger = (fr: number[]): Fingering | null => {
  const fingers: (number | null)[] = fr.map(f => (f < 0 ? null : f === 0 ? 0 : null));
  const fretted: { f: number; i: number }[] = [];
  fr.forEach((f, i) => {
    if (f > 0) fretted.push({ f, i });
  });
  if (!fretted.length) return { fingers, barre: null };
  const min = Math.min(...fretted.map(x => x.f));
  const atMin = fretted.filter(x => x.f === min);
  let barre: Barre | null = null,
    next = 1;
  if (atMin.length >= 2) {
    const a = atMin[0].i,
      b = atMin[atMin.length - 1].i;
    let ok = true;
    for (let i = a; i <= b; i++) if (fr[i] < min) ok = false;
    if (ok) {
      barre = { fret: min, from: a, to: b };
      atMin.forEach(x => (fingers[x.i] = 1));
      next = 2;
    }
  }
  const rest = fretted.filter(x => fingers[x.i] == null).sort((p, q) => p.f - q.f || p.i - q.i);
  for (const x of rest) {
    const fg = Math.max(next, barre ? Math.min(4, x.f - min + 1) : 1);
    if (fg > 4) return null;
    fingers[x.i] = fg;
    next = fg + 1;
  }
  return { fingers, barre };
};

/* ---------------- Voicing search (guitar & bass) ---------------- */
/** Every playable shape of chord q on root rootPc, best first (at most 96). */
export const voicings = (tun: Midi[], rootPc: PitchClass, q: string, o: VoicingOptions): Voicing[] => {
  const ch = CH[q],
    n = tun.length,
    span = o.span || 3,
    maxF = o.maxFret || 15;
  const pset = new Set(ch.semis.map(s => (rootPc + s) % 12)),
    req = ch.req.map(s => (rootPc + s) % 12);
  const seen = new Set<string>(),
    out: Voicing[] = [];
  const test = (fr: number[]) => {
    const k = fr.join(',');
    if (seen.has(k)) return;
    seen.add(k);
    const played: number[] = [];
    fr.forEach((f, i) => {
      if (f >= 0) played.push(i);
    });
    if (played.length < (o.min as number)) return; // like the original: no minimum when o.min is unset
    if (o.mask) {
      for (let i = 0; i < n; i++) if (o.mask[i] !== fr[i] >= 0) return;
    }
    const first = played[0],
      last = played[played.length - 1];
    let gaps = 0;
    for (let i = first; i <= last; i++) if (fr[i] < 0) gaps++;
    if (gaps > (o.gaps == null ? 1 : o.gaps)) return;
    const have = new Set(played.map(i => (tun[i] + fr[i]) % 12));
    for (const r of req) if (!have.has(r)) return;
    const bass = (tun[first] + fr[first]) % 12;
    if (!o.inv && bass !== rootPc) return;
    const fx = played.filter(i => fr[i] > 0).map(i => fr[i]);
    const minF = fx.length ? Math.min(...fx) : 0,
      maxFr = fx.length ? Math.max(...fx) : 0;
    if (maxFr - minF > span) return;
    const fg = finger(fr);
    if (!fg) return;
    const hasOpen = played.some(i => fr[i] === 0);
    out.push({
      frets: fr,
      fingers: fg.fingers,
      barre: fg.barre,
      played,
      gaps,
      bass,
      minF,
      maxF: maxFr,
      pos: hasOpen && maxFr <= 4 ? 0 : minF,
      open: hasOpen,
      midi: played.map(i => tun[i] + fr[i])
    });
  };
  for (let s = 0; s + span <= maxF; s++) {
    const opts = tun.map(m => {
      const a = [-1];
      if (o.open && pset.has(m % 12)) a.push(0);
      for (let f = Math.max(1, s); f <= s + span; f++) if (pset.has((m + f) % 12)) a.push(f);
      return a;
    });
    const cur: number[] = new Array(n);
    const dfs = (i: number): void => {
      if (i === n) {
        test(cur.slice());
        return;
      }
      for (const f of opts[i]) {
        cur[i] = f;
        dfs(i + 1);
      }
    };
    dfs(0);
  }
  // drop voicings that are just a fuller voicing with strings removed
  let res = out;
  if (!o.mask) {
    out.sort((a, b) => b.played.length - a.played.length);
    res = [];
    for (const v of out) {
      const sub = res.some(u => u.played.length > v.played.length && v.played.every(i => u.frets[i] === v.frets[i]));
      if (!sub) res.push(v);
    }
  }
  res.sort((a, b) => a.pos - b.pos || b.played.length - a.played.length || a.gaps - b.gaps || a.maxF - b.maxF);
  return res.slice(0, 96);
};

/* ---------------- Keyboard voicings ---------------- */
export const keyVoicings = (rootPc: PitchClass, q: string): KeyVoicing[] => {
  const ch = CH[q];
  const tones = ch.iv.map(iv => ({ iv, s: semi(iv) % 12 })).sort((a, b) => a.s - b.s);
  let base = 60 + rootPc;
  if (base > 66) base -= 12;
  const close: KeyNote[] = tones.map(t => ({ iv: t.iv, m: base + t.s }));
  const out: KeyVoicing[] = [];
  const names = ['Root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion'];
  for (let k = 0; k < Math.min(tones.length, 5); k++) {
    const v = close.map((t, i) => ({ iv: t.iv, m: t.m + (i < k ? 12 : 0) })).sort((a, b) => a.m - b.m);
    while (v[0].m > 67) v.forEach(t => (t.m -= 12));
    out.push({ id: 'inv' + k, name: names[k], notes: v });
  }
  if (tones.length === 4) {
    const v = close.map(t => ({ ...t }));
    v[2].m -= 12;
    out.push({ id: 'drop2', name: 'Drop 2', notes: v.sort((a, b) => a.m - b.m) });
  }
  const lh: KeyNote = { iv: '1', m: 36 + rootPc };
  out.push({ id: 'lh', name: 'Left-hand root + right hand', notes: [lh].concat(close.filter(t => t.iv !== '1' || tones.length < 3)) });
  const third = ch.iv.find(i => /^b?3$|^[24]$/.test(i)),
    sev = ch.iv.find(i => /7$|^6$/.test(i));
  if (third && sev) {
    out.push({
      id: 'shell',
      name: 'Shell (root · 3rd · 7th)',
      notes: [lh, { iv: third, m: 48 + rootPc + semi(third) }, { iv: sev, m: 48 + rootPc + semi(sev) }].sort((a, b) => a.m - b.m)
    });
  }
  return out;
};

/* ---------------- Scale positions ---------------- */
/** k-notes-per-string positions, one starting on each scale tone of the lowest string. */
export const nps = (tun: Midi[], rootPc: PitchClass, semis: number[], k: number): Cell[][] => {
  const pset = new Set(semis.map(s => (rootPc + s) % 12));
  const next = (m: number) => {
    do {
      m++;
    } while (!pset.has(mod12(m)));
    return m;
  };
  return semis.map(s => {
    const st = mod12(rootPc + s - tun[0]);
    let m = tun[0] + st;
    const cells: Cell[] = [];
    for (let i = 0; i < tun.length; i++) {
      let c = 0,
        guard = 0;
      while (c < k && guard++ < 24) {
        const f = m - tun[i];
        if (f >= 0) {
          cells.push([i, f]);
          c++;
        }
        m = next(m);
      }
    }
    return cells;
  });
};
/** The stock positions for a scale: 3 notes per string (2 for pentatonics); blues scales add their extra notes to the pentatonic boxes. */
export const scalePositions = (tun: Midi[], rootPc: PitchClass, sid: string): Cell[][] => {
  const sc = SC[sid];
  if (sc.parent) {
    const par = SC[sc.parent],
      base = nps(tun, rootPc, par.semis, 2);
    const extra = sc.semis.filter(x => !par.semis.includes(x)).map(x => (rootPc + x) % 12);
    return base.map(cells => {
      const fr = cells.map(c => c[1]),
        lo = Math.min(...fr),
        hi = Math.max(...fr),
        add: Cell[] = [];
      tun.forEach((m, i) => {
        for (let f = lo; f <= hi; f++) if (extra.includes((m + f) % 12)) add.push([i, f]);
      });
      return cells.concat(add);
    });
  }
  return nps(tun, rootPc, sc.semis, sc.iv.length >= 6 ? 3 : 2);
};

// CAGED: the five open-chord forms moved up the neck (standard tuning). Each scale shape is the four-fret box
// around one form, one finger per fret; a note that falls between two strings is reached with a stretch.
type CagedForm = [string, PitchClass, number[]];
const CAGED_MAJ: CagedForm[] = [
  ['C', 0, [-1, 3, 2, 0, 1, 0]],
  ['A', 9, [-1, 0, 2, 2, 2, 0]],
  ['G', 7, [3, 2, 0, 0, 0, 3]],
  ['E', 4, [0, 2, 2, 1, 0, 0]],
  ['D', 2, [-1, -1, 0, 2, 3, 2]]
];
const CAGED_MIN: CagedForm[] = [
  ['C', 0, [-1, 3, 1, 0, 1, -1]],
  ['A', 9, [-1, 0, 2, 2, 1, 0]],
  ['G', 7, [3, 1, 0, 0, 3, 3]],
  ['E', 4, [0, 2, 2, 0, 0, 0]],
  ['D', 2, [-1, -1, 0, 2, 3, 1]]
];
export const cagedPositions = (tun: Midi[], rootPc: PitchClass, semis: number[], minor: boolean, N: number): CagedShape[] => {
  const pset = new Set(semis.map(s => (rootPc + s) % 12)),
    out: CagedShape[] = [],
    seen = new Set<string>();
  (minor ? CAGED_MIN : CAGED_MAJ).forEach(([name, formPc, frets]) => {
    const d0 = mod12(rootPc - formPc);
    [d0, d0 + 12].forEach(d => {
      const chord = frets.map((f, s): Cell | null => (f < 0 ? null : [s, f + d])).filter((c): c is Cell => c !== null),
        fr = chord.map(c => c[1]);
      const hi = Math.max(...fr),
        lo = Math.max(0, Math.min(Math.min(...fr), hi - 3));
      if (hi > N) return;
      const cells: Cell[] = [];
      tun.forEach((m, s) => {
        for (let f = lo; f <= hi; f++) if (pset.has((m + f) % 12)) cells.push([s, f]);
      });
      for (let s = 0; s + 1 < tun.length; s++)
        for (let p = tun[s] + hi + 1; p < tun[s + 1] + lo; p++) if (pset.has(p % 12) && p - tun[s] <= N) cells.push([s, p - tun[s]]);
      const key = cells
        .map(c => c.join(':'))
        .sort()
        .join(',');
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        name: name + ' shape',
        short: name,
        cells,
        chord: chord.filter(([s, f]) => pset.has((tun[s] + f) % 12)),
        lo,
        hi: Math.max(...cells.map(c => c[1]))
      });
    });
  });
  return out.sort((a, b) => a.lo - b.lo);
};

// Segovia-style scales: two or three octaves from a root on the 6th or 5th string, climbing the neck with shifts,
// notes shared out over the strings (4-4-4-4-3-3 for three octaves of a seven-note scale).
export const segoviaPositions = (tun: Midi[], rootPc: PitchClass, semis: number[], N: number): SegoviaShape[] => {
  const ss = [...new Set(semis.map(x => x % 12))].sort((a, b) => a - b),
    out: SegoviaShape[] = [];
  [3, 2].forEach(oct =>
    [0, 1].forEach(s0 => {
      for (let f0 = 0; f0 <= N; f0++) {
        if ((tun[s0] + f0) % 12 !== rootPc) continue;
        const start = tun[s0] + f0,
          notes: Midi[] = [];
        for (let o = 0; o < oct; o++) ss.forEach(x => notes.push(start + 12 * o + x));
        notes.push(start + 12 * oct);
        const ns = tun.length - s0,
          base = Math.floor(notes.length / ns),
          extra = notes.length - base * ns;
        if (base < 2) continue;
        const cells: Cell[] = [];
        let idx = 0,
          ok = true;
        for (let j = 0; j < ns && ok; j++) {
          const s = s0 + j,
            cnt = base + (j < extra ? 1 : 0),
            fr: number[] = [];
          for (let c = 0; c < cnt; c++) {
            const f = notes[idx++] - tun[s];
            if (f < 0 || f > N) ok = false;
            fr.push(f);
            cells.push([s, f]);
          }
          if (Math.max(...fr) - Math.min(...fr) > 6) ok = false;
        }
        if (!ok) continue;
        const fr = cells.map(c => c[1]);
        out.push({
          name: `${oct} octaves from the ${s0 === 0 ? '6th' : '5th'} string`,
          short: oct + ' oct',
          cells,
          route: cells.slice(),
          lo: Math.min(...fr),
          hi: Math.max(...fr),
          oct
        });
      }
    })
  );
  return out.sort((a, b) => b.oct - a.oct || a.lo - b.lo);
};

/** Left-hand fingers (1 index … 4 pinky, 0 open) for the notes of one scale or arpeggio position, keyed "string:fret".
 *  box: one finger per fret from a hand position chosen to cover the most notes, stretching with 1 or 4 for a note just outside;
 *  shift (Segovia): each string from its own lowest note, sliding the hand up when a string spans more than four frets. */
export const fingerCells = (cells: Cell[], mode: 'box' | 'shift' = 'box'): Map<string, number> => {
  const out = new Map<string, number>(),
    fr = cells.map(c => c[1]).filter(f => f > 0);
  if (!fr.length) {
    cells.forEach(([s, f]) => out.set(s + ':' + f, 0));
    return out;
  }
  const lo = Math.min(...fr),
    cost = (p: number) => fr.reduce((a, f) => a + (f < p ? (p - f) * 2 : f > p + 3 ? f - p - 3 : 0), 0);
  let P = lo;
  for (let p = lo + 1; p <= lo + 2; p++) if (cost(p) < cost(P)) P = p;
  const strings = new Map<number, number[]>();
  cells.forEach(([s, f]) => {
    if (!strings.has(s)) strings.set(s, []);
    strings.get(s)!.push(f);
  });
  strings.forEach((all, s) => {
    const fs = [...new Set(all)].sort((a, b) => a - b);
    fs.filter(f => f === 0).forEach(() => out.set(s + ':0', 0));
    const n = fs.filter(f => f > 0);
    if (!n.length) return;
    const a = n[0],
      b = n[n.length - 1],
      span = b - a,
      set = (f: number, k: number) => out.set(s + ':' + f, k);
    if (span <= 3) {
      const h = mode === 'shift' ? a : P;
      let k = n.map(f => f - h + 1);
      const mn = Math.min(...k),
        mx = Math.max(...k);
      if (mn < 1) k = k.map(x => x + 1 - mn);
      else if (mx > 4) k = k.map(x => x - (mx - 4));
      n.forEach((f, i) => set(f, Math.max(1, Math.min(4, k[i]))));
    } else if (span === 4 && n.length <= 4) {
      // a stretch: index and pinky on the outside notes
      const mid = n.slice(1, -1);
      set(a, 1);
      set(b, 4);
      if (mid.length === 1) set(mid[0], mid[0] - a <= 1 ? 2 : b - mid[0] <= 1 ? 3 : 2);
      else mid.forEach((f, i) => set(f, i + 2));
    } else {
      // shifting along the string
      let h = a,
        prev: number | null = null;
      n.forEach(f => {
        let k = f - h + 1;
        if (k > 4) {
          k = prev != null && f - prev <= 1 ? 2 : 1;
          h = f - k + 1;
        }
        set(f, k);
        prev = f;
      });
    }
  });
  return out;
};

/** Fret-window positions anchored on each chord/scale tone of the lowest string (arpeggio positions). */
export const windows = (tun: Midi[], rootPc: PitchClass, semis: number[], w: number): Cell[][] => {
  const pset = new Set(semis.map(s => (rootPc + s) % 12));
  return semis.map(s => {
    const f = mod12(rootPc + s - tun[0]);
    const lo = Math.max(0, f - 1),
      hi = f + w - 1,
      cells: Cell[] = [];
    tun.forEach((m, i) => {
      for (let x = lo; x <= hi; x++) if (pset.has((m + x) % 12)) cells.push([i, x]);
    });
    return cells;
  });
};

/** Everything above, as the single object the rest of the app knows as T. */
export const T = {
  ROOTS,
  pc,
  isFlatName,
  pcName,
  midiName,
  noteMidi,
  pretty,
  prettyIv,
  IV,
  DEFAULT_IV,
  semi,
  deg,
  kOf,
  spell,
  CHORDS,
  CH,
  prepChord,
  chordName,
  chordNotes,
  identify,
  isDom,
  isMinor,
  SCALES,
  SC,
  MODES,
  ORD,
  modeParent,
  diatonic,
  fitScales,
  numeral,
  TUNINGS,
  finger,
  voicings,
  keyVoicings,
  nps,
  scalePositions,
  cagedPositions,
  segoviaPositions,
  fingerCells,
  windows
};
export type Theory = typeof T;
