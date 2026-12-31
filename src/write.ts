/* Studio — writing: tools that change a progression and say why the change works, and tools for working out a solo.
   The progression tools (skeleton, tritone substitution, secondary dominant, borrowed chord, relative swap, pedal point,
   question and answer, a library progression with one thing changed) each give the chords before and after and a reason
   worked out from the actual notes. The solo half has a motif with its transforms and a plan for a solo chorus by chorus.
   Then the Write page itself as plain data. Pure functions over plain data: no DOM, no audio. */
import { T, type Cell, type Midi, type PitchClass, type Tuning } from './theory';
import { MAJORLIKE, PRESETS, WRITE_IDEAS, WRITE_XF, WRITE_ARCS, WRITE_LENS, WRITE_MOTIFS, IMP_DRILLS, CATS } from './data';
import { MOTIF_HI, MOTIF_LO, MOTIF_MAX, type AppState, type MotifNote, type ProgItem, type ProgState } from './state';
import type { Dot, OverlayItem } from './draw/geometry';
import type { ChipItem, Opt, OptGroup, Rich, RootsProps, WriteBlock, WriteCard, WriteTopProps } from './ui/types';
import * as PG from './prog';
import * as IM from './improv';
import * as SH from './shapes';

/* ---------------- Types ---------------- */
/** What a chord does in its key. */
export type ChordFn = 'home' | 'away' | 'tension' | 'colour';
/** What the Write page holds for this visit besides the saved choices. */
export interface WriteSession {
  /** the chord picked on the Before row (−1: the tool's own choice) and the variant picked (which borrowed chord …) */
  target: number;
  opt: number;
  /** the chord chosen for each step of the skeleton */
  sk: number[];
  /** the library progression on show, and which of its possible changes */
  lib: number;
  chg: number;
  /** the idea whose result is in the session now ('' when none), so that Undo is offered */
  applied: string;
}
export const newWrite = (): WriteSession => ({ target: -1, opt: 0, sk: [0, 0, 0, 0], lib: 0, chg: 0, applied: '' });
/** Notes for the instrument: the chord's notes, and the ones to mark as squares. */
export interface ShowNotes {
  root: PitchClass;
  /** every note, with its name */
  notes: { pc: PitchClass; n: string; iv: string }[];
  hot: PitchClass[];
  cap: string;
}
/** A tool's result: the chords before and after, what changed, and the reason. */
export interface Tool {
  ok: boolean;
  /** why the tool does not apply here ('' when it does) */
  none: string;
  /** the progression the tool worked on (the session's, or a library progression in the session's key) */
  P: ProgState;
  before: ProgItem[];
  after: ProgItem[];
  /** the chords of After that are new or changed */
  chg: number[];
  /** the chords of Before that can be picked, and the one in use */
  targets: number[];
  target: number;
  /** the variants on offer and the one in use */
  opts: string[];
  opt: number;
  optLabel: string;
  why: Rich;
  /** a numeral to print on a card of After in place of its own ("V7 of ii") */
  labels: Record<number, string>;
  /** the bass note held under every chord of After ('' when the bass follows the chords) */
  over: string;
  /** what Apply changes besides the chords */
  set: Partial<Pick<ProgState, 'bass' | 'mode' | 'sev' | 'from'>>;
  show: ShowNotes | null;
}
/** What is being heard on the Write page: which version ('before', 'after', 'cad:2', 'arc', 'motif') and the chord or beat it is on. */
export interface WriteNow {
  tag: string;
  idx: number;
}

/* ---------------- Basics ---------------- */
const mod = (x: number): number => ((x % 12) + 12) % 12;
const b = (s: string): { b: string } => ({ b: s });
const list = (a: string[], and = 'and'): string =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + and + ' ' + a[a.length - 1];
const signed = (from: PitchClass, to: PitchClass): number => mod(to - from + 6) - 6;
const majorKey = (P: ProgState): boolean => MAJORLIKE.includes(P.mode);
const item = (P: ProgState, semi: number, q: string, beats = 4): ProgItem => ({
  semi: mod(semi),
  iv: PG.ivFor(P.mode, mod(semi)),
  q,
  b: beats
});
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const IVS_BY_SEMI = ['1', 'b2', '#1', '2', 'b3', '#2', '3', '4', 'b5', '#4', '5', 'b6', '#5', '6', 'b7', '7'];
/** A chord on the note named: the interval from the key note is chosen so that the root is spelled that way
 *  (C♭ and F♭ and double flats give way to their plain names). */
const itemNamed = (P: ProgState, want: string, q: string, beats: number): ProgItem => {
  const name = /bb|##|^[CF]b$|^[EB]#$/.test(want) ? FLAT_NAMES[T.pc(want)] : want,
    semi = mod(T.pc(name) - T.pc(P.key)),
    iv = IVS_BY_SEMI.find(x => x in T.IV && T.semi(x) === semi && T.spell(P.key, x) === name);
  return { semi, iv: iv || PG.ivFor(P.mode, semi), q, b: beats };
};
/** A chord without the shape or rhythm the player chose for the one it replaces. */
const bare = (it: ProgItem): ProgItem => ({ semi: it.semi, iv: it.iv, q: it.q, b: it.b });
const withItems = (P: ProgState, items: ProgItem[]): ProgState => ({ ...P, items });
const infoOf = (P: ProgState, it: ProgItem): IM.ChordInfo => IM.chordInfo(withItems(P, [it]), 0) as IM.ChordInfo;
const nameOf = (P: ProgState, it: ProgItem): string => T.chordName(PG.chordRoot(P.key, it), it.q);
const rootName = (P: ProgState, it: ProgItem): string => T.pretty(PG.chordRoot(P.key, it));
const numeralOf = (it: ProgItem): string => T.numeral(it.iv, it.q);
/** The total length of a progression in beats. */
export const beatsOf = (items: ProgItem[]): number => items.reduce((a, it) => a + it.b, 0);
/** The name of a pitch class as the key spells it. */
const keyNote = (P: ProgState, pc: PitchClass): string => IM.naming(P, null)(pc).n;
const tonicItem = (P: ProgState): ProgItem => {
  const own = P.items.find(it => it.semi === 0),
    d = PG.dia(P)[0];
  return item(P, 0, own ? own.q : d ? d.q : majorKey(P) ? 'maj' : 'min');
};

/* ---------------- What a chord does ---------------- */
/** The job of a chord in the key: home, away, tension; in a modal key the chords that carry the mode's note are its colour. */
export function chordFn(P: ProgState, it: ProgItem): ChordFn {
  if (it.semi === 0) return 'home';
  const ch = T.CH[it.q],
    sc = T.SC[PG.keyScale(P.mode)],
    kp = IM.keyPcs(P),
    rpc = mod(T.pc(P.key) + it.semi),
    pcs = ch.pcset.map(x => (x + rpc) % 12),
    d = sc.semis.indexOf(it.semi);
  if (d >= 0 && pcs.every(p => kp.has(p))) {
    const job = IM.jobOf(P, d, pcs);
    return job.startsWith('Home')
      ? 'home'
      : job.startsWith('Tension') || job === 'Unstable'
        ? 'tension'
        : job === 'Colour of the mode'
          ? 'colour'
          : 'away';
  }
  // from outside the key: a chord with a tritone in it pulls somewhere; any other is a trip away
  return T.isDom(it.q) || ['dim', 'm7b5', 'dim7', 'aug', 'aug7'].includes(it.q) ? 'tension' : 'away';
}
/** The key's own chords (triads or sevenths, as the session has them) as progression chords. */
export const keyItems = (P: ProgState): ProgItem[] => PG.dia(P).map(d => ({ semi: d.semi, iv: d.iv, q: d.q, b: 4 }));
/** The key's chords, one row each: numeral, name, job and the mode that starts on it. */
export function keyChords(P: ProgState): { head: string[]; rows: Rich[][]; note: string } {
  const sc = T.SC[PG.keyScale(P.mode)],
    kp = [...IM.keyPcs(P)],
    modal = !['major', 'aeolian', 'harmmin'].includes(P.mode);
  const dia = T.diatonic(PG.keyScale(P.mode), true);
  const rows = dia.map((dc, d): Rich[] => {
    const root = T.spell(P.key, dc.iv),
      rpc = T.pc(root),
      pcs = T.CH[dc.q].pcset.map(x => (x + rpc) % 12),
      rel = kp
        .map(p => mod(p - rpc))
        .sort((x, y) => x - y)
        .join(','),
      m = T.SCALES.find(
        s =>
          s.semis
            .slice()
            .sort((x, y) => x - y)
            .join(',') === rel
      );
    return [[T.numeral(dc.iv, dc.q)], [b(T.chordName(root, dc.q))], [IM.jobOf(P, d, pcs)], [m ? IM.shortScale(m.name) : '—']];
  });
  const ch = modal ? IM.charPc(P) : null;
  return {
    head: ['', 'Chord', 'Job', 'Its mode'],
    rows,
    note: modal
      ? `Home lets a phrase end. Colour chords carry ${ch != null ? keyNote(P, ch) + ', ' : ''}the note that makes ${sc.name} sound like itself. Away chords are for travelling.`
      : 'Home chords let a phrase end. Leaving chords want to go somewhere. Tension chords want to resolve: the strongest progressions walk home → leaving → tension → home.'
  };
}

/* ---------------- The progression tools ---------------- */
const blank = (P: ProgState): Tool => ({
  ok: false,
  none: '',
  P,
  before: P.items,
  after: P.items,
  chg: [],
  targets: [],
  target: -1,
  opts: [],
  opt: 0,
  optLabel: '',
  why: [],
  labels: {},
  over: '',
  set: {},
  show: null
});
const EMPTY = 'There are no chords in the session yet. Start with the skeleton, or pick a progression under Reference → Progressions.';
const showOf = (c: IM.ChordInfo, hot: PitchClass[], cap: string): ShowNotes => ({
  root: c.rpc,
  notes: c.tones.map(t => ({ pc: t.pc, n: t.n, iv: t.iv })),
  hot,
  cap
});
/** The name of a library progression with the same roots and the same major or minor chords, if there is one. */
export function libMatch(P: ProgState, items: ProgItem[]): string {
  const fam = (q: string): string => {
    const p = T.CH[q].pcset;
    return p.includes(4) ? 'M' : p.includes(3) ? 'm' : 'o';
  };
  const sig = items.map(it => it.semi + fam(it.q)).join(' ');
  const hit = PRESETS.find(p => p.mode === P.mode && p.items.map(([s, q]) => s + fam(q)).join(' ') === sig);
  return hit ? hit.name : '';
}

/** Tritone substitution: a dominant chord swapped for the dominant three whole tones away, which has the same 3rd and 7th. */
export function tritone(P: ProgState, target = -1): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  const targets = P.items.map((it, i) => (T.isDom(it.q) ? i : -1)).filter(i => i >= 0);
  if (!targets.length)
    return {
      ...t0,
      none: 'No chord here has both a major 3rd and a ♭7th, and those two notes are what a tritone substitute shares. Make a chord a dominant 7th first: the secondary dominant tool does that.'
    };
  const t = targets.includes(target) ? target : targets[targets.length - 1],
    old = P.items[t],
    // spelled a diminished fifth above the chord it replaces: G7 gives way to D♭7, not C♯7
    neu = itemNamed(P, T.spell(PG.chordRoot(P.key, old), 'b5'), '7', old.b),
    after = P.items.map((it, i) => (i === t ? neu : it));
  const a = infoOf(P, old),
    c = infoOf(P, neu),
    a3 = a.third as IM.Tone,
    a7 = a.seventh as IM.Tone,
    c3 = c.third as IM.Tone,
    c7 = c.seventh as IM.Tone;
  const respell = [
    [a3, c7],
    [a7, c3]
  ]
    .filter(([x, y]) => x.n !== y.n)
    .map(([x, y]) => `${x.n} as ${y.n}`);
  const why: Rich = [
    b(a.name),
    ' and ',
    b(c.name),
    ' share their two restless notes, ',
    b(`${a3.n} and ${a7.n}`),
    respell.length ? ` (${c.name} spells ${list(respell)})` : '',
    `: the ${a3.role} of one is the ${c7.role} of the other.`
  ];
  if (n > 1) {
    const nx = P.items[(t + 1) % n],
      pv = P.items[(t - 1 + n) % n],
      x = infoOf(P, nx);
    if (x.rpc === mod(a.rpc + 5)) {
      const walk = [
        mod(T.pc(PG.chordRoot(P.key, pv)) - c.rpc) === 1 && n > 2 ? rootName(P, pv) : '',
        T.pretty(c.root),
        T.pretty(x.root)
      ].filter(Boolean);
      why.push(` So ${c.name} pulls to ${x.name} just as hard, and the bass now slides `, b(walk.join(', ')), ' by half steps.');
    } else
      why.push(` ${c.name} wants to fall a half step, to a chord on ${keyNote(P, mod(c.rpc - 1))}; here it moves to ${x.name} instead.`);
  }
  return {
    ...t0,
    ok: true,
    after,
    chg: [t],
    targets,
    target: t,
    why,
    show: showOf(c, [c3.pc, c7.pc], `${c.name}. Squares: ${c3.n} and ${c7.n}, the two notes it shares with ${a.name}.`)
  };
}

/** Secondary dominant: the V7 of a chosen chord placed in front of it. The chord before it becomes that dominant when it already
 *  stands on the right root; otherwise the dominant takes the second half of the chord before. */
export function secdom(P: ProgState, target = -1): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  const prev = (i: number): number => (i - 1 + n) % n;
  const can = (i: number): boolean => {
    const t = P.items[i],
      p = P.items[prev(i)],
      pcs = T.CH[t.q].pcset;
    if (t.semi === 0 || !pcs.includes(7) || !(pcs.includes(3) || pcs.includes(4))) return false;
    if (p.semi === mod(t.semi + 7) && T.isDom(p.q)) return false;
    return p.semi === mod(t.semi + 7) ? n > 1 : p.b >= 2 || t.b >= 2;
  };
  const targets = P.items.map((_, i) => i).filter(can);
  if (!targets.length)
    return {
      ...t0,
      none: 'No chord here can take a secondary dominant. It goes in front of a major or minor chord other than the home chord, and every such chord here already has its dominant in front of it.'
    };
  const ti = targets.includes(target) ? target : targets[0],
    t = P.items[ti],
    pi = prev(ti),
    p = P.items[pi],
    dsemi = mod(t.semi + 7);
  let after: ProgItem[], at: number;
  if (n > 1 && p.semi === dsemi) {
    // the chord before already stands a fifth above: it only has to become a dominant 7th
    at = pi;
    after = P.items.map((it, i) => (i === pi ? item(P, dsemi, '7', p.b) : it));
  } else if (p.b >= 2) {
    const h = Math.floor(p.b / 2);
    after = P.items.map((it, i) => (i === pi ? { ...it, b: it.b - h } : it));
    at = pi + 1;
    after.splice(at, 0, item(P, dsemi, '7', h));
  } else {
    const h = Math.floor(t.b / 2);
    after = P.items.map((it, i) => (i === ti ? { ...it, b: it.b - h } : it));
    at = ti;
    after.splice(at, 0, item(P, dsemi, '7', h));
  }
  const v = infoOf(P, after[at]),
    x = infoOf(P, t),
    third = v.third as IM.Tone,
    out = v.outside.map(o => o.n);
  const why: Rich = [
    b(v.name),
    ' is the V7 of ',
    b(x.name),
    '. Its 3rd, ',
    b(third.n),
    `, sits a semitone below ${T.pretty(x.root)}`,
    out.length ? `, and ${list(out)} ${out.length > 1 ? 'are' : 'is'} from outside the key` : '',
    `, so ${x.name} now sounds like an arrival and not a step along the way.`
  ];
  return {
    ...t0,
    ok: true,
    after,
    chg: [at],
    targets,
    target: ti,
    why,
    labels: { [at]: 'V7 of ' + numeralOf(t) },
    show: showOf(
      v,
      [third.pc, ...v.outside.map(o => o.pc)],
      `${v.name}. Squares: ${list([...new Set([third.n, ...out])])}: its 3rd, which leads into ${T.pretty(x.root)}${out.length ? ', and what it brings from outside the key' : ''}.`
    )
  };
}

/** The chords the parallel key lends, for the chord on each degree: [semitones above the key note of the chord replaced,
 *  semitones of the borrowed chord, its type with sevenths, its type as a triad, what it is]. */
const LEND_MAJOR: [number, number, string, string, string][] = [
  [5, 5, 'm6', 'min', 'the minor iv'],
  [2, 2, 'm7b5', 'dim', 'the half-diminished ii'],
  [2, 5, 'm6', 'min', 'the minor iv'],
  [7, 5, 'm6', 'min', 'the minor iv, a softer way home than the V'],
  [7, 10, '7', 'maj', 'the ♭VII, the “backdoor” way home'],
  [9, 8, 'maj7', 'maj', 'the ♭VI'],
  [4, 3, 'maj7', 'maj', 'the ♭III'],
  [11, 10, '7', 'maj', 'the ♭VII']
];
const LEND_MINOR: [number, number, string, string, string][] = [
  [5, 5, '7', 'maj', 'the major IV'],
  [7, 7, '7', '7', 'the major V, as a dominant 7th'],
  [2, 2, 'm7', 'min', 'the minor ii'],
  [0, 0, 'maj', 'maj', 'the major I, to end on (a Picardy third)']
];
/** Borrowed chord: a chord of the key swapped for its counterpart in the parallel key (the minor on the same key note, or the major). */
export function borrow(P: ProgState, target = -1, opt = 0): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  const major = majorKey(P),
    kp = IM.keyPcs(P),
    kpc = T.pc(P.key),
    par = `${T.pretty(P.key)} ${major ? 'minor' : 'major'}`;
  const offers = (i: number): { it: ProgItem; what: string }[] => {
    const t = P.items[i];
    return (major ? LEND_MAJOR : LEND_MINOR)
      .filter(
        l =>
          l[0] === t.semi &&
          (l[1] !== 0 || i === n - 1) &&
          // only a chord of the key has a counterpart in the parallel key; the V gives way only when it is major
          T.CH[t.q].pcset.every(x => kp.has((x + kpc + t.semi) % 12)) &&
          (!major || t.semi !== 7 || T.CH[t.q].pcset.includes(4))
      )
      .map(l => ({ it: item(P, l[1], P.sev ? l[2] : l[3], t.b), what: l[4] }))
      .filter(
        o =>
          !(o.it.semi === t.semi && o.it.q === t.q) &&
          // a chord the key already has is not borrowed
          !T.CH[o.it.q].pcset.every(x => kp.has((x + kpc + o.it.semi) % 12))
      );
  };
  const targets = P.items.map((_, i) => i).filter(i => offers(i).length);
  if (!targets.length)
    return {
      ...t0,
      none: `None of these chords has a counterpart to borrow from ${par}. The usual swaps are ${major ? 'IV or ii for the minor iv, vi for ♭VI, iii for ♭III and V for ♭VII' : 'iv for the major IV and v for the major V'}.`
    };
  // left to itself it takes the IV chord, whose minor twin is the best-known borrowed chord
  const four = targets.find(i => P.items[i].semi === 5),
    ti = targets.includes(target) ? target : four != null ? four : targets[targets.length - 1],
    os = offers(ti),
    k = Math.max(0, Math.min(os.length - 1, opt)),
    neu = os[k].it,
    old = P.items[ti],
    after = P.items.map((it, i) => (i === ti ? neu : it));
  const c = infoOf(P, neu),
    a = infoOf(P, old),
    out = c.outside,
    why: Rich = [b(c.name), ` is ${os[k].what}, borrowed from ${par}`];
  if (out.length) why.push(': ', b(list(out.map(o => o.n))), out.length > 1 ? ' are the notes it brings.' : ' is the note it brings.');
  else why.push('.');
  if (n > 1 && out.length && neu.semi !== 0) {
    const x = infoOf(P, P.items[(ti + 1) % n]),
      go = out
        .map(o => {
          const y = x.tones.map(t => ({ t, d: signed(o.pc, t.pc) })).sort((p, q) => Math.abs(p.d) - Math.abs(q.d) || p.d - q.d)[0];
          return { o, y: y.t, d: y.d };
        })
        .filter(g => Math.abs(g.d) <= 2);
    if (go.length)
      why.push(
        ' ' +
          go
            .map(g =>
              g.d === 0
                ? `${g.o.n} stays as the ${g.y.role}`
                : `${g.o.n} ${g.d > 0 ? 'rises' : 'falls'} a ${Math.abs(g.d) === 1 ? 'semitone' : 'tone'} to ${g.y.n}`
            )
            .join(', ') +
          ` as ${x.name} arrives.`
      );
  }
  const kept = c.tones.filter(t => a.tones.some(o => o.pc === t.pc)).map(t => t.n);
  return {
    ...t0,
    ok: true,
    after,
    chg: [ti],
    targets,
    target: ti,
    opts: os.map(o => nameOf(P, o.it)),
    opt: k,
    optLabel: 'Borrow',
    why,
    show: showOf(
      c,
      out.map(o => o.pc),
      `${c.name}: ${c.tones.map(t => t.n).join(', ')}. Squares: ${list(out.map(o => o.n)) || 'none'}, borrowed from ${par}.` +
        (kept.length ? ` ${list(kept)} ${kept.length > 1 ? 'are' : 'is'} shared with ${a.name}, the chord it replaces.` : '')
    )
  };
}

const LEAP = ['the same note', 'a step', 'a step', 'a third', 'a third', 'a fourth', 'a tritone'];
/** How far one root is from another, in words. */
const leap = (from: PitchClass, to: PitchClass): string => LEAP[Math.abs(signed(from, to))];
/** Relative swap: a chord swapped for a chord of the key a third away, which shares most of its notes and does the same job. */
export function relative(P: ProgState, target = -1, opt = 0): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  const offers = (i: number): ProgItem[] =>
    PG.substitutes(P, P.items[i])
      .filter(s => s.act === 'replace' && s.why.startsWith('Diatonic relative'))
      .map(s => ({ semi: s.semi, iv: s.iv, q: s.q, b: P.items[i].b }));
  const targets = P.items.map((_, i) => i).filter(i => offers(i).length);
  if (!targets.length)
    return {
      ...t0,
      none: 'None of these chords has a relative in the key: a chord of the key a third above or below that shares most of its notes.'
    };
  // left to itself it swaps a chord that leaves home: the swap that is heard most clearly
  const away = targets.find(i => chordFn(P, P.items[i]) === 'away'),
    ti = targets.includes(target) ? target : away != null ? away : targets[0],
    os = offers(ti),
    k = Math.max(0, Math.min(os.length - 1, opt)),
    neu = os[k],
    old = P.items[ti],
    after = P.items.map((it, i) => (i === ti ? neu : it));
  const a = infoOf(P, old),
    c = infoOf(P, neu),
    shared = c.tones.filter(t => a.tones.some(o => o.pc === t.pc)),
    fresh = c.tones.filter(t => !a.tones.some(o => o.pc === t.pc)),
    fa = chordFn(P, old),
    fc = chordFn(P, neu),
    JOB: Record<ChordFn, string> = {
      home: 'being home',
      away: 'leaving home',
      tension: 'pulling towards home',
      colour: 'colouring the mode'
    };
  const why: Rich = [
    b(a.name),
    ' and ',
    b(c.name),
    ` share ${shared.length === 1 ? 'one note' : shared.length + ' notes'} (`,
    b(shared.map(t => t.n).join(', ')),
    ')',
    fa === fc ? ` and do the same job: ${JOB[fc]}.` : `, but the job changes: from ${JOB[fa]} to ${JOB[fc]}.`
  ];
  if (n > 1) {
    const x = infoOf(P, P.items[(ti + 1) % n]);
    if (x.rpc !== c.rpc && x.rpc !== a.rpc)
      why.push(
        ` What changes is the bass, which now moves ${leap(c.rpc, x.rpc)} from ${T.pretty(c.root)} to ${T.pretty(x.root)} instead of ${leap(a.rpc, x.rpc)} from ${T.pretty(a.root)}.`
      );
  }
  const lib = libMatch(P, after);
  if (lib) why.push(` The result is “${lib}” from Studio’s library.`);
  return {
    ...t0,
    ok: true,
    after,
    chg: [ti],
    targets,
    target: ti,
    opts: os.map(o => nameOf(P, o)),
    opt: k,
    optLabel: 'Swap for',
    why,
    show: showOf(
      c,
      fresh.map(t => t.pc),
      `${c.name}. Squares: ${list(fresh.map(t => t.n)) || 'none'}, ${fresh.length > 1 ? 'the notes' : 'its only note'} that ${a.name} does not have.`
    )
  };
}

/** Pedal point: the band's bass holds the key note under every chord. The chords do not change. */
export function pedal(P: ProgState): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  if (P.bass === 'pedal')
    return {
      ...t0,
      none: 'The bass is already holding the key note under every chord. To let it move again, choose another line on the Bass page, under Band.'
    };
  if (P.items.every(it => it.semi === 0))
    return { ...t0, none: 'A pedal point needs chords that move above it. Every chord here already stands on the key note.' };
  const key = T.pretty(P.key),
    kpc = T.pc(P.key),
    seen = new Set<string>(),
    roles: string[] = [];
  P.items.forEach(it => {
    const c = infoOf(P, it);
    if (seen.has(c.name) || c.rpc === kpc) return;
    seen.add(c.name);
    roles.push(`the ${IM.roleName(IM.naming(P, c)(kpc).civ)} of ${c.name}`);
  });
  return {
    ...t0,
    ok: true,
    chg: P.items.map((it, i) => (it.semi === 0 ? -1 : i)).filter(i => i >= 0),
    why: [
      'No chord changes. The bass stops following the roots and holds ',
      b(key),
      `, the key note, in eighth notes. ${key} is ${list(roles.slice(0, 4))}${roles.length > 4 ? ', and so on' : ''}. A held bass note under moving chords builds pressure: it sounds like an intro, or the bars before a chorus. Let the bass move again when the section changes.`
    ],
    over: key,
    set: { bass: 'pedal' },
    show: { root: kpc, notes: [{ pc: kpc, n: key, iv: '1' }], hot: [], cap: `One bass note for the whole progression: ${key}.` }
  };
}

/** Question and answer: the progression twice, the first time with an open ending and the second time ending on the home chord. */
export function qa(P: ProgState): Tool {
  const t0 = blank(P),
    n = P.items.length;
  if (!n) return { ...t0, none: EMPTY };
  const total = beatsOf(P.items);
  if (total > 64)
    return {
      ...t0,
      none: 'This progression is longer than sixteen bars. Question and answer works on a phrase short enough to hear twice.'
    };
  if (P.items.every(it => it.semi === 0))
    return { ...t0, none: 'Every chord here is the home chord, so there is no open ending to answer. Add a chord that leaves home first.' };
  const home = tonicItem(P),
    last = P.items[n - 1],
    q = P.items.map(bare),
    a = P.items.map(bare);
  let chg: number[], why: Rich;
  const bars = (x: number): string => (x % 4 ? x + ' beats' : x / 4 === 1 ? 'bar' : x / 4 + ' bars');
  if (last.semi !== 0) {
    // an open ending already: the answer squeezes its last two bars into one and lands on the home chord
    let k = n,
      sum = 0;
    while (k > 0 && sum < 8) sum += a[--k].b;
    if (sum === 8 && a.slice(k).every(it => it.b >= 2)) {
      for (let j = k; j < n; j++) a[j].b = a[j].b / 2;
      a.push({ ...home, b: 4 });
      chg = a.map((_, j) => j).slice(k);
    } else if (last.b >= 2) {
      const h = Math.floor(last.b / 2);
      a[n - 1].b = last.b - h;
      a.push({ ...home, b: h });
      chg = [n - 1, n];
    } else {
      a[n - 1] = { ...home, b: last.b };
      chg = [n - 1];
    }
    why = [
      `The first ${bars(total)} stop on `,
      b(nameOf(P, last)),
      ': an open ending, a question. The second time the same chords reach ',
      b(nameOf(P, home)),
      ' in the last bar: a closed ending, the answer. The chords are the same; what changes is where the phrase stops.'
    ];
    return { ...t0, ok: true, after: q.concat(a), chg: chg.map(j => j + n), why };
  }
  // it ends at home: the first time round stops on the dominant instead, and the second time answers it
  const dom = item(P, 7, P.sev || !majorKey(P) ? '7' : 'maj', last.b);
  q[n - 1] = dom;
  why = [
    'The progression ends on ',
    b(nameOf(P, last)),
    ', a closed ending. The first time round it now stops on ',
    b(nameOf(P, dom)),
    ` instead: an open ending, a question that the second ${bars(total)} answer by arriving home.`
  ];
  return { ...t0, ok: true, after: q.concat(a), chg: [n - 1], why };
}

/** The chords offered for each step of the skeleton: the key's chords sorted by job, with one or two visitors. */
export function skelRows(P: ProgState): { label: string; fn: ChordFn; items: ProgItem[] }[] {
  const dia = keyItems(P),
    by = (f: ChordFn): ProgItem[] => dia.filter(it => chordFn(P, it) === f),
    modal = !['major', 'aeolian', 'harmmin'].includes(P.mode);
  const home = by('home'),
    away = by('away'),
    tension = by(modal ? 'colour' : 'tension');
  const add = (row: ProgItem[], it: ProgItem): void => {
    if (!row.concat(dia).some(x => x.semi === it.semi && x.q === it.q)) row.push(it);
  };
  if (P.mode === 'major') {
    add(tension, item(P, 1, '7')); // the tritone substitute of the V7
    add(away, item(P, 5, P.sev ? 'm6' : 'min')); // the minor iv, borrowed from the parallel minor
  }
  if (P.mode === 'aeolian') add(tension, item(P, 7, '7')); // the major V of the harmonic minor
  return [
    { label: 'Home', fn: 'home' as ChordFn, items: home },
    { label: 'Away', fn: 'away' as ChordFn, items: away },
    { label: modal ? 'Colour' : 'Tension', fn: (modal ? 'colour' : 'tension') as ChordFn, items: tension },
    { label: 'Home', fn: 'home' as ChordFn, items: home }
  ].filter(r => r.items.length);
}
/** Skeleton builder: one chord for each step of home → away → tension → home. sk: the chord chosen in each row. */
export function skel(P: ProgState, sk: number[] = []): Tool {
  const rows = skelRows(P),
    after = rows.map((r, i) => bare(r.items[Math.max(0, Math.min(r.items.length - 1, sk[i] || 0))]));
  const modal = rows.some(r => r.fn === 'colour');
  return {
    ...blank(P),
    ok: true,
    before: [],
    after,
    why: [
      'Every progression is a trip: ',
      b(modal ? 'home, away, colour, home' : 'home, away, tension, home'),
      '. Choose one chord for each step. Any choice from a row does that row’s job, which is what “function” means.'
    ]
  };
}

/** The library progression i as a progression in the session's key, tempo and band. */
export function libProg(P: ProgState, i: number): ProgState {
  const p = PRESETS[i] || PRESETS[0];
  return {
    ...P,
    mode: p.mode,
    sev: p.items.some(([, q]) => T.CH[q].pcset.length > 3),
    sel: 0,
    items: p.items.map(([s, q, beats]) => ({ semi: s, iv: PG.ivFor(p.mode, s), q, b: beats }))
  };
}
/** Every single change the substitution tools can make to a progression, each with a label. */
export function changes(P: ProgState): { label: string; tool: Tool }[] {
  const out: { label: string; tool: Tool }[] = [],
    count: Record<string, number> = {},
    put = (kind: string, t: Tool): void => {
      if (!t.ok) return;
      const i = t.chg[0],
        was = t.after.length === t.before.length ? nameOf(P, t.before[i]) + ' → ' : nameOf(P, t.after[i + 1] || t.after[0]) + ' gets ',
        label = `${kind}: ${was}${nameOf(P, t.after[i])}`;
      // a change that reads the same as one already listed (the same chord in another bar) is offered once; four of a kind at most
      if (out.some(o => o.label === label) || (count[kind] || 0) >= 4) return;
      count[kind] = (count[kind] || 0) + 1;
      out.push({ label, tool: t });
    };
  tritone(P).targets.forEach(i => put('Tritone', tritone(P, i)));
  secdom(P).targets.forEach(i => put('Secondary dominant', secdom(P, i)));
  borrow(P).targets.forEach(i => borrow(P, i).opts.forEach((_, k) => put('Borrowed', borrow(P, i, k))));
  relative(P).targets.forEach(i => relative(P, i).opts.forEach((_, k) => put('Relative', relative(P, i, k))));
  return out;
}
/** A library progression with one thing changed. */
export function libTool(P: ProgState, lib: number, chg: number): Tool {
  const L = libProg(P, lib),
    cs = changes(L),
    p = PRESETS[lib] || PRESETS[0];
  if (!cs.length)
    return {
      ...blank(L),
      none: `The substitution tools find nothing to change in “${p.name}”. Choose another progression.`
    };
  const k = Math.max(0, Math.min(cs.length - 1, chg)),
    t = cs[k].tool;
  return {
    ...t,
    targets: [],
    opts: cs.map(c => c.label),
    opt: k,
    optLabel: 'Change',
    set: { mode: L.mode, sev: L.sev, from: p.name + ', changed' }
  };
}

/** The tool on show, worked out for the session as it stands. Null when the idea on show is not a progression tool. */
export function toolOf(S: AppState, W: WriteSession): Tool | null {
  if (S.write.half !== 'prog') return null;
  const P = S.prog;
  switch (S.write.pidea) {
    case 'skel':
      return skel(P, W.sk);
    case 'lib':
      return libTool(P, W.lib, W.chg);
    case 'tritone':
      return tritone(P, W.target);
    case 'secdom':
      return secdom(P, W.target);
    case 'borrow':
      return borrow(P, W.target, W.opt);
    case 'relative':
      return relative(P, W.target, W.opt);
    case 'pedal':
      return pedal(P);
    case 'qa':
      return qa(P);
    default:
      return null;
  }
}

/* ---------------- Cadences and forms ---------------- */
/** A cadence: its name, its two chords and what it does. */
export interface Cadence {
  name: string;
  items: [ProgItem, ProgItem];
  text: string;
}
/** The key the cadences are spelled in: plain major on the session's key note when its key is major-like, else natural minor. */
const cadKey = (P: ProgState): ProgState => ({ ...P, mode: majorKey(P) ? 'major' : 'aeolian' });
/** Five ways to end a phrase, in the session's key: those of a major key, or their counterparts in a minor one. */
export function cadences(P: ProgState): Cadence[] {
  const major = majorKey(P),
    Q = cadKey(P),
    it = (semi: number, q: string): ProgItem => item(Q, semi, q),
    nm = (x: ProgItem): string => nameOf(Q, x),
    key = T.pretty(P.key),
    kpc = T.pc(P.key);
  const I = it(0, major ? 'maj' : 'min'),
    V = it(7, '7'),
    six = major ? it(9, 'min') : it(8, 'maj');
  return [
    {
      name: 'Authentic',
      items: [V, I],
      text: `A full stop. The leading note ${keyNote({ ...Q, mode: major ? 'major' : 'harmmin' }, mod(kpc + 11))} rises to ${key}.`
    },
    { name: 'Plagal', items: [it(5, major ? 'maj' : 'min'), I], text: 'The “Amen”. Softer: there is no leading note.' },
    { name: 'Half', items: [it(2, major ? 'm7' : 'm7b5'), V], text: 'A comma. It stops on the V and wants to go on.' },
    { name: 'Deceptive', items: [V, six], text: `Promises ${nm(I)} and lands on ${nm(six)}. It buys you four more bars.` },
    major
      ? { name: 'Backdoor', items: [it(10, '7'), I], text: '♭VII7 to I. It arrives from below, bluesy and relaxed.' }
      : {
          name: 'Modal',
          items: [it(10, 'maj'), I],
          text: `♭VII to i. No leading note: ${keyNote(Q, mod(kpc + 10))} steps up a whole tone to ${key}, the sound of rock and folk in a minor key.`
        }
  ];
}
/** A cadence as a two-bar progression to hear, with the session's tempo and band. */
export const cadenceProg = (P: ProgState, c: Cadence): ProgState => ({ ...cadKey(P), sel: 0, items: c.items.map(bare) });
/** Forms worth knowing, with the 12-bar blues and the turnaround spelled in the session's key. */
export function forms(P: ProgState): { head: string; text: string }[] {
  const Q = { ...P, mode: 'major' },
    n = (semi: number, q: string): string => nameOf(Q, item(Q, semi, q)),
    I7 = n(0, '7'),
    IV7 = n(5, '7'),
    V7 = n(7, '7');
  return [
    {
      head: '12-bar blues',
      text: `Three lines of four bars: ${I7} ×4 | ${IV7} ×2, ${I7} ×2 | ${V7}, ${IV7}, ${I7}, ${V7}. The last bar turns it round to the top.`
    },
    {
      head: 'AABA, 32 bars',
      text: 'Eight bars, said twice; an eight-bar bridge that goes somewhere else; then the first eight again. The form of most jazz standards.'
    },
    {
      head: 'Verse and chorus',
      text: 'The verse tells the story over calmer chords. The chorus puts the title on the home chord, usually higher and louder.'
    },
    {
      head: 'A four-chord loop',
      text: 'Four chords of a bar or two each, repeated for the whole song. The interest comes from the melody and from what the band adds each time round.'
    },
    {
      head: 'Turnaround',
      text: `The last two bars of a form, built to lead back to its first bar: ${n(0, 'maj')}, ${n(9, 'min')}, ${n(2, 'min')}, ${V7} is the classic one in ${T.pretty(P.key)} major.`
    },
    {
      head: 'Question and answer',
      text: 'Two phrases of the same length: the first ends away from home, the second ends on it. The tool of that name in this list builds one.'
    }
  ];
}

/* ---------------- The motif ---------------- */
/** A bar in sixteenths. */
export const BAR = 16;
const keySemis = (P: ProgState): number[] => T.SC[PG.keyScale(P.mode)].semis;
/** Semitones above the key note of scale step d (0 is the key note, 7 the one an octave up, −1 the step below). */
export const degSemi = (P: ProgState, d: number): number => {
  const s = keySemis(P),
    n = s.length;
  return 12 * Math.floor(d / n) + s[((d % n) + n) % n];
};
export const degPc = (P: ProgState, d: number): PitchClass => mod(T.pc(P.key) + degSemi(P, d));
/** The pitch the key note of the motif is played at on each instrument. */
export const motifBase = (S: AppState): Midi => {
  const pc = T.pc(S.prog.key);
  return S.inst === 'bass' ? 40 + ((pc + 8) % 12) : S.inst === 'guitar' ? 52 + ((pc + 8) % 12) : pc <= 5 ? 60 + pc : 48 + pc;
};
const sortNotes = (m: MotifNote[]): MotifNote[] => m.slice().sort((x, y) => x.s - y.s);
/** A motif kept inside one bar and inside the grid: notes that start past the bar line are dropped, the others end at it or
 *  at the next note, and a note pushed off the grid moves an octave back onto it. */
const fit = (m: MotifNote[]): MotifNote[] => {
  const ns = sortNotes(m.filter(n => n.s >= 0 && n.s < BAR));
  return ns.map((n, i) => {
    let d = n.d;
    while (d > MOTIF_HI) d -= 7;
    while (d < MOTIF_LO) d += 7;
    return { s: n.s, l: Math.max(1, Math.min(n.l, (i + 1 < ns.length ? ns[i + 1].s : BAR) - n.s)), d };
  });
};
/** What a transform makes of a motif. Pitches move by scale steps, so they stay in the key; every result fits in one bar. */
export function transform(m: MotifNote[], xf: string): MotifNote[] {
  const src = sortNotes(m);
  if (!src.length) return [];
  const s0 = src[0].s,
    d0 = src[0].d;
  switch (xf) {
    case 'sequp':
      return fit(src.map(n => ({ ...n, d: n.d + 1 })));
    case 'seqdown':
      return fit(src.map(n => ({ ...n, d: n.d - 1 })));
    case 'invert':
      return fit(src.map(n => ({ ...n, d: 2 * d0 - n.d })));
    case 'retro':
      return fit(src.map((n, i) => ({ ...n, d: src[src.length - 1 - i].d })));
    case 'displace':
      return fit(src.map(n => ({ ...n, s: n.s + 4 })));
    case 'fragment': {
      // the last two notes, said twice: once in each half of the bar
      const tail = src.slice(-2),
        gap = tail.length > 1 ? Math.min(6, tail[1].s - tail[0].s) : 0,
        at = Math.min(s0 % 8, 8 - gap - 1),
        once = tail.map((n, i) => ({ s: at + i * gap, l: i === tail.length - 1 ? Math.min(n.l, 8 - at - i * gap) : gap, d: n.d }));
      return fit(once.concat(once.map(n => ({ ...n, s: n.s + 8 }))));
    }
    case 'augment':
      return fit(src.map(n => ({ s: (n.s - s0) * 2, l: n.l * 2, d: n.d })));
    case 'diminish': {
      let end = s0;
      return fit(
        src.map(n => {
          const s = Math.max(end, s0 + Math.floor((n.s - s0) / 2)),
            l = Math.max(1, Math.floor(n.l / 2));
          end = s + l;
          return { s, l, d: n.d };
        })
      );
    }
    default:
      return fit(src);
  }
}
/** Tap a cell of the motif's grid: a note there is taken off; an empty cell gets a note of the chosen length, and whatever it
 *  would sound over makes room. msg: why nothing changed. */
export function editMotif(m: MotifNote[], s: number, d: number, len: number): { motif: MotifNote[]; msg: string } {
  if (!Number.isInteger(s) || !Number.isInteger(d) || s < 0 || s >= BAR || d < MOTIF_LO || d > MOTIF_HI) return { motif: m, msg: '' };
  const hit = m.find(n => n.d === d && s >= n.s && s < n.s + n.l);
  if (hit) return m.length > 1 ? { motif: m.filter(n => n !== hit), msg: '' } : { motif: m, msg: 'A motif needs at least one note' };
  const l = Math.max(1, Math.min(len, BAR - s)),
    rest = m.filter(n => !(n.s >= s && n.s < s + l)).map(n => (n.s < s && n.s + n.l > s ? { ...n, l: s - n.s } : n));
  if (rest.length >= MOTIF_MAX) return { motif: m, msg: `A motif holds ${MOTIF_MAX} notes at most: take one off first` };
  return { motif: sortNotes(rest.concat({ s, l, d })), msg: '' };
}
/** The chord the motif is heard over, and the one its answer is heard over: the chord selected and the one after it. */
export function motifChords(P: ProgState): { a: IM.ChordInfo | null; c: IM.ChordInfo | null } {
  const n = P.items.length;
  if (!n) return { a: null, c: null };
  const i = Math.max(0, Math.min(n - 1, P.sel));
  return { a: IM.chordInfo(P, i), c: IM.chordInfo(P, (i + 1) % n) };
}
/** What a transform did, and what its notes are over the chord they are heard on. */
export function motifText(P: ProgState, m: MotifNote[], xf: string): string {
  const out = transform(m, xf),
    src = sortNotes(m),
    { a, c } = motifChords(P),
    nm = IM.naming(P, c),
    names = (x: MotifNote[]): string => x.map(n => nm(degPc(P, n.d)).n).join(' '),
    key = IM.keyName(P),
    first = nm(degPc(P, src[0].d)).n;
  let s = '';
  switch (xf) {
    case 'repeat':
      s =
        c && a && c.name !== a.name
          ? `${names(out)} again, now over ${c.name}: the same notes mean something new because the chord moved.`
          : `${names(out)}, said twice. Repetition is what turns a few notes into a motif.`;
      break;
    case 'sequp':
    case 'seqdown':
      s = `The shape moves ${xf === 'sequp' ? 'up' : 'down'} one step of ${key}: ${names(out)}. A sequence keeps the shape and the rhythm, so the ear follows it.`;
      break;
    case 'invert':
      s = `Every step is turned upside down around the first note, ${first}: what went up a third now goes down a third. ${names(out)}.`;
      break;
    case 'retro':
      s = `The notes in reverse order on the same rhythm: ${names(out)}.`;
      break;
    case 'displace':
      s =
        `The same notes one beat later` +
        (out.length < src.length
          ? ', so the last of them falls off the end of the bar.'
          : out[out.length - 1].l < src[src.length - 1].l
            ? ', so the last one is cut short at the bar line.'
            : '. Moving a motif against the beat is the cheapest way to make it new.');
      break;
    case 'fragment':
      s = `Only the tail, ${names(src.slice(-2))}, said twice. Short pieces of a motif are how a solo gets busier without new material.`;
      break;
    case 'augment':
      s =
        'Every note twice as long' +
        (out.length < src.length ? `, so only the first ${out.length === 1 ? 'one fits' : out.length + ' fit'} in the bar.` : '.') +
        ' Use it to cool down after a busy passage.';
      break;
    case 'diminish':
      s = 'Every note half as long: the motif takes half the time and leaves room after it. Use it to build.';
      break;
  }
  if (c && out.length) {
    const role = (n: MotifNote): string => IM.roleName(nm(degPc(P, n.d)).civ),
      f = out[0],
      l = out[out.length - 1],
      tones = new Set(c.tones.map(t => t.pc)),
      pass = [...new Set(out.map(n => degPc(P, n.d)))].filter(p => !tones.has(p) && tones.has(mod(p - 1)));
    s +=
      ` Over ${c.name} it starts on ${nm(degPc(P, f.d)).n}, the ${role(f)}` +
      (out.length > 1 ? `, and ends on ${nm(degPc(P, l.d)).n}, the ${role(l)}.` : '.');
    if (pass.length)
      s += ` ${list(pass.map(p => nm(p).n))} ${pass.length > 1 ? 'sit' : 'sits'} a semitone above a note of the chord there: pass through ${pass.length > 1 ? 'them' : 'it'} and do not rest.`;
  }
  return s;
}
/** Where a set of pitches sits best on a neck: inside one hand position (five frets) when they fit one, as near fret 5 as they can be. */
export function placeNotes(t: Tuning, frets: number, midis: Midi[]): Map<Midi, Cell> {
  const out = new Map<Midi, Cell>(),
    uniq = [...new Set(midis)],
    cand = (m: Midi): Cell[] => t.midi.map((o, s): Cell => [s, m - o]).filter(([, f]) => f >= 0 && f <= frets);
  const starts = Array.from({ length: Math.max(1, frets - 3) }, (_, a) => a).sort((x, y) => Math.abs(x - 4) - Math.abs(y - 4) || x - y);
  for (const a of starts) {
    const cells = uniq.map(m => cand(m).filter(([, f]) => f >= a && f <= a + 4)[0]);
    if (cells.every(Boolean)) {
      uniq.forEach((m, i) => out.set(m, cells[i]));
      return out;
    }
  }
  uniq.forEach(m => {
    const c = cand(m).sort((x, y) => Math.abs(x[1] - 5) - Math.abs(y[1] - 5))[0];
    if (c) out.set(m, c);
  });
  return out;
}
/** The motif and its answer as notes to sound: two bars, the chord under each on the keys, the notes on the instrument on show.
 *  Times and lengths in beats. */
export function motifLine(S: AppState): {
  beats: number;
  notes: { at: number; len: number; ms: Midi[]; part: 'guitar' | 'bass' | 'keys'; vel: number }[];
} {
  const P = S.prog,
    W = S.write,
    base = motifBase(S),
    { a, c } = motifChords(P),
    notes: ReturnType<typeof motifLine>['notes'] = [];
  [a, c].forEach((ch, bar) => {
    if (!ch) return;
    const ms = PG.vMidis(T.keyVoicings(ch.rpc, ch.q)[0]);
    if (ms.length) notes.push({ at: bar * 4, len: 3.8, ms, part: 'keys', vel: 0.38 });
  });
  [sortNotes(W.motif), transform(W.motif, W.xf)].forEach((m, bar) =>
    m.forEach(n => notes.push({ at: bar * 4 + n.s / 4, len: (n.l / 4) * 0.95, ms: [base + degSemi(P, n.d)], part: S.inst, vel: 0.82 }))
  );
  return { beats: 8, notes };
}

/* ---------------- The arc ---------------- */
/** What each level of a solo sounds like: register and density, the idea, and the Improvise drill that practises it. */
export const LEVELS: [string, string, string][] = [
  ['', '', 'free'],
  ['Low, sparse', 'State the motif and leave more silence than sound.', 'three'],
  ['Middle, sparse', 'Repeat the motif and change only its ending.', 'beat1'],
  ['Middle to high', 'Take the motif through the chords as a sequence.', 'free'],
  ['High, busy', 'Eighth-note lines built from fragments of the motif.', 'free'],
  ['The top', 'The highest note of the solo. Repeat or hold it, then stop.', 'rhythm']
];
export const arcOf = (S: AppState): [string, string, number[]] => WRITE_ARCS.find(x => x[0] === S.write.arc) || WRITE_ARCS[0];
/** The session's progression four times over: the four choruses the arc is practised on. */
export const arcProg = (P: ProgState): ProgState => ({ ...P, sel: 0, items: [0, 1, 2, 3].flatMap(() => P.items.map(it => ({ ...it }))) });
/** The chorus (0 to 3) being heard, or −1. */
export const arcChorus = (S: AppState, now: WriteNow | null): number =>
  now && now.tag === 'arc' && now.idx >= 0 && S.prog.items.length ? Math.min(3, Math.floor(now.idx / S.prog.items.length)) : -1;
const drillName = (id: string): string => (IMP_DRILLS.find(x => x[0] === id) || IMP_DRILLS[0])[1];

/* ---------------- Solo-writing tips ---------------- */
/** [heading, text, where it is practised: 'drill:…' or 'sheet:…' on the Improvise page, the button's label]. */
export const SOLO_TIPS: [string, string, string, string][] = [
  [
    'Write the last phrase first',
    'Decide how the solo ends, then improvise your way towards it. Endings are what listeners remember.',
    '',
    ''
  ],
  ['Compose one chorus, improvise the rest', 'A written first chorus gives you a motif to come back to when you run out of ideas.', '', ''],
  [
    'Take the rhythm from the tune',
    'Clap the rhythm of the melody’s first line and put new notes on it. The solo will belong to the song.',
    '',
    ''
  ],
  [
    'Narrow the range, then widen it',
    'First chorus inside a fifth. Add a few notes of range each chorus. Range is an arc you get for free.',
    '',
    ''
  ],
  ['Rhythm first', 'Fix a two-bar rhythm before choosing any notes.', 'drill:rhythm', 'Practise: One note, rhythm only'],
  ['Question and answer', 'Two bars that end off the chord, then two that end on it.', 'jam:t4', 'Practise: trade 4s with the band'],
  [
    'Aim at the next chord',
    'Choose the note you will land on before you choose the notes that get you there.',
    'drill:beat1',
    'Practise: Target on beat 1'
  ],
  [
    'Give yourself a rule',
    'One string, three notes, no repeats. A constraint produces ideas faster than freedom does.',
    'sheet:games',
    'Open the Games sheet'
  ]
];

/* ---------------- The page ---------------- */
const ideaOf = (S: AppState): [string, string, string, string, string] => {
  const id = S.write.half === 'prog' ? S.write.pidea : S.write.sidea;
  return WRITE_IDEAS.find(x => x[0] === S.write.half && x[2] === id) || WRITE_IDEAS[0];
};
/** The row above the page: Progression or Solo, and the Idea dropdown (each idea marked as a tool or a tip). */
export function roots(S: AppState): RootsProps {
  const W = S.write,
    mine = WRITE_IDEAS.filter(x => x[0] === W.half),
    groups: OptGroup[] = [];
  mine.forEach(([, g, id, kind, name]) => {
    let grp = groups.find(x => x.label === g);
    if (!grp) groups.push((grp = { label: g, items: [] }));
    grp.items.push([id, `${name} · ${kind === 'tool' ? 'tool' : 'tip'}`]);
  });
  return {
    show: true,
    label: '',
    roots: [],
    formula: [],
    toggles: [],
    selects: [{ field: 'Idea', id: 'widea', action: 'widea', value: ideaOf(S)[2], options: groups, label: 'Idea' }]
  };
}
/** The title above the page. */
export const head = (S: AppState): { title: string; kind: string; sub: string } => {
  const I = ideaOf(S);
  return { title: I[0] === 'prog' ? 'Write a progression' : 'Write a solo', kind: I[4].toLowerCase(), sub: '' };
};
const cardsOf = (
  P: ProgState,
  items: ProgItem[],
  o: { chg?: number[]; now?: number; targets?: number[]; target?: number; labels?: Record<number, string>; over?: string }
): WriteCard[] =>
  items.map((it, i) => ({
    name: nameOf(P, it) + (o.over && rootName(P, it) !== o.over ? '/' + o.over : ''),
    numeral: (o.labels && o.labels[i]) || numeralOf(it),
    fn: chordFn(P, it),
    beats: it.b,
    chg: !!o.chg && o.chg.includes(i),
    now: o.now === i,
    pick: !!o.targets && o.targets.includes(i),
    on: o.target === i,
    value: String(i)
  }));
const hearing = (now: WriteNow | null, tag: string): boolean => !!now && now.tag === tag;
const nowIdx = (now: WriteNow | null, tag: string): number => (now && now.tag === tag ? now.idx : -1);
const hearBtn = (
  now: WriteNow | null,
  tag: string,
  label: string,
  pri = false
): { action: string; value: string; label: string; pri: boolean; on: boolean } => ({
  action: 'whear',
  value: tag,
  label: hearing(now, tag) ? 'Stop' : label,
  pri,
  on: hearing(now, tag)
});
/** The Write page above the instrument. now: what is being heard; canUndo: the progression has a change to take back. */
export function top(S: AppState, W: WriteSession, now: WriteNow | null, canUndo: boolean): WriteTopProps {
  const P = S.prog,
    I = ideaOf(S),
    id = I[2],
    blocks: WriteBlock[] = [],
    tool = I[3] === 'tool';
  const pill = {
    kind: I[3],
    text: !tool
      ? 'to read; nothing changes'
      : I[0] === 'solo'
        ? 'does something; the session stays as it is'
        : 'changes the session, with undo'
  };
  // Undo is the progression's own: it is offered whenever there is a change to take back
  const undo = canUndo,
    mine = canUndo && W.applied === id;
  const applyRow = (label: string, both: boolean): void => {
    const items = [];
    if (both) items.push(hearBtn(now, 'before', 'Hear before'));
    items.push(hearBtn(now, 'after', both ? 'Hear after' : 'Hear it'));
    if (undo) items.push({ action: 'wundo', value: '', label: 'Undo', pri: false, on: false });
    items.push({ action: 'wapply', value: '', label, pri: true, on: false });
    blocks.push({
      t: 'acts',
      items,
      note: mine ? 'In the session now. Undo puts back what was there; the tool has moved on to the new progression.' : ''
    });
  };
  let ctx: Rich = [];
  const T0 = toolOf(S, W);
  if (T0 && id === 'skel') {
    const rows = skelRows(P);
    ctx = T0.why;
    blocks.push({
      t: 'slots',
      slots: rows.map((r, i) => ({
        label: `${i + 1} · ${r.label}`,
        action: 'wsk',
        items: r.items.map((it, j): ChipItem => ({
          value: i + '.' + j,
          label: nameOf(P, it),
          small: numeralOf(it),
          on: Math.max(0, Math.min(r.items.length - 1, W.sk[i] || 0)) === j
        }))
      }))
    });
    blocks.push({ t: 'cards', label: 'Result', cards: cardsOf(P, T0.after, { now: nowIdx(now, 'after') }) });
    applyRow('Put it in the session', false);
    blocks.push({
      t: 'text',
      muted: true,
      text: [
        'The rows are the chords of ' +
          IM.keyName(P) +
          ' sorted by job' +
          (P.mode === 'major'
            ? `, with two visitors: ${nameOf(P, item(P, 1, '7'))} (the tritone substitute of the V7) under Tension and ${nameOf(P, item(P, 5, P.sev ? 'm6' : 'min'))} (borrowed from ${T.pretty(P.key)} minor) under Away.`
            : P.mode === 'aeolian'
              ? `, with one visitor under Tension: ${nameOf(P, item(P, 7, '7'))}, the major V of the harmonic minor.`
              : '.')
      ]
    });
  } else if (T0) {
    if (id === 'lib') {
      const opts: OptGroup[] = CATS.map(cat => ({
        label: cat,
        items: PRESETS.map((p, i): Opt | null => (p.cat === cat ? [String(i), p.name] : null)).filter((x): x is Opt => !!x)
      })).filter(g => g.items.length);
      blocks.push({ t: 'select', id: 'wlib', label: 'Library progression', action: 'wlib', value: String(W.lib), options: opts });
    }
    if (!T0.ok) {
      ctx = [T0.none];
      if (T0.P.items.length) blocks.push({ t: 'cards', label: id === 'lib' ? 'It is' : 'Session', cards: cardsOf(T0.P, T0.P.items, {}) });
      // the tool's own result may be why it no longer applies (the pedal point): it can still be taken back
      if (undo)
        blocks.push({
          t: 'acts',
          items: [{ action: 'wundo', value: '', label: 'Undo', pri: false, on: false }],
          note: mine ? 'In the session now. Undo puts back what was there.' : ''
        });
    } else {
      ctx = T0.why;
      if (T0.opts.length > 1 || id === 'lib')
        blocks.push({
          t: 'chips',
          label: T0.optLabel,
          action: id === 'lib' ? 'wchg' : 'wopt',
          items: T0.opts.map((l, k): ChipItem => ({ value: String(k), label: l, on: k === T0.opt }))
        });
      blocks.push({
        t: 'cards',
        label: 'Before',
        action: T0.targets.length > 1 ? 'wtarget' : '',
        cards: cardsOf(T0.P, T0.before, { now: nowIdx(now, 'before'), targets: T0.targets.length > 1 ? T0.targets : [], target: T0.target })
      });
      blocks.push({
        t: 'cards',
        label: 'After',
        cards: cardsOf(T0.P, T0.after, { chg: T0.chg, now: nowIdx(now, 'after'), labels: T0.labels, over: T0.over })
      });
      if (T0.targets.length > 1)
        blocks.push({
          t: 'text',
          muted: true,
          text: ['Tap a chord of the Before row to work on that one instead. The ringed ones can be chosen.']
        });
      applyRow(id === 'lib' ? 'Load it into the session' : 'Apply to the session', true);
    }
  } else if (id === 'cad') {
    const cs = cadences(P);
    ctx = [
      'A cadence is the last two chords of a phrase. It decides whether the phrase sounds ',
      b('finished, paused or tricked'),
      `. Shown in ${T.pretty(P.key)} ${majorKey(P) ? 'major' : 'minor'}.`
    ];
    blocks.push({
      t: 'tips',
      items: cs.map((c, i) => {
        const Q = cadenceProg(P, c);
        return {
          head: `${c.name}: ${nameOf(Q, c.items[0])} → ${nameOf(Q, c.items[1])}`,
          text: c.text,
          action: 'whear',
          value: 'cad:' + i,
          button: hearing(now, 'cad:' + i) ? 'Stop' : 'Hear it',
          on: hearing(now, 'cad:' + i)
        };
      })
    });
    blocks.push({
      t: 'text',
      muted: true,
      text: [
        'Hear it plays the two chords with the band, a bar each, and leaves the session alone. The question-and-answer tool in this list uses an open ending and then a closed one.'
      ]
    });
  } else if (id === 'forms') {
    ctx = [
      'A form is the plan of a whole tune: how many bars, and where it repeats. Knowing the form is what lets a band start, trade and end together.'
    ];
    blocks.push({ t: 'tips', items: forms(P) });
  } else if (id === 'keychords') {
    const k = keyChords(P);
    ctx = [
      `The seven chords of ${IM.keyName(P)}, built on each note of its scale, and what each is for. The skeleton tool in this list builds a progression from them.`
    ];
    blocks.push({ t: 'table', head: k.head, rows: k.rows });
    blocks.push({ t: 'text', text: [k.note] });
  } else if (id === 'motif') {
    const { a, c } = motifChords(P),
      out = transform(S.write.motif, S.write.xf),
      nm = IM.naming(P, a),
      nm2 = IM.naming(P, c),
      tonic = new Set([0, 2, 4].map(d => degPc(P, d))),
      xfName = (WRITE_XF.find(x => x[0] === S.write.xf) || WRITE_XF[0])[1];
    ctx = [
      'A motif is a few notes with a rhythm. A solo that keeps returning to one sounds composed. Bar 1 is the motif; bar 2 is what ',
      b(xfName.toLowerCase()),
      ' makes of it. ' + motifText(P, S.write.motif, S.write.xf)
    ];
    blocks.push({
      t: 'chips',
      label: 'Then',
      action: 'wxf',
      items: WRITE_XF.map(([v, l]): ChipItem => ({ value: v, label: l, on: S.write.xf === v }))
    });
    const rows = [];
    for (let d = MOTIF_HI; d >= MOTIF_LO; d--) rows.push({ d, name: nm(degPc(P, d)).n, strong: tonic.has(degPc(P, d)) });
    blocks.push({
      t: 'roll',
      rows,
      a: sortNotes(S.write.motif).map(n => ({ ...n, name: nm(degPc(P, n.d)).n })),
      b: out.map(n => ({ ...n, name: nm2(degPc(P, n.d)).n })),
      titleA: (a ? a.name + ' · ' : '') + 'the motif',
      titleB: (c ? c.name + ' · ' : '') + xfName.toLowerCase(),
      beat: nowIdx(now, 'motif')
    });
    blocks.push({
      t: 'acts',
      items: [hearBtn(now, 'motif', 'Hear both bars', true)],
      selects: [
        {
          id: 'wmotif',
          label: 'Start from',
          action: 'wmotif',
          value: (WRITE_MOTIFS.find(
            x => JSON.stringify(x[2].map(([s, l, d]) => ({ s, l, d }))) === JSON.stringify(sortNotes(S.write.motif))
          ) || [''])[0],
          options: ([['', 'Your own motif']] as Opt[]).concat(WRITE_MOTIFS.map((x): Opt => [x[0], x[1]]))
        },
        { id: 'wlen', label: 'A tap adds', action: 'wlen', value: S.write.len, options: WRITE_LENS.map((x): Opt => [x[0], x[1] + ' note']) }
      ],
      note: `Tap the grid in bar 1 to add a note, or a note to take it off: one to ${MOTIF_MAX} notes. The motif is written in steps of ${IM.keyName(P)}, so it follows the session’s key.`
    });
  } else if (id === 'arc') {
    const [, , lv] = arcOf(S),
      cur = arcChorus(S, now);
    ctx = [
      'Plan a solo as you would plan a story: ',
      b('where it starts, where it peaks, how it lands'),
      '. One line per chorus is enough. A chorus is one pass through the session’s progression.'
    ];
    blocks.push({
      t: 'acts',
      items: P.items.length ? [hearBtn(now, 'arc', 'Practise this plan', true)] : [],
      selects: [{ id: 'warc', label: 'Shape', action: 'warc', value: S.write.arc, options: WRITE_ARCS.map((x): Opt => [x[0], x[1]]) }],
      note: P.items.length ? '' : 'Add chords to the session to practise the plan over them.'
    });
    blocks.push({ t: 'arc', levels: lv, cur });
    blocks.push({
      t: 'plan',
      cards: lv.map((l, i) => ({
        tag: `Chorus ${i + 1}${i === cur ? ' · now' : ''}`,
        title: LEVELS[l][0],
        text: LEVELS[l][1],
        drill: LEVELS[l][2],
        drillName: drillName(LEVELS[l][2]),
        on: i === cur
      }))
    });
    blocks.push({
      t: 'text',
      muted: true,
      text: [
        'Practise this plan plays the progression four times with the band, lights the card of the chorus you are in, and puts that card’s drill on the instrument below. The session is not changed.'
      ]
    });
  } else {
    ctx = [
      'Ideas for writing a solo down or working one out. The first four are new here. The last four are already practised on the Improvise page, so this page ',
      b('links there instead of repeating it'),
      '.'
    ];
    blocks.push({
      t: 'tips',
      items: SOLO_TIPS.map(([h, text, go, button]) => (go ? { head: h, text, action: 'wgo', value: go, button } : { head: h, text }))
    });
  }
  return { active: true, pill, ctx, blocks };
}

/* ---------------- The instrument ---------------- */
type Dots = Map<string | number, Dot>;
/** The instrument on the Write page: the notes of the chord a tool brought in (squares: the notes its reason speaks of),
 *  the motif and its answer, or for the arc what the Improvise page would show under the chorus's drill. cap: the line under it. */
export function shown(
  S: AppState,
  W: WriteSession,
  now: WriteNow | null
): { inst: 'neck' | 'keys' | 'none'; dots: Dots; overlay: OverlayItem[]; cap: string } {
  const P = S.prog,
    id = ideaOf(S)[2],
    onKeys = S.inst === 'keys',
    kind = onKeys ? 'keys' : 'neck',
    dots: Dots = new Map(),
    t = SH.tuningOf(S),
    none = { inst: 'none' as const, dots, overlay: [], cap: '' };
  const each = (f: (key: string | number, m: Midi) => void): void => {
    if (onKeys) for (let m = 36; m <= 83; m++) f(m, m);
    else
      t.midi.forEach((om, s) => {
        for (let fr = 0; fr <= S.frets; fr++) f(s + ':' + fr, om + fr);
      });
  };
  if (id === 'arc' && S.write.half === 'solo') {
    if (!P.items.length) return none;
    const cur = arcChorus(S, now),
      lv = arcOf(S)[2],
      drill = LEVELS[lv[Math.max(0, cur)]][2],
      ci = now && now.tag === 'arc' && now.idx >= 0 ? now.idx % P.items.length : IM.curIndex(P, -1),
      x = IM.shown({ ...S, imp: { ...S.imp, drill } }, ci);
    return {
      ...x,
      cap: `Chorus ${Math.max(0, cur) + 1}, over ${nameOf(P, P.items[ci])}: the Improvise drill “${drillName(drill)}”. Squares are the notes to land on.`
    };
  }
  if (id === 'motif' && S.write.half === 'solo') {
    const base = motifBase(S),
      a = sortNotes(S.write.motif),
      c = transform(S.write.motif, S.write.xf),
      inA = new Set(a.map(n => base + degSemi(P, n.d))),
      inB = new Set(c.map(n => base + degSemi(P, n.d))),
      all = [...new Set([...inA, ...inB])],
      nm = IM.naming(P, null),
      put = (key: string | number, m: Midi): void => {
        const x = nm(m % 12);
        dots.set(key, {
          st: 'on',
          k: T.kOf(x.kiv),
          lab: x.n,
          sq: (inB.has(m) && !inA.has(m)) || undefined,
          hi: (inA.has(m) && inB.has(m)) || undefined
        });
      };
    if (onKeys) all.forEach(m => put(m, m));
    else placeNotes(t, S.frets, all).forEach(([s, f], m) => put(s + ':' + f, m));
    return {
      inst: kind,
      dots,
      overlay: [],
      cap: `Round: the motif. Square: notes only bar 2 has. Ringed: in both bars.${onKeys ? '' : ' Placed in one hand position near fret 5.'}`
    };
  }
  const T0 = toolOf(S, W);
  if (!T0 || !T0.ok || !T0.show) return none;
  const sh = T0.show,
    by = new Map(sh.notes.map(n => [n.pc, n])),
    hot = new Set(sh.hot);
  each((key, m) => {
    const n = by.get(m % 12);
    if (n)
      dots.set(key, {
        st: 'on',
        k: T.kOf(n.iv),
        lab: n.n,
        sq: hot.has(n.pc) || undefined,
        hi: (n.pc === sh.root && !hot.has(n.pc)) || undefined
      });
  });
  return { inst: kind, dots, overlay: [], cap: sh.cap + (sh.notes.length > 1 ? ' Ringed: its root.' : '') };
}
