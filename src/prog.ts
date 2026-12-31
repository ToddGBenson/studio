/* Studio — the progression model: what each chord of a progression means and what the band plays over it.
   Next-chord suggestions and substitutes, chord shapes that move smoothly from one chord to the next, bass lines,
   lead runs (arpeggios and scales), and the plan of notes that playback and MIDI export both read.
   Pure functions over plain data: no DOM, no audio. Exposed to the rest of the app as window.ST.prog (see expose.ts). */
import {
  T,
  type Cell,
  type DiatonicChord,
  type Interval,
  type KeyVoicing,
  type Midi,
  type NoteName,
  type PitchClass,
  type Tuning,
  type Voicing
} from './theory';
import { KEYMODES, MAJORLIKE, BASSLINES, PARTS, type Groove } from './data';
import { compEvents, patternEvents } from './rhythm';
import type { Inst, PartPlan, ProgItem, ProgState } from './state';
import type { PlanBass, PlanNote } from './midi';

/* ---------------- Types ---------------- */
/** The two parts that can play chords or a run. */
export type BandPart = 'guitar' | 'keys';
/** What the progression functions need to know besides the progression itself: the instrument on screen and its neck. */
export interface ProgCtx {
  prog: ProgState;
  inst: Inst;
  /** tuning of the instrument on screen (standard guitar while the keyboard shows) */
  tuning: Tuning;
  /** id of the guitar's tuning, whichever instrument is on screen */
  guitarTuning: string;
  frets: number;
  /** over a plain major V chord in a minor key, run the Phrygian dominant (the Improvise page asks for this) */
  minorV?: boolean;
  /** the drum groove the band plays to: the bass line that doubles the bass drum reads its kick from here */
  groove?: Groove;
}
export type AnyVoicing = Voicing | KeyVoicing;
export interface VoicingAsk {
  inv: boolean;
  open: boolean;
  mask: boolean[] | null;
}
export interface NextChord {
  semi: number;
  iv: Interval;
  q: string;
  why: string;
  tag: string;
}
export interface Substitute {
  semi: number;
  iv: Interval;
  q: string;
  why: string;
  act: string;
}
/** The notes of a run over one chord. */
export interface Lead {
  root: NoteName;
  ivs: Interval[];
  pcs: Set<PitchClass>;
  name: string;
  /** string and fret of each note when laid out on a neck */
  cells: Cell[];
  /** the notes low to high, one octave from the chord's root */
  midis: Midi[];
  where: string;
  kind: string;
  part: BandPart;
  /** true when the notes shown are the very pitches played */
  exact: boolean;
  /** index of the chord, set by runSeqFor */
  ci?: number;
}
/** A bass line laid out on the instrument on screen. */
export interface BassShown {
  midis: Midi[];
  cells: Cell[];
  /** semitones the line was moved up to fit the instrument */
  sh: number;
  /** each note's place in the line, counted from 1 */
  order: Map<Midi, number>;
  name: string;
  where: string;
}
export interface ProgNote extends PlanNote {
  run?: boolean;
}
export interface ProgPlan {
  bass: PlanBass[];
  notes: ProgNote[];
}

/* ---------------- Key and chord basics ---------------- */
/** The scale id behind a key mode ("major" → ionian). */
export const keyScale = (mode: string): string => (KEYMODES.find(k => k[0] === mode) || KEYMODES[0])[2];
/** How a degree is spelled in a mode: 3 semitones is "b3" in minor. */
export const ivFor = (mode: string, semi: number): Interval => {
  const sc = T.SC[keyScale(mode)],
    i = sc.semis.indexOf(semi);
  return i >= 0 ? sc.iv[i] : T.DEFAULT_IV[semi];
};
export const chordRoot = (key: NoteName, it: ProgItem): NoteName => T.spell(key, it.iv);
/** The chords of the key, with or without sevenths. */
export const dia = (P: ProgState): DiatonicChord[] => T.diatonic(keyScale(P.mode), P.sev);
export const tri = (P: ProgState): DiatonicChord[] => T.diatonic(keyScale(P.mode), false);
const pcsOf = (semi: number, q: string) => new Set(T.CH[q].pcset.map(x => (x + semi) % 12));
const majorish = (q: string) => ['maj', 'maj7', '6', 'add9', '69', 'maj9', 'maj7s11'].includes(q);
const minorish = (q: string) => ['min', 'm7', 'm6', 'm9', 'madd9', 'm11', 'mmaj7'].includes(q);

/* ---------------- Guitar and bass shapes ---------------- */
const vcache = new Map<string, Voicing[]>();
/** Playable shapes for a chord on the neck on screen (remembered, since the search is slow). */
export function guitarVoicings(c: Pick<ProgCtx, 'inst' | 'tuning' | 'frets'>, pc: PitchClass, q: string, o: VoicingAsk): Voicing[] {
  const t = c.tuning,
    key = [c.inst, t.id, pc, q, o.inv, o.open, o.mask ? o.mask.join('') : '', c.frets].join('|');
  const hit = vcache.get(key);
  if (hit) return hit;
  const two = T.CH[q].pcset.length <= 2;
  const v = T.voicings(t.midi, pc, q, {
    span: 3,
    maxFret: c.frets,
    open: o.open,
    inv: o.inv,
    mask: o.mask,
    min: o.mask ? o.mask.filter(Boolean).length : c.inst === 'bass' || two ? 2 : 3,
    gaps: 1
  });
  if (vcache.size > 300) vcache.clear();
  vcache.set(key, v);
  return v;
}
export const vMidis = (v: AnyVoicing | null | undefined): Midi[] => (!v ? [] : 'notes' in v ? v.notes.map(n => n.m) : v.midi);
/** Where a chosen shape is kept on a chord: per instrument and tuning. */
export const vKey = (c: Pick<ProgCtx, 'inst' | 'tuning'>): string => c.inst + ':' + c.tuning.id;

/* ---------------- Harmony: what could come next, what could stand in ---------------- */
const NEXT: Record<'major' | 'minor', Record<number, [number, string][]>> = {
  major: {
    0: [
      [3, 'Subdominant — opens the phrase up'],
      [4, 'Dominant — builds tension'],
      [5, 'Relative minor — same notes, darker'],
      [1, 'Pre-dominant — sets up the V'],
      [2, 'Mediant — a gentle colour shift']
    ],
    1: [
      [4, 'ii → V — the strongest pre-dominant move'],
      [6, 'Leads to I through the leading-tone chord'],
      [3, 'Softer, plagal colour']
    ],
    2: [
      [5, 'Falls a fifth to vi — circle motion'],
      [3, 'Steps up to IV'],
      [1, 'Steps down to ii']
    ],
    3: [
      [4, 'IV → V — the classic lift into the dominant'],
      [0, 'Plagal "amen" cadence home'],
      [1, 'Moves to its relative pre-dominant'],
      [5, 'Deceptive-sounding drop to vi']
    ],
    4: [
      [0, 'Authentic cadence — resolves home'],
      [5, 'Deceptive cadence — dodges home'],
      [3, 'Retrogression — bluesy, rock feel']
    ],
    5: [
      [1, 'Falls a fifth to ii — circle motion'],
      [3, 'vi → IV — a pop staple'],
      [4, 'Straight to the dominant'],
      [2, 'Steps down to iii']
    ],
    6: [
      [0, 'Leading-tone chord resolves to the tonic'],
      [2, 'Falls a fifth to iii']
    ]
  },
  minor: {
    0: [
      [3, 'i → iv — minor plagal motion'],
      [5, 'Down to ♭VI — epic, cinematic'],
      [6, '♭VII — modal rock move'],
      [4, 'To the dominant'],
      [2, 'Relative major — brighter']
    ],
    1: [
      [4, 'ii° → V — the minor pre-dominant'],
      [6, 'Up to ♭VII']
    ],
    2: [
      [5, 'Down to ♭VI'],
      [6, 'Up to ♭VII — rising energy'],
      [3, 'To iv']
    ],
    3: [
      [4, 'iv → v/V — lift to the dominant'],
      [0, 'Minor plagal cadence home'],
      [6, 'iv → ♭VII — backdoor feel']
    ],
    4: [
      [0, 'Resolves home'],
      [5, 'Deceptive move to ♭VI']
    ],
    5: [
      [6, '♭VI → ♭VII → i — the Aeolian climb'],
      [4, 'Down a half step to the dominant'],
      [3, 'To iv'],
      [0, 'Straight home']
    ],
    6: [
      [0, '♭VII → i — modal cadence'],
      [2, 'Falls a fifth to ♭III'],
      [5, 'Steps down to ♭VI']
    ]
  }
};
/** Chords that follow this one well, each with the reason. */
export function suggestNext(P: ProgState, it: ProgItem): NextChord[] {
  const out: NextChord[] = [],
    d = dia(P),
    maj = MAJORLIKE.includes(P.mode);
  const add = (semi: number, q: string, why: string, tag: string) => {
    semi = (semi + 12) % 12;
    if (!out.some(o => o.semi === semi && o.q === q) && !(semi === it.semi && q === it.q))
      out.push({ semi, iv: ivFor(P.mode, semi), q, why, tag });
  };
  if (T.isDom(it.q)) {
    const tg = (it.semi + 5) % 12,
      x = d.find(y => y.semi === tg);
    add(tg, x ? x.q : P.sev ? 'maj7' : 'maj', 'Resolves down a fifth — the dominant pull', 'resolve');
  }
  if (it.q === '7' || it.q === '9') {
    const tg = (it.semi + 11) % 12,
      x = d.find(y => y.semi === tg);
    if (x) add(tg, x.q, 'Slides down a half step — tritone-sub resolution', 'resolve');
  }
  const idx = d.findIndex(y => y.semi === it.semi);
  if (idx >= 0) (NEXT[maj ? 'major' : 'minor'][idx] || []).forEach(([j, why]) => add(d[j].semi, d[j].q, why, 'diatonic'));
  else add(0, d[0].q, 'Back home to the tonic', 'diatonic');
  if (maj) {
    if (idx === 0) add(10, P.sev ? '7' : 'maj', 'Borrowed ♭VII — a Mixolydian lift', 'borrowed');
    if (idx === 3) add(5, P.sev ? 'm6' : 'min', 'Minor iv — bittersweet chord borrowed from minor', 'borrowed');
    if (idx === 0 || idx === 3) add(8, P.sev ? 'maj7' : 'maj', 'Borrowed ♭VI — cinematic colour', 'borrowed');
  } else {
    if ([1, 3, 5].includes(idx)) add(7, '7', 'Major V (harmonic minor) — a stronger pull to i', 'borrowed');
    if (idx === 0) add(5, P.sev ? '7' : 'maj', 'Major IV — Dorian brightness', 'borrowed');
  }
  const t0 = out.find(o => o.tag === 'diatonic' && o.semi !== 0);
  if (t0) add(t0.semi + 7, '7', `Secondary dominant — leans hard into ${T.chordName(T.spell(P.key, t0.iv), t0.q)}`, 'secondary');
  return out.slice(0, 8);
}
/** Chords that can replace this one (act "replace") or be put in front of it (act "before"). */
export function substitutes(P: ProgState, it: ProgItem): Substitute[] {
  const out: Substitute[] = [],
    d = dia(P),
    mine = pcsOf(it.semi, it.q),
    maj = MAJORLIKE.includes(P.mode);
  const add = (semi: number, q: string, why: string, act = 'replace') => {
    semi = (semi + 12) % 12;
    if (!(semi === it.semi && q === it.q) && !out.some(o => o.semi === semi && o.q === q && o.act === act))
      out.push({ semi, iv: ivFor(P.mode, semi), q, why, act });
  };
  const colour = (q: string) => `${T.CH[q].name[0].toUpperCase() + T.CH[q].name.slice(1)} — same function, more colour`;
  d.forEach(x => {
    if (x.semi === it.semi) return;
    const shared = [...pcsOf(x.semi, x.q)].filter(p => mine.has(p)).length;
    if (shared >= (T.CH[it.q].pcset.length >= 4 ? 3 : 2)) add(x.semi, x.q, `Diatonic relative — shares ${shared} notes`);
  });
  if (T.isDom(it.q)) {
    add(it.semi + 6, '7', 'Tritone sub — same 3rd & 7th, bass slides a half step');
    add(it.semi, '7sus4', 'Suspend it — the 4th delays the resolution');
    add(it.semi, '9', 'Dominant 9th — richer, same function');
    add(it.semi, '7b9', '7♭9 — darker tension, great before a minor chord');
    add(it.semi, '13', 'Dominant 13th — soulful, jazzy');
    if (it.semi === 7) add(10, '7', 'Backdoor dominant — ♭VII7 → I');
    add(it.semi + 7, 'm7', 'Split it into ii–V: put its ii in front', 'before');
  } else if (majorish(it.q)) {
    ['maj7', '69', 'add9', 'maj9'].forEach(q => add(it.semi, q, colour(q)));
    add(it.semi, 'min', 'Parallel minor — modal interchange');
    add(it.semi + 9, P.sev ? 'm7' : 'min', 'Relative minor — shares two notes');
    add(it.semi + 4, P.sev ? 'm7' : 'min', 'Mediant — shares two notes');
    if (it.semi === 5 && maj) add(5, P.sev ? 'm6' : 'min', 'Minor iv — borrowed from the parallel minor');
  } else if (minorish(it.q)) {
    ['m7', 'm9', 'm6', 'm11'].forEach(q => add(it.semi, q, colour(q)));
    add(it.semi + 3, P.sev ? 'maj7' : 'maj', 'Relative major — shares two notes');
    if (it.semi === 2) add(5, P.sev ? 'maj7' : 'maj', 'IV in place of ii — same pre-dominant job');
    add(it.semi, P.sev ? '7' : 'maj', 'Make it major — a brighter, secondary-dominant feel');
  } else if (['dim', 'm7b5', 'dim7'].includes(it.q)) {
    add(it.semi + 8, '7', 'Rootless dominant — this chord is a V7 without its root');
    if (it.q !== 'dim7') add(it.semi, 'dim7', 'Fully diminished — more pull, symmetric');
  }
  add(it.semi + 7, '7', 'Approach with its own dominant (V7 of this chord)', 'before');
  add(it.semi - 1, 'dim7', 'Chromatic diminished passing chord from below', 'before');
  return out.slice(0, 10);
}

/* ---------------- Shapes for the whole progression ---------------- */
/** A shape the player chose for one chord, if it still exists on this neck. Kept as its frets ("-1,3,2,0,1,0"). */
export function ownVoicing(c: ProgCtx, it: ProgItem, pc: PitchClass): Voicing | null {
  const f = it.vo && it.vo[vKey(c)];
  if (!f) return null;
  const has = (inv: boolean) => guitarVoicings(c, pc, it.q, { inv, open: true, mask: null }).find(v => v.frets.join(',') === f);
  return has(true) || has(false) || null; // the two lists differ: a root-position shape can be missing from the inversions list
}
let pvKey = '',
  pvVal: (AnyVoicing | null | undefined)[] = [];
/** One shape per chord, each chosen to sit close to the one before it. Remembered until the progression or the instrument changes. */
export function progVoicings(c: ProgCtx): (AnyVoicing | null | undefined)[] {
  const k = JSON.stringify([c.prog.items, c.prog.key, c.prog.mode, c.inst, c.tuning.id, c.frets]);
  if (k !== pvKey) {
    pvVal = c.inst === 'keys' ? keysLed(c) : neckLed(c);
    pvKey = k;
  }
  return pvVal;
}
function keysLed(c: ProgCtx): (KeyVoicing | undefined)[] {
  let prev: KeyVoicing | null = null;
  return c.prog.items.map(it => {
    const pc = T.pc(chordRoot(c.prog.key, it)),
      vs = T.keyVoicings(pc, it.q).filter(v => /^inv/.test(v.id)),
      last = prev;
    let best: KeyVoicing | undefined;
    if (!last) best = vs[0];
    else {
      const ranked = vs
        .map(v => {
          const cand = [-12, 0, 12]
            .map(o => ({ notes: v.notes.map(n => ({ iv: n.iv, m: n.m + o })), id: v.id, name: v.name }))
            .filter(x => x.notes[0].m >= 50 && x.notes[x.notes.length - 1].m <= 81);
          return cand.map(x => ({ c: x, cost: x.notes.reduce((s, n) => s + Math.min(...last.notes.map(p => Math.abs(p.m - n.m))), 0) }));
        })
        .flat()
        .sort((a, b) => a.cost - b.cost);
      best = ranked.length ? ranked[0].c : vs[0];
    }
    if (best) prev = best;
    return best;
  });
}
function neckLed(c: ProgCtx): (Voicing | null)[] {
  let prev: Voicing | null = null;
  // centre of the hand, counting open strings as fret 0, so open shapes stay near open shapes
  const ctr = (v: Voicing) => {
    const f = v.frets.filter(x => x >= 0);
    return f.reduce((a, b) => a + b, 0) / f.length;
  };
  return c.prog.items.map(it => {
    const pc = T.pc(chordRoot(c.prog.key, it)),
      vs = guitarVoicings(c, pc, it.q, { inv: false, open: true, mask: null }),
      own = ownVoicing(c, it, pc);
    let best: Voicing | null;
    if (own)
      best = own; // a shape you picked for this chord
    else if (!vs.length) best = null;
    else if (!prev) best = vs.slice().sort((a, b) => +(a.pos > 5) - +(b.pos > 5) || b.played.length - a.played.length)[0];
    else {
      const pc0 = ctr(prev);
      best = vs
        .map(v => ({
          v,
          c: Math.abs(ctr(v) - pc0) - v.played.length * 0.45 + v.gaps * 0.8 + (v.maxF - v.minF) * 0.2 + (v.open && v.minF > 4 ? 3 : 0)
        }))
        .sort((a, b) => a.c - b.c)[0].v;
    }
    if (best) prev = best;
    return best;
  });
}

/* ---------------- Backing: bass lines and lead runs over the changes ---------------- */
/** Which part's run the instrument shows: the one matching the instrument on screen, else whichever part is running. */
export function runPart(c: Pick<ProgCtx, 'prog' | 'inst'>): BandPart | null {
  const pp = c.prog.parts,
    own: BandPart = c.inst === 'keys' ? 'keys' : 'guitar',
    other: BandPart = own === 'keys' ? 'guitar' : 'keys';
  return pp[own].role === 'run' ? own : pp[other].role === 'run' ? other : null;
}
export const bassRoot = (pc: PitchClass): Midi => 28 + ((pc - 4 + 12) % 12); // E1..D#2
/** What the two bass lines that double another player need besides the chord: where the chord starts in the progression
 *  (in beats; the drum pattern is counted in bars from the top) and the groove being played. */
export interface BassWith {
  start?: number;
  groove?: Groove | null;
}
/** The beat each chord of a progression starts on. */
export const chordBeats = (items: ProgItem[]): number[] => {
  let acc = 0;
  return items.map(it => {
    const at = acc;
    acc += it.b;
    return at;
  });
};
/** The part whose chord rhythm the bass doubles: the guitar when it plays chords, else the keys when they do, else the
 *  guitar's pattern as it is set (so the line never falls silent because both are playing runs). */
export const compPart = (P: ProgState): BandPart => PARTS.map(p => p[0]).find(p => P.parts[p].role === 'chords') || 'guitar';
/** When the chord players hit a chord lasting B beats, in beats from its start. */
function compHits(P: ProgState, it: ProgItem, B: number): { at: number; len: number }[] {
  const part = compPart(P),
    cfg = P.parts[part];
  return cfg.comp === 'custom' ? patternEvents(it.rh && it.rh[part], B) : compEvents(cfg.comp, B);
}
/** When the bass drum hits inside a chord that starts `start` beats into the progression and lasts B beats, in beats from
 *  the chord's start. With no groove, or one with no bass drum, beats 1 and 3 of each bar. */
export function kickHits(g: Groove | null | undefined, start: number, B: number): number[] {
  const tr = g && g.tracks.kick && g.tracks.kick.some(v => v > 0) ? g.tracks.kick : null,
    spb = g && g.steps === 12 ? 3 : 4,
    beats = tr ? tr.flatMap((v, s) => (v && s < 4 * spb ? [s / spb] : [])) : [0, 2],
    out: number[] = [];
  for (let bar = Math.floor(start / 4 + 1e-6) * 4; bar < start + B - 1e-6; bar += 4)
    beats.forEach(b => {
      const at = bar + b - start;
      if (at > -1e-6 && at < B - 1e-6) out.push(Math.max(0, at));
    });
  return out;
}
/** The bass line under one chord. Times are in beats from the chord's start. */
export function bassEvents(P: ProgState, it: ProgItem, next: ProgItem | undefined, B: number, w: BassWith = {}): PlanBass[] {
  const r = bassRoot(T.pc(chordRoot(P.key, it))),
    p = T.CH[it.q].pcset,
    has = (s: number) => p.includes(s);
  const third = has(4) ? 4 : has(3) ? 3 : has(5) ? 5 : has(2) ? 2 : 7;
  const fifth = has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7;
  const sev = has(10) ? 10 : has(11) ? 11 : has(9) ? 9 : 12;
  const nr = next ? bassRoot(T.pc(chordRoot(P.key, next))) : r;
  const low5 = r + fifth - 12 >= 23 ? r + fifth - 12 : r + fifth;
  const ev: PlanBass[] = [],
    E = (at: number, m: number, len: number) => {
      if (at < B - 1e-6) ev.push({ at, m, len: Math.min(len, B - at) });
    };
  const each = (step: number, f: (x: number, k: number) => void) => {
    for (let x = 0, k = 0; x < B - 1e-6; x += step, k++) f(x, k);
  };
  switch (P.bass) {
    case 'root':
      E(0, r, B);
      break;
    case 'quarters':
      each(1, x => E(x, r, 0.9));
      break;
    case 'rootfifth':
      if (B < 2) E(0, r, B);
      else each(2, (x, k) => E(x, k % 2 ? low5 : r, 1.85));
      break;
    case 'walking':
      each(1, (x, k) => {
        if (B > 1 && k === Math.ceil(B) - 1)
          E(x, nr === r ? r + fifth : nr > r ? nr - 1 : nr + 1, 0.9); // chromatic approach
        else E(x, r + [0, third, fifth, sev][k % 4], 0.9);
      });
      break;
    case 'eighths':
      each(0.5, x => E(x, r, 0.42));
      break;
    case 'octaves':
      each(0.5, (x, k) => E(x, k % 2 ? r + 12 : r, 0.4));
      break;
    case 'arp':
      each(0.5, (x, k) => E(x, r + [0, third, fifth, 12, fifth, third][k % 6], 0.45));
      break;
    case 'bossa':
      each(2, x => {
        E(x, r, 1.4);
        E(x + 1.5, low5, 0.45);
      });
      break;
    case 'funk':
      each(4, x =>
        [0, 3, 6, 8, 10, 14].forEach(j =>
          E(x + j / 4, j === 6 || j === 14 ? r + 12 : j === 10 ? r + sev - 12 + (sev === 12 ? 12 : 0) : r, 0.22)
        )
      );
      break;
    case 'reggae':
      each(4, x => {
        E(x + 0.5, r, 0.4);
        E(x + 1, r + third, 0.4);
        E(x + 2.5, r + fifth, 0.4);
        E(x + 3, low5 + 12 > r + 12 ? r : low5 + 12, 0.8);
      });
      break;
    case 'halves':
      each(2, x => E(x, r, 1.85));
      break;
    case 'pedal': {
      // the key note under every chord: the harmony moves above a bass that does not
      const kr = bassRoot(T.pc(P.key));
      each(0.5, x => E(x, kr, 0.42));
      break;
    }
    case 'push':
      // three + three + two eighths
      each(4, x => {
        E(x, r, 1.4);
        E(x + 1.5, r, 1.4);
        E(x + 3, low5, 0.9);
      });
      break;
    case 'boogie':
      // up the chord to the sixth and flat seventh and back, in eighths over two bars
      each(0.5, (x, k) => E(x, r + [0, third, fifth, 9, 10, 9, fifth, third][k % 8], 0.45));
      break;
    case 'gallop':
      // an eighth and two sixteenths on every beat
      each(1, x => {
        E(x, r, 0.45);
        E(x + 0.5, r, 0.2);
        E(x + 0.75, r, 0.2);
      });
      break;
    case 'tumbao':
      // the "and" of two on the fifth, then four on the root: the next chord's root when the chord is about to change
      each(4, x => {
        if (x === 0) E(x, r, 0.9);
        E(x + 1.5, r + fifth, 1.4);
        E(x + 3, x + 4 >= B - 1e-6 ? nr : r, 0.9);
      });
      break;
    case 'comp':
    case 'kick': {
      // the root on every hit of the chord players, or of the bass drum: each note rings to the next hit, or as long as
      // the strum it doubles when that is shorter. A chord with no hit in it still gets its root, on its first beat.
      const hits = P.bass === 'comp' ? compHits(P, it, B) : kickHits(w.groove, w.start || 0, B).map(at => ({ at, len: B }));
      if (!hits.length) E(0, r, B);
      hits.forEach((h, k) => E(h.at, r, Math.min(h.len, ((k + 1 < hits.length ? hits[k + 1].at : B) - h.at) * 0.92)));
      break;
    }
  }
  return ev;
}
// Which scale to run over a chord when it does not fit the key: by chord type
const QSCALE: Record<string, string> = {
  maj: 'ionian',
  maj7: 'ionian',
  6: 'ionian',
  add9: 'ionian',
  69: 'ionian',
  maj9: 'ionian',
  maj7s11: 'lydian',
  maj7s5: 'wholetone',
  min: 'dorian',
  m7: 'dorian',
  m6: 'dorian',
  m9: 'dorian',
  m11: 'dorian',
  madd9: 'aeolian',
  mmaj7: 'melmin',
  7: 'mixolydian',
  9: 'mixolydian',
  11: 'mixolydian',
  13: 'mixolydian',
  '7sus4': 'mixolydian',
  sus2: 'ionian',
  sus4: 'mixolydian',
  '7b9': 'phrygdom',
  '7s9': 'altered',
  aug7: 'wholetone',
  aug: 'wholetone',
  m7b5: 'locrian',
  dim: 'locrian',
  dim7: 'dimwh',
  5: 'minpent'
};
/** The scale to run over a chord: the key's own mode on that degree if the chord fits the key, else one chosen by chord type. */
export function chordScale(P: ProgState, it: ProgItem, minorV = false): { root: NoteName; id: string } {
  const root = chordRoot(P.key, it),
    rpc = T.pc(root),
    ks = T.SC[keyScale(P.mode)],
    kpc = T.pc(P.key);
  const keyPcs = new Set(ks.semis.map(s => (kpc + s) % 12));
  if (T.CH[it.q].pcset.every(x => keyPcs.has((x + rpc) % 12))) {
    const rel = [...keyPcs]
      .map(p => (p - rpc + 12) % 12)
      .sort((a, b) => a - b)
      .join(',');
    const m = T.SCALES.find(
      s =>
        s.semis
          .slice()
          .sort((a, b) => a - b)
          .join(',') === rel
    );
    if (m) return { root, id: m.id };
  }
  // the V chord of a minor key: the fifth mode of the harmonic minor (for a plain major triad too, when asked)
  if ((T.isDom(it.q) || (minorV && it.q === 'maj')) && !MAJORLIKE.includes(P.mode) && (rpc - kpc + 12) % 12 === 7)
    return { root, id: 'phrygdom' };
  return { root, id: QSCALE[it.q] || 'ionian' };
}
/** The notes to show and run over chord i, in a fret window around that chord's shape.
 *  show: laid out for the instrument on screen; otherwise in the register the part actually plays. */
export function leadFor(c: ProgCtx, i: number, part: BandPart = runPart(c) || 'guitar', show = true): Lead {
  const P = c.prog,
    it = P.items[i],
    v = progVoicings(c)[i] as Voicing | null | undefined,
    croot = chordRoot(P.key, it),
    crpc = T.pc(croot),
    kind = P.parts[part].lead;
  const playNeck = part === 'guitar' && c.inst === 'guitar',
    onNeck = show ? c.inst !== 'keys' : playNeck;
  const reg = show && c.inst === 'keys' ? 'keys' : part;
  const exact = !show || (onNeck ? playNeck : reg === part);
  let root: NoteName, ivs: Interval[], name: string;
  if (kind === 'arp') {
    root = croot;
    ivs = T.CH[it.q].iv;
    name = T.chordName(croot, it.q) + ' arpeggio';
  } else if (kind === 'scale') {
    const cs = chordScale(P, it, !!c.minorV);
    root = cs.root;
    ivs = T.SC[cs.id].iv;
    name = T.pretty(root) + ' ' + T.SC[cs.id].name;
  } else {
    root = P.key;
    ivs = T.SC[keyScale(P.mode)].iv;
    name = T.pretty(P.key) + ' ' + T.SC[keyScale(P.mode)].name;
  }
  const rpc = T.pc(root),
    pcs = new Set(ivs.map(iv => (rpc + T.semi(iv)) % 12)),
    cells: Cell[] = [];
  let midis: Midi[], where: string;
  if (!onNeck) {
    let b = (reg === 'keys' ? 60 : 52) + crpc;
    if (b > (reg === 'keys' ? 66 : 58)) b -= 12;
    midis = [];
    for (let m = b; m <= b + 12; m++) if (pcs.has(m % 12)) midis.push(m);
    where = 'one octave from ' + T.pretty(croot);
  } else {
    const t = c.tuning,
      lo = v ? (v.pos === 0 ? 0 : Math.max(0, v.minF - 1)) : 0,
      hi = Math.min(c.frets, lo + 4);
    t.midi.forEach((m, s) => {
      for (let f = lo; f <= hi; f++) if (pcs.has((m + f) % 12)) cells.push([s, f]);
    });
    const all = [...new Set(cells.map(([s, f]) => t.midi[s] + f))].sort((a, b) => a - b);
    let st = all.findIndex(m => m % 12 === crpc);
    if (st < 0) st = 0;
    const top = all.findIndex((m, j) => j > st && m === all[st] + 12);
    midis = all.slice(st, top > 0 ? top + 1 : all.length);
    if (midis.length < 3) midis = all;
    where = lo === 0 ? 'open position' : `frets ${lo}–${hi}`;
  }
  return { root, ivs, pcs, name, cells, midis, where, kind, part, exact };
}
/** The order a run plays its notes in. ms: the notes, low to high. seed keeps Random steady for one chord. */
export function leadSeq(ms: Midi[], p = 'updown', seed = 0): Midi[] {
  const n = ms.length;
  if (n < 2) return ms;
  const o: Midi[] = [],
    up = ms,
    dn = ms.slice().reverse();
  switch (p) {
    case 'up':
      return up;
    case 'down':
      return dn;
    case 'downup':
      return dn.concat(up.slice(1, -1));
    case 'thirds':
      for (let j = 0; j + 2 < n; j++) o.push(ms[j], ms[j + 2]);
      return o.length ? o : ms;
    case 'groups3':
    case 'groups4': {
      const g = p === 'groups3' ? 3 : 4;
      if (n < g) return ms;
      for (let j = 0; j + g <= n; j++) o.push(...ms.slice(j, j + g));
      return o;
    }
    case 'pedal':
      for (let j = 1; j < n; j++) o.push(ms[0], ms[j]);
      return o;
    case 'alberti':
      return n < 3 ? ms : [ms[0], ms[2], ms[1], ms[2]];
    case 'leap':
      return [ms[0]].concat(dn.slice(0, -1));
    case 'fourths':
    case 'sixths': {
      const gap = p === 'fourths' ? 3 : 5;
      for (let j = 0; j + gap < n; j++) o.push(ms[j], ms[j + gap]);
      return o.length ? o : ms;
    }
    case 'random': {
      // a fixed shuffle per chord, starting on the root
      let x = ((seed + 1) * 2654435761) % 4294967296;
      const rnd = () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
      const rest = ms.slice(1);
      for (let j = rest.length - 1; j > 0; j--) {
        const k = Math.floor(rnd() * (j + 1));
        [rest[j], rest[k]] = [rest[k], rest[j]];
      }
      return [ms[0]].concat(rest);
    }
    default:
      return ms.concat(ms.slice(1, -1).reverse());
  }
}
/** The numbers typed for a Custom pattern: 1 to 22, at most 32 of them. */
export const parseCustom = (s: string | null | undefined): number[] =>
  String(s || '')
    .split(/[\s,\-–]+/)
    .map(x => parseInt(x, 10))
    .filter(x => x >= 1 && x <= 22)
    .slice(0, 32);
/** A Custom pattern as notes: numbers counted up from the chord's root. Arpeggios count by chord degree (1 3 5 7, 8 = the octave),
 *  scales by scale step (1 = root, 2 = the next note …, 8 = the octave on a 7-note scale). */
export function customSeq(P: ProgState, L: Lead, ms: Midi[], str: string): Midi[] {
  const nums = parseCustom(str);
  if (!nums.length || !ms.length) return [];
  const crpc = T.pc(chordRoot(P.key, P.items[L.ci as number])),
    base0 = ms.find(m => m % 12 === crpc),
    base = base0 != null ? base0 : ms[0] - ((((ms[0] - crpc) % 12) + 12) % 12);
  if (L.kind === 'arp') {
    const bydeg: Record<number, number> = {};
    L.ivs.forEach(iv => {
      const d = ((T.deg(iv) - 1) % 7) + 1;
      if (bydeg[d] == null) bydeg[d] = T.semi(iv) % 12;
    });
    return nums
      .map(n => {
        const d = ((n - 1) % 7) + 1,
          s = bydeg[d];
        return s == null ? null : base + s + 12 * Math.floor((n - 1) / 7);
      })
      .filter((m): m is number => m != null);
  }
  const oct = [...new Set([...L.pcs].map(p => (p - crpc + 12) % 12))].sort((a, b) => a - b),
    k = oct.length;
  return nums.map(n => base + oct[(n - 1) % k] + 12 * Math.floor((n - 1) / k));
}
/** The line under the Custom pattern box: what the typed numbers will play. */
export function customNote(cfg: PartPlan): string {
  const nums = parseCustom(cfg.lcustom);
  const how =
    cfg.lead === 'arp'
      ? 'chord degrees from each chord’s root: 1 3 5 7, 8 for the octave, 9 or 10 above it. A degree the chord lacks (a 7 over a triad) is skipped.'
      : 'scale steps from each chord’s root: 1 is the root, 2 the next note up, and so on; 8 is the octave on a seven-note scale.';
  return nums.length
    ? `Plays ${nums.join(' · ')}, then repeats. Numbers are ${how}`
    : `Type note numbers separated by spaces. They are ${how}`;
}
/** The run a part plays over chord ci, in playing order. */
export function runSeqFor(c: ProgCtx, ci: number, part: BandPart): Midi[] {
  const cfg = c.prog.parts[part],
    L = leadFor(c, ci, part, false);
  L.ci = ci;
  return cfg.lpat === 'custom' ? customSeq(c.prog, L, L.midis, cfg.lcustom) : leadSeq(L.midis, cfg.lpat, ci);
}
/** The twelve chromatic degrees, for labelling bass notes outside the chord. */
export const CHROM: Interval[] = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
/** The bass line under chord i, laid out on the instrument on screen (moved up an octave if it sits below its range). */
export function bassFor(c: ProgCtx, i: number): BassShown | null {
  const P = c.prog,
    it = P.items[i];
  if (!it || P.bass === 'off') return null;
  const ev = bassEvents(P, it, P.items[(i + 1) % P.items.length], it.b, { start: chordBeats(P.items)[i], groove: c.groove });
  if (!ev.length) return null;
  const keysOn = c.inst === 'keys',
    t = c.tuning,
    lo = keysOn ? 36 : t.midi[0];
  let sh = 0;
  while (Math.min(...ev.map(e => e.m)) + sh < lo) sh += 12;
  const midis = [...new Set(ev.map(e => e.m + sh))],
    order = new Map<Midi, number>();
  ev.forEach(e => {
    if (!order.has(e.m + sh)) order.set(e.m + sh, order.size + 1);
  });
  let cells: Cell[] = [];
  if (!keysOn) {
    const cand = (m: Midi): Cell[] => t.midi.map((o, s): Cell => [s, m - o]).filter(([, f]) => f >= 0 && f <= c.frets);
    const first = cand(ev[0].m + sh),
      a = first.length ? first[0][1] : 0; // the root on the lowest string it fits
    const cost = (f: number) => Math.abs(f - a - 1) + (f < a - 1 ? (a - 1 - f) * 2 : f > a + 4 ? (f - a - 4) * 2 : 0); // stay in a hand position over the root
    cells = midis.map(m => cand(m).sort((x, y) => cost(x[1]) - cost(y[1]) || x[0] - y[0])[0]).filter(Boolean);
  }
  const fr = cells.map(x => x[1]);
  return {
    midis,
    cells,
    sh,
    order,
    name: (BASSLINES.find(b => b[0] === P.bass) || ['', ''])[1],
    where: keysOn
      ? sh
        ? 'an octave up on the keys'
        : 'at pitch'
      : fr.length
        ? (c.inst === 'bass' ? '' : sh ? 'an octave up · ' : '') + `frets ${Math.min(...fr)}–${Math.max(...fr)}`
        : ''
  };
}

/* ---------------- The plan: every note of the backing ---------------- */
/** The chord a part plays: the progression's own shape when it is the instrument on screen, else a stock voicing in its register. */
export function partChord(c: ProgCtx, part: BandPart, ci: number, pv: (AnyVoicing | null | undefined)[] = progVoicings(c)): Midi[] {
  const it = c.prog.items[ci],
    pc = T.pc(chordRoot(c.prog.key, it));
  if (c.inst === part && pv[ci]) return vMidis(pv[ci]);
  if (part === 'guitar' && it.vo) {
    // your chosen guitar shape, even while another instrument is on screen
    const tid = c.guitarTuning,
      f = it.vo['guitar:' + tid],
      tu = T.TUNINGS.guitar.find(t => t.id === tid);
    if (f && tu) {
      const ms = f
        .split(',')
        .map(Number)
        .map((x, s) => (x < 0 ? null : tu.midi[s] + x))
        .filter((x): x is number => x != null);
      if (ms.length) return ms.sort((a, b) => a - b);
    }
  }
  let ms = vMidis(T.keyVoicings(pc, it.q)[0]).sort((a, b) => a - b);
  if (part === 'guitar') {
    while (ms[0] >= 59) ms = ms.map(m => m - 12);
    const low = ms[0];
    ms = [40 + ((pc - 4 + 12) % 12)].concat(ms.filter(m => m % 12 !== pc || m > low));
  }
  return ms;
}
/** Every note of the backing, chord by chord: the bass line, and what guitar and keys play. Times are in beats from each chord's start. */
export function buildPlan(c: ProgCtx): ProgPlan[] {
  const P = c.prog,
    n = P.items.length,
    pv = progVoicings(c),
    at = chordBeats(P.items);
  return P.items.map((it, ci) => {
    const bass = P.bass === 'off' ? [] : bassEvents(P, it, P.items[(ci + 1) % n], it.b, { start: at[ci], groove: c.groove }),
      notes: ProgNote[] = [];
    PARTS.forEach(([part]) => {
      const cfg = P.parts[part];
      if (cfg.role === 'chords') {
        const ms = partChord(c, part, ci, pv);
        if (!ms.length) return;
        (cfg.comp === 'custom' ? patternEvents(it.rh && it.rh[part], it.b, part === 'guitar') : compEvents(cfg.comp, it.b)).forEach(e =>
          notes.push({
            at: e.at,
            len: e.len,
            vel: e.vel,
            part,
            ms: e.pick != null ? [ms[Math.min(e.pick, ms.length - 1)]] : e.up ? ms.slice(-3).reverse() : ms,
            strum: e.pick != null ? 0 : null
          })
        );
      } else if (cfg.role === 'run') {
        const seq = runSeqFor(c, ci, part),
          r = +cfg.lrate;
        if (seq.length)
          for (let k = 0; k / r < it.b - 1e-6; k++)
            notes.push({ at: k / r, len: (1 / r) * 1.2, vel: 0.62, part, ms: [seq[k % seq.length]], strum: 0, run: true });
      }
    });
    return { bass, notes };
  });
}
