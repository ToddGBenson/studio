/* The songs of the Notebook: what a song is made of, every way it is changed, text in and out, the structure templates,
   notes, brainstorm and scraps, what is kept from a save (damaged or too long), and the move from the build before sections. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as SG from '../src/songs';
import { loadState } from '../src/state';

const plain = <X>(x: X): X => JSON.parse(JSON.stringify(x));
const texts = (s: SG.Song): string[][] => s.sections.map(x => SG.linesOf(s, x).map(l => l.t));
/** A song with these sections: each a kind and its lines. */
const make = (...secs: [string, ...string[]][]): SG.Song => {
  const s = SG.newSong('Test');
  s.sections = [];
  secs.forEach(([kind, ...lines]) => {
    const i = SG.addSection(s, kind);
    lines.forEach((t, k) => (k ? SG.splitLine(s, i, k - 1, 999) : null, SG.setLine(s, i, k, t)));
  });
  return s;
};

describe('a new song', () => {
  it('starts empty: one verse with one empty line, no notes, nothing kept', () => {
    const s = SG.newSong('Song 1');
    expect(texts(s)).toEqual([['']]);
    expect([s.name, s.status, s.notes, s.ideas, s.scraps, s.rhymes, s.fams, s.hook, s.prog, s.ok]).toEqual([
      'Song 1',
      'idea',
      '',
      [],
      [],
      [],
      [],
      '',
      '',
      []
    ]);
    expect(SG.sectionNames(s)).toEqual(['Verse 1']);
    expect(SG.written(s)).toBe(0);
    expect(SG.newBook().songs.length).toBe(1);
    expect(SG.newSong('x'.repeat(99)).name.length).toBe(SG.SONG_MAX.name);
    // every line and section has an id of its own
    const ids = [s.sections[0].id, s.sections[0].lines[0].id];
    expect(new Set(ids).size).toBe(2);
  });
  it('the song on show is found by its place, held inside the list', () => {
    const b = SG.newBook();
    SG.addSong(b);
    expect([SG.songAt(b, 1).name, SG.songAt(b, 9).name, SG.songAt(b, -3).name, SG.songAt(b, NaN).name]).toEqual([
      'Song 2',
      'Song 2',
      'Song 1',
      'Song 1'
    ]);
    for (let i = 0; i < 40; i++) SG.addSong(b);
    expect(b.songs.length).toBe(SG.SONG_MAX.songs);
    expect(SG.addSong(b)).toBe(-1);
    expect(new Set(b.songs.map(s => s.name)).size).toBe(SG.SONG_MAX.songs);
  });
});

describe('the names of sections and their twins', () => {
  it('verses are numbered; another kind only when there is more than one; a repeat says so', () => {
    const s = make(['verse', 'a'], ['chorus', 'b'], ['verse', 'c'], ['bridge', 'd']);
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Bridge']);
    SG.repeatSection(s, 1, 3);
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Bridge', 'Chorus (repeat)']);
    SG.addSection(s, 'bridge');
    SG.addSection(s, 'other');
    SG.setField(s, 6, 'label', 'Tag');
    expect(SG.sectionNames(s).slice(3)).toEqual(['Bridge 1', 'Chorus (repeat)', 'Bridge 2', 'Tag']);
    SG.repeatSection(s, 0);
    expect(SG.sectionNames(s)[1]).toBe('Verse 1 (repeat)');
  });
  it('a twin is the first earlier section of the same kind with words of its own', () => {
    const s = make(['verse', 'a'], ['chorus', 'b'], ['verse', 'c'], ['verse', 'd']);
    SG.repeatSection(s, 1, 3);
    expect([0, 1, 2, 3, 4].map(i => SG.twinOf(s, i))).toEqual([-1, -1, 0, 0, -1]);
    expect(SG.twinOf(s, 99)).toBe(-1);
  });
});

describe('changing lines', () => {
  it('typing: the text is held to one line and to its length', () => {
    const s = SG.newSong('t');
    expect(SG.setLine(s, 0, 0, 'one\ntwo')).toBe(true);
    expect(s.sections[0].lines[0].t).toBe('one two');
    SG.setLine(s, 0, 0, 'x'.repeat(999));
    expect(s.sections[0].lines[0].t.length).toBe(SG.SONG_MAX.text);
    expect(SG.setLine(s, 0, 5, 'nowhere')).toBe(false);
    expect(SG.setLine(s, 4, 0, 'nowhere')).toBe(false);
  });
  it('Enter cuts a line in two at the caret; the chords go with their words', () => {
    const s = make(['verse', 'The moon was low above the hill']);
    const l = s.sections[0].lines[0];
    SG.setChord(l, 4, 'Am');
    SG.setChord(l, 17, 'F');
    const spot = SG.splitLine(s, 0, 0, 16) as SG.Spot;
    expect(texts(s)).toEqual([['The moon was low', 'above the hill']]);
    expect(spot).toEqual({ id: s.sections[0].lines[1].id, at: 0 });
    expect(s.sections[0].lines.map(x => x.ch)).toEqual([[{ at: 4, c: 'Am' }], [{ at: 0, c: 'F' }]]);
    // at the end: an empty line under it; at the start: the words move down
    SG.splitLine(s, 0, 1, 99);
    SG.splitLine(s, 0, 0, 0);
    expect(texts(s)).toEqual([['', 'The moon was low', 'above the hill', '']]);
    expect(SG.splitLine(s, 0, 9, 0)).toBe(null);
  });
  it('Backspace at the start joins the line above: words, versions and notes of both are kept', () => {
    const s = make(['verse', 'The moon was low', 'above the hill']);
    SG.keepVersion(s, 0, 0);
    SG.keepVersion(s, 0, 1);
    SG.setLineNote(s, 0, 0, 'first');
    SG.setLineNote(s, 0, 1, 'second');
    SG.setChord(s.sections[0].lines[1], 6, 'G');
    const spot = SG.joinLine(s, 0, 1) as SG.Spot;
    const l = s.sections[0].lines[0];
    expect(texts(s)).toEqual([['The moon was low above the hill']]);
    expect(spot).toEqual({ id: l.id, at: 17 });
    expect([l.alts, l.note, l.ch]).toEqual([['The moon was low', 'above the hill'], 'first · second', [{ at: 23, c: 'G' }]]);
    expect(SG.joinLine(s, 0, 0)).toBe(null);
    // two lines too long for one stay two
    const long = make(['verse', 'a'.repeat(200), 'b'.repeat(100)]);
    expect(SG.joinLine(long, 0, 1)).toBe(null);
    expect(long.sections[0].lines.length).toBe(2);
  });
  it('a line is taken out, and a section always keeps one', () => {
    const s = make(['verse', 'one', 'two']);
    expect(SG.removeLine(s, 0, 1)).toEqual({ id: s.sections[0].lines[0].id, at: 3 });
    SG.removeLine(s, 0, 0);
    expect(texts(s)).toEqual([['']]);
    expect(SG.removeLine(s, 0, 4)).toBe(null);
  });
  it('versions stack: keep the line, use another (they change places), write one, drop one; never more than the limit', () => {
    const s = make(['verse', 'The moon was low']);
    const l = s.sections[0].lines[0];
    expect(SG.keepVersion(s, 0, 0)).toBe(true);
    expect(SG.keepVersion(s, 0, 0)).toBe(false);
    SG.setLine(s, 0, 0, 'The moon hung low');
    expect(SG.addVersion(s, 0, 0, '  The moon lay low ')).toBe(true);
    expect(SG.addVersion(s, 0, 0, 'The moon hung low')).toBe(false);
    expect(l.alts).toEqual(['The moon was low', 'The moon lay low']);
    expect(SG.useVersion(s, 0, 0, 1)).toBe(true);
    expect([l.t, l.alts]).toEqual(['The moon lay low', ['The moon was low', 'The moon hung low']]);
    expect(SG.useVersion(s, 0, 0, 7)).toBe(false);
    // a line that is in the stack already is not put there twice when another version is used
    SG.keepVersion(s, 0, 0);
    SG.useVersion(s, 0, 0, 1);
    expect([l.t, l.alts]).toEqual(['The moon was low', ['The moon lay low', 'The moon hung low']]);
    SG.useVersion(s, 0, 0, 0);
    expect([l.t, l.alts]).toEqual(['The moon lay low', ['The moon was low', 'The moon hung low']]);
    expect(SG.dropVersion(s, 0, 0, 0)).toBe(true);
    expect(SG.dropVersion(s, 0, 0, 5)).toBe(false);
    expect(l.alts).toEqual(['The moon hung low']);
    for (let i = 0; i < 30; i++) SG.addVersion(s, 0, 0, 'version ' + i);
    expect(l.alts.length).toBe(SG.SONG_MAX.alts);
    expect(SG.keepVersion(s, 0, 0)).toBe(false);
    // an empty line has nothing to keep, and using a version on it leaves no empty one behind
    const e = SG.newSong('e');
    expect(SG.keepVersion(e, 0, 0)).toBe(false);
    SG.addVersion(e, 0, 0, 'words');
    SG.useVersion(e, 0, 0, 0);
    expect([e.sections[0].lines[0].t, e.sections[0].lines[0].alts]).toEqual(['words', []]);
  });
  it('a word is put in the line in place of another: the old line is kept as a version, the capital carries over, chords move', () => {
    const s = make(['verse', 'Time went past the gate']);
    const l = s.sections[0].lines[0];
    SG.setChord(l, 10, 'C');
    expect(SG.swapWord(s, 0, 0, 0, 4, 'daylight')).toEqual({ id: l.id, at: 8 });
    expect([l.t, l.alts, l.ch]).toEqual(['Daylight went past the gate', ['Time went past the gate'], [{ at: 14, c: 'C' }]]);
    SG.swapWord(s, 0, 0, 23, 27, 'door');
    expect([l.t, l.alts.length]).toEqual(['Daylight went past the door', 2]);
    expect(SG.swapWord(s, 0, 0, 5, 5, 'x')).toBe(null);
    expect(SG.swapWord(s, 0, 0, 0, 99, 'x')).toBe(null);
    expect(SG.swapWord(s, 0, 0, 0, 8, 'Daylight')).toBe(null);
    // with the stack full, the oldest version makes room: the line before the swap is never lost
    for (let i = 0; i < 20; i++) SG.addVersion(s, 0, 0, 'v' + i);
    SG.swapWord(s, 0, 0, 0, 8, 'evening');
    expect([l.alts.length, l.alts[0]]).toEqual([SG.SONG_MAX.alts, 'Daylight went past the door']);
  });
  it('a note, a start earlier or later, and a text put in the first empty line', () => {
    const s = make(['verse', 'one', '', 'three']);
    SG.setLineNote(s, 0, 0, 'n'.repeat(999));
    expect(s.sections[0].lines[0].note.length).toBe(SG.SONG_MAX.note);
    for (let i = 0; i < 20; i++) SG.nudgeLine(s, 0, 0, 1);
    expect(s.sections[0].lines[0].nudge).toBe(8);
    for (let i = 0; i < 40; i++) SG.nudgeLine(s, 0, 0, -1);
    expect(s.sections[0].lines[0].nudge).toBe(-8);
    expect(SG.putLine(s, 0, ' two ')).toEqual({ id: s.sections[0].lines[1].id, at: 3 });
    SG.putLine(s, 0, 'four');
    expect(texts(s)).toEqual([['one', 'two', 'three', 'four']]);
    expect(SG.putLine(s, 0, '   ')).toBe(null);
    expect(SG.putLine(s, 7, 'x')).toBe(null);
  });
  it('a section and a song hold no more lines than they may', () => {
    const s = SG.newSong('t');
    for (let i = 0; i < 100; i++) SG.splitLine(s, 0, 0, 0);
    expect(s.sections[0].lines.length).toBe(SG.SONG_MAX.lines);
    expect(SG.putLine(s, 0, 'x')).not.toBe(null);
    s.sections[0].lines.forEach((_, i) => SG.setLine(s, 0, i, 'w'));
    expect(SG.putLine(s, 0, 'x')).toBe(null);
    for (let k = 0; k < 12; k++) {
      const i = SG.addSection(s, 'verse');
      for (let n = 0; n < 100; n++) SG.splitLine(s, i, 0, 0);
    }
    // (a new section always has its one line, so the song can run over by one line a section)
    expect(s.sections.reduce((n, x) => n + x.lines.length, 0)).toBeLessThanOrEqual(SG.SONG_MAX.songLines + SG.SONG_MAX.sections);
  });
});

describe('chords over words', () => {
  it('a chord name is letters and the signs chords use; anything else is not one', () => {
    expect(['am', 'F#m7b5', 'Bb/D', 'Cmaj7', 'G7(b9)', ' C '].map(SG.chordText)).toEqual(['Am', 'F#m7b5', 'Bb/D', 'Cmaj7', 'G7(b9)', 'C']);
    expect(['', 'H', '<b>', 'A B', '7'].map(SG.chordText)).toEqual(['', '', '', '', '']);
    expect(SG.chordText('C' + 'm'.repeat(40)).length).toBe(SG.SONG_MAX.chord);
  });
  it('a chord is put over a place, replaces the one there, and is taken off; a line holds only so many', () => {
    const s = make(['verse', 'The moon was low']);
    const l = s.sections[0].lines[0];
    expect(SG.setChord(l, 4, 'am')).toBe(true);
    expect(SG.setChord(l, 0, 'C')).toBe(true);
    expect(SG.setChord(l, 4, 'F')).toBe(true);
    expect(SG.setChord(l, 4, 'nope!')).toBe(false);
    expect(SG.setChord(l, 99, 'G')).toBe(true);
    expect(l.ch).toEqual([
      { at: 0, c: 'C' },
      { at: 4, c: 'F' },
      { at: 16, c: 'G' }
    ]);
    SG.setChord(l, 4, '');
    expect(l.ch.map(c => c.c)).toEqual(['C', 'G']);
    const full = make(['verse', 'x'.repeat(60)]).sections[0].lines[0];
    for (let i = 0; i < 40; i++) SG.setChord(full, i, 'C');
    expect(full.ch.length).toBe(SG.SONG_MAX.chords);
  });
  it('where a chord goes for a caret: the start of the word, or the caret itself deep inside a word', () => {
    const t = 'The kettle sings';
    expect([0, 1, 3, 4, 5, 7, 10, 11, 16].map(c => SG.chordSpot(t, c))).toEqual([0, 0, 0, 4, 4, 7, 4, 11, 11]);
    expect(SG.chordSpot('a  b', 2)).toBe(3);
    expect(SG.chordSpot('', 0)).toBe(0);
  });
  it('when the words change the chords stay over their words', () => {
    const ch = [
      { at: 0, c: 'C' },
      { at: 9, c: 'F' },
      { at: 13, c: 'G' }
    ];
    // "The moon was low" → "The big moon was low": typed in before the second chord
    expect(SG.moveChords(ch, 'The moon was low', 'The big moon was low').map(c => c.at)).toEqual([0, 13, 17]);
    // deleted before it
    expect(SG.moveChords(ch, 'The moon was low', 'moon was low').map(c => c.at)).toEqual([0, 5, 9]);
    // the word under a chord replaced: the chord stays at the start of the change; two chords never share a place
    expect(SG.moveChords(ch, 'The moon was low', 'The moon is').map(c => [c.at, c.c])).toEqual([
      [0, 'C'],
      [9, 'F']
    ]);
    expect(SG.moveChords(ch, 'same', 'same')).toBe(ch);
    expect(SG.moveChords([], 'a', 'b')).toEqual([]);
  });
});

describe('text in and out', () => {
  it('a heading is known bare or in brackets, with a number, and as a repeat; a bracketed name of the writer’s own is a section too', () => {
    expect(SG.heading('Chorus')).toEqual({ kind: 'chorus', label: '', repeat: false });
    expect(SG.heading('[Verse 2]')).toEqual({ kind: 'verse', label: '', repeat: false });
    expect(SG.heading('pre-chorus:')).toEqual({ kind: 'pre', label: '', repeat: false });
    expect(SG.heading('Prechorus')?.kind).toBe('pre');
    expect(SG.heading('[Chorus (repeat)]')).toEqual({ kind: 'chorus', label: '', repeat: true });
    expect(SG.heading('BRIDGE')?.kind).toBe('bridge');
    expect(SG.heading('Refrain')?.kind).toBe('chorus');
    expect(SG.heading('[Tag 2]')).toEqual({ kind: 'other', label: 'Tag', repeat: false });
    expect(SG.heading('Chorus of the birds')).toBe(null);
    expect(SG.heading('The bridge is out')).toBe(null);
    expect(SG.heading('')).toBe(null);
  });
  it('text is cut into blocks at blank lines and headings; a block with no heading is a verse', () => {
    const bs = SG.blocks('one\r\ntwo\n\n\nChorus\n\nthree\n[Bridge]\nfour\n\nfive\n');
    expect(bs.map(b => [b.kind, b.headed, b.lines])).toEqual([
      ['verse', false, ['one', 'two']],
      ['chorus', true, ['three']],
      ['bridge', true, ['four']],
      ['verse', false, ['five']]
    ]);
    expect(SG.blocks('  \n \n')).toEqual([]);
  });
  it('the lyric as text carries a heading over each section, and reads back to the same song', () => {
    const s = make(['verse', 'one', 'two'], ['chorus', 'three'], ['verse', ''], ['other', 'four']);
    SG.setField(s, 3, 'label', 'Tag');
    SG.repeatSection(s, 1, 3);
    const text = SG.lyricText(s);
    expect(text).toBe('[Verse 1]\none\ntwo\n\n[Chorus]\nthree\n\n[Verse 2]\n\n[Tag]\nfour\n\n[Chorus (repeat)]');
    const before = plain(s);
    SG.applyText(s, text);
    expect(s).toEqual(before);
    expect(SG.wordsText(s)).toBe('one\ntwo\n\nthree\n\nfour');
    expect(SG.lyricText(s, true)).toContain('[Chorus (repeat)]\nthree');
  });
  it('setting the lyric from text keeps what a line had: unchanged lines whole, moved lines by their words, changed lines their versions', () => {
    const s = make(['verse', 'The moon was low', 'above the hill'], ['chorus', 'Hold on']);
    SG.keepVersion(s, 0, 0);
    SG.setLineNote(s, 0, 1, 'keep me');
    SG.setChord(s.sections[0].lines[1], 6, 'F');
    SG.setField(s, 0, 'job', 'sets the scene');
    SG.setTarget(s, 1, 'scheme', 'aa');
    const [a, b] = s.sections[0].lines.map(l => l.id);
    // a line is put in before, one is reworded, and the chorus becomes a bridge
    SG.applyText(s, 'A new first line\nThe moon was low\nabove the mill\n\n[Bridge]\nHold on\nHold on');
    expect(texts(s)).toEqual([
      ['A new first line', 'The moon was low', 'above the mill'],
      ['Hold on', 'Hold on']
    ]);
    const ls = s.sections[0].lines;
    expect([ls[1].id, ls[1].alts]).toEqual([a, ['The moon was low']]);
    expect([ls[2].id, ls[2].note, ls[2].ch]).toEqual([b, 'keep me', [{ at: 6, c: 'F' }]]);
    expect([s.sections[0].job, s.sections[1].kind, s.sections[1].scheme]).toEqual(['sets the scene', 'bridge', 'AA']);
    // nothing left: one empty verse
    SG.applyText(s, '');
    expect(texts(s)).toEqual([['']]);
    // no more sections than a song holds
    SG.applyText(s, Array.from({ length: 60 }, (_, i) => 'line ' + i).join('\n\n'));
    expect(s.sections.length).toBe(SG.SONG_MAX.sections);
  });
  it('words written under a repeat’s heading make it a section of its own', () => {
    const s = make(['chorus', 'Hold on']);
    SG.repeatSection(s, 0);
    SG.applyText(s, '[Chorus]\nHold on\n\n[Chorus (repeat)]\nHold on tighter');
    expect([s.sections[1].rep, texts(s), SG.sectionNames(s)]).toEqual(['', [['Hold on'], ['Hold on tighter']], ['Chorus 1', 'Chorus 2']]);
  });
  it('paste: one line goes in at the caret; several lines become lines; after a blank line or a heading come new sections', () => {
    const s = make(['verse', 'The moon low']);
    const id = s.sections[0].lines[0].id;
    expect(SG.pasteText(s, 0, 0, 9, 9, 'was ')).toEqual({ id, at: 13 });
    expect(texts(s)).toEqual([['The moon was low']]);
    // a selection is replaced; the rest of the line stays at the end of the last pasted line
    const spot = SG.pasteText(s, 0, 0, 4, 8, 'sun\nwent down and\nthe sky ') as SG.Spot;
    expect(texts(s)).toEqual([['The sun', 'went down and', 'the sky was low']]);
    expect(spot).toEqual({ id: s.sections[0].lines[2].id, at: 7 });
    const e = SG.newSong('e');
    SG.pasteText(e, 0, 0, 0, 0, 'one\ntwo\n\nChorus\nthree\nfour\n\nfive');
    expect(texts(e)).toEqual([['one', 'two'], ['three', 'four'], ['five']]);
    expect(SG.sectionNames(e)).toEqual(['Verse 1', 'Chorus', 'Verse 2']);
    expect(SG.pasteText(e, 0, 0, 0, 0, ' \n ')).toBe(null);
    expect(SG.pasteText(e, 9, 0, 0, 0, 'x')).toBe(null);
    // pasted at the end of a word, the space the text began with is kept
    const sp = SG.fromDraft({ name: 'x', text: 'Nobody came', rhymes: [] });
    SG.pasteText(sp, 0, 0, 11, 11, ' home\nat all');
    expect(sp.sections[0].lines.map(l => l.t)).toEqual(['Nobody came home', 'at all']);
    // and text that begins with a line break starts on a new line
    SG.pasteText(sp, 0, 1, 6, 6, '\nthis time');
    expect(sp.sections[0].lines.map(l => l.t)).toEqual(['Nobody came home', 'at all', 'this time']);
    // a whole lyric with headings pasted into an empty line
    const h = SG.newSong('h');
    SG.pasteText(h, 0, 0, 0, 0, '[Verse 1]\none\n\n[Bridge]\ntwo');
    expect([texts(h), SG.sectionNames(h)]).toEqual([
      [[''], ['one'], ['two']],
      ['Verse 1', 'Verse 2', 'Bridge']
    ]);
  });
});

describe('changing sections', () => {
  it('add under a section (it aims for what its twin aims for), move, and no more than a song holds', () => {
    const s = make(['verse', 'a'], ['chorus', 'b']);
    SG.setTarget(s, 0, 'scheme', 'abab');
    SG.setTarget(s, 0, 'syl', '8-6, 8 6');
    expect(s.sections[0].syl).toEqual([8, 6, 8, 6]);
    expect(SG.addSection(s, 'verse', 1)).toBe(2);
    expect([s.sections[2].scheme, s.sections[2].syl]).toEqual(['ABAB', [8, 6, 8, 6]]);
    expect(SG.addSection(s, 'nope')).toBe(-1);
    expect(SG.addSection(s, 'bridge', 0)).toBe(1);
    expect(s.sections.map(x => x.kind)).toEqual(['verse', 'bridge', 'chorus', 'verse']);
    expect(SG.moveSection(s, 1, 1)).toBe(2);
    expect(SG.moveSection(s, 0, -1)).toBe(0);
    expect(SG.moveSection(s, 3, 1)).toBe(3);
    expect(s.sections.map(x => x.kind)).toEqual(['verse', 'chorus', 'bridge', 'verse']);
    for (let i = 0; i < 40; i++) SG.addSection(s, 'verse');
    expect(s.sections.length).toBe(SG.SONG_MAX.sections);
    expect([SG.dupSection(s, 0), SG.repeatSection(s, 0)]).toEqual([-1, -1]);
  });
  it('a copy has words of its own; a repeat follows the first until it is given its own', () => {
    const s = make(['chorus', 'Hold on', 'hold on']);
    SG.keepVersion(s, 0, 0);
    expect(SG.dupSection(s, 0)).toBe(1);
    expect(SG.repeatSection(s, 0, 1)).toBe(2);
    SG.setLine(s, 0, 0, 'Hold tight');
    expect(texts(s)).toEqual([
      ['Hold tight', 'hold on'],
      ['Hold on', 'hold on'],
      ['Hold tight', 'hold on']
    ]);
    const ids = s.sections.flatMap(x => [x.id, ...x.lines.map(l => l.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    // a repeat has no lines of its own to change
    expect(SG.setLine(s, 2, 0, 'x')).toBe(false);
    expect(SG.setTarget(s, 2, 'scheme', 'AA')).toBe(false);
    expect(SG.unlinkSection(s, 2)).toBe(true);
    expect(SG.unlinkSection(s, 2)).toBe(false);
    SG.setLine(s, 2, 1, 'let go');
    expect(texts(s)[0]).toEqual(['Hold tight', 'hold on']);
    expect(texts(s)[2]).toEqual(['Hold tight', 'let go']);
  });
  it('the kind changes, and a repeat changes with it; fields are held to their lengths; targets are read as typed', () => {
    const s = make(['chorus', 'a']);
    SG.repeatSection(s, 0);
    expect(SG.setKind(s, 0, 'bridge')).toBe(true);
    expect(SG.setKind(s, 0, 'nope')).toBe(false);
    expect(s.sections.map(x => x.kind)).toEqual(['bridge', 'bridge']);
    SG.setField(s, 0, 'job', 'j'.repeat(999));
    SG.setField(s, 0, 'who', 'w'.repeat(999));
    SG.setField(s, 0, 'note', 'n'.repeat(999));
    expect([s.sections[0].job.length, s.sections[0].who.length, s.sections[0].note.length]).toEqual([
      SG.SONG_MAX.job,
      SG.SONG_MAX.field,
      SG.SONG_MAX.note
    ]);
    expect(SG.setField(s, 9, 'job', 'x')).toBe(false);
    expect([SG.schemeText('a b-a b!'), SG.schemeText('x'.repeat(99)).length]).toEqual(['ABAB', SG.SONG_MAX.scheme]);
    expect([SG.sylText('8-6-8-6'), SG.sylText('8, 99, 0, six, 6'), SG.sylText('')]).toEqual([[8, 6, 8, 6], [8, 6], []]);
  });
  it('a section is taken out: its first repeat inherits the words, and a song keeps one section', () => {
    const s = make(['verse', 'a'], ['chorus', 'Hold on']);
    SG.setField(s, 1, 'job', 'the point');
    SG.repeatSection(s, 1);
    SG.repeatSection(s, 1, 2);
    expect(SG.removeSection(s, 1)).toBe(true);
    expect([texts(s), SG.sectionNames(s), s.sections[1].job]).toEqual([
      [['a'], ['Hold on'], ['Hold on']],
      ['Verse 1', 'Chorus', 'Chorus (repeat)'],
      'the point'
    ]);
    SG.removeSection(s, 2);
    SG.removeSection(s, 1);
    SG.removeSection(s, 0);
    expect(texts(s)).toEqual([['']]);
    expect(SG.removeSection(s, 5)).toBe(false);
  });
});

describe('structure templates', () => {
  it('each lays out an empty song; a second chorus repeats the first; the blues gets three lines and AAB', () => {
    const kinds = (id: string): string[] => {
      const s = SG.newSong('t');
      expect(SG.applyTemplate(s, id)).toBe(true);
      return SG.sectionNames(s);
    };
    expect(kinds('vc')).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus (repeat)']);
    expect(kinds('vcb')).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus (repeat)', 'Bridge', 'Chorus (repeat)']);
    expect(kinds('aaba')).toEqual(['Verse 1', 'Verse 2', 'Bridge', 'Verse 3']);
    expect(kinds('blank')).toEqual(['Verse 1']);
    const b = SG.newSong('b');
    SG.applyTemplate(b, 'blues');
    expect(b.sections.map(x => [x.scheme, x.lines.length])).toEqual([
      ['AAB', 3],
      ['AAB', 3],
      ['AAB', 3]
    ]);
    expect(SG.applyTemplate(b, 'nope')).toBe(false);
    expect(SG.TEMPLATES.map(t => t[0])).toEqual(['vc', 'vcb', 'aaba', 'blues', 'blank']);
  });
  it('nothing written is lost: sections take their places by kind and the rest go to the end', () => {
    const s = make(['chorus', 'Hold on'], ['verse', 'one'], ['bridge', 'aside'], ['verse', 'two'], ['verse', 'three'], ['outro', '']);
    SG.setField(s, 5, 'job', 'fade');
    SG.applyTemplate(s, 'vc');
    expect(texts(s)).toEqual([['one'], ['Hold on'], ['two'], ['Hold on'], ['aside'], ['three'], ['']]);
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus (repeat)', 'Bridge', 'Verse 3', 'Outro']);
    // laid out again, and as another shape: still every word
    SG.applyTemplate(s, 'vc');
    SG.applyTemplate(s, 'aaba');
    expect(texts(s)).toEqual([['one'], ['two'], ['aside'], ['three'], ['Hold on'], ['']]);
    // blank clears the empty sections away, and only those
    SG.addSection(s, 'verse');
    SG.applyTemplate(s, 'blank');
    expect(texts(s)).toEqual([['one'], ['two'], ['aside'], ['three'], ['Hold on'], ['']]);
    expect(s.sections[5].job).toBe('fade');
  });
});

describe('notes, brainstorm, scraps and kept words', () => {
  it('the notes pad is held to its length', () => {
    const s = SG.newSong('t');
    SG.setNotes(s, 'n'.repeat(9999));
    expect(s.notes.length).toBe(SG.SONG_MAX.notes);
  });
  it('brainstorm: entries are added newest first, none twice; tagged, starred, moved and removed', () => {
    const s = SG.newSong('t');
    expect(SG.addIdea(s, '  wet   pavement ')).toBe(true);
    expect(SG.addIdea(s, 'Wet pavement')).toBe(false);
    expect(SG.addIdea(s, '   ')).toBe(false);
    SG.addIdea(s, 'who left the gate open?', 'question');
    SG.addIdea(s, 'gate', 'nope');
    expect(s.ideas).toEqual([
      { t: 'gate', tag: '', star: false },
      { t: 'who left the gate open?', tag: 'question', star: false },
      { t: 'wet pavement', tag: '', star: false }
    ]);
    SG.starIdea(s, 2);
    SG.starIdea(s, 9);
    SG.tagIdea(s, 2, 'image');
    SG.tagIdea(s, 2, 'nope');
    SG.moveIdea(s, 2, -2);
    SG.moveIdea(s, 0, -1);
    SG.moveIdea(s, 2, 1);
    expect(s.ideas.map(x => [x.t, x.tag, x.star])).toEqual([
      ['wet pavement', 'image', true],
      ['gate', '', false],
      ['who left the gate open?', 'question', false]
    ]);
    SG.dropIdea(s, 1);
    SG.dropIdea(s, 7);
    expect(s.ideas.length).toBe(2);
    for (let i = 0; i < 400; i++) SG.addIdea(s, 'idea ' + i);
    expect(s.ideas.length).toBe(SG.SONG_MAX.ideas);
    expect(SG.addIdea(SG.newSong('x'), 'i'.repeat(999)) && true).toBe(true);
  });
  it('an entry is sent into the song: to its scraps (and stays in the list), or as a line', () => {
    const s = make(['verse', 'one', '']);
    SG.addIdea(s, 'wet pavement', 'image');
    SG.addIdea(s, 'a line of its own', 'phrase');
    expect(SG.ideaToScrap(s, 1)).toBe(true);
    expect(SG.ideaToScrap(s, 1)).toBe(false);
    expect(SG.ideaToScrap(s, 0)).toBe(true);
    expect(SG.ideaToScrap(s, 9)).toBe(false);
    expect(s.scraps).toEqual([
      { t: 'a line of its own', tag: 'line' },
      { t: 'wet pavement', tag: 'image' }
    ]);
    expect(s.ideas.length).toBe(2);
    SG.putLine(s, 0, s.ideas[0].t);
    expect(texts(s)).toEqual([['one', 'a line of its own']]);
  });
  it('scraps: added to a song or to the bin, used as a line (and gone from the list), moved between the two', () => {
    const b = SG.newBook(),
      s = b.songs[0];
    expect(SG.addScrap(s.scraps, 'moths at the bulb', 'image')).toBe(true);
    expect(SG.addScrap(s.scraps, 'Moths at the bulb')).toBe(false);
    expect(SG.addScrap(s.scraps, '')).toBe(false);
    SG.addScrap(b.bin, 'nobody rings after ten', 'overheard', SG.SONG_MAX.bin);
    SG.addScrap(b.bin, 'x', 'nope', SG.SONG_MAX.bin);
    expect(b.bin.map(x => x.tag)).toEqual(['line', 'overheard']);
    expect(SG.moveScrap(b.bin, 1, s.scraps, SG.SONG_MAX.scraps)).toBe(true);
    expect(SG.moveScrap(b.bin, 5, s.scraps, SG.SONG_MAX.scraps)).toBe(false);
    expect([b.bin.length, s.scraps.map(x => x.t)]).toEqual([1, ['nobody rings after ten', 'moths at the bulb']]);
    expect(SG.useScrap(s, s.scraps, 0, 0)).not.toBe(null);
    expect([texts(s), s.scraps.length]).toEqual([[['nobody rings after ten']], 1]);
    expect(SG.useScrap(s, s.scraps, 4, 0)).toBe(null);
    expect(SG.useScrap(s, s.scraps, 0, 9)).toBe(null);
    expect(s.scraps.length).toBe(1);
    for (let i = 0; i < 400; i++) SG.addScrap(s.scraps, 'scrap ' + i);
    expect(s.scraps.length).toBe(SG.SONG_MAX.scraps);
  });
  it('words are kept with the song and let go; key words of rhyme families; findings marked on purpose', () => {
    const s = SG.newSong('t');
    expect([SG.keepWord(s, 'Stone'), SG.keepWord(s, 'don’t'), SG.keepWord(s, 'two words'), SG.keepWord(s, '')]).toEqual([
      true,
      true,
      null,
      null
    ]);
    expect(s.rhymes).toEqual(['stone', "don't"]);
    expect(SG.keepWord(s, 'stone')).toBe(false);
    expect(s.rhymes).toEqual(["don't"]);
    expect([SG.famWord(s, 'Light'), SG.famWord(s, 'not one'), SG.famWord(s, 'light')]).toEqual([true, false, true]);
    expect(s.fams).toEqual([]);
    for (let i = 0; i < 30; i++) SG.famWord(s, 'w' + 'a'.repeat(i + 1));
    expect(s.fams.length).toBe(SG.SONG_MAX.fams);
    SG.okFinding(s, 'rep:stone');
    SG.okFinding(s, 'stock:x1:time will tell');
    SG.okFinding(s, 'rep:stone');
    SG.okFinding(s, '');
    expect(s.ok).toEqual(['stock:x1:time will tell']);
    for (let i = 0; i < 400; i++) SG.okFinding(s, 'k' + i);
    expect([s.ok.length, s.ok[s.ok.length - 1]]).toEqual([SG.SONG_MAX.ok, 'k399']);
  });
});

describe('songs from a save', () => {
  it('what is missing or not a song at all becomes one empty song', () => {
    for (const x of [undefined, null, 'x', 7, [], {}, { songs: 'x' }, { songs: [null, 3, 'x', []] }]) {
      const b = SG.cleanBook(x);
      expect(b.songs.map(s => [s.name, s.sections.map(q => q.lines.map(l => l.t))])).toEqual([['Song 1', [['']]]]);
      expect(b.bin).toEqual([]);
    }
  });
  it('a song worked on in every way is kept whole', () => {
    const b = SG.newBook(),
      s = b.songs[0];
    SG.pasteText(s, 0, 0, 0, 0, 'The moon was low\nabove the hill\n\nChorus\nHold on');
    SG.repeatSection(s, 1);
    SG.keepVersion(s, 0, 0);
    SG.setLineNote(s, 0, 1, 'note');
    SG.setChord(s.sections[0].lines[0], 4, 'Am');
    SG.nudgeLine(s, 0, 0, -1);
    SG.setField(s, 0, 'job', 'scene');
    SG.setField(s, 0, 'who', 'she');
    SG.setTarget(s, 0, 'scheme', 'AB');
    SG.setTarget(s, 0, 'syl', '4-4');
    SG.setNotes(s, 'about a mill');
    SG.addIdea(s, 'wheel', 'word');
    SG.starIdea(s, 0);
    SG.addScrap(s.scraps, 'grey water', 'image');
    SG.addScrap(b.bin, 'overheard on a bus', 'overheard', SG.SONG_MAX.bin);
    SG.keepWord(s, 'hill');
    SG.famWord(s, 'low');
    SG.okFinding(s, 'rep:moon');
    Object.assign(s, { name: 'Mill song', status: 'drafting', hook: 'last', prog: 'My blues' });
    SG.addSong(b);
    expect(SG.cleanBook(plain(b))).toEqual(b);
    // and a new line after a load gets an id no other has
    const again = SG.cleanBook(plain(b)).songs[0];
    SG.splitLine(again, 0, 0, 3);
    const ids = again.sections.flatMap(x => [x.id, ...x.lines.map(l => l.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('each part is checked: kinds, lengths, counts, chords, ids, repeats that point nowhere', () => {
    const s = SG.cleanSong(
      {
        name: 7,
        status: 'famous',
        n: 'x',
        sections: [
          null,
          'x',
          {
            id: 'x1',
            kind: 'nope',
            label: 9,
            job: 'j'.repeat(999),
            scheme: 'a-b a!',
            syl: [8, 'x', 0, 99, 6],
            rep: 'x1',
            lines: [
              null,
              'bare',
              { t: 5 },
              {
                id: 'x1',
                t: 'The moon\nwas low' + 'x'.repeat(999),
                alts: ['ok', 7, '', 'a'.repeat(999)],
                note: 4,
                nudge: 99,
                ch: [
                  { at: 4, c: 'am' },
                  { at: 4, c: 'F' },
                  { at: -1, c: 'C' },
                  { at: 2.5, c: 'C' },
                  { at: 9, c: '<b>' },
                  'x',
                  { at: 0, c: 'G' }
                ]
              },
              { id: 'x2', t: 'second' },
              { id: 'x2', t: 'same id' }
            ]
          },
          { id: 'x7', kind: 'chorus', rep: 'gone', lines: 'x' },
          { id: 'x8', kind: 'chorus', rep: 'x7', lines: [{ t: 'ignored' }] },
          { id: 'x9', kind: 'chorus', rep: 'x8' }
        ],
        rhymes: ['ok', 'Not OK', 5, 'ok'],
        notes: 3,
        ideas: [{ t: ' ' }, { t: 'i', tag: 'nope', star: 'yes' }, 'x'],
        scraps: [{ t: 's', tag: 'nope' }, { tag: 'image' }],
        fams: ['low', 'low', 'two words'],
        hook: 'middle',
        prog: 5,
        ok: ['k', 7, '', 'x'.repeat(999)]
      },
      'Song 4'
    ) as SG.Song;
    expect([s.name, s.status, s.notes, s.hook, s.prog]).toEqual(['Song 4', 'idea', '', '', '']);
    const a = s.sections[0],
      l = a.lines[0];
    expect([a.kind, a.label, a.job.length, a.scheme, a.syl, a.rep]).toEqual(['verse', '', SG.SONG_MAX.job, 'ABA', [8, 6], '']);
    expect([l.t.length, l.t.slice(0, 16), l.note, l.nudge]).toEqual([SG.SONG_MAX.text, 'The moon was low', '', 8]);
    expect(l.alts.map(x => x.length)).toEqual([2, SG.SONG_MAX.text]);
    expect(l.ch).toEqual([
      { at: 0, c: 'G' },
      { at: 4, c: 'Am' }
    ]);
    expect(a.lines.map(x => x.t.slice(0, 7))).toEqual(['The moo', 'second', 'same id']);
    // the chorus whose source is gone has its own (empty) line; the two that repeat it, or a repeat of a repeat, are sorted out
    expect(s.sections.map(x => [x.kind, x.rep, x.lines.length])).toEqual([
      ['verse', '', 3],
      ['chorus', '', 1],
      ['chorus', 'x7', 0],
      ['chorus', '', 1]
    ]);
    const ids = s.sections.flatMap(x => [x.id, ...x.lines.map(q => q.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every(id => /^x\d+$/.test(id))).toBe(true);
    expect(s.n).toBeGreaterThanOrEqual(Math.max(...ids.map(id => +id.slice(1))));
    expect([s.rhymes, s.ideas, s.scraps, s.fams, s.ok]).toEqual([
      ['ok'],
      [{ t: 'i', tag: '', star: false }],
      [{ t: 's', tag: 'line' }],
      ['low'],
      ['k']
    ]);
    expect(SG.cleanSong('x', 'n')).toBe(null);
    expect(SG.cleanSong(null, 'n')).toBe(null);
    // cleaning what was cleaned changes nothing
    expect(SG.cleanSong(plain(s), 'x')).toEqual(s);
  });
  it('nothing is kept past its limit: songs, sections, lines in a section and in a song, lists, the bin', () => {
    const line = { t: 'w' },
      sec = { kind: 'verse', lines: Array.from({ length: 200 }, () => line) },
      big = {
        songs: Array.from({ length: 60 }, (_, i) => ({
          name: 'S' + i,
          sections: Array.from({ length: 60 }, () => sec),
          rhymes: Array.from({ length: 999 }, (_, k) => 'w' + 'a'.repeat(k % 30) + 'b'.repeat(Math.floor(k / 30))),
          ideas: Array.from({ length: 999 }, (_, k) => ({ t: 'i' + k })),
          scraps: Array.from({ length: 999 }, (_, k) => ({ t: 's' + k })),
          ok: Array.from({ length: 999 }, (_, k) => 'k' + k)
        })),
        bin: Array.from({ length: 999 }, (_, k) => ({ t: 'b' + k }))
      };
    const b = SG.cleanBook(big),
      s = b.songs[0];
    expect([b.songs.length, b.bin.length]).toEqual([SG.SONG_MAX.songs, SG.SONG_MAX.bin]);
    expect(s.sections.length).toBe(SG.SONG_MAX.sections);
    expect(s.sections[0].lines.length).toBe(SG.SONG_MAX.lines);
    expect(s.sections.reduce((n, x) => n + x.lines.length, 0)).toBeLessThanOrEqual(SG.SONG_MAX.songLines + SG.SONG_MAX.sections);
    expect([s.rhymes.length <= SG.SONG_MAX.rhymes, s.ideas.length, s.scraps.length, s.ok.length]).toEqual([
      true,
      SG.SONG_MAX.ideas,
      SG.SONG_MAX.scraps,
      SG.SONG_MAX.ok
    ]);
    const ids = s.sections.flatMap(x => [x.id, ...x.lines.map(q => q.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('songs of the build before sections (99c4e80)', () => {
  // the settings exactly as that build saved them, made by running its own loadState (tests/reference/prefs-99c4e80.json)
  const saved = JSON.parse(readFileSync(new URL('./reference/prefs-99c4e80.json', import.meta.url), 'utf8'));
  it('each draft becomes a song: its text cut into sections at blank lines and headings, its name and kept rhymes as they were', () => {
    expect(saved.nb.drafts.length).toBe(3);
    const b = SG.loadBook(null, saved.nb);
    expect(b.songs.map(s => [s.name, s.status, s.rhymes])).toEqual([
      ['Song 1', 'idea', []],
      ['Mill song', 'drafting', ['hill', 'still', "don't"]],
      ['Untitled waltz', 'drafting', ['line']]
    ]);
    const s = b.songs[1];
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Bridge']);
    expect(texts(s)).toEqual([
      ['The moon was low above the hill', 'The water turned the wheel'],
      ['Hold on, hold on', 'The river knows the way'],
      ['The miller slept beside the door', 'And dreamed about the sea'],
      ['Nobody asked the stones']
    ]);
    // every word of the old text is still there, in order
    const words = (t: string): string[] => t.split(/\s+/).filter(w => w && !SG.heading(w));
    expect(words(SG.wordsText(s))).toEqual(words(saved.nb.drafts[1].text));
    expect(texts(b.songs[0])).toEqual([['']]);
    expect(texts(b.songs[2])).toEqual([['One line only']]);
    // the migrated songs are whole songs: a load keeps them as they are
    expect(SG.cleanBook(plain(b))).toEqual(b);
  });
  it('the settings keep the tool, the word, the song on show and the title bank; the drafts leave the settings', () => {
    const S = loadState(saved);
    expect([S.nb.tool, S.nb.word, S.nb.cur]).toEqual(['meter', 'stone', 1]);
    expect(S.nb.titles).toEqual(saved.nb.titles);
    expect('drafts' in S.nb).toBe(false);
    expect([S.nb.look, S.nb.show, S.nb.step]).toEqual(['page', ['counts', 'stress'], 'spark']);
    // everything else of the settings is as that build left it
    // (the Jam page's parts came after that build: they load as none chosen, and are left out of the comparison)
    expect(S.jam.parts).toEqual({ bass: '', chords: '', arps: '', show: 'notes' });
    // (so did the Song map's choices: they load as a new visitor has them, and are left out too)
    expect(S.sm).toEqual({ look: 'timeline', speed: 1, when: 'bar', mine: false, lcount: false });
    const rest = (x: Record<string, unknown>): Record<string, unknown> => {
      const jam = { ...(x.jam as Record<string, unknown>) },
        out: Record<string, unknown> = { ...x, nb: null, jam };
      delete jam.parts;
      // (and the sheet of the Jam page's reference panel: it loads as Jamming)
      delete jam.sheet;
      delete out.sm;
      return out;
    };
    expect(rest(S as unknown as Record<string, unknown>)).toEqual(rest(saved));
  });
  it('songs saved under their own key win over old drafts; old drafts are used only when there is no such key', () => {
    const own = SG.newBook();
    own.songs[0].name = 'Kept';
    expect(SG.loadBook(plain(own), saved.nb).songs.map(s => s.name)).toEqual(['Kept']);
    expect(SG.loadBook(undefined, undefined).songs.map(s => s.name)).toEqual(['Song 1']);
    expect(SG.loadBook('damaged', { drafts: 'x' }).songs.length).toBe(1);
    // damaged drafts: what is a draft is kept, each held to the old limits
    const b = SG.loadBook(null, { drafts: [null, { name: '', text: 'a\n\nb', rhymes: ['ok', 'Not OK', 4] }, { name: 7, text: 9 }, 'x'] });
    expect(b.songs.map(s => [s.name, texts(s), s.rhymes])).toEqual([
      ['Song 1', [['a'], ['b']], ['ok']],
      ['Song 2', [['']], []]
    ]);
    const many = SG.loadBook(null, { drafts: Array.from({ length: 99 }, (_, i) => ({ name: 'd' + i, text: 't', rhymes: [] })) });
    expect(many.songs.length).toBe(SG.SONG_MAX.songs);
  });
});

describe('export', () => {
  it('a line as two lines of a chord sheet: each chord starts over its place', () => {
    expect(
      SG.chordLines('The moon was low above the hill', [
        { at: 4, c: 'Am' },
        { at: 17, c: 'F' }
      ])
    ).toEqual(['    Am           F', 'The moon was low above the hill']);
    expect(SG.chordLines('no chords', [])).toEqual(['', 'no chords']);
    // chords that would run into each other: the words are spread, with hyphens inside a word
    const [top, words] = SG.chordLines('Hallelujah now', [
      { at: 0, c: 'Cmaj7' },
      { at: 2, c: 'Dm7' },
      { at: 11, c: 'G' }
    ]);
    expect([top, words]).toEqual(['Cmaj7 Dm7      G', 'Ha----llelujah now']);
    [
      ['Cmaj7', 0],
      ['Dm7', 6],
      ['G', 15]
    ].forEach(([c, at]) => expect(top.slice(at as number, (at as number) + (c as string).length)).toBe(c));
    // a chord past the end of the words, and two chords between words
    expect(SG.chordLines('Hold on', [{ at: 7, c: 'G7' }])).toEqual(['       G7', 'Hold on']);
    expect(
      SG.chordLines('a b', [
        { at: 0, c: 'Am7' },
        { at: 2, c: 'D' }
      ])
    ).toEqual(['Am7 D', 'a   b']);
  });
  it('the song as text: its title, a heading over each section, repeats written out, empty lines left out; with chords when asked', () => {
    const s = make(['verse', 'The moon was low', '', 'above the hill'], ['chorus', 'Hold on']);
    s.name = 'Mill song';
    SG.repeatSection(s, 1);
    SG.setChord(s.sections[0].lines[0], 4, 'Am');
    expect(SG.exportText(s)).toBe(
      'Mill song\n\n[Verse 1]\nThe moon was low\nabove the hill\n\n[Chorus]\nHold on\n\n[Chorus (repeat)]\nHold on\n'
    );
    expect(SG.exportText(s, true)).toBe(
      'Mill song\n\n[Verse 1]\n    Am\nThe moon was low\nabove the hill\n\n[Chorus]\nHold on\n\n[Chorus (repeat)]\nHold on\n'
    );
    expect(SG.exportText(SG.newSong(''))).toBe('[Verse 1]\n');
    expect([SG.fileName(s, false), SG.fileName(s, true), SG.fileName(SG.newSong('??/\\'), false)]).toEqual([
      'Mill-song.txt',
      'Mill-song-chords.txt',
      'song.txt'
    ]);
  });
});
