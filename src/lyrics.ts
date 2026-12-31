/* Studio — what the Songwriter's Notebook works out about a lyric, with the pronouncing dictionary: the count and rhyme
   letter in each line's margin and whether a line misses its target or its twin; the rhyme map; where a line's syllables
   fall in a bar; the checks of the Polish step; where the title is sung; and the word lists and prompts that help a
   song get started. The song itself (songs.ts) is only read here, never changed.
   Pure functions over plain data: no DOM, nothing sent anywhere. */
import * as NB from './notebook';
import type { Dict } from './notebook';
import { type Song, type Section, type Line, type Chord, sectionNames, twinOf, source, linesOf, blank } from './songs';

/** A dictionary that knows no word: what is used until the real one has loaded (counts are then estimates). */
export const NO_DICT: Dict = { words: new Map() };

/* ---------------- Words and their places ---------------- */
/** A word of a line and where it stands in the text. */
export interface Tok {
  t: string;
  from: number;
  to: number;
}
export function tokens(text: string): Tok[] {
  return [...text.matchAll(NB.WORD)].map(m => ({ t: m[0], from: m.index as number, to: (m.index as number) + m[0].length }));
}
/** The word a caret is in or touches, or null. */
export function wordAt(text: string, caret: number): Tok | null {
  const ts = tokens(text);
  return ts.find(t => caret > t.from && caret <= t.to) || ts.find(t => caret === t.from) || null;
}
const low = (w: string): string => NB.tidy(w).replace(/^'+|'+$/g, '');

/* ---------------- The margin: counts, letters, and what misses ---------------- */
/** One line as the margin shows it. warn: why it stands out ('' when it does not). marks: for each word, a mark over each
 *  of its syllables. */
export interface LineInfo {
  id: string;
  t: string;
  syl: number;
  est: boolean;
  letter: string;
  warn: string;
  marks: string[];
  stress: string;
}
/** One section, scanned. meta: its targets as text. want: how many lines it aims for. off: how many lines miss.
 *  twin: the section it is matched against (−1 none). */
export interface SecInfo {
  id: string;
  name: string;
  kind: string;
  rep: boolean;
  meta: string;
  scheme: string;
  counts: string;
  lines: LineInfo[];
  written: number;
  want: number;
  off: number;
  twin: number;
  twinName: string;
}
const MARK = (m: string): string => (m === 'S' ? '/' : '·');
/** Which lines of a scheme fail their target: a line that should rhyme with an earlier one and does not. Lines the target
 *  marks X, and lines not written yet, never fail. */
export function schemeMiss(target: string[], actual: string[]): boolean[] {
  return actual.map((a, i) => {
    const t = target[i];
    if (!t || t === 'X' || !a) return false;
    const j = target.indexOf(t);
    return j >= 0 && j < i && !!actual[j] && actual[j] !== a;
  });
}
function scanLines(d: Dict, ls: Line[]): { scans: NB.LineScan[]; letters: string[] } {
  const scans = ls.map(l => NB.scanLine(d, l.t));
  return {
    scans,
    letters: NB.scheme(
      d,
      scans.map(s => s.end)
    )
  };
}
/** Every section of a song, scanned: what the margins, the Board's cards and the compare view are drawn from. */
export function scanSong(dict: Dict | null, s: Song): SecInfo[] {
  const d = dict || NO_DICT,
    names = sectionNames(s),
    scanned = new Map<string, ReturnType<typeof scanLines>>(),
    scan = (sec: Section): ReturnType<typeof scanLines> => {
      let r = scanned.get(sec.id);
      if (!r) scanned.set(sec.id, (r = scanLines(d, sec.lines)));
      return r;
    };
  return s.sections.map((sec, si): SecInfo => {
    const src = source(s, sec),
      rep = src !== sec,
      { scans, letters } = scan(src),
      ti = rep ? -1 : twinOf(s, si),
      twin = ti >= 0 ? s.sections[ti] : null,
      tw = twin ? scan(twin) : null,
      // what each line aims for: the section's own target, or failing that what its twin does
      wantSyl = (i: number): number => src.syl[i] || (tw && twin && twin.lines[i] && !blank(twin.lines[i]) ? tw.scans[i].syl : 0),
      target = src.scheme ? [...src.scheme] : tw ? tw.letters : [],
      miss = rep ? [] : schemeMiss(target, letters);
    const lines = src.lines.map((l, i): LineInfo => {
      const sc = scans[i],
        w = wantSyl(i);
      let warn = '',
        at = 0;
      if (!rep && !blank(l)) {
        if (w && sc.syl !== w) warn = src.syl[i] ? `aims for ${w}` : `${names[ti]} has ${w} here`;
        else if (miss[i]) warn = src.scheme ? `should rhyme (${src.scheme})` : `rhymes in ${names[ti]}, not here`;
      }
      return {
        id: l.id,
        t: l.t,
        syl: sc.syl,
        est: sc.est,
        letter: letters[i],
        warn,
        marks: sc.words.map(x => {
          const m = [...sc.marks.slice(at, at + x.syl)].map(MARK).join(' ');
          at += x.syl;
          return m;
        }),
        stress: [...sc.marks].map(MARK).join(' ')
      };
    });
    const written = src.lines.filter(l => !blank(l)).length,
      twWritten = twin ? twin.lines.filter(l => !blank(l)).length : 0;
    return {
      id: sec.id,
      name: names[si],
      kind: sec.kind,
      rep,
      meta: [src.syl.length ? src.syl.join('-') : '', src.scheme].filter(Boolean).join(' · '),
      scheme: letters.join(''),
      counts: lines
        .filter(l => l.t.trim())
        .map(l => l.syl)
        .join('-'),
      lines,
      written,
      want: Math.max(src.syl.length, src.scheme.length, twWritten) || Math.max(written, src.lines.length),
      off: lines.filter(l => l.warn).length,
      twin: ti,
      twinName: ti >= 0 ? names[ti] : ''
    };
  });
}

/* ---------------- The rhyme map ---------------- */
/** How many colours the rhyme map has before it starts again. */
export const MAP_COLOURS = 6;
/** For each line of a section, the classes of its words by their place in the line: 'e e2' ends a line on (or holds inside
 *  it) the rhyme of colour 2; 'v v3' shares its stressed vowel with another weighty word of its line; 'f' shares its first
 *  sound with one. Small words (the, of, and) are left out. */
export function rhymeMap(dict: Dict | null, texts: string[]): Map<number, string>[] {
  const d = dict || NO_DICT,
    lines = texts.map(t =>
      tokens(t).map(k => {
        const code = NB.lookup(d, k.t);
        return { code, heavy: !!code && !NB.isLight(k.t), w: low(k.t) };
      })
    );
  // end rhymes: the same rhyming part at the end of two lines or more
  const ends = new Map<string, number>(),
    colour = new Map<string, number>();
  lines.forEach(ws => {
    const last = ws[ws.length - 1];
    if (last && last.code) ends.set(NB.rhymeKey(last.code), (ends.get(NB.rhymeKey(last.code)) || 0) + 1);
  });
  lines.forEach(ws => {
    const last = ws[ws.length - 1],
      k = last && last.code ? NB.rhymeKey(last.code) : '';
    if (k && (ends.get(k) as number) > 1 && !colour.has(k)) colour.set(k, (colour.size % MAP_COLOURS) + 1);
  });
  const vowels = new Map<string, number>();
  return lines.map(ws => {
    const out = new Map<number, string>(),
      snd = ws.map(w => (w.code && w.heavy ? NB.soundsOf(w.code) : null));
    ws.forEach((w, i) => {
      const cls: string[] = [],
        k = w.code ? NB.rhymeKey(w.code) : '',
        c = k && (i === ws.length - 1 || w.heavy) ? colour.get(k) : undefined;
      if (c) cls.push('e', 'e' + c);
      const me = snd[i];
      if (me) {
        const others = snd.filter((x, j) => j !== i && x && ws[j].w !== w.w);
        if (!c && me.vowel && others.some(x => x && x.vowel === me.vowel)) {
          if (!vowels.has(me.vowel)) vowels.set(me.vowel, (vowels.size % MAP_COLOURS) + 1);
          cls.push('v', 'v' + vowels.get(me.vowel));
        }
        if (me.first && others.some(x => x && x.first === me.first)) cls.push('f');
      }
      if (cls.length) out.set(i, cls.join(' '));
    });
    return out;
  });
}

/* ---------------- A line as it is drawn under the text box ---------------- */
/** What the lyric shows besides its words. */
export interface Show {
  counts: boolean;
  stress: boolean;
  chords: boolean;
  map: boolean;
}
/** A stretch of a line to mark, with the class it is marked with. */
export interface Mark {
  from: number;
  to: number;
  cls: string;
}
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** A line as HTML, to lie exactly under the box it is typed in: each word in a span that carries its stress marks, its
 *  rhyme-map classes and any mark laid on it; each chord as an empty element at its place. The text itself is the line's,
 *  character for character, so the two stay aligned. */
export function lineHtml(text: string, o: { marks?: string[]; cls?: Map<number, string>; chords?: Chord[]; hi?: Mark[] }): string {
  const ch = (o.chords || []).slice().sort((a, b) => a.at - b.at);
  let ci = 0,
    out = '',
    pos = 0;
  // the text from one place to another, with the chords that stand in it
  const run = (to: number): string => {
    let r = '';
    while (ci < ch.length && ch[ci].at < to) {
      const at = Math.max(pos, ch[ci].at);
      r += esc(text.slice(pos, at)) + `<b data-c="${esc(ch[ci].c)}"></b>`;
      pos = at;
      ci++;
    }
    r += esc(text.slice(pos, to));
    pos = to;
    return r;
  };
  tokens(text).forEach((k, i) => {
    out += run(k.from);
    const cls = ['w', o.cls && o.cls.get(i), ...(o.hi || []).filter(h => h.from < k.to && h.to > k.from).map(h => h.cls)].filter(Boolean),
      m = o.marks && o.marks[i];
    out += `<span class="${cls.join(' ')}"${m ? ` data-m="${esc(m)}"` : ''}>${run(k.to)}</span>`;
  });
  out += run(text.length);
  while (ci < ch.length) out += `<b data-c="${esc(ch[ci++].c)}"></b>`;
  // (a zero-width space, so that an empty line is still a line high)
  return out + '​';
}

/* ---------------- Words against the beat ---------------- */
/** A time signature as the beat check uses it: beats in a bar and eighth notes in a beat (2 in 4/4, 3 in 12/8). */
export interface Sig {
  label: string;
  beats: number;
  sub: number;
}
/** The session's time signature from its drum grid: twelve steps to the bar is 12/8, sixteen is 4/4. */
export const sigOf = (steps: number): Sig => (steps === 12 ? { label: '12/8', beats: 4, sub: 3 } : { label: '4/4', beats: 4, sub: 2 });
/** One eighth note of a bar with the syllable on it, if any. on: it is a beat; main: a strong beat (1 and 3 of four);
 *  strong: the syllable is stressed; flag: the syllable goes against the place it lands on; pick: before the first bar line. */
export interface Slot {
  label: string;
  bar: number;
  on: boolean;
  main: boolean;
  syl: string;
  strong: boolean;
  flag: boolean;
  pick: boolean;
}
/** A word cut into as many pieces as it has syllables, by its spelling: for showing only. */
export function chunks(word: string, n: number): string[] {
  if (n <= 1) return [word];
  const parts = word.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+(?:[^aeiouyAEIOUY]*$|[^aeiouyAEIOUY](?=[^aeiouyAEIOUY]))?/g) || [word];
  while (parts.length > n) {
    // too many pieces: a silent e at the end joins what is before it; otherwise the shortest joins its neighbour
    let k = parts.length - 1;
    if (!/^[^aeiouy]*e[sd]?$/i.test(parts[k])) for (let i = 0; i < parts.length; i++) if (parts[i].length < parts[k].length) k = i;
    if (k > 0) parts.splice(k - 1, 2, parts[k - 1] + parts[k]);
    else parts.splice(0, 2, parts[0] + parts[1]);
  }
  while (parts.length < n) parts.push('·');
  return parts;
}
/** A line laid on the eighth notes of its bars, one syllable to each, starting nudge eighths after the bar line (before it
 *  when negative). A stressed syllable between the beats is flagged, and so is the weak syllable of a longer word on a
 *  strong beat. It is a suggestion: the melody decides where a syllable really lands. */
export function beatLine(dict: Dict | null, text: string, sig: Sig, nudge = 0): { slots: Slot[]; flagged: number; syl: number } {
  const d = dict || NO_DICT,
    bar = sig.beats * sig.sub,
    syls: { t: string; strong: boolean; weak: boolean }[] = [];
  tokens(text).forEach(k => {
    const w = NB.scanWord(d, k.t),
      cs = chunks(k.t, w.syl);
    for (let i = 0; i < w.syl; i++) syls.push({ t: cs[i], strong: w.natural[i] === 'S', weak: w.must[i] === 'w' });
  });
  const first = Math.min(0, nudge),
    end = Math.max(bar, Math.ceil((nudge + syls.length) / bar) * bar),
    slots: Slot[] = [];
  let flagged = 0;
  for (let p = first; p < end; p++) {
    const q = ((p % bar) + bar) % bar,
      beat = Math.floor(q / sig.sub),
      on = q % sig.sub === 0,
      main = on && (beat === 0 || (sig.beats % 2 === 0 && beat === sig.beats / 2)),
      sy = syls[p - nudge],
      flag = !!sy && ((sy.strong && !on) || (sy.weak && main));
    if (flag) flagged++;
    slots.push({
      label: on ? String(beat + 1) : sig.sub === 2 ? '&' : '·',
      bar: Math.floor(p / bar),
      on,
      main,
      syl: sy ? sy.t : '',
      strong: !!sy && sy.strong,
      flag,
      pick: p < 0
    });
  }
  return { slots, flagged, syl: syls.length };
}
/** The start (in eighths from the bar line, from two early to three late) that leaves the fewest flags; the one in use on a tie. */
export function bestNudge(dict: Dict | null, text: string, sig: Sig, now: number): { nudge: number; flagged: number } {
  let best = { nudge: now, flagged: beatLine(dict, text, sig, now).flagged };
  for (let n = -2; n <= 3; n++) {
    const f = beatLine(dict, text, sig, n).flagged;
    if (f < best.flagged) best = { nudge: n, flagged: f };
  }
  return best;
}

/* ---------------- Where the title is sung ---------------- */
const norm = (t: string): string[] => tokens(t).map(k => low(k.t));
/** A song's title as the hook check reads it: '' while the song still has the name it was given ("Song 3"). */
export const titleOf = (s: Song): string => (/^song \d+$/i.test(s.name.trim()) ? '' : s.name.trim());
/** Where a run of words stands in a line (the places of its first and last letters), or null. */
export function findWords(text: string, words: string[]): { from: number; to: number } | null {
  if (!words.length) return null;
  const ts = tokens(text);
  for (let i = 0; i + words.length <= ts.length; i++)
    if (words.every((w, j) => low(ts[i + j].t) === w)) return { from: ts[i].from, to: ts[i + words.length - 1].to };
  return null;
}
/** One section on the hook map: for each line, whether the title is in it and whether the plan wants it there. */
export interface HookRow {
  name: string;
  kind: string;
  lines: { has: boolean; want: boolean; blank: boolean }[];
}
/** Where the title is sung, section by section; how often; and which sections the plan speaks of (the choruses, or the
 *  verses of a song that has no chorus). */
export function hookMap(s: Song): { title: string; rows: HookRow[]; sung: number; planned: string } {
  const title = titleOf(s),
    tw = norm(title),
    names = sectionNames(s),
    planned = s.sections.some(x => x.kind === 'chorus') ? 'chorus' : 'verse';
  let sung = 0;
  const rows = s.sections.map((sec, i): HookRow => {
    const ls = linesOf(s, sec),
      lastWritten = ls.reduce((a, l, k) => (blank(l) ? a : k), ls.length - 1);
    return {
      name: names[i],
      kind: sec.kind,
      lines: ls.map((l, k) => {
        const has = !!findWords(l.t, tw);
        if (has) sung++;
        return {
          has,
          blank: blank(l),
          want:
            sec.kind === planned &&
            ((k === 0 && (s.hook === 'first' || s.hook === 'both')) || (k === lastWritten && (s.hook === 'last' || s.hook === 'both')))
        };
      })
    };
  });
  return { title, rows, sung, planned };
}

/* ---------------- The checks of the Polish step ---------------- */
/** A place in the lyric: the section, the line, and the stretch of the line. */
export interface Place {
  si: number;
  li: number;
  from: number;
  to: number;
}
/** One thing a check found. key: what it is known by when the writer marks it "on purpose". */
export interface Finding {
  key: string;
  msg: string;
  at: Place[];
}
/** One check: what it found, and what of that the writer has marked as on purpose. rough: it guesses, and says so. */
export interface Check {
  id: string;
  name: string;
  sub: string;
  about: string;
  rough: boolean;
  found: Finding[];
  ok: Finding[];
}
/** Common everyday phrases that a lyric is usually stronger without. They are idioms of the language, not lines of songs. */
export const STOCK = (
  'at the end of the day|time will tell|only time will tell|easier said than done|better late than never|a blessing in disguise|' +
  'the calm before the storm|every cloud has a silver lining|actions speak louder than words|back to square one|' +
  'the best of both worlds|break the ice|cut to the chase|hit the nail on the head|in the heat of the moment|' +
  'it is what it is|last but not least|needle in a haystack|once in a blue moon|piece of cake|the tip of the iceberg|' +
  'time flies|time heals all wounds|what goes around comes around|when all is said and done|a matter of time|' +
  'against all odds|all walks of life|at the drop of a hat|beat around the bush|bite the bullet|by the skin of my teeth|' +
  'cold as ice|crystal clear|dead of night|down the road|heart of gold|head over heels|in the nick of time|' +
  'light at the end of the tunnel|love is blind|make ends meet|on cloud nine|on top of the world|out of the blue|' +
  'over the moon|rock bottom|sick and tired|the bottom line|the whole nine yards|through thick and thin|tried and true|' +
  'under the weather|ups and downs|weather the storm|wear my heart on my sleeve|with all my heart|worth its weight in gold|' +
  'a shoulder to cry on|plenty of fish in the sea|tears like rain|broken heart|heart and soul|safe and sound|far and wide|' +
  'now or never|here and now|day by day|one day at a time|forever and a day|stand the test of time|burning desire'
).split('|');
/** Words that pad a line without saying anything. */
export const FILLERS =
  'just really very so quite actually totally literally basically simply truly kinda sorta somehow anyway|kind of|sort of|a little|you know|i guess|i mean'
    .split('|')
    .flatMap((x, i) => (i ? [x] : x.split(' ')));
const PRON: [string, string, string][] = [
  ['first', 'the first person', "i me my mine myself i'm i've i'll i'd we us our ours we're we've we'll"],
  ['second', 'the second person', "you your yours yourself you're you've you'll you'd"],
  ['third', 'the third person', "he she him her his hers they them their theirs he's she's they're he'd she'd he'll she'll"]
];
const PAST = new Set(
  (
    "was were had did didn't wasn't weren't hadn't went came saw said took made got told knew thought left felt found gave kept held " +
    'stood ran sat heard lost fell wrote broke met drove sang slept woke wore threw grew drew flew blew chose spoke stole swore tore ' +
    'began drank rang sank swam brought bought caught taught fought sold built sent spent meant paid laid bent'
  ).split(' ')
);
const PRESENT = new Set(
  (
    "is are am do does don't doesn't isn't aren't i'm you're he's she's it's we're they're that's there's here's has have " +
    'says goes comes takes makes gets knows thinks feels keeps holds stands runs sits hears'
  ).split(' ')
);
const NOT_PAST =
  'bed red need hundred sacred naked wicked indeed seed feed speed bleed weed shed sled wed fed led bred breed creed greed heed deed reed tweed tired scared ashamed crooked ragged jagged rugged wretched beloved'.split(
    ' '
  );
const isPast = (w: string): boolean =>
  PAST.has(w) || (w.length > 4 && /[^e]ed$/.test(w) && !NOT_PAST.includes(w)) || /[^aeiou]ied$/.test(w);
const quote = (words: string[], max = 4): string => [...new Set(words)].slice(0, max).join(', ');
/** The lines of a song that have words and belong to a section of their own (a repeat is checked once, where it is written). */
function ownLines(s: Song): { sec: Section; si: number; l: Line; li: number }[] {
  return s.sections.flatMap((sec, si) => (sec.rep ? [] : sec.lines.map((l, li) => ({ sec, si, l, li })).filter(x => !blank(x.l))));
}
/** Every check of the Polish step, run over a song. Nothing here is an error: each finding is a place to look at, and the
 *  writer can mark it "on purpose", which is remembered with the song. */
export function polish(dict: Dict | null, s: Song, sig: Sig): Check[] {
  const d = dict || NO_DICT,
    names = sectionNames(s),
    info = scanSong(d, s),
    own = ownLines(s),
    whole = (x: { si: number; li: number; l: Line }): Place => ({ si: x.si, li: x.li, from: 0, to: x.l.t.length }),
    out: Check[] = [],
    add = (id: string, name: string, sub: string, about: string, all: Finding[], rough = false): void => {
      out.push({ id, name, sub, about, rough, found: all.filter(f => !s.ok.includes(f.key)), ok: all.filter(f => s.ok.includes(f.key)) });
    };

  /* match the verses: each later section against the first of its kind, and every line against its target */
  const match: Finding[] = [];
  info.forEach((si, i) => {
    const sec = s.sections[i];
    if (si.rep) return;
    if (si.twin >= 0) {
      const tw = info[si.twin];
      if (si.written && tw.written && si.written !== tw.written)
        match.push({
          key: `match:n:${sec.id}`,
          msg: `${si.name} has ${si.written} ${si.written === 1 ? 'line' : 'lines'}; ${tw.name} has ${tw.written}.`,
          at: sec.lines.map((l, li) => ({ si: i, li, from: 0, to: l.t.length })).filter((_, li) => !blank(sec.lines[li]))
        });
    }
    si.lines.forEach((l, li) => {
      if (l.warn)
        match.push({
          key: `match:${l.id}`,
          msg: `${si.name}, line ${li + 1}: ${/rhyme/.test(l.warn) ? l.warn : `${l.syl} syllables; ${l.warn}`}.`,
          at: [{ si: i, li, from: 0, to: l.t.length }]
        });
    });
  });
  add(
    'match',
    'Match the verses',
    'each section beside the first of its kind',
    'A second verse is sung to the tune of the first, so its lines want the same counts and the same rhymes. A line also shows here when it misses the target you set for its section.',
    match
  );

  /* words against the beat */
  const beat: Finding[] = [];
  own.forEach(x => {
    const b = beatLine(d, x.l.t, sig, x.l.nudge);
    if (b.flagged >= 2 && b.flagged * 3 >= b.syl) {
      const better = bestNudge(d, x.l.t, sig, x.l.nudge),
        by = better.nudge - x.l.nudge;
      beat.push({
        key: `beat:${x.l.id}`,
        msg:
          `${names[x.si]}, line ${x.li + 1} pulls against the bar: ${b.flagged} of its ${b.syl} syllables land against the beat.` +
          (by && better.flagged < b.flagged
            ? ` Started ${Math.abs(by)} eighth${Math.abs(by) > 1 ? 's' : ''} ${by > 0 ? 'later' : 'earlier'}, ${better.flagged} would.`
            : ''),
        at: [whole(x)]
      });
    }
  });
  add(
    'beat',
    'Words against the beat',
    'stressed syllables on weak beats',
    `Each line is laid on straight eighth notes in ${sig.label}, one syllable to a note. The melody decides where a syllable really lands: this only suggests.`,
    beat,
    true
  );

  /* repeated words and line openings */
  const rep: Finding[] = [],
    titleWords = new Set(norm(titleOf(s))),
    uses = new Map<string, Place[]>(),
    opens = new Map<string, Place[]>(),
    seenLine = new Set<string>();
  own.forEach(x => {
    // the same line sung again (a refrain) is not counted twice
    const same = x.l.t.trim().toLowerCase();
    if (seenLine.has(same)) return;
    seenLine.add(same);
    const ts = tokens(x.l.t);
    ts.forEach((k, i) => {
      const w = low(k.t),
        p = { si: x.si, li: x.li, from: k.from, to: k.to };
      if (i === 0) opens.set(w, [...(opens.get(w) || []), p]);
      if (w.length >= 3 && !NB.isLight(w) && !titleWords.has(w)) uses.set(w, [...(uses.get(w) || []), p]);
    });
  });
  uses.forEach((at, w) => {
    if (at.length >= 3) rep.push({ key: `rep:${w}`, msg: `“${w}” comes ${at.length} times.`, at });
  });
  opens.forEach((at, w) => {
    const inOne = Math.max(...s.sections.map((_, si) => at.filter(p => p.si === si).length));
    if (at.length >= 4 || inOne >= 3) rep.push({ key: `open:${w}`, msg: `${at.length} lines open with “${w}”.`, at });
  });
  add(
    'rep',
    'Repeated words',
    'words and line openings used often',
    'A word that comes three times or more, and an opening word that starts line after line. The words of the title and small words (the, and, of) are left out, and a line sung again is counted once.',
    rep
  );

  /* stock phrases */
  const stock: Finding[] = [];
  own.forEach(x => {
    STOCK.forEach(ph => {
      const at = findWords(x.l.t, ph.split(' '));
      if (at)
        stock.push({ key: `stock:${x.l.id}:${ph}`, msg: `“${ph}” is a phrase everyone has heard.`, at: [{ si: x.si, li: x.li, ...at }] });
    });
  });
  add(
    'stock',
    'Stock phrases',
    'from a built-in list',
    'Everyday idioms from a list that ships with the Notebook. A worn phrase can be right, above all when the next line turns it over.',
    stock
  );

  /* point of view and tense, section by section */
  type Cues = Record<string, { w: string; p: Place }[]>;
  const pov: Finding[] = [],
    told: { si: number; who: string; tense: string; cue: Cues }[] = [];
  s.sections.forEach((sec, si) => {
    if (sec.rep) return;
    const cue: Cues = { first: [], second: [], third: [], past: [], present: [] };
    sec.lines.forEach((l, li) =>
      tokens(l.t).forEach(k => {
        const w = low(k.t),
          p = { si, li, from: k.from, to: k.to },
          pr = PRON.find(x => x[2].split(' ').includes(w));
        if (pr) cue[pr[0]].push({ w, p });
        if (isPast(w)) cue.past.push({ w, p });
        else if (PRESENT.has(w)) cue.present.push({ w, p });
      })
    );
    const who = cue.first.length ? 'first' : cue.third.length ? 'third' : cue.second.length ? 'second' : '',
      past = cue.past.length,
      pres = cue.present.length,
      tense = past >= 2 && past >= pres * 2 ? 'past' : pres >= 2 && pres >= past * 2 ? 'present' : past >= 2 && pres >= 2 ? 'mixed' : '';
    told.push({ si, who, tense, cue });
    if (tense === 'mixed')
      pov.push({
        key: `tense:${sec.id}`,
        msg: `${names[si]} moves between the past (${quote(cue.past.map(c => c.w))}) and the present (${quote(cue.present.map(c => c.w))}).`,
        at: [...cue.past, ...cue.present].map(c => c.p)
      });
  });
  const most = (xs: string[]): string => {
      const n = new Map<string, number>();
      xs.filter(Boolean).forEach(x => n.set(x, (n.get(x) || 0) + 1));
      return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    },
    verses = told.filter(t => s.sections[t.si].kind === 'verse'),
    mainWho = most(verses.map(t => t.who)),
    mainTense = most(verses.map(t => t.tense).filter(t => t !== 'mixed'));
  told.forEach(t => {
    const sec = s.sections[t.si],
      cue = t.cue;
    if (sec.kind !== 'verse' || verses.length < 2) return;
    const label = (id: string): string => (PRON.find(x => x[0] === id) as [string, string, string])[1];
    if (t.who && mainWho && t.who !== mainWho && verses.filter(v => v.who === mainWho).length > verses.filter(v => v.who === t.who).length)
      pov.push({
        key: `pov:${sec.id}:${t.who}`,
        msg: `${names[t.si]} is told in ${label(t.who)} (${quote(cue[t.who].map(c => c.w))}); most verses are in ${label(mainWho)}.`,
        at: cue[t.who].map(c => c.p)
      });
    if (
      (t.tense === 'past' || t.tense === 'present') &&
      mainTense &&
      t.tense !== mainTense &&
      verses.filter(v => v.tense === mainTense).length > verses.filter(v => v.tense === t.tense).length
    )
      pov.push({
        key: `tense:${sec.id}:${t.tense}`,
        msg: `${names[t.si]} is in the ${t.tense} (${quote(cue[t.tense].map(c => c.w))}); most verses are in the ${mainTense}.`,
        at: cue[t.tense].map(c => c.p)
      });
  });
  add(
    'pov',
    'Point of view and tense',
    'who speaks, and when, per section',
    'A rough check: it only reads pronouns (I, you, she) and a short list of verb forms (was, is, -ed). A change of speaker or of time can be exactly what a bridge is for.',
    pov,
    true
  );

  /* the hook: where the title is sung */
  const hook: Finding[] = [],
    hm = hookMap(s);
  if (hm.title && own.length) {
    const tw = norm(hm.title),
      inKind = (kind: string): boolean => hm.rows.some(r => r.kind === kind && r.lines.some(l => l.has));
    if (!hm.sung) hook.push({ key: 'hook:none', msg: `The title “${hm.title}” is not in the lyric.`, at: [] });
    else {
      if (hm.planned === 'chorus' && !inKind('chorus'))
        hook.push({ key: 'hook:chorus', msg: 'The title is sung, but never in the chorus.', at: [] });
      if (hm.sung === 1) {
        const x = own.find(o => findWords(o.l.t, tw));
        hook.push({
          key: 'hook:once',
          msg: 'The title is sung only once.',
          at: x ? [{ si: x.si, li: x.li, ...(findWords(x.l.t, tw) as { from: number; to: number }) }] : []
        });
      }
    }
    hm.rows.forEach((r, si) => {
      if (s.sections[si].rep) return;
      r.lines.forEach((l, li) => {
        if (l.want && !l.has && !l.blank)
          hook.push({
            key: `hook:${s.sections[si].id}:${li === 0 ? 'first' : 'last'}`,
            msg: `${r.name}: the plan puts the title in its ${li === 0 ? 'first' : 'last'} line, and it is not there.`,
            at: [{ si, li, from: 0, to: s.sections[si].lines[li].t.length }]
          });
      });
    });
  }
  add(
    'hook',
    'Hook check',
    'where the title appears',
    hm.title
      ? 'The title is what a listener asks for the song by, so it wants to be heard where the song is strongest. The plan for it is set in the Shape step.'
      : 'Give the song a title, and this checks where it is sung.',
    hook
  );

  /* filler words */
  const fill: Finding[] = [];
  own.forEach(x => {
    const n = new Map<string, number>(),
      ts = tokens(x.l.t);
    FILLERS.forEach(f => {
      const fw = f.split(' ');
      for (let i = 0; i + fw.length <= ts.length; i++) {
        if (!fw.every((w, j) => low(ts[i + j].t) === w)) continue;
        // ("so" before an adjective is the filler; "so" that opens a line joins it to the last one)
        if (f === 'so' && i === 0) continue;
        const k = (n.get(f) || 0) + 1;
        n.set(f, k);
        fill.push({
          key: `fill:${x.l.id}:${f}:${k}`,
          msg: `“${f}” in ${names[x.si]}, line ${x.li + 1}.`,
          at: [{ si: x.si, li: x.li, from: ts[i].from, to: ts[i + fw.length - 1].to }]
        });
      }
    });
  });
  add(
    'fill',
    'Filler words',
    'just, really, very, so',
    'Words that take a syllable and give nothing back. Sometimes the syllable is what the tune needs: then it is on purpose.',
    fill
  );
  return out;
}

/* ---------------- Rhymes for the drawer and the families ---------------- */
/** A group of words under one label. */
export interface WordGroup {
  label: string;
  words: string[];
}
const SYL = (n: number): string => (n === 1 ? '1 syllable' : `${n} syllables`);
/** The most words a group of the drawer shows. */
export const DRAWER_CAP = 36;
/** What the Words drawer offers for a word: its perfect rhymes by syllable count, and its near rhymes. */
export function wordLists(dict: Dict | null, word: string): { known: boolean; say: string; rhymes: WordGroup[]; near: WordGroup[] } {
  const r = NB.rhymes(dict || NO_DICT, word),
    merge = (...gs: NB.RhymeGroup[][]): WordGroup[] => {
      const by = new Map<number, string[]>();
      gs.flat().forEach(g => by.set(g.syl, [...(by.get(g.syl) || []), ...g.words.filter(w => !(by.get(g.syl) || []).includes(w))]));
      return [...by.keys()].sort((a, b) => a - b).map(n => ({ label: SYL(n), words: (by.get(n) as string[]).slice(0, DRAWER_CAP) }));
    };
  return { known: r.known, say: r.known ? `${SYL(r.syl)}` : '', rhymes: merge(r.perfect, r.multi), near: merge(r.near, r.cons) };
}
/** The rhyme family of a key word: its perfect rhymes, the shortest first. */
export function family(dict: Dict | null, word: string, cap = 30): { word: string; known: boolean; words: string[] } {
  const r = NB.rhymes(dict || NO_DICT, word);
  return { word, known: r.known, words: r.perfect.flatMap(g => g.words).slice(0, cap) };
}

/* ---------------- Sensory words ---------------- */
/** Words of the senses, written for the Notebook: [id, name, the words]. */
export const SENSES: [string, string, string[]][] = (
  [
    [
      'sight',
      'Sight',
      'amber ashen bleached blurred bright chalky chrome copper crooked dappled dim dusty faded flickering frosted gilded glassy gleaming ' +
        'grainy hazy inky lit milky mottled murky pale rusted scuffed shadowed sheer silver smoky speckled streaked sunlit tarnished threadbare'
    ],
    [
      'sound',
      'Sound',
      'buzz chatter chime clack clatter click creak crackle drone drum echo fizz gurgle hiss hum hush jingle knock murmur patter ping ' +
        'rasp rattle ring roar rumble rustle scrape sigh sizzle slam snap static thud tick wail whisper whistle'
    ],
    [
      'touch',
      'Touch',
      'bristled brittle chapped clammy coarse cool damp downy feathered frayed gritty knotted limp numb oily padded papery prickly raw ' +
        'rough sanded silky slick smooth soft splintered sticky stiff taut tender velvet warm waxy wet woolen worn'
    ],
    [
      'taste',
      'Taste',
      'bitter brackish briny buttery burnt charred creamy flat honeyed malty mellow metallic minty peppery pickled ripe salty savory ' +
        'sharp smoky sour spiced stale sugared sweet syrupy tangy tart toasted watery yeasty zesty'
    ],
    [
      'smell',
      'Smell',
      'acrid cedar chalk cinnamon clove coffee damp diesel earthy fresh gasoline grassy leather lilac mildew mint musty pine rain ' +
        'rosemary rubber sawdust smoke soap sulfur sweat tar tobacco vanilla varnish wet wool woodsmoke yeast'
    ],
    [
      'move',
      'Movement',
      'amble bend bolt circle climb coil crawl dart drift drag duck flinch flutter glide hover inch lean lurch pace pivot reel rock ' +
        'scatter shiver shuffle sink skid slide slump spin stagger sway swerve tilt tremble tumble wade wander'
    ]
  ] as [string, string, string][]
).map(([id, name, words]) => [id, name, words.split(' ')]);

/* ---------------- Prompts, written for the Notebook ---------------- */
/** The kinds of prompt: [id, name, what it is]. */
export const PROMPTS: [string, string, string][] = [
  ['place', 'Place', 'A place and a time: stand there and say what you see.'],
  ['object', 'Object', 'One object in one room: whose is it, and what does it know?'],
  ['line', 'Line', 'A first line to carry on from. Change it as soon as it has done its work.'],
  ['rule', 'Rule', 'A rule to write under. A limit gives the words something to push against.']
];
const P_PLACES =
  'A launderette|A motorway services|The top deck of a night bus|A hospital car park|The back step of a rented house|A school hall|' +
  'A ferry terminal|A petrol station forecourt|The far end of a pier|A stairwell with one working light|A market after the stalls are packed|' +
  'A church hall kitchen|The hard shoulder|An allotment shed|A hotel corridor|A canal towpath|The waiting room of a small station|' +
  'A flat roof above a shop|A swimming pool after hours|The last pew|A caravan site out of season|A lay-by with a view';
const P_TIMES =
  'ten minutes before closing|the morning after the party|the first warm evening of the year|while the kettle boils|during a power cut|' +
  'the hour the street lamps come on|on the day the clocks change|just after the phone call|before anyone else is up|' +
  'while the engine cools|the week between Christmas and New Year|as the rain starts|on the last day of the lease|at the turn of the tide|' +
  'halfway through a night shift|when the snow has just stopped';
const P_OBJECTS =
  'a chipped mug|a spare key|a coat on a hook|a porch light|a cracked phone|a wedding suit|a train ticket|a tin of buttons|a single glove|' +
  'a borrowed book|a stopped clock|a pair of work boots|a seed packet|a hospital bracelet|a birthday candle|a folding chair|a road atlas|' +
  'a biscuit tin of photographs|a guitar with five strings|a parking ticket|an unopened letter|a child’s drawing|a house plant|a toolbox';
const P_ROOMS =
  'on a windowsill|in the hallway|at the back of a drawer|on the passenger seat|by the front door|under the stairs|on the kitchen table|' +
  'in a coat pocket|on the top shelf|in the glove box|beside the bed|on the garden wall|in a shoebox|on the draining board';
const P_ASKS =
  'Who put it there?|Who was the last to touch it?|What has it seen?|Who would miss it?|What was it bought for?|Why was it never thrown away?|' +
  'Who is it waiting for?|What would it say to the room?';
const P_LINES =
  'Nobody told the dog that you had gone|I learned to drive on roads you never liked|The landlord painted over all our names|' +
  'There is a town I only know at night|My mother kept the radio for company|We sold the car the week before the rain|' +
  'You still owe me a summer and a coat|The clocks went back and so did I|I counted every lamp post to your door|' +
  'It was the quiet that I noticed first|The neighbours think we are doing fine|I have your handwriting on a shopping list|' +
  'Somebody left the gate unlatched again|The last bus waits for no one, least of all for me|I practised what to say and then said none of it|' +
  'The garden did not know that we had left|You laughed the way a window lets in air|I kept the ticket, not the trip|' +
  'There are two chairs and I use one|The river did what rivers do and I stood there|We were good at Sundays, that was all|' +
  'I know the code to a door I cannot open|Your name comes up when I am not looking|The porch light stayed on longer than we did';
const P_RULES =
  'No word longer than two syllables.|Never use the word “love”.|Every line ends on something you can touch.|No rhymes until the chorus.|' +
  'Tell it only through what is in the room.|Every line of the verse begins with a verb.|One colour, and it must come back three times.|' +
  'Write it as a set of instructions.|The title is the last line of every verse.|No “I” until the bridge.|Only questions in the verse; one answer in the chorus.|' +
  'Each verse is a different time of day.|Say it to one person, by name.|Nothing happens: describe one minute.|Use a number in every verse.|' +
  'The chorus has four lines and three of them are the same.|Write the last verse first.|No adjectives.|Every line is seven syllables.|' +
  'The weather is never mentioned, and it is raining throughout.|Tell it backwards.|Borrow the shape of a letter: greeting, news, sign-off.';
const cut = (s: string): string[] => s.split('|');
/** A prompt of one kind. rnd: a number from 0 up to 1 each time it is asked (so a test can fix it). */
export function prompt(kind: string, rnd: () => number): string {
  const pick = (a: string[]): string => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
  if (kind === 'object') return `${pick(cut(P_OBJECTS))} ${pick(cut(P_ROOMS))}. ${pick(cut(P_ASKS))}`.replace(/^./, c => c.toUpperCase());
  if (kind === 'line') return pick(cut(P_LINES));
  if (kind === 'rule') return pick(cut(P_RULES));
  return `${pick(cut(P_PLACES))}, ${pick(cut(P_TIMES))}.`;
}
/** An object to write about for the object-writing timer. */
export const objectIdea = (rnd: () => number): string => {
  const a = cut(P_OBJECTS);
  return a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
};
/** The phrases of an object-writing pad that could be kept: it is cut at its punctuation and at "and", "but", "like";
 *  phrases of two to eight words are offered, each once. */
export function harvest(text: string, max = 40): string[] {
  const out: string[] = [];
  text
    .split(/[.,;:!?()\n—–]+|\s-\s|\s+(?:and|but|like|because|then|so)\s+/i)
    .map(p =>
      p
        .trim()
        .replace(/^["“'‘]+|["”'’]+$/g, '')
        .replace(/\s+/g, ' ')
    )
    .forEach(p => {
      const n = p ? p.split(' ').length : 0,
        t = p.charAt(0).toLowerCase() + p.slice(1);
      if (n >= 2 && n <= 8 && t.length <= 80 && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(/^i\b/i.test(p) ? p : t);
    });
  return out.slice(0, max);
}
/** Minutes and seconds for the object-writing timer ("9:05"). */
export const clock = (sec: number): string => `${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;

/* ---------------- The whole lyric as the views draw it ---------------- */
/** One line ready to draw: what the margin says, the HTML that lies under its text box, its versions and its note. */
export interface LineView extends LineInfo {
  html: string;
  alts: string[];
  note: string;
  chords: Chord[];
  nudge: number;
}
/** One section ready to draw. */
export interface SecView extends Omit<SecInfo, 'lines'> {
  si: number;
  repOf: string;
  job: string;
  note: string;
  label: string;
  who: string;
  whom: string;
  when: string;
  where: string;
  wantScheme: string;
  wantSyl: string;
  lines: LineView[];
}
/** The song as the Page, the Board and the Draft step draw it. hi: marks to lay on lines, by line id. */
export function songView(dict: Dict | null, s: Song, show: Show, hi: Map<string, Mark[]> = new Map()): SecView[] {
  const info = scanSong(dict, s),
    names = sectionNames(s);
  return s.sections.map((sec, si): SecView => {
    const src = source(s, sec),
      inf = info[si],
      map = show.map
        ? rhymeMap(
            dict,
            src.lines.map(l => l.t)
          )
        : [];
    return {
      ...inf,
      si,
      repOf: src !== sec ? names[s.sections.indexOf(src)] : '',
      job: sec.job,
      note: sec.note,
      label: sec.label,
      who: sec.who,
      whom: sec.whom,
      when: sec.when,
      where: sec.where,
      wantScheme: src.scheme,
      wantSyl: src.syl.join('-'),
      lines: inf.lines.map((l, li): LineView => {
        const line = src.lines[li];
        return {
          ...l,
          html: lineHtml(line.t, {
            marks: show.stress ? l.marks : undefined,
            cls: map[li],
            chords: show.chords ? line.ch : undefined,
            hi: hi.get(line.id)
          }),
          alts: line.alts,
          note: line.note,
          chords: line.ch,
          nudge: line.nudge
        };
      })
    };
  });
}
