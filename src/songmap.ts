/* Studio — song maps: the arrangement of a whole song as a timeline. A map is the other face of a Notebook song: the same
   list of sections, each with a length in bars, a repeat count, a progression, who plays and how hard. This module holds
   what a map is made of, how it is changed and checked, how it is turned into the bars the band plays (the sequencer,
   with its loop, "go next", "stay" and practise options), who plays in each bar, and the chart as plain text.
   Pure functions over plain data: no DOM, no audio, nothing sent anywhere. */
import { T, type NoteName } from './theory';
import type { ProgItem } from './state';
import { cleanItems } from './state';
import { JAM_ENDINGS, KEYMODES, type Groove } from './data';
import type { PlanBass } from './midi';
import type { ProgNote } from './prog';
import { chordRoot, ivFor } from './prog';
import { tagBars, endRing, TAG_REPEATS } from './jam';
import * as SG from './songs';
import type { Book, Section, Song } from './songs';

/* ---------------- What a map is made of ---------------- */
/** The members of the band a section sets a level for, in the order they are shown. "lead" is the band's lead line;
 *  "you" is the player's own part, which is written down and shown but not played by the band. */
export const MEMBERS: [string, string][] = [
  ['drums', 'Drums'],
  ['bass', 'Bass'],
  ['keys', 'Keys'],
  ['guitar', 'Guitar'],
  ['lead', 'Lead'],
  ['you', 'You']
];
/** Whom a note of a section can be for. */
export const ROLES: [string, string][] = [['all', 'Everyone'], ...MEMBERS];
/** How much a member plays in a section: 0 Out, 1 Light, 2 In, 3 Full. */
export const LEVELS = ['Out', 'Light', 'In', 'Full'];
/** The three views of a map. */
export const MAP_LOOKS: [string, string][] = [
  ['timeline', 'Timeline'],
  ['chart', 'Chart'],
  ['list', 'List']
];
/** The speeds a song can be practised at, as a share of its tempo. */
export const MAP_SPEEDS = [1, 0.85, 0.7, 0.5];
/** The most of each thing a map keeps. */
export const MAP_MAX = { bars: 32, times: 4, chords: 16, beats: 16, note: 200, cue: 120, drill: 8 };
/** What a section adds to the lyric's section for the map. src: where its progression comes from: the id of a kind of
 *  section (the song's shared progression of that kind) or 'own' (the chords in own). level: its intensity, 1 to 5.
 *  mix: each member's level. feel: the name of the drum groove it is played with ('' the session's).
 *  cue: its lyric cue when the lyric has no line for it. notes: a note for each role. */
export interface SecMap {
  bars: number;
  times: number;
  src: string;
  own: ProgItem[];
  level: number;
  mix: Record<string, number>;
  feel: string;
  cue: string;
  notes: Record<string, string>;
}
/** What a song adds for the map. key and mode: '' for the session's; tempo: 0 for the session's. count: bars counted in.
 *  ending: how it ends (one of the Jam page's endings). progs: the shared progression of each kind of section; a kind with
 *  none plays the session's progression. */
export interface SongMap {
  key: string;
  mode: string;
  tempo: number;
  count: number;
  ending: string;
  progs: Record<string, ProgItem[]>;
}
/** What a map takes from the session: its key, tempo and progression, for whatever the song does not set itself. */
export interface Sess {
  key: string;
  mode: string;
  tempo: number;
  items: ProgItem[];
}

/* ---------------- Making and checking ---------------- */
const copyItems = (items: ProgItem[]): ProgItem[] => JSON.parse(JSON.stringify(items.slice(0, MAP_MAX.chords)));
/** The band as a section has it until it is changed: everyone in, and no lead line over the top. */
export const newMix = (): Record<string, number> => ({ drums: 2, bass: 2, keys: 2, guitar: 2, lead: 0, you: 2 });
/** The map of a new section: eight bars, once, the shared progression of its kind, a middling intensity. */
export const newSecMap = (kind = 'verse'): SecMap => ({
  bars: 8,
  times: 1,
  src: kind,
  own: [],
  level: 3,
  mix: newMix(),
  feel: '',
  cue: '',
  notes: {}
});
export const newSongMap = (): SongMap => ({ key: '', mode: '', tempo: 0, count: 1, ending: 'home', progs: {} });
/** A copy of a section's map that shares nothing with it. */
export const copySecMap = (m: SecMap): SecMap => ({ ...m, own: copyItems(m.own), mix: { ...m.mix }, notes: { ...m.notes } });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const int = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d;
const isKind = (k: unknown): k is string => typeof k === 'string' && SG.KINDS.some(x => x[0] === k);
const NOTE_NAMES: string[] = T.ROOTS.flat();
/** Chords from a save, each whole and no longer than a chord may be. */
const cleanProg = (x: unknown): ProgItem[] =>
  cleanItems(x)
    .slice(0, MAP_MAX.chords)
    .map(it => ({ ...it, b: int(it.b, 4, 1, MAP_MAX.beats) }));
/** The map of a section from a save: every part whole, or as a new section has it. kind: the section's kind. */
export function cleanSecMap(x: unknown, kind: string): SecMap {
  const d = newSecMap(kind);
  if (!isObj(x)) return d;
  const mix = newMix(),
    notes: Record<string, string> = {};
  MEMBERS.forEach(([id]) => {
    if (isObj(x.mix)) mix[id] = int(x.mix[id], mix[id], 0, 3);
  });
  ROLES.forEach(([id]) => {
    const v = isObj(x.notes) ? x.notes[id] : undefined;
    if (typeof v === 'string' && v.trim()) notes[id] = v.slice(0, MAP_MAX.note);
  });
  return {
    bars: int(x.bars, d.bars, 1, MAP_MAX.bars),
    times: int(x.times, 1, 1, MAP_MAX.times),
    src: x.src === 'own' || isKind(x.src) ? x.src : kind,
    own: cleanProg(x.own),
    level: int(x.level, 3, 1, 5),
    mix,
    feel: typeof x.feel === 'string' ? x.feel.slice(0, 60) : '',
    cue: typeof x.cue === 'string' ? x.cue.replace(/[\r\n]+/g, ' ').slice(0, MAP_MAX.cue) : '',
    notes
  };
}
/** The map of a song from a save. */
export function cleanSongMap(x: unknown): SongMap {
  const d = newSongMap();
  if (!isObj(x)) return d;
  const progs: Record<string, ProgItem[]> = {};
  if (isObj(x.progs))
    SG.KINDS.forEach(([k]) => {
      if (Array.isArray(x.progs[k])) progs[k] = cleanProg(x.progs[k]);
    });
  const key = NOTE_NAMES.includes(x.key) && KEYMODES.some(m => m[0] === x.mode) ? (x.key as string) : '';
  return {
    key,
    mode: key ? x.mode : '',
    tempo: typeof x.tempo === 'number' && x.tempo >= 30 && x.tempo <= 300 ? Math.round(x.tempo) : 0,
    count: int(x.count, 1, 0, 2),
    ending: JAM_ENDINGS.some(e => e[0] === x.ending) ? x.ending : 'home',
    progs
  };
}

/* ---------------- Reading a map ---------------- */
/** The key and mode a song is played in, and its tempo: its own, or the session's. */
export const keyOf = (s: Song, sess: Sess): { key: string; mode: string } =>
  s.map.key ? { key: s.map.key, mode: s.map.mode } : { key: sess.key, mode: sess.mode };
export const tempoOf = (s: Song, sess: Sess): number => s.map.tempo || sess.tempo;
/** The session as a song sees it: the song's own key and tempo over the session's. */
export const sessOf = (s: Song, sess: Sess): Sess => ({ ...sess, ...keyOf(s, sess), tempo: tempoOf(s, sess) });
/** The name of each section on the map: verses are always numbered; another kind is numbered when the song has more
 *  than one of it. (A repeat is a section of its own here: the second chorus is "Chorus 2".) */
export function names(s: Song): string[] {
  const key = (x: Section): string => (x.kind === 'other' ? 'other:' + x.label.trim().toLowerCase() : x.kind),
    base = (x: Section): string =>
      x.kind === 'other' ? x.label.trim() || 'Section' : (SG.KINDS.find(k => k[0] === x.kind) || SG.KINDS[0])[1],
    count = new Map<string, number>(),
    seen = new Map<string, number>();
  s.sections.forEach(x => count.set(key(x), (count.get(key(x)) || 0) + 1));
  return s.sections.map(x => {
    const k = key(x),
      i = (seen.get(k) || 0) + 1;
    seen.set(k, i);
    return base(x) + (x.kind === 'verse' || (count.get(k) as number) > 1 ? ' ' + i : '');
  });
}
/** The rehearsal letter of section i: A to Z, then AA, AB… */
export const letter = (i: number): string =>
  (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));
/** The chords a section is played over: its own, the song's shared progression of the kind it follows, or the session's
 *  when that kind has none yet. */
export function itemsOf(s: Song, sec: Section, sess: Sess): ProgItem[] {
  if (sec.map.src === 'own') return sec.map.own;
  return s.map.progs[sec.map.src] || sess.items;
}
/** Where a section's progression comes from, in words. */
export function srcText(s: Song, sec: Section): string {
  if (sec.map.src === 'own') return 'Its own';
  const k = (SG.KINDS.find(x => x[0] === sec.map.src) || SG.KINDS[0])[1];
  return s.map.progs[sec.map.src] ? `This song: ${k} progression` : `This song: ${k} progression (the session’s, until it is changed)`;
}
/** The other sections that follow the same shared progression as section si (none when it has its own). */
export function sharedWith(s: Song, si: number): number[] {
  const sec = s.sections[si];
  if (!sec || sec.map.src === 'own') return [];
  return s.sections.map((_x, i) => i).filter(i => i !== si && s.sections[i].map.src === sec.map.src);
}
/** How many bars a progression lasts (at least one). */
export const progBars = (items: ProgItem[]): number =>
  Math.max(
    1,
    items.reduce((a, it) => a + it.b, 0)
  ) / 4;
/** The name of a chord in a key, and its Roman numeral. */
export const chordName = (key: string, it: ProgItem): string => T.chordName(chordRoot(key as NoteName, it), it.q);
export const chordNumeral = (it: ProgItem): string => T.numeral(it.iv as Parameters<typeof T.numeral>[0], it.q);
/** The lyric cue of a section: the first line with words of the lyric it shows, or the cue written on the map. */
export function cueOf(s: Song, sec: Section): { text: string; lyric: boolean } {
  const l = SG.linesOf(s, sec).find(x => !SG.blank(x));
  return l ? { text: l.t.trim(), lyric: true } : { text: sec.map.cue, lyric: false };
}

/* ---------------- The form: every bar in order ---------------- */
/** One bar of the form: its place in the whole song, its section, which time through the section, and the bar within it. */
export interface FormBar {
  n: number;
  si: number;
  id: string;
  rep: number;
  bar: number;
}
/** How many bars a section takes with its repeats. */
export const spanOf = (sec: Section): number => sec.map.bars * sec.map.times;
/** The bar of the form each section starts on, and the length of the whole form. */
export function starts(s: Song): { at: number[]; total: number } {
  const at: number[] = [];
  let n = 0;
  s.sections.forEach(x => {
    at.push(n);
    n += spanOf(x);
  });
  return { at, total: n };
}
/** The whole form, bar by bar, with the repeats written out. */
export function expand(s: Song): FormBar[] {
  const out: FormBar[] = [];
  s.sections.forEach((sec, si) => {
    for (let rep = 0; rep < sec.map.times; rep++)
      for (let bar = 0; bar < sec.map.bars; bar++) out.push({ n: out.length, si, id: sec.id, rep, bar });
  });
  return out;
}
/** How long the form lasts at a tempo, in seconds (four beats to the bar). */
export const seconds = (bars: number, tempo: number): number => (bars * 4 * 60) / Math.max(30, tempo);
/** Seconds as "3:26". */
export const clock = (sec: number): string => Math.floor(Math.round(sec) / 60) + ':' + String(Math.round(sec) % 60).padStart(2, '0');
/** A piece of a chord inside one bar: the chord, the beats of the bar it fills, and how far into the chord it starts. */
export interface Slice {
  ci: number;
  from: number;
  to: number;
  at: number;
}
/** The chords of bar number `bar` of a section (from 0): the progression goes round as often as the section needs it.
 *  Empty when there are no chords. */
export function barSlices(items: ProgItem[], bar: number): Slice[] {
  const total = items.reduce((a, it) => a + it.b, 0);
  if (!items.length || total <= 0) return [];
  const out: Slice[] = [];
  let pos = (bar * 4) % total,
    ci = 0,
    acc = 0;
  while (acc + items[ci].b <= pos) acc += items[ci++].b;
  let from = 0;
  while (from < 4 - 1e-9) {
    const at = pos - acc,
      len = Math.min(items[ci].b - at, 4 - from);
    out.push({ ci, from, to: from + len, at });
    from += len;
    pos += len;
    if (pos >= acc + items[ci].b - 1e-9) {
      acc += items[ci].b;
      ci++;
      if (ci >= items.length) {
        ci = 0;
        acc = 0;
        pos = 0;
      }
    }
  }
  return out;
}
/** The chord a tune ends on: its home chord, or its first chord when it has none (−1 with no chords). */
export const homeOf = (items: ProgItem[]): number =>
  items.length
    ? Math.max(
        0,
        items.findIndex(it => it.semi === 0)
      )
    : -1;

/* ---------------- Who plays, and how hard ---------------- */
/** One member in one bar: whether it plays, how loud (1 is as written) and how busy (−1 thinner, 0 as written, 1 busier). */
export interface Voice {
  on: boolean;
  vel: number;
  dens: number;
}
export type BarMix = Record<'drums' | 'bass' | 'keys' | 'guitar' | 'lead', Voice>;
/** How loud the band is at each intensity: 3 is as written. */
export const INTENSITY = [0, 0.72, 0.86, 1, 1.1, 1.2];
/** How loud a member is at each level: In is as written. */
export const LEVEL_VEL = [0, 0.7, 1, 1.15];
/** What each member of the band does in a section: Out is silent, Light is thinner and quieter, In is as written, Full
 *  is busier and louder, all of it scaled by the section's intensity. mine: the member whose part the player has muted
 *  ('' none). */
export function mixOf(sec: Section, mine = ''): BarMix {
  const k = INTENSITY[sec.map.level] || 1,
    v = (id: string): Voice => {
      const l = id === mine ? 0 : sec.map.mix[id];
      return { on: l > 0, vel: Math.round(k * LEVEL_VEL[l] * 1000) / 1000, dens: l === 1 ? -1 : l === 3 ? 1 : 0 };
    };
  return { drums: v('drums'), bass: v('bass'), keys: v('keys'), guitar: v('guitar'), lead: v('lead') };
}
/** The member of the band that plays the player's own instrument. */
export const mineOf = (inst: string): string => (inst === 'keys' ? 'keys' : inst === 'bass' ? 'bass' : 'guitar');
/** A bass line thinned or as written: Light keeps the notes on beats 1 and 3 and lets them ring. */
export function thinBass(evs: PlanBass[], dens: number): PlanBass[] {
  if (dens >= 0 || !evs.length) return evs;
  const keep = evs.filter(e => Math.abs(e.at / 2 - Math.round(e.at / 2)) < 1e-6);
  return (keep.length ? keep : [evs[0]]).map(e => ({ ...e, len: Math.max(e.len, 1.8) }));
}
/** What guitar or keys play over one chord, thinned or filled out. Light: the chords on beats 1 and 3, left to ring, and
 *  every second note of a run. Full: a soft upstroke of the top notes on every half beat the part leaves empty.
 *  beats: the chord's length. */
export function thinNotes(notes: ProgNote[], dens: number, beats: number): ProgNote[] {
  if (!dens || !notes.length) return notes;
  const chords = notes.filter(e => !e.run),
    runs = notes.filter(e => e.run);
  if (dens < 0) {
    const keep = chords.filter(e => Math.abs(e.at / 2 - Math.round(e.at / 2)) < 1e-6);
    return [
      ...(keep.length ? keep : chords.slice(0, 1)).map(e => ({ ...e, len: Math.max(e.len, 1.9) })),
      ...runs.filter((_e, i) => i % 2 === 0).map(e => ({ ...e, len: e.len * 2 }))
    ];
  }
  const extra: ProgNote[] = [];
  [...new Set(chords.map(e => e.part))].forEach(part => {
    const mine = chords.filter(e => e.part === part),
      full = mine.reduce((a, e) => (e.ms.length > a.length ? e.ms : a), mine[0].ms);
    for (let at = 0.5; at < beats - 1e-6; at += 1)
      if (!mine.some(e => Math.abs(e.at - at) < 0.2)) extra.push({ at, len: 0.4, vel: 0.42, part, ms: full.slice(-3).reverse(), strum: 0 });
  });
  return [...notes, ...extra];
}
/** The drum hits of one step of a groove: [drum, how loud]. Light keeps the hits on the beat and the accents; Full adds
 *  a soft hi-hat wherever the cymbals leave a gap and, at the top of a section, a crash. */
export function kitHits(g: Groove, step: number, dens: number, top = false): [string, number][] {
  const gi = step % g.steps,
    spb = g.steps === 12 ? 3 : 4,
    out: [string, number][] = [];
  Object.keys(g.tracks).forEach(id => {
    const v = g.tracks[id][gi];
    if (!v) return;
    if (dens < 0 && v !== 2 && gi % spb !== 0) return;
    out.push([id, v === 2 ? 1 : 0.6]);
  });
  if (dens > 0) {
    const cym = ['chh', 'ohh', 'ride'].some(id => g.tracks[id] && g.tracks[id][gi]);
    if (!cym && (g.steps === 12 || gi % 2 === 0)) out.push(['chh', 0.35]);
    if (top && gi === 0) out.push(['ohh', 0.8]);
  }
  return out;
}
/** What changes for the band from one section to the next, in words: "Drums in, bass out". */
export function changes(from: Section | null, to: Section): string {
  const out: string[] = [];
  MEMBERS.forEach(([id, name]) => {
    if (id === 'you') return;
    const a = from ? from.map.mix[id] : -1,
      b = to.map.mix[id];
    if (a !== b) out.push((out.length ? name.toLowerCase() : name) + ' ' + LEVELS[b].toLowerCase());
  });
  return out.join(', ');
}

/* ---------------- The sequencer: which bar comes next ---------------- */
/** What the player has asked for while the song plays. loop: go round a range of sections (ids), with a bar counted in
 *  each time round when count is set. stay: play the section again when it ends. next: go to a section, on the next bar
 *  line or at the end of the section sounding. drill: play one section so many times before moving on. */
export interface Steer {
  loop: { from: string; to: string; count: boolean } | null;
  stay: boolean;
  next: { id: string; when: string } | null;
  drill: { id: string; times: number } | null;
}
export const newSteer = (): Steer => ({ loop: null, stay: false, next: null, drill: null });
/** One bar as the sequencer hands it out. type: 'count' a bar counted in before section si, 'bar' a bar of the form,
 *  'end' the last chord ringing. n: the bar's place in the whole form. pass: how many times in a row the section has
 *  been played before this time (stay, a drill). tag: a bar of the ending's tag. left: the bars still to play before the
 *  end as things stand, this one included (Infinity while something goes round). */
export interface SeqBar {
  type: 'count' | 'bar' | 'end';
  si: number;
  id: string;
  rep: number;
  bar: number;
  n: number;
  pass: number;
  tag: boolean;
  left: number;
}
/** Where the sequencer is: the bar it handed out last. */
export interface SeqState {
  phase: 'count' | 'form' | 'tag' | 'end' | 'done';
  /** nothing of the form has been handed out yet */
  fresh: boolean;
  si: number;
  id: string;
  rep: number;
  bar: number;
  pass: number;
  /** bars still to count in, and bars of the tag still to play */
  countLeft: number;
  tagLeft: number;
}
const clampSi = (s: Song, si: number): number => Math.max(0, Math.min(s.sections.length - 1, Math.floor(si) || 0));
const indexOf = (s: Song, id: string): number => s.sections.findIndex(x => x.id === id);
/** The loop as section numbers, lowest first (null when its sections are gone). */
export function loopRange(s: Song, steer: Steer): [number, number] | null {
  if (!steer.loop) return null;
  const a = indexOf(s, steer.loop.from),
    b = indexOf(s, steer.loop.to);
  return a < 0 || b < 0 ? null : [Math.min(a, b), Math.max(a, b)];
}
/** Ready to play a song from section `from`, with so many bars counted in first. */
export function seqStart(s: Song, from = 0, count = s.map.count): SeqState {
  const si = clampSi(s, from);
  return {
    phase: count > 0 ? 'count' : 'form',
    fresh: true,
    si,
    id: s.sections[si].id,
    rep: 0,
    bar: 0,
    pass: 0,
    countLeft: Math.max(0, Math.min(2, Math.floor(count) || 0)),
    tagLeft: 0
  };
}
/** What follows the end of a section (all its repeats played): 'again' the same section, a section number, with a bar
 *  counted in first when count is set, or 'end'. Go next comes first, then a drill, then Stay, then the loop. */
export function afterSection(
  s: Song,
  si: number,
  pass: number,
  steer: Steer
): { to: number | 'again' | 'end'; count: boolean; took: boolean } {
  const sec = s.sections[si],
    nx = steer.next ? indexOf(s, steer.next.id) : -1;
  if (nx >= 0) return { to: nx, count: false, took: true };
  if (steer.drill && sec && steer.drill.id === sec.id && pass + 1 < steer.drill.times) return { to: 'again', count: false, took: false };
  if (steer.stay) return { to: 'again', count: false, took: false };
  const lr = loopRange(s, steer);
  if (lr && si === lr[1]) return { to: lr[0], count: !!(steer.loop && steer.loop.count), took: false };
  return si + 1 < s.sections.length ? { to: si + 1, count: false, took: false } : { to: 'end', count: false, took: false };
}
/** The bars still to play from a place to the end of the song when nothing goes round (that bar included). */
function barsLeft(s: Song, st: SeqState, steer: Steer): number {
  if (steer.stay || steer.next || loopRange(s, steer)) return Infinity;
  const sec = s.sections[st.si];
  if (steer.drill && steer.drill.times > 1 && s.sections.slice(st.si).some(x => x.id === (steer.drill as { id: string }).id)) {
    if (steer.drill.id !== sec.id || st.pass + 1 < steer.drill.times) return Infinity;
  }
  let n = sec.map.bars - st.bar + (sec.map.times - 1 - st.rep) * sec.map.bars;
  for (let i = st.si + 1; i < s.sections.length; i++) n += spanOf(s.sections[i]);
  return n;
}
/** The next bar to play, or null when the song is over. It reads the song and the player's wishes afresh each time, so a
 *  change made while playing counts from the next bar line; a "go next" that is taken is cleared from the wishes. */
export function seqNext(s: Song, st: SeqState, steer: Steer): SeqBar | null {
  const at0 = starts(s).at;
  const out = (type: SeqBar['type'], tag = false, left = Infinity): SeqBar => ({
    type,
    si: st.si,
    id: st.id,
    rep: st.rep,
    bar: st.bar,
    n: (at0[st.si] || 0) + st.rep * s.sections[st.si].map.bars + st.bar,
    pass: st.pass,
    tag,
    left
  });
  const goTo = (si: number, pass: number): void => {
    st.si = clampSi(s, si);
    st.id = s.sections[st.si].id;
    st.rep = 0;
    st.bar = 0;
    st.pass = pass;
  };
  if (st.phase === 'done') return null;
  // the section may have been moved, changed or taken out since the last bar
  const found = indexOf(s, st.id);
  if (found < 0) {
    goTo(st.si, 0);
    st.fresh = true;
    if (st.phase === 'tag' || st.phase === 'end') st.phase = 'form';
  } else st.si = found;
  let sec = s.sections[st.si];
  if (st.phase === 'count') {
    if (st.countLeft > 0) {
      st.countLeft--;
      return out('count');
    }
    st.phase = 'form';
  }
  if (st.phase === 'end') {
    st.phase = 'done';
    return out('end', false, 0);
  }
  if (st.phase === 'tag') {
    const k = tagBars(s.map.ending, sec.map.bars);
    if (st.tagLeft > 0 && k > 0) {
      st.rep = sec.map.times - 1;
      st.bar = sec.map.bars - k + ((k * TAG_REPEATS - st.tagLeft) % k);
      st.tagLeft--;
      return out('bar', true, st.tagLeft + 1);
    }
    st.phase = 'done';
    st.bar = Math.max(0, sec.map.bars - 1);
    return out('end', false, 0);
  }
  // the form
  if (st.fresh) {
    st.fresh = false;
    st.rep = Math.min(st.rep, sec.map.times - 1);
    st.bar = Math.min(st.bar, sec.map.bars - 1);
    return out('bar', false, barsLeft(s, st, steer));
  }
  // "go next" on the bar line
  if (steer.next && steer.next.when !== 'end') {
    const nx = indexOf(s, steer.next.id);
    steer.next = null;
    if (nx >= 0) {
      goTo(nx, 0);
      return out('bar', false, barsLeft(s, st, steer));
    }
  }
  if (st.bar + 1 < sec.map.bars) st.bar++;
  else if (st.rep + 1 < sec.map.times) {
    st.rep++;
    st.bar = 0;
  } else {
    const a = afterSection(s, st.si, st.pass, steer);
    if (a.took) steer.next = null;
    if (a.to === 'end') {
      const k = tagBars(s.map.ending, sec.map.bars);
      st.tagLeft = k * TAG_REPEATS;
      st.phase = k ? 'tag' : 'end';
      return seqNext(s, st, steer);
    }
    goTo(a.to === 'again' ? st.si : a.to, a.to === 'again' ? st.pass + 1 : 0);
    sec = s.sections[st.si];
    if (a.count) {
      st.phase = 'count';
      st.countLeft = 0;
      st.fresh = true;
      return out('count');
    }
  }
  return out('bar', false, barsLeft(s, st, steer));
}
/** The section that follows the one sounding as things stand: its number, −1 for the end of the song. */
export function nextSection(s: Song, st: Pick<SeqState, 'si' | 'pass'>, steer: Steer): number {
  if (steer.next) {
    const nx = indexOf(s, steer.next.id);
    if (nx >= 0) return nx;
  }
  const a = afterSection(s, clampSi(s, st.si), st.pass, steer);
  return a.to === 'end' ? -1 : a.to === 'again' ? clampSi(s, st.si) : a.to;
}
/** Every bar of a song played from a section to its end with nothing steering it: for tests and for the running time. */
export function playThrough(s: Song, from = 0, steer: Steer = newSteer(), max = 2000): SeqBar[] {
  const st = seqStart(s, from),
    out: SeqBar[] = [];
  for (let b = seqNext(s, st, steer); b && out.length < max; b = seqNext(s, st, steer)) out.push(b);
  return out;
}
/** How long the last chord rings, and for how many bars the band stays on it. */
export const ringOf = (s: Song): { beats: number; bars: number } => endRing(s.map.ending);
/** One bar with everything the band needs to play it: the section, its chords in this bar, who plays and how, the
 *  intensity and the groove's name ('' the session's). */
export interface BarPlan extends FormBar {
  name: string;
  slices: Slice[];
  chords: string[];
  mix: BarMix;
  level: number;
  feel: string;
}
/** The whole form as the band plays it, bar by bar. mine: the member the player has muted. */
export function formPlan(s: Song, sess: Sess, mine = ''): BarPlan[] {
  const nm = names(s),
    key = keyOf(s, sess).key;
  return expand(s).map(b => {
    const sec = s.sections[b.si],
      items = itemsOf(s, sec, sess),
      slices = barSlices(items, b.bar);
    return {
      ...b,
      name: nm[b.si],
      slices,
      chords: slices.map(x => chordName(key, items[x.ci])),
      mix: mixOf(sec, mine),
      level: sec.map.level,
      feel: sec.map.feel
    };
  });
}

/* ---------------- Changing a map ---------------- */
const secAt = (s: Song, si: number): Section | undefined => s.sections[si];
export function setBars(s: Song, si: number, bars: number): boolean {
  const sec = secAt(s, si);
  if (!sec || !isFinite(bars)) return false;
  sec.map.bars = int(bars, sec.map.bars, 1, MAP_MAX.bars);
  return true;
}
export function setTimes(s: Song, si: number, times: number): boolean {
  const sec = secAt(s, si);
  if (!sec) return false;
  sec.map.times = int(times, 1, 1, MAP_MAX.times);
  return true;
}
export function setLevel(s: Song, si: number, level: number): boolean {
  const sec = secAt(s, si);
  if (!sec) return false;
  sec.map.level = int(level, 3, 1, 5);
  return true;
}
/** A member's level in a section; with no level given it goes round: Out, Light, In, Full. */
export function setMix(s: Song, si: number, member: string, level?: number): boolean {
  const sec = secAt(s, si);
  if (!sec || !MEMBERS.some(m => m[0] === member)) return false;
  sec.map.mix[member] = level == null ? (sec.map.mix[member] + 1) % 4 : int(level, 2, 0, 3);
  return true;
}
export function setFeel(s: Song, si: number, feel: string): boolean {
  const sec = secAt(s, si);
  if (!sec) return false;
  sec.map.feel = feel.slice(0, 60);
  return true;
}
export function setCue(s: Song, si: number, cue: string): boolean {
  const sec = secAt(s, si);
  if (!sec) return false;
  sec.map.cue = cue.replace(/[\r\n]+/g, ' ').slice(0, MAP_MAX.cue);
  return true;
}
/** A note for a role in a section; an empty one is taken away. */
export function setNote(s: Song, si: number, role: string, text: string): boolean {
  const sec = secAt(s, si);
  if (!sec || !ROLES.some(r => r[0] === role)) return false;
  if (text) sec.map.notes[role] = text.replace(/[\r\n]+/g, ' ').slice(0, MAP_MAX.note);
  else delete sec.map.notes[role];
  return true;
}
/** The key, tempo, count-in and ending of a song. A key of '' goes back to the session's; so does a tempo of 0. */
export function setKey(s: Song, key: string, mode: string): boolean {
  if (!key) {
    s.map.key = s.map.mode = '';
    return true;
  }
  if (!NOTE_NAMES.includes(key) || !KEYMODES.some(m => m[0] === mode)) return false;
  s.map.key = key;
  s.map.mode = mode;
  return true;
}
export function setTempo(s: Song, tempo: number): boolean {
  s.map.tempo = isFinite(tempo) && tempo > 0 ? int(tempo, 0, 30, 300) : 0;
  return true;
}
export function setCount(s: Song, count: number): boolean {
  s.map.count = int(count, 1, 0, 2);
  return true;
}
export function setEnding(s: Song, ending: string): boolean {
  if (!JAM_ENDINGS.some(e => e[0] === ending)) return false;
  s.map.ending = ending;
  return true;
}
/** The chords of a section, ready to be changed: its own list, or the shared one of the kind it follows, which is made
 *  from the session's progression the first time it is touched. */
export function editable(s: Song, si: number, sess: Sess): ProgItem[] | null {
  const sec = secAt(s, si);
  if (!sec) return null;
  if (sec.map.src === 'own') return sec.map.own;
  return (s.map.progs[sec.map.src] = s.map.progs[sec.map.src] || copyItems(sess.items));
}
/** A chord a given number of semitones above the key note, spelled for the song's mode. */
export const chordOf = (s: Song, sess: Sess, semi: number, q: string, b = 4): ProgItem => ({
  semi: ((semi % 12) + 12) % 12,
  iv: ivFor(keyOf(s, sess).mode, ((semi % 12) + 12) % 12),
  q,
  b: int(b, 4, 1, MAP_MAX.beats)
});
/** Change chord ci of a section's progression (every section that shares it changes with it). */
export function setChord(s: Song, si: number, ci: number, semi: number, q: string, sess: Sess): boolean {
  const items = editable(s, si, sess);
  if (!items || !items[ci] || !T.CH[q]) return false;
  items[ci] = chordOf(s, sess, semi, q, items[ci].b);
  return true;
}
export function setBeats(s: Song, si: number, ci: number, b: number, sess: Sess): boolean {
  const items = editable(s, si, sess);
  if (!items || !items[ci]) return false;
  items[ci].b = int(b, 4, 1, MAP_MAX.beats);
  delete items[ci].rh;
  return true;
}
/** Add a chord after chord ci (a copy of it, or the key's home chord in an empty progression). */
export function addChord(s: Song, si: number, ci: number, sess: Sess): boolean {
  const items = editable(s, si, sess);
  if (!items || items.length >= MAP_MAX.chords) return false;
  const from = items[ci] || items[items.length - 1],
    minor = !['major', 'mixolydian', 'lydian'].includes(keyOf(s, sess).mode);
  items.splice(
    Math.min(items.length, ci + 1),
    0,
    from ? { semi: from.semi, iv: from.iv, q: from.q, b: from.b } : chordOf(s, sess, 0, minor ? 'min' : 'maj')
  );
  return true;
}
export function dropChord(s: Song, si: number, ci: number, sess: Sess): boolean {
  const items = editable(s, si, sess);
  if (!items || !items[ci]) return false;
  items.splice(ci, 1);
  return true;
}
/** Start a section's progression from another one: a copy of its chords (the shared one changes for every section that
 *  follows it). */
export function startFrom(s: Song, si: number, items: ProgItem[]): boolean {
  const sec = secAt(s, si);
  if (!sec) return false;
  const copy = copyItems(cleanProg(items));
  if (sec.map.src === 'own') sec.map.own = copy;
  else s.map.progs[sec.map.src] = copy;
  return true;
}
/** Give a section a copy of its progression for its own, so that it can differ from the others of its kind. */
export function unlink(s: Song, si: number, sess: Sess): boolean {
  const sec = secAt(s, si);
  if (!sec || sec.map.src === 'own') return false;
  sec.map.own = copyItems(itemsOf(s, sec, sess));
  sec.map.src = 'own';
  return true;
}
/** Have a section follow the shared progression of a kind of section (its own chords are let go). */
export function link(s: Song, si: number, kind: string): boolean {
  const sec = secAt(s, si);
  if (!sec || !isKind(kind)) return false;
  sec.map.src = kind;
  sec.map.own = [];
  return true;
}
/** The kinds whose shared progression a section can follow: its own kind, and every kind another section of the song is. */
export function linkChoices(s: Song, si: number): [string, string][] {
  const sec = secAt(s, si);
  if (!sec) return [];
  const used = new Set<string>([sec.kind, ...s.sections.map(x => x.kind), ...Object.keys(s.map.progs)]);
  return SG.KINDS.filter(k => used.has(k[0])).map(k => [k[0], `This song: ${k[1]} progression`]);
}

/* ---------------- Sections: the map and the lyric share them ---------------- */
/** Add a section after section `at` (at the end when −1). A label makes it a named section ("Solo"). A new section takes
 *  its length and its band from the last one of its kind. */
export function addSec(s: Song, kind: string, at = -1, label = ''): number {
  const i = SG.addSection(s, kind, at);
  if (i < 0) return -1;
  if (label && kind === 'other') s.sections[i].label = label.slice(0, SG.SONG_MAX.label);
  return i;
}
/** A copy of a section after it, with the same map and words of its own. */
export const dupSec = (s: Song, si: number): number => SG.dupSection(s, si);
export const moveSec = (s: Song, si: number, by: number): number => SG.moveSection(s, si, by);
/** Move section `from` to stand where section `to` stands. */
export function placeSec(s: Song, from: number, to: number): number {
  if (!s.sections[from] || !s.sections[to] || from === to) return from;
  s.sections.splice(to, 0, s.sections.splice(from, 1)[0]);
  return to;
}
export const removeSec = (s: Song, si: number): boolean => SG.removeSection(s, si);
/** A section's kind. A section that follows the shared progression of its old kind follows that of the new one. */
export const setKind = (s: Song, si: number, kind: string): boolean => SG.setKind(s, si, kind);
/** The name of a section of the kind "Section" (a solo, an interlude…). */
export const setLabel = (s: Song, si: number, label: string): boolean => SG.setField(s, si, 'label', label);

/* ---------------- Structure templates ---------------- */
/** One section of a template: kind, bars, times, intensity, and the band as "DBKGL" levels (0 to 3 each). */
type TplSec = [string, number, number, number, string];
/** The forms a map can be laid out as: [id, name, sections]. They are common song forms, not any one song. */
export const FORMS: [string, string, TplSec[]][] = [
  [
    'vc',
    'Verse – chorus',
    [
      ['intro', 4, 1, 2, '01220'],
      ['verse', 8, 1, 3, '22220'],
      ['chorus', 8, 1, 4, '32231'],
      ['verse', 8, 1, 3, '22220'],
      ['chorus', 8, 2, 5, '33331'],
      ['outro', 4, 1, 2, '11210']
    ]
  ],
  [
    'vcb',
    'Verse – chorus – bridge',
    [
      ['intro', 4, 1, 2, '01220'],
      ['verse', 8, 1, 3, '22220'],
      ['chorus', 8, 1, 4, '32231'],
      ['verse', 8, 1, 3, '22220'],
      ['chorus', 8, 1, 4, '32231'],
      ['bridge', 8, 1, 2, '11210'],
      ['chorus', 8, 2, 5, '33331'],
      ['outro', 4, 1, 2, '11210']
    ]
  ],
  [
    'aaba',
    'AABA',
    [
      ['intro', 4, 1, 2, '01220'],
      ['verse', 8, 1, 3, '22220'],
      ['verse', 8, 1, 3, '22220'],
      ['bridge', 8, 1, 4, '22231'],
      ['verse', 8, 1, 4, '32220'],
      ['bridge', 8, 1, 3, '21212'],
      ['verse', 8, 1, 5, '33330'],
      ['outro', 4, 1, 2, '11210']
    ]
  ],
  [
    'blues12',
    '12-bar',
    [
      ['intro', 4, 1, 2, '11020'],
      ['verse', 12, 1, 3, '22220'],
      ['verse', 12, 1, 3, '22220'],
      ['other', 12, 1, 4, '22222'],
      ['verse', 12, 1, 5, '33331']
    ]
  ],
  [
    'aaba32',
    '32-bar AABA',
    [
      ['verse', 8, 1, 3, '22220'],
      ['verse', 8, 1, 3, '22220'],
      ['bridge', 8, 1, 4, '22221'],
      ['verse', 8, 1, 4, '32220']
    ]
  ],
  ['blank', 'Blank', [['verse', 8, 1, 3, '22220']]]
];
/** The twelve bars every blues player knows, as chords above the key note: dominant sevenths in a major key, minor
 *  sevenths with a dominant V in a minor one. */
export function twelveBar(mode: string): ProgItem[] {
  const major = ['major', 'mixolydian', 'lydian'].includes(mode),
    one = major ? '7' : 'm7',
    c = (semi: number, q: string, b: number): ProgItem => ({ semi, iv: ivFor(mode, semi), q, b });
  return [c(0, one, 16), c(5, one, 8), c(0, one, 8), c(7, '7', 4), c(5, one, 4), c(0, one, 4), c(7, '7', 4)];
}
const hasWords = (sec: Section): boolean => !sec.rep && (sec.lines.some(l => !SG.blank(l)) || !!sec.job.trim() || !!sec.note.trim());
/** Lay a song out as a form. Nothing written is lost: each place in the form takes the next section of its kind that
 *  has words, and written sections the form has no place for go to the end. The lengths, repeats, intensity and band
 *  are the form's; progressions already written stay. */
export function applyForm(s: Song, id: string, sess: Sess): boolean {
  const tpl = FORMS.find(f => f[0] === id);
  if (!tpl) return false;
  const pool = s.sections.filter(hasWords),
    out: Section[] = [];
  tpl[2].forEach(([kind, bars, times, level, band]) => {
    const i = pool.findIndex(x => x.kind === kind),
      sec = i >= 0 ? pool.splice(i, 1)[0] : SG.newSection(s, kind);
    if (i < 0 && kind === 'other') sec.label = 'Solo';
    sec.map = { ...newSecMap(kind), bars, times, level, cue: sec.map.cue, notes: { ...sec.map.notes } };
    ['drums', 'bass', 'keys', 'guitar', 'lead'].forEach((m, k) => (sec.map.mix[m] = +band[k]));
    // a solo is played over the verse
    if (kind === 'other') sec.map.src = 'verse';
    out.push(sec);
  });
  s.sections = [...out, ...pool].slice(0, SG.SONG_MAX.sections);
  SG.tidyReps(s);
  // the twelve-bar form brings its own chords; laid out as anything else afterwards, those go again (chords the player
  // wrote stay)
  const flat = (items: ProgItem[]): string => items.map(x => `${x.semi}${x.q}${x.b}`).join(' '),
    blues = s.map.progs.verse ? flat(s.map.progs.verse) : '',
    wasBlues = !!blues && ['major', 'aeolian'].some(m => flat(twelveBar(m)) === blues);
  if (id === 'blues12' && !s.map.progs.verse) s.map.progs.verse = twelveBar(keyOf(s, sess).mode);
  else if (id !== 'blues12' && wasBlues) delete s.map.progs.verse;
  return true;
}
/** A copy of song i at the end of the Notebook (answers its place, or −1 when the Notebook is full). */
export function dupSong(b: Book, i: number): number {
  const s = b.songs[i];
  if (!s || b.songs.length >= SG.SONG_MAX.songs) return -1;
  const copy: Song = JSON.parse(JSON.stringify(s)),
    base = (s.name || 'Song').slice(0, SG.SONG_MAX.name - 7);
  let name = base + ' copy',
    k = 2;
  while (b.songs.some(x => x.name === name)) name = base + ' copy ' + k++;
  copy.name = name;
  b.songs.push(copy);
  return b.songs.length - 1;
}

/* ---------------- The chart as plain text ---------------- */
/** The chords of each bar of a section as a chart names them: the chords that start in the bar, or "%" for a bar that
 *  only goes on with the chord before it. */
export function chartBars(items: ProgItem[], bars: number, key: string): string[] {
  const out: string[] = [];
  let prev = '';
  for (let b = 0; b < bars; b++) {
    const nm = barSlices(items, b)
        .map(x => chordName(key, items[x.ci]))
        .filter((c, k, all) => k === 0 || c !== all[k - 1]),
      text = nm.join(' ');
    out.push(b > 0 && nm.length === 1 && text === prev ? '%' : text);
    prev = nm.length === 1 ? text : '';
  }
  return out;
}
/** Who plays in a section, in words: "Drums out · Bass light · Keys in…". */
export const bandText = (sec: Section): string =>
  MEMBERS.map(([id, name]) => `${name} ${LEVELS[sec.map.mix[id]].toLowerCase()}`).join(' · ');
/** The whole map as a plain-text chart: a heading, then each section with its letter, name, length, its bars four to a
 *  line, who plays, its cue and its notes. */
export function chartText(s: Song, sess: Sess): string {
  const { key, mode } = keyOf(s, sess),
    tempo = tempoOf(s, sess),
    nm = names(s),
    total = starts(s).total,
    modeName = (KEYMODES.find(m => m[0] === mode) || KEYMODES[0])[1].toLowerCase(),
    out: string[] = [
      s.name || 'Song',
      `${T.pretty(key as NoteName)} ${modeName} · ${tempo} bpm · 4/4 · ${total} bars · about ${clock(seconds(total, tempo))}`,
      `${s.map.count ? `Count-in: ${s.map.count} bar${s.map.count > 1 ? 's' : ''}` : 'No count-in'} · Ending: ${(JAM_ENDINGS.find(
        e => e[0] === s.map.ending
      ) || JAM_ENDINGS[0])[1].toLowerCase()}`,
      ''
    ];
  s.sections.forEach((sec, si) => {
    const m = sec.map,
      bars = chartBars(itemsOf(s, sec, sess), m.bars, key),
      w = Math.max(4, ...bars.map(b => b.length)) + 1,
      cue = cueOf(s, sec).text;
    out.push(
      `[${letter(si)}] ${nm[si]} · ${m.bars} bar${m.bars > 1 ? 's' : ''}${m.times > 1 ? ' ×' + m.times : ''} · intensity ${m.level}`
    );
    for (let b = 0; b < bars.length; b += 4) {
      const row = bars.slice(b, b + 4),
        first = b === 0,
        last = b + 4 >= bars.length;
      out.push(
        (m.times > 1 && first ? '|: ' : '|  ') +
          row.map(c => (c || '-').padEnd(w)).join('| ') +
          (m.times > 1 && last ? ':| ×' + m.times : '|')
      );
    }
    out.push('  ' + bandText(sec));
    if (cue) out.push(`  “${cue}”`);
    ROLES.forEach(([id, name]) => {
      if (m.notes[id]) out.push(`  ${name}: ${m.notes[id]}`);
    });
    out.push('');
  });
  if (s.notes.trim()) out.push('Notes', s.notes.trim(), '');
  return out.join('\n').trimEnd() + '\n';
}
