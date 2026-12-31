/* Studio — staff notation: where a pitch sits on a staff, what a key signature holds and where each of its signs goes,
   when a note needs a sign of its own, where a written note can be played on a neck, and the drawing of bars of music
   as a list of plain shapes (the Staff component only paints them). No DOM, no audio. */
import { T, type Cell, type Midi, type NoteName } from './theory';
import { KEYMODES } from './data';

/* ---------------- Pitches as they are written ---------------- */
export type Clef = 'treble' | 'bass';
export type StaffKind = Clef | 'grand' | 'none';
/** A written note: its letter (0 = C … 6 = B), its sign (−1 flat, 0 natural, 1 sharp) and its octave (middle C is C4). */
export interface Pitch {
  l: number;
  a: number;
  o: number;
}
export const LETTERS = 'CDEFGAB',
  LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
/** The order sharps and flats arrive in a key signature, as letters: F C G D A E B, and B E A D G C F. */
export const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6],
  FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
export const midiOf = (p: Pitch): Midi => 12 * (p.o + 1) + LETTER_PC[p.l] + p.a;
/** Lines and spaces counted from C0: each letter is one step. */
export const stepOf = (p: Pitch): number => p.o * 7 + p.l;
const SIGN = ['bb', 'b', '', '#', '##'];
/** "F#", "Bb", "C" — the app's plain spelling (T.pretty turns it into ♯ and ♭). */
export const nameOf = (p: Pitch): NoteName => LETTERS[p.l] + SIGN[p.a + 2];
export const prettyOf = (p: Pitch): string => T.pretty(nameOf(p));
/** A note name ("Eb") as letter and sign. */
export const parseName = (n: NoteName): { l: number; a: number } => {
  let a = 0;
  for (const c of n.slice(1)) a += c === '#' ? 1 : c === 'b' ? -1 : 0;
  return { l: LETTERS.indexOf(n[0]), a };
};
const mod = (x: number, n: number): number => ((x % n) + n) % n;

/* ---------------- Keys and key signatures ---------------- */
/** A key as the staff needs it. fifths: sharps (positive) or flats (negative) in the signature. acc: the sign the
 *  signature gives each letter. scale: how the key writes each of its own notes, by pitch class. */
export interface Key {
  tonic: NoteName;
  mode: string;
  fifths: number;
  acc: number[];
  scale: Map<number, { l: number; a: number }>;
  /** the tonic was renamed (G♯ major has eight sharps: it is written as A♭ major) */
  renamed: boolean;
}
/** Where a major key on each letter sits on the circle of fifths (C = 0, G = 1, F = −1). */
const LETTER_FIFTHS = [0, 2, 4, -1, 1, 3, 5];
/** A mode is written with the signature of the major key that shares its notes: this many steps round the circle. */
export const MODE_FIFTHS: Record<string, number> = {
  major: 0,
  lydian: 1,
  mixolydian: -1,
  dorian: -2,
  aeolian: -3,
  harmmin: -3,
  phrygian: -4
};
/** The signs a signature of this many sharps or flats gives each letter. */
export const sigAcc = (fifths: number): number[] => {
  const acc = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < Math.abs(fifths) && i < 7; i++) acc[fifths > 0 ? SHARP_ORDER[i] : FLAT_ORDER[i]] = fifths > 0 ? 1 : -1;
  return acc;
};
/** The letters a signature changes, in the order they are written: ["F#", "C#", "G#"]. */
export const sigNames = (fifths: number): NoteName[] =>
  (fifths > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.min(7, Math.abs(fifths))).map(l => LETTERS[l] + (fifths > 0 ? '#' : 'b'));
/** Sharps or flats in the signature of a key: positive sharps, negative flats. Not limited to seven. */
export const rawFifths = (tonic: NoteName, mode: string): number => {
  const { l, a } = parseName(tonic);
  return LETTER_FIFTHS[l] + 7 * a + (MODE_FIFTHS[mode] ?? 0);
};
/** The key for a tonic and one of the app's modes. A key that would need more than seven signs is renamed
 *  to the same notes written the other way (D♯ major → E♭ major). */
export function keyOf(tonic: NoteName, mode: string): Key {
  let f = rawFifths(tonic, mode),
    renamed = false;
  if (Math.abs(f) > 7) {
    tonic = T.pcName(T.pc(tonic), f > 0);
    f = rawFifths(tonic, mode);
    renamed = true;
  }
  const sid = (KEYMODES.find(k => k[0] === mode) || KEYMODES[0])[2],
    scale = new Map<number, { l: number; a: number }>();
  T.SC[sid].iv.forEach(iv => {
    const n = T.spell(tonic, iv);
    scale.set(T.pc(n), parseName(n));
  });
  return { tonic, mode, fifths: f, acc: sigAcc(f), scale, renamed };
}
/** The major key with this signature, and the minor key that shares it. */
export const majorOf = (fifths: number): NoteName => {
  const l = mod(4 * fifths, 7);
  return LETTERS[l] + SIGN[sigAcc(fifths)[l] + 2];
};
export const minorOf = (fifths: number): NoteName => {
  const l = mod(4 * fifths + 5, 7);
  return LETTERS[l] + SIGN[sigAcc(fifths)[l] + 2];
};
/** The staff position (0 = bottom line, 8 = top line) of each sign of a signature, in the standard zig-zag. */
const SIG_TREBLE_SHARPS = [8, 5, 9, 6, 3, 7, 4],
  SIG_TREBLE_FLATS = [4, 7, 3, 6, 2, 5, 1];
export const sigPositions = (fifths: number, clef: Clef): number[] =>
  (fifths > 0 ? SIG_TREBLE_SHARPS : SIG_TREBLE_FLATS).slice(0, Math.min(7, Math.abs(fifths))).map(p => (clef === 'bass' ? p - 2 : p));
/** Write a sounding or written MIDI pitch the way the key would: its own notes as the key spells them, a white key
 *  outside the key by its letter, anything else with a sharp in a sharp key (and C major) or a flat in a flat key. */
export function spellIn(m: Midi, K: Key): Pitch {
  const pc = mod(m, 12),
    own = K.scale.get(pc);
  let l: number, a: number;
  if (own) ({ l, a } = own);
  else if (LETTER_PC.includes(pc)) {
    l = LETTER_PC.indexOf(pc);
    a = 0;
  } else if (K.fifths >= 0) {
    l = LETTER_PC.indexOf(pc - 1);
    a = 1;
  } else {
    l = LETTER_PC.indexOf(pc + 1);
    a = -1;
  }
  return { l, a, o: (m - LETTER_PC[l] - a) / 12 - 1 };
}
/** A pitch with a plain name (no key): sharps, or flats when asked. */
export const plainPitch = (m: Midi, flat = false): Pitch => {
  const { l, a } = parseName(T.pcName(m, flat));
  return { l, a, o: (m - LETTER_PC[l] - a) / 12 - 1 };
};

/* ---------------- The staff ---------------- */
/** The step of each clef's bottom line: E4 in the treble clef, G2 in the bass clef. */
export const CLEF_BASE: Record<Clef, number> = { treble: 30, bass: 18 };
/** Where a written note sits: 0 is the bottom line, 1 the space above it … 8 the top line; negative below the staff. */
export const staffPos = (p: Pitch, clef: Clef): number => stepOf(p) - CLEF_BASE[clef];
/** The positions of the ledger lines a note at this position needs, nearest the staff first. */
export const ledgerLines = (pos: number): number[] => {
  const out: number[] = [];
  for (let p = -2; p >= pos; p -= 2) out.push(p);
  for (let p = 10; p <= pos; p += 2) out.push(p);
  return out;
};
/** A stem goes up for notes below the middle line, and down on it or above it. */
export const stemDir = (pos: number): 'up' | 'down' => (pos < 4 ? 'up' : 'down');
/** The stem of several notes on one stem follows the one furthest from the middle line (down when level). */
export const chordStemDir = (poses: number[]): 'up' | 'down' => {
  const hi = Math.max(...poses),
    lo = Math.min(...poses);
  return hi - 4 >= 4 - lo ? 'down' : 'up';
};
/** The sign a note needs beside it, or undefined when the signature (or an earlier sign on that line in the bar)
 *  already says it. A natural (0) is a sign too. mem remembers the signs written so far in the bar, by line or space. */
export function accidentalFor(p: Pitch, K: Key | null, mem: Map<number, number>): number | undefined {
  const step = stepOf(p),
    cur = mem.has(step) ? (mem.get(step) as number) : K ? K.acc[p.l] : 0;
  if (p.a === cur) return undefined;
  mem.set(step, p.a);
  return p.a;
}
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const ordw = (n: number): string => ORD[n] || n + 'th';
/** A staff position in words: "second line", "space just below the staff", "third ledger line below the staff". */
export function posName(pos: number): string {
  if (pos >= 0 && pos <= 8) {
    if (pos % 2) return `${ordw((pos + 1) / 2)} space`;
    return `${ordw(pos / 2 + 1)} line${pos === 0 ? ' (the bottom line)' : pos === 8 ? ' (the top line)' : pos === 4 ? ' (the middle line)' : ''}`;
  }
  const below = pos < 0,
    k = below ? -pos : pos - 8,
    n = Math.floor(k / 2),
    side = below ? 'below' : 'above';
  if (k === 1) return `space just ${side} the staff`;
  return k % 2 === 0
    ? `${ordw(n)} ledger line ${side} the staff`
    : `${below ? 'under' : 'over'} the ${ordw(n)} ledger line ${side} the staff`;
}

/* ---------------- Instruments ---------------- */
export type ReadInst = 'guitar' | 'bass' | 'keys';
/** Guitar and bass guitar are written an octave above the sound; keys as they sound. */
export const writtenShift = (inst: ReadInst): number => (inst === 'keys' ? 0 : 12);
export const staffKind = (inst: ReadInst): Clef | 'grand' => (inst === 'guitar' ? 'treble' : inst === 'bass' ? 'bass' : 'grand');
/** On the grand staff middle C and everything above it goes on the treble staff. */
export const grandClef = (written: Midi): Clef => (written >= 60 ? 'treble' : 'bass');
/** Every place a sounding pitch can be played: [string, fret], lowest string first. */
export const places = (m: Midi, tun: Midi[], frets: number): Cell[] =>
  tun.map((t, s): Cell => [s, m - t]).filter(c => c[1] >= 0 && c[1] <= frets);
/** A hand position on the neck: the frets it reaches. */
export interface HandPos {
  id: string;
  label: string;
  lo: number;
  hi: number;
}
const ROMAN = [
  '',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
  'XVI',
  'XVII',
  'XVIII',
  'XIX',
  'XX'
];
/** The positions a neck of this many frets has: open position (the open strings and frets 1 to 4), then position I, II …
 *  where the first finger sits on that fret and the hand covers it and the four frets above (one of them a stretch). */
export function handPositions(frets: number): HandPos[] {
  const out: HandPos[] = [{ id: 'open', label: 'Open position · frets 0–4', lo: 0, hi: Math.min(4, frets) }];
  for (let n = 1; n + 4 <= frets && n <= 20; n++)
    out.push({ id: String(n), label: `Position ${ROMAN[n]} · frets ${n}–${n + 4}`, lo: n, hi: n + 4 });
  return out;
}
export const inPos = (c: Cell, p: HandPos | null): boolean => !p || (c[1] >= p.lo && c[1] <= p.hi);

/* ---------------- Rhythm ---------------- */
/** How a sixteenth-note step is counted: 1 e & a 2 e & a … */
export const countOf = (t: number): string => (t % 4 === 0 ? String(Math.floor(t / 4) + 1) : t % 4 === 2 ? '&' : t % 4 === 1 ? 'e' : 'a');
/** One thing in a bar: notes on one stem (h), or a rest (no h), lasting d sixteenths. */
export interface Head {
  p: Pitch;
  /** which staff of a grand staff (worked out from the pitch when left out) */
  clef?: Clef;
  /** drawn faintly: the same note shown a second time (middle C on the other staff) */
  ghost?: boolean;
  /** leave the stem alone and write no sign */
  plain?: boolean;
}
export interface Ev {
  h?: Head[];
  d?: number;
  /** tied to the next note */
  tie?: boolean;
  /** a rhythm slash in place of a note */
  slash?: boolean;
  /** where it is played, for the tab staff: [string, fret] */
  tab?: Cell[];
  /** text under it (a note name, a count) and whether that text is quiet */
  lab?: string;
  quiet?: boolean;
  /** a look for this event: 'hl' (picked), 'ok', 'bad' */
  c?: string;
  /** what a tap on it sends (data-v) and how it is announced */
  v?: string;
  say?: string;
  /** a fixed place across the bar, 0 … 1 (for the note-value cards) */
  xf?: number;
  /** a chord symbol written above it: the root and what follows it */
  sym?: { root: string; suf: string };
}
/** Which notes of a bar are beamed together: four eighths filling half a bar, otherwise notes shorter than a quarter
 *  that start in the same beat. Each group lists the indexes of its events. per: sixteenths in the bar. */
export function beamGroups(evs: { t: number; d: number; note: boolean }[], per = 16): number[][] {
  const groups: number[][] = [],
    used = new Set<number>();
  (per === 16 ? [0, 8] : []).forEach(h0 => {
    const g = evs.map((e, i) => ({ e, i })).filter(x => x.e.t >= h0 && x.e.t < h0 + 8);
    if (g.length === 4 && g.every(x => x.e.note && x.e.d === 2)) {
      groups.push(g.map(x => x.i));
      g.forEach(x => used.add(x.i));
    }
  });
  let cur: number[] = [];
  const flush = (): void => {
    if (cur.length > 1) groups.push(cur);
    cur = [];
  };
  evs.forEach((e, i) => {
    if (!(e.note && e.d < 4 && !used.has(i))) return flush();
    if (cur.length && Math.floor(evs[cur[0]].t / 4) !== Math.floor(e.t / 4)) flush();
    cur.push(i);
  });
  flush();
  return groups.sort((a, b) => a[0] - b[0]);
}

/* ---------------- Drawing: bars of music as plain shapes ---------------- */
/** One shape of a drawing. c: its look ('' ink, 'staff', 'mut', 'quiet', 'hl', 'ok', 'ghost', 'bg'). */
export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; c: string }
  | { t: 'path'; d: string; w: number; fill: boolean; c: string; tr?: string }
  | { t: 'ell'; cx: number; cy: number; rx: number; ry: number; open: boolean; w: number; c: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number; c: string }
  | { t: 'poly'; pts: string; c: string }
  | {
      t: 'text';
      x: number;
      y: number;
      s: string;
      size: number;
      anchor: 'start' | 'middle';
      weight: number;
      c: string;
      face?: 'serif' | 'ital';
      sup?: string;
    }
  | { t: 'hit'; x: number; y: number; w: number; h: number; v: string; say: string };
export type TextPrim = Extract<Prim, { t: 'text' }>;
/** What the drawing knows about each note it placed (for the page, and for checking the drawing). */
export interface Placed {
  /** the event's number, counted through the bars */
  i: number;
  x: number;
  y: number;
  pos: number;
  clef: Clef;
  ledgers: number[];
  acc?: number;
  stem?: 'up' | 'down';
  ghost: boolean;
}
export interface ScoreOpts {
  /** the width to fill, and the distance between two staff lines */
  w: number;
  sp?: number;
  staff: StaffKind;
  key?: Key | null;
  time?: [number, number] | null;
  bars: Ev[][];
  /** bars per line */
  perLine?: number;
  /** noteheads only, spread evenly (a chart of notes, not a rhythm) */
  stemless?: boolean;
  /** no barlines */
  nobar?: boolean;
  /** how many slots a bar is divided into (16 sixteenths unless given) */
  len?: number;
  /** a tab staff of this many strings under the notes */
  tab?: number;
  /** the small 8 under the treble clef: sounds an octave lower */
  oct8?: boolean;
  /** all stems this way (the note-value cards) */
  stems?: 'up' | 'down';
  /** repeat signs round the whole of it */
  repeat?: boolean;
  /** leave room above the staff for the chord symbols the events carry */
  symbols?: boolean;
  /** the action a tap on a note sends */
  action?: string;
  /** fixed room above and below the staff, in staff spaces (the note-value cards) */
  ext?: [number, number];
  aria?: string;
}
export interface Score {
  w: number;
  h: number;
  prims: Prim[];
  placed: Placed[];
  aria: string;
  action: string;
}
const f1 = (n: number): number => Math.round(n * 10) / 10;

/** The clefs, signs, rests and flags as stroked or filled paths in a space where two staff lines are 10 apart
 *  (0,0 is the left end of the staff's top line for clefs; the middle of the sign for the rest). Simple shapes, no music font. */
const G = {
  treble:
    'M10,34 C6,31 8,22 13.5,22 C19,22 21,29 19.5,34 C17.5,40 9,42 5,37 C0,31 2,22 8,15 C13,9 19,4 19,-4 C19,-11 15,-15 12.5,-10 C11,-6 11.5,0 12.5,6 L17,48 C18,54 13,57 9.5,54',
  bass: 'M5,11 C4,3 13,-2 18,3 C23,9 19,24 4,33',
  sharpV: 'M-1.7,-6.5V7.5M1.7,-7.5V6.5',
  sharpH: 'M-3.6,-1.4L3.6,-3.6M-3.6,3.6L3.6,1.4',
  flat: 'M-2.4,-12V4.2C6,-0.5 3,-7 -2.4,-2',
  natV: 'M-2,-9V3.6M2,9V-3.6',
  natH: 'M-2,3.4L2,2M-2,-2L2,-3.4',
  qrest: 'M-2.5,-12 L3.5,-4.5 C0,-1.5 -1,1 3.5,6.5 C-2,4.5 -5,8 0.5,13',
  rest8: 'M-3,-3.2 Q1.5,-2.2 4,-5.8 L0.5,9',
  rest16: 'M-3,-3.2 Q1.5,-2.2 4,-5.8 L-1.5,17 M-5,6.8 Q-0.5,7.8 1.6,4.4'
};

/** Draw bars of music. Notes are spaced by time, evenly; beams join the notes of a beat. */
export function score(o: ScoreOpts): Score {
  const sp = o.sp || 10,
    h = sp / 2,
    s = sp / 10,
    W = Math.max(160, Math.floor(o.w));
  const kind = o.staff,
    grand = kind === 'grand',
    K = o.key || null,
    f = K ? K.fifths : 0,
    stemless = !!o.stemless;
  const GS = 9.5 * sp,
    hx = 0.6 * sp;
  const staves: (Clef | 'none')[] = grand ? ['treble', 'bass'] : [kind as Clef | 'none'];
  const top = (c: Clef | 'none'): number => (grand && c === 'bass' ? GS : 0);
  const Y = (pos: number, c: Clef | 'none'): number => top(c) + 4 * sp - pos * h;
  const prims: Prim[] = [],
    placed: Placed[] = [];
  /* ---- pass 1: every event's time, staff position, sign and stem; and how far the drawing reaches up and down ---- */
  interface H2 extends Head {
    clef: Clef;
    pos: number;
    y: number;
    acc?: number;
  }
  interface E2 {
    src: Ev;
    i: number;
    t: number;
    d: number;
    h: H2[];
    stem: boolean;
    dir: 'up' | 'down';
    hiP: number;
    loP: number;
    clef: Clef | 'none';
    se: number;
    x: number;
    sx: number;
    beamed: boolean;
    nat: number;
  }
  let gi = 0,
    minY = 0,
    maxY = 4 * sp + (grand ? GS : 0),
    labels = false,
    beams = false;
  if (kind === 'treble' || grand) {
    minY = -1.7 * sp;
    if (!grand) maxY = 5.9 * sp;
  }
  if (kind === 'none') maxY = 4 * sp;
  if (f && kind !== 'bass' && kind !== 'none') minY = Math.min(minY, -1.6 * sp);
  const bars: E2[][] = o.bars.map(evs => {
    let t = 0;
    const mem = new Map<number, number>();
    return evs.map(src => {
      const d = src.d || 1,
        E: E2 = {
          src,
          i: gi++,
          t,
          d,
          h: [],
          stem: false,
          dir: 'up',
          hiP: 0,
          loP: 0,
          clef: staves[0],
          se: 0,
          x: 0,
          sx: 0,
          beamed: false,
          nat: 0
        };
      t += d;
      E.h = (src.h || []).map(q => {
        const clef: Clef = q.clef || (grand ? grandClef(midiOf(q.p)) : kind === 'bass' ? 'bass' : 'treble'),
          pos = kind === 'none' ? 4 : staffPos(q.p, clef),
          H: H2 = { ...q, clef, pos, y: Y(pos, kind === 'none' ? 'none' : clef) };
        if (K && !q.plain && !q.ghost) H.acc = accidentalFor(q.p, K, mem);
        else if (!K && !q.plain && !q.ghost && kind !== 'none') H.acc = accidentalFor(q.p, null, mem);
        if (q.ghost) H.acc = q.p.a !== (K ? K.acc[q.p.l] : 0) ? q.p.a : undefined;
        minY = Math.min(minY, H.y - h - 2);
        maxY = Math.max(maxY, H.y + h + 2);
        return H;
      });
      if (src.lab != null) labels = true;
      E.stem = !stemless && !src.slash && E.h.length > 0 && d < 16;
      if (E.h.length) E.clef = kind === 'none' ? 'none' : E.h[0].clef;
      if (E.stem) {
        const ps = E.h.map(q => q.pos);
        E.hiP = Math.max(...ps);
        E.loP = Math.min(...ps);
        E.dir = o.stems || (ps.length === 1 ? stemDir(ps[0]) : chordStemDir(ps));
        E.se = E.dir === 'up' ? Math.min(Y(E.hiP, E.clef) - 3.5 * sp, Y(4, E.clef)) : Math.max(Y(E.loP, E.clef) + 3.5 * sp, Y(4, E.clef));
        minY = Math.min(minY, E.se);
        maxY = Math.max(maxY, E.se);
        if (d < 4) beams = true;
      }
      return E;
    });
  });
  if (beams) {
    minY -= 0.9 * sp;
    maxY += 0.9 * sp;
  }
  if (o.oct8) maxY = Math.max(maxY, 7.7 * sp);
  if (o.ext) {
    minY = o.ext[0] * sp;
    maxY = o.ext[1] * sp;
  }
  const above = o.symbols ? 2.6 * sp : 0,
    ty = 5 + above - minY;
  const labSize = Math.max(11, 1.2 * sp),
    labY = maxY + 1.7 * sp,
    afterLab = labels ? labY + 0.7 * sp : maxY + 0.3 * sp;
  const ns = o.tab || 0,
    ts = 1.3 * sp,
    TS = afterLab + 1.5 * sp,
    tabY = (st: number): number => TS + (ns - 1 - st) * ts;
  const sysH = ty + (ns ? TS + (ns - 1) * ts + 0.9 * sp : afterLab) + 6;
  const perLine = o.perLine || bars.length || 1,
    nsys = Math.max(1, Math.ceil(bars.length / perLine));
  const xL = grand ? 15 : 4,
    cw = kind === 'none' ? 0.3 * sp : 3.7 * sp,
    nsig = Math.min(7, Math.abs(f)),
    ksw = nsig && kind !== 'none' ? nsig * 1.05 * sp + 0.7 * sp : 0;
  /* ---- shape helpers (oy: the system's offset down the page) ---- */
  let oy = 0;
  const line = (x1: number, y1: number, x2: number, y2: number, w: number, c = ''): void => {
    prims.push({ t: 'line', x1: f1(x1), y1: f1(y1 + oy), x2: f1(x2), y2: f1(y2 + oy), w, c });
  };
  const glyph = (d: string, x: number, y: number, w: number, c = '', fill = false): void => {
    prims.push({ t: 'path', d, w, fill, c, tr: `translate(${f1(x)} ${f1(y + oy)}) scale(${s})` });
  };
  const circ = (cx: number, cy: number, r: number, c = ''): void => {
    prims.push({ t: 'ell', cx: f1(cx), cy: f1(cy + oy), rx: f1(r), ry: f1(r), open: false, w: 0, c });
  };
  const rect = (x: number, y: number, w: number, hh: number, c = '', rx = 0): void => {
    prims.push({ t: 'rect', x: f1(x), y: f1(y + oy), w: f1(w), h: f1(hh), rx, c });
  };
  const text = (x: number, y: number, str: string, size: number, c = '', anchor: 'start' | 'middle' = 'middle', weight = 700): TextPrim => {
    const p: TextPrim = { t: 'text', x: f1(x), y: f1(y + oy), s: str, size: f1(size), anchor, weight, c };
    prims.push(p);
    return p;
  };
  /** A sharp, flat or natural with its middle at (x, y). */
  const sign = (a: number, x: number, y: number, c: string): void => {
    if (a > 0) {
      glyph(G.sharpV, x, y, 1.1, c);
      glyph(G.sharpH, x, y, 2.1, c);
      if (a > 1) glyph(G.sharpV + G.sharpH, x - 0.85 * sp, y, 1.3, c);
    } else if (a < 0) {
      glyph(G.flat, x, y, 1.4, c);
      if (a < -1) glyph(G.flat, x - 0.8 * sp, y, 1.4, c);
    } else {
      glyph(G.natV, x, y, 1.1, c);
      glyph(G.natH, x, y, 2, c);
    }
  };
  const restGlyph = (d: number, x: number, yTop: number, c: string, oneLine: boolean): void => {
    const base = d === 12 ? 8 : d === 6 ? 4 : d === 3 ? 2 : d,
      mid = yTop + 2 * sp;
    // the whole rest hangs from the fourth line, the half rest sits on the middle line
    if (base === 16) rect(x - 0.65 * sp, oneLine ? mid : yTop + sp, 1.3 * sp, 0.5 * sp, c);
    else if (base === 8) rect(x - 0.65 * sp, mid - 0.5 * sp, 1.3 * sp, 0.5 * sp, c);
    else if (base === 4) glyph(G.qrest, x, mid, 2.3, c);
    else {
      circ(x - 3 * s, mid - 4.6 * s, 2.1 * s, c);
      if (base === 1) circ(x - 5 * s, mid + 5.4 * s, 2.1 * s, c);
      glyph(base === 2 ? G.rest8 : G.rest16, x, mid, 1.6, c);
    }
    if (d !== base) circ(x + 1.15 * sp, mid - 0.5 * sp, 0.17 * sp, c);
  };
  for (let si = 0; si < nsys; si++) {
    oy = si * sysH + ty;
    const sb = bars.slice(si * perLine, (si + 1) * perLine),
      tsw = o.time && si === 0 ? 2.6 * sp : 0;
    const xs = xL + cw + ksw + tsw + (o.repeat && si === 0 ? 1.7 * sp : 0),
      xe = W - 5,
      bw = (xe - xs) / perLine,
      xEnd = sb.length ? xs + bw * sb.length : xe;
    staves.forEach(st => {
      if (st === 'none') line(xL, 2 * sp, xEnd, 2 * sp, 1, 'staff');
      else for (let i = 0; i < 5; i++) line(xL, top(st) + i * sp, xEnd, top(st) + i * sp, 1, 'staff');
      if (st === 'treble') {
        glyph(G.treble, xL + 0.45 * sp, top(st), 2.1);
        circ(xL + 0.45 * sp + 10 * s, top(st) + 51.5 * s, 2.3 * s);
        if (o.oct8) text(xL + 1.5 * sp, 7.4 * sp, '8', 1.25 * sp).face = 'ital';
      } else if (st === 'bass') {
        const bx = xL + 0.45 * sp,
          by = top(st);
        glyph(G.bass, bx, by, 2.6);
        circ(bx + 5.5 * s, by + 11 * s, 2.8 * s);
        // the two dots sit either side of the F line (the fourth line)
        circ(bx + 26 * s, by + 5 * s, 1.9 * s);
        circ(bx + 26 * s, by + 15 * s, 1.9 * s);
      }
      if (st !== 'none' && K) sigPositions(f, st).forEach((p, i) => sign(f > 0 ? 1 : -1, xL + cw + (i + 0.55) * 1.05 * sp, Y(p, st), ''));
      if (tsw && o.time && st !== 'none')
        o.time.forEach((n, k) => {
          text(xL + cw + ksw + 1.2 * sp, top(st) + (1.93 + 2 * k) * sp, String(n), 2.35 * sp, '', 'middle', 800).face = 'serif';
        });
    });
    const yb1 = grand ? GS + 4 * sp : 4 * sp;
    if (grand) {
      line(xL, 0, xL, yb1, 1.2);
      prims.push({
        t: 'path',
        d: `M${xL - 3},${f1(oy)} C${xL - 13},${f1(oy + yb1 * 0.22)} ${xL - 2},${f1(oy + yb1 * 0.36)} ${xL - 11},${f1(oy + yb1 / 2)} C${xL - 2},${f1(oy + yb1 * 0.64)} ${xL - 13},${f1(oy + yb1 * 0.78)} ${xL - 3},${f1(oy + yb1)}`,
        w: 2,
        fill: false,
        c: ''
      });
    }
    if (ns) {
      for (let i = 0; i < ns; i++) line(xL, TS + i * ts, xEnd, TS + i * ts, 1, 'staff');
      const fsz = ((ns - 1) * ts) / 3.7;
      ['T', 'A', 'B'].forEach((ch, i) => text(xL + 1.5 * sp, TS + ((i + 0.93) * (ns - 1) * ts) / 3, ch, fsz));
      line(xL, 0, xL, TS + (ns - 1) * ts, 1.2);
    }
    const barline = (x: number, k: 'thin' | 'end' | 'repS' | 'repE'): void => {
      const seg = (xx: number, w: number): void => {
        if (kind !== 'none') line(xx, 0, xx, yb1, w);
        else line(xx, sp, xx, 3 * sp, w);
        if (ns) line(xx, TS, xx, TS + (ns - 1) * ts, w);
      };
      const dots = (xx: number): void => {
        circ(xx, 1.5 * sp, 0.2 * sp);
        circ(xx, 2.5 * sp, 0.2 * sp);
      };
      if (k === 'thin') seg(x, 1.1);
      else if (k === 'end') {
        seg(x - 0.55 * sp, 1.1);
        seg(x - 0.12 * sp, 0.38 * sp);
      } else if (k === 'repS') {
        seg(x + 0.15 * sp, 0.38 * sp);
        seg(x + 0.6 * sp, 1.1);
        dots(x + 1.05 * sp);
      } else {
        dots(x - 1.05 * sp);
        seg(x - 0.6 * sp, 1.1);
        seg(x - 0.15 * sp, 0.38 * sp);
      }
    };
    if (o.repeat && si === 0) barline(xs - 1.3 * sp, 'repS');
    sb.forEach((evs, k) => {
      const bx = xs + k * bw,
        last = si * perLine + k === bars.length - 1;
      const padL = o.nobar ? 1.3 * sp : 1.9 * sp,
        padR = 0.7 * sp,
        len = o.len || (stemless ? evs.length : 16),
        inner = bw - padL - padR;
      if (!o.nobar) barline(bx + bw, last ? (o.repeat ? 'repE' : 'end') : 'thin');
      evs.forEach(E => {
        E.x = bx + padL + (E.src.xf != null ? E.src.xf : (E.t + (stemless ? 0.5 : 0)) / len) * inner;
        if (E.stem) E.sx = E.x + (E.dir === 'up' ? hx : -hx);
      });
      /* beams */
      const groups = stemless
          ? []
          : beamGroups(
              evs.map(E => ({ t: E.t, d: E.d, note: E.stem })),
              len
            ),
        after: (() => void)[] = [];
      groups.forEach(idx => {
        const grp = idx.map(i => evs[i]),
          all = grp.flatMap(E => [E.hiP, E.loP]),
          dir = o.stems || chordStemDir(all),
          st = grp[0].clef;
        grp.forEach(E => {
          E.dir = dir;
          E.sx = E.x + (dir === 'up' ? hx : -hx);
          E.nat =
            dir === 'up' ? Math.min(Y(E.hiP, st) - 3.1 * sp, Y(4, st) - 0.5 * sp) : Math.max(Y(E.loP, st) + 3.1 * sp, Y(4, st) + 0.5 * sp);
        });
        const a = grp[0],
          b = grp[grp.length - 1],
          span = b.sx - a.sx,
          lim = (0.9 * sp) / span;
        const sl = Math.max(-lim, Math.min(lim, (b.nat - a.nat) / span)),
          at = (x: number): number => a.nat + sl * (x - a.sx);
        const diffs = grp.map(E => E.nat - at(E.sx)),
          shift = dir === 'up' ? Math.min(...diffs) : Math.max(...diffs);
        grp.forEach(E => {
          E.se = at(E.sx) + shift;
          E.beamed = true;
        });
        const bt = (dir === 'up' ? 1 : -1) * 0.5 * sp,
          c = grp.every(E => E.src.c) ? (grp[0].src.c as string) : '',
          sys = oy;
        const poly = (x1: number, x2: number, off: number): void => {
          const y1 = at(x1) + shift + off + sys,
            y2 = at(x2) + shift + off + sys;
          prims.push({ t: 'poly', pts: `${f1(x1)},${f1(y1)} ${f1(x2)},${f1(y2)} ${f1(x2)},${f1(y2 + bt)} ${f1(x1)},${f1(y1 + bt)}`, c });
        };
        after.push(() => {
          poly(a.sx, b.sx, 0);
          const off2 = (dir === 'up' ? 1 : -1) * 0.78 * sp;
          grp.forEach((E, j) => {
            if (E.d !== 1) return;
            const nx = grp[j + 1],
              pv = grp[j - 1];
            if (nx && nx.d === 1) poly(E.sx, nx.sx, off2);
            else if (!(pv && pv.d === 1)) {
              if (nx) poly(E.sx, E.sx + 0.95 * sp, off2);
              else poly(E.sx - 0.95 * sp, E.sx, off2);
            }
          });
        });
      });
      evs.forEach((E, j) => {
        const c = E.src.c || '',
          st = E.clef;
        if (E.src.sym) text(E.x - 0.6 * sp, minY - 0.7 * sp, E.src.sym.root, 1.75 * sp, c, 'start', 800).sup = E.src.sym.suf;
        if (E.src.slash) line(E.x - 0.55 * sp, 3 * sp, E.x + 0.55 * sp, sp, 0.42 * sp, c);
        else if (!E.h.length) restGlyph(E.d, E.d === len && !E.src.xf ? bx + bw / 2 : E.x, top(st), c || '', kind === 'none');
        E.h.forEach(q => {
          const hc = q.ghost ? 'ghost' : c,
            yc = kind === 'none' ? 'none' : q.clef,
            leds = kind === 'none' ? [] : ledgerLines(q.pos);
          leds.forEach(p => line(E.x - 1.05 * sp, Y(p, yc), E.x + 1.05 * sp, Y(p, yc), 1.1, q.ghost ? 'ghost' : ''));
          if (q.acc !== undefined) sign(q.acc, E.x - 1.55 * sp, q.y, hc);
          const open = !stemless && E.d >= 8;
          prims.push({
            t: 'ell',
            cx: f1(E.x),
            cy: f1(q.y + oy),
            rx: f1((open ? 0.6 : 0.64) * sp),
            ry: f1((open ? 0.37 : 0.44) * sp),
            open,
            w: f1(0.17 * sp),
            c: hc
          });
          if (!stemless && [3, 6, 12].includes(E.d)) circ(E.x + 1.2 * sp, q.pos % 2 === 0 ? q.y - h : q.y, 0.17 * sp, c);
          placed.push({
            i: E.i,
            x: f1(E.x),
            y: f1(q.y),
            pos: q.pos,
            clef: q.clef,
            ledgers: leds,
            acc: q.acc,
            stem: E.stem ? E.dir : undefined,
            ghost: !!q.ghost
          });
        });
        if (E.stem) {
          const y0 = E.dir === 'up' ? Y(E.loP, st) - 0.12 * sp : Y(E.hiP, st) + 0.12 * sp;
          line(E.sx, y0, E.sx, E.se, 1.3, c);
          if (E.d < 4 && !E.beamed) {
            const u = E.dir === 'up' ? 1 : -1,
              flag = (yy: number): void => {
                prims.push({
                  t: 'path',
                  d: `M${f1(E.sx)},${f1(yy + oy)} c0,${f1(u * 1.1 * sp)} ${f1(1.15 * sp)},${f1(u * 1.3 * sp)} ${f1(0.75 * sp)},${f1(u * 2.7 * sp)}`,
                  w: f1(0.2 * sp),
                  fill: false,
                  c
                });
              };
            flag(E.se);
            if (E.d === 1) flag(E.se + u * 0.8 * sp);
          }
        }
        if (E.src.tie && evs[j + 1] && E.h.length) {
          const N2 = evs[j + 1],
            up = E.dir === 'up',
            yy = E.h[0].y + (up ? 0.8 : -0.8) * sp + oy,
            x1 = E.x + 0.5 * sp,
            x2 = N2.x - 0.5 * sp;
          prims.push({
            t: 'path',
            d: `M${f1(x1)},${f1(yy)} Q${f1((x1 + x2) / 2)},${f1(yy + (up ? 0.95 : -0.95) * sp)} ${f1(x2)},${f1(yy)}`,
            w: f1(0.16 * sp),
            fill: false,
            c
          });
        }
        if (E.src.lab != null) text(E.x, labY, E.src.lab, labSize, E.src.quiet ? 'quiet' : c || 'mut');
        if (ns && E.src.tab)
          E.src.tab.forEach(([st2, fr]) => {
            const w = String(fr).length > 1 ? 1.6 * sp : 1.1 * sp;
            rect(E.x - w / 2, tabY(st2) - 0.6 * sp, w, 1.2 * sp, 'bg');
            text(E.x, tabY(st2) + 0.43 * sp, String(fr), 1.25 * sp, c);
          });
        if (o.action && E.src.v != null)
          prims.push({
            t: 'hit',
            x: f1(E.x - Math.min(1.5 * sp, inner / len / 2)),
            y: f1(minY - 2 + oy),
            w: f1(Math.min(3 * sp, inner / len)),
            h: f1(sysH - ty - minY + 2),
            v: E.src.v,
            say: E.src.say || ''
          });
      });
      after.forEach(fn => fn());
    });
  }
  return { w: W, h: Math.ceil(nsys * sysH), prims, placed, aria: o.aria || 'Notation', action: o.action || '' };
}
