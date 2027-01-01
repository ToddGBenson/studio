/* Studio — improvising over the progression: what a soloist needs to know about each chord, worked out from the key
   and the chords. The notes to land on (3rd and 7th), the scale that fits, the notes to pass through, the smallest
   moves into the next chord, the drills that limit the notes, short lick ideas laid out on the instrument, and the
   reference sheets beside it. Then the Improvise page itself as plain data: the dots, the chord lane, the Now and Next
   cards, the legend and the reference panel.
   Pure functions over plain data: no DOM, no audio. */
import { T, type Cell, type Interval, type Midi, type NoteName, type PitchClass, type Tuning } from './theory';
import { KEYMODES, MAJORLIKE, IMP_NOTES, IMP_LABS, IMP_DRILLS, IMP_SHEETS, type Groove } from './data';
import * as JM from './jam';
import * as JP from './jamparts';
import * as JB from './jambook';
import type { AppState, ProgItem, ProgState, SavedJam } from './state';
import type { Dot, OverlayItem } from './draw/geometry';
import type { ChipItem, ImpBar, ImpLegendProps, ImpRefProps, ImpSheet, ImpTopProps, Opt, Rich } from './ui/types';
import * as PG from './prog';
import * as SH from './shapes';

/* ---------------- Types ---------------- */
/** One note as part of a chord: its name, its interval from the chord's root and what that is called ("3rd"). */
export interface Tone {
  pc: PitchClass;
  n: string;
  iv: Interval;
  role: string;
}
/** A chord of the progression as a soloist sees it. */
export interface ChordInfo {
  i: number;
  it: ProgItem;
  name: string;
  numeral: string;
  root: NoteName;
  rpc: PitchClass;
  q: string;
  /** the chord's notes, in the order the chord is spelled */
  tones: Tone[];
  /** its 3rd (or the 4th or 2nd of a sus chord) and its 7th (or 6th), when it has them */
  third: Tone | null;
  seventh: Tone | null;
  /** the notes to land on: the 3rd and 7th; for a triad or a power chord, the notes it has */
  targets: Tone[];
  /** the scale to play over it */
  scale: { root: NoteName; id: string; name: string; pcs: PitchClass[] };
  /** every note of the chord is in the key; the ones that are not */
  inKey: boolean;
  outside: Tone[];
}
/** The notes on show: which, what the set is called, and its blue note if it has one. */
export interface NoteSet {
  pcs: Set<PitchClass>;
  name: string;
  blue: PitchClass | null;
}
/** How one target of the next chord is reached from the chord sounding: held, or by the smallest step. */
export interface Move {
  hold: boolean;
  from: string;
  to: string;
  /** semitones moved, up (+) or down (−) */
  d: number;
  /** what the note is in the next chord ("♭7th") */
  role: string;
}
/** A short idea to play: its notes in order, and how each is reached from the one before (1 up, −1 down, 0 nearest). */
export interface Lick {
  id: string;
  name: string;
  over: string;
  pcs: PitchClass[];
  dirs: number[];
  /** the notes by name, and as degrees of the chord or the key */
  notes: string;
  rhythm: string;
  text: string;
}
/** One position on the neck: its frets, and the cells of the key's scale (or pentatonic) in it. */
export interface Position {
  lo: number;
  hi: number;
  cells: Cell[];
  label: string;
}
/** What the Improvise page reads besides the settings: the chord sounding (−1 when stopped), the beat within it, the lick on show. */
export interface ImpNow {
  playing: boolean;
  idx: number;
  beat: number;
  lick: number;
  /** where a jam is: counting in, in the form or on its last chord; the bar sounding (from 0); "last time" has been called */
  jam?: { phase: string; bar: number; armed: boolean } | null;
  /** the progression has a change to take back */
  undo?: boolean;
  /** the Jam page: the saved set-ups, the name typed for the next one, and the saved grooves */
  jams?: SavedJam[];
  name?: string;
  grooves?: Groove[];
  /** the Jam page: the note of the written part on show that is sounding */
  note?: JP.NoteNow | null;
  /** the Jam page: the practice routine, while its clock runs */
  routine?: JB.RoutineNow | null;
}

/* ---------------- Basics ---------------- */
/** The player's place in the band: the one chosen on the Jam page; everywhere else the player is the soloist. */
export const jamRole = (S: AppState): string => (S.view === 'jam' ? S.jam.role : 'lead');
const mod = (x: number): number => ((x % 12) + 12) % 12;
const list = (a: string[], and = 'and'): string =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + and + ' ' + a[a.length - 1];
/** What an interval is called as a note of a chord: "root", "♭3rd", "7th". */
export const roleName = (iv: Interval): string => {
  if (iv === 'bb7') return 'dim 7th';
  const d = T.deg(iv),
    acc = T.prettyIv(iv.replace(/\d+/g, ''));
  return d === 1 && !acc ? 'root' : acc + d + (d === 2 ? 'nd' : d === 3 ? 'rd' : 'th');
};
const keySc = (P: ProgState) => T.SC[PG.keyScale(P.mode)];
/** The pitch classes of the key. */
export const keyPcs = (P: ProgState): Set<PitchClass> => {
  const k = T.pc(P.key);
  return new Set(keySc(P).semis.map(s => (k + s) % 12));
};
const modeLabel = (P: ProgState): string => (KEYMODES.find(k => k[0] === P.mode) || KEYMODES[0])[1].toLowerCase();
export const keyName = (P: ProgState): string => `${T.pretty(P.key)} ${modeLabel(P)}`;
/** The key's pentatonic and its blues scale: major ones for a major-like key, minor ones otherwise. */
const pentId = (P: ProgState): string => (MAJORLIKE.includes(P.mode) ? 'majpent' : 'minpent');
const bluesId = (P: ProgState): string => (MAJORLIKE.includes(P.mode) ? 'majblues' : 'blues');
const scalePcs = (root: NoteName, sid: string): PitchClass[] => T.SC[sid].semis.map(s => (T.pc(root) + s) % 12);
/** A scale's name without its bracket: "Natural minor (Aeolian)" → "Aeolian". */
export const shortScale = (name: string): string => (/\((.+)\)/.exec(name) || ['', name])[1];

/** Chord i of the progression for a soloist, or null when there is none. */
export function chordInfo(P: ProgState, i: number): ChordInfo | null {
  const it = P.items[i],
    ch = it && T.CH[it.q];
  if (!it || !ch) return null;
  const root = PG.chordRoot(P.key, it),
    rpc = T.pc(root),
    tones: Tone[] = [];
  ch.iv.forEach(iv => {
    const pc = (rpc + T.semi(iv)) % 12;
    if (!tones.some(t => t.pc === pc)) tones.push({ pc, n: T.pretty(T.spell(root, iv)), iv, role: roleName(iv) });
  });
  const third = tones.find(t => T.deg(t.iv) === 3) || tones.find(t => t.iv === '4' || t.iv === '2') || null,
    seventh = tones.find(t => T.deg(t.iv) === 7) || tones.find(t => t.iv === '6') || null;
  const cs = PG.chordScale(P, it, true),
    kp = keyPcs(P),
    outside = tones.filter(t => !kp.has(t.pc));
  return {
    i,
    it,
    name: T.chordName(root, it.q),
    numeral: T.numeral(it.iv, it.q),
    root,
    rpc,
    q: it.q,
    tones,
    third,
    seventh,
    targets: third && seventh ? [third, seventh] : tones.filter(t => T.deg(t.iv) <= 5),
    scale: { root: cs.root, id: cs.id, name: `${T.pretty(cs.root)} ${T.SC[cs.id].name}`, pcs: scalePcs(cs.root, cs.id) },
    inKey: !outside.length,
    outside
  };
}
/** The chord after chord i (the progression goes round), or null when there is only one chord. */
export const nextInfo = (P: ProgState, i: number): ChordInfo | null => (P.items.length > 1 ? chordInfo(P, (i + 1) % P.items.length) : null);
/** The chord the page is about: the one sounding, else the one selected. */
export const curIndex = (P: ProgState, idx: number): number => Math.max(0, Math.min(P.items.length - 1, idx >= 0 ? idx : P.sel));

/** How any note is named over a chord, with its degree in the chord and in the key.
 *  A chord tone keeps the chord's spelling; then the key's spelling, then the chord's scale. */
export function naming(P: ProgState, c: ChordInfo | null): (pc: PitchClass) => { n: string; civ: Interval; kiv: Interval } {
  const kpc = T.pc(P.key),
    kp = keyPcs(P),
    flat = T.isFlatName(P.key);
  const sc = c ? T.SC[c.scale.id] : null;
  // the blue note is a lowered note (♭3 of a major key, ♭5 of a minor one), so it is written as a flat
  const bs = scalePcs(P.key, bluesId(P)).find(p => !kp.has(p)),
    out = (pc: PitchClass): string => T.pcName(pc, flat || pc === bs);
  return pc => {
    const ks = mod(pc - kpc),
      kiv = PG.ivFor(P.mode, ks);
    if (!c) return { n: T.pretty(kp.has(pc) ? T.spell(P.key, kiv) : out(pc)), civ: kiv, kiv };
    const tone = c.tones.find(t => t.pc === pc),
      cs = mod(pc - c.rpc),
      si = sc ? sc.semis.indexOf(cs) : -1;
    const civ = tone ? tone.iv : sc && si >= 0 ? sc.iv[si] : T.DEFAULT_IV[cs];
    const n = tone ? tone.n : T.pretty(kp.has(pc) ? T.spell(P.key, kiv) : sc && si >= 0 ? T.spell(c.scale.root, sc.iv[si]) : out(pc));
    return { n, civ, kiv };
  };
}

/* ---------------- The notes on show ---------------- */
/** The notes for a Notes choice over chord c ('chord' and 'tones' fall back to the key when there is no chord). */
export function noteSet(P: ProgState, c: ChordInfo | null, notes: string): NoteSet {
  const key = T.pretty(P.key);
  if (notes === 'pent' || notes === 'blues') {
    const sid = notes === 'pent' ? pentId(P) : bluesId(P),
      pcs = scalePcs(P.key, sid),
      base = new Set(scalePcs(P.key, pentId(P)));
    return {
      pcs: new Set(pcs),
      name: `${key} ${T.SC[sid].name.toLowerCase()}`,
      blue: notes === 'blues' ? pcs.find(p => !base.has(p))! : null
    };
  }
  if (c && notes === 'tones') return { pcs: new Set(c.tones.map(t => t.pc)), name: `${c.name} chord tones`, blue: null };
  // (with the chord's own notes: an altered scale, say, has no plain 5th, but the chord may)
  if (c && notes === 'chord') return { pcs: new Set([...c.scale.pcs, ...c.tones.map(t => t.pc)]), name: c.scale.name, blue: null };
  return { pcs: keyPcs(P), name: `${key} ${keySc(P).name}`, blue: null };
}
/** The notes of the set to pass through and not rest on over chord c: a semitone above a chord tone, and the blue note. */
export function passNotes(c: ChordInfo, set: NoteSet): PitchClass[] {
  const ch = new Set(c.tones.map(t => t.pc));
  return [...set.pcs].filter(p => !ch.has(p) && (ch.has(mod(p - 1)) || p === set.blue)).sort((a, b) => mod(a - c.rpc) - mod(b - c.rpc));
}

/* ---------------- Into the next chord ---------------- */
const signed = (from: PitchClass, to: PitchClass): number => mod(to - from + 6) - 6;
/** For each target of the next chord, the smallest move from a note of the chord sounding (one of its own targets, if it is as near). */
export function moves(cur: ChordInfo, nxt: ChordInfo): Move[] {
  return nxt.targets.map(t => {
    const best = cur.tones
      .map(c => ({ c, d: signed(c.pc, t.pc), aim: cur.targets.includes(c) ? 0 : 1 }))
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d) || a.aim - b.aim || a.d - b.d)[0];
    return { hold: best.d === 0, from: best.c.n, to: t.n, d: best.d, role: t.role };
  });
}
const stepSize = (d: number): string => {
  const a = Math.abs(d);
  return a === 1 ? 'a semitone' : a === 2 ? 'a tone' : a + ' semitones';
};
/** A move in words, with the note names marked for bold type. */
export const moveText = (m: Move): Rich =>
  m.hold
    ? ['Hold ', { b: m.to }, `: it becomes the ${m.role}`]
    : [{ b: m.from }, ` ${m.d > 0 ? 'up' : 'down'} ${stepSize(m.d)} to `, { b: m.to }, `, the ${m.role}`];
const plainText = (r: Rich): string => r.map(x => (typeof x === 'string' ? x : x.b)).join('');
/** Lines that run through the changes: from each target of chord `start`, always to the nearest target of the next chord.
 *  The line that moves least comes first. len: how many chords it covers; cost: semitones moved in all; max: its largest step. */
export function guideLines(P: ProgState, start: number, len: number): { tones: Tone[]; cost: number; max: number }[] {
  const n = P.items.length,
    cs: ChordInfo[] = [];
  for (let k = 0; k < Math.min(len, Math.max(n, 1)); k++) {
    const c = chordInfo(P, (start + k) % n);
    if (c) cs.push(c);
  }
  if (!cs.length) return [];
  return cs[0].targets
    .map((t0, order) => {
      const tones = [t0];
      let cost = 0,
        max = 0;
      cs.slice(1).forEach(c => {
        const prev = tones[tones.length - 1],
          nx = c.targets.map(t => ({ t, d: signed(prev.pc, t.pc) })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d) || a.d - b.d)[0];
        cost += Math.abs(nx.d);
        max = Math.max(max, Math.abs(nx.d));
        tones.push(nx.t);
      });
      return { tones, cost, max, order };
    })
    .sort((a, b) => a.cost - b.cost || b.order - a.order);
}

/* ---------------- Drills ---------------- */
const uniqueChords = (P: ProgState): ChordInfo[] => {
  const seen = new Set<string>(),
    out: ChordInfo[] = [];
  P.items.forEach((_, i) => {
    const c = chordInfo(P, i);
    if (c && !seen.has(c.name)) {
      seen.add(c.name);
      out.push(c);
    }
  });
  return out;
};
/** A note clashes with a chord when it is outside the chord's scale, or sits a semitone above one of its notes. */
const clashes = (pc: PitchClass, c: ChordInfo): boolean => {
  const ch = c.tones.map(t => t.pc);
  return !ch.includes(pc) && (!c.scale.pcs.includes(pc) || ch.includes(mod(pc - 1)));
};
const fitScore = (pc: PitchClass, cs: ChordInfo[]): number =>
  cs.reduce((s, c) => s + (clashes(pc, c) ? 10 : c.tones.some(t => t.pc === pc) ? -1 : 0), 0);
/** The notes the two note-limiting drills use: three notes of the key's pentatonic, and one note of the key, that clash
 *  with the fewest chords of the progression (and are chord tones of the most). clash3: how many chords the three clash with. */
export function drillPick(P: ProgState): { three: PitchClass[]; one: PitchClass; clash3: number; clash1: number } {
  const cs = uniqueChords(P),
    pent = scalePcs(P.key, pentId(P)),
    kpc = T.pc(P.key);
  let three = pent.slice(2, 5),
    best = Infinity;
  for (let a = 2; a >= 0; a--)
    for (let b = 3; b > a; b--)
      for (let c = 4; c > b; c--) {
        const sc = fitScore(pent[a], cs) + fitScore(pent[b], cs) + fitScore(pent[c], cs);
        if (sc < best) {
          best = sc;
          three = [pent[a], pent[b], pent[c]];
        }
      }
  // one note: the key's 5th, then its key note, win a tie
  const order = [7, 0].map(s => (kpc + s) % 12).concat(scalePcs(P.key, PG.keyScale(P.mode)));
  const one = order.map((pc, k) => ({ pc, k, s: fitScore(pc, cs) })).sort((x, y) => x.s - y.s || x.k - y.k)[0].pc;
  const count = (pcs: PitchClass[]): number => cs.filter(c => pcs.some(p => clashes(p, c))).length;
  return { three, one, clash3: count(three), clash1: count([one]) };
}
/** The string the One string drill keeps to: the second-highest (the B string of a guitar in standard tuning). */
export const drillString = (t: Tuning): number => Math.max(0, t.midi.length - 2);
/** The octave the same drill keeps to on the keyboard: middle C to the C above. */
export const DRILL_OCTAVE: [Midi, Midi] = [60, 72];
const stringName = (t: Tuning, s: number): string => T.pretty(t.notes[s].replace(/-?\d/, ''));
/** The drills by name: on the keyboard the one-string drill keeps to one octave, and is called that. */
export const drillOpts = (S: AppState): Opt[] =>
  IMP_DRILLS.map(([v, l]): Opt => [v, v === 'string' && S.inst === 'keys' ? 'One octave' : l]);
/** A drill's instruction and the reason for it, for this progression and instrument. */
export function drillText(S: AppState): { text: string; why: string } {
  const P = S.prog,
    nm = naming(P, null),
    pick = drillPick(P),
    cs = uniqueChords(P),
    keys = S.inst === 'keys';
  switch (S.imp.drill) {
    case 'beat1':
      return {
        text: 'Play anything you like, but put a target (a square: the 3rd or 7th) on beat 1 of every chord.',
        why: 'Landing on a target as the chord arrives is what makes a line follow the changes.'
      };
    case 'three': {
      const names = pick.three.map(p => nm(p).n);
      return {
        text: `Use only ${list(names)}, anywhere on the ${keys ? 'keyboard' : 'neck'}.`,
        why: pick.clash3
          ? 'These three clash with the fewest chords here. With so little to choose from, your attention goes to rhythm and space.'
          : `These three have no clash with any of the ${cs.length > 1 ? 'chords' : 'notes of the chord'}, so all your attention goes to rhythm and space.`
      };
    }
    case 'string':
      return keys
        ? {
            text: 'Stay inside one octave: middle C to the C above.',
            why: 'A small range makes you reuse notes, and that pushes you to vary the rhythm and the order.'
          }
        : {
            text: `Stay on the ${stringName(SH.tuningOf(S), drillString(SH.tuningOf(S)))} string. Move along the neck instead of across it.`,
            why: 'One string shows the scale as steps and skips, and takes you out of the box.'
          };
    case 'rhythm': {
      const n = nm(pick.one).n,
        roles = cs.slice(0, 4).map(c => `the ${roleName(naming(P, c)(pick.one).civ)} of ${c.name}`);
      return {
        text: `One note for a whole chorus: ${n}. Change only when you play it and how long it lasts.`,
        why:
          (roles.length ? `${n} is ${list(roles)}${cs.length > 4 ? ', and so on' : ''}` : `${n} fits the key`) +
          (pick.clash1
            ? ': it rubs on some chords, which is part of the lesson.'
            : ': never wrong, so rhythm is the only thing left to vary.')
      };
    }
    default:
      return { text: 'No rules. Aim for the squares when the chord changes.', why: 'Use this once the other drills feel easy.' };
  }
}
/** The notes a drill limits the instrument to, or null when it does not limit them. */
export const drillSet = (P: ProgState, drill: string): Set<PitchClass> | null =>
  drill === 'three' ? new Set(drillPick(P).three) : drill === 'rhythm' ? new Set([drillPick(P).one]) : null;

/* ---------------- What a chord is for, and one line of advice ---------------- */
const JOBS: Record<string, string[]> = {
  major: ['Home', 'Leaving', 'Home, weaker', 'Leaving', 'Tension', 'Home, darker', 'Tension'],
  aeolian: ['Home', 'Leaving', 'Home, brighter', 'Leaving', 'Tension, mild', 'Leaving', 'Tension, mild'],
  harmmin: ['Home', 'Leaving', 'Unstable', 'Leaving', 'Tension', 'Leaving', 'Tension']
};
/** The note that gives the key's mode its sound, when the key is one of the modes with such a note. */
export const charPc = (P: ProgState): PitchClass | null => {
  const iv = (SH.CHAR[PG.keyScale(P.mode)] || [])[0];
  return iv && !JOBS[P.mode] ? (T.pc(P.key) + T.semi(iv)) % 12 : null;
};
/** The job of the chord on degree d (0 to 6) of the key: home, leaving or tension; in a modal key home, colour or away. */
export function jobOf(P: ProgState, d: number, pcs: PitchClass[]): string {
  if (JOBS[P.mode]) return JOBS[P.mode][d];
  const ch = charPc(P);
  return d === 0 ? 'Home' : ch != null && pcs.includes(ch) ? 'Colour of the mode' : 'Away';
}
/** One line about chord c: what it is for and what to do with it. nxt: the chord it moves to, if any. */
export function advice(P: ProgState, c: ChordInfo, nxt: ChordInfo | null): string {
  const kpc = T.pc(P.key),
    home = c.rpc === kpc,
    dom = T.isDom(c.q) && !!c.third && !!c.seventh,
    root = c.tones[0],
    fifth = c.tones.find(t => T.deg(t.iv) === 5),
    out: string[] = [];
  const d = keySc(P).semis.indexOf(mod(c.rpc - kpc));
  if (c.q === 'm7b5' && fifth) out.push(`Half-diminished: ${fifth.n}, the ♭5th, is its sound. It usually sets up a dominant chord.`);
  else if (c.q === 'dim' || c.q === 'dim7')
    out.push('Diminished: restless, every note a minor 3rd from the next. Any chord tone can slide a semitone into the next chord.');
  else if (dom && home) out.push(`Home, with a bluesy edge: ${c.seventh!.n}, the ♭7th, keeps it moving.`);
  else if (dom) {
    const a = c.third!,
      b = c.seventh!;
    let s = `Tension. ${a.n} and ${b.n} are a tritone apart and both want to move`;
    if (nxt && nxt.name !== c.name) {
      const go = [a, b].map(x => {
        const y = nxt.tones.map(t => ({ t, d: signed(x.pc, t.pc) })).sort((p, q) => Math.abs(p.d) - Math.abs(q.d) || p.d - q.d)[0];
        return { x, y: y.t, d: y.d };
      });
      if (go.every(g => Math.abs(g.d) <= 2))
        s += ': ' + go.map(g => (g.d === 0 ? `${g.x.n} stays` : `${g.x.n} ${g.d > 0 ? 'up' : 'down'} to ${g.y.n}`)).join(', ');
    }
    out.push(s + '.');
  } else if (home) {
    if (c.third && c.seventh) out.push(`Home. ${c.third.n} and ${c.seventh.n} give the chord its colour; ${root.n} is safe but plain.`);
    else if (c.third && T.deg(c.third.iv) === 3)
      out.push(`Home. ${c.third.n}, the ${c.third.role}, says ${T.isMinor(c.q) ? 'minor' : 'major'}; ${root.n} is safe but plain.`);
    else out.push('Home. It has no 3rd, so it is neither major nor minor: your line decides.');
  } else if (c.inKey && d >= 0) {
    const job = jobOf(
      P,
      d,
      c.tones.map(t => t.pc)
    );
    if (job === 'Leaving') out.push('Leaving home: it sets up what comes next. A phrase can pause here, but it will not sound finished.');
    else if (job.startsWith('Home')) out.push(`${job}: it shares most of its notes with the home chord, so the same ideas still fit.`);
    else if (job === 'Tension') out.push('Tension: it wants to resolve. Aim for the next chord.');
    else if (job === 'Tension, mild') out.push('Mild tension: it leans back towards home without pulling hard.');
    else if (job === 'Unstable') out.push('Unstable: its raised note pulls up a semitone to the key note.');
    else if (job === 'Colour of the mode') {
      const ch = charPc(P) as PitchClass;
      out.push(`The mode’s colour chord: it carries ${naming(P, c)(ch).n}, the note that makes ${modeLabel(P)} sound like itself.`);
    } else out.push('Away from home: keep the line moving and aim for the next chord.');
  } else out.push('Not one of the key’s own chords.');
  if (c.outside.length) {
    const ns = c.outside.map(t => t.n);
    out.push(
      ns.length === 1
        ? `${ns[0]} is outside the key: land on it to make the change heard.`
        : `${list(ns)} are outside the key: land on one to make the change heard.`
    );
  }
  return out.join(' ');
}
/** The line about the notes to pass through over chord c, for the notes on show. */
export function careText(P: ProgState, c: ChordInfo, set: NoteSet): string {
  const nm = naming(P, c),
    ch = new Set(c.tones.map(t => t.pc)),
    ps = passNotes(c, set);
  if (!ps.length)
    return [...set.pcs].every(p => ch.has(p)) ? 'Chord tones only: every note is home.' : 'No note here clashes with the chord.';
  const semi = ps.filter(p => ch.has(mod(p - 1))),
    blue = ps.filter(p => !semi.includes(p)),
    out: string[] = [];
  if (semi.length === 1) out.push(`${nm(semi[0]).n} sits a semitone above ${nm(mod(semi[0] - 1)).n}. Pass through it, do not rest on it.`);
  else if (semi.length)
    out.push(`${list(semi.map(p => nm(p).n))} each sit a semitone above a chord tone. Pass through them, do not rest on them.`);
  if (blue.length) out.push(`${nm(blue[0]).n} is the blue note: slide or bend through it.`);
  return out.join(' ');
}

/* ---------------- Positions on the neck ---------------- */
/** The positions the Position dropdown offers: those of the key's scale (of its pentatonic, when the notes on show are
 *  pentatonic or blues), lowest first. None on the keyboard. */
export function positions(S: AppState, pent = S.imp.notes === 'pent' || S.imp.notes === 'blues'): Position[] {
  if (S.inst === 'keys') return [];
  const P = S.prog,
    t = SH.tuningOf(S),
    sid = pent ? pentId(P) : PG.keyScale(P.mode);
  const seen = new Set<string>(),
    out: Position[] = [];
  T.scalePositions(t.midi, T.pc(P.key), sid).forEach(all => {
    const cells = all.filter(c => c[1] <= S.frets);
    if (cells.length < t.midi.length) return;
    const fr = cells.map(c => c[1]),
      lo = Math.min(...fr),
      hi = Math.max(...fr),
      k = lo + '-' + hi;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ lo, hi, cells, label: lo === hi ? `Fret ${lo}` : `Frets ${lo}–${hi}` });
  });
  return out.sort((a, b) => a.lo - b.lo || a.hi - b.hi);
}
/** The position chosen, or null for the whole neck (also when the saved choice is not on this neck). */
export const position = (S: AppState): Position | null => (S.imp.pos === 'all' ? null : positions(S)[+S.imp.pos] || null);

/* ---------------- Lick ideas ---------------- */
/** n steps up (or down) a set of notes from pc; pc joins the set if it is not in it. */
const stepIn = (pcs: Iterable<PitchClass>, pc: PitchClass, n: number): PitchClass => {
  const ring = [...new Set([...pcs, pc])].sort((a, b) => a - b),
    i = ring.indexOf(pc);
  return ring[(((i + n) % ring.length) + ring.length) % ring.length];
};
/** The lick ideas for chord i: each is worked out from the chord, its scale and the chord after it, so it is right in any key. */
export function licks(P: ProgState, i: number): Lick[] {
  const c = chordInfo(P, i);
  if (!c) return [];
  const nxt = nextInfo(P, i) || c,
    nm = naming(P, c),
    aim = c.third || c.tones[0],
    pent = scalePcs(P.key, pentId(P)),
    out: Lick[] = [];
  const names = (pcs: PitchClass[], f = nm): string => pcs.map(p => f(p).n).join(' ');
  const degs = (pcs: PitchClass[]): string => pcs.map(p => T.prettyIv(nm(p).civ)).join(' ');
  const add = (id: string, name: string, over: string, pcs: PitchClass[], dirs: number[], rhythm: string, text: string, notes?: string) =>
    out.push({ id, name, over, pcs, dirs, notes: notes || `${names(pcs)} · ${degs(pcs)} of ${c.name}`, rhythm, text });
  // four pentatonic steps up to the chord's 3rd
  const climb = [-4, -3, -2, -1, 0].map(n => stepIn(pent, aim.pc, n));
  add(
    'climb',
    `Climb to the ${aim.role}`,
    c.name,
    climb,
    [0, 1, 1, 1, 1],
    '1 & 2 & 3 (hold)',
    `Four pentatonic steps that stop on ${aim.n}, the ${aim.role}. Arriving matters more than the run.`
  );
  // one note a chord, from this chord on: the line that moves least
  const gl = guideLines(P, i, 4)[0],
    over = gl.tones.length > 1 ? `the next ${gl.tones.length} chords, from ${c.name}` : c.name,
    roles = gl.tones.map((t, k) => `${t.role} of ${(chordInfo(P, (i + k) % P.items.length) as ChordInfo).name}`);
  // (one chord has no changes to outline)
  if (gl.tones.length > 1)
    add(
      'guide',
      'Guide-tone line',
      over,
      gl.tones.map(t => t.pc),
      gl.tones.map(() => 0),
      'one long note per chord',
      `${list(roles, 'then')}. ${gl.cost <= gl.tones.length ? 'It barely moves, yet it' : 'It'} outlines the changes. Play it plain, then decorate each note.`,
      gl.tones.map(t => t.n).join(' · ')
    );
  // a scale note above, one below, then the target
  const up = stepIn(c.scale.pcs, aim.pc, 1),
    down = stepIn(c.scale.pcs, aim.pc, -1);
  add(
    'surround',
    'Surround the target',
    c.name,
    [up, down, aim.pc],
    [0, -1, 1],
    '& 4 | 1',
    `One scale note above, one below, then ${aim.n}, the ${aim.role} of ${c.name}, on the beat. Works on any target.`
  );
  // the chord's own notes, top down
  const tri = (x: ChordInfo): Tone[] =>
    [x.tones.find(t => T.deg(t.iv) === 5), x.third, x.tones[0]].filter((t): t is Tone => !!t && (t === x.tones[0] || t.pc !== x.rpc));
  const mine = tri(c),
    others = uniqueChords(P)
      .filter(x => x.name !== c.name)
      .slice(0, 3)
      .map(x =>
        tri(x)
          .map(t => t.n)
          .join(' ')
      );
  add(
    'triad',
    `${mine.map(t => T.prettyIv(t.iv)).join(', ')} through the changes`,
    `${c.name}, then each chord`,
    mine.map(t => t.pc),
    mine.map((_, k) => (k ? -1 : 0)),
    '1 2 3 (rest)',
    `Shown on ${c.name}.` +
      (others.length
        ? ` Keep the rhythm and play the same shape on each chord: ${others.join(', then ')}. One motif, every chord.`
        : ' Keep the rhythm and change only where in the bar it starts.')
  );
  // three scale steps down that arrive on the next chord's 3rd
  const land = nxt.third || nxt.tones[0],
    lead = [3, 2, 1, 0].map(n => stepIn(c.scale.pcs, land.pc, n));
  add(
    'lead',
    'Step down into the next chord',
    `${c.name} into ${nxt.name}`,
    lead,
    [0, -1, -1, -1],
    '2 3 4 | 1',
    `Three steps down ${c.scale.name}, timed so that ${land.n}, the ${land.role} of ${nxt.name}, lands on beat 1 as the chord changes.`,
    `${names(lead.slice(0, 3))} → ${land.n}`
  );
  return out;
}
/** A lick as semitones from its first note. */
export function lickSteps(l: Pick<Lick, 'pcs' | 'dirs'>): number[] {
  const out = [0];
  for (let k = 1; k < l.pcs.length; k++) {
    const up = mod(l.pcs[k] - l.pcs[k - 1]),
      dir = l.dirs[k];
    out.push(out[k - 1] + (dir > 0 ? up || 12 : dir < 0 ? (up || 12) - 12 : up > 6 ? up - 12 : up));
  }
  return out;
}
/** Where on the neck to play a lick: one cell a note, all inside frets lo to hi (widened a fret at a time if it does not fit),
 *  in the octave nearest the middle of that stretch. Empty when the neck cannot hold it. */
export function lickCells(t: Tuning, frets: number, l: Pick<Lick, 'pcs' | 'dirs'>, lo: number, hi: number): Cell[] {
  const steps = lickSteps(l);
  for (let w = 0; w <= frets; w++) {
    const a = Math.max(0, lo - w),
      b = Math.min(frets, hi + w),
      mid = t.midi.reduce((s, m) => s + m, 0) / t.midi.length + (a + b) / 2;
    let best: Cell[] | null = null,
      far = Infinity;
    for (let m0 = Math.min(...t.midi) - 12; m0 <= Math.max(...t.midi) + frets + 12; m0++) {
      if (mod(m0) !== l.pcs[0]) continue;
      const cells: Cell[] = [];
      for (const st of steps) {
        const m = m0 + st,
          prev = cells[cells.length - 1],
          opts: Cell[] = [];
        t.midi.forEach((om, s) => {
          if (m - om >= a && m - om <= b) opts.push([s, m - om]);
        });
        if (!opts.length) break;
        cells.push(opts.sort((p, q) => (prev ? Math.abs(p[1] - prev[1]) - Math.abs(q[1] - prev[1]) : 0) || p[1] - q[1])[0]);
      }
      const d = Math.abs(m0 + steps.reduce((s, x) => s + x, 0) / steps.length - mid);
      if (cells.length === steps.length && d < far) {
        best = cells;
        far = d;
      }
    }
    if (best) return best;
    if (a === 0 && b === frets) break;
  }
  return [];
}
/** The same on the keyboard: the notes around middle C. */
export function lickKeys(l: Pick<Lick, 'pcs' | 'dirs'>): Midi[] {
  const steps = lickSteps(l),
    centre = steps.reduce((s, x) => s + x, 0) / steps.length;
  let m0 = 54 + mod(l.pcs[0] - 54);
  if (m0 + centre > 68) m0 -= 12;
  return steps.map(s => m0 + s);
}
/** Where the lick on show goes on the instrument: neck cells, or keyboard notes. On the neck it is laid out in the
 *  position chosen; with the whole neck on show, in the pentatonic box nearest fret 5. */
function lickPlaces(S: AppState, l: Lick): (string | number)[] {
  if (S.inst === 'keys') return lickKeys(l);
  const p = position(S) ||
    positions(S, true)
      .slice()
      .sort((a, b) => Math.abs(a.lo - 5) - Math.abs(b.lo - 5))[0] || { lo: 4, hi: 8 };
  return lickCells(SH.tuningOf(S), S.frets, l, p.lo, p.hi).map(([s, f]) => s + ':' + f);
}

/* ---------------- The instrument ---------------- */
/** The instrument on the Improvise page for chord i: the notes on show, each drawn by what it is over that chord.
 *  A target is a square, another chord tone is ringed, a note to pass through is hollow, the next chord's targets carry a
 *  dashed ring, and notes outside the chosen position are faint. With a lick on show, its notes are numbered and the rest fade. */
export function shown(
  S: AppState,
  i: number,
  lick = -1,
  note: JP.NoteNow | null = null
): { inst: 'neck' | 'keys'; dots: Map<string | number, Dot>; overlay: OverlayItem[] } {
  // the Jam page with a written part on show: that part, laid out on the instrument (see jamparts.ts)
  const part = JP.shown(S, i, note);
  if (part) return part;
  const P = S.prog,
    I = S.imp,
    onKeys = S.inst === 'keys',
    dots = new Map<string | number, Dot>(),
    overlay: OverlayItem[] = [];
  const c = chordInfo(P, i),
    nxt = c ? nextInfo(P, i) : null,
    nm = naming(P, c),
    t = SH.tuningOf(S);
  const L = c && lick >= 0 ? licks(P, i)[lick] : null,
    places = L ? lickPlaces(S, L) : [],
    showLick = places.length > 0;
  const dset = drillSet(P, I.drill),
    set = noteSet(P, c, I.notes),
    pcs = dset || set.pcs;
  const chord = new Set(c ? c.tones.map(x => x.pc) : []),
    target = new Set(c ? c.targets.map(x => x.pc) : []),
    ahead = new Set(I.ahead && nxt && c && nxt.name !== c.name && !showLick ? nxt.targets.map(x => x.pc) : []),
    pass = new Set(I.pass && c ? passNotes(c, dset ? { pcs: dset, name: '', blue: null } : set) : []);
  const pos = showLick ? null : position(S),
    home = new Set(pos ? pos.cells.map(x => (t.midi[x[0]] + x[1]) % 12) : []),
    inPos = new Set(pos ? pos.cells.map(x => x[0] + ':' + x[1]) : []);
  const one = I.drill === 'string' && !showLick,
    str = drillString(t);
  // a player who is not the soloist sees the notes of the job: the chord's guide notes, or the bass player's root, fifth and way in
  const job = showLick ? null : JM.roleNotes(P, i, jamRole(S));
  if (job && c) {
    const by = new Map(job.notes.map(x => [x.pc, x]));
    const putJob = (key: string | number, m: Midi, f: number): void => {
      const x = by.get(m % 12);
      if (!x) return;
      const y = nm(x.pc),
        iv = I.lab === 'chord' ? y.civ : y.kiv,
        here = !pos || onKeys || (home.has(x.pc) ? inPos.has(key as string) : f >= pos.lo && f <= pos.hi);
      dots.set(key, {
        st: here ? 'on' : 'ghost',
        k: T.kOf(iv),
        lab: I.lab === 'none' ? '' : I.lab === 'note' ? x.n : T.prettyIv(iv),
        sq: x.hot || undefined,
        hi: !x.hot || undefined
      });
    };
    if (onKeys) for (let m = 36; m <= 83; m++) putJob(m, m, -1);
    else
      t.midi.forEach((om, s) => {
        for (let f = 0; f <= S.frets; f++) putJob(s + ':' + f, om + f, f);
      });
    if (pos) overlay.push({ band: [pos.lo, pos.hi], cur: true });
    return { inst: onKeys ? 'keys' : 'neck', dots, overlay };
  }
  const put = (key: string | number, m: Midi, s: number, f: number): void => {
    if (one && (onKeys ? m < DRILL_OCTAVE[0] || m > DRILL_OCTAVE[1] : s !== str)) return;
    const pc = m % 12,
      inSet = pcs.has(pc),
      isTarget = target.has(pc),
      missing = !inSet && isTarget && !dset && !showLick,
      isNext = ahead.has(pc);
    if (!inSet && !missing && !(isNext && !dset)) return;
    const x = nm(pc),
      iv = I.lab === 'chord' ? x.civ : x.kiv;
    const lab = I.lab === 'none' ? '' : I.lab === 'note' ? x.n : T.prettyIv(iv);
    // in a position: the notes of its shape, and any note of the set that the key's scale does not have, within its frets
    const here = !pos || onKeys || (home.has(pc) ? inPos.has(key as string) : f >= pos.lo && f <= pos.hi);
    const cls: string[] = [];
    if (missing) cls.push('miss');
    else if (!inSet) cls.push('nxo');
    else if (pass.has(pc)) cls.push('ps');
    else if (!chord.has(pc) && c) cls.push(I.drill === 'beat1' ? 'sc dimsc' : 'sc');
    if (showLick) cls.push('lkdim');
    dots.set(key, {
      st: here ? 'on' : 'ghost',
      k: T.kOf(iv),
      lab,
      sq: isTarget || undefined,
      hi: (chord.has(pc) && !isTarget) || undefined,
      ring: (isNext && here) || undefined,
      cls: cls.join(' ') || undefined
    });
  };
  if (onKeys) for (let m = 36; m <= 83; m++) put(m, m, -1, -1);
  else
    t.midi.forEach((om, s) => {
      for (let f = 0; f <= S.frets; f++) put(s + ':' + f, om + f, s, f);
    });
  if (pos) overlay.push({ band: [pos.lo, pos.hi], cur: true });
  if (showLick) {
    const order = new Map<string | number, number[]>();
    places.forEach((k, n) => order.set(k, (order.get(k) || []).concat(n + 1)));
    order.forEach((ns, k) => dots.set(k, { st: 'on', k: 'k1', lab: ns.join('·'), cls: 'lk' }));
    if (!onKeys)
      overlay.push({
        route: (places as string[]).map(k => k.split(':').map(Number) as Cell)
      });
  }
  return { inst: onKeys ? 'keys' : 'neck', dots, overlay };
}

/* ---------------- The page: lane, cards, legend ---------------- */
/** The label of each Notes choice for this key. */
export function noteOpts(P: ProgState): Opt[] {
  const key = T.pretty(P.key),
    major = MAJORLIKE.includes(P.mode),
    rel = T.pretty(T.spell(P.key, major ? '6' : 'b3')),
    blue = noteSet(P, null, 'blues').blue as PitchClass;
  const label: Record<string, string> = {
    chord: 'Scale for each chord',
    key: `Key scale · ${key} ${keySc(P).name}`,
    pent: major ? `Pentatonic · ${key} major = ${rel} minor` : `Pentatonic · ${key} minor = ${rel} major`,
    blues: `Blues · pentatonic + ${naming(P, null)(blue).n}`,
    tones: 'Chord tones only'
  };
  return IMP_NOTES.map(([v, l]): Opt => [v, label[v] || l]);
}
/** The chord lane, the Now and Next cards and the Drill card. */
export function top(S: AppState, now: ImpNow): ImpTopProps {
  const P = S.prog,
    I = S.imp,
    n = P.items.length,
    cur = curIndex(P, now.idx),
    c = chordInfo(P, cur),
    nxt = c ? nextInfo(P, cur) : null;
  const bars: ImpBar[] = P.items.map((it, i) => {
    const x = chordInfo(P, i) as ChordInfo;
    return {
      name: x.name,
      numeral: x.numeral,
      scale: x.scale.name,
      land: x.targets.map(t => t.n),
      tag: '',
      rest: false,
      beats: it.b,
      pips: Math.max(1, Math.min(8, Math.ceil(it.b)))
    };
  });
  const set = noteSet(P, c, I.notes),
    dt = drillText(S);
  return {
    active: true,
    keyName: keyName(P),
    bars,
    compact: n > 8,
    cur,
    playing: now.playing,
    beat: now.playing ? Math.max(0, now.beat) : -1,
    mark1: I.drill === 'beat1',
    now: c
      ? {
          name: c.name,
          scale: c.scale.name,
          land: c.targets.map(t => ({ note: t.n, role: t.role })),
          say: advice(P, c, nxt),
          care: careText(P, c, set)
        }
      : null,
    next: !c
      ? null
      : !nxt
        ? {
            name: c.name,
            numeral: c.numeral,
            moves: [],
            note: 'One chord: nothing changes, so there is time to explore the scale and its targets.'
          }
        : nxt.name === c.name
          ? { name: nxt.name, numeral: nxt.numeral, moves: [], note: 'The same chord again: keep your idea going, or repeat it.' }
          : {
              name: nxt.name,
              numeral: nxt.numeral,
              moves: moves(c, nxt).map(moveText),
              note: I.ahead
                ? `The dashed rings on the ${S.inst === 'keys' ? 'keyboard' : 'neck'} are these notes.`
                : `Turn on Look ahead to ring these notes on the ${S.inst === 'keys' ? 'keyboard' : 'neck'}.`
            },
    drill: { value: I.drill, options: drillOpts(S), text: dt.text, why: dt.why },
    jam: S.view === 'jam' ? JM.controls(S, now) : null
  };
}
/** What each marker under the instrument means, for what is on show now. */
export function legend(S: AppState, now: ImpNow): ImpLegendProps {
  const P = S.prog,
    I = S.imp,
    cur = curIndex(P, now.idx),
    c = chordInfo(P, cur),
    nxt = c ? nextInfo(P, cur) : null;
  const L = c && now.lick >= 0 ? licks(P, cur)[now.lick] : null,
    drawn = !!L && lickPlaces(S, L).length > 0,
    dset = drillSet(P, I.drill),
    set = noteSet(P, c, I.notes),
    items: ImpLegendProps['items'] = [];
  // the Jam page with a written part on show: the part itself stands under the instrument, in place of the markers
  if (JP.mode(S)) return { active: true, items: [], colour: '', lick: '', lickName: '', lickOver: '', parts: null };
  const job = drawn ? null : JM.roleNotes(P, cur, jamRole(S));
  if (job && c) {
    const bass = jamRole(S) === 'bass';
    if (job.notes.some(n => n.hot))
      items.push({
        kind: 'target',
        label: bass
          ? 'The way in to the next root'
          : c.third && c.seventh
            ? 'The 3rd and 7th: the chord in two notes'
            : 'The note that says which chord it is'
      });
    items.push({ kind: 'chord', label: bass ? 'Root and 5th' : 'Root and the other chord tones' });
    return { active: true, items, colour: job.cap, lick: '', lickName: '', lickOver: '' };
  }
  if (c) {
    const full = !!c.third && !!c.seventh;
    items.push({ kind: 'target', label: full ? 'Target: 3rd or 7th of the chord' : 'Target: a note of the chord' });
    if (c.tones.length > c.targets.length) items.push({ kind: 'chord', label: 'Other chord tone' });
    if ([...(dset || set.pcs)].some(p => !c.tones.some(t => t.pc === p)))
      items.push({ kind: 'scale', label: 'In the scale, not in the chord' });
    if (!dset && !drawn && c.targets.some(t => !set.pcs.has(t.pc)))
      items.push({ kind: 'miss', label: 'Target missing from these notes: add it' });
    if (I.pass && passNotes(c, dset ? { pcs: dset, name: '', blue: null } : set).length)
      items.push({ kind: 'pass', label: 'Pass through, do not rest' });
    if (I.ahead && nxt && nxt.name !== c.name && !drawn) items.push({ kind: 'next', label: 'Target of the next chord' });
  }
  if (drawn) items.push({ kind: 'lick', label: 'Lick, in playing order' });
  if (!drawn && position(S)) items.push({ kind: 'faint', label: 'Faint: outside the position' });
  return {
    active: true,
    items,
    colour: `Colour = ${I.lab === 'chord' ? 'degree of the chord' : 'degree in the key'}`,
    lick: L ? (drawn ? `Lick on the ${S.inst === 'keys' ? 'keyboard' : 'neck'}: ` : 'Lick: ') : '',
    lickName: L ? L.name : '',
    lickOver: L ? `, over ${L.over}. ${drawn ? 'Follow the numbers.' : 'It does not fit on this neck: ' + L.notes}` : ''
  };
}

/* ---------------- The reference sheets ---------------- */
const MOODS: Record<string, [string, string]> = {
  ionian: ['bright, settled', 'maj7'],
  dorian: ['minor with a lift', 'm7'],
  phrygian: ['dark, Spanish', 'm7'],
  lydian: ['floating, open', 'maj7'],
  mixolydian: ['bluesy major', '7'],
  aeolian: ['sad, plain minor', 'm7'],
  locrian: ['unstable', 'm7♭5']
};
/** The note that gives each mode of the major scale its sound (Ionian's is its 4th: the note Lydian raises). */
export const modeNote = (sid: string): Interval => (SH.CHAR[sid] || ['4'])[0];
const b = (s: string): { b: string } => ({ b: s });
/** The sheet on show in the reference panel, for chord i. */
export function sheet(S: AppState, now: ImpNow): ImpSheet {
  const P = S.prog,
    I = S.imp,
    cur = curIndex(P, now.idx),
    c = chordInfo(P, cur),
    cs = uniqueChords(P),
    key = T.pretty(P.key),
    nmKey = naming(P, null),
    fretted = S.inst !== 'keys';
  const first = (name: string): number => P.items.findIndex((_, i) => (chordInfo(P, i) as ChordInfo).name === name);
  const empty = 'Add chords to the session first: “+ chord” in the strip above, or pick a progression under Reference.';
  switch (I.sheet) {
    case 'targets': {
      const seen = new Set<string>(),
        rows: NonNullable<ImpSheet['table']>['rows'] = [];
      P.items.forEach((_, i) => {
        const x = chordInfo(P, i) as ChordInfo,
          y = nextInfo(P, i);
        if (!y || y.name === x.name || seen.has(x.name + '>' + y.name)) return;
        seen.add(x.name + '>' + y.name);
        rows.push({
          sel: i,
          cur: !!c && c.name === x.name && (nextInfo(P, cur) as ChordInfo).name === y.name,
          cells: [[[b(x.name), ' → ', b(y.name)]], moves(x, y).map(moveText)]
        });
      });
      // the lines that never move more than a tone (the smoothest one, when none does), each once
      const all = guideLines(P, 0, 8).filter((l, k, a) => a.findIndex(x => x.tones.every((t, j) => t.pc === l.tones[j].pc)) === k),
        smooth = all.filter(l => l.max <= 2),
        lines = (smooth.length ? smooth : all).slice(0, 2),
        far = Math.max(...lines.map(l => l.max), 0),
        more = P.items.length > 8;
      return {
        title: 'Target map for this progression',
        intro: rows.length ? '' : P.items.length ? 'Only one chord here: there is no change to aim for.' : empty,
        table: rows.length ? { head: ['Change', 'Smallest moves'], rows } : null,
        paras: rows.length
          ? [
              {
                muted: false,
                text: [
                  `${lines.length > 1 ? 'Two lines run' : 'One line runs'} through ${more ? 'the first eight chords' : 'the chords'} ` +
                    (far <= 1
                      ? 'in steps of a semitone at most:'
                      : far <= 2
                        ? 'in steps of a tone at most:'
                        : 'with the smallest steps there are:')
                ]
              },
              ...lines.map(l => ({
                muted: false,
                text: [b(l.tones.map(t => t.n).join(' → ')), ` (${l.tones.map(t => t.role).join(', ')})`] as Rich
              })),
              {
                muted: true,
                text: [
                  'Play either line as long notes while the band plays. Then fill the gaps between its notes. That is a solo that follows the changes.'
                ]
              }
            ]
          : []
      };
    }
    case 'modes':
      return {
        title: 'Mode moods',
        intro: '',
        table: {
          head: ['Mode', 'Sounds', 'Its note', 'Over'],
          rows: T.MODES.map(m => {
            const on = !!c && c.scale.id === m.id,
              iv = modeNote(m.id);
            return {
              sel: -1,
              cur: on,
              cells: [
                [[b(shortScale(m.name))]],
                [[MOODS[m.id][0]]],
                [[T.prettyIv(iv) + (on && c ? ` (${T.pretty(T.spell(c.scale.root, iv))})` : '')]],
                [[MOODS[m.id][1]]]
              ] as Rich[][]
            };
          })
        },
        paras: [
          {
            muted: false,
            text: [
              'The note in the third column gives the mode its sound. To make a mode heard, play that note against the chord and let it ring. Ionian is the exception: its 4th rubs against the chord’s 3rd, so pass through it.'
            ]
          },
          {
            muted: true,
            text: [
              c && MOODS[c.scale.id]
                ? `Marked: the mode in use over ${c.name}.`
                : 'The Scales page rings these same notes on the instrument.'
            ]
          }
        ]
      };
    case 'phrase': {
      const major = MAJORLIKE.includes(P.mode),
        bend = (
          major
            ? [
                ['2', '3'],
                ['5', '6']
              ]
            : [
                ['4', '5'],
                ['b7', '1']
              ]
        )
          .map(([x, y]) => `${T.pretty(T.spell(P.key, x))} up to ${T.pretty(T.spell(P.key, y))}`)
          .join(' and ');
      const way =
        S.inst === 'guitar'
          ? `Slide from a fret below, hammer on, or bend up. Whole-tone bends that land in this key’s pentatonic: ${bend}.`
          : S.inst === 'bass'
            ? 'Slide from a fret below or hammer on. A plain note starts to sound intended.'
            : 'Lean on the note a step below for an instant, a grace note, before the one you mean.';
      return {
        title: 'Phrasing',
        intro: '',
        table: null,
        paras: [],
        tips: [
          ['Leave space', 'Play for two beats, rest for two. A singer has to breathe; so should a solo.'],
          ['Rhythm before notes', 'A good rhythm on one note beats a run of correct notes with none.'],
          ['Repeat, then change one thing', 'Say it, say it again, then alter the ending. That is a motif.'],
          ['Land on the chord', 'Finish on a 3rd or 7th of the chord that is sounding. Start anywhere.'],
          ['Do not start on beat 1', 'Come in on the “and” of 1 or on beat 2. The phrase will swing.'],
          ['Give notes a way in', way],
          ['Build a shape', 'Start low and sparse. Save the highest note and the fastest playing for one place.'],
          ['Sing it first', 'If you can sing it you can remember it, and so can a listener.']
        ].map(([head, text]) => ({ head, text }))
      };
    }
    case 'licks': {
      const ls = c ? licks(P, cur) : [];
      return {
        title: 'Lick ideas',
        intro: ls.length
          ? `Starting points over ${(c as ChordInfo).name}, worked out for this key. Show one on the ${fretted ? 'neck' : 'keyboard'}, play it, then change its rhythm or its last note.`
          : empty,
        table: null,
        paras: [],
        licks: ls.map((l, i) => ({
          i,
          name: l.name,
          on: now.lick === i,
          button: now.lick === i ? (fretted ? 'On the neck' : 'On the keys') : fretted ? 'Show on neck' : 'Show on keys',
          code: `${l.notes}   rhythm: ${l.rhythm}`,
          text: `Over ${l.over}. ${l.text}`
        }))
      };
    }
    case 'games': {
      const was = I.drill,
        cards = drillOpts(S)
          .filter(([v]) => v !== 'free')
          .map(([v, label]) => {
            const d = drillText({ ...S, imp: { ...I, drill: v } });
            return {
              head: label,
              text: d.text + ' ' + d.why,
              action: 'idrill',
              value: v,
              on: was === v,
              button: was === v ? 'On' : 'Start'
            };
          });
      return {
        title: 'Games',
        intro: 'Each game is one rule. Start one and it becomes the Drill: the ones that limit notes also limit the instrument.',
        table: null,
        paras: [{ muted: true, text: ['Pick Free play in the Drill dropdown to stop a game.'] }],
        tips: [
          ...cards,
          { head: 'No repeats', text: 'Do not play the same note twice in a row. It forces you to move.' },
          fretted
            ? { head: 'Two positions', text: 'Start every phrase in one position and end it in the next one up.' }
            : { head: 'Two octaves', text: 'Start every phrase in one octave and end it in the next one up.' }
        ]
      };
    }
    default: {
      const kp = keyPcs(P),
        same = cs.every(x => x.scale.pcs.length === kp.size && x.scale.pcs.every(p => kp.has(p))),
        away = cs.filter(x => !x.scale.pcs.every(p => kp.has(p)));
      const pent = scalePcs(P.key, pentId(P)),
        left = [...kp].filter(p => !pent.includes(p)).sort((x, y) => mod(x - T.pc(P.key)) - mod(y - T.pc(P.key))),
        major = MAJORLIKE.includes(P.mode),
        rel = T.pretty(T.spell(P.key, major ? '6' : 'b3'));
      const paras: ImpSheet['paras'] = [];
      if (cs.length) {
        paras.push({ muted: true, text: ['Tap a chord to put it on the instrument.'] });
        if (same)
          paras.push({
            muted: false,
            text: [
              `${cs.length > 1 ? 'All of these scales are' : 'This scale is'} the same seven notes: ${[...kp]
                .sort((x, y) => mod(x - T.pc(P.key)) - mod(y - T.pc(P.key)))
                .map(p => nmKey(p).n)
                .join(
                  ' '
                )}. What changes is which of them are home. So one shape covers the whole progression, and the squares tell you where to stop.`
            ]
          });
        else
          paras.push({
            muted: false,
            text: [
              `Over ${list(away.map(x => x.name))} the scale leaves the key: ${away
                .map(x => `${x.scale.name} brings ${list(x.scale.pcs.filter(p => !kp.has(p)).map(p => naming(P, x)(p).n))}`)
                .join('; ')}. Landing on a note from outside the key is what makes the change heard.`
            ]
          });
        paras.push({
          muted: false,
          text: [
            `Fewer notes: ${key} ${major ? 'major' : 'minor'} pentatonic (${pent.map(p => nmKey(p).n).join(' ')}) is the same five notes as ${rel} ${major ? 'minor' : 'major'} pentatonic. ` +
              (P.mode === 'harmmin'
                ? `It has ${nmKey(mod(T.pc(P.key) + 10)).n} where this key has ${nmKey(mod(T.pc(P.key) + 11)).n}: over the V chord, reach for ${nmKey(mod(T.pc(P.key) + 11)).n}.`
                : `It leaves out ${list(left.map(p => nmKey(p).n))}, the two notes most likely to clash, which are also the notes that give some chords their colour.`)
          ]
        });
        paras.push({
          muted: true,
          text: [
            'For a chord outside the key Studio picks a scale from the chord’s own type, for example Mixolydian on a 7th chord that is not the V.'
          ]
        });
      }
      return {
        title: 'Which scale over which chord',
        intro: cs.length ? '' : empty,
        table: cs.length
          ? {
              head: ['Chord', 'Scale', 'Land on', 'Pass through'],
              rows: cs.map(x => ({
                sel: first(x.name),
                cur: !!c && c.name === x.name,
                cells: [
                  [[b(x.name)]],
                  [[x.scale.name]],
                  [[x.targets.map(t => t.n).join(', ')]],
                  [
                    [
                      passNotes(x, { pcs: new Set(x.scale.pcs), name: '', blue: null })
                        .map(p => naming(P, x)(p).n)
                        .join(', ') || 'none'
                    ]
                  ]
                ] as Rich[][]
              }))
            }
          : null,
        paras
      };
    }
  }
}
/** The reference panel: its sheets, the one on show, and whether it is open (side: there is room for it beside the instrument). */
export function ref(S: AppState, now: ImpNow, side: boolean): ImpRefProps {
  const I = S.imp;
  // the Jam page has its own sheets: Jamming, then the drum and bass playbook
  if (S.view === 'jam')
    return {
      active: true,
      open: refOpen(S, side),
      sheet: S.jam.sheet,
      sheets: JB.sheetChips(S.jam.sheet),
      body: JB.sheet(S, S.jam.sheet, now.routine) || JM.sheet(S)
    };
  return {
    active: true,
    open: refOpen(S, side),
    sheet: I.sheet,
    sheets: IMP_SHEETS.map(([v, l]): ChipItem => ({ value: v, label: l, on: I.sheet === v })),
    body: sheet(S, now)
  };
}
/** The reference panel is open: as chosen, or until then wherever it fits beside the instrument. */
export const refOpen = (S: AppState, side: boolean): boolean => (S.imp.ref === 'auto' ? side : S.imp.ref === 'open');
/** The dot-label choices of the Improvise page. */
export const labOpts = (): Opt[] => IMP_LABS.map(([v, l]): Opt => [v, l]);
/** A move as one plain sentence. */
export const moveLine = (m: Move): string => plainText(moveText(m));

/* ---------------- With the band ---------------- */
/** The band as it plays on the Improvise page: the lead run of the instrument on show sits out, so the player is the soloist.
 *  The saved role is not touched. */
export function soloCtx(c: PG.ProgCtx): PG.ProgCtx {
  const own = c.inst === 'keys' ? 'keys' : c.inst === 'guitar' ? 'guitar' : null;
  if (!own || c.prog.parts[own].role !== 'run') return c;
  return { ...c, prog: { ...c.prog, parts: { ...c.prog.parts, [own]: { ...c.prog.parts[own], role: 'off' } } } };
}
