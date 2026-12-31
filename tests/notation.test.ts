// Music notation: where a note sits on each staff, its ledger lines, key signatures and where their signs are drawn,
// which notes need a sign of their own, stems, beams, and where a written note can be played.
// The expected values are written out by hand from the rules of notation.
import { describe, it, expect } from 'vitest';
import * as N from '../src/notation';
import { T } from '../src/theory';

/** A written note from its name: "F#4". */
const P = (s: string): N.Pitch => {
  const m = /^([A-G][#b]*)(-?\d)$/.exec(s)!;
  return { ...N.parseName(m[1]), o: +m[2] };
};
const pos = (s: string, clef: N.Clef): number => N.staffPos(P(s), clef);
const STD = [40, 45, 50, 55, 59, 64],
  BASS4 = [28, 33, 38, 43];

describe('pitches', () => {
  it('a written note has one MIDI number and one name', () => {
    expect(['C4', 'A4', 'E2', 'F#3', 'Bb1', 'Cb4', 'B#3', 'E#4'].map(n => N.midiOf(P(n)))).toEqual([60, 69, 40, 54, 34, 59, 60, 65]);
    expect(['C4', 'F#3', 'Bb1', 'Cb4'].map(n => N.nameOf(P(n)))).toEqual(['C', 'F#', 'Bb', 'Cb']);
    expect(N.prettyOf(P('Bb3'))).toBe('B♭');
  });
});

describe('where a note sits on the staff', () => {
  it('treble clef: the lines are E G B D F and the spaces F A C E', () => {
    expect(['E4', 'G4', 'B4', 'D5', 'F5'].map(n => pos(n, 'treble'))).toEqual([0, 2, 4, 6, 8]);
    expect(['F4', 'A4', 'C5', 'E5'].map(n => pos(n, 'treble'))).toEqual([1, 3, 5, 7]);
  });
  it('bass clef: the lines are G B D F A and the spaces A C E G', () => {
    expect(['G2', 'B2', 'D3', 'F3', 'A3'].map(n => pos(n, 'bass'))).toEqual([0, 2, 4, 6, 8]);
    expect(['A2', 'C3', 'E3', 'G3'].map(n => pos(n, 'bass'))).toEqual([1, 3, 5, 7]);
  });
  it('a sharp or flat does not move the note: it stays on its letter', () => {
    expect([pos('F#4', 'treble'), pos('Fb4', 'treble'), pos('Bb2', 'bass'), pos('B#2', 'bass')]).toEqual([1, 1, 2, 2]);
    // C flat and B are the same key on the piano and different places on the staff
    expect([pos('Cb5', 'treble'), pos('B4', 'treble')]).toEqual([5, 4]);
  });
  it('middle C is one ledger line below the treble staff and one above the bass staff', () => {
    expect([pos('C4', 'treble'), pos('C4', 'bass')]).toEqual([-2, 10]);
    expect([N.ledgerLines(-2), N.ledgerLines(10)]).toEqual([[-2], [10]]);
  });
  it('every position from far below to far above is one step per letter', () => {
    for (let m = 21; m <= 108; m++) {
      const p = N.plainPitch(m);
      if (p.a) continue;
      const q = N.plainPitch(m + (p.l === 2 || p.l === 6 ? 1 : 2));
      expect(N.staffPos(q, 'treble') - N.staffPos(p, 'treble')).toBe(1);
      expect(N.staffPos(p, 'bass') - N.staffPos(p, 'treble')).toBe(12);
    }
  });
});

describe('ledger lines', () => {
  it('none on the staff or in the spaces just outside it', () => {
    for (let p = -1; p <= 9; p++) expect(N.ledgerLines(p)).toEqual([]);
  });
  it('one more for every two steps away, counted from the staff', () => {
    expect([-2, -3, -4, -5, -6, -7, -8].map(p => N.ledgerLines(p).length)).toEqual([1, 1, 2, 2, 3, 3, 4]);
    expect([10, 11, 12, 13, 14, 15, 16].map(p => N.ledgerLines(p).length)).toEqual([1, 1, 2, 2, 3, 3, 4]);
    expect(N.ledgerLines(-7)).toEqual([-2, -4, -6]);
    expect(N.ledgerLines(13)).toEqual([10, 12]);
  });
  it('the guitar: open low E is written E3, under three ledger lines; the 12th fret of the high E on three above', () => {
    const lowE = N.plainPitch(40 + N.writtenShift('guitar')),
      hiE = N.plainPitch(76 + N.writtenShift('guitar'));
    expect([N.nameOf(lowE) + lowE.o, N.staffPos(lowE, 'treble'), N.ledgerLines(N.staffPos(lowE, 'treble')).length]).toEqual(['E3', -7, 3]);
    expect([N.nameOf(hiE) + hiE.o, N.staffPos(hiE, 'treble'), N.ledgerLines(N.staffPos(hiE, 'treble')).length]).toEqual(['E6', 14, 3]);
    expect(N.posName(-7)).toBe('under the third ledger line below the staff');
  });
  it('the bass guitar: open E is written E2, on the first ledger line below the bass staff; open G in the top space', () => {
    const e = N.plainPitch(28 + N.writtenShift('bass')),
      g = N.plainPitch(43 + N.writtenShift('bass'));
    expect([N.nameOf(e) + e.o, N.staffPos(e, 'bass'), N.ledgerLines(N.staffPos(e, 'bass'))]).toEqual(['E2', -2, [-2]]);
    expect([N.nameOf(g) + g.o, N.staffPos(g, 'bass')]).toEqual(['G3', 7]);
    expect(N.posName(-2)).toBe('first ledger line below the staff');
  });
  it('positions in words', () => {
    expect([0, 1, 4, 7, 8, -1, 9, -2, 10, -3, 12].map(N.posName)).toEqual([
      'first line (the bottom line)',
      'first space',
      'third line (the middle line)',
      'fourth space',
      'fifth line (the top line)',
      'space just below the staff',
      'space just above the staff',
      'first ledger line below the staff',
      'first ledger line above the staff',
      'under the first ledger line below the staff',
      'second ledger line above the staff'
    ]);
  });
});

describe('instruments and clefs', () => {
  it('guitar and bass are written an octave above their sound; the keyboard as it sounds', () => {
    expect([N.writtenShift('guitar'), N.writtenShift('bass'), N.writtenShift('keys')]).toEqual([12, 12, 0]);
    expect([N.staffKind('guitar'), N.staffKind('bass'), N.staffKind('keys')]).toEqual(['treble', 'bass', 'grand']);
  });
  it('on the grand staff middle C and above go on the treble staff', () => {
    expect([59, 60, 61].map(N.grandClef)).toEqual(['bass', 'treble', 'treble']);
  });
});

describe('key signatures', () => {
  it('sharps arrive in the order F C G D A E B, flats in the order B E A D G C F', () => {
    expect(N.sigNames(7)).toEqual(['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#']);
    expect(N.sigNames(-7)).toEqual(['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb']);
    expect(N.sigNames(0)).toEqual([]);
    expect(N.sigNames(3)).toEqual(['F#', 'C#', 'G#']);
    expect(N.sigNames(-3)).toEqual(['Bb', 'Eb', 'Ab']);
    // each signature keeps the signs of the one before
    for (let n = 1; n <= 7; n++) {
      expect(N.sigNames(n).slice(0, n - 1)).toEqual(N.sigNames(n - 1));
      expect(N.sigNames(-n).slice(0, n - 1)).toEqual(N.sigNames(1 - n));
    }
  });
  it('every major key has its signature', () => {
    const want: Record<string, number> = {
      C: 0,
      G: 1,
      D: 2,
      A: 3,
      E: 4,
      B: 5,
      'F#': 6,
      'C#': 7,
      F: -1,
      Bb: -2,
      Eb: -3,
      Ab: -4,
      Db: -5,
      Gb: -6,
      Cb: -7
    };
    Object.entries(want).forEach(([k, f]) => {
      expect([k, N.keyOf(k, 'major').fifths]).toEqual([k, f]);
      expect(N.majorOf(f)).toBe(k);
    });
  });
  it('every signature has its relative minor, three semitones below the major key note', () => {
    const want: Record<string, string> = {
      '0': 'A',
      '1': 'E',
      '2': 'B',
      '3': 'F#',
      '4': 'C#',
      '5': 'G#',
      '6': 'D#',
      '7': 'A#',
      '-1': 'D',
      '-2': 'G',
      '-3': 'C',
      '-4': 'F',
      '-5': 'Bb',
      '-6': 'Eb',
      '-7': 'Ab'
    };
    Object.entries(want).forEach(([f, k]) => {
      expect([f, N.minorOf(+f)]).toEqual([f, k]);
      expect(N.keyOf(k, 'aeolian').fifths).toBe(+f);
      expect((T.pc(N.majorOf(+f)) - T.pc(k) + 12) % 12).toBe(3);
    });
  });
  it('the signature says which letters change', () => {
    // letters C D E F G A B
    expect(N.sigAcc(0)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(N.sigAcc(3)).toEqual([1, 0, 0, 1, 1, 0, 0]);
    expect(N.sigAcc(-3)).toEqual([0, 0, -1, 0, 0, -1, -1]);
    expect(N.sigAcc(7)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(N.sigAcc(-7)).toEqual([-1, -1, -1, -1, -1, -1, -1]);
  });
  it('treble clef: the sharps and flats are drawn in the standard zig-zag', () => {
    // sharps: F on the top line, C third space, G above the staff, D fourth line, A second space, E fourth space, B third line
    expect(N.sigPositions(7, 'treble')).toEqual([8, 5, 9, 6, 3, 7, 4]);
    expect(N.sigPositions(7, 'treble')).toEqual(['F5', 'C5', 'G5', 'D5', 'A4', 'E5', 'B4'].map(n => pos(n, 'treble')));
    // flats: B third line, E fourth space, A second space, D fourth line, G second line, C third space, F first space
    expect(N.sigPositions(-7, 'treble')).toEqual([4, 7, 3, 6, 2, 5, 1]);
    expect(N.sigPositions(-7, 'treble')).toEqual(['B4', 'E5', 'A4', 'D5', 'G4', 'C5', 'F4'].map(n => pos(n, 'treble')));
  });
  it('bass clef: the same pattern one line lower', () => {
    expect(N.sigPositions(7, 'bass')).toEqual([6, 3, 7, 4, 1, 5, 2]);
    expect(N.sigPositions(7, 'bass')).toEqual(['F3', 'C3', 'G3', 'D3', 'A2', 'E3', 'B2'].map(n => pos(n, 'bass')));
    expect(N.sigPositions(-7, 'bass')).toEqual([2, 5, 1, 4, 0, 3, -1]);
    expect(N.sigPositions(-7, 'bass')).toEqual(['B2', 'E3', 'A2', 'D3', 'G2', 'C3', 'F2'].map(n => pos(n, 'bass')));
  });
  it('A major and E flat major, in both clefs', () => {
    expect([N.sigPositions(3, 'treble'), N.sigPositions(3, 'bass')]).toEqual([
      [8, 5, 9],
      [6, 3, 7]
    ]);
    expect([N.sigPositions(-3, 'treble'), N.sigPositions(-3, 'bass')]).toEqual([
      [4, 7, 3],
      [2, 5, 1]
    ]);
    expect([N.sigPositions(0, 'treble'), N.sigPositions(0, 'bass')]).toEqual([[], []]);
  });
  it('every sign of a signature sits on the letter it changes', () => {
    for (let f = -7; f <= 7; f++)
      (['treble', 'bass'] as N.Clef[]).forEach(clef => {
        const ps = N.sigPositions(f, clef),
          names = N.sigNames(f);
        expect(ps.length).toBe(Math.abs(f));
        ps.forEach((p, i) => {
          expect(N.LETTERS[(((N.CLEF_BASE[clef] + p) % 7) + 7) % 7]).toBe(names[i][0]);
          // and inside the staff or just above it, never on a ledger line
          expect(N.ledgerLines(p)).toEqual([]);
        });
      });
  });
  it('a mode is written with the signature of the major key that has its notes', () => {
    expect(N.keyOf('D', 'dorian').fifths).toBe(0);
    expect(N.keyOf('G', 'mixolydian').fifths).toBe(0);
    expect(N.keyOf('F', 'lydian').fifths).toBe(0);
    expect(N.keyOf('E', 'phrygian').fifths).toBe(0);
    expect(N.keyOf('A', 'harmmin').fifths).toBe(0);
    expect(N.keyOf('D', 'mixolydian').fifths).toBe(1);
    expect(N.keyOf('C', 'dorian').fifths).toBe(-2);
    expect(N.keyOf('E', 'aeolian').fifths).toBe(1);
  });
  it('a key that would need more than seven signs is written the other way', () => {
    // G sharp major would have eight sharps; D flat minor eight flats
    const a = N.keyOf('G#', 'major'),
      b = N.keyOf('Db', 'aeolian'),
      c = N.keyOf('D#', 'major');
    expect([a.tonic, a.fifths, a.renamed]).toEqual(['Ab', -4, true]);
    expect([b.tonic, b.fifths, b.renamed]).toEqual(['C#', 4, true]);
    expect([c.tonic, c.fifths, c.renamed]).toEqual(['Eb', -3, true]);
    // every key the app can be set to, in every mode, ends within seven
    T.ROOTS.flat().forEach(r => Object.keys(N.MODE_FIFTHS).forEach(m => expect(Math.abs(N.keyOf(r, m).fifths)).toBeLessThanOrEqual(7)));
    expect(N.keyOf('C#', 'major').renamed).toBe(false);
  });
});

describe('spelling a pitch in a key', () => {
  const names = (key: string, mode: string, ms: number[]): string[] => ms.map(m => N.nameOf(N.spellIn(m, N.keyOf(key, mode))));
  it("the key's own notes are written as the key writes them", () => {
    expect(names('A', 'major', [57, 59, 61, 62, 64, 66, 68])).toEqual(['A', 'B', 'C#', 'D', 'E', 'F#', 'G#']);
    expect(names('Eb', 'major', [63, 65, 67, 68, 70, 72, 74])).toEqual(['Eb', 'F', 'G', 'Ab', 'Bb', 'C', 'D']);
    expect(names('F#', 'major', [65])).toEqual(['E#']);
    expect(names('Gb', 'major', [59])).toEqual(['Cb']);
    // the same as the app's own spelling of a scale
    T.ROOTS.flat().forEach(r => {
      const K = N.keyOf(r, 'major');
      T.SC.ionian.iv.forEach(iv => {
        const n = T.spell(K.tonic, iv);
        expect(N.nameOf(N.spellIn(T.pc(n), K))).toBe(n);
      });
    });
  });
  it('the octave follows the letter: B sharp below C, C flat above B', () => {
    const bs = N.spellIn(60, N.keyOf('C#', 'major')),
      cb = N.spellIn(59, N.keyOf('Gb', 'major'));
    expect([N.nameOf(bs), bs.o, N.midiOf(bs)]).toEqual(['B#', 3, 60]);
    expect([N.nameOf(cb), cb.o, N.midiOf(cb)]).toEqual(['Cb', 4, 59]);
  });
  it('a note outside the key: a white key by its letter, a black key sharp in a sharp key and flat in a flat key', () => {
    expect(names('A', 'major', [67, 65, 60])).toEqual(['G', 'F', 'C']);
    expect(names('A', 'major', [70, 63])).toEqual(['A#', 'D#']);
    expect(names('Eb', 'major', [66, 61, 64])).toEqual(['Gb', 'Db', 'E']);
    expect(names('C', 'major', [61, 66, 70])).toEqual(['C#', 'F#', 'A#']);
  });
  it('the raised seventh of the harmonic minor is spelled on the seventh letter', () => {
    expect(names('A', 'harmmin', [68])).toEqual(['G#']);
    expect(names('C', 'harmmin', [71])).toEqual(['B']);
    expect(names('D', 'harmmin', [61])).toEqual(['C#']);
  });
  it('every pitch comes back as itself', () => {
    T.ROOTS.flat().forEach(r => {
      const K = N.keyOf(r, 'major');
      for (let m = 28; m <= 96; m++) expect(N.midiOf(N.spellIn(m, K))).toBe(m);
    });
  });
});

describe('the sign beside a note', () => {
  const A = N.keyOf('A', 'major'),
    Eb = N.keyOf('Eb', 'major'),
    C = N.keyOf('C', 'major');
  const signs = (K: N.Key | null, notes: string[]): (number | undefined)[] => {
    const mem = new Map<number, number>();
    return notes.map(n => N.accidentalFor(P(n), K, mem));
  };
  it('none for what the signature already says', () => {
    expect(signs(A, ['F#4', 'C#5', 'G#4', 'A4', 'B4', 'D5', 'E5'])).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined
    ]);
    expect(signs(Eb, ['Bb4', 'Eb5', 'Ab4', 'C5'])).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('a natural where the signature has a sharp or flat', () => {
    expect(signs(A, ['G4'])).toEqual([0]);
    expect(signs(A, ['C5', 'F4'])).toEqual([0, 0]);
    expect(signs(Eb, ['B4', 'E5', 'A4'])).toEqual([0, 0, 0]);
  });
  it('a sharp or flat the signature does not have', () => {
    expect(signs(C, ['F#4', 'Bb4'])).toEqual([1, -1]);
    expect(signs(A, ['A#4', 'D#5'])).toEqual([1, 1]);
    expect(signs(Eb, ['Gb4', 'F#4'])).toEqual([-1, 1]);
  });
  it('a sign lasts to the end of the bar on its own line or space, and is cancelled by another', () => {
    expect(signs(C, ['F#4', 'F#4', 'F4', 'F4'])).toEqual([1, undefined, 0, undefined]);
    // the same letter an octave away is another line: it needs its own sign
    expect(signs(C, ['F#4', 'F#5'])).toEqual([1, 1]);
    // after a natural, the key's own sharp has to be written again
    expect(signs(A, ['G4', 'G#4', 'G#4'])).toEqual([0, 1, undefined]);
  });
  it('with no key every sharp and flat is written', () => {
    expect(signs(null, ['F#4', 'Bb4', 'C4'])).toEqual([1, -1, undefined]);
  });
});

describe('stems', () => {
  it('up below the middle line, down on it and above', () => {
    expect([-7, -2, 0, 1, 2, 3].map(N.stemDir)).toEqual(['up', 'up', 'up', 'up', 'up', 'up']);
    expect([4, 5, 6, 8, 12].map(N.stemDir)).toEqual(['down', 'down', 'down', 'down', 'down']);
    expect([N.stemDir(pos('A4', 'treble')), N.stemDir(pos('B4', 'treble')), N.stemDir(pos('C5', 'treble'))]).toEqual([
      'up',
      'down',
      'down'
    ]);
    expect([N.stemDir(pos('C3', 'bass')), N.stemDir(pos('D3', 'bass')), N.stemDir(pos('E3', 'bass'))]).toEqual(['up', 'down', 'down']);
  });
  it('several notes on one stem follow the one furthest from the middle line', () => {
    expect(N.chordStemDir([0, 2, 5])).toBe('up');
    expect(N.chordStemDir([3, 5, 8])).toBe('down');
    expect(N.chordStemDir([2, 6])).toBe('down');
  });
});

describe('where a written note can be played', () => {
  it('every string that reaches the pitch within the frets', () => {
    // the E on the top space of the guitar staff sounds E4
    expect(N.places(64, STD, 17)).toEqual([
      [2, 14],
      [3, 9],
      [4, 5],
      [5, 0]
    ]);
    expect(N.places(64, STD, 12)).toEqual([
      [3, 9],
      [4, 5],
      [5, 0]
    ]);
    expect(N.places(40, STD, 17)).toEqual([[0, 0]]);
    expect(N.places(45, STD, 17)).toEqual([
      [0, 5],
      [1, 0]
    ]);
    expect(N.places(39, STD, 17)).toEqual([]);
    expect(N.places(82, STD, 17)).toEqual([]);
    expect(N.places(81, STD, 17)).toEqual([[5, 17]]);
    expect(N.places(81, STD, 24)).toEqual([
      [4, 22],
      [5, 17]
    ]);
  });
  it('follows the tuning', () => {
    const DROPD = [38, 45, 50, 55, 59, 64],
      DADGAD = [38, 45, 50, 55, 57, 62];
    expect(N.places(38, DROPD, 17)).toEqual([[0, 0]]);
    expect(N.places(40, DROPD, 17)).toEqual([[0, 2]]);
    expect(N.places(64, DADGAD, 17)).toEqual([
      [2, 14],
      [3, 9],
      [4, 7],
      [5, 2]
    ]);
    expect(N.places(43, BASS4, 20)).toEqual([
      [0, 15],
      [1, 10],
      [2, 5],
      [3, 0]
    ]);
    expect(N.places(23, [23, 28, 33, 38, 43], 20)).toEqual([[0, 0]]);
  });
  it('every place sounds the pitch, and no place is left out', () => {
    for (let m = 36; m <= 90; m++) {
      const ps = N.places(m, STD, 17);
      ps.forEach(([s, f]) => expect(STD[s] + f).toBe(m));
      let n = 0;
      STD.forEach(t => {
        for (let f = 0; f <= 17; f++) if (t + f === m) n++;
      });
      expect(ps.length).toBe(n);
    }
  });
  it('hand positions: open, then one for each fret the first finger can sit on', () => {
    const p = N.handPositions(17);
    expect(p.map(x => x.id)).toEqual(['open', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);
    expect([p[0].lo, p[0].hi, p[5].lo, p[5].hi, p[13].lo, p[13].hi]).toEqual([0, 4, 5, 9, 13, 17]);
    expect(N.handPositions(12).map(x => x.id)).toEqual(['open', '1', '2', '3', '4', '5', '6', '7', '8']);
    expect(p[5].label).toBe('Position V · frets 5–9');
    const inV = N.places(64, STD, 17).filter(c => N.inPos(c, p[5]));
    expect(inV).toEqual([
      [3, 9],
      [4, 5]
    ]);
    expect(N.places(64, STD, 17).filter(c => N.inPos(c, p[0]))).toEqual([[5, 0]]);
    expect(N.inPos([0, 16], null)).toBe(true);
  });
});

describe('rhythm', () => {
  it('sixteenths are counted 1 e & a', () => {
    expect(Array.from({ length: 16 }, (_, i) => N.countOf(i)).join(' ')).toBe('1 e & a 2 e & a 3 e & a 4 e & a');
  });
  const ev = (list: [number, number, boolean?][]) => list.map(([t, d, rest]) => ({ t, d, note: !rest }));
  it('eighths and sixteenths of one beat share a beam; quarters and longer have none', () => {
    expect(
      N.beamGroups(
        ev([
          [0, 4],
          [4, 4],
          [8, 2],
          [10, 2],
          [12, 4]
        ])
      )
    ).toEqual([[2, 3]]);
    expect(
      N.beamGroups(
        ev([
          [0, 1],
          [1, 1],
          [2, 1],
          [3, 1],
          [4, 2],
          [6, 1],
          [7, 1],
          [8, 4],
          [12, 4]
        ])
      )
    ).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6]
    ]);
    expect(
      N.beamGroups(
        ev([
          [0, 4],
          [4, 4],
          [8, 8]
        ])
      )
    ).toEqual([]);
  });
  it('four eighths filling half a bar of 4/4 are beamed together, and never across the middle of the bar', () => {
    expect(
      N.beamGroups(
        ev([
          [0, 2],
          [2, 2],
          [4, 2],
          [6, 2],
          [8, 2],
          [10, 2],
          [12, 2],
          [14, 2]
        ])
      )
    ).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6, 7]
    ]);
    expect(
      N.beamGroups(
        ev([
          [0, 4],
          [4, 2],
          [6, 2],
          [8, 2],
          [10, 2],
          [12, 4]
        ])
      )
    ).toEqual([
      [1, 2],
      [3, 4]
    ]);
    // in 3/4 the eighths go beat by beat
    expect(
      N.beamGroups(
        ev([
          [0, 2],
          [2, 2],
          [4, 2],
          [6, 2],
          [8, 2],
          [10, 2]
        ]),
        12
      )
    ).toEqual([
      [0, 1],
      [2, 3],
      [4, 5]
    ]);
  });
  it('a rest breaks a beam, and a note alone has a flag', () => {
    expect(
      N.beamGroups(
        ev([
          [0, 2, true],
          [2, 2],
          [4, 4],
          [8, 8, true]
        ])
      )
    ).toEqual([]);
    expect(
      N.beamGroups(
        ev([
          [0, 2],
          [2, 2, true],
          [4, 2],
          [6, 2]
        ])
      )
    ).toEqual([[2, 3]]);
    expect(
      N.beamGroups(
        ev([
          [0, 2],
          [2, 4],
          [6, 2],
          [8, 2],
          [10, 2],
          [12, 4]
        ])
      )
    ).toEqual([[3, 4]]);
  });
});

describe('the drawing', () => {
  const note = (s: string, d = 4): N.Ev => ({ h: [{ p: P(s) }], d });
  const draw = (o: Partial<N.ScoreOpts> & { bars: N.Ev[][] }): N.Score => N.score({ w: 600, staff: 'treble', ...o });
  const lines = (sc: N.Score, c: string) => sc.prims.filter(p => p.t === 'line' && p.c === c);
  it('five lines for a staff, ten for a grand staff, and the tab staff has one per string', () => {
    expect(lines(draw({ bars: [[note('B4')]] }), 'staff').length).toBe(5);
    expect(lines(draw({ staff: 'grand', bars: [[note('B4')]] }), 'staff').length).toBe(10);
    expect(lines(draw({ tab: 6, bars: [[{ ...note('B4'), tab: [[4, 0]] }]] }), 'staff').length).toBe(11);
    expect(lines(draw({ staff: 'bass', tab: 4, bars: [[{ ...note('B2'), tab: [[1, 2]] }]] }), 'staff').length).toBe(9);
  });
  it('a note is placed by its letter, higher notes higher up, half a space per step', () => {
    const sc = draw({ sp: 10, bars: [[note('E4'), note('F4'), note('G4'), note('F5')]] });
    expect(sc.placed.map(p => p.pos)).toEqual([0, 1, 2, 8]);
    const ys = sc.placed.map(p => p.y),
      staff = lines(sc, 'staff')
        .map(l => (l as { y1: number }).y1)
        .sort((a, b) => a - b);
    // bottom line to top line is the height of the staff
    expect(ys[0] - ys[3]).toBeCloseTo(staff[4] - staff[0], 1);
    expect(staff[4] - staff[0]).toBeCloseTo(40, 1);
    expect(ys[0] - ys[1]).toBeCloseTo(5, 1);
    expect(ys[1] - ys[2]).toBeCloseTo(5, 1);
    expect(sc.placed[0].x).toBeLessThan(sc.placed[1].x);
  });
  it('ledger lines, stems and signs come out as the rules say', () => {
    const sc = draw({ key: N.keyOf('A', 'major'), bars: [[note('E3'), note('G4'), note('G#4'), note('C#5')]] });
    expect(sc.placed.map(p => [p.pos, p.ledgers.length, p.stem, p.acc])).toEqual([
      [-7, 3, 'up', undefined],
      [2, 0, 'up', 0],
      [2, 0, 'up', 1],
      [5, 0, 'down', undefined]
    ]);
  });
  it('a sign does not carry over the barline', () => {
    const sc = draw({ key: N.keyOf('C', 'major'), bars: [[note('F#4', 8), note('F#4', 8)], [note('F#4', 16)]] });
    expect(sc.placed.map(p => p.acc)).toEqual([1, undefined, 1]);
  });
  it('middle C on a grand staff goes on the treble staff, and can be shown on the bass staff too', () => {
    const sc = draw({
      staff: 'grand',
      stemless: true,
      bars: [[{ h: [{ p: P('C4') }, { p: P('C4'), clef: 'bass', ghost: true }], d: 1 }, note('B3', 1)]]
    });
    expect(sc.placed.map(p => [p.clef, p.pos, p.ledgers, p.ghost])).toEqual([
      ['treble', -2, [-2], false],
      ['bass', 10, [10], true],
      ['bass', 9, [], false]
    ]);
    // the two middle Cs are different heights: each staff has its own ledger line
    expect(sc.placed[0].y).toBeLessThan(sc.placed[1].y);
  });
  it('the key signature is drawn on every staff, the bass one a line lower', () => {
    const count = (staff: N.StaffKind, f: number) =>
      draw({ staff, key: { ...N.keyOf(N.majorOf(f), 'major') }, bars: [[]] }).prims.filter(p => p.t === 'path').length -
      draw({ staff, key: null, bars: [[]] }).prims.filter(p => p.t === 'path').length;
    const per3 = count('treble', 3) / 3;
    expect(per3).toBeGreaterThan(0);
    expect(count('grand', 3)).toBe(per3 * 6);
    expect(count('treble', 7)).toBe(per3 * 7);
    expect(count('bass', -4)).toBeGreaterThan(0);
    expect(count('grand', -4)).toBe(count('bass', -4) * 2);
  });
  it('a note that can be tapped has a hit area that says what it is', () => {
    const sc = draw({ action: 'rpick', bars: [[{ ...note('B4'), v: '59', say: 'B4, third line' }]] }),
      hits = sc.prims.filter(p => p.t === 'hit');
    expect(hits).toMatchObject([{ v: '59', say: 'B4, third line' }]);
    expect(sc.action).toBe('rpick');
  });
});
