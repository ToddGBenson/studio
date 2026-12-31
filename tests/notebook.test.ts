/* The Songwriter's Notebook: the packed dictionary, rhymes, the meter of lines, titles, and what the page shows.
   The words are the real ones the site ships (made by tools/words.ts), so these tests also check that data. */
import { describe, it, expect, beforeAll } from 'vitest';
import { wordData } from '../tools/words';
import * as NB from '../src/notebook';
import { clone, DEF, cleanNotebook, NB_MAX, type AppState } from '../src/state';
import * as SG from '../src/songs';

let D: NB.Dict, DATA: ReturnType<typeof wordData>;
beforeAll(() => {
  DATA = wordData();
  D = NB.parseDict(DATA.text);
}, 60_000);
const all = (gs: NB.RhymeGroup[]): string[] => gs.flatMap(g => g.words);
const say = (w: string): string => NB.unpack(NB.lookup(D, w) as string);

describe('the word data the site ships', () => {
  it('is small enough, holds ordinary words, and leaves out surnames and abbreviations', () => {
    expect(DATA.text.length).toBeLessThan(1_500_000);
    expect(DATA.kept).toBeGreaterThan(40_000);
    expect(DATA.kept).toBe(D.words.size);
    ['time', 'rhyme', 'guitar', 'melody', 'river', "don't", "i'm", "'til", 'a', 'i', 'sunday', 'memphis', 'mississippi'].forEach(w =>
      expect(D.words.has(w), w).toBe(true)
    );
    ['aaberg', 'zywicki', 'abc', "river's"].forEach(w => expect(D.words.has(w), w).toBe(false));
  });
  it('every word is lower case and every sound unpacks; a JSON string holds the text as it is', () => {
    let bad = 0;
    D.words.forEach((code, w) => {
      if (!/^[a-z']+$/.test(w) || !code || [...code].some(ch => !NB.CODE.includes(ch)) || NB.pack(NB.unpack(code)) !== code) bad++;
    });
    expect(bad).toBe(0);
    expect(NB.CODE.length).toBeGreaterThanOrEqual(NB.CONSONANTS.length + NB.VOWELS.length * 3);
    expect(new Set(NB.CODE).size).toBe(NB.CODE.length);
    expect(/["\\\n\t`$]/.test(NB.CODE.replace('$', ''))).toBe(false);
  });
  it('packing: one character to a sound, stress kept; a sound that is not known is refused', () => {
    expect(NB.pack('G IH0 T AA1 R')!.length).toBe(5);
    expect(NB.unpack(NB.pack('M EH1 L AH0 D IY0')!)).toBe('M EH1 L AH0 D IY0');
    expect(NB.pack('G QQ1 T')).toBeNull();
    expect(NB.pack('G IH T')).toBeNull();
    expect(NB.pack('G1 IH0')).toBeNull();
  });
});

describe('syllables and stress', () => {
  it('known words: guitar is weak-strong, melody strong-weak-weak', () => {
    expect(say('guitar')).toBe('G IH0 T AA1 R');
    expect(NB.stressPattern(NB.lookup(D, 'guitar')!)).toBe('01');
    expect(NB.stressPattern(NB.lookup(D, 'melody')!)).toBe('100');
    expect(NB.syllables(NB.lookup(D, 'melody')!)).toBe(3);
    expect(NB.stressPattern(NB.lookup(D, 'understand')!)).toBe('201');
    expect(NB.syllables(NB.lookup(D, 'fire')!)).toBe(2);
    expect(NB.syllables(NB.lookup(D, 'strength')!)).toBe(1);
  });
  it('looks up what a lyric writes: capitals, curly apostrophes, possessives, clipped -in’', () => {
    expect(NB.lookup(D, 'Guitar')).toBe(NB.lookup(D, 'guitar'));
    expect(NB.lookup(D, 'don’t')).toBe(NB.lookup(D, "don't"));
    expect(say("river's")).toBe(say('river') + ' Z');
    expect(say("heart's")).toBe(say('heart') + ' S');
    expect(say("rose's")).toBe(say('rose') + ' IH0 Z');
    expect(say("runnin'")).toBe('R AH1 N IH0 N');
    expect(say('Twas')).toBe(say("'twas"));
    expect(NB.lookup(D, 'blorfin')).toBeNull();
    expect(NB.lookup(D, '')).toBeNull();
  });
  it('a word that is not known gets an estimate from its spelling', () => {
    (
      [
        ['stone', 1],
        ['table', 2],
        ['walked', 1],
        ['wanted', 2],
        ['gribbled', 2],
        ['called', 1],
        ['boxes', 2],
        ['stones', 1],
        ['blorfin', 2],
        ['zzyzx', 1],
        ['beautiful', 3],
        ['', 0]
      ] as const
    ).forEach(([w, n]) => expect(NB.estimateSyllables(w), w).toBe(n));
  });
});

describe('the rhyme bank', () => {
  it('perfect rhymes of "time" include rhyme, climb and sublime, grouped by syllable count, and not time itself', () => {
    const r = NB.rhymes(D, 'time');
    expect(r.known).toBe(true);
    expect([r.syl, r.stress, r.feminine]).toEqual([1, '1', false]);
    const p = all(r.perfect);
    ['rhyme', 'climb', 'chime', 'crime', 'sublime'].forEach(w => expect(p, w).toContain(w));
    expect(p).not.toContain('time');
    // a word that sounds the same is not a rhyme
    expect(all(NB.rhymes(D, 'night').perfect)).toContain('light');
    expect(all(NB.rhymes(D, 'night').perfect)).not.toContain('knight');
    expect(r.perfect.map(g => g.syl)).toEqual([...r.perfect.map(g => g.syl)].sort((a, b) => a - b));
    expect(r.perfect.find(g => g.syl === 1)!.words).toContain('rhyme');
    expect(r.perfect.find(g => g.syl === 2)!.words).toContain('sublime');
    r.perfect.forEach(g => {
      expect(g.words).toEqual([...g.words].sort());
      g.words.forEach(w => expect(NB.syllables(D.words.get(w)!)).toBe(g.syl));
    });
  });
  it('"orange" and "month" have no perfect rhyme, and say so with near rhymes or consonance instead', () => {
    const o = NB.rhymes(D, 'orange'),
      m = NB.rhymes(D, 'month');
    expect(all(o.perfect).length).toBeLessThan(2);
    expect(all(m.perfect)).toEqual([]);
    expect(all(o.near).length).toBeGreaterThan(0);
    expect(all(m.cons)).toContain('tenth');
  });
  it('near rhymes keep the stressed vowel and change the consonants after it, the nearest families first', () => {
    const r = NB.rhymes(D, 'time'),
      n = all(r.near);
    ['line', 'mine', 'sign', 'design'].forEach(w => expect(n, w).toContain(w));
    // not perfect rhymes again, and no word with another vowel
    all(r.perfect).forEach(w => expect(n).not.toContain(w));
    n.forEach(w => expect(NB.unpack(NB.rhymeKey(D.words.get(w)!)).startsWith('AY'), w).toBe(true));
    // m is nearer to n than to t: with plenty of n words, "tight" is not offered
    expect(n).not.toContain('tight');
    const l = all(NB.rhymes(D, 'love').near);
    ['enough', 'rough', 'does'].forEach(w => expect(l, w).toContain(w));
    // little words with no stress are not offered as rhymes
    ['a', 'the', "'em"].forEach(w => expect(l).not.toContain(w));
    r.near.forEach(g => expect(g.words.length).toBeLessThanOrEqual(NB.NEAR_CAP));
  });
  it('consonance keeps the closing consonants and changes the vowel', () => {
    const c = all(NB.rhymes(D, 'heart').cons);
    ['court', 'port', 'short'].forEach(w => expect(c, w).toContain(w));
    expect(c).not.toContain('part');
  });
  it('feminine rhymes: a word stressed before its last syllable rhymes on two syllables or more', () => {
    const r = NB.rhymes(D, 'letter');
    expect(r.feminine).toBe(true);
    ['better', 'sweater', 'forgetter'].filter(w => D.words.has(w)).forEach(w => expect(all(r.perfect), w).toContain(w));
    expect(all(r.perfect)).toContain('better');
    expect(all(r.perfect)).not.toContain('her');
    expect(r.multi).toEqual([]);
    const m = NB.rhymes(D, 'melody');
    expect(m.feminine).toBe(true);
    expect(all(m.cons)).toContain('malady');
  });
  it('two-syllable rhymes: for a word stressed on its last syllable, the words that also match the syllable before', () => {
    const r = NB.rhymes(D, 'believe');
    expect(r.feminine).toBe(false);
    expect(all(r.multi)).toContain('relieve');
    expect(all(r.multi)).not.toContain('leave');
    expect(all(r.perfect)).toContain('leave');
    expect(all(r.perfect)).toContain('relieve');
  });
  it('a word that is not known has no rhymes and an estimated count; rhymesWith answers for pairs', () => {
    const r = NB.rhymes(D, 'Blorfin');
    expect([r.known, r.word, r.syl, all(r.perfect).length + all(r.near).length]).toEqual([false, 'blorfin', 2, 0]);
    expect(NB.rhymes(D, '  ').syl).toBe(0);
    expect(NB.rhymesWith(D, 'time', 'Rhyme')).toBe(true);
    expect(NB.rhymesWith(D, 'time', 'line')).toBe(false);
    expect(NB.rhymesWith(D, 'time', 'time')).toBe(false);
    expect(NB.rhymesWith(D, 'time', 'blorfin')).toBe(false);
  });
});

describe('the meter check', () => {
  const line = (t: string) => NB.scanLine(D, t);
  it('counts syllables and names a known iambic line', () => {
    const l = line('Shall I compare thee to a summer’s day?');
    expect(l.syl).toBe(10);
    expect(l.est).toBe(false);
    expect([l.meter, l.name, l.marks]).toEqual(['iambic', 'iambic pentameter', 'wSwSwSwSwS']);
    expect(l.end).toBe('day');
    expect(l.words.map(w => w.syl)).toEqual([1, 1, 2, 1, 1, 1, 2, 1]);
  });
  it('names the four meters, with the number of feet', () => {
    expect(line('I once was lost but now am found').name).toBe('iambic tetrameter');
    expect(line('Was blind but now I see').name).toBe('iambic trimeter');
    expect(line('Tiger tiger burning bright').name).toBe('trochaic tetrameter');
    expect(line('Not a creature was stirring not even a mouse').name).toBe('anapestic tetrameter');
    expect(line('Picture yourself in a boat on a river').name).toBe('dactylic tetrameter');
  });
  it('a longer word’s own stress is never bent to fit: a line that fights every meter is given none, and its natural stresses', () => {
    const l = line('Guitar melody alone happening');
    expect(l.meter).toBe('');
    expect(l.name).toBe('');
    expect(l.marks).toBe('wS' + 'Sww' + 'wS' + 'Sww');
    expect(line('Hello').meter).toBe('');
    expect(line('').syl).toBe(0);
  });
  it('the shapes of the meters over a line of n syllables', () => {
    expect(NB.meterShape('iambic', 10)).toBe('wSwSwSwSwS');
    expect(NB.meterShape('iambic', 7)).toBe('wSwSwSw');
    expect(NB.meterShape('trochaic', 7)).toBe('SwSwSwS');
    expect(NB.meterShape('anapestic', 12)).toBe('wwSwwSwwSwwS');
    expect(NB.meterShape('anapestic', 11)).toBe('wSwwSwwSwwS');
    expect(NB.meterShape('anapestic', 10)).toBe('');
    expect(NB.meterShape('dactylic', 11)).toBe('SwwSwwSwwSw');
    expect(NB.meterShape('dactylic', 2)).toBe('');
    expect(NB.meterShape('nope', 8)).toBe('');
  });
  it('a word that is not known is marked, counted by its spelling, and the count says it is an estimate', () => {
    const l = line('The blorfin gribbled on the stair');
    expect(l.est).toBe(true);
    expect(l.syl).toBe(8);
    expect(l.words.map(w => w.known)).toEqual([true, false, false, true, true, true]);
  });
  it('a verse in common meter: 8-6-8-6, iambic, rhymed ABAB; nothing is flagged', () => {
    const v = NB.scanVerse(D, [
      'I once was lost but now am found',
      'Was blind but now I see',
      'The morning broke without a sound',
      'And set the river free'
    ]);
    expect(v.lines.map(l => l.syl)).toEqual([8, 6, 8, 6]);
    expect(v.scheme).toBe('ABAB');
    expect(v.name).toBe('Common meter (8-6-8-6, iambic)');
    expect(v.lines.some(l => l.oddCount || l.oddStress)).toBe(false);
  });
  it('a line that differs from the rest of its verse is flagged: by its count, or by its stress', () => {
    const v = NB.scanVerse(D, [
      'The moon was low above the hill',
      'The river ran beside the mill',
      'I walked alone, I walk there still',
      'And nobody remembers'
    ]);
    expect(v.scheme).toBe('AAAB');
    expect(v.usual).toBe(8);
    expect(v.lines.map(l => l.oddCount)).toEqual([false, false, false, true]);
    expect(v.name).toBe('Iambic');
    const s = NB.scanVerse(D, ['The moon was low above the hill', 'The river ran beside the mill', 'Tiger tiger burning very']);
    expect(s.lines.map(l => l.syl)).toEqual([8, 8, 8]);
    expect(s.lines.map(l => l.oddStress)).toEqual([false, false, true]);
    expect(s.lines.map(l => l.oddCount)).toEqual([false, false, false]);
    expect(s.name).toBe('Mostly iambic');
    // one line alone has nothing to differ from
    expect(NB.scanVerse(D, ['Hello there']).lines[0].oddCount).toBe(false);
  });
  it('the rhyme scheme letters end words that rhyme perfectly; the same word again takes its letter; unknown words go by spelling', () => {
    expect(NB.scheme(D, ['time', 'day', 'rhyme', 'away', 'time']).join('')).toBe('ABABA');
    expect(NB.scheme(D, ['time', 'line']).join('')).toBe('AB');
    expect(NB.scheme(D, ['blorfin', 'snorfin', 'time', '']).join('')).toBe('AAB');
  });
  it('a draft is cut into verses at its blank lines', () => {
    expect(NB.verses('one\n two \n\n\nthree\r\n\r\nfour\n')).toEqual([['one', 'two'], ['three'], ['four']]);
    expect(NB.verses(' \n ')).toEqual([]);
  });
});

describe('the title bank', () => {
  const rnd = (seed = 1) => {
    let k = seed;
    return () => (k = (k * 16807) % 2147483647) / 2147483647;
  };
  it('every shape gives distinct prompts in title case, the same ones for the same dice', () => {
    NB.TITLE_SHAPES.forEach(([id]) => {
      const a = NB.titleIdeas(id, rnd(7)),
        b = NB.titleIdeas(id, rnd(7));
      expect(a.length, id).toBe(6);
      expect(new Set(a).size).toBe(6);
      expect(a).toEqual(b);
      a.forEach(t => {
        expect(/^[A-Z]/.test(t), t).toBe(true);
        expect(t.length).toBeLessThanOrEqual(NB_MAX.title);
      });
    });
    expect(NB.titleIdeas('question', rnd()).every(t => /^Who .*\?$/.test(t))).toBe(true);
    expect(NB.titleIdeas('place', rnd()).every(t => / (at|in|on) /.test(t))).toBe(true);
    // dice that always land the same way still end
    expect(NB.titleIdeas('contra', () => 0).length).toBe(1);
    expect(NB.titleIdeas('thing', () => 0.999999).length).toBeGreaterThan(0);
  });
  it('title case leaves small words small inside a title', () => {
    expect(NB.titleCase('the name of the town')).toBe('The Name of the Town');
    expect(NB.titleCase('wait for')).toBe('Wait For');
  });
  it('titles from the lyrics: the line that comes back first, then short lines, then the ends of lines; all the writer’s own words', () => {
    const text =
      'I left my coat at the county line\nHold on\nThe river took the rest of mine\nHold on\nAnd nobody remembers the name of the town';
    expect(NB.titlePhrases(text)).toEqual(['Hold On', 'The County Line', 'The Rest of Mine', 'The Name of the Town']);
    expect(NB.titlePhrases('')).toEqual([]);
    expect(NB.titlePhrases(Array.from({ length: 40 }, (_, i) => 'line number ' + i).join('\n')).length).toBe(12);
  });
});

describe('what the Notebook shows', () => {
  const st = (over: Partial<AppState['nb']> = {}): AppState => {
    const S = clone(DEF);
    S.view = 'notebook';
    Object.assign(S.nb, over);
    return S;
  };
  const ready = (): NB.NbSession => ({ ...NB.newNb(), dict: D, load: 'ready' });
  it('before the dictionary has loaded: the tools and the song, no lists, and it says it is loading', () => {
    const v = NB.view(st({ word: 'time' }), NB.newNb());
    expect(v.load).toBe('idle');
    expect(v.tools.map(t => [t.label, t.on])).toEqual([
      ['Rhyme bank', true],
      ['Meter check', false],
      ['Title bank', false]
    ]);
    expect(v.rhyme.lists).toEqual([]);
    expect(v.rhyme.asked).toBe(true);
    expect(v.songs.options).toEqual([['0', 'Song 1']]);
    expect(v.canDelete).toBe(false);
  });
  it('the rhyme bank: the lists that have words, each word marked when the song keeps it', () => {
    const S = st({ word: 'Time' }),
      M = ready();
    M.book.songs[0].rhymes = ['rhyme', 'stone'];
    const v = NB.view(S, M);
    expect(v.rhyme.known).toBe(true);
    expect(v.rhyme.say).toContain('T AY1 M');
    expect(v.rhyme.say).toContain('1 syllable');
    expect(v.rhyme.lists.map(l => l.title)).toEqual(['Perfect rhymes', 'Near rhymes', 'Consonance']);
    const words = v.rhyme.lists[0].groups.flatMap(g => g.words);
    expect(words.filter(w => w.kept).map(w => w.w)).toEqual(['rhyme']);
    expect(v.rhyme.kept).toEqual(['rhyme', 'stone']);
    expect(v.rhyme.lists[0].groups[0].label).toBe('1 syllable');
    v.rhyme.lists.forEach(l => l.groups.forEach(g => expect(g.words.length).toBeLessThanOrEqual(NB.SHOW_CAP)));
    // a feminine rhyme says what it is; an unknown word says so; a word with nothing says so
    expect(NB.view(st({ word: 'letter' }), ready()).rhyme.lists[0].title).toContain('feminine');
    const u = NB.view(st({ word: 'blorfin' }), ready());
    expect([u.rhyme.known, u.rhyme.lists.length]).toEqual([false, 0]);
    expect(u.rhyme.guess).toContain('About 2 syllables');
    expect(NB.view(st({ word: '' }), ready()).rhyme.asked).toBe(false);
    expect(NB.view(st({ word: 'orange' }), ready()).rhyme.noPerfect).toBe(true);
    expect(v.rhyme.noPerfect).toBe(false);
  });
  it('the meter check: each line’s words with a mark for every syllable, its count, letter and meter; unknown words listed', () => {
    const S = st({ tool: 'meter' }),
      M = ready();
    SG.applyText(M.book.songs[0], 'The moon was low above the hill\nThe blorfin ran beside the mill\n\nChorus\nHello');
    const v = NB.view(S, M);
    // the text box holds the whole lyric, a heading over each section; the scan is of the sections' lines
    expect(v.meter.text).toBe('[Verse 1]\nThe moon was low above the hill\nThe blorfin ran beside the mill\n\n[Chorus]\nHello');
    expect(v.meter.verses.map(x => x.title)).toEqual(['Verse 1', 'Chorus']);
    // with the tools out of sight (any view but the Board) nothing of them is worked out
    const off = NB.view(S, M, false);
    expect([off.meter.verses, off.meter.text, off.titles.phrases, off.songName]).toEqual([[], '', [], 'Song 1']);
    const l = v.meter.verses[0].lines[0];
    expect(l.words.map(w => w.text)).toEqual(['The', 'moon', 'was', 'low', 'above', 'the', 'hill']);
    expect(l.words.map(w => w.marks)).toEqual(['·', '/', '·', '/', '· /', '·', '/']);
    expect([l.syl, l.est, l.meter, l.letter, l.end]).toEqual([8, false, 'iambic tetrameter', 'A', 'hill']);
    expect(v.meter.verses[0].scheme).toBe('AA');
    expect(v.meter.verses[0].lines[1].est).toBe(true);
    expect(v.meter.unknown).toEqual(['blorfin']);
    // on another tool the draft is not scanned
    expect(NB.view(st({ tool: 'rhyme' }), ready()).meter.verses).toEqual([]);
  });
  it('the title bank: the titles, the prompts on show, and phrases from the song’s lyrics and rhymes', () => {
    const S = st({ tool: 'titles', titles: [{ t: 'Low Tide', star: true, note: 'slow' }] }),
      M = ready();
    M.book.songs.push(SG.fromDraft({ name: '', text: 'Hold on\nHold on', rhymes: ['stone'] }));
    S.nb.cur = 1;
    const v = NB.view(S, { ...M, ideas: ['A Loud Silence'], shape: 'contra', typed: 'x' });
    expect(v.titles.list).toEqual([{ i: '0', t: 'Low Tide', star: true, note: 'slow' }]);
    expect([v.titles.ideas, v.titles.shape.value, v.titles.typed]).toEqual([['A Loud Silence'], 'contra', 'x']);
    expect(v.titles.shape.options.length).toBe(NB.TITLE_SHAPES.length);
    expect(v.titles.shapeNote).toContain('pull against');
    expect(v.titles.phrases).toEqual(['Hold On']);
    expect(v.titles.rhymes).toEqual(['Stone']);
    expect(v.songs).toEqual({
      value: '1',
      options: [
        ['0', 'Song 1'],
        ['1', 'No name']
      ]
    });
    expect(v.canDelete).toBe(true);
  });
});

describe('the Notebook from a save', () => {
  it('what is missing or damaged becomes the start; what is whole is kept', () => {
    expect(cleanNotebook(undefined)).toEqual(DEF.nb);
    expect(cleanNotebook('x')).toEqual(DEF.nb);
    expect(cleanNotebook({ tool: 'nope', word: 7, drafts: 'x', cur: 'a', titles: null, look: 'desk', show: 'all', step: 9 })).toEqual(
      DEF.nb
    );
    const good = {
      tool: 'titles',
      word: 'time',
      cur: 1,
      titles: [{ t: 'Low Tide', star: true, note: 'n' }],
      look: 'path',
      show: ['chords', 'map'],
      step: 'polish'
    };
    expect(cleanNotebook(JSON.parse(JSON.stringify(good)))).toEqual(good);
    // the songs are not kept with the settings any more: drafts of the build before are left out here (songs.ts makes them into songs)
    expect(cleanNotebook({ ...good, drafts: [{ name: 'A', text: 'one', rhymes: [] }] })).toEqual(good);
  });
  it('each part is checked: lengths, the song on show, what the lyric shows, titles with no text', () => {
    const n = cleanNotebook({
      tool: 'meter',
      word: 'w'.repeat(99),
      cur: 999,
      show: ['map', 'nope', 'counts', 'map', 7],
      titles: [{ t: '  ' }, { t: 'T'.repeat(999), star: 'yes', note: 4 }, 'x', { star: true }]
    });
    expect(n.word.length).toBe(40);
    expect(n.cur).toBe(NB_MAX.drafts - 1);
    expect(n.show).toEqual(['counts', 'map']);
    expect(n.titles).toEqual([{ t: 'T'.repeat(NB_MAX.title), star: false, note: '' }]);
    expect(cleanNotebook({ show: [] }).show).toEqual([]);
    const many = cleanNotebook({ titles: Array.from({ length: 999 }, (_, i) => ({ t: 't' + i })) });
    expect(many.titles.length).toBe(NB_MAX.titles);
  });
});
