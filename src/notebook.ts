/* Studio — the Songwriter's Notebook: rhymes, the meter of lyric lines, and titles.
   Words are looked up in a pronouncing dictionary that ships with the site as its own file (see words.ts and
   tools/words.ts); each word's sounds are packed one character to a sound. Everything here works on that packed
   form: counting syllables, reading stress, matching rhymes, naming meters, lettering a rhyme scheme.
   Pure functions over plain data: no DOM, no audio, nothing sent anywhere. */
import { NB_TOOLS } from './data';
import type { AppState } from './state';
import { type Book, type Song, newBook, songAt, lyricText, wordsText, sectionNames, blank } from './songs';
import type { NotebookProps, NbRhymeList, NbLineView, ChipItem, Opt } from './ui/types';

/* ---------------- The packed form of a pronunciation ---------------- */
/** The sounds of the dictionary: 24 consonants, then 15 vowels. */
export const CONSONANTS = 'B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');
export const VOWELS = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' ');
/** One character for each consonant, and one for each vowel at each stress (none, primary, secondary). */
export const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*';
const NC = CONSONANTS.length;
/** A pronunciation as the dictionary writes it ("G IH0 T AA1 R") in the packed form; null when it has a sound that is not known. */
export function pack(arpabet: string): string | null {
  let out = '';
  for (const p of arpabet.trim().split(/\s+/)) {
    const m = /^([A-Z]+)([012])?$/.exec(p);
    if (!m) return null;
    const c = CONSONANTS.indexOf(m[1]),
      v = VOWELS.indexOf(m[1]);
    if (c >= 0 && m[2] === undefined) out += CODE[c];
    else if (v >= 0 && m[2] !== undefined) out += CODE[NC + v * 3 + +m[2]];
    else return null;
  }
  return out;
}
const idx = (ch: string): number => CODE.indexOf(ch);
const isVowel = (ch: string): boolean => idx(ch) >= NC;
/** A vowel's stress: 0 none, 1 primary, 2 secondary. */
const stressOf = (ch: string): number => (idx(ch) - NC) % 3;
/** A sound with its stress taken off, so that the same vowel compares equal whatever its stress. */
const plain = (ch: string): string => (isVowel(ch) ? CODE[idx(ch) - stressOf(ch)] : ch);
const plainAll = (code: string): string => [...code].map(plain).join('');
/** The packed form written out again, for showing how a word is said. */
export const unpack = (code: string): string =>
  [...code].map(ch => (isVowel(ch) ? VOWELS[Math.floor((idx(ch) - NC) / 3)] + stressOf(ch) : CONSONANTS[idx(ch)])).join(' ');
/** How many syllables a pronunciation has: one for each vowel. */
export const syllables = (code: string): number => [...code].filter(isVowel).length;
/** The stress of each syllable in order: '1' primary, '2' secondary, '0' none. */
export const stressPattern = (code: string): string =>
  [...code]
    .filter(isVowel)
    .map(ch => String(stressOf(ch)))
    .join('');

/* ---------------- The dictionary ---------------- */
/** The dictionary: each word (lower case) with its packed pronunciation, and the indexes rhymes are found with (made when first needed). */
export interface Dict {
  words: Map<string, string>;
  index?: RhymeIndex;
}
interface RhymeIndex {
  /** by the sounds from the stressed vowel on; by the sounds from the second-to-last vowel on; by the vowels alone of the
   *  rhyming part; by the rhyming part with its stressed vowel left open */
  key: Map<string, string[]>;
  tail2: Map<string, string[]>;
  vowels: Map<string, string[]>;
  frame: Map<string, string[]>;
}
/** The dictionary from its shipped text: one word to a line, a tab, its packed pronunciation. */
export function parseDict(text: string): Dict {
  const words = new Map<string, string>();
  for (const line of text.split('\n')) {
    const t = line.indexOf('\t');
    if (t > 0) words.set(line.slice(0, t), line.slice(t + 1));
  }
  return { words };
}
const SIBILANT = new Set(['S', 'Z', 'SH', 'ZH', 'CH', 'JH'].map(c => CODE[CONSONANTS.indexOf(c)]));
const VOICELESS = new Set(['P', 'T', 'K', 'F', 'TH'].map(c => CODE[CONSONANTS.indexOf(c)]));
const ph = (arpabet: string): string => pack(arpabet) as string;
/** A word as it is typed made ready to look up: lower case, a curly apostrophe made straight. */
export const tidy = (w: string): string => w.toLowerCase().replace(/[’‘]/g, "'");
/** A word's packed pronunciation, or null when the dictionary does not know it. A possessive is worked out from its
 *  noun ("river's"), and a clipped -in' from its -ing ("runnin'"). */
export function lookup(d: Dict, word: string): string | null {
  const t = tidy(word),
    w = t.replace(/^'+|'+$/g, ''),
    hit = d.words.get(t) || d.words.get(w) || d.words.get("'" + w);
  if (hit) return hit;
  const poss = /^(.+)'s$/.exec(w),
    base = poss ? d.words.get(poss[1]) : undefined;
  if (base) {
    const last = base[base.length - 1];
    return base + (SIBILANT.has(last) ? ph('IH0 Z') : VOICELESS.has(last) ? ph('S') : ph('Z'));
  }
  const clipped = /^(.+)in'$/.exec(t),
    ing = clipped ? d.words.get(clipped[1] + 'ing') : undefined;
  if (ing) return ing.slice(0, -1) + ph('N');
  return null;
}
/** A rule-of-thumb syllable count for a word the dictionary does not know: its groups of vowel letters, less a silent
 *  final e and a silent -ed or -es. It is an estimate, and is shown as one. */
export function estimateSyllables(word: string): number {
  const w = tidy(word).replace(/[^a-z]/g, '');
  if (!w) return 0;
  let n = (w.match(/[aeiouy]+/g) || []).length;
  // a silent final e ("stone"), but not "table"
  if (n > 1 && /[^aeiouyl]e$/.test(w)) n--;
  if (n > 1 && /[^aeiouytd]ed$/.test(w) && !/[^aeiouylr]led$/.test(w)) n--; // "walked", but not "wanted"
  if (n > 1 && /[^aeiouysxzh]es$/.test(w)) n--; // "stones", but not "boxes"
  return Math.max(1, n);
}

/* ---------------- Rhymes ---------------- */
/** Where the rhyming part of a word starts: its last vowel with primary stress; failing that its last with secondary
 *  stress; failing that its last vowel. −1 when it has no vowel. */
function stressAt(code: string): number {
  let any = -1,
    sec = -1;
  for (let i = code.length - 1; i >= 0; i--) {
    if (!isVowel(code[i])) continue;
    const s = stressOf(code[i]);
    if (s === 1) return i;
    if (s === 2 && sec < 0) sec = i;
    if (any < 0) any = i;
  }
  return sec >= 0 ? sec : any;
}
/** The rhyming part of a word: its sounds from the stressed vowel to the end, stress marks taken off. Two words rhyme
 *  perfectly when these are the same and the words are not. */
export function rhymeKey(code: string): string {
  const i = stressAt(code);
  return i < 0 ? '' : plainAll(code.slice(i));
}
/** The sounds from the second-to-last vowel to the end ('' for a word of one syllable): what a two-syllable rhyme matches. */
function tail2Key(code: string): string {
  let seen = 0;
  for (let i = code.length - 1; i >= 0; i--) if (isVowel(code[i]) && ++seen === 2) return plainAll(code.slice(i));
  return '';
}
const vowelsOf = (key: string): string => [...key].filter(isVowel).join('');
const frameOf = (key: string): string => (key.length > 1 ? '_' + key.slice(1) : '');
/** The family of each consonant: sounds of one family are near to each other (m and n; t, k and d; s, f and v). */
const KIND: Record<string, string> = {};
(
  [
    ['n', 'M N NG'],
    ['p', 'P T K B D G CH JH'],
    ['f', 'F TH S SH HH V DH Z ZH'],
    ['l', 'L R'],
    ['w', 'W Y']
  ] as const
).forEach(([k, list]) => list.split(' ').forEach(c => (KIND[CODE[CONSONANTS.indexOf(c)]] = k)));
/** How near two rhyming parts are: 2 for each sound that is the same in its place and 1 for each consonant of the same
 *  family, counted from both ends when the parts differ in length. */
function nearness(a: string, b: string): number {
  const same = (x: string, y: string): number => (x === y ? 2 : !isVowel(x) && !isVowel(y) && KIND[x] === KIND[y] ? 1 : 0);
  let n = 0;
  if (a.length === b.length) {
    for (let i = 0; i < a.length; i++) n += same(a[i], b[i]);
    return n + 1;
  }
  const m = Math.min(a.length, b.length);
  let i = 0;
  while (i < m && a[i] === b[i]) i++;
  let j = 0;
  while (j < m - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return (i + j) * 2 - Math.abs(a.length - b.length);
}
/** A word that is said with some weight: it has a stressed syllable (so not "a", "the", "'em"). */
const weighty = (code: string): boolean => /[12]/.test(stressPattern(code));
function indexOf(d: Dict): RhymeIndex {
  if (d.index) return d.index;
  const ix: RhymeIndex = { key: new Map(), tail2: new Map(), vowels: new Map(), frame: new Map() },
    put = (m: Map<string, string[]>, k: string, w: string): void => {
      if (!k) return;
      const a = m.get(k);
      if (a) a.push(w);
      else m.set(k, [w]);
    };
  d.words.forEach((code, w) => {
    const k = rhymeKey(code);
    put(ix.key, k, w);
    put(ix.tail2, tail2Key(code), w);
    put(ix.vowels, vowelsOf(k), w);
    put(ix.frame, frameOf(k), w);
  });
  return (d.index = ix);
}
/** Words of one syllable count. */
export interface RhymeGroup {
  syl: number;
  words: string[];
}
/** The rhymes of a word. */
export interface Rhymes {
  word: string;
  known: boolean;
  /** how it is said, its syllable count (an estimate when it is not known) and the stress of each syllable */
  say: string;
  syl: number;
  stress: string;
  /** same sounds from the stressed vowel on. feminine: that part is two syllables or more ("letter", "better") */
  perfect: RhymeGroup[];
  feminine: boolean;
  /** for a word stressed on its last syllable: words whose last two syllables both match ("believe", "relieve") */
  multi: RhymeGroup[];
  /** the same stressed vowel, different consonants after it ("time", "line"); nearest first */
  near: RhymeGroup[];
  /** the same consonants after a different vowel ("time", "home") */
  cons: RhymeGroup[];
}
const alpha = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
function groups(d: Dict, words: string[], cap: number): RhymeGroup[] {
  const by = new Map<number, string[]>();
  words.forEach(w => {
    const n = syllables(d.words.get(w) as string),
      a = by.get(n);
    if (a) a.push(w);
    else by.set(n, [w]);
  });
  // (the words come best first: a group keeps its first cap, then shows them in a b c order)
  return [...by.keys()].sort((a, b) => a - b).map(syl => ({ syl, words: (by.get(syl) as string[]).slice(0, cap).sort(alpha) }));
}
/** The most words shown in one group of near rhymes or consonance. */
export const NEAR_CAP = 60;
/** The rhymes of a word, grouped by syllable count. A word the dictionary does not know has none, and says so. */
export function rhymes(d: Dict, word: string): Rhymes {
  const w = tidy(word).trim(),
    code = w ? lookup(d, w) : null;
  const none: Rhymes = {
    word: w,
    known: false,
    say: '',
    syl: w ? estimateSyllables(w) : 0,
    stress: '',
    perfect: [],
    feminine: false,
    multi: [],
    near: [],
    cons: []
  };
  if (!code) return none;
  const ix = indexOf(d),
    key = rhymeKey(code),
    whole = plainAll(code),
    // a word does not rhyme with itself, nor with a word that sounds exactly the same ("time", "thyme")
    other = (x: string): boolean => x !== w && plainAll(d.words.get(x) as string) !== whole;
  const perfect = (ix.key.get(key) || []).filter(other),
    isPerfect = new Set(perfect),
    feminine = syllables(key) > 1;
  const t2 = tail2Key(code),
    multi = feminine || !t2 ? [] : (ix.tail2.get(t2) || []).filter(other);
  const isMulti = new Set(multi),
    keyOf = (x: string): string => rhymeKey(d.words.get(x) as string),
    // the nearest first: by how many sounds of the rhyming part agree, then the shorter word. tiers: how far below the
    // nearest word the list may reach; it reaches further only while it holds fewer than a dozen words.
    ranked = (list: string[], tiers: number): string[] => {
      const scored = list
        .filter(x => weighty(d.words.get(x) as string))
        .map(x => [x, nearness(key, keyOf(x))] as const)
        .filter(x => x[1] >= key.length - 1)
        .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || alpha(a[0], b[0]));
      if (!scored.length) return [];
      let floor = scored[0][1];
      for (let t = 0; t < tiers && scored.filter(x => x[1] >= floor).length < 12; t++) floor--;
      return scored.filter(x => x[1] >= floor).map(x => x[0]);
    };
  // near rhymes: the same vowels in the rhyming part, and as much else in common with it as the dictionary offers
  const sameVowel = (ix.vowels.get(vowelsOf(key)) || []).filter(x => other(x) && !isPerfect.has(x) && !isMulti.has(x)),
    near = ranked(sameVowel, 2);
  const cons = ranked(
    (ix.frame.get(frameOf(key)) || []).filter(x => other(x) && !isPerfect.has(x)),
    99
  );
  return {
    word: w,
    known: true,
    say: unpack(code),
    syl: syllables(code),
    stress: stressPattern(code),
    perfect: groups(d, perfect.sort(alpha), 400),
    feminine,
    multi: groups(d, multi.sort(alpha), 200),
    near: groups(d, near, NEAR_CAP),
    cons: groups(d, cons, NEAR_CAP)
  };
}
/** Two words rhyme perfectly (false when either is not known). */
export function rhymesWith(d: Dict, a: string, b: string): boolean {
  const x = lookup(d, a),
    y = lookup(d, b);
  return !!x && !!y && tidy(a) !== tidy(b) && rhymeKey(x) === rhymeKey(y);
}

/* ---------------- Meter ---------------- */
/** Small words that are usually said lightly: articles, prepositions, conjunctions, pronouns and helping verbs of one syllable. */
const LIGHT = new Set(
  (
    'a an the and but or nor for so yet of to in on at by from with as than that if is am are was were be been do does did ' +
    'has have had can could shall should will would may might must i me my we us our you your he him his she her it its ' +
    'they them their this these those who whom whose which what when where while there then o oh thee thou thy ye ' +
    'like through up out off till since though some into upon ' +
    "i'm i'll i've i'd you're you'll you've he's she's it's we're we'll we've they're they'll they've that's there's what's 'til 'cause"
  ).split(' ')
);
/** One word of a line: whether the dictionary knows it, its syllables, and for each syllable 'S' (it must be strong: the
 *  main stress of a longer word), 'w' (it must be weak), or 'x' (it can go either way: a word of one syllable, a secondary
 *  stress, a word that is not known); and how each syllable would be said on its own. */
export interface WordScan {
  text: string;
  known: boolean;
  syl: number;
  must: string;
  natural: string;
}
export function scanWord(d: Dict, text: string): WordScan {
  const code = lookup(d, text),
    w = tidy(text);
  if (!code) {
    const n = estimateSyllables(text);
    return { text, known: false, syl: n, must: 'x'.repeat(n), natural: n ? 'S' + 'w'.repeat(n - 1) : '' };
  }
  const st = stressPattern(code);
  if (st.length === 1)
    return { text, known: true, syl: 1, must: 'x', natural: LIGHT.has(w) || LIGHT.has(w.replace(/^'+|'+$/g, '')) ? 'w' : 'S' };
  return {
    text,
    known: true,
    syl: st.length,
    must: [...st].map(s => (s === '1' ? 'S' : s === '0' ? 'w' : 'x')).join(''),
    natural: [...st].map(s => (s === '1' ? 'S' : 'w')).join('')
  };
}
/** The meters a line can be named as: [id, name, the pattern of one foot]. */
export const METERS: [string, string, string][] = [
  ['iambic', 'iambic', 'wS'],
  ['trochaic', 'trochaic', 'Sw'],
  ['anapestic', 'anapestic', 'wwS'],
  ['dactylic', 'dactylic', 'Sww']
];
const FEET = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter'];
/** The pattern of a meter over n syllables, or '' when a line of that length cannot be in it. Iambic lines may end on an
 *  extra weak syllable; trochaic and dactylic lines may drop their last weak ones; an anapestic line may start a syllable short. */
export function meterShape(id: string, n: number): string {
  if (n < 2) return '';
  if (id === 'iambic') return 'wS'.repeat(Math.floor(n / 2)) + (n % 2 ? 'w' : '');
  if (id === 'trochaic') return 'Sw'.repeat(Math.floor(n / 2)) + (n % 2 ? 'S' : '');
  if (id === 'anapestic') return n % 3 === 0 ? 'wwS'.repeat(n / 3) : n % 3 === 2 && n > 2 ? 'wS' + 'wwS'.repeat((n - 2) / 3) : '';
  if (id === 'dactylic') return n < 3 ? '' : 'Sww'.repeat(Math.floor(n / 3)) + ['', 'S', 'Sw'][n % 3];
  return '';
}
/** How much of a line must fall as its words are naturally said before the line is named as a meter. */
export const METER_AGREE = 0.6;
/** One line of lyrics, scanned. */
export interface LineScan {
  text: string;
  words: WordScan[];
  syl: number;
  /** a syllable count that rests on a guess: some word is not in the dictionary */
  est: boolean;
  /** each syllable strong 'S' or weak 'w': as the meter has it when the line fits one, otherwise as the words are said */
  marks: string;
  /** the meter the line fits ('' none) and its name with the number of feet ("iambic pentameter") */
  meter: string;
  name: string;
  /** the last word, for the rhyme scheme */
  end: string;
}
/** A word of a lyric line: letters, with apostrophes inside it or at either end ("don't", "runnin'", "'til"). */
export const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*['’]?|['’][A-Za-z]+/g;
/** A small word that is usually said lightly (the, of, and, I). */
export const isLight = (word: string): boolean => LIGHT.has(tidy(word)) || LIGHT.has(tidy(word).replace(/^'+|'+$/g, ''));
/** The stressed vowel of a pronunciation, and its first sound when that is a consonant, stress marks taken off: what
 *  assonance and alliteration are heard by. */
export function soundsOf(code: string): { vowel: string; first: string } {
  const i = stressAt(code);
  return { vowel: i < 0 ? '' : plain(code[i]), first: code && !isVowel(code[0]) ? code[0] : '' };
}
/** A line of lyrics scanned: its words, its syllable count, its stresses, and the meter it fits if it fits one.
 *  A line fits a meter when no longer word's own stress goes against it, at most one of its one-syllable words that carry
 *  meaning falls on a weak place (two in a line of more than eight syllables), and at least six in ten of its syllables
 *  fall as the words are naturally said. Small words (the, of, and, I) go either way. When more than one meter fits, the
 *  one with the fewest words against it wins, then the one nearest the natural reading. */
export function scanLine(d: Dict, text: string): LineScan {
  const words = (text.match(WORD) || []).map(t => scanWord(d, t)),
    must = words.map(w => w.must).join(''),
    natural = words.map(w => w.natural).join(''),
    n = must.length;
  let best = '',
    bestShape = '',
    bestScore = -9;
  if (n >= 4)
    METERS.forEach(([id]) => {
      const shape = meterShape(id, n);
      if (!shape) return;
      let agree = 0,
        against = 0;
      for (let i = 0; i < n; i++) {
        if (must[i] !== 'x' && must[i] !== shape[i]) return;
        if (natural[i] === shape[i]) agree++;
        else if (natural[i] === 'S') against++;
      }
      const score = agree / n - against;
      if (against <= (n > 8 ? 2 : 1) && agree / n >= METER_AGREE && score > bestScore) {
        best = id;
        bestShape = shape;
        bestScore = score;
      }
    });
  const feet = [...bestShape].filter(c => c === 'S').length;
  return {
    text,
    words,
    syl: n,
    est: words.some(w => !w.known),
    marks: best ? bestShape : natural,
    meter: best,
    name: best ? `${best} ${FEET[feet] || feet + ' feet'}` : '',
    end: words.length ? tidy(words[words.length - 1].text).replace(/^'+|'+$/g, '') : ''
  };
}
/** A verse, checked: its lines with their rhyme letters and the lines that stand out. */
export interface VerseScan {
  lines: (LineScan & { letter: string; oddCount: boolean; oddStress: boolean })[];
  /** the rhyme scheme ("ABAB"), the usual syllable count, and what the verse as a whole is ("Common meter (8-6-8-6)") */
  scheme: string;
  usual: number;
  name: string;
}
/** The value that comes up most (the first of them on a tie). */
function mode<X>(list: X[]): X | undefined {
  const n = new Map<X, number>();
  let best: X | undefined,
    top = 0;
  list.forEach(x => {
    const c = (n.get(x) || 0) + 1;
    n.set(x, c);
    if (c > top) {
      top = c;
      best = x;
    }
  });
  return best;
}
/** The rhyme scheme of a run of last words: the same letter for words that rhyme perfectly or are the same word. A word the
 *  dictionary does not know is matched by its spelling from its last vowel on. */
export function scheme(d: Dict, ends: string[]): string[] {
  const keys: string[] = [];
  return ends.map(w => {
    if (!w) return '';
    const code = lookup(d, w),
      sp = /[aeiouy]+[^aeiouy]*$/.exec(w.replace(/[^a-z]/g, '')),
      key = code ? rhymeKey(code) : '?' + (sp ? sp[0] : w);
    let i = keys.indexOf(key);
    if (i < 0) i = keys.push(key) - 1;
    return i < 26 ? String.fromCharCode(65 + i) : '?';
  });
}
/** The lines of a verse checked against each other. A line's count stands out when it differs from the usual one; a verse
 *  whose lines alternate between two counts (as 8-6-8-6 does) is taken as it is. A line's stress stands out when most of
 *  the verse is in one meter and the line is not. */
export function scanVerse(d: Dict, texts: string[]): VerseScan {
  const ls = texts.map(t => scanLine(d, t)),
    counts = ls.map(l => l.syl),
    letters = scheme(
      d,
      ls.map(l => l.end)
    );
  const usual = mode(counts) || 0,
    even = counts.filter((_, i) => i % 2 === 0),
    odd = counts.filter((_, i) => i % 2 === 1),
    alternates = ls.length >= 4 && new Set(even).size === 1 && new Set(odd).size === 1;
  const metered = ls.filter(l => l.meter),
    main = metered.length * 2 >= ls.length && ls.length > 1 ? mode(metered.map(l => l.meter)) || '' : '',
    mainOn = main && metered.filter(l => l.meter === main).length * 2 >= ls.length ? main : '';
  const common =
    alternates &&
    ls.length % 2 === 0 &&
    even[0] === 8 &&
    odd[0] === 6 &&
    ls.every(l => l.meter === 'iambic' || !l.meter) &&
    mainOn === 'iambic';
  return {
    lines: ls.map((l, i) => ({
      ...l,
      letter: letters[i],
      oddCount: !alternates && ls.length > 1 && l.syl !== usual,
      oddStress: !!mainOn && l.meter !== mainOn
    })),
    scheme: letters.join(''),
    usual,
    name: common
      ? 'Common meter (8-6-8-6, iambic)'
      : alternates && even[0] !== odd[0]
        ? `Alternating ${even[0]} and ${odd[0]} syllables` + (mainOn ? `, ${mainOn}` : '')
        : mainOn
          ? ls.every(l => l.meter === mainOn)
            ? mainOn.charAt(0).toUpperCase() + mainOn.slice(1)
            : `Mostly ${mainOn}`
          : ''
  };
}
/** A lyric draft cut into verses at its blank lines; each verse the lines it holds (blank ones left out). */
export function verses(text: string): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  text.split(/\r?\n/).forEach(line => {
    if (line.trim()) cur.push(line.trim());
    else if (cur.length) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

/* ---------------- Titles ---------------- */
/** The word lists the title prompts draw on. They are this app's own: plain words, not titles. */
const THINGS =
  'kettle lantern suitcase radio ladder staircase window envelope compass matchbook raincoat pocketknife doorbell ' +
  'typewriter harmonica bicycle anchor candle mirror postcard telephone umbrella blanket hammer teacup streetlight ' +
  'scarecrow ferry freight train weathervane porch swing jukebox ashtray bootlace thermos tin roof cello payphone';
const PLACES =
  'the laundromat|the county line|the back porch|the overpass|the river mouth|the last platform|the parking garage|the corner store|' +
  'the grain elevator|the fire escape|the long hallway|the ferry dock|the empty ballroom|the gravel road|the motel pool|' +
  'the rooftop|the bus depot|the orchard|the lighthouse|the borrowed kitchen|the back row|the tide flats|the water tower|the night market';
const TIMES =
  'at midnight|at first light|at closing time|at low tide|in the second winter|at a quarter past four|at harvest|' +
  'in the last week of August|on a Sunday evening|in the hour before rain|at daybreak|at the end of the shift|in the thaw|' +
  'on the longest night|at noon in July|on the morning after';
const COMMANDS =
  'bury|borrow|fold|unplug|forgive|mail|pawn|carry|paint|bless|count|leave|keep|wake|drown|forget|lock|name|sell|sing to|wait for|save';
const DID = 'painted|borrowed|buried|taught|lit|stole|mended|forgot|folded|carried|woke|hid|named|sold|drowned|left';
const DOES =
  'confesses|remembers|forgets|waits|hums|keeps score|lies|apologizes|sleeps late|runs away|tells the truth|prays|dances|listens';
const CONTRA =
  'quiet thunder|frozen fire|a loud silence|bright shadow|a gentle wreck|slow lightning|the cold sun|an honest lie|heavy feathers|' +
  'dry rain|a crowded solitude|the soft hammer|a patient hurry|sweet vinegar|the tender storm|a small forever|dark noon|the near horizon';
const list = (s: string, sep: string | RegExp = '|'): string[] => s.split(sep);
// (two-word things are written with their space, so the list is cut where a known thing ends)
const THING_LIST = THINGS.replace(/freight train|porch swing|tin roof/g, m => m.replace(' ', '_'))
  .split(' ')
  .map(w => w.replace('_', ' '));
/** The shapes a title prompt can take: [id, name, what it is]. */
export const TITLE_SHAPES: [string, string, string][] = [
  ['thing', 'A thing that does something', 'An ordinary object with a verb it has no business having.'],
  ['place', 'A place and a time', 'Where and when: the listener is standing there before the first line.'],
  ['command', 'A command', 'Tell someone to do something. A title that gives an order is easy to sing.'],
  ['question', 'A question', 'A question the song then has to answer, or refuse to.'],
  ['contra', 'A contradiction', 'Two words that pull against each other. The song explains how both are true.']
];
const JOINS = new Set('of and or but as to for'.split(' ')),
  ARTICLES = new Set('the a an my your his her our their'.split(' '));
const SMALL = new Set('a an the and but or of to in on at by for from with as'.split(' '));
/** A phrase in title case: small words stay small unless they come first or last. */
export function titleCase(s: string): string {
  const ws = s.trim().split(/\s+/);
  return ws
    .map((w, i) => (i > 0 && i < ws.length - 1 && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
/** Title ideas of one shape, made from the word lists. rnd: a number from 0 up to 1 each time it is asked (so a test can fix it). */
export function titleIdeas(shape: string, rnd: () => number, n = 6): string[] {
  const pick = (a: string[]): string => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))],
    out: string[] = [];
  for (let tries = 0; out.length < n && tries < n * 8; tries++) {
    const thing = pick(THING_LIST),
      t =
        shape === 'place'
          ? `${pick(list(PLACES))} ${pick(list(TIMES))}`
          : shape === 'command'
            ? `${pick(list(COMMANDS))} the ${thing}`
            : shape === 'question'
              ? `who ${pick(list(DID))} the ${thing}?`
              : shape === 'contra'
                ? pick(list(CONTRA))
                : `the ${thing} ${pick(list(DOES))}` + (rnd() < 0.4 ? ` ${pick(list(TIMES))}` : '');
    const title = titleCase(t);
    if (!out.includes(title)) out.push(title);
  }
  return out;
}
/** Phrases of a lyric draft that could be its title: a line that comes more than once (a hook) first, then short whole
 *  lines, then the last words of the other lines. Each is the writer's own words. */
export function titlePhrases(text: string, max = 12): string[] {
  const lines = text
      .split(/\r?\n/)
      .map(l => l.trim().replace(/[.,;:!?…"“”()]+$/g, ''))
      .filter(Boolean),
    seen = new Map<string, number>(),
    out: string[] = [],
    add = (p: string): void => {
      const t = titleCase(p.replace(/^["“(]+/, ''));
      if (t.length >= 3 && t.length <= 60 && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t);
    };
  lines.forEach(l => seen.set(l.toLowerCase(), (seen.get(l.toLowerCase()) || 0) + 1));
  lines.filter(l => (seen.get(l.toLowerCase()) || 0) > 1).forEach(add);
  lines.filter(l => l.split(/\s+/).length <= 4).forEach(add);
  lines.forEach(l => {
    const ws = l.split(/\s+/);
    if (ws.length <= 4) return;
    // the end of the line: its last three words, reaching back over a joining word (of, and) to the thing it joins
    let from = ws.length - 3;
    while (from > 0 && JOINS.has(ws[from].toLowerCase())) from--;
    if (from > 0 && ARTICLES.has(ws[from - 1].toLowerCase())) from--;
    add(ws.slice(from).join(' '));
  });
  return out.slice(0, max);
}

/* ---------------- The page ---------------- */
/** What the Notebook holds for this visit besides the saved settings: the songs (kept under their own key), the dictionary
 *  and how its loading stands, the title prompts on show and their shape, and the title typed but not yet added. */
export interface NbSession {
  book: Book;
  dict: Dict | null;
  load: 'idle' | 'loading' | 'ready' | 'failed';
  shape: string;
  ideas: string[];
  typed: string;
}
export const newNb = (): NbSession => ({ book: newBook(), dict: null, load: 'idle', shape: 'thing', ideas: [], typed: '' });
/** The song being worked on. */
export const songOf = (S: AppState, M: NbSession): Song => songAt(M.book, S.nb.cur);
const SYL = (n: number): string => (n === 1 ? '1 syllable' : `${n} syllables`);
/** The most words one list shows before "and so many more". */
export const SHOW_CAP = 90;
const rhymeLists = (title: string, note: string, gs: RhymeGroup[], kept: Set<string>): NbRhymeList | null =>
  gs.length
    ? {
        title,
        note,
        groups: gs.map(g => ({
          label: SYL(g.syl),
          words: g.words.slice(0, SHOW_CAP).map(w => ({ w, kept: kept.has(w) })),
          more: Math.max(0, g.words.length - SHOW_CAP)
        }))
      }
    : null;
const MARK = (m: string): string => (m === 'S' ? '/' : '·');
/** Everything the Notebook's three tools show, and the songs to choose from. tools: the tools are on show (the Board's
 *  Tools tab) when full is set; when they are not, their lists are not worked out. */
export function view(S: AppState, M: NbSession, full = true): NotebookProps {
  const N = S.nb,
    d = M.dict,
    draft = songOf(S, M),
    names = sectionNames(draft),
    // the sections that have words of their own, for the meter check
    secs = draft.sections
      .map((x, i) => ({ title: names[i], lines: x.rep ? [] : x.lines.filter(l => !blank(l)).map(l => l.t) }))
      .filter(x => x.lines.length),
    cur = Math.min(M.book.songs.length - 1, Math.max(0, N.cur)),
    kept = new Set(draft.rhymes),
    tools: ChipItem[] = NB_TOOLS.map(([value, label]) => ({ value, label, on: N.tool === value }));
  const base = {
    active: true,
    tools,
    tool: N.tool,
    load: M.load,
    songs: { value: String(cur), options: M.book.songs.map((x, i): Opt => [String(i), x.name.trim() || 'No name']) },
    songName: draft.name,
    canDelete: M.book.songs.length > 1
  };
  // the rhyme bank
  const r = d && full && N.word.trim() ? rhymes(d, N.word) : null,
    lists: NbRhymeList[] = [];
  if (r && r.known) {
    const add = (x: NbRhymeList | null): void => {
      if (x) lists.push(x);
    };
    add(
      rhymeLists(
        r.feminine ? 'Perfect rhymes (two syllables or more: feminine rhymes)' : 'Perfect rhymes',
        'The same sounds from the stressed vowel to the end.',
        r.perfect,
        kept
      )
    );
    add(rhymeLists('Two-syllable rhymes', 'Richer than a plain rhyme: the syllable before the stress matches too.', r.multi, kept));
    add(
      rhymeLists(
        'Near rhymes',
        'The same stressed vowel with different consonants after it. The nearest are offered: m for n, t for k.',
        r.near,
        kept
      )
    );
    add(rhymeLists('Consonance', 'The same closing consonants after a different vowel.', r.cons, kept));
  }
  // the meter check
  const vs = d && full && N.tool === 'meter' ? secs.map(v => scanVerse(d, v.lines)) : [];
  const line = (l: VerseScan['lines'][number]): NbLineView => ({
    words: l.words.map((w, i) => {
      const at = l.words.slice(0, i).reduce((a, x) => a + x.syl, 0);
      return { text: w.text, marks: [...l.marks.slice(at, at + w.syl)].map(MARK).join(' '), known: w.known };
    }),
    syl: l.syl,
    est: l.est,
    meter: l.name,
    letter: l.letter,
    oddCount: l.oddCount,
    oddStress: l.oddStress,
    end: l.end
  });
  return {
    ...base,
    rhyme: {
      word: N.word,
      known: !!r && r.known,
      asked: !!N.word.trim(),
      say:
        r && r.known
          ? `${r.say} · ${SYL(r.syl)} · stress ${[...r.stress].map(s => (s === '1' ? '/' : s === '2' ? '\\' : '·')).join(' ')}`
          : '',
      guess: r && !r.known ? `Not in the dictionary. About ${SYL(r.syl)}, by the spelling.` : '',
      lists,
      none: !!r && r.known && !lists.length,
      noPerfect: !!r && r.known && !r.perfect.length && !!lists.length,
      kept: draft.rhymes.slice()
    },
    meter: {
      text: full ? lyricText(draft) : '',
      verses: vs.map((v, i) => ({ title: secs[i].title, name: v.name, scheme: v.scheme, lines: v.lines.map(line) })),
      unknown: [...new Set(vs.flatMap(v => v.lines.flatMap(l => l.words.filter(w => !w.known).map(w => tidy(w.text)))))]
    },
    titles: {
      list: N.titles.map((t, i) => ({ i: String(i), t: t.t, star: t.star, note: t.note })),
      typed: M.typed,
      shape: { value: M.shape, options: TITLE_SHAPES.map(([v, l]): Opt => [v, l]) },
      shapeNote: (TITLE_SHAPES.find(x => x[0] === M.shape) || TITLE_SHAPES[0])[2],
      ideas: M.ideas,
      phrases: full ? titlePhrases(wordsText(draft)) : [],
      rhymes: draft.rhymes.map(titleCase)
    }
  };
}
