// Musical facts the theory engine must get right. If one of these fails, a chord, scale or shape
// on screen is wrong — not just different.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { T, type Cell } from '../src/theory';

const STD = T.TUNINGS.guitar.find(t => t.id === 'std')!.midi;
const scaleNotes = (root: string, sid: string) => T.SC[sid].iv.map(iv => T.spell(root, iv));
const shapeOk = { span: 3, maxFret: 15, open: true, inv: false, min: 4 };

describe('notes', () => {
  it('knows pitch classes and MIDI numbers', () => {
    expect(['C', 'C#', 'Db', 'B#', 'Cb', 'Fb'].map(T.pc)).toEqual([0, 1, 1, 0, 11, 4]);
    expect(T.noteMidi('C4')).toBe(60);
    expect(T.noteMidi('A4')).toBe(69);
    expect(T.noteMidi('E2')).toBe(40);
    expect(T.midiName(61)).toBe('C#4');
    expect(T.midiName(61, true)).toBe('Db4');
    expect(T.pretty('Bb')).toBe('B♭');
  });
  it('spells intervals with the right letter', () => {
    expect(T.spell('C', '3')).toBe('E');
    expect(T.spell('Eb', '3')).toBe('G');
    expect(T.spell('F#', 'b3')).toBe('A');
    expect(T.spell('Bb', '4')).toBe('Eb');
    expect(T.spell('C#', '7')).toBe('B#');
    expect(T.spell('Db', 'b7')).toBe('Cb');
    expect(T.spell('C', 'bb7')).toBe('Bbb');
  });
});

describe('scales and modes', () => {
  it('spells common scales', () => {
    expect(scaleNotes('C', 'ionian')).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(scaleNotes('D', 'dorian')).toEqual(['D', 'E', 'F', 'G', 'A', 'B', 'C']);
    expect(scaleNotes('F', 'lydian')).toEqual(['F', 'G', 'A', 'B', 'C', 'D', 'E']);
    expect(scaleNotes('Eb', 'ionian')).toEqual(['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
    expect(scaleNotes('A', 'minpent')).toEqual(['A', 'C', 'D', 'E', 'G']);
    expect(scaleNotes('A', 'harmmin')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G#']);
  });
  it('every mode of the major scale has seven notes, each a step apart', () => {
    for (const m of T.MODES) {
      expect(m.semis).toHaveLength(7);
      m.semis.slice(1).forEach((s, i) => expect([1, 2]).toContain(s - m.semis[i]));
    }
  });
  it('names the parent major scale of a mode', () => {
    expect(T.modeParent('D', 'dorian')?.text).toBe('2nd mode of C major');
    expect(T.modeParent('E', 'phrygian')?.parent).toBe('C');
    expect(T.modeParent('A', 'aeolian')?.text).toBe('6th mode of C major');
    expect(T.modeParent('C', 'dorian')?.text).toBe('2nd mode of B♭ major');
    expect(T.modeParent('C', 'ionian')).toBeNull();
  });
  it('builds the chords of the major scale', () => {
    expect(T.diatonic('ionian').map(d => d.q)).toEqual(['maj', 'min', 'min', 'maj', 'maj', 'min', 'dim']);
    expect(T.diatonic('ionian', true).map(d => d.q)).toEqual(['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5']);
    expect(T.diatonic('harmmin', true)[4].q).toBe('7'); // V7 in a minor key
  });
  it('finds scales that fit a chord', () => {
    const fits = T.fitScales('m7').map(s => s.id);
    expect(fits).toEqual(expect.arrayContaining(['dorian', 'aeolian', 'phrygian', 'minpent']));
    expect(fits).not.toContain('ionian');
  });
});

describe('chords', () => {
  it('names and spells chords', () => {
    expect(T.chordName('Bb', 'm7b5')).toBe('B♭m7♭5');
    expect(T.chordNotes('G', '7').map(n => n.n)).toEqual(['G', 'B', 'D', 'F']);
    expect(T.chordNotes('Eb', 'maj7').map(n => n.n)).toEqual(['Eb', 'G', 'Bb', 'D']);
  });
  it('identifies chords from their notes', () => {
    expect(T.identify([0, 4, 7])?.id).toBe('maj');
    expect(T.identify([10, 16, 7, 0])?.id).toBe('7'); // semitones above the root, any order or octave
    expect(T.identify([7, 11, 2, 5])).toBeNull(); // G B D F is G7, not a chord on C
    expect(T.identify([0, 3, 6, 9])?.id).toBe('dim7');
    expect(T.identify([0, 1, 2])).toBeNull();
  });
  it('writes Roman numerals', () => {
    expect(T.numeral('1', 'maj7')).toBe('Imaj7');
    expect(T.numeral('2', 'm7')).toBe('ii7');
    expect(T.numeral('5', '7')).toBe('V7');
    expect(T.numeral('7', 'm7b5')).toBe('viiø7');
    expect(T.numeral('7', 'dim')).toBe('vii°');
    expect(T.numeral('b7', 'maj')).toBe('♭VII');
  });
  it('every chord type has a root and no repeated pitch classes', () => {
    for (const c of T.CHORDS) {
      expect(c.iv[0]).toBe('1');
      expect(new Set(c.pcset).size).toBe(c.pcset.length);
      for (const r of c.req) expect(c.semis).toContain(r);
    }
  });
});

describe('tunings', () => {
  it('has the right open strings', () => {
    const g = Object.fromEntries(T.TUNINGS.guitar.map(t => [t.id, t.midi]));
    expect(g.std).toEqual([40, 45, 50, 55, 59, 64]);
    expect(g.dropd).toEqual([38, 45, 50, 55, 59, 64]);
    expect(g.dadgad).toEqual([38, 45, 50, 55, 57, 62]);
    expect(g.openg).toEqual([38, 43, 50, 55, 59, 62]);
    expect(T.TUNINGS.bass[0].midi).toEqual([28, 33, 38, 43]);
  });
});

describe('guitar voicings', () => {
  const has = (q: string, root: number, frets: number[], tun = STD) =>
    T.voicings(tun, root, q, shapeOk).some(v => v.frets.join(',') === frets.join(','));
  it('finds the familiar open and barre shapes', () => {
    expect(has('maj', 0, [-1, 3, 2, 0, 1, 0])).toBe(true); // C
    expect(has('maj', 7, [3, 2, 0, 0, 0, 3])).toBe(true); // G
    expect(has('maj', 4, [0, 2, 2, 1, 0, 0])).toBe(true); // E
    expect(has('min', 9, [-1, 0, 2, 2, 1, 0])).toBe(true); // Am
    expect(has('m7', 9, [-1, 0, 2, 0, 1, 0])).toBe(true); // Am7
    expect(has('maj', 5, [1, 3, 3, 2, 1, 1])).toBe(true); // F barre
    expect(has('maj', 2, [0, 0, 0, 2, 3, 2], T.TUNINGS.guitar[1].midi)).toBe(true); // drop D: the big open D with the low D string
    expect(has('maj', 2, [0, 0, 0, 2, 3, 2])).toBe(false); // …which in standard tuning would have an E bass
  });
  it('fingers chords like a guitarist', () => {
    expect(T.finger([-1, 3, 2, 0, 1, 0])?.fingers).toEqual([null, 3, 2, 0, 1, 0]);
    const f = T.finger([1, 3, 3, 2, 1, 1]);
    expect(f?.barre).toEqual({ fret: 1, from: 0, to: 5 });
    expect(f?.fingers).toEqual([1, 3, 4, 2, 1, 1]);
    expect(T.finger([1, 2, 3, 4, 5, -1])).toBeNull(); // five fingers needed
  });
  slow('every voicing it offers is playable and correct', { timeout: 300_000 }, () => {
    for (const q of T.CHORDS.map(c => c.id))
      for (const root of [0, 4, 7, 10]) {
        const ch = T.CH[q],
          want = new Set(ch.semis.map(s => (root + s) % 12));
        for (const v of T.voicings(STD, root, q, shapeOk)) {
          expect(v.played.length).toBeGreaterThanOrEqual(4);
          expect(v.maxF - v.minF).toBeLessThanOrEqual(3);
          expect(v.bass).toBe(root); // no inversions asked for
          const sounding = v.played.map(i => (STD[i] + v.frets[i]) % 12);
          sounding.forEach(p => expect(want.has(p)).toBe(true)); // nothing outside the chord
          ch.req.forEach(s => expect(sounding).toContain((root + s) % 12)); // nothing essential missing
          v.fingers.forEach((f, i) => {
            if (v.frets[i] > 0) expect(f).toBeGreaterThanOrEqual(1);
            if (f != null) expect(f).toBeLessThanOrEqual(4);
          });
        }
      }
  });
});

describe('keyboard voicings', () => {
  it('plays C major in root position from middle C, with inversions', () => {
    const kv = T.keyVoicings(0, 'maj');
    expect(kv[0].notes.map(n => n.m)).toEqual([60, 64, 67]);
    expect(kv[1].notes.map(n => n.m)).toEqual([64, 67, 72]);
    expect(kv.find(v => v.id === 'lh')?.notes[0]).toEqual({ iv: '1', m: 36 });
  });
});

describe('scale shapes', () => {
  const inScale = (cells: Cell[], root: number, sid: string) => {
    const want = new Set(T.SC[sid].semis.map(s => (root + s) % 12));
    return cells.every(([s, f]) => want.has((STD[s] + f) % 12));
  };
  it('three-notes-per-string positions have three notes on every string', () => {
    const pos = T.scalePositions(STD, 7, 'ionian');
    expect(pos).toHaveLength(7);
    for (const cells of pos) {
      expect(cells).toHaveLength(18);
      for (let s = 0; s < 6; s++) expect(cells.filter(c => c[0] === s)).toHaveLength(3);
      expect(inScale(cells, 7, 'ionian')).toBe(true);
    }
  });
  it('pentatonic boxes have two notes per string', () => {
    for (const cells of T.scalePositions(STD, 9, 'minpent'))
      for (let s = 0; s < 6; s++) expect(cells.filter(c => c[0] === s)).toHaveLength(2);
  });
  it('CAGED gives all five shapes, each holding the whole scale in about five frets', () => {
    const shapes = T.cagedPositions(STD, 0, T.SC.ionian.semis, false, 17);
    expect(new Set(shapes.map(s => s.short))).toEqual(new Set(['C', 'A', 'G', 'E', 'D']));
    for (const sh of shapes) {
      expect(inScale(sh.cells, 0, 'ionian')).toBe(true);
      expect(new Set(sh.cells.map(([s, f]) => (STD[s] + f) % 12)).size).toBe(7);
      expect(sh.hi - sh.lo).toBeLessThanOrEqual(5);
      sh.chord.forEach(([s, f]) => expect([0, 4, 7]).toContain((STD[s] + f) % 12)); // the chord form is a C major chord
    }
  });
  it('Segovia climbs three octaves in pitch order, no string spanning more than six frets', () => {
    const g = T.segoviaPositions(STD, 7, T.SC.ionian.semis, 17).find(p => p.oct === 3 && p.cells[0][0] === 0)!;
    expect(g).toBeDefined();
    expect(g.lo).toBe(3);
    const pitches = g.route.map(([s, f]) => STD[s] + f);
    expect(pitches).toHaveLength(22);
    expect(pitches[pitches.length - 1] - pitches[0]).toBe(36);
    pitches.slice(1).forEach((p, i) => expect(p).toBeGreaterThan(pitches[i]));
    for (let s = 0; s < 6; s++) {
      const fr = g.cells.filter(c => c[0] === s).map(c => c[1]);
      expect(Math.max(...fr) - Math.min(...fr)).toBeLessThanOrEqual(6);
    }
  });
  it('fingers scale positions with 1–4 and 0 for open strings', () => {
    const pos = T.scalePositions(STD, 7, 'ionian')[0];
    const fg = T.fingerCells(pos);
    expect(fg.size).toBe(pos.length);
    fg.forEach(k => expect(k).toBeGreaterThanOrEqual(0));
    fg.forEach(k => expect(k).toBeLessThanOrEqual(4));
    expect(
      T.fingerCells([
        [0, 0],
        [1, 0]
      ])
    ).toEqual(
      new Map([
        ['0:0', 0],
        ['1:0', 0]
      ])
    );
  });
});
