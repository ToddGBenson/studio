/* Studio — the Reading page: a reference for reading music (notes on the staff, key signatures, rhythm, tab beside the
   staff, charts and signs) and a trainer with three drills, both tied to the instrument, tuning and session key in use;
   and the circle of fifths, which the page shows and the session strip's key opens as a pop-over.
   Everything here is worked out as plain data for the components to draw. No DOM, no audio. */
import { T, type Cell, type Midi, type NoteName } from './theory';
import {
  KEYMODES,
  READ_TOPICS,
  READ_SHOWS,
  READ_PATS,
  READ_NUMS,
  READ_DRILLS,
  READ_CLEFS,
  READ_RANGES,
  READ_ACCS,
  READ_SIGNS,
  type ReadPat
} from './data';
import type { AppState } from './state';
import type { Dot, OverlayItem } from './draw/geometry';
import type {
  CircleProps,
  CircleSector,
  Control,
  HeadProps,
  KeyPopProps,
  Opt,
  ReadBlock,
  ReadQuiz,
  ReadSpot,
  ReadTopProps,
  ReadUnderProps,
  Rich,
  RootsProps
} from './ui/types';
import * as SH from './shapes';
import * as N from './notation';

/* ---------------- What a visit holds (not saved) ---------------- */
/** A question of the trainer. cfg: the settings it was made for (a change of settings makes a new one). */
export interface Question {
  cfg: string;
  drill: string;
  /** the sounding pitch asked for (note drills), or the signature (key drill) */
  m: Midi;
  fifths: number;
  /** the staff the note is written on */
  clef: N.Clef;
  /** its slow-spot name */
  id: string;
}
export interface Answer {
  ok: boolean;
  /** the name or key given, or the place tapped ("2:3", "k:60") */
  given: string;
  m: Midi | null;
}
export interface ReadSession {
  /** the note on show in Notes on the staff (sounding), and the note picked in Tab and staff */
  pick: Midi | null;
  tabsel: number;
  q: Question | null;
  ans: Answer | null;
  /** this session's count: right, asked, and right in a row */
  right: number;
  total: number;
  streak: number;
  /** when the question was put (ms), and its slow-spot name, so the next one differs */
  t0: number;
  last: string;
}
export const newRead = (): ReadSession => ({ pick: null, tabsel: 0, q: null, ans: null, right: 0, total: 0, streak: 0, t0: 0, last: '' });
/** What the page knows that the settings do not: the width to draw in, and what is playing. */
export interface ReadEnv {
  w: number;
  /** the sixteenth the rhythm example is on (−1: not playing) */
  step: number;
  /** the session chord sounding (−1: none) */
  idx: number;
}

/* ---------------- Small helpers ---------------- */
const mod = (x: number, n: number): number => ((x % n) + n) % n;
const opts = (list: string[][]): Opt[] => list.map((x): Opt => [x[0], x[1]]);
/** "a *b* c" → a line with b in bold. */
export const rich = (s: string): Rich => s.split('*').map((x, i) => (i % 2 ? { b: x } : x));
const modeLabel = (m: string): string => (KEYMODES.find(k => k[0] === m) || KEYMODES[0])[1].toLowerCase();
export const keyName = (K: N.Key): string => `${T.pretty(K.tonic)} ${modeLabel(K.mode)}`;
const INST_NAME: Record<string, string> = { guitar: 'Guitar', bass: 'Bass', keys: 'Keys' };
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;
/** The session's key as the staff writes it. */
export const sessionKey = (S: AppState): N.Key => N.keyOf(S.prog.key, S.prog.mode);
/** The topic on show: keys have no tab, so Tab and staff falls back to Notes on the staff. */
export const topicOf = (S: AppState): string => (S.read.topic === 'tab' && S.inst === 'keys' ? 'notes' : S.read.topic);
export const quizOn = (S: AppState): boolean => S.read.mode === 'quiz';
/** The lowest and highest key the keyboard draws. */
export const KEYS_LO = 36,
  KEYS_HI = 83;

/* ---------------- The neck ---------------- */
export interface NeckInfo {
  tun: Midi[];
  frets: number;
  /** what each string is called in a sentence: "low E", "A" … */
  names: string[];
}
export function neckOf(S: AppState): NeckInfo | null {
  if (S.inst === 'keys') return null;
  const t = SH.tuningOf(S),
    raw = t.notes.map(n => T.pretty(n.replace(/-?\d+$/, '')));
  const names = raw.map((n, i) => {
    const same = raw.map((x, j) => (x === n ? j : -1)).filter(j => j >= 0);
    return same.length < 2 ? n : i === same[0] ? 'low ' + n : i === same[same.length - 1] ? 'high ' + n : n;
  });
  return { tun: t.midi, frets: S.frets, names };
}
/** The hand positions this neck has, and the one chosen (null: the whole neck). */
export const positions = (S: AppState): N.HandPos[] => (S.inst === 'keys' ? [] : N.handPositions(S.frets));
export const position = (S: AppState): N.HandPos | null => positions(S).find(p => p.id === S.read.pos) || null;
const whereText = (nk: NeckInfo, c: Cell): string => `${nk.names[c[0]]} string ${c[1] === 0 ? 'open' : 'fret ' + c[1]}`;
const cellKey = (c: Cell): string => c[0] + ':' + c[1];
/** The sounding pitches the instrument has, lowest first; on a neck, those the hand position reaches. */
export function range(S: AppState, pos: N.HandPos | null): Midi[] {
  const nk = neckOf(S),
    out: Midi[] = [];
  if (!nk) {
    for (let m = KEYS_LO; m <= KEYS_HI; m++) out.push(m);
    return out;
  }
  for (let m = Math.min(...nk.tun); m <= Math.max(...nk.tun) + nk.frets; m++)
    if (N.places(m, nk.tun, nk.frets).some(c => N.inPos(c, pos))) out.push(m);
  return out;
}
/** A sounding pitch as this instrument writes it in a key: the written note, its staff and its place on it. */
export function writeNote(S: AppState, m: Midi, K: N.Key, clef?: N.Clef): { p: N.Pitch; clef: N.Clef; pos: number } {
  const kind = N.staffKind(S.inst),
    p = N.spellIn(m + N.writtenShift(S.inst), K),
    c = clef || (kind === 'grand' ? N.grandClef(N.midiOf(p)) : kind);
  return { p, clef: c, pos: N.staffPos(p, c) };
}

/* ---------------- The row of dropdowns above the title ---------------- */
type RowSelect = RootsProps['selects'][number];
const sel = (field: string, id: string, action: string, value: string, options: Opt[]): RowSelect => ({
  field,
  id,
  action,
  value,
  options,
  label: field
});
const posSelect = (S: AppState): RowSelect =>
  sel(
    'Position',
    'rdpos',
    'rpos',
    position(S) ? S.read.pos : 'all',
    ([['all', 'Whole neck']] as Opt[]).concat(positions(S).map((p): Opt => [p.id, p.label]))
  );
/** Learn or Practise, then the topic or the drill, then that page's own choices. */
export function roots(S: AppState): RootsProps {
  const R = S.read,
    quiz = quizOn(S),
    fretted = S.inst !== 'keys',
    selects: RowSelect[] = [],
    toggles: RootsProps['toggles'] = [];
  if (quiz) {
    selects.push(sel('Drill', 'rddrill', 'rdrill', R.drill, opts(READ_DRILLS)));
    if (R.drill !== 'key') {
      if (!fretted) selects.push(sel('Hand', 'rdclef', 'rclef', R.clef, opts(READ_CLEFS)));
      selects.push(sel('Range', 'rdrange', 'rrange', R.range, opts(READ_RANGES)));
      selects.push(sel('Sharps and flats', 'rdacc', 'racc', R.acc, opts(READ_ACCS)));
      if (fretted) selects.push(posSelect(S));
    }
  } else {
    const topic = topicOf(S);
    selects.push(sel('Topic', 'rdtopic', 'rtopic', topic, opts(READ_TOPICS.filter(t => fretted || t[0] !== 'tab'))));
    if (topic === 'notes') {
      selects.push(sel('Show', 'rdshow', 'rshow', showOf(S), opts(READ_SHOWS.filter(x => fretted || x[0] !== 'open'))));
      if (fretted) selects.push(posSelect(S));
      toggles.push({ action: 'rnames', label: 'Note names', on: R.names });
    } else if (topic === 'rhythm') {
      selects.push(
        sel(
          'Pattern',
          'rdpat',
          'rpat2',
          R.pat,
          READ_PATS.map((p): Opt => [p.id, p.name])
        )
      );
      toggles.push({ action: 'rcount', label: 'Counting', on: R.count });
    } else if (topic === 'tab') selects.push(posSelect(S));
    else if (topic === 'chart') selects.push(sel('Chords as', 'rdnums', 'rnums', R.nums, opts(READ_NUMS)));
  }
  return {
    show: true,
    label: '',
    roots: [],
    formula: [],
    selects,
    toggles,
    modes: {
      label: 'Notation',
      items: [
        { action: 'rmode', value: 'learn', label: 'Learn', on: !quiz },
        { action: 'rmode', value: 'quiz', label: 'Practise', on: quiz }
      ]
    }
  };
}
const showOf = (S: AppState): string => (S.inst === 'keys' && S.read.show === 'open' ? 'key' : S.read.show);

/* ---------------- Learn: Notes on the staff ---------------- */
/** The notes the staff lists, as sounding pitches: the key's notes the instrument (or the position) has, filtered. */
export function noteList(S: AppState, K: N.Key): Midi[] {
  const nk = neckOf(S),
    show = showOf(S);
  return range(S, position(S)).filter(m => {
    if (show === 'open') return !!nk && nk.tun.includes(m);
    if (!K.scale.has(mod(m, 12))) return false;
    return show !== 'ledger' || N.ledgerLines(writeNote(S, m, K).pos).length > 0;
  });
}
/** The note on show: the one picked, or the top open string (middle C on keys) to start with. */
export function pickOf(S: AppState, R: ReadSession): Midi {
  const all = range(S, null);
  if (R.pick != null && all.includes(R.pick)) return R.pick;
  const nk = neckOf(S),
    pos = position(S),
    inP = range(S, pos),
    first = nk ? nk.tun[nk.tun.length - 1] : 60;
  return inP.includes(first) ? first : inP[Math.floor(inP.length / 2)];
}
const LINES: Record<string, string> = {
  treble: 'Lines from the bottom: *E G B D F*. Spaces: *F A C E*.',
  bass: 'Lines from the bottom: *G B D F A*. Spaces: *A C E G*.',
  grand: 'Treble lines *E G B D F*, bass lines *G B D F A*; middle C joins the two staves.'
};
/** How many notes fit on one line of a staff this wide. */
const perLineOf = (w: number, lead: number): number => Math.max(5, Math.floor((w - lead - 20) / (w < 560 ? 30 : 38)));
function notesTop(S: AppState, R: ReadSession, env: ReadEnv): ReadTopProps {
  const K = sessionKey(S),
    kind = N.staffKind(S.inst),
    nk = neckOf(S),
    pos = position(S),
    pick = pickOf(S, R),
    list = noteList(S, K);
  if (!list.includes(pick)) {
    list.push(pick);
    list.sort((a, b) => a - b);
  }
  const lead = (4.2 + Math.min(7, Math.abs(K.fifths)) * 1.05) * 11 + 12,
    cap = perLineOf(env.w, lead),
    chunks: Midi[][] = [];
  for (let i = 0; i < list.length; i += cap) chunks.push(list.slice(i, i + cap));
  const bars = chunks.map(ch =>
    ch.map((m): N.Ev => {
      const w = writeNote(S, m, K),
        h: N.Head[] = [{ p: w.p }];
      // middle C belongs to both staves of the grand staff: it is drawn on each
      if (kind === 'grand' && N.midiOf(w.p) - w.p.a === 60) h.push({ p: w.p, clef: 'bass', ghost: true });
      return {
        h,
        d: 1,
        lab: S.read.names ? N.prettyOf(w.p) : undefined,
        c: m === pick ? 'hl' : undefined,
        v: String(m),
        say: `${N.prettyOf(w.p)}${w.p.o}, ${N.posName(w.pos)}`
      };
    })
  );
  const P = writeNote(S, pick, K),
    name = N.prettyOf(P.p);
  const ctx: Rich = [
    { b: name },
    `: ${
      kind === 'grand'
        ? N.posName(P.pos)
            .replace('the staff', 'the ' + P.clef + ' staff')
            .replace(/^(\w+ (?:line|space))/, '$1 of the ' + P.clef + ' staff')
        : N.posName(P.pos)
    }. `
  ];
  if (P.p.a !== 0 && K.acc[P.p.l] === P.p.a)
    ctx.push(`The ${P.p.a > 0 ? 'sharp' : 'flat'} comes from the key signature, so the note itself carries no sign. `);
  else if (P.p.a !== K.acc[P.p.l])
    ctx.push(`${keyName(K)} does not have this note, so it carries its own ${P.p.a > 0 ? 'sharp' : P.p.a < 0 ? 'flat' : 'natural'} sign. `);
  if (!nk)
    ctx.push(
      N.midiOf(P.p) - P.p.a === 60
        ? 'Middle C sits on its own ledger line between the two staves: one line below the treble staff, one line above the bass staff. It is the same key.'
        : 'One key on the keyboard.'
    );
  else {
    const pl = N.places(pick, nk.tun, nk.frets),
      inP = pl.filter(c => N.inPos(c, pos)),
      out = pl.filter(c => !N.inPos(c, pos));
    ctx.push(`${INST_NAME[S.inst]} sounds an octave lower than written. `);
    if (!pos) ctx.push('It can be played in ', { b: plural(pl.length, 'place') }, `: ${pl.map(c => whereText(nk, c)).join(', ')}.`);
    else {
      const pn = pos.label.split(' · ')[0].toLowerCase();
      if (inP.length) ctx.push(`In ${pn}: `, { b: inP.map(c => whereText(nk, c)).join(', ') }, '.');
      else ctx.push(`It is out of reach in ${pn}.`);
      if (out.length) ctx.push(` Elsewhere (faint): ${out.map(c => whereText(nk, c)).join(', ')}.`);
    }
  }
  const score = N.score({
    w: env.w - 18,
    sp: 11,
    staff: kind,
    key: K,
    bars,
    perLine: 1,
    stemless: true,
    nobar: true,
    len: chunks.length === 1 ? Math.max(list.length, Math.round(cap * 0.7)) : cap,
    action: 'rpick',
    oct8: S.inst === 'guitar',
    aria: `The notes of ${keyName(K)} across the ${S.inst === 'keys' ? 'keyboard' : S.inst + ' neck'}`
  });
  const hint = `Tap a note on the staff, or any ${nk ? 'fret' : 'key'} below. ${LINES[kind]}${
    S.inst === 'guitar'
      ? ' The small 8 under the clef says the guitar sounds an octave lower.'
      : S.inst === 'bass'
        ? ' Bass guitar is written an octave above its sound, like the guitar; its clef carries no 8.'
        : ''
  }`;
  return {
    active: true,
    ctx,
    blocks: [
      { t: 'score', score },
      { t: 'sub', text: rich(hint) }
    ],
    quiz: null
  };
}
/** Dots for one pitch: every place it can be played (those outside the hand position faint), and the same name an octave away. */
function pitchDots(S: AppState, m: Midi, lab: string, look: string, octaves: boolean): Map<string | number, Dot> {
  const nk = neckOf(S),
    pos = position(S),
    dots = new Map<string | number, Dot>();
  if (!nk) {
    if (octaves)
      [-24, -12, 12, 24].forEach(d => {
        if (m + d >= KEYS_LO && m + d <= KEYS_HI) dots.set(m + d, { st: 'ghost', k: 'k7', lab, cls: 'rd-oct' });
      });
    dots.set(m, { st: 'on', k: 'k1', lab, cls: look });
    return dots;
  }
  if (octaves && !pos)
    [-24, -12, 12, 24].forEach(d =>
      N.places(m + d, nk.tun, nk.frets).forEach(c => dots.set(cellKey(c), { st: 'ghost', k: 'k7', lab, cls: 'rd-oct' }))
    );
  N.places(m, nk.tun, nk.frets).forEach(c => dots.set(cellKey(c), { st: 'on', k: 'k1', lab, cls: N.inPos(c, pos) ? look : 'rd-far' }));
  return dots;
}
/** The frets of the chosen hand position, as a band under the dots. */
const posBand = (S: AppState): OverlayItem[] => {
  const p = position(S);
  return p ? [{ band: [p.lo, p.hi], cur: true }] : [];
};

/* ---------------- Learn: Key signatures ---------------- */
/** The key the Key signatures topic is looking at: the session's, or one tapped on the circle. */
export function lookKey(S: AppState): N.Key {
  const m = /^([Mm]):(-?[0-7])$/.exec(S.read.ksig);
  if (!m) return sessionKey(S);
  return m[1] === 'M' ? N.keyOf(N.majorOf(+m[2]), 'major') : N.keyOf(N.minorOf(+m[2]), 'aeolian');
}
/** The words about a signature: what it holds, the order its signs come in, how to name the key from it, its relatives. */
export function sigFacts(K: N.Key): { ctx: Rich; rule: Rich } {
  const f = K.fifths,
    n = Math.min(7, Math.abs(f)),
    sharp = f > 0,
    changed = N.sigNames(f).map(T.pretty),
    maj = T.pretty(N.majorOf(f)),
    min = T.pretty(N.minorOf(f)),
    name = keyName(K),
    isMaj = K.mode === 'major',
    isMin = K.mode === 'aeolian';
  const word = sharp ? 'sharp' : 'flat';
  const ctx: Rich =
    n === 0
      ? [{ b: name }, ' has no sharps or flats: the staff is written as it stands.']
      : [
          { b: name },
          ` has ${plural(n, word)}: `,
          { b: changed.join(' ') },
          `. Every ${changed.map(x => x[0]).join(', ')} on the staff is played a semitone ${sharp ? 'higher' : 'lower'}, without a sign next to the note.`
        ];
  if (K.renamed) ctx.push(' (This key is written under its simpler name: the other spelling would need more than seven signs.)');
  if (K.mode === 'harmmin') ctx.push(' The raised seventh of the harmonic minor is not in the signature: it gets its own sign each time.');
  else if (!isMaj && !isMin) ctx.push(` A mode borrows the signature of the major key with the same notes: here ${maj} major.`);
  const order = sharp ? 'F C G D A E B' : 'B E A D G C F';
  let r =
    n === 0
      ? 'Sharps arrive in the order *F C G D A E B*, flats in the order *B E A D G C F*: each new key keeps the signs of the one before. '
      : `Order of ${word}s: *${order.split(' ').slice(0, n).join(' ')}*${n < 7 ? ' ' + order.split(' ').slice(n).join(' ') : ''}. `;
  if (n > 0)
    r += sharp
      ? `Naming the major key: go one semitone up from the last sharp. ${changed[n - 1]} up a semitone is *${maj}*. `
      : n === 1
        ? 'Naming the major key: one flat is *F* major. '
        : `Naming the major key: it is the second-to-last flat, *${changed[n - 2]}*. `;
  r += `The relative minor starts three semitones below the major key’s note and shares its signature: *${maj} major* and *${min} minor*.`;
  return { ctx, rule: rich(r) };
}
/** One octave of the key from its key note, as sounding pitches, in a comfortable place for the instrument. */
export function scaleRun(S: AppState, K: N.Key): Midi[] {
  const nk = neckOf(S),
    tonic = T.pc(K.tonic),
    base = nk ? Math.min(...nk.tun) + (S.inst === 'guitar' ? 8 : 3) : 60,
    t0 = base + mod(tonic - base, 12),
    out: Midi[] = [];
  for (let m = t0; m <= t0 + 12; m++) if (K.scale.has(mod(m, 12))) out.push(m);
  return out;
}
function keysigTop(S: AppState, env: ReadEnv): ReadTopProps {
  const K = lookKey(S),
    kind = N.staffKind(S.inst),
    wide = env.w >= 760,
    facts = sigFacts(K);
  const bars = [
    scaleRun(S, K).map((m): N.Ev => {
      const w = writeNote(S, m, K);
      return { h: [{ p: w.p }], d: 1, lab: N.prettyOf(w.p), c: w.p.a !== 0 ? 'hl' : undefined };
    })
  ];
  const score = N.score({
    w: (wide ? env.w - 368 : env.w) - 18,
    sp: 11,
    staff: kind,
    key: K,
    bars,
    perLine: 1,
    stemless: true,
    nobar: true,
    oct8: S.inst === 'guitar',
    aria: `Key signature and scale of ${keyName(K)}`
  });
  const own = S.read.ksig === '',
    sk = sessionKey(S);
  return {
    active: true,
    ctx: facts.ctx,
    blocks: [
      {
        t: 'keysig',
        left: [
          { t: 'score', score },
          { t: 'sub', text: facts.rule }
        ],
        circle: circle({ key: K, show: 'sig', action: 'rksig', all: true }),
        acts: [
          { action: 'rksig', value: '', label: `Session key · ${keyName(sk)}`, on: own },
          ...(own || (K.tonic === sk.tonic && K.mode === sk.mode)
            ? []
            : [{ action: 'rkuse', value: '', label: `Make ${keyName(K)} the session key`, on: false }])
        ]
      }
    ],
    quiz: null
  };
}
/** Every note of a key on the instrument: the ones its signature changes stand out. */
function keyDots(S: AppState, K: N.Key): Map<string | number, Dot> {
  const nk = neckOf(S),
    dots = new Map<string | number, Dot>();
  range(S, null).forEach(m => {
    const own = K.scale.get(mod(m, 12));
    if (!own) return;
    const d: Dot = {
      st: 'on',
      k: own.a ? 'k1' : 'k7',
      lab: T.pretty(N.LETTERS[own.l] + (own.a > 0 ? '#' : own.a < 0 ? 'b' : '')),
      cls: own.a ? 'rd-alt' : 'rd-key'
    };
    if (!nk) dots.set(m, d);
    else N.places(m, nk.tun, nk.frets).forEach(c => dots.set(cellKey(c), d));
  });
  return dots;
}

/* ---------------- Learn: Rhythm ---------------- */
export const patOf = (S: AppState): ReadPat => READ_PATS.find(p => p.id === S.read.pat) || READ_PATS[0];
/** A rhythm example as the player needs it: sixteenths per bar, and for each sixteenth of the whole example
 *  1 where a note starts, 2 where one is still sounding, 0 where there is silence; a tied note does not start again. */
export function patSteps(p: ReadPat): { per: number; steps: number[]; lens: number[] } {
  const per = p.beats * 4,
    steps: number[] = [],
    lens: number[] = [];
  let tied = false,
    from = -1;
  p.bars.forEach((bar, bi) =>
    bar.forEach((d, j) => {
      const n = Math.abs(d);
      for (let k = 0; k < n; k++) steps.push(d < 0 ? 0 : k === 0 && !tied ? 1 : 2);
      if (d > 0 && !tied) {
        from = steps.length - n;
        lens[from] = n;
      } else if (d > 0 && from >= 0) lens[from] += n;
      tied = d > 0 && p.ties.includes(bi + '-' + j);
    })
  );
  return { per, steps, lens };
}
/** The note the rhythm examples are written on: the B on the middle line of the treble staff. */
const B4: N.Pitch = { l: 6, a: 0, o: 4 };
function rhythmBars(p: ReadPat, count: boolean, step: number): N.Ev[][] {
  let at = 0;
  return p.bars.map((bar, bi) => {
    let t = 0,
      tied = false;
    return bar.map((d, j) => {
      const n = Math.abs(d),
        e: N.Ev = d < 0 ? { d: n } : { h: [{ p: B4 }], d: n, tie: p.ties.includes(bi + '-' + j) };
      if (count) {
        e.lab = d < 0 || tied ? '(' + N.countOf(t) + ')' : N.countOf(t);
        e.quiet = d < 0 || tied;
      }
      if (step >= at && step < at + n) e.c = 'hl';
      tied = !!e.tie;
      t += n;
      at += n;
      return e;
    });
  });
}
const VALUES: [number, string, string][] = [
  [16, 'Whole', '4 beats'],
  [8, 'Half', '2 beats'],
  [4, 'Quarter', '1 beat'],
  [2, 'Eighth', 'half a beat'],
  [1, 'Sixteenth', 'a quarter of a beat']
];
function rhythmTop(S: AppState, env: ReadEnv): ReadTopProps {
  const p = patOf(S),
    st = patSteps(p),
    per = st.per;
  const score = N.score({
    w: env.w - 18,
    sp: 12,
    staff: 'treble',
    time: [p.beats, 4],
    bars: rhythmBars(p, S.read.count, env.step),
    perLine: env.w > 700 ? 2 : 1,
    len: per,
    aria: `Two bars of rhythm on one note: ${p.name}`
  });
  const cells = st.steps.map(
    (v, t) =>
      (v === 1 ? 'hit' : v === 2 ? 'held' : t % 4 === 0 ? 'b1' : '') + (t === env.step ? ' cur' : '') + (t % per === 0 && t ? ' bar' : '')
  );
  const blocks: ReadBlock[] = [
    { t: 'score', score },
    {
      t: 'sub',
      text: rich(
        `*The same two bars on Studio’s step grid.* Bright: a note starts. Faint: it is still sounding. ${per} steps to the bar, four to a beat. Play sounds the notes with a click on every beat, at the session’s tempo.`
      )
    },
    { t: 'grid', cells, per },
    {
      t: 'vals',
      items: VALUES.map(([d, name, len]) => ({
        name: `${name} note and rest`,
        len,
        score: N.score({
          w: 130,
          sp: 9,
          staff: 'none',
          len: 99,
          nobar: true,
          stems: 'up',
          ext: [-2.2, 3.4],
          bars: [
            [
              { h: [{ p: B4 }], d, xf: 0.22 },
              { d, xf: 0.72 }
            ]
          ],
          aria: `${name} note and ${name.toLowerCase()} rest`
        })
      }))
    },
    {
      t: 'sub',
      text: rich(
        '*Swing* is not written: the eighth notes look the same and are played long-short, the first of each pair about twice as long as the second. Studio’s swing setting does this to the band. *6/8 and 12/8* count dotted-quarter beats of three eighths each; Studio’s triplet grid is 12/8. Triplets are not drawn here. There is no tap-along drill: a web page cannot time your taps fairly through the delay of touch and sound, so clap or play these with the click instead.'
      )
    }
  ];
  return { active: true, ctx: rich(p.text), blocks, quiz: null };
}

/* ---------------- Learn: Tab and staff ---------------- */
/** A one-octave scale of the session key inside the hand position: each note's sounding pitch and where it is played
 *  (the lowest fret the position offers, so open strings are used in open position). */
export function tabPhrase(S: AppState): { m: Midi; cell: Cell }[] {
  const nk = neckOf(S);
  if (!nk) return [];
  const K = sessionKey(S),
    pos = position(S) || positions(S)[0],
    tonic = T.pc(K.tonic);
  const cellOf = (m: Midi): Cell | null =>
    N.places(m, nk.tun, nk.frets)
      .filter(c => N.inPos(c, pos))
      .sort((a, b) => a[1] - b[1])[0] || null;
  const inP = range(S, pos),
    // an octave of the key the position holds whole: from the key note when it can, otherwise from its lowest note that can
    // (a tuning with a wide gap between two strings leaves holes in a position)
    whole = (m: Midi): boolean => {
      for (let x = m; x <= m + 12; x++) if (K.scale.has(mod(x, 12)) && !inP.includes(x)) return false;
      return true;
    },
    start =
      inP.find(m => mod(m, 12) === tonic && whole(m)) ??
      inP.find(m => K.scale.has(mod(m, 12)) && whole(m)) ??
      inP.find(m => mod(m, 12) === tonic) ??
      inP[0],
    out: { m: Midi; cell: Cell }[] = [];
  for (let m = start; m <= start + 12 && out.length < 8; m++) {
    const c = K.scale.has(mod(m, 12)) ? cellOf(m) : null;
    if (c) out.push({ m, cell: c });
  }
  return out;
}
function tabTop(S: AppState, R: ReadSession, env: ReadEnv): ReadTopProps {
  const nk = neckOf(S) as NeckInfo,
    K = sessionKey(S),
    ph = tabPhrase(S),
    selI = Math.min(R.tabsel, ph.length - 1),
    pos = position(S) || positions(S)[0];
  const ev = (x: { m: Midi; cell: Cell }, i: number): N.Ev => {
    const w = writeNote(S, x.m, K);
    return {
      h: [{ p: w.p }],
      d: 4,
      tab: [x.cell],
      lab: N.prettyOf(w.p),
      c: i === selI ? 'hl' : undefined,
      v: String(i),
      say: `${N.prettyOf(w.p)}, ${whereText(nk, x.cell)}`
    };
  };
  const bars: N.Ev[][] = [];
  for (let i = 0; i < ph.length; i += 4) bars.push(ph.slice(i, i + 4).map((x, k) => ev(x, i + k)));
  const cur = ph[selI],
    ctx: Rich = cur
      ? [
          'The staff says ',
          { b: 'which note and how long' },
          '. The tab says ',
          { b: 'where' },
          `: ${N.prettyOf(writeNote(S, cur.m, K).p)} here is the ${whereText(nk, cur.cell)}. Change Position: the staff stays exactly the same and only the numbers move.`
        ]
      : ['This position has no notes of the key.'];
  const score = N.score({
    w: env.w - 18,
    sp: 11,
    staff: N.staffKind(S.inst),
    key: K,
    time: [4, 4],
    bars,
    perLine: env.w > 620 ? 2 : 1,
    tab: nk.tun.length,
    action: 'rtab',
    oct8: S.inst === 'guitar',
    aria: `${keyName(K)} scale as staff and tab, ${pos.label}`
  });
  return {
    active: true,
    ctx,
    blocks: [
      { t: 'score', score },
      {
        t: 'sub',
        text: rich(
          `Tab lines are strings, the highest string on top. The number is the fret; 0 is the open string. Tab alone carries no rhythm and no note names, which is why the two are printed together. Shown in *${pos.label.split(' · ')[0].toLowerCase()}*.`
        )
      }
    ],
    quiz: null
  };
}

/* ---------------- Learn: Charts and signs ---------------- */
/** How the chart names chord i of the session: by name, Roman numeral or Nashville number. */
export function chartLabel(S: AppState, i: number): { root: string; suf: string } {
  const P = S.prog,
    it = P.items[i],
    ch = T.CH[it.q],
    how = S.read.nums;
  if (how === 'roman') return { root: T.numeral(it.iv, it.q), suf: '' };
  if (how === 'nash') {
    const acc = T.prettyIv(it.iv.replace(/\d+/g, '')),
      minor = T.isMinor(it.q) && ch.sym.startsWith('m');
    return { root: acc + (((T.deg(it.iv) - 1) % 7) + 1), suf: minor ? '-' + ch.sym.slice(1) : ch.sym };
  }
  return { root: T.pretty(T.spell(P.key, it.iv)), suf: ch.sym };
}
/** The session as bars of four beats: a slash for every beat, the chord's name over the beat it starts on. */
export function chartBars(S: AppState, idx: number): N.Ev[][] {
  const bars: N.Ev[][] = [];
  let cur: N.Ev[] = [];
  S.prog.items.forEach((it, i) => {
    for (let b = 0; b < Math.max(1, Math.round(it.b)); b++) {
      cur.push({ slash: true, d: 4, sym: b === 0 ? chartLabel(S, i) : undefined, c: i === idx ? 'hl' : undefined });
      if (cur.length === 4) {
        bars.push(cur);
        cur = [];
      }
    }
  });
  if (cur.length) bars.push(cur);
  return bars;
}
const NUMS_TEXT: Record<string, string> = {
  names:
    'A *chord chart*: bars of four beats, a slash for each beat, the chord’s name over the beat where it starts. The slashes say “play this chord in time, the rhythm is yours”. The dots at each end are repeat signs.',
  roman: '*Roman numerals* name each chord by its step in the key. Capital is major, small is minor. The chart reads the same in any key.',
  nash: '*Nashville numbers* are the same idea with plain digits and a dash for minor. Session players read these and are told the key on the day.'
};
function chartTop(S: AppState, env: ReadEnv): ReadTopProps {
  const K = sessionKey(S),
    bars = chartBars(S, env.idx),
    blocks: ReadBlock[] = [];
  if (bars.length)
    blocks.push(
      {
        t: 'score',
        score: N.score({
          w: env.w - 18,
          sp: 11,
          staff: 'treble',
          key: K,
          time: [4, 4],
          bars,
          perLine: env.w > 900 ? 4 : env.w > 520 ? 2 : 1,
          repeat: true,
          symbols: true,
          aria: 'Chord chart of the session'
        })
      },
      {
        t: 'sub',
        text: rich(
          'Press Play in the strip above: the chord being played lights up. This chart is the session strip written the way a band would hand it to you.'
        )
      }
    );
  else
    blocks.push({
      t: 'sub',
      text: ['No chords in the session yet. Add some with “+ chord” in the strip above and they are written here as a chart.']
    });
  blocks.push({
    t: 'gloss',
    items: READ_SIGNS.filter(g => g[0] !== 'tabmarks' || S.inst !== 'keys').map(([id, name, text]) => ({ id, name, text }))
  });
  return { active: true, ctx: rich(NUMS_TEXT[S.read.nums] || NUMS_TEXT.names), blocks, quiz: null };
}

/* ---------------- Practise: the trainer ---------------- */
/** The key the note drills are written in: the session's, or C major when sharps and flats are switched off. */
export const drillKey = (S: AppState): N.Key => (S.read.acc === 'none' ? N.keyOf('C', 'major') : sessionKey(S));
export interface PoolNote {
  m: Midi;
  p: N.Pitch;
  clef: N.Clef;
  pos: number;
  id: string;
}
const spotId = (S: AppState, p: N.Pitch, clef: N.Clef): string => `${S.inst}|${clef}|${N.nameOf(p)}${p.o}`;
/** The notes a note drill can ask for with the settings as they are. A setting that would leave nothing is let go
 *  (first the range, then the position), so there is always a question. */
export function pool(S: AppState): PoolNote[] {
  const R = S.read,
    K = drillKey(S),
    grand = S.inst === 'keys';
  const build = (pos: N.HandPos | null, staffOnly: boolean): PoolNote[] => {
    const out: PoolNote[] = [];
    range(S, pos).forEach(m => {
      const pc = mod(m, 12);
      if (R.acc === 'none' ? !N.LETTER_PC.includes(pc) : R.acc === 'key' ? !K.scale.has(pc) : false) return;
      const clefs: N.Clef[] = !grand ? [N.staffKind(S.inst) as N.Clef] : R.clef === 'both' ? [N.grandClef(m)] : [R.clef as N.Clef];
      clefs.forEach(clef => {
        // one hand on its own reads a little past middle C, on ledger lines
        if (grand && R.clef === 'treble' && m < 55) return;
        if (grand && R.clef === 'bass' && m > 65) return;
        const w = writeNote(S, m, K, clef);
        if (staffOnly && N.ledgerLines(w.pos).length) return;
        out.push({ m, p: w.p, clef, pos: w.pos, id: spotId(S, w.p, clef) });
      });
    });
    return out;
  };
  const pos = position(S),
    a = build(pos, R.range === 'staff');
  if (a.length) return a;
  const b = build(pos, false);
  return b.length ? b : build(null, false);
}
/** The fifteen key signatures the key drill asks: seven flats to seven sharps. */
export const SIGS = [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7];
/** The settings a question depends on, as one string. */
export function quizCfg(S: AppState): string {
  const R = S.read;
  if (R.drill === 'key') return 'key|' + S.inst;
  return [R.drill, S.inst, S.inst === 'keys' ? '' : S.tun[S.inst], S.frets, R.pos, R.clef, R.range, R.acc, S.prog.key, S.prog.mode].join(
    '|'
  );
}
/** How much a spot wants asking: 2 when never asked, 1 when known, more for every miss and for slow answers. */
export function weightOf(st: number[] | undefined): number {
  if (!st || !st[0]) return 2;
  const right = st[0] - st[1],
    avg = right ? st[2] / right : 0;
  return 1 + (4 * st[1]) / st[0] + Math.min(2, Math.max(0, (avg - 2500) / 2500));
}
/** Choose one of ids by weight. r: a number from 0 up to (not including) 1. The spot asked last is left out when there is another. */
export function chooseSpot(ids: string[], spots: Record<string, number[]>, last: string, r: number): number {
  const ws = ids.map(id => (id === last && ids.length > 1 ? 0 : weightOf(spots[id]))),
    total = ws.reduce((a, b) => a + b, 0);
  let x = Math.min(0.999999, Math.max(0, r)) * total;
  for (let i = 0; i < ws.length; i++) {
    x -= ws[i];
    if (x < 0) return i;
  }
  return ws.length - 1;
}
/** Put a new question when there is none, or the settings changed. r: a random number 0…1; now: the time in ms. Answers true when it did. */
export function ensure(S: AppState, R: ReadSession, r: number, now: number, force = false): boolean {
  const cfg = quizCfg(S);
  if (!force && R.q && R.q.cfg === cfg) return false;
  const drill = S.read.drill;
  if (drill === 'key') {
    const ids = SIGS.map(f => 'sig|' + f),
      i = chooseSpot(ids, S.read.spots, R.last, r);
    R.q = { cfg, drill, m: 0, fifths: SIGS[i], clef: 'treble', id: ids[i] };
  } else {
    const P = pool(S),
      i = chooseSpot(
        P.map(x => x.id),
        S.read.spots,
        R.last,
        r
      );
    R.q = { cfg, drill, m: P[i].m, fifths: 0, clef: P[i].clef, id: P[i].id };
  }
  R.ans = null;
  R.t0 = now;
  R.last = R.q.id;
  return true;
}
/** The longest an answer is timed for: after that the player has walked away. */
const SLOW_CAP = 20000;
/** Write an answer down: the session's count and streak, and the spot's record. */
export function record(S: AppState, R: ReadSession, a: Answer, now: number): void {
  if (!R.q || R.ans) return;
  R.ans = a;
  R.total++;
  if (a.ok) {
    R.right++;
    R.streak++;
  } else R.streak = 0;
  const spots = S.read.spots,
    st = spots[R.q.id] || [0, 0, 0];
  st[0]++;
  if (a.ok) st[2] += Math.min(SLOW_CAP, Math.max(0, Math.round(now - R.t0)));
  else st[1]++;
  spots[R.q.id] = st;
}
/** A name chip or a key chip was pressed. */
export function answerChip(S: AppState, R: ReadSession, v: string, now: number): void {
  if (!R.q || R.ans) return;
  if (R.q.drill === 'key') record(S, R, { ok: +v === R.q.fifths, given: v, m: null }, now);
  else if (R.q.drill === 'name') record(S, R, { ok: v === N.nameOf(writeNote(S, R.q.m, drillKey(S), R.q.clef).p), given: v, m: null }, now);
}
/** The pitch at a place on the instrument: "2:3" (string, fret) or "k:60". */
export function tapMidi(S: AppState, key: string): Midi | null {
  const [a, b] = key.split(':');
  if (a === 'k') return +b;
  const nk = neckOf(S);
  return nk && nk.tun[+a] != null ? nk.tun[+a] + +b : null;
}
/** A fret or key was tapped in the Find it drill: right when it is the pitch asked for, inside the hand position. */
export function answerTap(S: AppState, R: ReadSession, key: string, now: number): void {
  if (!R.q || R.ans || R.q.drill !== 'find') return;
  const m = tapMidi(S, key);
  if (m == null) return;
  const [s, f] = key.split(':'),
    inP = s === 'k' || N.inPos([+s, +f], position(S));
  record(S, R, { ok: m === R.q.m && inP, given: key, m }, now);
}
/** The answers of the Name the note drill: the names the pool holds, C first. */
export function nameChips(S: AppState): NoteName[] {
  const seen = new Map<NoteName, number>();
  pool(S).forEach(x => seen.set(N.nameOf(x.p), x.p.l * 10 + x.p.a));
  return [...seen.entries()].sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
/** The notes and signatures most often missed, or answered slowly, for the instrument on show: worst first. */
export function slowSpots(S: AppState): ReadSpot[] {
  const out: { score: number; spot: ReadSpot }[] = [];
  Object.entries(S.read.spots).forEach(([id, st]) => {
    const [who, clef, what] = id.split('|');
    if (who !== 'sig' && who !== S.inst) return;
    const right = st[0] - st[1],
      avg = right ? st[2] / right : 0;
    if (!st[1] && avg < 4000) return;
    let label: string;
    if (who === 'sig') {
      const f = +clef;
      label =
        f === 0 ? 'No sharps or flats · C major' : `${plural(Math.abs(f), f > 0 ? 'sharp' : 'flat')} · ${T.pretty(N.majorOf(f))} major`;
    } else {
      const mm = /^([A-G][#b]*)(-?\d+)$/.exec(what || '');
      if (!mm || (clef !== 'treble' && clef !== 'bass')) return;
      const p: N.Pitch = { ...N.parseName(mm[1]), o: +mm[2] };
      label = `${T.pretty(mm[1])} · ${N.posName(N.staffPos(p, clef))}${S.inst === 'keys' ? ', ' + clef : ''}`;
    }
    out.push({
      score: (2 * st[1]) / st[0] + Math.min(2, avg / 5000),
      spot: {
        label,
        text: `${st[1]} of ${st[0]} missed${right ? ` · ${(avg / 1000).toFixed(1)} s` : ''}`,
        // the bar is how much trouble the spot gives: the share missed, or a sliver when it is only slow
        pct: Math.max(8, Math.round((100 * st[1]) / st[0]))
      }
    });
  });
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(x => x.spot);
}
const SIG_RULE = (f: number): string => {
  const n = Math.abs(f),
    ch = N.sigNames(f).map(T.pretty);
  return f === 0
    ? 'Nothing in the signature is C.'
    : f > 0
      ? `One semitone above the last sharp, ${ch[n - 1]}.`
      : n > 1
        ? `The second-to-last flat, ${ch[n - 2]}.`
        : 'One flat is F.';
};
function quizTop(S: AppState, R: ReadSession, env: ReadEnv): ReadTopProps {
  const q = R.q && R.q.cfg === quizCfg(S) ? R.q : null,
    a = q ? R.ans : null,
    Rd = S.read,
    nk = neckOf(S),
    mw = Math.min(env.w >= 760 ? env.w - 400 : env.w - 30, 420);
  const tally = R.total ? `${R.right} of ${R.total} right · ${R.streak} in a row` : 'Not scored yet';
  const spots = slowSpots(S);
  const quiz: ReadQuiz = {
    tag: `Question ${R.total + (a ? 0 : 1)}`,
    title: '',
    score: null,
    answers: [],
    action: 'rans',
    done: !!a,
    fb: [],
    why: '',
    tally,
    spots,
    hasSpots: Object.keys(Rd.spots).length > 0,
    uses: [],
    circle: null
  };
  if (!q) {
    quiz.title = 'Getting a question ready';
    return { active: true, ctx: [], blocks: [], quiz };
  }
  if (q.drill === 'key') {
    const Q = N.keyOf(N.majorOf(q.fifths), 'major'),
      kind = N.staffKind(S.inst),
      n = Math.abs(q.fifths);
    quiz.title = 'Which major key has this signature?';
    quiz.score = N.score({
      w: Math.min(mw, 300),
      sp: 14,
      staff: kind,
      key: Q,
      bars: [[]],
      nobar: true,
      oct8: S.inst === 'guitar',
      aria: 'A key signature'
    });
    quiz.answers = SIGS.map(f => ({
      value: String(f),
      label: T.pretty(N.majorOf(f)),
      state: a && f === q.fifths ? 'ok' : a && +a.given === f ? 'no' : ''
    }));
    quiz.why = 'The answers run round the circle of fifths: sharp keys first, starting at C, then flat keys.';
    if (a) {
      quiz.fb = [
        a.ok ? 'Yes. ' : `No: you said ${T.pretty(N.majorOf(+a.given))}. `,
        { b: `${T.pretty(Q.tonic)} major` },
        n ? `: ${plural(n, q.fifths > 0 ? 'sharp' : 'flat')}, ${N.sigNames(q.fifths).map(T.pretty).join(' ')}. ` : ': no sharps or flats. ',
        SIG_RULE(q.fifths),
        ` Its relative minor is ${T.pretty(N.minorOf(q.fifths))} minor.`
      ];
      quiz.circle = circle({ key: Q, show: 'sig', action: '', all: true });
    }
    quiz.uses = [
      'All fifteen signatures, in the clef of the instrument set in Band.',
      'Signatures you miss, or take long over, come back sooner.'
    ];
    return { active: true, ctx: [], blocks: [], quiz };
  }
  const K = drillKey(S),
    w = writeNote(S, q.m, K, q.clef),
    name = N.prettyOf(w.p),
    kind = S.inst === 'keys' ? (Rd.clef === 'both' ? 'grand' : (Rd.clef as N.Clef)) : N.staffKind(S.inst),
    pos = position(S);
  const heads: N.Head[] = [{ p: w.p, clef: w.clef }];
  if (kind === 'grand' && N.midiOf(w.p) - w.p.a === 60) heads.push({ p: w.p, clef: 'bass', ghost: true });
  quiz.score = N.score({
    w: Math.min(mw, 400),
    sp: 14,
    staff: kind,
    key: K,
    bars: [[{ h: heads, d: 1, c: a ? (a.ok ? 'ok' : 'hl') : undefined }]],
    stemless: true,
    nobar: true,
    oct8: S.inst === 'guitar',
    aria: 'One note on the staff'
  });
  const pl = nk ? N.places(q.m, nk.tun, nk.frets) : [],
    good = pl.filter(c => N.inPos(c, pos)),
    where = nk ? (good.length ? good : pl).map(c => whereText(nk, c)).join(', ') : 'one key',
    posN = pos ? pos.label.split(' · ')[0].toLowerCase() : '';
  if (q.drill === 'name') {
    quiz.title = 'Which note is this?';
    quiz.answers = nameChips(S).map(n => ({
      value: n,
      label: T.pretty(n),
      state: a && n === N.nameOf(w.p) ? 'ok' : a && a.given === n ? 'no' : ''
    }));
    quiz.why =
      Rd.acc === 'none'
        ? 'No key signature: the answers are the seven natural notes.'
        : K.fifths
          ? `Key signature: ${N.sigNames(K.fifths).map(T.pretty).join(' ')}. ${Rd.acc === 'key' ? 'The answers are the notes of ' + keyName(K) + '.' : 'A sign beside the note overrides the signature.'}`
          : `${keyName(K)} has nothing in its signature.`;
    if (a)
      quiz.fb = [
        a.ok ? 'Yes. ' : `No: you said ${T.pretty(a.given)}. `,
        'It is ',
        { b: name },
        `, ${N.posName(w.pos)}${kind === 'grand' ? ' of the ' + w.clef + ' staff' : ''}. On ${S.inst === 'keys' ? 'the keyboard' : S.inst}: ${where}.`
      ];
  } else {
    quiz.title = `Play this note on the ${nk ? 'neck' : 'keyboard'}`;
    quiz.why = nk
      ? `Tap the fret below. ${pos ? 'Any place with the right pitch inside ' + posN + ' counts' : 'Any place with the right pitch counts'}; the same name an octave away does not.`
      : 'Tap the key below. The same name an octave away does not count.';
    if (a)
      quiz.fb = [
        a.ok ? 'Yes. ' : a.m === q.m ? `Right pitch, but outside ${posN}. ` : 'Not that one. ',
        'It is ',
        { b: name },
        `, ${N.posName(w.pos)}${kind === 'grand' ? ' of the ' + w.clef + ' staff' : ''}: ${where}.${a.ok ? '' : ' The right places are green.'}`
      ];
  }
  quiz.uses = [
    Rd.acc === 'none'
      ? 'No key signature: natural notes only.'
      : `The session key, ${keyName(sessionKey(S))}: its signature is on the staff.`,
    `The instrument${nk ? ' and tuning' : ''} set in Band${pos ? ', in ' + posN : ''}.`,
    'Notes you miss, or take long over, come back sooner. Nothing counts down.'
  ];
  return { active: true, ctx: [], blocks: [], quiz };
}
function quizDots(S: AppState, R: ReadSession): Map<string | number, Dot> {
  const q = R.q,
    a = R.ans,
    dots = new Map<string | number, Dot>();
  if (!q || !a || q.drill === 'key' || q.cfg !== quizCfg(S)) return dots;
  const K = drillKey(S),
    lab = N.prettyOf(writeNote(S, q.m, K, q.clef).p);
  pitchDots(S, q.m, lab, 'rd-good', false).forEach((d, k) => dots.set(k, d));
  if (!a.ok && a.m != null && q.drill === 'find') {
    const key = a.given.startsWith('k:') ? a.m : a.given;
    if (a.m !== q.m || !dots.has(key) || (dots.get(key) as Dot).cls === 'rd-far')
      dots.set(key, { st: 'on', k: 'k1', lab: N.prettyOf(N.spellIn(a.m + N.writtenShift(S.inst), K)), cls: 'rd-bad' });
  }
  return dots;
}

/* ---------------- The page, put together ---------------- */
const CLEF_NAME: Record<string, string> = { treble: 'treble clef', bass: 'bass clef', grand: 'grand staff' };
/** The title, the transport's controls, and what the instrument shows. playing: the rhythm example is sounding. */
export function stage(
  S: AppState,
  R: ReadSession,
  playing: boolean
): {
  head: Partial<HeadProps> & { title: string };
  acts: Control[];
  inst: 'neck' | 'keys' | 'none';
  dots: Map<string | number, Dot>;
  overlay: OverlayItem[];
} {
  const which = S.inst === 'keys' ? 'keys' : 'neck',
    inst = INST_NAME[S.inst].toLowerCase(),
    kind = N.staffKind(S.inst);
  if (quizOn(S)) {
    const d = READ_DRILLS.find(x => x[0] === S.read.drill) || READ_DRILLS[0];
    return {
      head: { title: 'Notation', kind: `practise · ${d[1].toLowerCase()}`, sub: '' },
      acts: [],
      inst: S.read.drill === 'key' ? 'none' : which,
      dots: quizDots(S, R),
      overlay: S.read.drill === 'key' ? [] : posBand(S)
    };
  }
  const topic = topicOf(S),
    tl = (READ_TOPICS.find(t => t[0] === topic) || READ_TOPICS[0])[1].toLowerCase();
  if (topic === 'notes') {
    const K = sessionKey(S),
      pick = pickOf(S, R);
    return {
      head: { title: 'Notation', kind: `${tl} · ${inst}, ${CLEF_NAME[kind]}`, sub: '' },
      acts: [],
      inst: which,
      dots: pitchDots(S, pick, N.prettyOf(writeNote(S, pick, K).p), 'rd-sel', true),
      overlay: posBand(S)
    };
  }
  if (topic === 'keysig') {
    const K = lookKey(S);
    return { head: { title: 'Notation', kind: `${tl} · ${keyName(K)}`, sub: '' }, acts: [], inst: which, dots: keyDots(S, K), overlay: [] };
  }
  if (topic === 'tab') {
    const K = sessionKey(S),
      ph = tabPhrase(S),
      selI = Math.min(R.tabsel, ph.length - 1),
      dots = new Map<string | number, Dot>();
    ph.forEach((x, i) =>
      dots.set(cellKey(x.cell), {
        st: 'on',
        k: i === selI ? 'k1' : 'k7',
        lab: N.prettyOf(writeNote(S, x.m, K).p),
        cls: i === selI ? 'rd-sel' : 'rd-key'
      })
    );
    // a position that cannot hold an octave from the key note starts the scale on another of its notes: say which
    const from = ph.length && mod(ph[0].m, 12) !== T.pc(K.tonic) ? ' from ' + N.prettyOf(writeNote(S, ph[0].m, K).p) : '';
    return {
      head: { title: 'Notation', kind: `${tl} · ${keyName(K)} scale${from}`, sub: '' },
      acts: [],
      inst: which,
      dots,
      overlay: posBand(S)
    };
  }
  if (topic === 'rhythm')
    return {
      head: { title: 'Notation', kind: `${tl} · ${patOf(S).name.toLowerCase()}`, sub: '' },
      acts: [
        { t: 'btn', action: 'rplay', label: playing ? 'Stop' : 'Play', cls: 'pri', icon: playing ? 'stop' : 'play' },
        {
          t: 'range',
          id: 'ptempo',
          action: 'ptempo',
          label: 'Tempo',
          min: 50,
          max: 200,
          value: S.prog.tempo,
          out: String(S.prog.tempo),
          outId: 'ptv',
          cls: 'tempo'
        }
      ],
      inst: 'none',
      dots: new Map(),
      overlay: []
    };
  return {
    head: { title: 'Notation', kind: `${tl} · the session as a chart`, sub: '' },
    acts: [],
    inst: 'none',
    dots: new Map(),
    overlay: []
  };
}
/** What stands above the instrument: the staff and what goes with it, or the trainer's question. */
export function top(S: AppState, R: ReadSession, env: ReadEnv): ReadTopProps {
  const e = { ...env, w: Math.max(280, env.w) };
  if (quizOn(S)) return quizTop(S, R, e);
  const t = topicOf(S);
  return t === 'notes'
    ? notesTop(S, R, e)
    : t === 'keysig'
      ? keysigTop(S, e)
      : t === 'rhythm'
        ? rhythmTop(S, e)
        : t === 'tab'
          ? tabTop(S, R, e)
          : chartTop(S, e);
}
/** The line under the instrument that says what its dots mean. */
export function under(S: AppState, R: ReadSession): ReadUnderProps {
  const fretted = S.inst !== 'keys',
    pos = position(S),
    lines: Rich[] = [];
  if (quizOn(S)) {
    if (S.read.drill === 'find' && !R.ans)
      lines.push([fretted ? 'Tap a fret to answer.' + (pos ? ' The lit band is the hand position.' : '') : 'Tap a key to answer.']);
    else if (S.read.drill !== 'key' && R.ans)
      lines.push([
        `Green: where the note is${fretted && pos ? ' inside the position; faint: the same pitch outside it' : ''}.${R.ans.ok ? '' : ' Red: what you tapped.'}`
      ]);
  } else {
    const t = topicOf(S);
    if (t === 'notes')
      lines.push([
        fretted
          ? pos
            ? 'Solid: the written note inside the hand position (the lit band). Faint: the same pitch elsewhere on the neck.'
            : 'Solid: the written note, in every place it can be played. Small and grey: the same name an octave away, which is a different place on the staff.'
          : 'Solid: the written note. Small and grey: the same name an octave away, which is a different place on the staff.'
      ]);
    else if (t === 'keysig') lines.push(['Orange: the notes the signature changes. Everything else in the key is where it is in C major.']);
    else if (t === 'tab') lines.push(['Orange: the note picked on the staff. Tap a note on the staff to move it.']);
  }
  return { active: true, lines };
}

/* ---------------- The circle of fifths ---------------- */
const SECTOR_FIFTHS = (i: number): number => (i <= 6 ? i : i - 12);
const COUNTS = ['0', '1♯', '2♯', '3♯', '4♯', '5♯ · 7♭', '6♯ · 6♭', '5♭ · 7♯', '4♭', '3♭', '2♭', '1♭'];
/** Whether the app can hold a key of this name (its root buttons offer it). */
const rootOk = (n: NoteName): boolean => T.ROOTS.some(r => r.includes(n));
export interface CircleOpts {
  key: N.Key;
  /** 'sig': a map of signatures; 'chords': the key's seven chords as a wedge */
  show: 'sig' | 'chords';
  /** the action a sector sends ('' when it cannot be tapped); its value is "M:3" (major, three sharps) or "m:-2" (minor, two flats) */
  action: string;
  /** offer every spelling (C♭ major too); otherwise only the keys the session can be set to */
  all?: boolean;
  size?: number;
}
/** The circle as shapes: majors outside, their relative minors inside, sharps clockwise from C at the top. */
export function circle(o: CircleOpts): CircleProps {
  const Z = o.size || 340,
    c = Z / 2,
    ro = c - 30,
    rm = ro * 0.66,
    ri = ro * 0.36,
    K = o.key,
    k = mod(K.fifths, 12),
    fs = Z / 25;
  const pt = (r: number, deg: number): [number, number] => [
    c + r * Math.cos((deg * Math.PI) / 180),
    c + r * Math.sin((deg * Math.PI) / 180)
  ];
  const arc = (i: number, r1: number, r2: number): string => {
    const a0 = i * 30 - 105,
      a1 = a0 + 30,
      p0 = pt(r2, a0),
      p1 = pt(r2, a1),
      p2 = pt(r1, a1),
      p3 = pt(r1, a0),
      n = (x: number): string => x.toFixed(1);
    return `M${n(p0[0])},${n(p0[1])} A${n(r2)},${n(r2)} 0 0 1 ${n(p1[0])},${n(p1[1])} L${n(p2[0])},${n(p2[1])} A${n(r1)},${n(r1)} 0 0 0 ${n(p3[0])},${n(p3[1])} Z`;
  };
  const curRing = K.mode === 'major' ? 'o' : K.mode === 'aeolian' || K.mode === 'harmmin' ? 'i' : '';
  // the triads of the session's scale, to number the wedge
  const sid = (KEYMODES.find(x => x[0] === K.mode) || KEYMODES[0])[2],
    tpc = T.pc(K.tonic),
    dia = T.diatonic(sid, false),
    numOf = (root: NoteName, q: string): string => {
      const d = dia.find(x => mod(tpc + x.semi, 12) === T.pc(root) && x.q === q);
      return d ? T.numeral(d.iv, d.q) : '';
    };
  const sectors: CircleSector[] = [];
  for (let i = 0; i < 12; i++) {
    const f0 = SECTOR_FIFTHS(i),
      alt = f0 > 0 ? f0 - 12 : f0 + 12,
      r = mod(i - k, 12),
      mid = i * 30 - 90;
    (['o', 'i'] as const).forEach(ring => {
      const nameOf = (f: number): NoteName => (ring === 'o' ? N.majorOf(f) : N.minorOf(f)),
        twoNames = Math.abs(alt) <= 7 && (o.all || rootOk(nameOf(alt))),
        isSig = r === 0,
        isCur = isSig && curRing === ring;
      // the sector's own key: written the way the key on show writes it when that is one of its two names
      let f = f0;
      if (isSig && K.fifths === alt && twoNames) f = alt;
      const other = f === f0 ? alt : f0;
      let label = T.pretty(nameOf(f)) + (ring === 'i' ? 'm' : ''),
        num = '',
        cls = '';
      const inWedge = o.show === 'chords' && (r === 11 || r === 0 || r === 1),
        dim = o.show === 'chords' && ring === 'i' && r === 2;
      if (inWedge || dim) {
        // inside the wedge every chord is spelled from the key itself
        const fk = K.fifths + (r === 11 ? -1 : r),
          root = dim ? N.minorOf(fk) : nameOf(fk);
        label = T.pretty(root) + (dim ? '°' : ring === 'i' ? 'm' : '');
        num = numOf(root, dim ? 'dim' : ring === 'o' ? 'maj' : 'min');
        cls = dim ? 'dim' : 'in';
      }
      if (isCur) cls = 'cur';
      else if (isSig && !curRing) cls += ' sig';
      else if (isSig && ring === 'i' && curRing === 'o' && o.show === 'sig') cls += ' rel';
      else if (isSig && ring === 'o' && curRing === 'i' && o.show === 'sig') cls += ' rel';
      const [tx, ty] = pt(((ring === 'o' ? rm + ro : ri + rm) / 2) as number, mid),
        big = ring === 'o' ? fs * 1.25 : fs * 0.92,
        lines: CircleSector['lines'] = [];
      const showTwo = twoNames && !(inWedge || dim);
      if (showTwo && ring === 'o') lines.push({ s: `${label} / ${T.pretty(nameOf(other))}`, size: big * 0.78, cls: 'nm' });
      else if (showTwo)
        // two names in one small slice: the style sheet draws these at 9px, and the lines are spaced to match
        lines.push({ s: label, size: 9.5, cls: 'nm two' }, { s: T.pretty(nameOf(other)) + 'm', size: 9.5, cls: 'nm two' });
      else lines.push({ s: label, size: big, cls: 'nm' });
      if (num) lines.push({ s: num, size: fs * 0.78, cls: 'num' });
      // a tap on the key that is already on show switches to its other name
      const fv = isCur && twoNames ? other : f,
        full = `${T.pretty(nameOf(fv))} ${ring === 'o' ? 'major' : 'minor'}`;
      sectors.push({
        d: arc(i, ring === 'o' ? rm : ri, ring === 'o' ? ro : rm),
        cls: cls.trim(),
        x: +tx.toFixed(1),
        y: +ty.toFixed(1),
        lines,
        v: `${ring === 'o' ? 'M' : 'm'}:${fv}`,
        say: `${full}, ${COUNTS[i].replace(/♯/g, ' sharps').replace(/♭/g, ' flats').replace('0', 'no sharps or flats')}${isCur ? ', the key on show' : ''}`
      });
    });
  }
  const counts = COUNTS.map((s, i) => {
    const [x, y] = pt(ro + 15, i * 30 - 90);
    return { x: +x.toFixed(1), y: +(y + fs * 0.3).toFixed(1), s, on: i === k };
  });
  const n = Math.abs(K.fifths);
  return {
    size: Z,
    sectors,
    counts,
    centre: [T.pretty(K.tonic) + (curRing === 'i' ? 'm' : ''), n === 0 ? 'no ♯ or ♭' : n + (K.fifths > 0 ? ' ♯' : ' ♭')],
    action: o.action,
    aria: `Circle of fifths, ${keyName(K)} marked`
  };
}
/** The key a sector's value names: its key note and the app's mode. */
export function sectorKey(v: string): { tonic: NoteName; mode: string } | null {
  const m = /^([Mm]):(-?[0-7])$/.exec(v);
  if (!m) return null;
  return m[1] === 'M' ? { tonic: N.majorOf(+m[2]), mode: 'major' } : { tonic: N.minorOf(+m[2]), mode: 'aeolian' };
}
/** The key a tap on the session's circle sets, or null when the app has no such key (C♭ major). */
export function sessionKeyFor(v: string): { tonic: NoteName; mode: string } | null {
  const k = sectorKey(v);
  return k && rootOk(k.tonic) ? k : null;
}
/** The seven chords of a key, named and numbered, for the words beside the circle. */
function chordWords(K: N.Key): string {
  const sid = (KEYMODES.find(x => x[0] === K.mode) || KEYMODES[0])[2];
  return T.diatonic(sid, false)
    .map(d => `${T.chordName(T.spell(K.tonic, d.iv), d.q)} (${T.numeral(d.iv, d.q)})`)
    .join(', ');
}
/** The pop-over the session strip's key opens: the circle, the key in words, and the mode and tempo. */
export function keyPop(S: AppState, open: boolean, show: string): KeyPopProps {
  const K = sessionKey(S),
    f = K.fifths,
    n = Math.abs(f),
    chords = show !== 'sig',
    sig = n === 0 ? 'No sharps or flats' : `${plural(n, f > 0 ? 'sharp' : 'flat')}: ${N.sigNames(f).map(T.pretty).join(' ')}`;
  const rel =
    K.mode === 'major'
      ? `Relative minor: ${T.pretty(N.minorOf(f))} minor.`
      : K.mode === 'aeolian' || K.mode === 'harmmin'
        ? `Relative major: ${T.pretty(N.majorOf(f))} major.`
        : `Written with the signature of ${T.pretty(N.majorOf(f))} major.`;
  let text: string;
  if (chords) {
    text = `Its chords: ${chordWords(K)}.`;
    if (K.mode === 'harmmin') text += ' The raised seventh takes three of them out of the wedge, which shows the chords of the signature.';
    else text += ' They sit together on the circle: the key, its two neighbours, and the ring inside.';
  } else text = `${sig}. ${rel} Each step clockwise adds a sharp or takes away a flat.`;
  return {
    open,
    circle: open ? circle({ key: K, show: chords ? 'chords' : 'sig', action: 'ckey', size: 340 }) : null,
    name: keyName(K),
    text,
    note: K.renamed ? `Written as ${keyName(K)}: ${T.pretty(S.prog.key)} would need more than seven signs.` : '',
    show: chords ? 'chords' : 'sig',
    mode: S.prog.mode,
    modes: KEYMODES.map((x): Opt => [x[0], x[1]]),
    tempo: S.prog.tempo,
    sig:
      open && !chords
        ? N.score({
            w: 250,
            sp: 10,
            staff: 'grand',
            key: K,
            bars: [[]],
            nobar: true,
            aria: `Key signature of ${keyName(K)} in treble and bass clef`
          })
        : null
  };
}
