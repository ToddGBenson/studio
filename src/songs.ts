/* Studio — the songs of the Songwriter's Notebook: what a song is made of, how it is changed, and how it is saved.
   A song is a list of sections (verse, chorus, bridge…), each a list of lines; a line keeps its earlier versions, a note
   and the chords placed over its words. Beside the lyric a song has a notes pad, a brainstorm list, scraps and kept words.
   The Page, Board and Path views of the Notebook all work on this one model.
   A song is also what the Song map arranges: each section carries its place on the map (its length in bars, its
   progression, who plays; see songmap.ts), so the lyric and the map are two faces of one list of sections.
   Pure functions over plain data: no DOM, no dictionary, nothing sent anywhere. */
import { cleanSecMap, cleanSongMap, copySecMap, newSecMap, newSongMap, type SecMap, type SongMap } from './songmap';

/* ---------------- What a song is made of ---------------- */
/** A chord over a line: the character it stands above, and its name. */
export interface Chord {
  at: number;
  c: string;
}
/** One line of a lyric: its words as they stand, the other versions of it (none is thrown away unless the writer does it),
 *  a note, its chords, and how many eighth notes later (or earlier, when negative) than the bar line it starts. */
export interface Line {
  id: string;
  t: string;
  alts: string[];
  note: string;
  ch: Chord[];
  nudge: number;
}
/** One section of a song. kind: one of KINDS; label: its own name when the kind is 'other'. job: what the section says, in
 *  one line. scheme and syl: the rhyme scheme and the syllable count of each line it aims for ('' and [] for none).
 *  rep: the id of the section whose words it repeats ('' when it has its own lines). */
export interface Section {
  id: string;
  kind: string;
  label: string;
  job: string;
  who: string;
  whom: string;
  when: string;
  where: string;
  scheme: string;
  syl: number[];
  note: string;
  rep: string;
  lines: Line[];
  /** the section on the Song map: its length, repeats, progression, band and notes */
  map: SecMap;
}
/** A loose line or image that belongs to no section yet. */
export interface Scrap {
  t: string;
  tag: string;
}
/** One entry of a song's brainstorm list. */
export interface Idea {
  t: string;
  tag: string;
  star: boolean;
}
/** A song. rhymes: the words kept for it. fams: the key words its rhyme families are collected for. hook: where in a chorus
 *  the title should be sung ('first', 'last', 'both' or '' for no plan). prog: the saved progression its chords are picked
 *  from ('' for the session's). ok: the findings of the Polish step the writer marked as "on purpose". n: the last id given out. */
export interface Song {
  name: string;
  status: string;
  sections: Section[];
  rhymes: string[];
  notes: string;
  ideas: Idea[];
  scraps: Scrap[];
  fams: string[];
  hook: string;
  prog: string;
  ok: string[];
  /** the song on the Song map: its key, tempo, count-in, ending and shared progressions */
  map: SongMap;
  n: number;
}
/** Everything the Notebook keeps about songs: the songs, and the scraps that belong to none of them. */
export interface Book {
  songs: Song[];
  bin: Scrap[];
}
/** The kinds of section: [id, name]. */
export const KINDS: [string, string][] = [
  ['verse', 'Verse'],
  ['pre', 'Pre-chorus'],
  ['chorus', 'Chorus'],
  ['bridge', 'Bridge'],
  ['intro', 'Intro'],
  ['outro', 'Outro'],
  ['other', 'Section']
];
export const STATUSES: [string, string][] = [
  ['idea', 'Idea'],
  ['drafting', 'Drafting'],
  ['finished', 'Finished']
];
export const SCRAP_TAGS: [string, string][] = [
  ['image', 'Image'],
  ['line', 'Line'],
  ['overheard', 'Overheard'],
  ['idea', 'Idea']
];
export const IDEA_TAGS: [string, string][] = [
  ['', 'No tag'],
  ['word', 'Word'],
  ['image', 'Image'],
  ['phrase', 'Phrase'],
  ['question', 'Question']
];
export const HOOKS: [string, string][] = [
  ['', 'No plan'],
  ['first', 'First line'],
  ['last', 'Last line'],
  ['both', 'Both']
];
/** The most of each thing that is kept, and the longest each text can be. */
export const SONG_MAX = {
  songs: 24,
  sections: 24,
  lines: 60,
  songLines: 400,
  text: 240,
  alts: 12,
  note: 600,
  job: 160,
  field: 60,
  label: 30,
  name: 60,
  notes: 6000,
  ideas: 200,
  idea: 200,
  scraps: 200,
  scrap: 240,
  bin: 300,
  fams: 12,
  rhymes: 200,
  chords: 16,
  chord: 12,
  ok: 300,
  scheme: 24
};
const M = SONG_MAX;

/* ---------------- Making ---------------- */
const nid = (s: Song): string => 'x' + ++s.n;
const newLine = (s: Song, t = ''): Line => ({ id: nid(s), t: t.slice(0, M.text), alts: [], note: '', ch: [], nudge: 0 });
/** A section of a kind with empty lines, not yet in the song. */
export const newSection = (s: Song, kind: string, lines: string[] = ['']): Section => ({
  id: nid(s),
  kind,
  label: '',
  job: '',
  who: '',
  whom: '',
  when: '',
  where: '',
  scheme: '',
  syl: [],
  note: '',
  rep: '',
  lines: (lines.length ? lines : ['']).slice(0, M.lines).map(t => newLine(s, t)),
  map: newSecMap(kind)
});
/** A new song: one verse with one empty line, ready to be typed in. */
export function newSong(name: string): Song {
  const s: Song = {
    name: name.slice(0, M.name),
    status: 'idea',
    sections: [],
    rhymes: [],
    notes: '',
    ideas: [],
    scraps: [],
    fams: [],
    hook: '',
    prog: '',
    ok: [],
    map: newSongMap(),
    n: 0
  };
  s.sections.push(newSection(s, 'verse'));
  return s;
}
export const newBook = (): Book => ({ songs: [newSong('Song 1')], bin: [] });
/** The song being worked on. */
export const songAt = (b: Book, cur: number): Song => b.songs[Math.min(b.songs.length - 1, Math.max(0, Math.floor(cur) || 0))];

/* ---------------- Reading a song ---------------- */
/** The section whose words a section shows: itself, or the one it repeats. */
export function source(s: Song, sec: Section): Section {
  return (sec.rep && s.sections.find(x => x.id === sec.rep && !x.rep)) || sec;
}
/** The lines a section shows (those of the section it repeats, when it repeats one). */
export const linesOf = (s: Song, sec: Section): Line[] => source(s, sec).lines;
const kindName = (sec: Section): string =>
  sec.kind === 'other' ? sec.label.trim() || 'Section' : (KINDS.find(k => k[0] === sec.kind) || KINDS[0])[1];
/** The name of each section as it is shown: verses are always numbered; another kind is numbered only when the song has
 *  more than one of it; a section that repeats another says so. */
export function sectionNames(s: Song): string[] {
  const key = (x: Section): string => (x.kind === 'other' ? 'other:' + x.label.trim().toLowerCase() : x.kind),
    own = s.sections.filter(x => source(s, x) === x),
    count = new Map<string, number>(),
    seen = new Map<string, number>(),
    names = new Map<string, string>();
  own.forEach(x => count.set(key(x), (count.get(key(x)) || 0) + 1));
  own.forEach(x => {
    const k = key(x),
      i = (seen.get(k) || 0) + 1;
    seen.set(k, i);
    names.set(x.id, kindName(x) + (x.kind === 'verse' || (count.get(k) as number) > 1 ? ' ' + i : ''));
  });
  return s.sections.map(x => {
    const src = source(s, x);
    return src === x ? (names.get(x.id) as string) : names.get(src.id) + ' (repeat)';
  });
}
/** The section a later one should match line for line: the first earlier section of the same kind with words of its
 *  own (verse 2 against verse 1). −1 when it has none. */
export function twinOf(s: Song, si: number): number {
  const sec = s.sections[si];
  if (!sec || source(s, sec) !== sec) return -1;
  return s.sections.findIndex(
    (x, i) => i < si && x.kind === sec.kind && source(s, x) === x && (x.kind !== 'other' || x.label === sec.label)
  );
}
/** A line with nothing written in it. */
export const blank = (l: Line): boolean => !l.t.trim();
/** How many lines of a song have words. */
export const written = (s: Song): number => s.sections.reduce((n, x) => n + (x.rep ? 0 : x.lines.filter(l => !blank(l)).length), 0);
const totalLines = (s: Song): number => s.sections.reduce((n, x) => n + x.lines.length, 0);

/* ---------------- Chords over words ---------------- */
/** A chord name as it may be typed: letters, digits and the signs chord names use; '' when it is not one. */
export function chordText(c: string): string {
  const t = c.trim().slice(0, M.chord);
  return /^[A-Ga-g][A-Za-z0-9#b♯♭+\-°ø△/()]*$/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}
/** The chords of a line after its words changed from one text to another: a chord before the change stays where it is,
 *  one after it moves with its word, and one inside what was replaced goes to where the change starts. */
export function moveChords(ch: Chord[], from: string, to: string): Chord[] {
  if (!ch.length || from === to) return ch;
  let a = 0;
  const m = Math.min(from.length, to.length);
  while (a < m && from[a] === to[a]) a++;
  let z = 0;
  while (z < m - a && from[from.length - 1 - z] === to[to.length - 1 - z]) z++;
  const endOld = from.length - z,
    d = to.length - from.length,
    seen = new Set<number>();
  return ch
    .map(c => ({ at: Math.max(0, Math.min(to.length, c.at <= a ? c.at : c.at >= endOld ? c.at + d : a)), c: c.c }))
    .filter(c => (seen.has(c.at) ? false : (seen.add(c.at), true)))
    .sort((x, y) => x.at - y.at);
}
/** Chords in order, no two over the same place (the first one there stays). */
function tidyChords(ch: Chord[]): Chord[] {
  const seen = new Set<number>();
  return ch.filter(c => (seen.has(c.at) ? false : (seen.add(c.at), true))).sort((x, y) => x.at - y.at);
}
/** Put a chord over a place in a line (replacing the one there), or take it off when the name is empty. */
export function setChord(l: Line, at: number, name: string): boolean {
  const pos = Math.max(0, Math.min(l.t.length, Math.floor(at) || 0)),
    c = name ? chordText(name) : '';
  if (name && !c) return false;
  const rest = l.ch.filter(x => x.at !== pos);
  if (c && rest.length >= M.chords) return false;
  l.ch = (c ? [...rest, { at: pos, c }] : rest).sort((x, y) => x.at - y.at);
  return true;
}
/** Where a chord goes for a caret in a line: the start of the word when the caret is at either end of it or in a space
 *  before it, and the caret's own place when it is inside the word (over a later syllable). */
export function chordSpot(text: string, caret: number): number {
  const at = Math.max(0, Math.min(text.length, caret)),
    isW = (i: number): boolean => i >= 0 && i < text.length && /[^\s]/.test(text[i]);
  if (isW(at - 1) && isW(at)) {
    let a = at;
    while (isW(a - 1)) a--;
    // (a caret one letter in still means the word)
    return at - a <= 1 ? a : at;
  }
  if (isW(at)) return at;
  if (isW(at - 1)) {
    let a = at;
    while (isW(a - 1)) a--;
    return a;
  }
  let b = at;
  while (b < text.length && !isW(b)) b++;
  return b;
}

/* ---------------- Changing lines ---------------- */
const lineAt = (s: Song, si: number, li: number): Line | undefined => {
  const sec = s.sections[si];
  return sec && !sec.rep ? sec.lines[li] : undefined;
};
/** Where the caret should go after a change: the line and the place in it. */
export interface Spot {
  id: string;
  at: number;
}
/** The words of a line as typed. */
export function setLine(s: Song, si: number, li: number, text: string): boolean {
  const l = lineAt(s, si, li);
  if (!l) return false;
  const t = text.replace(/[\r\n]+/g, ' ').slice(0, M.text);
  l.ch = moveChords(l.ch, l.t, t);
  l.t = t;
  return true;
}
/** Enter in a line: what follows the caret becomes a new line under it. Null when the section or the song is full. */
export function splitLine(s: Song, si: number, li: number, at: number): Spot | null {
  const l = lineAt(s, si, li),
    sec = s.sections[si];
  if (!l || sec.lines.length >= M.lines || totalLines(s) >= M.songLines) return null;
  const a = Math.max(0, Math.min(l.t.length, at)),
    head = l.t.slice(0, a),
    tail = l.t.slice(a),
    nl = newLine(s, tail.replace(/^\s+/, '')),
    cut = tail.length - nl.t.length;
  nl.ch = tidyChords(l.ch.filter(c => c.at >= a && (c.at > 0 || !head)).map(c => ({ at: Math.max(0, c.at - a - cut), c: c.c })));
  l.t = head.replace(/\s+$/, '');
  l.ch = tidyChords(l.ch.filter(c => c.at < a && c.at < Math.max(1, head.length)).map(c => ({ at: Math.min(c.at, l.t.length), c: c.c })));
  sec.lines.splice(li + 1, 0, nl);
  return { id: nl.id, at: 0 };
}
/** Backspace at the start of a line: it joins the line above. The joined line keeps the versions and notes of both. */
export function joinLine(s: Song, si: number, li: number): Spot | null {
  const l = lineAt(s, si, li),
    up = lineAt(s, si, li - 1);
  if (!l || !up || li < 1) return null;
  const gap = up.t && l.t && !/\s$/.test(up.t) ? ' ' : '',
    at = up.t.length + gap.length;
  if (at + l.t.length > M.text) return null;
  up.ch = tidyChords([...up.ch, ...l.ch.map(c => ({ at: c.at + at, c: c.c }))]).slice(0, M.chords);
  up.t = up.t + gap + l.t;
  up.alts = [...up.alts, ...l.alts].slice(0, M.alts);
  up.note = [up.note, l.note].filter(Boolean).join(' · ').slice(0, M.note);
  s.sections[si].lines.splice(li, 1);
  return { id: up.id, at };
}
/** Take a line out. A section keeps at least one line (an empty one). Answers where the caret goes. */
export function removeLine(s: Song, si: number, li: number): Spot | null {
  const sec = s.sections[si];
  if (!lineAt(s, si, li)) return null;
  sec.lines.splice(li, 1);
  if (!sec.lines.length) sec.lines.push(newLine(s));
  const to = sec.lines[Math.max(0, li - 1)];
  return { id: to.id, at: to.t.length };
}
/** Keep the line as it stands as one of its versions, so that it can be rewritten without losing it. */
export function keepVersion(s: Song, si: number, li: number): boolean {
  const l = lineAt(s, si, li);
  if (!l || !l.t.trim() || l.alts.includes(l.t) || l.alts.length >= M.alts) return false;
  l.alts.unshift(l.t);
  return true;
}
/** Make another version the current one; the one that was current takes its place in the stack. */
export function useVersion(s: Song, si: number, li: number, ai: number): boolean {
  const l = lineAt(s, si, li);
  if (!l || l.alts[ai] === undefined) return false;
  const now = l.t,
    next = l.alts[ai];
  // (the line as it was takes the place of the version, unless the stack holds it already or it is empty)
  if (now.trim() && !l.alts.includes(now)) l.alts[ai] = now;
  else l.alts.splice(ai, 1);
  l.ch = moveChords(l.ch, now, next);
  l.t = next;
  return true;
}
/** Throw one version away: the only way one is lost. */
export function dropVersion(s: Song, si: number, li: number, ai: number): boolean {
  const l = lineAt(s, si, li);
  if (!l || l.alts[ai] === undefined) return false;
  l.alts.splice(ai, 1);
  return true;
}
/** Write a new version by hand: it joins the stack without touching the current line. */
export function addVersion(s: Song, si: number, li: number, text: string): boolean {
  const l = lineAt(s, si, li),
    t = text.trim().slice(0, M.text);
  if (!l || !t || l.alts.includes(t) || t === l.t || l.alts.length >= M.alts) return false;
  l.alts.push(t);
  return true;
}
/** Put a word in the line in place of the one between two places. The line as it was is kept as a version (when there is
 *  room for one). The new word takes the capital of the old one. */
export function swapWord(s: Song, si: number, li: number, from: number, to: number, word: string): Spot | null {
  const l = lineAt(s, si, li);
  if (!l || from < 0 || to > l.t.length || from >= to || !word.trim()) return null;
  const old = l.t.slice(from, to),
    w = /^[A-Z]/.test(old) && !/^[A-Z]{2}/.test(old) ? word.charAt(0).toUpperCase() + word.slice(1) : word,
    next = (l.t.slice(0, from) + w + l.t.slice(to)).slice(0, M.text);
  if (next === l.t) return null;
  if (!l.alts.includes(l.t)) {
    if (l.alts.length >= M.alts) l.alts.pop();
    l.alts.unshift(l.t);
  }
  l.ch = moveChords(l.ch, l.t, next);
  l.t = next;
  return { id: l.id, at: Math.min(next.length, from + w.length) };
}
export function setLineNote(s: Song, si: number, li: number, note: string): boolean {
  const l = lineAt(s, si, li);
  if (!l) return false;
  l.note = note.slice(0, M.note);
  return true;
}
/** Start a line an eighth note earlier or later than it does (for the words-against-the-beat check). */
export function nudgeLine(s: Song, si: number, li: number, by: number): boolean {
  const l = lineAt(s, si, li);
  if (!l) return false;
  l.nudge = Math.max(-8, Math.min(8, l.nudge + by));
  return true;
}
/** The first line of a section with nothing in it, or a new one at its end. Null when the section is full. */
function emptyLine(s: Song, sec: Section): Line | null {
  const e = sec.lines.find(blank);
  if (e) return e;
  if (sec.lines.length >= M.lines || totalLines(s) >= M.songLines) return null;
  const l = newLine(s);
  sec.lines.push(l);
  return l;
}
/** Put a text in the first empty line of a section (a new last line when none is empty). */
export function putLine(s: Song, si: number, text: string): Spot | null {
  const sec = s.sections[si],
    t = text.trim().slice(0, M.text);
  if (!sec || sec.rep || !t) return null;
  const l = emptyLine(s, sec);
  if (!l) return null;
  l.t = t;
  l.ch = [];
  return { id: l.id, at: t.length };
}

/* ---------------- Text in and out ---------------- */
const HEAD =
  /^\[?\s*(verse|pre[- ]?chorus|chorus|refrain|hook|bridge|middle eight|intro|outro|coda|section)\s*(\d+)?\s*(\(repeat\))?\s*\]?\s*:?$/i;
const HEAD_KIND: Record<string, string> = {
  verse: 'verse',
  chorus: 'chorus',
  refrain: 'chorus',
  hook: 'chorus',
  bridge: 'bridge',
  'middle eight': 'bridge',
  intro: 'intro',
  outro: 'outro',
  coda: 'outro',
  section: 'other'
};
/** A block of a lyric as it is read from text: its lines, and what its heading says, if it has one. */
export interface Block {
  kind: string;
  label: string;
  repeat: boolean;
  headed: boolean;
  lines: string[];
}
/** What a line says when it is a section's heading ("Chorus", "[Verse 2]", "[Tag]"), or null when it is a lyric line. */
export function heading(line: string): { kind: string; label: string; repeat: boolean } | null {
  const t = line.trim(),
    m = HEAD.exec(t);
  if (m) {
    const w = m[1].toLowerCase().replace(/\s+/g, ' ');
    return { kind: /^pre/.test(w) ? 'pre' : HEAD_KIND[w], label: '', repeat: !!m[3] };
  }
  const own = /^\[([^\]]{1,40})\]$/.exec(t);
  if (own) {
    const rep = /\(repeat\)\s*$/i.test(own[1]);
    return {
      kind: 'other',
      label: own[1]
        .replace(/\(repeat\)\s*$/i, '')
        .replace(/\s+\d+$/, '')
        .trim()
        .slice(0, M.label),
      repeat: rep
    };
  }
  return null;
}
/** A lyric as text cut into blocks at its blank lines and its headings. A block with no heading is a verse. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let cur: Block | null = null;
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach(raw => {
      const line = raw.trim(),
        h = line ? heading(line) : null;
      if (h) {
        cur = { ...h, headed: true, lines: [] };
        out.push(cur);
      } else if (!line) {
        // a blank line ends a block, but not a heading that still waits for its lines
        if (cur && cur.lines.length) cur = null;
      } else {
        if (!cur) {
          cur = { kind: 'verse', label: '', repeat: false, headed: false, lines: [] };
          out.push(cur);
        }
        cur.lines.push(line.slice(0, M.text));
      }
    });
  return out;
}
/** The lyric as plain text: a heading in square brackets over each section, a blank line between sections. A section
 *  that repeats another shows only its heading unless whole is set (as it is for copying and printing). */
export function lyricText(s: Song, whole = false): string {
  const names = sectionNames(s);
  return s.sections
    .map((sec, i) => {
      const ls = sec.rep && !whole ? [] : linesOf(s, sec).filter(l => !blank(l) || !whole);
      return [`[${names[i]}]`, ...trimEnd(ls.map(l => l.t))].join('\n');
    })
    .join('\n\n');
}
const trimEnd = (ls: string[]): string[] => {
  const out = ls.slice();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
};
/** The words alone, one line to a line, a blank line between sections: what the title ideas are pulled from. */
export const wordsText = (s: Song): string =>
  s.sections
    .filter(x => !x.rep)
    .map(x =>
      x.lines
        .filter(l => !blank(l))
        .map(l => l.t)
        .join('\n')
    )
    .filter(Boolean)
    .join('\n\n');
/** How alike two lines are: the letters they share at the start and at the end. */
function alike(a: string, b: string): number {
  const m = Math.min(a.length, b.length);
  let i = 0;
  while (i < m && a[i] === b[i]) i++;
  let j = 0;
  while (j < m - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return i + j;
}
/** The lines of a section set to a list of texts. A line whose words did not change keeps everything it had, wherever it
 *  moved to; between such lines, a line that was reworded is matched to the old line it is most like and keeps its
 *  versions, its note and its chords. A text with no old line to match is a new line. */
function setLines(s: Song, sec: Section, texts: string[]): void {
  const old = sec.lines.slice(),
    at: number[] = texts.map(() => -1),
    used = new Set<number>();
  // the same words in the same place, then the same words anywhere after the last match
  texts.forEach((t, i) => {
    if (old[i] && old[i].t === t) {
      at[i] = i;
      used.add(i);
    }
  });
  texts.forEach((t, i) => {
    if (at[i] >= 0) return;
    const k = old.findIndex((l, j) => !used.has(j) && l.t === t);
    if (k >= 0) {
      at[i] = k;
      used.add(k);
    }
  });
  // what is left: each old line between two matched ones goes to the text between them that it is most like
  for (let i = 0; i < texts.length; i++) {
    if (at[i] >= 0) continue;
    let end = i;
    while (end < texts.length && at[end] < 0) end++;
    const lo = i ? at[i - 1] : -1,
      hi = end < texts.length ? at[end] : old.length,
      free = old.map((_, j) => j).filter(j => !used.has(j) && (lo <= hi ? j > lo && j < hi : true)),
      same = free.length === end - i;
    let from = i;
    free.forEach((j, n) => {
      let best = -1,
        score = same ? -1 : 0;
      if (same) best = i + n;
      else
        for (let k = from; k < end; k++) {
          const sc = alike(old[j].t, texts[k]);
          if (sc > score) {
            score = sc;
            best = k;
          }
        }
      if (best < 0 || at[best] >= 0) return;
      at[best] = j;
      used.add(j);
      from = best + 1;
    });
    i = end;
  }
  sec.lines = texts
    .map((t, i) => {
      const l = at[i] >= 0 ? old[at[i]] : null;
      if (!l) return newLine(s, t);
      if (l.t !== t) {
        l.ch = moveChords(l.ch, l.t, t);
        l.t = t;
      }
      return l;
    })
    .slice(0, M.lines);
  // (a section with no words keeps the empty line it had)
  if (!sec.lines.length) sec.lines.push(old.find(blank) || newLine(s));
}
/** The whole lyric set from text (the Meter check's text box, or a pasted lyric). Sections are matched in order, so a
 *  section keeps its job, its targets and its notes; a heading can change its kind. */
export function applyText(s: Song, text: string): void {
  const bs = blocks(text).slice(0, M.sections),
    old = s.sections.slice();
  s.sections = bs.map((b, i) => {
    const sec = old[i] || newSection(s, b.kind, []);
    if (b.headed || !old[i]) {
      if (sec.map.src === sec.kind) sec.map.src = b.kind;
      sec.kind = b.kind;
      if (b.kind === 'other') sec.label = b.label;
    }
    // a repeat stays a repeat while nothing is written under its heading
    if (sec.rep && b.lines.length) sec.rep = '';
    if (!sec.rep) setLines(s, sec, b.lines);
    return sec;
  });
  if (!s.sections.length) s.sections.push(newSection(s, 'verse'));
  tidyReps(s);
}
/** A song from a draft of the build before sections: its one text cut at blank lines and headings; the name and the kept rhymes as they were. */
export function fromDraft(d: { name: string; text: string; rhymes: string[] }): Song {
  const s = newSong(d.name);
  if (d.text.trim()) {
    s.sections = [];
    applyText(s, d.text.slice(0, 20000));
    s.status = 'drafting';
  }
  s.rhymes = d.rhymes.slice(0, M.rhymes);
  return s;
}
/** Paste into a line. One line of text goes in at the caret. Several lines become lines of their own; after a blank line or
 *  a heading the rest becomes new sections under this one. Answers where the caret goes, or null when nothing fits. */
export function pasteText(s: Song, si: number, li: number, from: number, to: number, text: string): Spot | null {
  const l = lineAt(s, si, li),
    sec = s.sections[si];
  if (!l) return null;
  const a = Math.max(0, Math.min(l.t.length, from)),
    z = Math.max(a, Math.min(l.t.length, to)),
    bs = blocks(text);
  if (!/[\r\n]/.test(text)) {
    // one line of text goes in as it is, spaces and all
    const room = text.slice(0, Math.max(0, M.text - (l.t.length - (z - a))));
    if (!room) return null;
    setLine(s, si, li, l.t.slice(0, a) + room + l.t.slice(z));
    return { id: l.id, at: a + room.length };
  }
  if (!bs.length) return null;
  const head = l.t.slice(0, a),
    tail = l.t.slice(z),
    first = bs[0].headed ? [] : bs[0].lines,
    rest = bs[0].headed ? bs : bs.slice(1);
  let spot: Spot = { id: l.id, at: a };
  if (first.length) {
    // (text that begins with a line break starts on a new line)
    const texts = /^[ \t]*\r?\n/.test(text) && head ? ['', ...first] : first.slice();
    // (pasted into the middle of a line, the space the text began with is kept)
    texts[0] = head + (head && /^[ \t]/.test(text) && !/\s$/.test(head) ? ' ' : '') + texts[0];
    const lastLen = texts[texts.length - 1].length;
    texts[texts.length - 1] += rest.length ? '' : tail;
    const before = l.t;
    l.ch = moveChords(l.ch, before, texts[0].slice(0, M.text));
    l.t = texts[0].slice(0, M.text);
    let last = l;
    texts.slice(1).forEach((t, k) => {
      if (sec.lines.length >= M.lines || totalLines(s) >= M.songLines) return;
      last = newLine(s, t);
      sec.lines.splice(li + 1 + k, 0, last);
    });
    spot = { id: last.id, at: Math.min(last.t.length, lastLen) };
  }
  rest.forEach((b, k) => {
    if (s.sections.length >= M.sections) return;
    const ns = newSection(s, b.kind, b.lines.slice(0, Math.max(1, M.songLines - totalLines(s))));
    if (b.kind === 'other') ns.label = b.label;
    s.sections.splice(si + 1 + k, 0, ns);
    const end = ns.lines[ns.lines.length - 1];
    spot = { id: end.id, at: end.t.length };
  });
  if (rest.length && first.length && tail.trim()) {
    // what stood after the caret stays in the section it was in
    const keep = newLine(s, tail.trim());
    if (sec.lines.length < M.lines) sec.lines.push(keep);
  }
  return spot;
}

/* ---------------- Changing sections ---------------- */
/** A section that repeats one that is gone, or one that itself repeats, gets the lines for its own. */
export function tidyReps(s: Song): void {
  s.sections.forEach(sec => {
    if (!sec.rep) return;
    const src = s.sections.find(x => x.id === sec.rep);
    if (!src || src === sec || src.rep) {
      sec.rep = '';
      if (!sec.lines.length) sec.lines = [newLine(s)];
    }
  });
}
const copyLines = (s: Song, ls: Line[]): Line[] => ls.map(l => ({ ...l, id: nid(s), alts: l.alts.slice(), ch: l.ch.map(c => ({ ...c })) }));
/** Add an empty section of a kind under a section (at the end when at is −1 or past the end). */
export function addSection(s: Song, kind: string, at = -1): number {
  if (s.sections.length >= M.sections || !KINDS.some(k => k[0] === kind)) return -1;
  const i = at < 0 || at >= s.sections.length ? s.sections.length : at + 1,
    sec = newSection(s, kind);
  // a new section aims for what its twin aims for
  s.sections.splice(i, 0, sec);
  const tw = s.sections[twinOf(s, i)];
  if (tw) {
    sec.scheme = tw.scheme;
    sec.syl = tw.syl.slice();
  }
  // on the map it is as long as the nearest section of its kind, with the same band
  const like = [...s.sections.slice(0, i).reverse(), ...s.sections.slice(i + 1)].find(x => x.kind === kind);
  if (like) sec.map = { ...copySecMap(like.map), cue: '', notes: {} };
  return i;
}
export function moveSection(s: Song, si: number, by: number): number {
  const to = si + by;
  if (!s.sections[si] || to < 0 || to >= s.sections.length) return si;
  s.sections.splice(to, 0, s.sections.splice(si, 1)[0]);
  return to;
}
/** A copy of a section under it, with lines of its own. */
export function dupSection(s: Song, si: number): number {
  const sec = s.sections[si];
  if (!sec || s.sections.length >= M.sections) return -1;
  const src = source(s, sec),
    room = Math.max(1, M.songLines - totalLines(s));
  s.sections.splice(si + 1, 0, {
    ...sec,
    id: nid(s),
    syl: sec.syl.slice(),
    rep: '',
    lines: copyLines(s, src.lines.slice(0, room)),
    map: copySecMap(sec.map)
  });
  return si + 1;
}
/** The same words again under a section (a chorus sung a second time): it follows every change to the first. */
export function repeatSection(s: Song, si: number, at = si): number {
  const sec = s.sections[si];
  if (!sec || s.sections.length >= M.sections) return -1;
  const src = source(s, sec);
  s.sections.splice(at + 1, 0, {
    ...newSection(s, src.kind, []),
    label: src.label,
    rep: src.id,
    lines: [],
    map: { ...copySecMap(sec.map), cue: '', notes: {} }
  });
  return at + 1;
}
/** Give a repeat its own copy of the words, so that it can differ. */
export function unlinkSection(s: Song, si: number): boolean {
  const sec = s.sections[si];
  if (!sec || !sec.rep) return false;
  const src = source(s, sec);
  sec.lines = copyLines(s, src.lines).slice(0, Math.max(1, M.songLines - totalLines(s)));
  sec.scheme = src.scheme;
  sec.syl = src.syl.slice();
  sec.rep = '';
  return true;
}
export function setKind(s: Song, si: number, kind: string): boolean {
  const sec = s.sections[si];
  if (!sec || !KINDS.some(k => k[0] === kind)) return false;
  const old = sec.kind;
  // (on the map, a section that follows the shared progression of its old kind follows that of the new one)
  [sec, ...s.sections.filter(x => x.rep === sec.id)].forEach(x => {
    x.kind = kind;
    if (x.map.src === old) x.map.src = kind;
  });
  return true;
}
/** Take a section out of the song. Its repeats get the words for their own first. A song keeps at least one section. */
export function removeSection(s: Song, si: number): boolean {
  const sec = s.sections[si];
  if (!sec) return false;
  if (!sec.rep) {
    const heir = s.sections.find(x => x.rep === sec.id);
    if (heir) {
      heir.rep = '';
      heir.lines = sec.lines;
      heir.scheme = sec.scheme;
      heir.syl = sec.syl;
      heir.job = heir.job || sec.job;
      s.sections.forEach(x => {
        if (x.rep === sec.id) x.rep = heir.id;
      });
    }
  }
  s.sections.splice(s.sections.indexOf(sec), 1);
  if (!s.sections.length) s.sections.push(newSection(s, 'verse'));
  tidyReps(s);
  return true;
}
/** A section's own fields, each held to its length. */
export function setField(s: Song, si: number, field: 'job' | 'who' | 'whom' | 'when' | 'where' | 'note' | 'label', v: string): boolean {
  const sec = s.sections[si];
  if (!sec) return false;
  sec[field] = v.slice(0, field === 'job' ? M.job : field === 'note' ? M.note : field === 'label' ? M.label : M.field);
  return true;
}
/** A rhyme scheme as typed made into letters ("abab" → "ABAB"; X for a line that need not rhyme). */
export const schemeText = (v: string): string =>
  v
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, M.scheme);
/** Syllable targets as typed ("8-6-8-6", "8 6 8 6", "8,6") made into counts. */
export const sylText = (v: string): number[] =>
  (v.match(/\d+/g) || [])
    .map(Number)
    .filter(n => n >= 1 && n <= 40)
    .slice(0, M.scheme);
export function setTarget(s: Song, si: number, what: 'scheme' | 'syl', v: string): boolean {
  const sec = s.sections[si];
  if (!sec || sec.rep) return false;
  if (what === 'scheme') sec.scheme = schemeText(v);
  else sec.syl = sylText(v);
  return true;
}

/* ---------------- Structure templates ---------------- */
/** The structures a song can be laid out as: [id, name, the kinds in order, what it is]. */
export const TEMPLATES: [string, string, string[], string][] = [
  [
    'vc',
    'Verse – chorus',
    ['verse', 'chorus', 'verse', 'chorus'],
    'The verses tell it; the chorus says what it means, the same way each time.'
  ],
  [
    'vcb',
    'Verse – chorus – bridge',
    ['verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus'],
    'As verse and chorus, with a bridge that looks at it from somewhere else before the last chorus.'
  ],
  ['aaba', 'AABA', ['verse', 'verse', 'bridge', 'verse'], 'Three verses that end on the title and a bridge between them. No chorus.'],
  ['blues', '12-bar blues (AAB)', ['verse', 'verse', 'verse'], 'Each verse: a line, the line again, and an answer that rhymes with it.'],
  ['blank', 'Blank', [], 'Only what is written already; empty sections are cleared away.']
];
const hasWords = (sec: Section): boolean => !sec.rep && (sec.lines.some(l => !blank(l)) || !!sec.job.trim() || !!sec.note.trim());
/** Lay the song out as a template. Nothing written is lost: each place in the template takes the next section of its kind
 *  that the song already has, a second chorus repeats the first, and written sections the template has no place for go to the end. */
export function applyTemplate(s: Song, id: string): boolean {
  const tpl = TEMPLATES.find(t => t[0] === id);
  if (!tpl) return false;
  const pool = s.sections.filter(x => !x.rep && hasWords(x)),
    out: Section[] = [];
  let chorus: Section | null = null;
  tpl[2].forEach(kind => {
    const i = pool.findIndex(x => x.kind === kind);
    let sec: Section;
    if (i >= 0) sec = pool.splice(i, 1)[0];
    else if (kind === 'chorus' && chorus) sec = { ...newSection(s, 'chorus', []), rep: chorus.id, lines: [], map: copySecMap(chorus.map) };
    else {
      sec = newSection(s, kind, id === 'blues' ? ['', '', ''] : ['']);
      if (id === 'blues') sec.scheme = 'AAB';
    }
    if (kind === 'chorus' && !chorus && !sec.rep) chorus = sec;
    out.push(sec);
  });
  s.sections = [...out, ...pool].slice(0, M.sections);
  if (!s.sections.length) s.sections.push(newSection(s, 'verse'));
  tidyReps(s);
  return true;
}

/* ---------------- Notes, brainstorm, scraps, kept words ---------------- */
const has = (list: [string, string][], v: unknown): v is string => typeof v === 'string' && list.some(x => x[0] === v);
export function setNotes(s: Song, v: string): void {
  s.notes = v.slice(0, M.notes);
}
/** Add an entry to the brainstorm list (the newest first). False when it is empty, there already, or the list is full. */
export function addIdea(s: Song, text: string, tag = ''): boolean {
  const t = text.trim().replace(/\s+/g, ' ').slice(0, M.idea);
  if (!t || s.ideas.length >= M.ideas || s.ideas.some(x => x.t.toLowerCase() === t.toLowerCase())) return false;
  s.ideas.unshift({ t, tag: has(IDEA_TAGS, tag) ? tag : '', star: false });
  return true;
}
export function starIdea(s: Song, i: number): void {
  if (s.ideas[i]) s.ideas[i].star = !s.ideas[i].star;
}
export function tagIdea(s: Song, i: number, tag: string): void {
  if (s.ideas[i] && has(IDEA_TAGS, tag)) s.ideas[i].tag = tag;
}
export function moveIdea(s: Song, i: number, by: number): void {
  const to = i + by;
  if (s.ideas[i] && to >= 0 && to < s.ideas.length) s.ideas.splice(to, 0, s.ideas.splice(i, 1)[0]);
}
export function dropIdea(s: Song, i: number): void {
  if (s.ideas[i]) s.ideas.splice(i, 1);
}
/** Add a scrap to a list (a song's, or the bin that belongs to no song). */
export function addScrap(list: Scrap[], text: string, tag = 'line', max = M.scraps): boolean {
  const t = text.trim().replace(/\s+/g, ' ').slice(0, M.scrap);
  if (!t || list.length >= max || list.some(x => x.t.toLowerCase() === t.toLowerCase())) return false;
  list.unshift({ t, tag: has(SCRAP_TAGS, tag) ? tag : 'line' });
  return true;
}
/** Send a brainstorm entry to the song's scraps. It stays in the brainstorm list too. */
export function ideaToScrap(s: Song, i: number): boolean {
  const x = s.ideas[i];
  return !!x && addScrap(s.scraps, x.t, x.tag === 'image' ? 'image' : x.tag === 'phrase' ? 'line' : 'idea');
}
/** Use a scrap as a line: it goes into the first empty line of the section and leaves the list it was in. */
export function useScrap(s: Song, list: Scrap[], i: number, si: number): Spot | null {
  const x = list[i];
  if (!x) return null;
  const spot = putLine(s, si, x.t);
  if (spot) list.splice(i, 1);
  return spot;
}
/** Move a scrap between a song and the bin. */
export function moveScrap(from: Scrap[], i: number, to: Scrap[], max: number): boolean {
  const x = from[i];
  if (!x || !addScrap(to, x.t, x.tag, max)) return false;
  from.splice(i, 1);
  return true;
}
const WORDISH = /^[a-z'-]{1,40}$/;
/** Keep a word with the song, or let it go. Null when it is not a word or the list is full. */
export function keepWord(s: Song, word: string): boolean | null {
  const w = word.toLowerCase().replace(/[’‘]/g, "'"),
    i = s.rhymes.indexOf(w);
  if (!WORDISH.test(w)) return null;
  if (i >= 0) {
    s.rhymes.splice(i, 1);
    return false;
  }
  if (s.rhymes.length >= M.rhymes) return null;
  s.rhymes.push(w);
  return true;
}
/** Add or take away a key word of the rhyme families. */
export function famWord(s: Song, word: string): boolean {
  const w = word.toLowerCase().replace(/[’‘]/g, "'").trim(),
    i = s.fams.indexOf(w);
  if (i >= 0) {
    s.fams.splice(i, 1);
    return true;
  }
  if (!WORDISH.test(w) || s.fams.length >= M.fams) return false;
  s.fams.push(w);
  return true;
}
/** Mark a finding of the Polish step as on purpose, or take the mark back. */
export function okFinding(s: Song, key: string): void {
  const i = s.ok.indexOf(key);
  if (i >= 0) s.ok.splice(i, 1);
  else if (key && key.length <= 120) {
    if (s.ok.length >= M.ok) s.ok.shift();
    s.ok.push(key);
  }
}

/* ---------------- Checking what was saved ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
function cleanScraps(x: unknown, max: number): Scrap[] {
  return arr(x)
    .filter(isObj)
    .filter(o => typeof o.t === 'string' && !!o.t.trim())
    .slice(0, max)
    .map(o => ({ t: str(o.t, M.scrap), tag: has(SCRAP_TAGS, o.tag) ? o.tag : 'line' }));
}
/** A song from a save: every part whole or left out, nothing longer than it may be, every id its own. Null when it is not a song. */
export function cleanSong(x: unknown, fallbackName: string): Song | null {
  if (!isObj(x)) return null;
  // a draft of the build before sections: its text is cut into them
  if (!Array.isArray(x.sections) && typeof x.text === 'string')
    return fromDraft({
      name: str(x.name, M.name) || fallbackName,
      text: x.text,
      rhymes: arr(x.rhymes)
        .filter((w): w is string => typeof w === 'string' && WORDISH.test(w))
        .slice(0, M.rhymes)
    });
  const s = newSong(str(x.name, M.name) || fallbackName),
    ids = new Set<string>(),
    idOf = (v: unknown): string => {
      const id = typeof v === 'string' && /^x\d{1,9}$/.test(v) && !ids.has(v) ? v : '';
      if (id) ids.add(id);
      return id;
    };
  let room = M.songLines;
  s.sections = arr(x.sections)
    .filter(isObj)
    .slice(0, M.sections)
    .map((o): Section => {
      const lines: Line[] = arr(o.lines)
        .filter(l => isObj(l) && typeof l.t === 'string')
        .slice(0, Math.min(M.lines, Math.max(0, room)))
        .map(l0 => {
          const l = l0 as Record<string, unknown>,
            t = str(l.t, M.text).replace(/[\r\n]+/g, ' '),
            at = new Set<number>();
          return {
            id: idOf(l.id),
            t,
            alts: arr(l.alts)
              .filter((a): a is string => typeof a === 'string' && !!a.trim())
              .slice(0, M.alts)
              .map(a => a.slice(0, M.text)),
            note: str(l.note, M.note),
            ch: arr(l.ch)
              .filter(isObj)
              .map(c => ({ at: c.at as number, c: typeof c.c === 'string' ? chordText(c.c) : '' }))
              .filter(c => Number.isInteger(c.at) && c.at >= 0 && c.at <= t.length && !!c.c && !at.has(c.at) && !!at.add(c.at))
              .slice(0, M.chords)
              .sort((a, b) => a.at - b.at),
            nudge: Number.isInteger(l.nudge) ? Math.max(-8, Math.min(8, l.nudge as number)) : 0
          };
        });
      room -= lines.length;
      return {
        id: idOf(o.id),
        kind: has(KINDS, o.kind) ? o.kind : 'verse',
        label: str(o.label, M.label),
        job: str(o.job, M.job),
        who: str(o.who, M.field),
        whom: str(o.whom, M.field),
        when: str(o.when, M.field),
        where: str(o.where, M.field),
        scheme: schemeText(str(o.scheme, 80)),
        syl: arr(o.syl)
          .filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 40)
          .slice(0, M.scheme),
        note: str(o.note, M.note),
        rep: typeof o.rep === 'string' ? o.rep : '',
        lines,
        map: cleanSecMap(o.map, has(KINDS, o.kind) ? o.kind : 'verse')
      };
    });
  // an id that was missing or used twice is given afresh, after the highest one there is
  s.n = Math.max(0, ...[...ids].map(id => +id.slice(1)));
  if (Number.isInteger(x.n) && x.n > s.n && x.n < 1e9) s.n = x.n;
  s.sections.forEach(sec => {
    if (!sec.id) sec.id = nid(s);
    sec.lines.forEach(l => {
      if (!l.id) l.id = nid(s);
    });
  });
  s.sections.forEach(sec => {
    const src = sec.rep ? s.sections.find(o => o.id === sec.rep) : undefined;
    if (sec.rep && (!src || src === sec || src.rep)) sec.rep = '';
    if (sec.rep) sec.lines = [];
    else if (!sec.lines.length) sec.lines.push(newLine(s));
  });
  if (!s.sections.length) s.sections.push(newSection(s, 'verse'));
  s.status = has(STATUSES, x.status) ? x.status : 'idea';
  s.rhymes = [
    ...new Set(
      arr(x.rhymes)
        .filter((w): w is string => typeof w === 'string' && WORDISH.test(w))
        .slice(0, M.rhymes)
    )
  ];
  s.notes = str(x.notes, M.notes);
  s.ideas = arr(x.ideas)
    .filter(isObj)
    .filter(o => typeof o.t === 'string' && !!o.t.trim())
    .slice(0, M.ideas)
    .map(o => ({ t: str(o.t, M.idea), tag: has(IDEA_TAGS, o.tag) ? o.tag : '', star: o.star === true }));
  s.scraps = cleanScraps(x.scraps, M.scraps);
  s.fams = [
    ...new Set(
      arr(x.fams)
        .filter((w): w is string => typeof w === 'string' && WORDISH.test(w))
        .slice(0, M.fams)
    )
  ];
  s.hook = has(HOOKS, x.hook) ? x.hook : '';
  s.prog = str(x.prog, 60);
  s.map = cleanSongMap(x.map);
  s.ok = arr(x.ok)
    .filter((k): k is string => typeof k === 'string' && !!k && k.length <= 120)
    .slice(0, M.ok);
  return s;
}
/** The songs from a save. Anything that is not a whole song is left out; there is always one song. */
export function cleanBook(x: unknown): Book {
  const src = isObj(x) ? x : {},
    songs: Song[] = [];
  arr(src.songs)
    .slice(0, M.songs * 2)
    .forEach(o => {
      const s = songs.length < M.songs ? cleanSong(o, `Song ${songs.length + 1}`) : null;
      if (s) songs.push(s);
    });
  if (!songs.length) songs.push(newSong('Song 1'));
  return { songs, bin: cleanScraps(src.bin, M.bin) };
}
/** The songs when the page opens: those saved under their own key, or, the first time after the build before sections,
 *  the drafts that were kept with the settings (prefs.nb.drafts), each made into a song. */
export function loadBook(saved: unknown, oldNotebook: unknown): Book {
  if (isObj(saved) && Array.isArray(saved.songs)) return cleanBook(saved);
  return cleanBook({ songs: isObj(oldNotebook) ? oldNotebook.drafts : [] });
}
/** Add a song (answers its place), or −1 when the Notebook is full. */
export function addSong(b: Book): number {
  if (b.songs.length >= M.songs) return -1;
  let n = b.songs.length + 1;
  while (b.songs.some(d => d.name === 'Song ' + n)) n++;
  b.songs.push(newSong('Song ' + n));
  return b.songs.length - 1;
}

/* ---------------- Export ---------------- */
/** One lyric line as two lines of a chord sheet: the chords, each starting over its place in the words, and the words.
 *  When two chords would run into each other the words are spread (with spaces between words, hyphens inside one) to keep
 *  every chord over its syllable. In a monospaced type the two lines align. */
export function chordLines(text: string, ch: Chord[]): [string, string] {
  let top = '',
    words = '',
    done = 0;
  ch.slice()
    .sort((a, b) => a.at - b.at)
    .forEach(c => {
      const at = Math.max(done, Math.min(text.length, c.at));
      words += text.slice(done, at);
      done = at;
      if (top.length && top.length + 1 > words.length) {
        const need = top.length + 1 - words.length,
          inside = at > 0 && at < text.length && /\S/.test(text[at - 1]) && /\S/.test(text[at]);
        words += (inside ? '-' : ' ').repeat(need);
      }
      top = top.padEnd(words.length, ' ') + c.c;
    });
  return [top, words + text.slice(done)];
}
/** The song as text. chords: with the chords on a line of their own above each line that has some. Sections that repeat
 *  another are written out in full. */
export function exportText(s: Song, chords = false): string {
  const names = sectionNames(s),
    out: string[] = [];
  if (s.name.trim()) out.push(s.name.trim(), '');
  s.sections.forEach((sec, i) => {
    const ls = linesOf(s, sec).filter(l => !blank(l));
    out.push(`[${names[i]}]`);
    ls.forEach(l => {
      if (chords && l.ch.length) {
        const [top, words] = chordLines(l.t, l.ch);
        out.push(top, words);
      } else out.push(l.t);
    });
    out.push('');
  });
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join('\n') + '\n';
}
/** A name for the file a song is downloaded as. */
export const fileName = (s: Song, chords: boolean): string =>
  (s.name
    .trim()
    .replace(/[^A-Za-z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 50) || 'song') + (chords ? '-chords.txt' : '.txt');
