/* What the Notebook works out about a lyric: the margins and what misses its target or its twin, the rhyme map, the line
   drawn under its text box, words against the beat, every check of the Polish step, the hook map, and the Notebook's own
   word lists and prompts. The dictionary is the real one the site ships. */
import { describe, it, expect, beforeAll } from 'vitest';
import { wordData } from '../tools/words';
import * as NB from '../src/notebook';
import * as SG from '../src/songs';
import * as L from '../src/lyrics';

let D: NB.Dict;
beforeAll(() => {
  D = NB.parseDict(wordData().text);
}, 60_000);
/** A song from text (headings and blank lines as the Notebook reads them). */
const song = (text: string, name = 'Song 1'): SG.Song => SG.fromDraft({ name, text, rhymes: [] });
const FOUR: L.Sig = L.sigOf(16);
const check = (s: SG.Song, id: string): L.Check => L.polish(D, s, FOUR).find(c => c.id === id) as L.Check;
const strip = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/​/g, '');

describe('words and their places', () => {
  it('each word with where it stands; the word a caret is in or touches', () => {
    expect(L.tokens("Don't  go, runnin' home")).toEqual([
      { t: "Don't", from: 0, to: 5 },
      { t: 'go', from: 7, to: 9 },
      { t: "runnin'", from: 11, to: 18 },
      { t: 'home', from: 19, to: 23 }
    ]);
    expect(L.tokens(' ... ')).toEqual([]);
    const t = 'The moon was low';
    expect([0, 2, 3, 4, 8, 16].map(c => L.wordAt(t, c)?.t)).toEqual(['The', 'The', 'The', 'moon', 'moon', 'low']);
    expect(L.wordAt('a  b', 2)).toBe(null);
    expect(L.wordAt('', 0)).toBe(null);
  });
});

describe('the margin', () => {
  it('a line that should rhyme and does not misses its scheme; X lines and unwritten lines never do', () => {
    expect(L.schemeMiss([...'ABAB'], [...'ABAC'])).toEqual([false, false, false, true]);
    expect(L.schemeMiss([...'ABAB'], [...'ABAB'])).toEqual([false, false, false, false]);
    expect(L.schemeMiss([...'AABB'], ['A', 'B', 'C', 'C'])).toEqual([false, true, false, false]);
    expect(L.schemeMiss([...'XAXA'], ['A', 'B', 'C', 'D'])).toEqual([false, false, false, true]);
    expect(L.schemeMiss([...'AA'], ['A', ''])).toEqual([false, false]);
    expect(L.schemeMiss([], ['A', 'B'])).toEqual([false, false]);
  });
  it('each line has its count and its rhyme letter; a section says what it has', () => {
    const s = song(
      'The moon was low above the hill\nThe water turned the wheel\nThe miller slept and slept until\nThe morning made it real'
    );
    const [v] = L.scanSong(D, s);
    expect(v.lines.map(l => [l.syl, l.letter, l.warn])).toEqual([
      [8, 'A', ''],
      [6, 'B', ''],
      [8, 'A', ''],
      [6, 'B', '']
    ]);
    expect([v.name, v.scheme, v.counts, v.written, v.want, v.off, v.twin, v.meta]).toEqual(['Verse 1', 'ABAB', '8-6-8-6', 4, 4, 0, -1, '']);
    expect(v.lines[0].marks).toEqual(['·', '/', '·', '/', '· /', '·', '/']);
    expect(v.lines[0].stress).toBe('· / · / · / · /');
    expect(v.lines[0].est).toBe(false);
  });
  it('a line that misses the target its section sets is flagged, by count and by rhyme', () => {
    const s = song(
      'The moon was low above the hill\nThe water turned the big old wheel\nThe miller slept beside the door\nThe morning made it real'
    );
    SG.setTarget(s, 0, 'syl', '8-6-8-6');
    SG.setTarget(s, 0, 'scheme', 'ABAB');
    const [v] = L.scanSong(D, s);
    expect(v.lines.map(l => l.warn)).toEqual(['', 'aims for 6', 'should rhyme (ABAB)', '']);
    expect([v.off, v.want, v.meta]).toEqual([2, 4, '8-6-8-6 · ABAB']);
  });
  it('a later verse is matched against the first: its counts and where it rhymes; a repeat is never flagged', () => {
    const s = song(
      'The moon was low above the hill\nThe water turned the wheel\n\nChorus\nHold on\n\n' +
        'The miller slept beside the old front door\nAnd dreamed about the sea\nA third line here'
    );
    SG.repeatSection(s, 1, 2);
    const v = L.scanSong(D, s);
    expect(v.map(x => [x.name, x.twin, x.twinName])).toEqual([
      ['Verse 1', -1, ''],
      ['Chorus', -1, ''],
      ['Verse 2', 0, 'Verse 1'],
      ['Chorus (repeat)', -1, '']
    ]);
    expect(v[2].lines.map(l => [l.syl, l.warn])).toEqual([
      [10, 'Verse 1 has 8 here'],
      [6, ''],
      [4, '']
    ]);
    expect([v[2].off, v[2].want, v[3].rep, v[3].off, v[3].lines.map(l => l.t)]).toEqual([1, 2, true, 0, ['Hold on']]);
    // where verse 1 rhymes and verse 2 does not
    const r = song('The night was long\nI sang a song\n\nThe day was short\nI went to bed');
    expect(L.scanSong(D, r)[1].lines.map(l => l.warn)).toEqual(['', 'rhymes in Verse 1, not here']);
  });
  it('without the dictionary the counts are estimates, and nothing breaks', () => {
    const [v] = L.scanSong(null, song('The moon was low above the hill'));
    expect([v.lines[0].syl, v.lines[0].est]).toEqual([8, true]);
    expect(L.scanSong(null, SG.newSong('e'))[0].lines.map(l => [l.syl, l.letter, l.warn])).toEqual([[0, '', '']]);
  });
});

describe('the rhyme map', () => {
  it('end rhymes share a colour, also inside a line; a vowel or a first sound shared inside a line is marked; small words are not', () => {
    const m = L.rhymeMap(D, ['The night was long and bright', 'I sang a song', 'So sweet and slow, the light', 'A lonely song']);
    const cls = (li: number, text: string): string => {
      const i = L.tokens(['The night was long and bright', 'I sang a song', 'So sweet and slow, the light', 'A lonely song'][li]).findIndex(
        k => k.t === text
      );
      return m[li].get(i) || '';
    };
    // "bright" and "light" end two lines: colour 1; "night" rhymes with them inside its line; "song" ends two lines: colour 2, and "long" holds it
    expect(cls(0, 'bright')).toContain('e e1');
    expect(cls(2, 'light')).toContain('e e1');
    expect(cls(0, 'night')).toContain('e e1');
    expect(cls(1, 'song')).toContain('e e2');
    expect(cls(3, 'song')).toContain('e e2');
    expect(cls(0, 'long')).toContain('e e2');
    // sweet and slow share their first sound
    expect(cls(2, 'sweet')).toContain('f');
    expect(cls(2, 'slow')).toContain('f');
    // small words carry nothing
    expect([cls(0, 'The'), cls(0, 'was'), cls(0, 'and'), cls(1, 'a')]).toEqual(['', '', '', '']);
    // a shared stressed vowel inside one line: dashed
    const v = L.rhymeMap(D, ['The lake was made of grey']);
    expect([...v[0].values()].filter(c => c.startsWith('v')).length).toBe(3);
    // a single line has no end rhyme; unknown words and an empty line are left alone
    expect([...L.rhymeMap(D, ['Blorfin went home', ''])[0].values()].some(c => c.includes('e'))).toBe(false);
    expect(L.rhymeMap(null, ['The night', 'The light'])).toEqual([new Map(), new Map()]);
    for (const c of [...m.flatMap(x => [...x.values()])]) expect(c).toMatch(/^(e e[1-6]|v v[1-6]|f)( f)?$/);
  });
});

describe('a line as it is drawn under its text box', () => {
  it('its text is the line’s own, character for character, whatever is laid on it', () => {
    const t = `Tom & "Sue" <went>  home, don't they`,
      html = L.lineHtml(t, {
        marks: ['/', '/', '/', '/', '/', '/'],
        cls: new Map([[0, 'e e1']]),
        chords: [
          { at: 0, c: 'Am' },
          { at: 14, c: 'F#m7' },
          { at: 19, c: 'G' },
          { at: t.length, c: 'C' }
        ],
        hi: [{ from: 4, to: 9, cls: 'hit' }]
      });
    expect(strip(html)).toBe(t);
    expect(html).toContain('<span class="w e e1" data-m="/"><b data-c="Am"></b>Tom</span>');
    expect(html).toContain('&amp; &quot;<span class="w hit" data-m="/">Sue</span>&quot; &lt;');
    // a chord inside a word stays inside its span; one between words stands between them; one at the end comes last
    expect(html).toContain('<span class="w" data-m="/">w<b data-c="F#m7"></b>ent</span>');
    expect(html).toContain('&gt; <b data-c="G"></b> <span');
    expect(html.endsWith('<b data-c="C"></b>​')).toBe(true);
    expect(html).not.toContain('<went>');
  });
  it('an empty line is still a line; with nothing to show, words are plain spans', () => {
    expect(L.lineHtml('', {})).toBe('​');
    expect(L.lineHtml('Hold on', {})).toBe('<span class="w">Hold</span> <span class="w">on</span>​');
    expect(L.lineHtml('x', { chords: [{ at: 0, c: '"><script>' }] })).not.toContain('<script>');
  });
});

describe('words against the beat', () => {
  it('the session’s time signature from its drum grid', () => {
    expect([L.sigOf(16), L.sigOf(12)]).toEqual([
      { label: '4/4', beats: 4, sub: 2 },
      { label: '12/8', beats: 4, sub: 3 }
    ]);
  });
  it('a word is cut into its syllables for showing', () => {
    expect(L.chunks('kettle', 2)).toEqual(['ket', 'tle']);
    expect(L.chunks('stone', 1)).toEqual(['stone']);
    expect(L.chunks('remember', 3).join('')).toBe('remember');
    expect(L.chunks('remember', 3).length).toBe(3);
    expect(L.chunks('fire', 2).length).toBe(2);
    expect(L.chunks('rhythm', 2).length).toBe(2);
  });
  it('one syllable to an eighth note: an iambic line started on the beat pulls against it, and fits when it starts an eighth early', () => {
    const t = 'The moon was low above the hill';
    const on = L.beatLine(D, t, FOUR, 0);
    expect(on.slots.length).toBe(8);
    expect(on.slots.map(s => s.label).join(' ')).toBe('1 & 2 & 3 & 4 &');
    expect(on.slots.map(s => s.syl)).toEqual(['The', 'moon', 'was', 'low', 'a', 'bove', 'the', 'hill']);
    expect(on.slots.map(s => (s.strong ? 'S' : 'w')).join('')).toBe('wSwSwSwS');
    // every strong syllable is between the beats, and the weak "a-" of above is on beat 3
    expect([on.flagged, on.syl]).toEqual([5, 8]);
    const early = L.beatLine(D, t, FOUR, -1);
    expect(early.flagged).toBe(0);
    expect([early.slots[0].pick, early.slots[0].syl, early.slots[1].label, early.slots[1].syl, early.slots.length]).toEqual([
      true,
      'The',
      '1',
      'moon',
      9
    ]);
    expect(L.bestNudge(D, t, FOUR, 0)).toEqual({ nudge: -1, flagged: 0 });
    expect(L.bestNudge(D, t, FOUR, -1)).toEqual({ nudge: -1, flagged: 0 });
  });
  it('a long line runs into the next bar; a late start leaves the first slots empty; 12/8 has three eighths to the beat', () => {
    const long = L.beatLine(D, 'The moon was low above the hill and all the town was still', FOUR, 0);
    expect([long.syl, long.slots.length, long.slots[8].bar, long.slots[8].label]).toEqual([14, 16, 1, '1']);
    const late = L.beatLine(D, 'Hold on', FOUR, 2);
    expect(late.slots.map(s => s.syl)).toEqual(['', '', 'Hold', 'on', '', '', '', '']);
    const tw = L.beatLine(D, 'Hold on', L.sigOf(12), 0);
    expect(tw.slots.length).toBe(12);
    expect(tw.slots.map(s => s.label).join('')).toBe('1··2··3··4··');
    expect(tw.slots.filter(s => s.main).length).toBe(2);
    expect(L.beatLine(D, '', FOUR, 0)).toEqual({ slots: expect.any(Array), flagged: 0, syl: 0 });
  });
});

describe('where the title is sung', () => {
  it('a song still called "Song 3" has no title; words are found in a line whatever their case or punctuation', () => {
    expect([L.titleOf(SG.newSong('Song 3')), L.titleOf(SG.newSong(' Hold On ')), L.titleOf(SG.newSong(''))]).toEqual(['', 'Hold On', '']);
    expect(L.findWords('So hold on, love', ['hold', 'on'])).toEqual({ from: 3, to: 10 });
    expect(L.findWords('Holding on', ['hold', 'on'])).toBe(null);
    expect(L.findWords('x', [])).toBe(null);
  });
  it('the map shows each line with the title, counts it with repeats, and marks where the plan wants it', () => {
    const s = song(
      'I walked the river road\nAnd nobody was home\n\nChorus\nHold on to the morning\nIt is all we have\nSo hold on',
      'Hold on'
    );
    SG.repeatSection(s, 1);
    s.hook = 'both';
    const m = L.hookMap(s);
    expect([m.title, m.sung, m.planned]).toEqual(['Hold on', 4, 'chorus']);
    expect(m.rows.map(r => [r.name, r.lines.map(l => (l.has ? 'T' : '-') + (l.want ? 'w' : '')).join(' ')])).toEqual([
      ['Verse 1', '- -'],
      ['Chorus', 'Tw - Tw'],
      ['Chorus (repeat)', 'Tw - Tw']
    ]);
    // with no chorus the plan speaks of the verses
    const a = song('One\nTwo\n\nThree\nFour', 'Two');
    a.hook = 'last';
    const am = L.hookMap(a);
    expect([am.planned, am.sung, am.rows.map(r => r.lines.map(l => l.want))]).toEqual([
      'verse',
      1,
      [
        [false, true],
        [false, true]
      ]
    ]);
    expect(L.hookMap(SG.newSong('Song 1')).title).toBe('');
  });
});

describe('the checks of the Polish step', () => {
  it('there are seven, in order; an empty song has nothing to look at', () => {
    const cs = L.polish(D, SG.newSong('Song 1'), FOUR);
    expect(cs.map(c => c.id)).toEqual(['match', 'beat', 'rep', 'stock', 'pov', 'hook', 'fill']);
    expect(cs.map(c => c.found.length + c.ok.length)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(cs.filter(c => c.rough).map(c => c.id)).toEqual(['beat', 'pov']);
    cs.forEach(c => expect(c.name && c.sub && c.about).toBeTruthy());
    expect(L.polish(null, SG.newSong('x'), FOUR).length).toBe(7);
  });
  it('match the verses: a line with another count than its twin, a verse with another number of lines, a missed target', () => {
    const s = song(
      'The moon was low above the hill\nThe water turned the wheel\n\n' +
        'The miller slept beside the old front door\nAnd dreamed about the sea\nA third line here\n\nChorus\nHold on'
    );
    SG.setTarget(s, 2, 'syl', '4');
    const c = check(s, 'match');
    expect(c.found.map(f => f.msg)).toEqual([
      'Verse 2 has 3 lines; Verse 1 has 2.',
      'Verse 2, line 1: 10 syllables; Verse 1 has 8 here.',
      'Chorus, line 1: 2 syllables; aims for 4.'
    ]);
    expect(c.found[1].at).toEqual([{ si: 1, li: 0, from: 0, to: 42 }]);
    expect(c.found[1].key).toBe('match:' + s.sections[1].lines[0].id);
    // marked on purpose: it moves to the other list, and comes back when the mark is taken away
    SG.okFinding(s, c.found[1].key);
    const again = check(s, 'match');
    expect([again.found.length, again.ok.map(f => f.key)]).toEqual([2, [c.found[1].key]]);
    SG.okFinding(s, c.found[1].key);
    expect(check(s, 'match').found.length).toBe(3);
    // verses that match find nothing
    expect(check(song('The moon was low above the hill\n\nThe sun was high above the mill'), 'match').found).toEqual([]);
  });
  it('words against the beat: a line whose strong syllables fall between the beats, and what a different start would do', () => {
    const s = song('The moon was low above the hill\nHold on\nWater under bridges');
    const c = check(s, 'beat');
    expect(c.found.map(f => f.at[0].li)).toEqual([0]);
    expect(c.found[0].msg).toBe(
      'Verse 1, line 1 pulls against the bar: 5 of its 8 syllables land against the beat. Started 1 eighth earlier, 0 would.'
    );
    expect(c.about).toContain('The melody decides');
    expect(c.about).toContain('4/4');
    // the writer starts the line an eighth early: nothing is found any more
    SG.nudgeLine(s, 0, 0, -1);
    expect(check(s, 'beat').found).toEqual([]);
    expect(L.polish(D, s, L.sigOf(12)).find(x => x.id === 'beat')?.about).toContain('12/8');
  });
  it('repeated words and line openings: counted over the song, without small words, title words, or a line sung twice', () => {
    const s = song(
      'And the river took the boat\nAnd the river took the oar\nAnd nobody saw the river\n\nChorus\nGone, gone\nGone, gone\n\nAnd the house is cold\nThe boat is on the shore',
      'Gone'
    );
    const c = check(s, 'rep');
    expect(c.found.map(f => f.msg)).toEqual(['“river” comes 3 times.', '4 lines open with “and”.']);
    expect(c.found[0].at.map(p => [p.si, p.li, p.from, p.to])).toEqual([
      [0, 0, 8, 13],
      [0, 1, 8, 13],
      [0, 2, 19, 24]
    ]);
    expect(c.found.map(f => f.key)).toEqual(['rep:river', 'open:and']);
    SG.okFinding(s, 'open:and');
    expect([check(s, 'rep').found.length, check(s, 'rep').ok.length]).toEqual([1, 1]);
    // three lines of one section that open alike are enough
    expect(check(song('I went\nI saw\nI left'), 'rep').found.map(f => f.key)).toEqual(['open:i']);
  });
  it('stock phrases: found from the built-in list, whatever the case and the punctuation', () => {
    const s = song('At the end of the day, we tried\nShe had a Heart of Gold\nNothing worn in this line');
    const c = check(s, 'stock');
    expect(c.found.map(f => [f.at[0].li, f.at[0].from, f.at[0].to])).toEqual([
      [0, 0, 21],
      [1, 10, 23]
    ]);
    expect(c.found[0].msg).toContain('at the end of the day');
    SG.okFinding(s, c.found[0].key);
    expect(check(s, 'stock').found.length).toBe(1);
    // the list: everyday idioms, each once, lower case
    expect(L.STOCK.length).toBeGreaterThan(50);
    expect(new Set(L.STOCK).size).toBe(L.STOCK.length);
    L.STOCK.forEach(p => expect(p).toMatch(/^[a-z]+( [a-z]+)+$/));
  });
  it('point of view and tense: a verse told by someone else, or in another time, than most; a section that mixes past and present', () => {
    const s = song(
      'I walk the road and I am tired\nMy shoes are thin, my coat is wet\n\n' +
        'I count the lamps and I am slow\nMy hands are cold, the night is long\n\n' +
        'She walked the road and she was tired\nHer shoes were thin, her coat was wet'
    );
    const c = check(s, 'pov');
    expect(c.rough).toBe(true);
    expect(c.found.map(f => f.key.replace(/x\d+/, 'ID'))).toEqual(['pov:ID:third', 'tense:ID:past']);
    expect(c.found[0].msg).toBe('Verse 3 is told in the third person (she, her); most verses are in the first person.');
    expect(c.found[1].msg).toContain('Verse 3 is in the past (walked, was, were); most verses are in the present.');
    expect(c.found[0].at.every(p => p.si === 2)).toBe(true);
    const mixed = check(song('I was there and I am here\nShe said hello and she is gone\nWe had a house, we are alone'), 'pov');
    expect(mixed.found.map(f => f.key.replace(/x\d+/, 'ID'))).toEqual(['tense:ID']);
    expect(mixed.found[0].msg).toContain('moves between the past (was, said, had) and the present');
    // one verse alone, or verses that agree, find nothing
    expect(check(song('I walk the road and I am tired\n\nI count the lamps and I am slow'), 'pov').found).toEqual([]);
    // words that only look like the past are not taken for it
    expect(check(song('I need a bed\nI feed the red hen\nIndeed I need a shed'), 'pov').found).toEqual([]);
  });
  it('hook check: a title that is not sung, not in the chorus, sung only once, or missing where the plan puts it', () => {
    const none = song('I walked the river road\n\nChorus\nNobody was home', 'Hold on');
    expect(check(none, 'hook').found.map(f => f.key)).toEqual(['hook:none']);
    const verse = song('Hold on, I said\n\nChorus\nNobody was home', 'Hold on');
    expect(check(verse, 'hook').found.map(f => f.key)).toEqual(['hook:chorus', 'hook:once']);
    expect(check(verse, 'hook').found[1].at).toEqual([{ si: 0, li: 0, from: 0, to: 7 }]);
    const plan = song('I walked the river road\n\nChorus\nHold on to the morning\nHold on\nIt is all we have', 'Hold on');
    plan.hook = 'both';
    const c = check(plan, 'hook');
    expect(c.found.map(f => f.msg)).toEqual(['Chorus: the plan puts the title in its last line, and it is not there.']);
    SG.okFinding(plan, c.found[0].key);
    expect(check(plan, 'hook').found).toEqual([]);
    // a song with no title of its own is not checked, and says why
    const untitled = check(song('Hold on'), 'hook');
    expect([untitled.found, untitled.about]).toEqual([[], 'Give the song a title, and this checks where it is sung.']);
  });
  it('filler words: each one where it stands; "so" that opens a line is let be', () => {
    const s = song('I just really want to go\nSo I went, and it was so very cold\nYou know I kind of did');
    const c = check(s, 'fill');
    expect(c.found.map(f => f.msg.replace(/ in .*$/, '')).sort()).toEqual([
      '“just”',
      '“kind of”',
      '“really”',
      '“so”',
      '“very”',
      '“you know”'
    ]);
    const so = c.found.find(f => f.msg.startsWith('“so”')) as L.Finding;
    expect([so.at[0].li, s.sections[0].lines[1].t.slice(so.at[0].from, so.at[0].to)]).toEqual([1, 'so']);
    expect(so.at[0].from).toBeGreaterThan(3);
    const two = check(song('It is just, just so'), 'fill');
    expect(two.found.map(f => f.key.split(':').slice(2).join(':'))).toEqual(['just:1', 'just:2', 'so:1']);
    expect(check(song('The moon was low above the hill'), 'fill').found).toEqual([]);
  });
  it('a finding’s places are always inside the lyric', () => {
    const s = song(
      'And at the end of the day I just went home\nAnd she was gone and I am really here\nAnd time will tell\n\nChorus\nHold on, hold on\n\nAnd the day was so long',
      'Hold on'
    );
    s.hook = 'last';
    L.polish(D, s, FOUR).forEach(c =>
      [...c.found, ...c.ok].forEach(f =>
        f.at.forEach(p => {
          const l = s.sections[p.si].lines[p.li];
          expect(l).toBeTruthy();
          expect(p.from).toBeGreaterThanOrEqual(0);
          expect(p.to).toBeLessThanOrEqual(l.t.length);
          expect(p.to).toBeGreaterThanOrEqual(p.from);
        })
      )
    );
    // the check never changes the song
    const before = JSON.stringify(s);
    L.polish(D, s, FOUR);
    L.songView(D, s, { counts: true, stress: true, chords: true, map: true });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('rhymes for the drawer and the families', () => {
  it('a word’s rhymes by syllable count, and its near rhymes; an unknown word has none', () => {
    const w = L.wordLists(D, 'nine');
    expect(w.known).toBe(true);
    expect(w.rhymes[0].label).toBe('1 syllable');
    expect(w.rhymes[0].words).toEqual(expect.arrayContaining(['line', 'fine', 'shine']));
    expect(w.rhymes.find(g => g.label === '2 syllables')?.words).toEqual(expect.arrayContaining(['design']));
    expect(w.near.flatMap(g => g.words)).toEqual(expect.arrayContaining(['time']));
    w.rhymes.concat(w.near).forEach(g => expect(g.words.length).toBeLessThanOrEqual(L.DRAWER_CAP));
    expect(L.wordLists(D, 'blorfin')).toEqual({ known: false, say: '', rhymes: [], near: [] });
    expect(L.wordLists(null, 'nine').known).toBe(false);
  });
  it('a family is a key word’s perfect rhymes, the shortest first', () => {
    const f = L.family(D, 'stone', 10);
    expect([f.word, f.known, f.words.length]).toEqual(['stone', true, 10]);
    expect(f.words).toEqual(expect.arrayContaining(['bone']));
    expect(L.family(D, 'blorfin')).toEqual({ word: 'blorfin', known: false, words: [] });
  });
});

describe('the Notebook’s own word lists and prompts', () => {
  it('six senses, a few dozen words each, none twice in a list', () => {
    expect(L.SENSES.map(s => s[1])).toEqual(['Sight', 'Sound', 'Touch', 'Taste', 'Smell', 'Movement']);
    L.SENSES.forEach(([, , words]) => {
      expect(words.length).toBeGreaterThanOrEqual(30);
      expect(new Set(words).size).toBe(words.length);
      words.forEach(w => expect(w).toMatch(/^[a-z]+$/));
    });
  });
  it('prompts of four kinds, each put together from the lists; the same numbers give the same prompt', () => {
    expect(L.PROMPTS.map(p => p[0])).toEqual(['place', 'object', 'line', 'rule']);
    const fixed = (n: number) => () => n;
    expect(L.prompt('place', fixed(0))).toBe('A launderette, ten minutes before closing.');
    expect(L.prompt('object', fixed(0))).toBe('A chipped mug on a windowsill. Who put it there?');
    expect(L.prompt('line', fixed(0))).toBe('Nobody told the dog that you had gone');
    expect(L.prompt('rule', fixed(0))).toBe('No word longer than two syllables.');
    expect(L.prompt('nope', fixed(0))).toBe(L.prompt('place', fixed(0)));
    for (const k of ['place', 'object', 'line', 'rule']) {
      const seen = new Set<string>();
      for (let i = 0; i < 40; i++) seen.add(L.prompt(k, Math.random));
      expect(seen.size).toBeGreaterThan(8);
      // (a number that is as near 1 as can be still finds a prompt)
      expect(L.prompt(k, fixed(0.999999))).toBeTruthy();
    }
    expect(L.objectIdea(fixed(0))).toBe('a chipped mug');
  });
  it('harvest: the pad cut into phrases of two to eight words, each once', () => {
    const h = L.harvest(
      'Yellow, not white. The bulb hums if you stand under it and moths are doing laps.\nThe switch is sticky from paint; yellow, not white!'
    );
    expect(h).toEqual(['not white', 'the bulb hums if you stand under it', 'moths are doing laps', 'the switch is sticky from paint']);
    expect(L.harvest('')).toEqual([]);
    expect(L.harvest('I saw it. I saw it').length).toBe(1);
    expect(L.harvest(Array.from({ length: 99 }, (_, i) => `phrase number ${i}`).join('. ')).length).toBe(40);
  });
  it('the timer reads as minutes and seconds', () => {
    expect([600, 545, 5, 0, -3].map(L.clock)).toEqual(['10:00', '9:05', '0:05', '0:00', '0:00']);
  });
});

describe('the song as the views draw it', () => {
  it('each section with its fields and each line with its margin, its drawing, its versions, note and chords', () => {
    const s = song('The night was long\nI sang a song\n\nChorus\nHold on');
    SG.setField(s, 0, 'job', 'sets the scene');
    SG.setField(s, 0, 'who', 'I');
    SG.setTarget(s, 0, 'syl', '4-4');
    SG.keepVersion(s, 0, 0);
    SG.setLineNote(s, 0, 1, 'too easy?');
    SG.setChord(s.sections[0].lines[0], 4, 'Am');
    SG.repeatSection(s, 1);
    const id = s.sections[0].lines[1].id;
    const v = L.songView(D, s, { counts: true, stress: true, chords: true, map: true }, new Map([[id, [{ from: 9, to: 13, cls: 'sel' }]]]));
    expect(v.map(x => [x.si, x.name, x.rep, x.repOf])).toEqual([
      [0, 'Verse 1', false, ''],
      [1, 'Chorus', false, ''],
      [2, 'Chorus (repeat)', true, 'Chorus']
    ]);
    expect([v[0].job, v[0].who, v[0].wantSyl, v[0].wantScheme, v[0].meta]).toEqual(['sets the scene', 'I', '4-4', '', '4-4']);
    const [a, b] = v[0].lines;
    expect([a.alts, a.chords, b.note, a.syl, a.letter, b.letter]).toEqual([
      ['The night was long'],
      [{ at: 4, c: 'Am' }],
      'too easy?',
      4,
      'A',
      'A'
    ]);
    expect(a.html).toContain('<b data-c="Am"></b>night');
    expect(a.html).toContain('data-m="/"');
    expect(a.html).toMatch(/class="w e e1"[^>]*>long/);
    expect(b.html).toMatch(/class="w e e1 f sel"[^>]*>song/);
    expect(strip(a.html)).toBe('The night was long');
    expect(v[2].lines.map(l => l.t)).toEqual(['Hold on']);
    // with everything switched off the words are plain
    const plain = L.songView(D, s, { counts: false, stress: false, chords: false, map: false });
    expect(plain[0].lines[0].html).toBe(
      '<span class="w">The</span> <span class="w">night</span> <span class="w">was</span> <span class="w">long</span>​'
    );
  });
});
