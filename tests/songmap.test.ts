// Song maps: what a map adds to a song, how a map becomes the bars the band plays, every way of steering it while it
// plays, who plays in each bar, the chart as text, and that the map and the lyric are one list of sections.
import { describe, it, expect } from 'vitest';
import * as SM from '../src/songmap';
import * as SG from '../src/songs';
import { GROOVES } from '../src/data';
import type { ProgItem } from '../src/state';
import type { ProgNote } from '../src/prog';

const it4 = (semi: number, q = 'maj', b = 4): ProgItem => ({
  semi,
  iv: ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'][semi],
  q,
  b
});
/** A session in A minor: Am F C G, a bar each. */
const SESS: SM.Sess = { key: 'A', mode: 'aeolian', tempo: 120, items: [it4(0, 'min'), it4(8), it4(3), it4(10)] };
/** A song with the given sections: [kind, bars, times]. */
function song(secs: [string, number, number][] = []): SG.Song {
  const s = SG.newSong('Test');
  s.sections = [];
  secs.forEach(([kind, bars, times]) => {
    const i = SG.addSection(s, kind);
    s.sections[i].map = { ...SM.newSecMap(kind), bars, times };
  });
  if (!s.sections.length) SG.addSection(s, 'verse');
  return s;
}
const plain = <X>(x: X): X => JSON.parse(JSON.stringify(x));
/** A bar as "section:time:bar", counted from 1 as a player counts ("c" a bar counted in, "end" the last chord). */
const tag = (s: SG.Song, b: SM.SeqBar): string =>
  b.type === 'count' ? 'c' : b.type === 'end' ? 'end' : `${SM.names(s)[b.si]}:${b.rep + 1}:${b.bar + 1}${b.tag ? 't' : ''}`;
/** Play a song bar by bar; `during` is called before each bar is asked for and may change the wishes. */
function run(
  s: SG.Song,
  o: { from?: number; count?: number; steer?: SM.Steer; max?: number; during?: (n: number, steer: SM.Steer, st: SM.SeqState) => void } = {}
): string[] {
  const steer = o.steer || SM.newSteer(),
    st = SM.seqStart(s, o.from || 0, o.count ?? 0),
    out: string[] = [];
  for (let n = 0; n < (o.max || 400); n++) {
    if (o.during) o.during(n, steer, st);
    const b = SM.seqNext(s, st, steer);
    if (!b) break;
    out.push(tag(s, b));
  }
  return out;
}
const bars = (name: string, n: number, time = 1): string[] => Array.from({ length: n }, (_x, i) => `${name}:${time}:${i + 1}`);

describe('what a map adds to a song', () => {
  it('a new song has a map: eight bars a section, once, everyone in but the lead line, intensity 3, the session’s key and tempo', () => {
    const s = SG.newSong('New');
    expect(s.sections[0].map).toEqual({
      bars: 8,
      times: 1,
      src: 'verse',
      own: [],
      level: 3,
      mix: { drums: 2, bass: 2, keys: 2, guitar: 2, lead: 0, you: 2 },
      feel: '',
      cue: '',
      notes: {}
    });
    expect(s.map).toEqual({ key: '', mode: '', tempo: 0, count: 1, ending: 'home', progs: {} });
    expect(SM.keyOf(s, SESS)).toEqual({ key: 'A', mode: 'aeolian' });
    expect(SM.tempoOf(s, SESS)).toBe(120);
    expect(SM.itemsOf(s, s.sections[0], SESS)).toBe(SESS.items);
  });
  it('a song saved before maps loads with those defaults, and its words are untouched', () => {
    const old = {
      name: 'Old one',
      status: 'drafting',
      n: 9,
      sections: [
        { id: 'x1', kind: 'verse', lines: [{ id: 'x2', t: 'First line of the verse' }] },
        { id: 'x3', kind: 'chorus', lines: [{ id: 'x4', t: 'The chorus line' }] },
        { id: 'x5', kind: 'chorus', rep: 'x3', lines: [] }
      ],
      notes: 'keep it slow'
    };
    const s = SG.cleanSong(old, 'Song 1') as SG.Song;
    expect(s.sections.map(x => [x.map.bars, x.map.times, x.map.level, x.map.src])).toEqual([
      [8, 1, 3, 'verse'],
      [8, 1, 3, 'chorus'],
      [8, 1, 3, 'chorus']
    ]);
    s.sections.forEach(x => expect(x.map.mix).toEqual(SM.newMix()));
    expect(s.sections.every(x => SM.itemsOf(s, x, SESS) === SESS.items)).toBe(true);
    expect(s.map).toEqual(SM.newSongMap());
    expect(s.sections[0].lines[0].t).toBe('First line of the verse');
    expect(s.notes).toBe('keep it slow');
    expect(SM.starts(s).total).toBe(24);
    // saved again and loaded again it is the same song
    expect(SG.cleanSong(plain(s), 'x')).toEqual(s);
  });
  it('a damaged map is put right or dropped, never kept as it is', () => {
    const m = SM.cleanSecMap(
      {
        bars: 9999,
        times: -3,
        src: 'nonsense',
        own: [{ semi: 99, q: 'maj' }, { semi: 5, q: 'maj', b: 1000 }, 'x', null, { semi: 0, q: 'no such chord' }],
        level: 'loud',
        mix: { drums: 7, bass: -1, keys: 'in', guitar: 1.4, lead: null },
        feel: 12,
        cue: 'a\ncue ' + 'x'.repeat(500),
        notes: { all: 'n'.repeat(900), drums: '   ', nobody: 'x', bass: 5 }
      },
      'chorus'
    );
    expect(m.bars).toBe(SM.MAP_MAX.bars);
    expect(m.times).toBe(1);
    expect(m.src).toBe('chorus');
    expect(m.own).toEqual([{ semi: 5, iv: '4', q: 'maj', b: SM.MAP_MAX.beats }]);
    expect(m.level).toBe(3);
    expect(m.mix).toEqual({ drums: 3, bass: 0, keys: 2, guitar: 1, lead: 0, you: 2 });
    expect(m.feel).toBe('');
    expect(m.cue.length).toBe(SM.MAP_MAX.cue);
    expect(m.cue).not.toMatch(/\n/);
    expect(Object.keys(m.notes)).toEqual(['all']);
    expect(m.notes.all.length).toBe(SM.MAP_MAX.note);
    const g = SM.cleanSongMap({
      key: 'H',
      mode: 'major',
      tempo: 9000,
      count: 17,
      ending: 'explode',
      progs: { verse: 'no', chorus: [it4(0), 7], nokind: [it4(0)] }
    });
    expect(g).toEqual({ key: '', mode: '', tempo: 0, count: 2, ending: 'home', progs: { chorus: [it4(0)] } });
    expect(SM.cleanSongMap({ key: 'Eb', mode: 'dorian', tempo: 96.4, count: 0, ending: 'rit' })).toEqual({
      key: 'Eb',
      mode: 'dorian',
      tempo: 96,
      count: 0,
      ending: 'rit',
      progs: {}
    });
    // a key without a mode it knows is the session's
    expect(SM.cleanSongMap({ key: 'C', mode: 'sideways' }).key).toBe('');
  });
  it('anything at all in place of a map loads as a new one, and a book of rubbish still gives a song that plays', () => {
    const junk: unknown[] = [
      null,
      undefined,
      0,
      1,
      'map',
      [],
      [1, 2],
      true,
      { bars: {} },
      { mix: [] },
      { notes: 'x' },
      { own: {} },
      { progs: [] }
    ];
    junk.forEach(j => {
      expect(SM.cleanSecMap(j, 'verse').bars).toBeGreaterThan(0);
      expect(SM.cleanSongMap(j).ending).toBe('home');
      const s = SG.cleanSong({ name: 'J', map: j, sections: [{ kind: 'verse', map: j, lines: [{ t: 'a' }] }, j] }, 'J') as SG.Song;
      expect(SM.playThrough(s).length).toBeGreaterThan(8);
      expect(() => SM.chartText(s, SESS)).not.toThrow();
      expect(() => SM.formPlan(s, SESS)).not.toThrow();
    });
    const b = SG.cleanBook({ songs: [{ sections: 5, map: 5 }, 'x', { name: 'ok', sections: [{ map: { bars: 4 } }] }] });
    expect(b.songs.map(s => s.sections[0].map.bars)).toEqual([8, 4]);
  });
  it('no more than the limits: 32 bars, 4 times, 16 chords of 16 beats, notes of 200 letters', () => {
    const s = song([['verse', 8, 1]]);
    SM.setBars(s, 0, 500);
    SM.setTimes(s, 0, 50);
    SM.setLevel(s, 0, 50);
    expect([s.sections[0].map.bars, s.sections[0].map.times, s.sections[0].map.level]).toEqual([32, 4, 5]);
    SM.setBars(s, 0, 0);
    SM.setLevel(s, 0, -4);
    expect([s.sections[0].map.bars, s.sections[0].map.level]).toEqual([1, 1]);
    for (let i = 0; i < 40; i++) SM.addChord(s, 0, 0, SESS);
    expect(s.map.progs.verse.length).toBe(SM.MAP_MAX.chords);
    SM.setBeats(s, 0, 0, 99, SESS);
    expect(s.map.progs.verse[0].b).toBe(16);
    SM.setNote(s, 0, 'bass', 'n'.repeat(999));
    expect(s.sections[0].map.notes.bass.length).toBe(200);
    expect(SM.setNote(s, 0, 'nobody', 'x')).toBe(false);
    expect(SM.setBars(s, 7, 4)).toBe(false);
  });
});

describe('names, letters and time', () => {
  it('verses are always numbered, other kinds when there are several; a repeat is a section of its own', () => {
    const s = song([
      ['intro', 4, 1],
      ['verse', 8, 1],
      ['chorus', 8, 1],
      ['verse', 8, 1],
      ['chorus', 8, 1],
      ['bridge', 8, 1],
      ['other', 8, 1]
    ]);
    s.sections[6].label = 'Solo';
    expect(SM.names(s)).toEqual(['Intro', 'Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2', 'Bridge', 'Solo']);
    SG.repeatSection(s, 2, 6);
    expect(SM.names(s)[7]).toBe('Chorus 3');
    expect(SG.sectionNames(s)[7]).toMatch(/repeat/);
  });
  it('rehearsal letters run A to Z and on', () => {
    expect([0, 1, 25, 26, 27].map(SM.letter)).toEqual(['A', 'B', 'Z', 'AA', 'AB']);
  });
  it('the running time follows the bars and the tempo', () => {
    expect(SM.seconds(72, 84)).toBeCloseTo(205.71, 1);
    expect(SM.clock(SM.seconds(72, 84))).toBe('3:26');
    expect(SM.clock(5)).toBe('0:05');
  });
});

describe('the form: every bar in order', () => {
  it('repeats are written out, and each section starts where the one before ends', () => {
    const s = song([
      ['intro', 2, 1],
      ['verse', 4, 2],
      ['chorus', 3, 1]
    ]);
    const f = SM.expand(s);
    expect(f.map(b => `${b.si}.${b.rep}.${b.bar}`)).toEqual([
      '0.0.0',
      '0.0.1',
      '1.0.0',
      '1.0.1',
      '1.0.2',
      '1.0.3',
      '1.1.0',
      '1.1.1',
      '1.1.2',
      '1.1.3',
      '2.0.0',
      '2.0.1',
      '2.0.2'
    ]);
    expect(f.map(b => b.n)).toEqual(f.map((_b, i) => i));
    expect(SM.starts(s)).toEqual({ at: [0, 2, 10], total: 13 });
  });
  it('a progression goes round inside its section, bar by bar', () => {
    const one = (items: ProgItem[], n: number): string[] =>
      Array.from({ length: n }, (_x, b) =>
        SM.barSlices(items, b)
          .map(x => `${x.ci}@${x.at}:${x.from}-${x.to}`)
          .join(' ')
      );
    // four chords of a bar each, in six bars
    expect(one(SESS.items, 6)).toEqual(['0@0:0-4', '1@0:0-4', '2@0:0-4', '3@0:0-4', '0@0:0-4', '1@0:0-4']);
    // two chords to a bar, then one of two bars
    expect(one([it4(0, 'maj', 2), it4(5, 'maj', 2), it4(7, 'maj', 8)], 4)).toEqual([
      '0@0:0-2 1@0:2-4',
      '2@0:0-4',
      '2@4:0-4',
      '0@0:0-2 1@0:2-4'
    ]);
    // three beats and five: the bar line cuts the second chord
    expect(one([it4(0, 'maj', 3), it4(5, 'maj', 5)], 2)).toEqual(['0@0:0-3 1@0:3-4', '1@1:0-4']);
    // one chord of two beats goes round twice in every bar
    expect(one([it4(0, 'maj', 2)], 1)).toEqual(['0@0:0-2 0@0:2-4']);
    // every bar is filled exactly, whatever the lengths
    for (const lens of [[1], [3], [5, 2], [16], [1, 1, 1, 7], [6, 6, 6]])
      for (let b = 0; b < 12; b++) {
        const sl = SM.barSlices(
          lens.map(l => it4(0, 'maj', l)),
          b
        );
        expect(sl[0].from).toBe(0);
        expect(sl[sl.length - 1].to).toBe(4);
        sl.forEach((x, k) => k && expect(x.from).toBe(sl[k - 1].to));
      }
    expect(SM.barSlices([], 3)).toEqual([]);
  });
});

describe('progressions: shared by kind until a section is unlinked', () => {
  const s0 = (): SG.Song =>
    song([
      ['verse', 4, 1],
      ['chorus', 4, 1],
      ['verse', 4, 1],
      ['chorus', 4, 1]
    ]);
  const chords = (s: SG.Song, si: number): string[] => SM.itemsOf(s, s.sections[si], SESS).map(x => SM.chordName('A', x));
  it('until it is changed, every section plays the session’s progression', () => {
    const s = s0();
    [0, 1, 2, 3].forEach(i => expect(chords(s, i)).toEqual(['Am', 'F', 'C', 'G']));
    expect(SM.srcText(s, s.sections[0])).toMatch(/Verse progression \(the session/);
    expect(SM.sharedWith(s, 0)).toEqual([2]);
  });
  it('changing the verse progression changes every verse and no chorus; the session is not touched', () => {
    const s = s0(),
      before = plain(SESS);
    expect(SM.setChord(s, 0, 1, 5, 'min', SESS)).toBe(true);
    expect(chords(s, 0)).toEqual(['Am', 'Dm', 'C', 'G']);
    expect(chords(s, 2)).toEqual(['Am', 'Dm', 'C', 'G']);
    expect(chords(s, 1)).toEqual(['Am', 'F', 'C', 'G']);
    expect(SESS).toEqual(before);
    expect(SM.srcText(s, s.sections[0])).toBe('This song: Verse progression');
    // made in verse 2, it shows in verse 1
    SM.dropChord(s, 2, 3, SESS);
    SM.addChord(s, 2, 0, SESS);
    SM.setBeats(s, 2, 0, 2, SESS);
    expect(chords(s, 0)).toEqual(['Am', 'Am', 'Dm', 'C']);
    expect(s.map.progs.verse.map(x => x.b)).toEqual([2, 4, 4, 4]);
  });
  it('an unlinked section has a copy of its own: it no longer follows, and the others no longer follow it', () => {
    const s = s0();
    SM.setChord(s, 0, 0, 5, 'min', SESS);
    expect(SM.unlink(s, 2, SESS)).toBe(true);
    expect(s.sections[2].map.src).toBe('own');
    expect(chords(s, 2)).toEqual(['Dm', 'F', 'C', 'G']);
    SM.setChord(s, 2, 0, 7, 'maj', SESS);
    expect(chords(s, 2)).toEqual(['E', 'F', 'C', 'G']);
    expect(chords(s, 0)).toEqual(['Dm', 'F', 'C', 'G']);
    SM.setChord(s, 0, 1, 10, 'maj', SESS);
    expect(chords(s, 2)).toEqual(['E', 'F', 'C', 'G']);
    expect(SM.sharedWith(s, 2)).toEqual([]);
    expect(SM.sharedWith(s, 0)).toEqual([]);
    expect(SM.unlink(s, 2, SESS)).toBe(false);
    // linked again it follows the verses once more
    expect(SM.link(s, 2, 'verse')).toBe(true);
    expect(chords(s, 2)).toEqual(['Dm', 'G', 'C', 'G']);
    expect(s.sections[2].map.own).toEqual([]);
  });
  it('a section can follow another kind’s progression, and can be started from any progression', () => {
    const s = s0(),
      solo = SM.addSec(s, 'other', -1, 'Solo');
    expect(SM.names(s)[solo]).toBe('Solo');
    SM.link(s, solo, 'chorus');
    SM.startFrom(s, 1, [it4(5), it4(7, '7')]);
    expect(chords(s, solo)).toEqual(['D', 'E7']);
    expect(chords(s, 3)).toEqual(['D', 'E7']);
    expect(SM.linkChoices(s, solo).map(x => x[0])).toEqual(['verse', 'chorus', 'other']);
    // started from a progression, an unlinked section keeps its own copy
    const src = [it4(0, 'min'), it4(10)];
    SM.unlink(s, 0, SESS);
    SM.startFrom(s, 0, src);
    src[0].semi = 3;
    expect(chords(s, 0)).toEqual(['Am', 'G']);
    expect(chords(s, 2)).toEqual(['Am', 'F', 'C', 'G']);
  });
  it('changing a section’s kind moves it to the shared progression of its new kind', () => {
    const s = s0();
    SM.setChord(s, 1, 0, 3, 'maj', SESS);
    SM.setKind(s, 2, 'chorus');
    expect(s.sections[2].map.src).toBe('chorus');
    expect(chords(s, 2)).toEqual(['C', 'F', 'C', 'G']);
    // one that follows another kind, or has its own, stays as it is
    SM.link(s, 0, 'chorus');
    SM.setKind(s, 0, 'bridge');
    expect(s.sections[0].map.src).toBe('chorus');
    // the Notebook changing the kind does the same
    SG.setKind(s, 3, 'outro');
    expect(s.sections[3].map.src).toBe('outro');
  });
  it('a song in its own key names the same chords there', () => {
    const s = s0();
    SM.setKey(s, 'D', 'major');
    SM.setTempo(s, 96);
    expect(SM.sessOf(s, SESS)).toEqual({ ...SESS, key: 'D', mode: 'major', tempo: 96 });
    expect(SM.formPlan(s, SESS)[1].chords).toEqual(['B♭']);
    SM.setKey(s, '', '');
    SM.setTempo(s, 0);
    expect(SM.sessOf(s, SESS)).toEqual(SESS);
    expect(SM.setKey(s, 'C', 'nomode')).toBe(false);
  });
});

describe('the whole form as the band plays it', () => {
  it('each bar has its section, its chord, who plays and how hard, the intensity and the feel', () => {
    const s = song([
      ['intro', 2, 1],
      ['verse', 3, 2]
    ]);
    SM.setMix(s, 0, 'drums', 0);
    SM.setMix(s, 0, 'bass', 1);
    SM.setMix(s, 1, 'guitar', 3);
    SM.setLevel(s, 0, 1);
    SM.setLevel(s, 1, 5);
    SM.setFeel(s, 1, 'Funk 16ths');
    const f = SM.formPlan(s, SESS);
    expect(f.map(b => `${b.name}:${b.rep + 1}:${b.bar + 1} ${b.chords.join('+')} L${b.level} ${b.feel}`)).toEqual([
      'Intro:1:1 Am L1 ',
      'Intro:1:2 F L1 ',
      'Verse 1:1:1 Am L5 Funk 16ths',
      'Verse 1:1:2 F L5 Funk 16ths',
      'Verse 1:1:3 C L5 Funk 16ths',
      'Verse 1:2:1 Am L5 Funk 16ths',
      'Verse 1:2:2 F L5 Funk 16ths',
      'Verse 1:2:3 C L5 Funk 16ths'
    ]);
    expect(f[0].mix.drums).toEqual({ on: false, vel: 0, dens: 0 });
    expect(f[0].mix.bass).toEqual({ on: true, vel: 0.504, dens: -1 });
    expect(f[0].mix.keys).toEqual({ on: true, vel: 0.72, dens: 0 });
    expect(f[2].mix.guitar).toEqual({ on: true, vel: 1.38, dens: 1 });
    expect(f[2].mix.keys).toEqual({ on: true, vel: 1.2, dens: 0 });
    expect(f[2].mix.lead.on).toBe(false);
  });
  it('In at intensity 3 is the band as written; the player’s own part can be muted', () => {
    const s = song([['verse', 2, 1]]),
      m = SM.mixOf(s.sections[0]);
    (['drums', 'bass', 'keys', 'guitar'] as const).forEach(k => expect(m[k]).toEqual({ on: true, vel: 1, dens: 0 }));
    expect(SM.mixOf(s.sections[0], 'guitar').guitar.on).toBe(false);
    expect(SM.mixOf(s.sections[0], 'guitar').keys.on).toBe(true);
    expect(['guitar', 'bass', 'keys'].map(SM.mineOf)).toEqual(['guitar', 'bass', 'keys']);
    // every level at every intensity: louder as either goes up, silent when out
    for (let level = 1; level <= 5; level++) {
      SM.setLevel(s, 0, level);
      const v = [0, 1, 2, 3].map(l => (SM.setMix(s, 0, 'bass', l), SM.mixOf(s.sections[0]).bass.vel));
      expect(v[0]).toBe(0);
      expect(v[1]).toBeLessThan(v[2]);
      expect(v[2]).toBeLessThan(v[3]);
      if (level > 1) expect(v[2]).toBeGreaterThan(SM.INTENSITY[level - 1]);
    }
  });
  it('a tap on a cell goes round Out, Light, In, Full', () => {
    const s = song([['verse', 2, 1]]),
      seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      SM.setMix(s, 0, 'keys');
      seen.push(s.sections[0].map.mix.keys);
    }
    expect(seen).toEqual([3, 0, 1, 2, 3]);
    expect(SM.setMix(s, 0, 'tuba')).toBe(false);
  });
  it('Light thins a bass line and the chords; Full fills the gaps; as written is left alone', () => {
    const bass = [0, 1, 2, 2.5, 3].map(at => ({ m: 40, at, len: 0.9 }));
    expect(SM.thinBass(bass, 0)).toBe(bass);
    expect(SM.thinBass(bass, 1)).toBe(bass);
    expect(SM.thinBass(bass, -1)).toEqual([
      { m: 40, at: 0, len: 1.8 },
      { m: 40, at: 2, len: 1.8 }
    ]);
    expect(SM.thinBass([{ m: 40, at: 1, len: 1 }], -1).length).toBe(1);
    const ch = (at: number, part = 'guitar'): ProgNote => ({ at, len: 0.5, vel: 0.8, part, ms: [48, 52, 55, 60] }),
      notes = [ch(0), ch(1), ch(1.5), ch(2), ch(3), ch(0, 'keys')];
    expect(SM.thinNotes(notes, 0, 4)).toBe(notes);
    expect(SM.thinNotes(notes, -1, 4).map(e => [e.part, e.at, e.len])).toEqual([
      ['guitar', 0, 1.9],
      ['guitar', 2, 1.9],
      ['keys', 0, 1.9]
    ]);
    const full = SM.thinNotes(notes, 1, 4);
    expect(full.slice(0, notes.length)).toEqual(notes);
    expect(full.slice(notes.length).map(e => [e.part, e.at])).toEqual([
      ['guitar', 0.5],
      ['guitar', 2.5],
      ['guitar', 3.5],
      ['keys', 0.5],
      ['keys', 1.5],
      ['keys', 2.5],
      ['keys', 3.5]
    ]);
    full.slice(notes.length).forEach(e => {
      expect(e.vel).toBeLessThan(0.5);
      expect(e.ms).toEqual([60, 55, 52]);
    });
    // a run: Light plays every second note, twice as long
    const runs: ProgNote[] = [0, 0.5, 1, 1.5].map(at => ({ at, len: 0.6, vel: 0.6, part: 'keys', ms: [72], run: true }));
    expect(SM.thinNotes(runs, -1, 4).map(e => [e.at, e.len])).toEqual([
      [0, 1.2],
      [1, 1.2]
    ]);
  });
  it('the drums: Light keeps the beats and the accents, Full adds hi-hats in the gaps and a crash at the top', () => {
    const rock = GROOVES.find(g => g.name === 'Rock')!,
      at = (dens: number, top = false): string[] =>
        Array.from({ length: 16 }, (_x, i) =>
          SM.kitHits(rock, i, dens, top)
            .map(h => h[0] + (h[1] === 1 ? '!' : ''))
            .sort()
            .join('+')
        );
    const plainKit = at(0),
      light = at(-1),
      full = at(1, true);
    // as written: every hit of the grid, accents at full strength
    rock.tracks.kick.forEach((v, i) => expect(plainKit[i].includes('kick')).toBe(!!v));
    expect(plainKit[4]).toBe('chh!+snare!');
    // light: nothing soft off the beat
    light.forEach((h, i) => {
      if (i % 4) expect(h.split('+').every(x => !x || x.endsWith('!'))).toBe(true);
      else expect(h).toBe(plainKit[i]);
    });
    expect(light.join(' ').length).toBeLessThan(plainKit.join(' ').length);
    // full: all of it, and a crash on the first step when the section starts
    expect(full[0]).toContain('ohh');
    expect(at(1)[0]).not.toContain('ohh');
    full.forEach((h, i) => plainKit[i].split('+').forEach(x => x && expect(h).toContain(x)));
    const train = GROOVES.find(g => g.name === 'Train beat')!;
    expect(SM.kitHits(train, 2, 1).map(h => h[0])).toContain('chh');
    expect(SM.kitHits(train, 2, 0).map(h => h[0])).not.toContain('chh');
  });
  it('what changes into the next section, in words', () => {
    const s = song([
      ['verse', 4, 1],
      ['chorus', 4, 1]
    ]);
    SM.setMix(s, 0, 'drums', 0);
    SM.setMix(s, 1, 'lead', 3);
    SM.setMix(s, 1, 'bass', 1);
    SM.setMix(s, 1, 'you', 3);
    expect(SM.changes(s.sections[0], s.sections[1])).toBe('Drums in, bass light, lead full');
    expect(SM.changes(s.sections[0], s.sections[0])).toBe('');
    expect(SM.bandText(s.sections[1])).toBe('Drums in · Bass light · Keys in · Guitar in · Lead full · You full');
  });
});

describe('the sequencer: which bar comes next', () => {
  const s3 = (): SG.Song =>
    song([
      ['intro', 2, 1],
      ['verse', 4, 2],
      ['chorus', 3, 1],
      ['outro', 2, 1]
    ]);
  const whole = [...bars('Intro', 2), ...bars('Verse 1', 4), ...bars('Verse 1', 4, 2), ...bars('Chorus', 3), ...bars('Outro', 2), 'end'];
  it('with nothing asked it plays the form once, the last chord, and stops', () => {
    const s = s3();
    expect(run(s)).toEqual(whole);
    // the bars are those of the form, in order
    const st = SM.seqStart(s, 0, 0),
      ns: number[] = [];
    for (let b = SM.seqNext(s, st, SM.newSteer()); b && b.type === 'bar'; b = SM.seqNext(s, st, SM.newSteer())) ns.push(b.n);
    expect(ns).toEqual(SM.expand(s).map(b => b.n));
    // and once it is over it stays over
    expect(SM.seqNext(s, st, SM.newSteer())).toBeNull();
    expect(SM.seqNext(s, st, SM.newSteer())).toBeNull();
  });
  it('the count-in: the song’s own number of bars, or none', () => {
    const s = s3();
    expect(run(s, { count: 1 })).toEqual(['c', ...whole]);
    expect(run(s, { count: 2 }).slice(0, 3)).toEqual(['c', 'c', 'Intro:1:1']);
    SM.setCount(s, 2);
    expect(SM.playThrough(s).filter(b => b.type === 'count').length).toBe(2);
    SM.setCount(s, 0);
    expect(SM.playThrough(s)[0].type).toBe('bar');
  });
  it('starting from a section plays from its first bar to the end', () => {
    const s = s3();
    expect(run(s, { from: 2 })).toEqual([...bars('Chorus', 3), ...bars('Outro', 2), 'end']);
    expect(run(s, { from: 1, count: 1 }).slice(0, 2)).toEqual(['c', 'Verse 1:1:1']);
    expect(run(s, { from: 99 })).toEqual([...bars('Outro', 2), 'end']);
  });
  it('how many bars are left is known when nothing goes round', () => {
    const s = s3(),
      st = SM.seqStart(s, 0, 0),
      left: number[] = [];
    for (let b = SM.seqNext(s, st, SM.newSteer()); b; b = SM.seqNext(s, st, SM.newSteer())) left.push(b.left);
    expect(left).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    const steer = { ...SM.newSteer(), stay: true },
      st2 = SM.seqStart(s, 0, 0);
    expect((SM.seqNext(s, st2, steer) as SM.SeqBar).left).toBe(Infinity);
  });
  it('a loop goes round its range of sections, repeats and all, for as long as it is on', () => {
    const s = s3(),
      steer = SM.newSteer();
    steer.loop = { from: s.sections[1].id, to: s.sections[2].id, count: false };
    const round = [...bars('Verse 1', 4), ...bars('Verse 1', 4, 2), ...bars('Chorus', 3)];
    expect(run(s, { from: 1, steer, max: 33 })).toEqual([...round, ...round, ...round]);
    // started above the loop it plays into it and then goes round
    expect(run(s, { steer, max: 2 + 22 })).toEqual([...bars('Intro', 2), ...round, ...round]);
    // the range reads the same either way round, and is one section when both ends are the same
    steer.loop = { from: s.sections[2].id, to: s.sections[1].id, count: false };
    expect(SM.loopRange(s, steer)).toEqual([1, 2]);
    steer.loop = { from: s.sections[2].id, to: s.sections[2].id, count: false };
    expect(run(s, { from: 2, steer, max: 7 })).toEqual([...bars('Chorus', 3), ...bars('Chorus', 3), 'Chorus:1:1']);
  });
  it('a loop with a count-in: one bar is counted before each time round', () => {
    const s = s3(),
      steer = SM.newSteer();
    steer.loop = { from: s.sections[2].id, to: s.sections[3].id, count: true };
    const round = [...bars('Chorus', 3), ...bars('Outro', 2)];
    expect(run(s, { from: 2, count: 1, steer, max: 19 })).toEqual(['c', ...round, 'c', ...round, 'c', ...round, 'c']);
  });
  it('switching the loop off lets the song run on to its end; a loop whose section is gone is no loop', () => {
    const s = s3(),
      steer = SM.newSteer();
    steer.loop = { from: s.sections[0].id, to: s.sections[0].id, count: false };
    const got = run(s, { steer, during: n => n === 5 && (steer.loop = null) });
    expect(got).toEqual([...bars('Intro', 2), ...bars('Intro', 2), ...whole]);
    steer.loop = { from: 'gone', to: s.sections[0].id, count: false };
    expect(SM.loopRange(s, steer)).toBeNull();
    expect(run(s, { steer })).toEqual(whole);
  });
  it('go next on the next bar line: the section sounding is left at once, and the wish is used up', () => {
    const s = s3(),
      steer = SM.newSteer();
    const got = run(s, { steer, during: n => n === 3 && (steer.next = { id: s.sections[3].id, when: 'bar' }) });
    expect(got).toEqual([...bars('Intro', 2), 'Verse 1:1:1', ...bars('Outro', 2), 'end']);
    expect(steer.next).toBeNull();
    // backwards works too, and to the section sounding (it starts again)
    const back = run(s, { from: 2, steer, max: 6, during: n => n === 2 && (steer.next = { id: s.sections[2].id, when: 'bar' }) });
    expect(back).toEqual(['Chorus:1:1', 'Chorus:1:2', ...bars('Chorus', 3), 'Outro:1:1']);
  });
  it('go next at the end of the section: its repeats are played out first', () => {
    const s = s3(),
      steer = SM.newSteer();
    const got = run(s, { steer, during: n => n === 3 && (steer.next = { id: s.sections[3].id, when: 'end' }) });
    expect(got).toEqual([...bars('Intro', 2), ...bars('Verse 1', 4), ...bars('Verse 1', 4, 2), ...bars('Outro', 2), 'end']);
    expect(steer.next).toBeNull();
    expect(SM.nextSection(s, { si: 1, pass: 0 }, { ...SM.newSteer(), next: { id: s.sections[3].id, when: 'end' } })).toBe(3);
  });
  it('go next wins over stay, a drill and a loop; a wish for a section that is gone is dropped', () => {
    const s = s3(),
      steer = SM.newSteer();
    steer.stay = true;
    steer.loop = { from: s.sections[0].id, to: s.sections[0].id, count: false };
    steer.drill = { id: s.sections[0].id, times: 5 };
    const got = run(s, { steer, max: 6, during: n => n === 1 && (steer.next = { id: s.sections[2].id, when: 'end' }) });
    expect(got).toEqual([...bars('Intro', 2), ...bars('Chorus', 3), 'Chorus:1:1']);
    const st = SM.seqStart(s, 0, 0),
      w = { ...SM.newSteer(), next: { id: 'gone', when: 'bar' } };
    SM.seqNext(s, st, w);
    expect(tag(s, SM.seqNext(s, st, w) as SM.SeqBar)).toBe('Intro:1:2');
    expect(w.next).toBeNull();
  });
  it('stay: the section sounding comes round again until stay is let go', () => {
    const s = s3(),
      steer = SM.newSteer();
    const got = run(s, {
      from: 2,
      steer,
      during: n => {
        if (n === 1) steer.stay = true;
        if (n === 8) steer.stay = false;
      }
    });
    expect(got).toEqual([...bars('Chorus', 3), ...bars('Chorus', 3), ...bars('Chorus', 3), ...bars('Outro', 2), 'end']);
    // a section with repeats is stayed on whole
    steer.stay = true;
    expect(run(s, { from: 1, steer, max: 17 })).toEqual([
      ...bars('Verse 1', 4),
      ...bars('Verse 1', 4, 2),
      ...bars('Verse 1', 4),
      ...bars('Verse 1', 4, 2),
      'Verse 1:1:1'
    ]);
    expect(SM.nextSection(s, { si: 1, pass: 0 }, steer)).toBe(1);
  });
  it('a section so many times, then on: counted from the first time through', () => {
    const s = s3(),
      steer = SM.newSteer();
    steer.drill = { id: s.sections[2].id, times: 3 };
    expect(run(s, { steer })).toEqual([
      ...bars('Intro', 2),
      ...bars('Verse 1', 4),
      ...bars('Verse 1', 4, 2),
      ...bars('Chorus', 3),
      ...bars('Chorus', 3),
      ...bars('Chorus', 3),
      ...bars('Outro', 2),
      'end'
    ]);
    // the time through is told, so the page can show "2 of 3"
    const st = SM.seqStart(s, 2, 0),
      passes: number[] = [];
    for (let b = SM.seqNext(s, st, steer); b && b.type === 'bar' && b.si === 2; b = SM.seqNext(s, st, steer)) passes.push(b.pass);
    expect(passes).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2]);
    // once is no drill at all; the last section drilled still ends the song
    steer.drill = { id: s.sections[3].id, times: 2 };
    expect(run(s, { from: 3, steer })).toEqual([...bars('Outro', 2), ...bars('Outro', 2), 'end']);
    steer.drill = { id: s.sections[3].id, times: 1 };
    expect(run(s, { from: 3, steer })).toEqual([...bars('Outro', 2), 'end']);
  });
  it('the ending: the last chord, or a tag of the last two or four bars twice more and then the chord', () => {
    const s = s3();
    SM.setEnding(s, 'tag2');
    expect(run(s, { from: 3 })).toEqual([...bars('Outro', 2), 'Outro:1:1t', 'Outro:1:2t', 'Outro:1:1t', 'Outro:1:2t', 'end']);
    SM.setEnding(s, 'tag4');
    // a last section shorter than the tag is tagged whole
    expect(run(s, { from: 3 }).length).toBe(2 + 4 + 1);
    SM.setBars(s, 3, 6);
    expect(run(s, { from: 3 }).slice(6)).toEqual([
      'Outro:1:3t',
      'Outro:1:4t',
      'Outro:1:5t',
      'Outro:1:6t',
      'Outro:1:3t',
      'Outro:1:4t',
      'Outro:1:5t',
      'Outro:1:6t',
      'end'
    ]);
    expect(SM.setEnding(s, 'fireworks')).toBe(false);
    SM.setEnding(s, 'hold');
    expect(SM.ringOf(s)).toEqual({ beats: 7.5, bars: 2 });
    SM.setEnding(s, 'home');
    expect(SM.ringOf(s)).toEqual({ beats: 3.5, bars: 1 });
  });
  it('the song changed while it plays: a longer section, a section moved or taken out', () => {
    const s = s3();
    // made longer while in it: the new bars are played
    expect(run(s, { during: n => n === 1 && SM.setBars(s, 0, 4) }).slice(0, 5)).toEqual([...bars('Intro', 4), 'Verse 1:1:1']);
    // made shorter than where the band is: on to the next
    const t = s3();
    expect(run(t, { from: 1, max: 4, during: n => n === 3 && (SM.setBars(t, 1, 2), SM.setTimes(t, 1, 1)) })).toEqual([
      'Verse 1:1:1',
      'Verse 1:1:2',
      'Verse 1:1:3',
      'Chorus:1:1'
    ]);
    // the section sounding is moved: the band stays in it and goes on from its new place
    const u = s3();
    expect(run(u, { from: 0, during: n => n === 1 && SM.placeSec(u, 0, 2) })).toEqual([...bars('Intro', 2), ...bars('Outro', 2), 'end']);
    // the section sounding is taken out: the band goes to what now stands in its place
    const v = s3();
    expect(run(v, { from: 2, max: 3, during: n => n === 1 && SM.removeSec(v, 2) })).toEqual(['Chorus:1:1', 'Outro:1:1', 'Outro:1:2']);
  });
  it('what comes next, for "you are here"', () => {
    const s = s3(),
      steer = SM.newSteer();
    expect(SM.nextSection(s, { si: 0, pass: 0 }, steer)).toBe(1);
    expect(SM.nextSection(s, { si: 3, pass: 0 }, steer)).toBe(-1);
    steer.loop = { from: s.sections[1].id, to: s.sections[2].id, count: false };
    expect(SM.nextSection(s, { si: 2, pass: 0 }, steer)).toBe(1);
    steer.drill = { id: s.sections[2].id, times: 2 };
    expect(SM.nextSection(s, { si: 2, pass: 0 }, steer)).toBe(2);
    expect(SM.nextSection(s, { si: 2, pass: 1 }, steer)).toBe(1);
  });
});

describe('the chart as text', () => {
  it('names the chords of each bar; a bar that only goes on with the chord before is a repeat sign', () => {
    expect(SM.chartBars(SESS.items, 6, 'A')).toEqual(['Am', 'F', 'C', 'G', 'Am', 'F']);
    expect(SM.chartBars([it4(0, 'min', 8), it4(8, 'maj', 4), it4(10, 'maj', 2), it4(7, '7', 2)], 5, 'A')).toEqual([
      'Am',
      '%',
      'F',
      'G E7',
      'Am'
    ]);
    expect(SM.chartBars([it4(0, 'min', 2)], 2, 'A')).toEqual(['Am', '%']);
    expect(SM.chartBars([], 2, 'A')).toEqual(['', '']);
  });
  it('the whole map: a heading, then each section with its letter, bars four to a line, repeats, band, cue and notes', () => {
    const s = song([
      ['intro', 2, 1],
      ['verse', 6, 2]
    ]);
    s.name = 'Harbour lights at noon';
    s.notes = 'Watch the drummer for the stop.';
    SG.setLine(s, 1, 0, 'The boats came in at seven');
    SM.setCue(s, 0, 'instrumental');
    SM.setNote(s, 1, 'all', 'second time up');
    SM.setNote(s, 1, 'bass', 'stay low');
    SM.setMix(s, 0, 'drums', 0);
    SM.setTempo(s, 90);
    SM.setEnding(s, 'hold');
    expect(SM.chartText(s, SESS)).toBe(
      [
        'Harbour lights at noon',
        'A natural minor · 90 bpm · 4/4 · 14 bars · about 0:37',
        'Count-in: 1 bar · Ending: hold the home chord',
        '',
        '[A] Intro · 2 bars · intensity 3',
        '|  Am   | F    |',
        '  Drums out · Bass in · Keys in · Guitar in · Lead out · You in',
        '  “instrumental”',
        '',
        '[B] Verse 1 · 6 bars ×2 · intensity 3',
        '|: Am   | F    | C    | G    |',
        '|  Am   | F    :| ×2',
        '  Drums in · Bass in · Keys in · Guitar in · Lead out · You in',
        '  “The boats came in at seven”',
        '  Everyone: second time up',
        '  Bass: stay low',
        '',
        'Notes',
        'Watch the drummer for the stop.',
        ''
      ].join('\n')
    );
  });
});

describe('one song, two faces: the map and the lyric share their sections', () => {
  it('a section added, copied, moved, renamed or taken out on the map shows in the lyric', () => {
    const s = SG.newSong('Both');
    SG.setLine(s, 0, 0, 'Words of the first verse');
    const c = SM.addSec(s, 'chorus');
    SG.setLine(s, c, 0, 'Words of the chorus');
    const solo = SM.addSec(s, 'other', 0, 'Solo');
    expect(solo).toBe(1);
    expect(SG.lyricText(s, true)).toBe('[Verse 1]\nWords of the first verse\n\n[Solo]\n\n[Chorus]\nWords of the chorus');
    SM.setLabel(s, 1, 'Interlude');
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Interlude', 'Chorus']);
    SM.moveSec(s, 2, -1);
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus', 'Interlude']);
    SM.placeSec(s, 2, 0);
    expect(SG.sectionNames(s)).toEqual(['Interlude', 'Verse 1', 'Chorus']);
    const d = SM.dupSec(s, 2);
    expect(SG.sectionNames(s)).toEqual(['Interlude', 'Verse 1', 'Chorus 1', 'Chorus 2']);
    expect(s.sections[d].lines[0].t).toBe('Words of the chorus');
    SM.removeSec(s, 0);
    expect(SG.sectionNames(s)).toEqual(['Verse 1', 'Chorus 1', 'Chorus 2']);
    expect(SM.names(s)).toEqual(['Verse 1', 'Chorus 1', 'Chorus 2']);
  });
  it('a section added, repeated, copied, moved or taken out in the lyric shows on the map, with a map of its own', () => {
    const s = song([
      ['verse', 12, 1],
      ['chorus', 4, 2]
    ]);
    SM.setMix(s, 0, 'drums', 0);
    SM.setNote(s, 0, 'all', 'quiet');
    // a new verse is as long as the verse there is, with the same band, and no notes
    const v = SG.addSection(s, 'verse');
    expect(s.sections[v].map.bars).toBe(12);
    expect(s.sections[v].map.mix.drums).toBe(0);
    expect(s.sections[v].map.notes).toEqual({});
    // a repeated chorus is a block of its own as long as the first
    const r = SG.repeatSection(s, 1, v);
    expect(SM.names(s)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2']);
    expect([s.sections[r].map.bars, s.sections[r].map.times]).toEqual([4, 2]);
    expect(SM.starts(s).total).toBe(12 + 8 + 12 + 8);
    // a copy shares nothing with what it was copied from
    const d = SG.dupSection(s, 0);
    s.sections[d].map.mix.drums = 3;
    s.sections[d].map.notes.all = 'loud';
    expect(s.sections[0].map.mix.drums).toBe(0);
    expect(s.sections[0].map.notes.all).toBe('quiet');
    SG.moveSection(s, 0, 1);
    expect(SM.expand(s)[0].id).toBe(s.sections[0].id);
    SG.removeSection(s, 0);
    expect(SM.names(s)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2']);
    // the lyric set from text keeps each section's place on the map
    SM.setBars(s, 1, 5);
    SG.applyText(s, SG.lyricText(s, true) + '\n\n[Bridge]\nA new part');
    expect(s.sections[1].map.bars).toBe(5);
    expect(SM.names(s)[4]).toBe('Bridge');
    expect(s.sections[4].map.bars).toBe(8);
  });
  it('the cue is the first line of the lyric when there is one, and the map’s own cue when there is not', () => {
    const s = song([
      ['intro', 4, 1],
      ['verse', 8, 1]
    ]);
    SM.setCue(s, 0, 'drums alone');
    SM.setCue(s, 1, 'not shown');
    SG.setLine(s, 1, 0, '  ');
    SG.putLine(s, 1, 'Second line is the first with words');
    expect(SM.cueOf(s, s.sections[0])).toEqual({ text: 'drums alone', lyric: false });
    expect(SM.cueOf(s, s.sections[1])).toEqual({ text: 'Second line is the first with words', lyric: true });
    // a repeat shows the words it repeats
    const r = SG.repeatSection(s, 1);
    expect(SM.cueOf(s, s.sections[r]).text).toBe('Second line is the first with words');
  });
  it('the notes pad is the song’s own: one pad for the Notebook and the map', () => {
    const s = SG.newSong('Pad');
    SG.setNotes(s, 'try it slower');
    expect(SM.chartText(s, SESS)).toContain('Notes\ntry it slower');
  });
});

describe('structure templates and copying a song', () => {
  it('every template is a form that plays, with lengths that add up', () => {
    const total: Record<string, number> = {};
    SM.FORMS.forEach(([id]) => {
      const s = SG.newSong('T');
      expect(SM.applyForm(s, id, SESS)).toBe(true);
      total[id] = SM.starts(s).total;
      const got = SM.playThrough(s);
      expect(got.filter(b => b.type === 'bar').length).toBe(total[id]);
      expect(got[got.length - 1].type).toBe('end');
      expect(new Set(s.sections.map(x => x.id)).size).toBe(s.sections.length);
      expect(SG.cleanSong(plain(s), 'x')).toEqual(s);
    });
    expect(total).toEqual({ vc: 48, vcb: 64, aaba: 56, blues12: 52, aaba32: 32, blank: 8 });
    expect(SM.applyForm(SG.newSong('T'), 'nothing', SESS)).toBe(false);
  });
  it('the twelve-bar form brings its twelve bars; a verse progression already written is kept', () => {
    const s = SG.newSong('B');
    SM.applyForm(s, 'blues12', SESS);
    expect(SM.chartBars(s.map.progs.verse, 12, 'A')).toEqual(['Am7', '%', '%', '%', 'Dm7', '%', 'Am7', '%', 'E7', 'Dm7', 'Am7', 'E7']);
    expect(SM.chartBars(SM.twelveBar('major'), 12, 'C')).toEqual(['C7', '%', '%', '%', 'F7', '%', 'C7', '%', 'G7', 'F7', 'C7', 'G7']);
    // the solo is played over the verse
    expect(SM.itemsOf(s, s.sections[3], SESS)).toBe(s.map.progs.verse);
    const t = SG.newSong('B2');
    SM.setChord(t, 0, 0, 3, 'maj', SESS);
    const mine = plain(t.map.progs.verse);
    SM.applyForm(t, 'blues12', SESS);
    expect(t.map.progs.verse).toEqual(mine);
    // laid out as something else afterwards, the twelve-bar chords go again; chords the player wrote stay
    SM.applyForm(s, 'vc', SESS);
    expect(s.map.progs.verse).toBeUndefined();
    SM.applyForm(t, 'vc', SESS);
    expect(t.map.progs.verse).toEqual(mine);
    SM.applyForm(s, 'blues12', SESS);
    SM.setChord(s, 1, 0, 0, 'maj', SESS);
    SM.applyForm(s, 'aaba', SESS);
    expect(s.map.progs.verse.length).toBe(7);
  });
  it('a template loses nothing written: sections with words take the form’s places, and the rest go to the end', () => {
    const s = SG.newSong('Kept');
    SG.setLine(s, 0, 0, 'verse one words');
    const c = SG.addSection(s, 'chorus');
    SG.setLine(s, c, 0, 'chorus words');
    const p = SG.addSection(s, 'pre');
    SG.setLine(s, p, 0, 'a pre-chorus the form has no place for');
    SM.setNote(s, 0, 'all', 'my note');
    SM.applyForm(s, 'vc', SESS);
    expect(SM.names(s)).toEqual(['Intro', 'Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 2', 'Outro', 'Pre-chorus']);
    expect(s.sections[1].lines[0].t).toBe('verse one words');
    expect(s.sections[1].map.notes.all).toBe('my note');
    expect(s.sections[2].lines[0].t).toBe('chorus words');
    expect(s.sections[6].lines[0].t).toBe('a pre-chorus the form has no place for');
    expect(s.sections[4].map.times).toBe(2);
  });
  it('a copy of a song is a song of its own', () => {
    const b = SG.newBook();
    SM.setBars(b.songs[0], 0, 4);
    const i = SM.dupSong(b, 0);
    expect(i).toBe(1);
    expect(b.songs[1].name).toBe('Song 1 copy');
    SM.setBars(b.songs[1], 0, 16);
    expect(b.songs[0].sections[0].map.bars).toBe(4);
    expect(b.songs[SM.dupSong(b, 0)].name).toBe('Song 1 copy 2');
    while (b.songs.length < SG.SONG_MAX.songs) SG.addSong(b);
    expect(SM.dupSong(b, 0)).toBe(-1);
  });
});
