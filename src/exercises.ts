/* Studio — technique exercises for each hand: the library, and the rules that write each exercise out as notes.
   An exercise is made for the instrument as it is set up (its strings and frets, or the keyboard, or the drum kit), the
   hand asked for, and the choices made for it (a variation, a start position, a string, a key), so it moves to any
   position or key. This also holds the speed-up schedule and the checking of what was saved.
   Pure functions: no DOM, no audio. */
import type { Midi } from './theory';
import type { Opt } from './ui/types';

/* ---------------- Types ---------------- */
export type ExInst = 'guitar' | 'bass' | 'keys' | 'drums';
/** The hand switch: left, right or both. */
export type ExHand = 'l' | 'r' | 'b';
/** What a hand does on an instrument. Guitar and bass: the fretting hand, the picking hand, or both. Keys: the left
 *  hand, the right hand, or the two together. Drums: the hands with one of them leading, or hands and feet. */
export type Role = 'fret' | 'pick' | 'both' | 'L' | 'R' | 'LR' | 'lead' | 'limbs';
/** One note of an exercise. */
export interface ExNote {
  /** its pitch (null for a drum) */
  m: Midi | null;
  /** where it is on a neck: string (0 is the lowest) and fret */
  s?: number;
  f?: number;
  /** the finger that holds it down: 1 to 4 on a neck (0 or none: an open string), 1 to 5 on the keyboard */
  fg?: number;
  /** the hand that plays it: on the keyboard, or the stick on a drum ('F': a foot) */
  hand?: 'R' | 'L' | 'F';
  /** how the picking hand sounds it: p, i, m, a, or a down or up stroke of the pick */
  rh?: string;
  /** 'H' hammer-on, 'P' pull-off, 'x' a dead note, 'rake' the same finger dragged across from the string above */
  tech?: string;
  acc?: boolean;
  /** the drum it is played on, and how many grace notes come before it (1: a flam, 2: a drag) */
  drum?: string;
  grace?: number;
}
/** Notes that start together: when (in steps from the start) and for how long. */
export interface ExEvent {
  t: number;
  d: number;
  n: ExNote[];
}
/** A finger kept down while the others move. sound: it is heard too (a held key), not only held (a fretted finger). */
export interface ExHold {
  m: Midi;
  s?: number;
  f?: number;
  fg: number;
  hand?: 'R' | 'L';
  sound?: boolean;
}
/** An exercise written out. spb: steps to a beat (2 eighths, 3 triplets, 4 sixteenths); len: its length in steps, whole bars of four beats. */
export interface ExBuilt {
  spb: number;
  len: number;
  events: ExEvent[];
  holds: ExHold[];
}
/** A set of variations: one is chosen. The first is the usual one. */
export interface ExVar {
  id: string;
  label: string;
  items: Opt[];
}
/** The choices kept for one exercise on one instrument. */
export interface ExOpt {
  v: Record<string, string>;
  pos?: number;
  str?: number;
  key?: number;
  bpm?: number;
}
/** The instrument as it is set up: its open strings low to high (none on keys and drums), its frets, whether it is
 *  strung left-handed, and whether it is a guitar in standard tuning (the chord shapes are written for that). */
export interface ExEnv {
  inst: ExInst;
  open: Midi[];
  frets: number;
  lefty: boolean;
  std: boolean;
}
/** Everything a rule needs to write its exercise: the instrument, the hand, and the choices settled to ones that fit. */
export interface ExCtx extends ExEnv {
  role: Role;
  /** drums: the hand that leads */
  lead: 'R' | 'L';
  v: Record<string, string>;
  pos: number;
  str: number;
  key: number;
}
export type ExCtl = 'pos' | 'str' | 'key';
export interface ExDef {
  id: string;
  insts: ExInst[];
  roles: Role[];
  /** its heading in the list, its name, what it trains, how to practise it, and a word of care where one is due */
  group: string;
  name: string;
  trains: string;
  how: string[];
  care?: string;
  /** which way of playing it is for ("fingerstyle", "pick" …), shown beside the title */
  style?: string;
  /** the tempo it starts at */
  bpm: number;
  vars?: (e: ExEnv) => ExVar[];
  /** which of start position, string and key can be chosen, with the choices made so far */
  ctl?: (c: ExCtx) => ExCtl[];
  /** the lowest and highest start position and string, and the keys offered (all twelve unless given) */
  posRange?: (c: ExCtx) => [number, number];
  posDef?: number;
  strRange?: (c: ExCtx) => [number, number];
  strDef?: (c: ExCtx) => number;
  keys?: (c: ExCtx) => number[];
  /** the key is a minor one when this says so (for its name) */
  minor?: (c: ExCtx) => boolean;
  build: (c: ExCtx) => ExBuilt;
}

/* ---------------- Small helpers ---------------- */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const mod = (x: number, n: number): number => ((x % n) + n) % n;
export const DOWN = '↓',
  UP = '↑';
/** Strict alternate picking: down, up, down, up. */
const stroke = (i: number): string => (i % 2 ? UP : DOWN);
/** Strict alternation of the index and middle fingers, starting with the one named. */
const imAt = (i: number, lead = 'i'): string => ((i % 2 === 0) === (lead === 'i') ? 'i' : 'm');
/** A fretted note: string, fret and finger (an open string has finger 0). */
const fr = (c: ExEnv, s: number, f: number, fg: number, more: Partial<ExNote> = {}): ExNote => ({
  m: c.open[s] + f,
  s,
  f,
  fg: f === 0 ? 0 : fg,
  ...more
});
/** Notes one after another, each d steps long, starting at step t0. */
const row = (notes: (ExNote | ExNote[])[], d = 1, t0 = 0): ExEvent[] =>
  notes.map((n, i) => ({ t: t0 + i * d, d, n: Array.isArray(n) ? n : [n] }));
/** An exercise from its events: its length is rounded up to whole bars, so the click stays with it when it repeats. */
const line = (spb: number, events: ExEvent[], holds: ExHold[] = []): ExBuilt => {
  const end = events.reduce((a, e) => Math.max(a, e.t + e.d), 0),
    bar = spb * 4;
  return { spb, len: Math.max(bar, Math.ceil(end / bar) * bar), events, holds };
};
/** The alternate strokes of the instrument: a pick's down and up on guitar, index and middle on bass. */
const alt = (c: ExEnv, i: number): string => (c.inst === 'bass' ? imAt(i) : stroke(i));
const withAlt = (c: ExEnv, notes: ExNote[]): ExNote[] => notes.map((n, i) => ({ ...n, rh: alt(c, i) }));

/* ---------------- The 24 orders of four fingers ---------------- */
/** Every order of the four fingers, as "1234", "1243" … in counting order. */
export const PERMS: string[] = (() => {
  const out: string[] = [];
  const go = (left: number[], done: string): void => {
    if (!left.length) out.push(done);
    left.forEach((f, i) => go(left.slice(0, i).concat(left.slice(i + 1)), done + f));
  };
  go([1, 2, 3, 4], '');
  return out;
})();
const PAIRS = ['12', '13', '14', '23', '24', '34'];
const pairOpts = (ps: string[]): Opt[] => ps.map((p): Opt => [p, p[0] + ' and ' + p[1]]);
const dashed = (p: string): string => p.split('').join('-');

/* ---------------- Scales and chords in one hand position on a neck ---------------- */
const MAJOR = [0, 2, 4, 5, 7, 9, 11],
  HARM_MIN = [0, 2, 3, 5, 7, 8, 11];
/** A run of pitches (semitones above the root, rising) fingered inside one hand position: one finger to a fret, no
 *  shifts. It looks for a position where every note is there, the root under the finger that suits the run; when the
 *  tuning leaves a hole it reaches one fret further with the fourth finger. Null when no position holds it. */
export function posRun(c: ExEnv, rootPc: number, semis: number[], pref: number[]): ExNote[] | null {
  const n = c.open.length;
  for (const width of [3, 4])
    for (let s0 = 0; s0 < n; s0++)
      for (const oct of [0, 12]) {
        const r = mod(rootPc - c.open[s0], 12) + oct;
        for (const d of pref) {
          const p = r + d;
          if (p < 1 || r < 1 || p + width > c.frets) continue;
          const out: ExNote[] = [];
          let s = s0,
            ok = true;
          for (const semi of semis) {
            const m = c.open[s0] + r + semi;
            let hit = -1;
            for (let x = s; x < n && hit < 0; x++) {
              const f = m - c.open[x];
              if (f >= p && f <= p + width) hit = x;
            }
            if (hit < 0) {
              ok = false;
              break;
            }
            s = hit;
            const f = m - c.open[s];
            out.push(fr(c, s, f, Math.min(4, f - p + 1)));
          }
          if (ok) return out;
        }
      }
  return null;
}
/** The same run along one string, the first finger sliding: what is left when no position holds it. */
const oneString = (c: ExEnv, rootPc: number, semis: number[]): ExNote[] => {
  const s = Math.min(1, c.open.length - 1),
    r = mod(rootPc - c.open[s], 12) || 12,
    top = semis[semis.length - 1],
    base = r + top > c.frets ? Math.max(0, c.frets - top) : r;
  return semis.map(x => fr(c, s, base + x, 1));
};
const runIn = (c: ExEnv, rootPc: number, semis: number[], pref: number[]): ExNote[] =>
  posRun(c, rootPc, semis, pref) || oneString(c, rootPc, semis);
/** Up and back: the run, then the same notes backwards without playing the top one twice. */
const upDown = <X>(a: X[]): X[] => a.concat(a.slice(0, -1).reverse());

/* ---------------- Open chords for the picking hand (guitar, standard tuning) ---------------- */
interface Shape {
  frets: number[];
  fingers: number[];
  /** the bass strings the thumb plays, the first being the root */
  bass: number[];
}
const SHAPES: Record<string, Shape> = {
  open: { frets: [0, 0, 0, 0, 0, 0], fingers: [0, 0, 0, 0, 0, 0], bass: [0, 1, 2] },
  am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], bass: [1, 2, 3] },
  c: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], bass: [1, 2, 3] },
  e: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0], bass: [0, 1, 2] }
};
const OVER = (e: ExEnv): ExVar => ({
  id: 'over',
  label: 'Over',
  items: e.std
    ? [
        ['open', 'Open strings'],
        ['am', 'A minor'],
        ['c', 'C'],
        ['e', 'E']
      ]
    : [['open', 'Open strings']]
});
/** The chord held under a fingerstyle pattern (open strings when the guitar is not in standard tuning). */
const shapeOf = (c: ExCtx): Shape => {
  if (!c.std || !SHAPES[c.v.over]) {
    const n = c.open.length;
    return { frets: c.open.map(() => 0), fingers: c.open.map(() => 0), bass: [0, 1, 2].map(x => Math.min(x, n - 1)) };
  }
  return SHAPES[c.v.over];
};
/** The string each finger of the picking hand plays: the thumb a bass string, i, m and a the three highest. */
const pluck = (c: ExCtx, sh: Shape, letter: string, bass = 0): ExNote => {
  const n = c.open.length,
    s = letter === 'p' ? sh.bass[bass] : n - 3 + 'ima'.indexOf(letter);
  return fr(c, s, sh.frets[s], sh.fingers[s], { rh: letter });
};
const shapeHolds = (c: ExCtx, sh: Shape): ExHold[] =>
  sh.frets.flatMap((f, s) => (f > 0 ? [{ m: c.open[s] + f, s, f, fg: sh.fingers[s] }] : []));

/* ---------------- Keyboard: where the hands sit, and the standard scale fingerings ---------------- */
/** The names the keys are known by: major keys, then minor keys, by pitch class. */
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
/** The standard fingering of each scale over one octave going up, by the pitch class of its key note: the right
 *  hand's, then the left hand's, for the major scales and for the harmonic minors. In more than one octave the
 *  pattern goes round (see scaleFingers). */
const SAME = [0, 2, 4, 7, 9];
const table = (rest: Record<number, string>, usual: string): Record<number, string> => {
  const out: Record<number, string> = { ...rest };
  SAME.forEach(pc => (out[pc] = usual));
  return out;
};
const RH_MAJ = table(
    { 11: '12312345', 5: '12341234', 10: '41231234', 3: '31234123', 8: '34123123', 1: '23123412', 6: '23412312' },
    '12312345'
  ),
  LH_MAJ = table({ 11: '43214321', 5: '54321321', 10: '32143213', 3: '32143213', 8: '32143213', 1: '32143213', 6: '43213214' }, '54321321'),
  RH_MIN = table({ 11: '12312345', 5: '12341234', 6: '34123123', 1: '34123123', 8: '34123123', 3: '31234123', 10: '41231234' }, '12312345'),
  LH_MIN = table({ 11: '43214321', 5: '54321321', 6: '43213214', 1: '32143213', 8: '32143213', 3: '21432132', 10: '21321432' }, '54321321');
/** The fingers of a scale going up through some octaves, one for each note from the key note to the top key note.
 *  Right hand: the octave's pattern goes round, and a scale that would start on the third or fourth finger with the
 *  thumb next starts on the second, as it is usually begun. Left hand: the bottom note takes the pattern's first finger
 *  and every key note above it the pattern's last. */
export function scaleFingers(pc: number, minor: boolean, hand: 'R' | 'L', octaves = 1): number[] {
  const cyc = (hand === 'R' ? (minor ? RH_MIN : RH_MAJ) : minor ? LH_MIN : LH_MAJ)[mod(pc, 12)].split('').map(Number),
    n = 7 * octaves,
    out: number[] = [];
  for (let i = 0; i <= n; i++) {
    if (hand === 'R') out.push(i === n ? cyc[7] : cyc[i % 7]);
    else out.push(i === 0 ? cyc[0] : i % 7 === 0 ? cyc[7] : cyc[i % 7]);
  }
  if (hand === 'R' && cyc[0] >= 3 && cyc[1] === 1) out[0] = 2;
  return out;
}
/** The pitches of a scale going up through some octaves from a key note. */
export const scaleNotes = (base: Midi, minor: boolean, octaves = 1): Midi[] => {
  const sc = minor ? HARM_MIN : MAJOR,
    out: Midi[] = [];
  for (let i = 0; i <= 7 * octaves; i++) out.push(base + 12 * Math.floor(i / 7) + sc[i % 7]);
  return out;
};
/** The hands an exercise is written for. */
const handsOf = (c: ExCtx): ('L' | 'R')[] => (c.role === 'LR' ? ['L', 'R'] : [c.role === 'L' ? 'L' : 'R']);
/** Where a hand starts: the right hand from middle C's octave and the left an octave under it; both an octave lower
 *  when the exercise runs through two octaves, so that it stays on the keyboard. */
const baseOf = (c: ExCtx, hand: 'L' | 'R', wide = false): Midi => (hand === 'R' ? 60 : 48) - (wide ? 12 : 0) + c.key;
/** Write the same thing for each hand asked for and set them side by side, note against note. */
const hands = (c: ExCtx, f: (hand: 'L' | 'R') => ExNote[]): ExNote[][] => {
  const parts = handsOf(c).map(h => f(h).map(n => ({ ...n, hand: h })));
  return parts[0].map((_, i) => parts.map(p => p[i]));
};
/** The five notes under the hand in a key: the first five steps of its major or minor scale. */
const five = (base: Midi, minor: boolean): Midi[] => [0, 2, minor ? 3 : 4, 5, 7].map(x => base + x);
/** The finger on each of those five notes: the right hand's thumb is on the lowest, the left hand's on the highest. */
const fiveFinger = (hand: 'L' | 'R', idx: number): number => (hand === 'R' ? idx + 1 : 5 - idx);
const MODE: ExVar = {
  id: 'mode',
  label: 'Scale',
  items: [
    ['maj', 'Major'],
    ['min', 'Minor']
  ]
};
const isMin = (c: ExCtx): boolean => c.v.mode === 'min';
const WHITE = [0, 2, 4, 5, 7, 9, 11];

/* ---------------- Drums: stickings written as letters ---------------- */
/** A sticking written out: R and L are the hands, a dot is a rest; before a letter ">" is an accent, "f" a flam and
 *  "d" a drag. The hands change places when the left hand leads. drums: the drum each stroke is on, letter for letter
 *  ("s" snare, "h" high conga, "l" low conga, "c" closed hat); kick and hat: where the feet play ("x"). */
export function sticking(
  c: ExCtx,
  spb: number,
  pat: string,
  more: { drums?: string; kick?: string; hat?: string; both?: string } = {}
): ExBuilt {
  const DR: Record<string, string> = { s: 'snare', h: 'congah', l: 'congal', c: 'chh' },
    flip = (h: string): 'R' | 'L' => ((h === 'R') === (c.lead === 'R') ? 'R' : 'L'),
    toks = pat.replace(/\s/g, '').match(/[>fd]*[RL.]/g) || [],
    events: ExEvent[] = [];
  toks.forEach((tok, t) => {
    const n: ExNote[] = [],
      h = tok[tok.length - 1];
    if (h !== '.')
      n.push({
        m: null,
        hand: flip(h),
        drum: DR[(more.drums || '')[t]] || 'snare',
        ...(tok.includes('>') ? { acc: true } : {}),
        ...(tok.includes('f') ? { grace: 1 } : tok.includes('d') ? { grace: 2 } : {})
      });
    // a second hand on the same step (a backbeat under a steady hand)
    if ((more.both || '')[t] === 'x') n.push({ m: null, hand: flip('L'), drum: 'snare', acc: true });
    if ((more.kick || '')[t] === 'x') n.push({ m: null, hand: 'F', drum: 'kick' });
    if ((more.hat || '')[t] === 'x') n.push({ m: null, hand: 'F', drum: 'chh' });
    if (n.length) events.push({ t, d: 1, n });
  });
  const b = line(spb, events);
  return { ...b, len: Math.max(b.len, Math.ceil(toks.length / (spb * 4)) * spb * 4) };
}
const rep = (s: string, n: number): string => Array(n + 1).join(s);

/* ---------------- The library ---------------- */
const STRINGS = (): ExCtl[] => ['str'];
const POS = (): ExCtl[] => ['pos'];
const POS_STR = (): ExCtl[] => ['str', 'pos'];
const KEY = (): ExCtl[] => ['key'];
const FRET_CARE =
  'Keep the thumb light behind the neck and the wrist loose. Stop if anything hurts; short sessions do more than long ones.';

export const LIBRARY: ExDef[] = [
  /* ---- guitar and bass: the fretting hand ---- */
  {
    id: 'chrom',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Finger order',
    name: '1-2-3-4 chromatic walk',
    trains: 'One finger to a fret: each finger lands on its own fret, close to the fret wire, string after string.',
    how: [
      'Leave each finger down until the next string, and lift it only as far as it needs to clear the string.',
      'The usual fault is the fourth finger flying away from the neck: watch it stay near.',
      'Raise the tempo only when every note is clean three times running.'
    ],
    bpm: 60,
    vars: () => [
      {
        id: 'route',
        label: 'Route',
        items: [
          ['box', 'One position'],
          ['climb', 'Climb a fret on each string']
        ]
      }
    ],
    ctl: POS,
    posRange: c => [1, Math.max(1, c.frets - 3 - (c.v.route === 'climb' ? c.open.length - 1 : 0))],
    posDef: 5,
    build: c => {
      const n = c.open.length,
        at = (s: number): number => c.pos + (c.v.route === 'climb' ? s : 0),
        up: ExNote[] = [];
      for (let s = 0; s < n; s++) for (let k = 0; k < 4; k++) up.push(fr(c, s, at(s) + k, k + 1));
      return line(4, row(up.concat(up.slice().reverse())));
    }
  },
  {
    id: 'b124',
    insts: ['bass'],
    roles: ['fret'],
    group: 'Finger order',
    name: 'The 1-2-4 system in low positions',
    trains: 'Near the nut the frets are wide: three fingers cover three frets, and the third finger backs up the fourth.',
    how: [
      'First, second and fourth fingers on three frets in a row; the third finger comes down beside the fourth to help it.',
      'Do not reach for a fourth fret from here: move the hand.',
      'Use it up to about the fifth fret, then go back to one finger to a fret.'
    ],
    care: FRET_CARE,
    bpm: 66,
    ctl: POS,
    posRange: c => [1, Math.min(5, c.frets - 2)],
    posDef: 1,
    build: c => {
      const up: ExNote[] = [];
      for (let s = 0; s < c.open.length; s++) [1, 2, 4].forEach((fg, k) => up.push(fr(c, s, c.pos + k, fg)));
      return line(2, row(up.concat(up.slice().reverse())));
    }
  },
  {
    id: 'perm',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Finger order',
    name: 'Finger permutations',
    trains: 'Every order the four fingers can go in: there are 24, and each one works a different pair of neighbours.',
    how: [
      'Choose an order and play it on every string, low to high and back.',
      'The orders that start with the third or fourth finger are the hard ones: give them more time than the easy ones.',
      'One or two orders a day is plenty.'
    ],
    bpm: 60,
    vars: () => [{ id: 'perm', label: 'Order', items: PERMS.map((p): Opt => [p, dashed(p)]) }],
    ctl: POS,
    posDef: 5,
    build: c => {
      const fs = (PERMS.includes(c.v.perm) ? c.v.perm : PERMS[0]).split('').map(Number),
        n = c.open.length,
        out: ExNote[] = [];
      const strings = Array.from({ length: n }, (_, s) => s);
      strings.concat(strings.slice().reverse()).forEach(s => fs.forEach(fg => out.push(fr(c, s, c.pos + fg - 1, fg))));
      return line(4, row(out));
    }
  },
  {
    id: 'spider',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Independence',
    name: 'The spider',
    trains: 'Fingers on two strings at once: one pair moves across while the other stays, so each finger works without its neighbour.',
    how: [
      'First and third fingers take one string, second and fourth the other, walking across the neck on a slant.',
      'Move one finger at a time and keep the others where they are until they are needed.',
      'Slow is the point of this one: speed it up last of all.'
    ],
    bpm: 50,
    vars: () => [
      {
        id: 'gap',
        label: 'Strings',
        items: [
          ['1', 'Next to each other'],
          ['2', 'One string between']
        ]
      }
    ],
    ctl: POS,
    posDef: 5,
    build: c => {
      const n = c.open.length,
        g = c.v.gap === '2' && n > 2 ? 2 : 1,
        out: ExNote[] = [];
      for (let s = 0; s + g < n; s++) [s, s + g, s, s + g].forEach((x, k) => out.push(fr(c, x, c.pos + k, k + 1)));
      for (let s = n - 1 - g; s >= 0; s--) [s + g, s, s + g, s].forEach((x, k) => out.push(fr(c, x, c.pos + k, k + 1)));
      return line(4, row(out));
    }
  },
  {
    id: 'fixed',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Independence',
    name: 'Fixed fingers',
    trains: 'Two fingers stay down on one string while the other two move to the strings on either side.',
    how: [
      'Put the two held fingers down first (ringed on the neck) and keep them down, without pressing harder than the note needs.',
      'The moving fingers go to the string above and the string below; the held ones must not lift or slide.',
      'Holding the second and third, or the third and fourth, is the hardest: go gently.'
    ],
    care: FRET_CARE,
    bpm: 50,
    vars: () => [{ id: 'hold', label: 'Hold', items: pairOpts(PAIRS) }],
    ctl: POS,
    posDef: 5,
    build: c => {
      const hold = (PAIRS.includes(c.v.hold) ? c.v.hold : PAIRS[0]).split('').map(Number),
        move = [1, 2, 3, 4].filter(f => !hold.includes(f)),
        h = c.open.length > 4 ? 2 : 1,
        out: ExNote[] = [];
      for (let r = 0; r < 2; r++) [h + 1, h + 1, h - 1, h - 1].forEach((s, k) => out.push(fr(c, s, c.pos + move[k % 2] - 1, move[k % 2])));
      return line(
        2,
        row(out),
        hold.map(fg => ({ m: c.open[h] + c.pos + fg - 1, s: h, f: c.pos + fg - 1, fg }))
      );
    }
  },
  {
    id: 'slur',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Slurs',
    name: 'Hammer-ons and pull-offs',
    trains: 'The fretting hand sounds the note by itself: a hammer-on drops a finger, a pull-off plucks the string as the finger leaves.',
    how: [
      'Pick only the notes with no letter under them; H is hammered on, P is pulled off.',
      'Hammer from close to the string and aim for the tip of the finger. For a pull-off the lower finger must already be down.',
      'The slurred note should be as loud as the picked one before you go faster.'
    ],
    care: FRET_CARE,
    bpm: 60,
    vars: () => [
      { id: 'pair', label: 'Fingers', items: pairOpts(PAIRS) },
      {
        id: 'kind',
        label: 'Slur',
        items: [
          ['h', 'Hammer-ons'],
          ['p', 'Pull-offs'],
          ['hp', 'Both']
        ]
      }
    ],
    ctl: POS,
    posDef: 5,
    build: c => {
      const [a, b] = (PAIRS.includes(c.v.pair) ? c.v.pair : PAIRS[0]).split('').map(Number),
        n = c.open.length,
        out: ExNote[] = [];
      const lo = (s: number, tech?: string): ExNote => fr(c, s, c.pos + a - 1, a, tech ? { tech } : {}),
        hi = (s: number, tech?: string): ExNote => fr(c, s, c.pos + b - 1, b, tech ? { tech } : {});
      const strings = Array.from({ length: n }, (_, s) => s);
      strings.concat(strings.slice().reverse()).forEach(s => {
        if (c.v.kind === 'p') out.push(hi(s), lo(s, 'P'), hi(s), lo(s, 'P'));
        else if (c.v.kind === 'hp') out.push(lo(s), hi(s, 'H'), lo(s, 'P'), hi(s, 'H'));
        else out.push(lo(s), hi(s, 'H'), lo(s), hi(s, 'H'));
      });
      return line(4, row(out));
    }
  },
  {
    id: 'trill',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Slurs',
    name: 'Trills',
    trains: 'A quick hammer-on and pull-off between two fingers, over and over: strength and evenness for each pair.',
    how: [
      'Pick the first note only; the rest is the fretting hand, hammering and pulling off.',
      'Two beats of trill, two beats of rest: shake the hand out in the rest.',
      'Keep it even before you make it fast. Stop as soon as the forearm tightens.'
    ],
    care: FRET_CARE,
    bpm: 60,
    vars: () => [{ id: 'pair', label: 'Fingers', items: pairOpts(PAIRS) }],
    ctl: POS_STR,
    posDef: 5,
    strDef: c => Math.max(0, c.open.length - 3),
    build: c => {
      const [a, b] = (PAIRS.includes(c.v.pair) ? c.v.pair : PAIRS[0]).split('').map(Number),
        out: ExNote[] = [];
      for (let i = 0; i < 8; i++)
        out.push(i % 2 ? fr(c, c.str, c.pos + b - 1, b, { tech: 'H' }) : fr(c, c.str, c.pos + a - 1, a, i ? { tech: 'P' } : {}));
      return line(4, row(out));
    }
  },
  {
    id: 'stretch',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Reach',
    name: 'Stretches toward the nut',
    trains: 'One finger to a fret, moving down a fret at a time to where the frets are wider: the hand opens a little more each time.',
    how: [
      'Play 1-2-3-4 on one string, then move the whole hand down one fret and play it again.',
      'Let the wrist and thumb move to help; do not hold a stretch still.',
      'Go only as low as stays comfortable today, and stop there.'
    ],
    care: 'Stop if it hurts. A stretch should feel like reaching, never like pain; warm up first, keep it short, and do not force the fourth finger.',
    bpm: 50,
    ctl: POS_STR,
    posRange: c => [Math.min(5, c.frets - 3), c.frets - 3],
    posDef: 9,
    strDef: c => Math.max(0, c.open.length - 3),
    build: c => {
      const out: ExNote[] = [];
      for (let p = c.pos; p >= Math.max(1, c.pos - 4); p--) for (let k = 0; k < 4; k++) out.push(fr(c, c.str, p + k, k + 1));
      return line(2, row(out));
    }
  },
  {
    id: 'barre',
    insts: ['guitar'],
    roles: ['fret'],
    group: 'Reach',
    name: 'Barre strength',
    trains: 'The first finger laid across the strings: every string under it has to ring.',
    how: [
      'Lay the first finger just behind the fret, rolled a little onto its bony edge, and play the strings one at a time.',
      'A dead string means the finger needs moving, not more squeeze: shift it a hair up or down.',
      'Hold for one pass, then let go completely for the rest of the bar.'
    ],
    care: 'Squeeze only as hard as the notes need, and rest the hand between tries. Stop if the thumb or the wrist aches.',
    bpm: 60,
    vars: e => [
      {
        id: 'kind',
        label: 'Barre',
        items: (
          [
            ['full', 'All six strings'],
            ['half', 'Top three strings']
          ] as Opt[]
        ).concat(e.std ? [['chord', 'A full major chord']] : [])
      }
    ],
    ctl: POS,
    posRange: c => [1, c.frets - 2],
    posDef: 5,
    build: c => {
      const n = c.open.length,
        chord = c.v.kind === 'chord' && c.std,
        off = chord ? [0, 2, 2, 1, 0, 0] : c.open.map(() => 0),
        fgs = chord ? [1, 3, 4, 2, 1, 1] : c.open.map(() => 1),
        from = c.v.kind === 'half' ? n - 3 : 0,
        out: ExNote[] = [];
      for (let s = from; s < n; s++) out.push(fr(c, s, c.pos + off[s], fgs[s]));
      return line(2, row(out, 2));
    }
  },
  {
    id: 'shift',
    insts: ['guitar', 'bass'],
    roles: ['fret'],
    group: 'Moving along the neck',
    name: 'Position shifts along one string',
    trains: 'Moving the whole hand to a new position and landing on the right fret, without a gap in the sound.',
    how: [
      'Play 1-2-3-4, then move the hand so the first finger lands where the next group begins.',
      'Look at the fret you are going to before you leave, and let the thumb travel with the hand.',
      'Coming back, the fourth finger leads. Keep the shift as quiet as the notes.'
    ],
    bpm: 60,
    vars: () => [
      {
        id: 'by',
        label: 'Shift',
        items: [
          ['4', 'Four frets'],
          ['2', 'Two frets']
        ]
      }
    ],
    ctl: POS_STR,
    posRange: c => [1, Math.max(1, c.frets - 3 - 2 * (c.v.by === '2' ? 2 : 4))],
    posDef: 1,
    strDef: c => Math.max(0, c.open.length - 3),
    build: c => {
      const by = c.v.by === '2' ? 2 : 4,
        ps = [0, 1, 2].map(k => c.pos + k * by).filter(p => p + 3 <= c.frets),
        up: ExNote[] = [];
      ps.forEach(p => {
        for (let k = 0; k < 4; k++) up.push(fr(c, c.str, p + k, k + 1));
      });
      return line(4, row(up.concat(up.slice().reverse())));
    }
  },

  /* ---- guitar: the picking hand, fingerstyle ---- */
  {
    id: 'arp',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Fingerstyle (classical)',
    name: 'Arpeggio patterns: p, i, m, a',
    style: 'fingerstyle',
    trains: 'The thumb and three fingers each keep to a string and play in a set order, evenly.',
    how: [
      'p is the thumb, i the index, m the middle and a the ring finger. The thumb takes the bass string, i, m and a the top three.',
      'Rest the fingers on their strings before you start, and move each one from the big knuckle.',
      'Listen for one finger louder or later than the rest; that is the one to slow down for.'
    ],
    bpm: 60,
    vars: e => [
      {
        id: 'pat',
        label: 'Pattern',
        items: ['pima', 'pim', 'pami', 'pimami', 'pimiaimi', 'pmia'].map((p): Opt => [p, dashed(p)])
      },
      OVER(e)
    ],
    build: c => {
      const pat = /^p[ima]{2,7}$/.test(c.v.pat || '') ? c.v.pat : 'pima',
        sh = shapeOf(c),
        triple = pat.length % 3 === 0,
        total = triple ? 12 : 16,
        out: ExNote[] = [];
      for (let i = 0; i < total; i++) out.push(pluck(c, sh, pat[i % pat.length]));
      return line(triple ? 3 : 4, row(out), shapeHolds(c, sh));
    }
  },
  {
    id: 'six16',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Fingerstyle (classical)',
    name: 'Sixteen-note sweep across six strings',
    style: 'fingerstyle',
    trains:
      'One long pattern that climbs from the sixth string to the first and comes back: the thumb walks the three bass strings while i, m and a change strings.',
    how: [
      'The order is p i p i, p m i a, m a i m, p i p i. Going up the thumb plays strings 6, 5, 4; coming back it plays 4, then 5.',
      'The index finger moves between strings 4 and 3, so no finger keeps one string: learn it in the four groups of four before joining them.',
      'Hold the chord still and let every string ring. The usual fault is a bump where the thumb comes back in at the thirteenth note.'
    ],
    bpm: 50,
    vars: e => [OVER(e)],
    build: c => {
      // The string (6 the lowest) and the finger of each of the sixteen notes.
      const strings = [6, 4, 5, 3, 4, 2, 3, 1, 2, 1, 3, 2, 4, 3, 5, 4],
        sh = shapeOf(c),
        n = c.open.length;
      return line(
        4,
        row(
          strings.map((num, i) => {
            const s = n - num;
            // A string the chord leaves out is played open here: the pattern needs all six.
            return fr(c, s, Math.max(0, sh.frets[s]), sh.fingers[s], { rh: 'pipipmiamaimpipi'[i] });
          })
        ),
        shapeHolds(c, sh)
      );
    }
  },
  {
    id: 'restim',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Fingerstyle (classical)',
    name: 'Alternating i and m (rest stroke)',
    style: 'fingerstyle',
    trains: 'The index and middle fingers walking: never the same finger twice, on one string and across strings.',
    how: [
      'In a rest stroke the finger plays through the string and comes to rest on the next string down.',
      'Say the fingers aloud at first: i, m, i, m. Repeating a finger is the usual fault, most of all when the string changes.',
      'With three notes to a string the finger that leads changes at every crossing: that is the point of it.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'route',
        label: 'Strings',
        items: [
          ['one', 'One string'],
          ['two', 'Crossing, two to a string'],
          ['three', 'Crossing, three to a string']
        ]
      },
      {
        id: 'lead',
        label: 'Start with',
        items: [
          ['i', 'i'],
          ['m', 'm']
        ]
      }
    ],
    ctl: c => (c.v.route === 'one' || !c.v.route ? ['str'] : []),
    strDef: c => c.open.length - 1,
    build: c => imWalk(c)
  },
  {
    id: 'trem',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Fingerstyle (classical)',
    name: 'Tremolo: p, a, m, i',
    style: 'fingerstyle',
    trains: 'The thumb plays a bass note and three fingers repeat one note on the top string, so that it sounds like one long note.',
    how: [
      'Thumb on a bass string, then a, m, i one after another on the first string.',
      'All four notes the same length and the same loudness: the a finger is usually the weak one.',
      'Keep the fingers close to the string. Start slowly enough to count every note.'
    ],
    bpm: 60,
    vars: e => [OVER(e)],
    build: c => {
      const sh = shapeOf(c),
        out: ExNote[] = [];
      [0, 1, 2, 1].forEach(b => {
        out.push(pluck(c, sh, 'p', b));
        'ami'.split('').forEach(l => out.push({ ...pluck(c, sh, 'a'), rh: l }));
      });
      return line(4, row(out), shapeHolds(c, sh));
    }
  },
  {
    id: 'thumb',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Fingerstyle (classical)',
    name: 'Thumb independence over a steady bass',
    style: 'fingerstyle',
    trains: 'The thumb keeps a steady bass on every beat while the fingers play around it.',
    how: [
      'Start with the thumb alone, two bass strings in turn, until it runs without thinking.',
      'Then add the fingers. Where a finger and the thumb play together, pinch: both at the same instant.',
      'If the thumb stumbles when the fingers come in, the tempo is too high.'
    ],
    bpm: 66,
    vars: e => [
      {
        id: 'pat',
        label: 'Fingers',
        items: [
          ['between', 'Between the beats'],
          ['pinch', 'Pinches on the beat'],
          ['syn', 'Off the beat and on']
        ]
      },
      OVER(e)
    ],
    build: c => {
      const sh = shapeOf(c),
        fingers: Record<string, [number, string][]> = {
          between: [
            [1, 'i'],
            [3, 'm'],
            [5, 'i'],
            [7, 'm']
          ],
          pinch: [
            [0, 'm'],
            [3, 'i'],
            [4, 'm'],
            [7, 'i']
          ],
          syn: [
            [0, 'a'],
            [3, 'i'],
            [5, 'm'],
            [6, 'i']
          ]
        },
        f = fingers[c.v.pat] || fingers.between,
        events: ExEvent[] = [];
      for (let t = 0; t < 16; t++) {
        const n: ExNote[] = [],
          k = t % 8;
        if (k % 2 === 0) n.push(pluck(c, sh, 'p', (k / 2) % 2 ? 2 : 0));
        f.filter(x => x[0] === k).forEach(x => n.push(pluck(c, sh, x[1])));
        if (n.length) events.push({ t, d: 1, n });
      }
      return line(2, events, shapeHolds(c, sh));
    }
  },
  /* ---- guitar: the picking hand, with a pick ---- */
  {
    id: 'altpick',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Pick',
    name: 'Alternate picking on one string',
    style: 'pick',
    trains: 'Down, up, down, up without a break: the up stroke as strong as the down stroke.',
    how: [
      '↓ is a down stroke, ↑ an up stroke. Keep strictly to the order, whatever the fretting hand does.',
      'Small movements from the wrist; only the tip of the pick goes through the string.',
      'Listen for the up strokes: they are usually the quieter ones.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'on',
        label: 'Notes',
        items: [
          ['open', 'Open string'],
          ['four', 'With 1-2-3-4']
        ]
      }
    ],
    ctl: c => (c.v.on === 'four' ? ['str', 'pos'] : ['str']),
    posDef: 5,
    strDef: c => c.open.length - 1,
    build: c => {
      const out: ExNote[] = [];
      for (let i = 0; i < 16; i++) out.push(c.v.on === 'four' ? fr(c, c.str, c.pos + (i % 4), (i % 4) + 1) : fr(c, c.str, 0, 0));
      return line(4, row(out.map((n, i) => ({ ...n, rh: stroke(i) }))));
    }
  },
  {
    id: 'cross',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Pick',
    name: 'String crossing: inside and outside',
    style: 'pick',
    trains: 'Changing string with the pick. Outside, the pick goes round the two strings; inside, it is caught between them.',
    how: [
      'Outside: down on the lower string, up on the higher. Inside: down on the higher string, up on the lower.',
      'Most players find one of the two harder: that is the one to practise.',
      'With three notes to a string the crossings come inside and outside in turn.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'way',
        label: 'Crossing',
        items: [
          ['out', 'Outside'],
          ['in', 'Inside'],
          ['three', 'Three to a string']
        ]
      }
    ],
    ctl: STRINGS,
    strRange: c => [0, c.open.length - 2],
    strDef: c => c.open.length - 2,
    build: c => {
      const lo = c.str,
        hi = c.str + 1,
        three = c.v.way === 'three',
        seq = three ? [lo, lo, lo, hi, hi, hi] : c.v.way === 'in' ? [hi, lo] : [lo, hi],
        total = three ? 12 : 16,
        out: ExNote[] = [];
      for (let i = 0; i < total; i++) out.push(fr(c, seq[i % seq.length], 0, 0, { rh: stroke(i) }));
      return line(three ? 3 : 4, row(out));
    }
  },
  {
    id: 'skip',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Pick',
    name: 'String skipping',
    style: 'pick',
    trains: 'Jumping over a string without touching it, the strokes still strictly down and up.',
    how: [
      'Each pair of notes leaves out the string between them.',
      'Lift the pick just clear of the skipped string: a big jump is slower and less sure.',
      'Rest the heel of the hand lightly on the low strings to keep them quiet.'
    ],
    bpm: 60,
    build: c => {
      const n = c.open.length,
        g = n > 2 ? 2 : 1,
        out: ExNote[] = [];
      for (let b = 0; b + g < n; b++) out.push(fr(c, b, 0, 0), fr(c, b + g, 0, 0));
      for (let b = n - 1 - g; b >= 0; b--) out.push(fr(c, b + g, 0, 0), fr(c, b, 0, 0));
      return line(4, row(out.map((x, i) => ({ ...x, rh: stroke(i) }))));
    }
  },
  {
    id: 'sweep',
    insts: ['guitar'],
    roles: ['pick'],
    group: 'Pick',
    name: 'Economy picking and a three-string sweep',
    style: 'pick',
    trains: 'One stroke carried on through a string change, where strict alternate picking would turn round.',
    how: [
      'The sweep: one down stroke falls through three strings, one up stroke comes back. It is a single slow movement, not three.',
      'Economy picking: three notes on a string, and the last stroke carries on in the same direction to the next string.',
      'Keep the notes apart in time: a sweep that rushes sounds like a strum.'
    ],
    bpm: 54,
    vars: () => [
      {
        id: 'kind',
        label: 'Kind',
        items: [
          ['three', 'Sweep, open strings'],
          ['eco', 'Economy, three to a string']
        ]
      }
    ],
    ctl: c => (c.v.kind === 'eco' ? ['str', 'pos'] : ['str']),
    posDef: 5,
    strRange: c => [0, Math.max(0, c.open.length - 3)],
    strDef: c => Math.max(0, c.open.length - 3),
    build: c => {
      const s = c.str,
        out: ExNote[] = [];
      if (c.v.kind === 'eco') {
        const cell = (x: number, k: number, rh: string): ExNote => fr(c, x, c.pos + [0, 2, 3][k], [1, 3, 4][k], { rh });
        [DOWN, UP, DOWN].forEach((rh, k) => out.push(cell(s, k, rh)));
        [DOWN, UP, DOWN].forEach((rh, k) => out.push(cell(s + 1, k, rh)));
        [UP, DOWN, UP].forEach((rh, k) => out.push(cell(s + 1, 2 - k, rh)));
        [UP, DOWN, UP].forEach((rh, k) => out.push(cell(s, 2 - k, rh)));
      } else
        for (let r = 0; r < 2; r++) {
          [s, s + 1, s + 2].forEach(x => out.push(fr(c, x, 0, 0, { rh: DOWN })));
          [s + 2, s + 1, s].forEach(x => out.push(fr(c, x, 0, 0, { rh: UP })));
        }
      return line(3, row(out));
    }
  },

  /* ---- bass: the plucking hand ---- */
  {
    id: 'im',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Fingers: i and m',
    name: 'Strict i-m alternation',
    style: 'fingers; a pick works too',
    trains: 'Index and middle in turn on every note, so that neither finger ever plays twice running.',
    how: [
      'Pluck across the string into the next one and let the finger come to rest there.',
      'Both fingers should sound alike: aim the weaker one at the same spot on the string.',
      'With three notes to a string the leading finger changes at every crossing. With a pick, play down and up instead.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'route',
        label: 'Strings',
        items: [
          ['one', 'One string'],
          ['two', 'Crossing, two to a string'],
          ['three', 'Crossing, three to a string']
        ]
      },
      {
        id: 'lead',
        label: 'Start with',
        items: [
          ['i', 'i'],
          ['m', 'm']
        ]
      }
    ],
    ctl: c => (c.v.route === 'one' || !c.v.route ? ['str'] : []),
    strDef: () => 1,
    build: c => imWalk(c)
  },
  {
    id: 'rake',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Fingers: i and m',
    name: 'Raking when the line goes down',
    style: 'fingers',
    trains: 'Going to a lower string, the finger that just played carries on through to it: one finger, two strings, one movement.',
    how: [
      'Coming down, the same finger plays the last note on one string and the first on the next (marked "rake").',
      'Going up, go back to strict alternation.',
      'The raked note tends to come early: hold it back so the notes stay even.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'lead',
        label: 'Start with',
        items: [
          ['i', 'i'],
          ['m', 'm']
        ]
      }
    ],
    build: c => {
      const n = c.open.length,
        other = (f: string): string => (f === 'i' ? 'm' : 'i'),
        out: ExNote[] = [];
      let f = c.v.lead === 'm' ? 'm' : 'i';
      for (let s = n - 1; s >= 0; s--) {
        // the first note on a lower string is raked: the finger that just played plays again
        out.push(fr(c, s, 0, 0, s === n - 1 ? { rh: f } : { rh: f, tech: 'rake' }));
        f = other(f);
        out.push(fr(c, s, 0, 0, { rh: f }));
      }
      for (let s = 0; s < n; s++)
        for (let k = 0; k < 2; k++) {
          f = other(f);
          out.push(fr(c, s, 0, 0, { rh: f }));
        }
      return line(2, row(out));
    }
  },
  {
    id: 'bcross',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Fingers: i and m',
    name: 'String crossing from a low string',
    style: 'fingers; a pick works too',
    trains: 'The lowest string against each of the others in turn: near crossings, then wide ones, still alternating.',
    how: [
      'Every other note is the lowest string; the note between climbs a string at a time and comes back.',
      'Keep alternating i and m however far the jump is.',
      'Move the whole hand a little for the wide crossings, the thumb coming along with it.'
    ],
    bpm: 66,
    build: c => {
      const n = c.open.length,
        others: number[] = [];
      for (let s = 1; s < n; s++) others.push(s);
      for (let s = n - 2; s >= 2; s--) others.push(s);
      const once = others.flatMap(o => [0, o]),
        seq = once.length <= 8 ? once.concat(once) : once;
      return line(4, row(seq.map((s, i) => fr(c, s, 0, 0, { rh: imAt(i) }))));
    }
  },
  {
    id: 'mute',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Fingers: i and m',
    name: 'Floating thumb and muting',
    style: 'fingers',
    trains: 'The thumb follows the fingers across the strings and lies on the ones below, so that only the note you play rings.',
    how: [
      'Play a short note, then stop it. In the gap, nothing should be sounding.',
      'As you go to a higher string let the thumb come to rest on the string under it, its side lying across the lower ones.',
      'Going down, lift the thumb back a string before you play.'
    ],
    bpm: 60,
    build: c => {
      const n = c.open.length,
        ss: number[] = [];
      for (let s = 0; s < n; s++) ss.push(s);
      for (let s = n - 1; s >= 0; s--) ss.push(s);
      return line(
        2,
        ss.map((s, i) => ({ t: i * 2, d: 1, n: [fr(c, s, 0, 0, { rh: imAt(i) })] }))
      );
    }
  },
  {
    id: 'oct',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Patterns',
    name: 'Octaves',
    style: 'fingers; a pick works too',
    trains: 'The index finger on the low note and the middle on its octave two strings up: a jump across a string, in time.',
    how: [
      'i plays the low string and m the high one, each keeping to its own string.',
      'Stop the string in between from ringing with the side of a fretting finger.',
      'Keep both notes the same length: the high one is usually clipped.'
    ],
    bpm: 80,
    vars: () => [
      {
        id: 'pat',
        label: 'Pattern',
        items: [
          ['straight', 'Low, high'],
          ['bounce', 'Low, low, high']
        ]
      }
    ],
    ctl: POS_STR,
    posDef: 3,
    posRange: c => [1, c.frets - 3],
    strRange: c => [0, Math.max(0, c.open.length - 3)],
    strDef: () => 0,
    build: c => {
      const hs = Math.min(c.open.length - 1, c.str + 2),
        hf = clamp(c.pos + 12 - (c.open[hs] - c.open[c.str]), 0, c.frets),
        off = hf - c.pos,
        low = fr(c, c.str, c.pos, 1, { rh: 'i' }),
        high = fr(c, hs, hf, off <= 0 ? 1 : off === 1 ? 2 : 4, { rh: 'm' }),
        seq = c.v.pat === 'bounce' ? 'LLHLLHLH' : 'LHLHLHLH';
      return line(2, row(seq.split('').map(x => (x === 'L' ? low : high))));
    }
  },
  {
    id: 'ghost',
    insts: ['bass'],
    roles: ['pick'],
    group: 'Patterns',
    name: 'Dead notes',
    style: 'fingers; a pick works too',
    trains: 'A dead (ghost) note is plucked with the fretting finger only resting on the string: a click with no pitch, in time.',
    how: [
      'x is a dead note: let the finger come up off the fret but stay on the string, and pluck as usual.',
      'The plucking hand does not change: it keeps alternating through dead notes and sounded ones alike.',
      'Count the sixteenths aloud; the dead notes carry the groove.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'pat',
        label: 'Pattern',
        items: [
          ['a', 'Three, three, two'],
          ['b', 'Two and two'],
          ['c', 'Pushes']
        ]
      }
    ],
    ctl: POS_STR,
    posDef: 3,
    posRange: c => [1, c.frets],
    strDef: () => 1,
    build: c => {
      const pats: Record<string, string> = { a: 'NxxNxxNxNxxNxxNx', b: 'NNxxNNxxNNxxNNxx', c: 'NxNNxNxxNxNNxNxx' },
        p = pats[c.v.pat] || pats.a;
      return line(4, row(p.split('').map((x, i) => fr(c, c.str, c.pos, 1, x === 'x' ? { rh: imAt(i), tech: 'x' } : { rh: imAt(i) }))));
    }
  },

  /* ---- guitar and bass: both hands ---- */
  {
    id: 'burst',
    insts: ['guitar', 'bass'],
    roles: ['both'],
    group: 'Two hands together',
    name: 'Synchronisation bursts',
    trains: 'A short fast group and then a rest: the two hands meet on every note, and there is time to notice when they do not.',
    how: [
      'Play the group as one gesture and land on the last note, then rest for the remainder of the bar.',
      'In the rest, ask which hand was early. It is nearly always the picking hand.',
      'Raise the tempo a little at a time; the rest is what makes a fast burst possible.'
    ],
    bpm: 80,
    vars: () => [
      {
        id: 'size',
        label: 'Group',
        items: [
          ['4', 'Four notes'],
          ['8', 'Eight notes']
        ]
      }
    ],
    ctl: POS_STR,
    posDef: 5,
    strDef: c => Math.max(0, c.open.length - 3),
    build: c => {
      const n = c.v.size === '8' ? 8 : 4,
        notes: ExNote[] = [];
      for (let i = 0; i <= n; i++) notes.push(fr(c, c.str, c.pos + (i % 4), (i % 4) + 1));
      const all = withAlt(c, notes),
        events = row(all.slice(0, n));
      events.push({ t: n, d: 4, n: [all[n]] });
      return line(4, events);
    }
  },
  {
    id: 'frag',
    insts: ['guitar'],
    roles: ['both'],
    group: 'Two hands together',
    name: 'Scale fragment with set picking',
    style: 'pick',
    trains:
      'A major scale in one position with strict alternate picking: the fingering and the strokes are both fixed, so the hands learn it as one thing.',
    how: [
      'One finger to a fret, and down, up, down, up from the first note to the last, across every string change.',
      'Do not let a string change alter the picking: that is where it goes wrong.',
      'In threes, each group starts one note higher; the first note of a group is a down stroke, then an up stroke, in turn.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'shape',
        label: 'Pattern',
        items: [
          ['scale', 'Up and back'],
          ['threes', 'In threes']
        ]
      }
    ],
    ctl: KEY,
    build: c => {
      const run = runIn(c, c.key, MAJOR.concat(12), [-1, 0, -2, -3]);
      if (c.v.shape === 'threes') {
        const out: ExNote[] = [];
        for (let i = 0; i + 2 < run.length; i++) out.push(run[i], run[i + 1], run[i + 2]);
        const all = withAlt(c, out.concat([run[run.length - 1]])),
          events = row(all.slice(0, -1));
        events.push({ t: all.length - 1, d: 6, n: [all[all.length - 1]] });
        return line(3, events);
      }
      const all = withAlt(c, upDown(run)),
        events = row(all.slice(0, -1));
      events.push({ t: all.length - 1, d: 2, n: [all[all.length - 1]] });
      return line(4, events);
    }
  },
  {
    id: 'bfrag',
    insts: ['bass'],
    roles: ['both'],
    group: 'Two hands together',
    name: 'Scale and arpeggio fragments',
    style: 'fingers; a pick works too',
    trains: 'A scale and the chord tones inside it, in one position with a set fingering, the plucking fingers alternating throughout.',
    how: [
      'The fretting fingers are fixed: learn which finger starts, and the shape is the same in every key.',
      'i and m alternate from the first note to the last, whatever the strings do.',
      'Say the note names as you play; these shapes are what bass lines are made of.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'shape',
        label: 'Play',
        items: [
          ['scale', 'Major scale'],
          ['maj', 'Major arpeggio'],
          ['min', 'Minor arpeggio']
        ]
      }
    ],
    ctl: KEY,
    minor: c => c.v.shape === 'min',
    build: c => {
      const run =
        c.v.shape === 'maj'
          ? runIn(c, c.key, [0, 4, 7, 12], [-1, 0, -2, -3])
          : c.v.shape === 'min'
            ? runIn(c, c.key, [0, 3, 7, 12], [0, -1, -2, -3])
            : runIn(c, c.key, MAJOR.concat(12), [-1, 0, -2, -3]);
      const all = upDown(run).map((n, i) => ({ ...n, rh: imAt(i) })),
        events = row(all.slice(0, -1));
      events.push({ t: all.length - 1, d: 2, n: [all[all.length - 1]] });
      return line(2, events);
    }
  },

  /* ---- keys ---- */
  {
    id: 'five',
    insts: ['keys'],
    roles: ['R', 'L', 'LR'],
    group: 'Five-finger position',
    name: 'Five-finger patterns',
    trains: 'Five fingers on five neighbouring notes of a key: an even touch from every finger, in every key.',
    how: [
      'Keep all five fingers over their keys the whole time; nothing has to move but the finger that plays.',
      'Listen for the fourth and fifth fingers: they are the ones that sound weaker or late.',
      'Change key often. The black keys change the shape of the hand, which is the reason to do it.'
    ],
    bpm: 72,
    vars: () => [
      MODE,
      {
        id: 'shape',
        label: 'Pattern',
        items: [
          ['updown', 'Up and down'],
          ['thirds', 'In thirds'],
          ['pairs', 'Rocking pairs']
        ]
      }
    ],
    ctl: KEY,
    minor: isMin,
    build: c => {
      const idx: Record<string, number[]> = {
          updown: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1],
          thirds: [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 1],
          pairs: [0, 1, 0, 1, 1, 2, 1, 2, 2, 3, 2, 3, 3, 4, 3, 4]
        },
        p = idx[c.v.shape] || idx.updown;
      return line(2, row(hands(c, h => p.map(i => ({ m: five(baseOf(c, h), isMin(c))[i], fg: fiveFinger(h, i) })))));
    }
  },
  {
    id: 'indep',
    insts: ['keys'],
    roles: ['R', 'L', 'LR'],
    group: 'Five-finger position',
    name: 'Finger independence',
    trains: 'Patterns that keep sending the hand back to its weaker fingers, in the manner of the old five-finger studies.',
    how: [
      'The hand stays in one five-finger position; the first half leans on one side of the hand and the second half on the other.',
      'Play from the fingers, the arm loose behind them. Do not push down into the keys with the wrist.',
      'Even before fast: if one finger is louder, slow down until it is not.'
    ],
    care: 'Keep the wrist and forearm loose and stop if they tighten or ache. A few minutes at a time is enough.',
    bpm: 60,
    vars: () => [
      {
        id: 'pat',
        label: 'Pattern',
        items: [
          ['rock', 'Rocking from the outside'],
          ['turn', 'Thirds that turn'],
          ['inner', 'The inner three'],
          ['weak', 'Leaning on the outer fingers'],
          ['skip', 'Skips and returns']
        ]
      },
      MODE
    ],
    ctl: KEY,
    minor: isMin,
    build: c => {
      const p = INDEP[c.v.pat] || INDEP.rock;
      return line(4, row(hands(c, h => p.map(i => ({ m: five(baseOf(c, h), isMin(c))[i], fg: fiveFinger(h, i) })))));
    }
  },
  {
    id: 'held',
    insts: ['keys'],
    roles: ['R', 'L'],
    group: 'Five-finger position',
    name: 'Held notes',
    trains: 'Some fingers hold their keys down while the others play: each finger moves without help from its neighbours.',
    how: [
      'Press the held keys (ringed) and keep them down with the weight of the hand only.',
      'The playing fingers lift a little and drop; the held ones must not come up with them.',
      'Very slowly, and quietly.'
    ],
    care: 'Do not press hard on the held keys, and stop at once if the hand or forearm aches: this one tires the hand quickly.',
    bpm: 50,
    vars: () => [
      {
        id: 'hold',
        label: 'Hold',
        items: [
          ['15', '1 and 5'],
          ['3', '3'],
          ['12', '1 and 2'],
          ['45', '4 and 5']
        ]
      }
    ],
    ctl: KEY,
    build: c => {
      const h = handsOf(c)[0],
        hold = (['15', '3', '12', '45'].includes(c.v.hold) ? c.v.hold : '15').split('').map(Number),
        free = [1, 2, 3, 4, 5].filter(f => !hold.includes(f)),
        notes = five(baseOf(c, h), false),
        at = (fg: number): Midi => notes[h === 'R' ? fg - 1 : 5 - fg],
        seq = free.length === 3 ? [free[0], free[0], free[1], free[1], free[2], free[2], free[1], free[1]] : free.flatMap(f => [f, f]);
      return line(
        2,
        row(seq.concat(seq).map(fg => ({ m: at(fg), fg, hand: h }))),
        hold.map(fg => ({ m: at(fg), fg, hand: h, sound: true }))
      );
    }
  },
  {
    id: 'ktrill',
    insts: ['keys'],
    roles: ['R', 'L'],
    group: 'Five-finger position',
    name: 'Trills',
    trains: 'Two fingers in quick turn: evenness and ease for each pair, the awkward pairs most of all.',
    how: [
      'Two beats of trill, two beats of rest. Let the hand go soft in the rest.',
      'Stay close to the keys and let them come back up under the fingers.',
      'The pairs with the fourth finger are the slow ones: do not force them to keep up with the others.'
    ],
    care: 'Stop as soon as the forearm tightens.',
    bpm: 60,
    vars: () => [{ id: 'pair', label: 'Fingers', items: pairOpts(['12', '23', '34', '45', '13', '24', '35']) }],
    ctl: KEY,
    build: c => {
      const h = handsOf(c)[0],
        pair = (/^(12|23|34|45|13|24|35)$/.test(c.v.pair || '') ? c.v.pair : '12').split('').map(Number),
        notes = five(baseOf(c, h), false),
        both = pair.map(fg => ({ m: notes[h === 'R' ? fg - 1 : 5 - fg], fg, hand: h })).sort((a, b) => a.m - b.m);
      return line(4, row(Array.from({ length: 8 }, (_, i) => both[i % 2])));
    }
  },
  {
    id: 'kthumb',
    insts: ['keys'],
    roles: ['R', 'L'],
    group: 'Scales',
    name: 'Thumb under, fingers over',
    trains: 'The one awkward moment in a scale, taken out and repeated: the thumb passing under, and the hand crossing back over it.',
    how: [
      'Going up in the right hand the thumb travels under the hand while the finger before it is still playing. The left hand does the same coming down.',
      'Keep the elbow quiet and the hand level; the thumb moves, not the arm.',
      'No bump: the note after the crossing must be no louder than the others.'
    ],
    bpm: 66,
    vars: () => [
      MODE,
      {
        id: 'which',
        label: 'Crossing',
        items: [
          ['1', 'The first'],
          ['2', 'The second']
        ]
      }
    ],
    ctl: KEY,
    minor: isMin,
    build: c => {
      const h = handsOf(c)[0],
        notes = scaleNotes(baseOf(c, h, true), isMin(c), 2),
        fg = scaleFingers(c.key, isMin(c), h, 2),
        // where the thumb goes under (right hand) or a finger goes over the thumb (left hand), going up
        at: number[] = [];
      for (let i = 2; i < fg.length - 1; i++) if (h === 'R' ? fg[i] === 1 && fg[i - 1] >= 3 : fg[i - 1] === 1 && fg[i] >= 3) at.push(i);
      const i = at[c.v.which === '2' ? Math.min(1, at.length - 1) : 0] ?? 3,
        seq = [i - 2, i - 1, i, i + 1, i, i - 1];
      return line(3, row(seq.concat(seq).map(k => ({ m: notes[k], fg: fg[k], hand: h }))));
    }
  },
  {
    id: 'scale',
    insts: ['keys'],
    roles: ['R', 'L', 'LR'],
    group: 'Scales',
    name: 'Scales with standard fingering',
    trains: 'Every major and harmonic minor scale with the fingering pianists use for it, one hand or both.',
    how: [
      'Learn the fingering one hand at a time; it is the same going up and coming down.',
      'The thumb never plays a black key in these fingerings: that is how to check yourself.',
      'Hands together, go slowly enough that the thumbs cross where each hand needs, not where the other does.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'mode',
        label: 'Scale',
        items: [
          ['maj', 'Major'],
          ['min', 'Harmonic minor']
        ]
      },
      {
        id: 'oct',
        label: 'Octaves',
        items: [
          ['1', 'One'],
          ['2', 'Two']
        ]
      }
    ],
    ctl: KEY,
    minor: isMin,
    build: c => {
      const o = c.v.oct === '2' ? 2 : 1,
        notes = hands(c, h => {
          const ms = scaleNotes(baseOf(c, h, o === 2), isMin(c), o),
            fg = scaleFingers(c.key, isMin(c), h, o);
          return upDown(ms.map((m, i) => ({ m, fg: fg[i] })));
        }),
        events = row(notes.slice(0, -1));
      events.push({ t: notes.length - 1, d: o === 2 ? 4 : 2, n: notes[notes.length - 1] });
      return line(2, events);
    }
  },
  {
    id: 'contra',
    insts: ['keys'],
    roles: ['LR'],
    group: 'Scales',
    name: 'Contrary motion',
    trains: 'Both hands start on the key note and move apart, then come back: the same fingers play at the same time in each hand.',
    how: [
      'The right hand goes up and the left hand goes down, an octave apart at the start.',
      'In many keys the two hands use the same finger on every note, so the thumbs pass together. Notice where they do not.',
      'Look at neither hand: feel the mirror.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'mode',
        label: 'Scale',
        items: [
          ['maj', 'Major'],
          ['min', 'Harmonic minor']
        ]
      }
    ],
    ctl: KEY,
    minor: isMin,
    build: c => {
      const rm = scaleNotes(60 + c.key, isMin(c)),
        rf = scaleFingers(c.key, isMin(c), 'R'),
        lm = scaleNotes(36 + c.key, isMin(c)).reverse(),
        lf = scaleFingers(c.key, isMin(c), 'L').reverse(),
        out: ExNote[][] = upDown(rm.map((_, i) => i)).map(i => [
          { m: lm[i], fg: lf[i], hand: 'L' as const },
          { m: rm[i], fg: rf[i], hand: 'R' as const }
        ]),
        events = row(out.slice(0, -1));
      events.push({ t: out.length - 1, d: 2, n: out[out.length - 1] });
      return line(2, events);
    }
  },
  {
    id: 'broken',
    insts: ['keys'],
    roles: ['R', 'L', 'LR'],
    group: 'Chords',
    name: 'Broken chords and arpeggios',
    trains:
      'A chord played a note at a time: first inside one hand position in each inversion, then running through two octaves with the thumb passing under.',
    how: [
      'Broken chords: shape the whole chord with the hand before the first note, then move to the next inversion in one go.',
      'Arpeggios: the thumb has further to travel than in a scale, so let the hand follow it along the keys.',
      'Keep the wrist level. The arpeggio fingerings given here are the standard ones for chords on white keys.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'qual',
        label: 'Chord',
        items: [
          ['maj', 'Major'],
          ['min', 'Minor']
        ]
      },
      {
        id: 'shape',
        label: 'Play',
        items: [
          ['broken', 'Broken chord, each inversion'],
          ['arp', 'Arpeggio, two octaves']
        ]
      }
    ],
    ctl: KEY,
    keys: c => (c.v.shape === 'arp' ? WHITE : Array.from({ length: 12 }, (_, i) => i)),
    minor: c => c.v.qual === 'min',
    build: c => {
      const third = c.v.qual === 'min' ? 3 : 4,
        tri = [0, third, 7];
      if (c.v.shape === 'arp') {
        // the left hand takes its third finger to a black key a major third above a white one, otherwise its fourth
        const lh3 = third === 4 && [1, 3, 6, 8, 10].includes(mod(c.key + 4, 12)) ? 3 : 4,
          notes = hands(c, h => {
            const base = baseOf(c, h, true),
              ms = [0, third, 7, 12, 12 + third, 19, 24].map(x => base + x),
              fg = h === 'R' ? [1, 2, 3, 1, 2, 3, 5] : [5, lh3, 2, 1, lh3, 2, 1];
            return upDown(ms.map((m, i) => ({ m, fg: fg[i] })));
          }),
          events = row(notes.slice(0, -1));
        events.push({ t: notes.length - 1, d: 4, n: notes[notes.length - 1] });
        return line(2, events);
      }
      const invs = [tri, [third, 7, 12], [7, 12, 12 + third], tri.map(x => x + 12)],
        rf = [
          [1, 3, 5],
          [1, 2, 5],
          [1, 3, 5],
          [1, 3, 5]
        ],
        lf = [
          [5, 3, 1],
          [5, 3, 1],
          [5, 2, 1],
          [5, 3, 1]
        ];
      return line(
        2,
        row(
          hands(c, h =>
            invs.flatMap((iv, k) => [0, 1, 2, 1].map(j => ({ m: baseOf(c, h, true) + iv[j], fg: (h === 'R' ? rf : lf)[k][j] })))
          )
        )
      );
    }
  },
  {
    id: 'span',
    insts: ['keys'],
    roles: ['R', 'L'],
    group: 'Reach',
    name: 'Octaves and hand span',
    trains: 'Thumb and fifth finger opening from a fifth to an octave: the hand learns the distances without tensing.',
    how: [
      'Rock between the thumb and the fifth finger, a step wider each time.',
      'Open the hand from the palm, not by stiffening the fingers, and let it close again between reaches.',
      'If the octave is a strain, stay with the sixth: the smaller reach trains the same thing.'
    ],
    care: 'Stop if it hurts. Hands differ in size and no reach is worth forcing; keep the wrist loose and the session short.',
    bpm: 60,
    vars: () => [
      {
        id: 'size',
        label: 'Reach',
        items: [
          ['8', 'Up to an octave'],
          ['6', 'Up to a sixth']
        ]
      }
    ],
    ctl: KEY,
    build: c => {
      const h = handsOf(c)[0],
        sc = scaleNotes(baseOf(c, h), false),
        tops = c.v.size === '6' ? [4, 5, 4, 5] : [4, 5, 6, 7],
        lo: ExNote = { m: sc[0], fg: h === 'R' ? 1 : 5, hand: h };
      return line(
        2,
        row(tops.flatMap(t => [lo, { m: sc[t], fg: h === 'R' ? 5 : 1, hand: h }, lo, { m: sc[t], fg: h === 'R' ? 5 : 1, hand: h }]))
      );
    }
  },
  {
    id: 'lbass',
    insts: ['keys'],
    roles: ['L'],
    group: 'Left-hand patterns',
    name: 'Bass patterns',
    trains:
      'What the left hand plays under a tune: root and fifth, a broken-chord accompaniment, and the leap from a bass note to a chord.',
    how: [
      'Each bar is one chord: I, IV, V and back to I in the key chosen.',
      'Broken chords: the hand stays put and only the fingers move. The nearest inversion is used so the hand hardly travels.',
      'The leap: look at where you are going, not where you are. Keep it slow until the hand finds the chord without looking.'
    ],
    bpm: 60,
    vars: () => [
      {
        id: 'pat',
        label: 'Pattern',
        items: [
          ['r5', 'Root and fifth'],
          ['alb', 'Broken chords'],
          ['stride', 'Bass note, then chord']
        ]
      }
    ],
    ctl: KEY,
    build: c => {
      const b = 48 + c.key,
        // the three chords as they lie nearest the hand: I in root position, IV with its fifth at the bottom, V with its third at the bottom
        chords: { ms: Midi[]; fg: number[]; root: Midi }[] = [
          { ms: [b, b + 4, b + 7], fg: [5, 3, 1], root: 36 + c.key },
          { ms: [b, b + 5, b + 9], fg: [5, 2, 1], root: 36 + c.key + 5 },
          { ms: [b - 1, b + 2, b + 7], fg: [5, 3, 1], root: 36 + c.key + 7 },
          { ms: [b, b + 4, b + 7], fg: [5, 3, 1], root: 36 + c.key }
        ],
        L = (m: Midi, fg: number): ExNote => ({ m, fg, hand: 'L' }),
        events: ExEvent[] = [];
      chords.forEach((ch, k) => {
        const t0 = k * 8;
        if (c.v.pat === 'alb') [0, 2, 1, 2, 0, 2, 1, 2].forEach((j, i) => events.push({ t: t0 + i, d: 1, n: [L(ch.ms[j], ch.fg[j])] }));
        else if (c.v.pat === 'stride') {
          const fifth = ch.root - 5 >= 36 ? ch.root - 5 : ch.root + 7,
            chord = ch.ms.map((m, j) => L(m, ch.fg[j]));
          events.push({ t: t0, d: 2, n: [L(ch.root, 5)] }, { t: t0 + 2, d: 2, n: chord });
          events.push({ t: t0 + 4, d: 2, n: [L(fifth, 5)] }, { t: t0 + 6, d: 2, n: chord });
        } else
          [
            [0, 5],
            [7, 2],
            [12, 1],
            [7, 2]
          ].forEach(([semi, fg], i) => events.push({ t: t0 + i * 2, d: 2, n: [L(ch.root + semi, fg)] }));
      });
      return line(2, events);
    }
  },

  /* ---- drums ---- */
  {
    id: 'singles',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Strokes',
    name: 'Single strokes',
    trains: 'Hand to hand, every stroke the same height and the same loudness.',
    how: [
      'Both sticks should rise to the same height: watch the weaker hand and match the stronger hand to it.',
      'Let the stick bounce back by itself; the hand only throws it.',
      'In triplets the hand on the beat changes every beat, which shows up an uneven pair at once.'
    ],
    bpm: 80,
    vars: () => [
      {
        id: 'grid',
        label: 'Notes',
        items: [
          ['16', 'Sixteenths'],
          ['3', 'Triplets']
        ]
      }
    ],
    build: c => (c.v.grid === '3' ? sticking(c, 3, rep('RLRLRL', 2)) : sticking(c, 4, rep('RLRL', 4)))
  },
  {
    id: 'doubles',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Strokes',
    name: 'Double strokes',
    trains: 'Two strokes from each hand: the second one as loud as the first.',
    how: [
      'Slowly, play both strokes with the wrist. Faster, the second stroke is a bounce the fingers catch.',
      'The second stroke is the weak one: give it a small push.',
      'It should sound like single strokes. Record yourself and listen.'
    ],
    bpm: 72,
    build: c => sticking(c, 4, rep('RRLL', 4))
  },
  {
    id: 'ones',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Strokes',
    name: 'Eight on a hand',
    trains: 'One hand at a time, so that the weaker hand has nowhere to hide.',
    how: [
      'Eight strokes with one hand, then eight with the other, without a gap between them.',
      'The free stick waits low, just over the drum.',
      'Make the second bar sound exactly like the first. Start with the weaker hand often.'
    ],
    bpm: 80,
    build: c => sticking(c, 2, rep('R', 8) + rep('L', 8))
  },
  {
    id: 'para',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Paradiddles',
    name: 'The paradiddle and its inversions',
    trains: 'Singles and a double mixed: the leading hand changes every four notes, and each inversion puts the double somewhere else.',
    how: [
      'Accent the first note of each four and keep the other three low.',
      'The double must not be louder or faster than the singles round it.',
      'Learn each inversion by saying the sticking aloud before you play it.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'inv',
        label: 'Sticking',
        items: [
          ['0', 'RLRR LRLL'],
          ['1', 'RLLR LRRL'],
          ['2', 'RRLR LLRL'],
          ['3', 'RLRL LRLR']
        ]
      }
    ],
    build: c => {
      const p = ['>RLRR>LRLL', '>RLLR>LRRL', '>RRLR>LLRL', '>RLRL>LRLR'][+c.v.inv || 0] || '>RLRR>LRLL';
      return sticking(c, 4, p + p);
    }
  },
  {
    id: 'dpara',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Paradiddles',
    name: 'Double paradiddle and paradiddle-diddle',
    trains: 'Six-note stickings, counted in threes: four singles and a double, or two singles and two doubles.',
    how: [
      'Count "1 and a, 2 and a": the accent is at the start of each group of six.',
      'The double paradiddle changes hands every six notes; the paradiddle-diddle always leads with the same hand.',
      'Keep the doubles as even as the singles.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'kind',
        label: 'Sticking',
        items: [
          ['d', 'RLRLRR LRLRLL'],
          ['pd', 'RLRRLL RLRRLL']
        ]
      }
    ],
    build: c => sticking(c, 3, c.v.kind === 'pd' ? '>RLRRLL>RLRRLL' : '>RLRLRR>LRLRLL')
  },
  {
    id: 'accent',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Accents',
    name: 'Accents through a group of four',
    trains: 'Single strokes with one loud note in each four: two stick heights, and the control to change between them.',
    how: [
      'Accents from high up, everything else from low down: the difference in height is the difference in sound.',
      'After an accent the stick must stop low, ready for a quiet note.',
      '"Moving" puts the accent on the first sixteenth of beat one, the second of beat two, and so on.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'on',
        label: 'Accent',
        items: [
          ['1', 'First'],
          ['2', 'Second'],
          ['3', 'Third'],
          ['4', 'Fourth'],
          ['move', 'Moving']
        ]
      }
    ],
    build: c => {
      const letters = 'RLRL',
        beat = (a: number): string =>
          letters
            .split('')
            .map((h, i) => (i === a ? '>' + h : h))
            .join('');
      return sticking(c, 4, c.v.on === 'move' ? [0, 1, 2, 3].map(beat).join('') : rep(beat(clamp((+c.v.on || 1) - 1, 0, 3)), 4));
    }
  },
  {
    id: 'flam',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Grace notes',
    name: 'Flams',
    trains: 'A quiet grace note just before the main stroke, from the other hand: two heights at once.',
    how: [
      'The small letter is the grace note: lR is a soft left just before a full right.',
      'Start with the grace stick low and the main stick high, and let them fall together; the low one arrives first.',
      'The two must not land at the same instant, and the grace note must stay quiet.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'kind',
        label: 'Rudiment',
        items: [
          ['flam', 'Flams, hand to hand'],
          ['tap', 'Flam tap'],
          ['acc', 'Flam accent']
        ]
      }
    ],
    build: c =>
      c.v.kind === 'tap'
        ? sticking(c, 4, rep('>fRR>fLL', 4))
        : c.v.kind === 'acc'
          ? sticking(c, 3, rep('>fRLR>fLRL', 2))
          : sticking(c, 2, rep('fR.fL.', 2))
  },
  {
    id: 'drag',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Grace notes',
    name: 'Drags',
    trains: 'Two quick grace notes before the main stroke: a short bounced double, kept soft.',
    how: [
      'The two small letters are one bounce of the stick, not two strokes: llR is a soft double on the left, then a full right.',
      'Keep the drag close to the main note and well under it in loudness.',
      'In the single drag tap an accented tap from the other hand follows.'
    ],
    bpm: 60,
    vars: () => [
      {
        id: 'kind',
        label: 'Rudiment',
        items: [
          ['drag', 'Drags, hand to hand'],
          ['tap', 'Single drag tap']
        ]
      }
    ],
    build: c => (c.v.kind === 'tap' ? sticking(c, 2, rep('dR>LdL>R', 2)) : sticking(c, 2, rep('dR.dL.', 2)))
  },
  {
    id: 'roll5',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Rolls',
    name: 'Five-stroke roll',
    trains: 'Two doubles and an accent: the shortest roll, leading with each hand in turn.',
    how: [
      'Two soft doubles, then one accented single: RR LL R, then LL RR L.',
      'The accent ends the roll; do not let the doubles speed up towards it.',
      'Rest for the remainder of the beat and start the next one from the other hand.'
    ],
    bpm: 66,
    build: c => sticking(c, 4, 'RRLL>R...LLRR>L...')
  },
  {
    id: 'conga',
    insts: ['drums'],
    roles: ['lead'],
    group: 'Hand percussion',
    name: 'Congas: hand to hand',
    trains: 'Open tones with alternating hands on one drum, then shared between a high and a low drum.',
    how: [
      'Strike near the edge with the fingers together and let the hand bounce off, so the drum rings.',
      'Both hands should make the same sound: listen for one that is duller.',
      'On two drums, H is the high drum and L the low one; the hands keep alternating as the drums change.'
    ],
    care: 'Play from a loose wrist and do not hit hard: hands bruise. Stop if they sting.',
    bpm: 80,
    vars: () => [
      {
        id: 'kind',
        label: 'Drums',
        items: [
          ['one', 'One drum'],
          ['two', 'Two drums']
        ]
      }
    ],
    build: c =>
      c.v.kind === 'two'
        ? sticking(c, 2, '>RLRL>RLRL>RLRL>RLRL', { drums: 'hhllhhlhhhllhlhl' })
        : sticking(c, 2, rep('>RLRL', 4), { drums: rep('h', 16) })
  },
  {
    id: 'feet',
    insts: ['drums'],
    roles: ['limbs'],
    group: 'Hands and feet',
    name: 'Stickings over steady feet',
    trains: 'The feet keep time by themselves while the hands play a sticking on the snare.',
    how: [
      'Start the feet first and leave them alone; then bring the hands in.',
      'When the hands change sticking the feet must not notice.',
      'If a foot follows a hand, go back to the feet alone for a bar.'
    ],
    bpm: 66,
    vars: () => [
      {
        id: 'hands',
        label: 'Hands',
        items: [
          ['s', 'Singles'],
          ['d', 'Doubles'],
          ['p', 'Paradiddles']
        ]
      },
      {
        id: 'feet',
        label: 'Feet',
        items: [
          ['kh', 'Kick on 1 and 3, hat on 2 and 4'],
          ['k4', 'Kick on every beat']
        ]
      }
    ],
    build: c => {
      const h = c.v.hands === 'd' ? rep('RRLL', 4) : c.v.hands === 'p' ? rep('RLRRLRLL', 2) : rep('RLRL', 4);
      return sticking(c, 4, h, c.v.feet === 'k4' ? { kick: rep('x...', 4) } : { kick: 'x.......x.......', hat: '....x.......x...' });
    }
  },
  {
    id: 'ostinato',
    insts: ['drums'],
    roles: ['limbs'],
    group: 'Hands and feet',
    name: 'Independence over a steady pattern',
    trains:
      'One hand keeps eighth notes on the hi-hat and the other the backbeat, while the kick drum plays different patterns under them.',
    how: [
      'The leading hand plays every eighth on the closed hi-hat; the other hand plays the snare on 2 and 4.',
      'Loop it, and change only the kick pattern. The hands must not change at all.',
      'Count aloud; where the kick falls between the hat notes of your counting, slow down.'
    ],
    bpm: 72,
    vars: () => [
      {
        id: 'kick',
        label: 'Kick',
        items: [
          ['a', 'On 1 and 3'],
          ['b', '1, the “and” of 2, 3'],
          ['c', '1, the “and” of 1, 3, the “and” of 3'],
          ['d', 'Every beat']
        ]
      }
    ],
    build: c => {
      const kicks: Record<string, string> = { a: 'x...x...', b: 'x..xx...', c: 'xx..xx..', d: 'x.x.x.x.' };
      return sticking(c, 2, rep('R', 8), { drums: rep('c', 8), both: '..x...x.', kick: kicks[c.v.kick] || kicks.a });
    }
  },
  {
    id: 'switch',
    insts: ['drums'],
    roles: ['limbs'],
    group: 'Hands and feet',
    name: 'Changing the leading hand',
    trains: 'Single strokes that hand the lead over at each bar line, over a steady kick: neither hand is the weak one for long.',
    how: [
      'One bar leads with one hand; a double at the end of the bar turns it round, and the next bar leads with the other.',
      'The kick stays on every beat throughout.',
      'The bar led by the weaker hand should sound the same. If it does not, that is the bar to loop.'
    ],
    bpm: 72,
    build: c => sticking(c, 4, '>RLRL>RLRL>RLRL>RLRR>LRLR>LRLR>LRLR>LRLL', { kick: rep('x...', 8) })
  }
];
/** The finger-independence patterns for the keyboard: places among the five notes under the hand (0 the lowest),
 *  sixteen notes each. The second half leans on the other side of the hand from the first. */
const INDEP: Record<string, number[]> = {
  rock: [0, 4, 1, 4, 2, 4, 3, 4, 4, 0, 3, 0, 2, 0, 1, 0],
  turn: [0, 2, 1, 3, 2, 4, 3, 2, 4, 2, 3, 1, 2, 0, 1, 2],
  inner: [1, 2, 3, 2, 1, 3, 2, 3, 3, 2, 1, 2, 3, 1, 2, 1],
  weak: [0, 3, 4, 3, 2, 3, 4, 3, 4, 1, 0, 1, 2, 1, 0, 1],
  skip: [0, 2, 4, 2, 0, 3, 1, 4, 4, 2, 0, 2, 4, 1, 3, 0]
};
/** Index and middle fingers walking on open strings: on one string, or crossing with two or three notes to a string. */
function imWalk(c: ExCtx): ExBuilt {
  const n = c.open.length,
    lead = c.v.lead === 'm' ? 'm' : 'i',
    // guitar keeps to its three highest strings; bass uses all of its strings
    low = c.inst === 'guitar' ? Math.max(0, n - 3) : 0,
    down: number[] = [];
  for (let s = n - 1; s >= low; s--) down.push(s);
  const path = down.concat(down.slice(1, -1).reverse());
  let seq: number[], spb: number;
  if (c.v.route === 'two') {
    seq = path.flatMap(s => [s, s]);
    spb = 4;
  } else if (c.v.route === 'three') {
    seq = path.flatMap(s => [s, s, s]);
    spb = 3;
  } else {
    seq = Array(16).fill(c.str);
    spb = 4;
  }
  const bar = spb * 4;
  while (seq.length % bar) seq = seq.concat(seq.slice(0, Math.min(seq.length, bar - (seq.length % bar))));
  return line(spb, row(seq.map((s, i) => fr(c, s, 0, 0, { rh: imAt(i, lead) }))));
}

/* ---------------- Choosing: the hand, the exercise, its choices ---------------- */
/** What the hand switch means on an instrument. On a guitar or bass strung left-handed the hands change jobs. */
export function roleOf(inst: ExInst, hand: ExHand, lefty: boolean): Role {
  if (inst === 'keys') return hand === 'l' ? 'L' : hand === 'r' ? 'R' : 'LR';
  if (inst === 'drums') return hand === 'b' ? 'limbs' : 'lead';
  if (hand === 'b') return 'both';
  return (hand === 'l') !== lefty ? 'fret' : 'pick';
}
/** The hand switch's three labels for an instrument. */
export function handLabels(inst: ExInst, lefty: boolean): Record<ExHand, string> {
  if (inst === 'keys') return { l: 'Left', r: 'Right', b: 'Both' };
  if (inst === 'drums') return { l: 'Left leads', r: 'Right leads', b: 'Hands and feet' };
  return lefty ? { l: 'Left (picking)', r: 'Right (fretting)', b: 'Both' } : { l: 'Left (fretting)', r: 'Right (picking)', b: 'Both' };
}
/** The exercises for an instrument and what the hand does on it, in the order of the library. */
export const listFor = (inst: ExInst, role: Role): ExDef[] => LIBRARY.filter(d => d.insts.includes(inst) && d.roles.includes(role));
export const defOf = (id: string): ExDef | undefined => LIBRARY.find(d => d.id === id);
/** The exercise chosen for an instrument and hand: the one asked for when it is offered there, else the first. */
export const pickDef = (inst: ExInst, role: Role, want?: string): ExDef => {
  const list = listFor(inst, role);
  return list.find(d => d.id === want) || list[0];
};
/** The variations an exercise offers on this instrument. */
export const varsOf = (def: ExDef, env: ExEnv): ExVar[] => (def.vars ? def.vars(env) : []);
/** Everything a rule needs, with the choices settled: an unknown variation is the usual one, a start position, string
 *  or key outside what the exercise offers here is brought inside. */
export function ctxFor(def: ExDef, env: ExEnv, role: Role, hand: ExHand, opt?: ExOpt): ExCtx {
  const o = opt || { v: {} },
    v: Record<string, string> = {};
  varsOf(def, env).forEach(x => {
    const w = o.v ? o.v[x.id] : undefined;
    v[x.id] = x.items.some(i => i[0] === w) ? (w as string) : x.items[0][0];
  });
  const c: ExCtx = { ...env, role, lead: hand === 'l' ? 'L' : 'R', v, pos: 1, str: 0, key: 0 };
  const n = env.open.length;
  if (n) {
    const [slo, shi] = def.strRange ? def.strRange(c) : [0, n - 1],
      sd = def.strDef ? def.strDef(c) : 0;
    c.str = clamp(Number.isInteger(o.str) ? (o.str as number) : sd, slo, Math.max(slo, shi));
    const [plo, phi] = posRangeOf(def, c);
    c.pos = clamp(Number.isInteger(o.pos) ? (o.pos as number) : def.posDef || 1, plo, phi);
  }
  const ks = def.keys ? def.keys(c) : null,
    k = Number.isInteger(o.key) ? mod(o.key as number, 12) : 0;
  c.key = ks && !ks.includes(k) ? ks[0] : k;
  return c;
}
/** The lowest and highest start position an exercise can take on this neck. */
export const posRangeOf = (def: ExDef, c: ExCtx): [number, number] => {
  const [lo, hi] = def.posRange ? def.posRange(c) : [1, Math.max(1, c.frets - 3)];
  return [Math.min(lo, Math.max(1, hi)), Math.max(lo, hi, 1)];
};
export const strRangeOf = (def: ExDef, c: ExCtx): [number, number] =>
  def.strRange ? def.strRange(c) : [0, Math.max(0, c.open.length - 1)];
export const keysOf = (def: ExDef, c: ExCtx): number[] => (def.keys ? def.keys(c) : Array.from({ length: 12 }, (_, i) => i));
export const ctlOf = (def: ExDef, c: ExCtx): ExCtl[] => (def.ctl ? def.ctl(c) : []).filter(x => x === 'key' || c.open.length > 0);
/** The name of the key an exercise is in ("Eb", "F#"), major or minor as the exercise says. */
export const keyNameOf = (def: ExDef, c: ExCtx): string => (def.minor && def.minor(c) ? MINOR_KEYS : MAJOR_KEYS)[c.key];
/** Write the exercise out. */
export const build = (def: ExDef, c: ExCtx): ExBuilt => def.build(c);
/** The event sounding at a step (−1: none, a rest). */
export const eventAt = (b: ExBuilt, step: number): number => b.events.findIndex(e => step >= e.t && step < e.t + e.d);
/** How the notes are counted, in a few words: "Even sixteenths: four notes to a click". */
export const rhythmText = (b: ExBuilt): string => {
  const all = b.events.every(e => e.d === 1),
    what = b.spb === 4 ? 'sixteenths: four' : b.spb === 3 ? 'triplets: three' : 'eighths: two';
  // (notes that each last a whole click, or two, are said so; anything else is counted on the grid it is written on)
  if (b.events.every(e => e.d === b.spb)) return 'One note to a click.';
  if (b.events.every(e => e.d === b.spb * 2)) return 'One note to every two clicks.';
  return `${all ? 'Even ' : 'Counted in '}${what} to a click.`;
};

/* ---------------- Speeding up ---------------- */
/** The speed-up: raise the tempo by `by` bpm after every `every` times through, up to `top`. */
export interface ExUp {
  by: number;
  every: number;
  top: number;
}
export const UP_BY = [2, 4, 5, 8, 10],
  UP_EVERY = [1, 2, 4, 8],
  TEMPO_LO = 30,
  TEMPO_HI = 240;
/** The tempo of the time through numbered rep (0 is the first), starting from base. Without a speed-up it is the base.
 *  It never passes the ceiling; a base already over the ceiling stays where it is. */
export function tempoAt(base: number, up: ExUp | null, rep: number): number {
  if (!up || rep <= 0 || up.every < 1 || up.by <= 0) return base;
  return Math.max(base, Math.min(up.top, base + up.by * Math.floor(rep / up.every)));
}

/* ---------------- Checking what was saved ---------------- */
/** A note kept about an exercise: the best tempo marked, and the day it was last marked done ("2026-12-22", '' never). */
export interface ExLog {
  best: number;
  day: string;
}
/** The Exercises page's choices. */
export interface ExState {
  /** the drums' exercises are on show (the drum kit is not one of the instruments with a neck or keys) */
  drums: boolean;
  hand: ExHand;
  /** the exercise chosen for each instrument and hand ("guitar:l") */
  pick: Record<string, string>;
  /** the choices made for each exercise on each instrument ("guitar:chrom") */
  opt: Record<string, ExOpt>;
  loop: boolean;
  /** the speed-up is on, and its three numbers */
  up: boolean;
  by: number;
  every: number;
  top: number;
  log: Record<string, ExLog>;
}
export const EX_DEF: ExState = { drums: false, hand: 'l', pick: {}, opt: {}, loop: true, up: false, by: 4, every: 2, top: 120, log: {} };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const INSTS: ExInst[] = ['guitar', 'bass', 'keys', 'drums'];
/** "guitar:chrom" when that exercise is in the library for that instrument, else null. */
const known = (k: string): ExDef | null => {
  const [inst, id, more] = k.split(':'),
    d = more === undefined ? defOf(id) : undefined;
  return d && INSTS.includes(inst as ExInst) && d.insts.includes(inst as ExInst) ? d : null;
};
const int = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined;
/** The page's choices from a save: each one that is offered, and nothing else. Anything damaged is dropped. */
export function cleanEx(x: unknown): ExState {
  const src = isObj(x) ? x : {},
    out: ExState = { ...EX_DEF, pick: {}, opt: {}, log: {} };
  out.drums = src.drums === true;
  if (src.hand === 'l' || src.hand === 'r' || src.hand === 'b') out.hand = src.hand;
  if (typeof src.loop === 'boolean') out.loop = src.loop;
  out.up = src.up === true;
  if (UP_BY.includes(src.by)) out.by = src.by;
  if (UP_EVERY.includes(src.every)) out.every = src.every;
  out.top = int(src.top, TEMPO_LO, TEMPO_HI) ?? EX_DEF.top;
  if (isObj(src.pick))
    Object.keys(src.pick)
      .slice(0, 40)
      .forEach(k => {
        const m = /^(guitar|bass|keys|drums):([lrb])$/.exec(k),
          id: unknown = src.pick[k],
          d = m && typeof id === 'string' ? defOf(id) : undefined;
        if (m && d && d.insts.includes(m[1] as ExInst)) out.pick[k] = d.id;
      });
  if (isObj(src.opt))
    Object.keys(src.opt)
      .slice(0, 200)
      .forEach(k => {
        const o: unknown = src.opt[k];
        if (!known(k) || !isObj(o)) return;
        const v: Record<string, string> = {};
        if (isObj(o.v))
          Object.keys(o.v)
            .filter(n => /^[a-z]{1,8}$/.test(n))
            .slice(0, 6)
            .forEach(n => {
              const val: unknown = o.v[n];
              if (typeof val === 'string' && /^[a-z0-9]{1,10}$/.test(val)) v[n] = val;
            });
        const c: ExOpt = { v },
          pos = int(o.pos, 0, 24),
          str = int(o.str, 0, 11),
          key = int(o.key, 0, 11),
          bpm = int(o.bpm, TEMPO_LO, TEMPO_HI);
        if (pos !== undefined) c.pos = pos;
        if (str !== undefined) c.str = str;
        if (key !== undefined) c.key = key;
        if (bpm !== undefined) c.bpm = bpm;
        out.opt[k] = c;
      });
  if (isObj(src.log))
    Object.keys(src.log)
      .slice(0, 200)
      .forEach(k => {
        const l: unknown = src.log[k];
        if (!known(k) || !isObj(l)) return;
        const best = int(l.best, 0, TEMPO_HI),
          day = typeof l.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.day) ? l.day : '';
        if (best !== undefined && (best >= TEMPO_LO || day)) out.log[k] = { best: best >= TEMPO_LO ? best : 0, day };
      });
  return out;
}
/** A day as it is kept: "2026-12-22", in the player's own time zone. */
export const dayOf = (ms: number): string => {
  const d = new Date(ms),
    two = (n: number): string => (n < 10 ? '0' : '') + n;
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
