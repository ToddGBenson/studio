// The Improvise page's theory: what to land on over each chord, the scale for it, the notes to pass through, the smallest
// moves into the next chord, the drills, the positions, the lick ideas and the reference sheets. The expected notes here
// are written out by hand from the theory, in several keys.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import * as IM from '../src/improv';
import * as PG from '../src/prog';
import * as SH from '../src/shapes';
import { T } from '../src/theory';
import { clone, DEF, type AppState } from '../src/state';
import { IMP_DRILLS, IMP_NOTES, IMP_SHEETS, PRESETS } from '../src/data';

type Ch = [semi: number, q: string, beats?: number];
/** The settings with a progression: its key, mode and chords (semitones above the key note, chord type, beats). */
function st(key: string, mode: string, chords: Ch[], over: Partial<AppState> = {}, imp: Partial<AppState['imp']> = {}): AppState {
  const S = Object.assign(clone(DEF), { view: 'improvise' }, over);
  Object.assign(S.prog, { key, mode, sel: 0, items: chords.map(([semi, q, b = 4]) => ({ semi, iv: PG.ivFor(mode, semi), q, b })) });
  Object.assign(S.imp, imp);
  return S;
}
const preset = (name: string, over: Partial<AppState> = {}): AppState => {
  const p = PRESETS.find(x => x.name === name)!;
  return st('C', p.mode, p.items as Ch[], over);
};
const info = (S: AppState, i: number): IM.ChordInfo => IM.chordInfo(S.prog, i)!;
const names = (S: AppState, c: IM.ChordInfo, pcs: Iterable<number>): string[] => [...pcs].map(p => IM.naming(S.prog, c)(p).n);
const land = (S: AppState, i: number): string =>
  info(S, i)
    .targets.map(t => `${t.n} ${t.role}`)
    .join(', ');
const stopped: IM.ImpNow = { playing: false, idx: -1, beat: -1, lick: -1 };
const text = (x: unknown): string => JSON.stringify(x);
const II_V_I: Ch[] = [
  [2, 'm7'],
  [7, '7'],
  [0, 'maj7']
];
const TURN: Ch[] = [
  [0, 'maj7'],
  [9, 'm7'],
  [2, 'm7'],
  [7, '7']
];
const ALL7: Ch[] = [
  [0, 'maj7'],
  [2, 'm7'],
  [4, 'm7'],
  [5, 'maj7'],
  [7, '7'],
  [9, 'm7'],
  [11, 'm7b5']
];
/** The pitch class of a dot from its key in the map: a neck cell "string:fret", or a keyboard note. */
const pcOf = (S: AppState, k: string | number): number => {
  const t = SH.tuningOf(S);
  return (typeof k === 'number' ? k : t.midi[+k.split(':')[0]] + +k.split(':')[1]) % 12;
};
const isLit = (d: { st: string; cls?: string }): boolean => d.st === 'on' && !/lkdim/.test(d.cls || '');
/** The text of a piece of a sheet: its words, with the bold parts as plain words and the lines of a cell joined by " / ". */
const plain = (x: unknown): string =>
  typeof x === 'string'
    ? x
    : Array.isArray(x)
      ? x.map(plain).join(x.every(y => Array.isArray(y)) ? ' / ' : '')
      : x && typeof x === 'object' && 'b' in x
        ? String((x as { b: string }).b)
        : '';

describe('what to land on', () => {
  it('is the 3rd and 7th of a seventh chord, in a major key', () => {
    const S = st('C', 'major', TURN);
    expect([0, 1, 2, 3].map(i => land(S, i))).toEqual(['E 3rd, B 7th', 'C ♭3rd, G ♭7th', 'F ♭3rd, C ♭7th', 'B 3rd, F ♭7th']);
    expect([0, 1, 2, 3].map(i => info(S, i).name)).toEqual(['Cmaj7', 'Am7', 'Dm7', 'G7']);
    expect([0, 1, 2, 3].map(i => info(S, i).numeral)).toEqual(['Imaj7', 'vi7', 'ii7', 'V7']);
  });
  it('is spelled for the key: flats in E♭ major, sharps in A major', () => {
    const E = st('Eb', 'major', II_V_I);
    expect([0, 1, 2].map(i => land(E, i))).toEqual(['A♭ ♭3rd, E♭ ♭7th', 'D 3rd, A♭ ♭7th', 'G 3rd, D 7th']);
    const A = st('A', 'major', II_V_I);
    expect([0, 1, 2].map(i => land(A, i))).toEqual(['D ♭3rd, A ♭7th', 'G♯ 3rd, D ♭7th', 'C♯ 3rd, G♯ 7th']);
  });
  it('in a minor key: the half-diminished ii, the dominant V with its raised 3rd, the minor i', () => {
    const S = st('A', 'aeolian', [
      [2, 'm7b5'],
      [7, '7'],
      [0, 'm7']
    ]);
    expect([0, 1, 2].map(i => info(S, i).name)).toEqual(['Bm7♭5', 'E7', 'Am7']);
    expect([0, 1, 2].map(i => land(S, i))).toEqual(['D ♭3rd, A ♭7th', 'G♯ 3rd, D ♭7th', 'C ♭3rd, G ♭7th']);
    // the V7 of a minor key leaves the key: its 3rd is the raised 7th degree
    expect(info(S, 1).inKey).toBe(false);
    expect(info(S, 1).outside.map(t => t.n)).toEqual(['G♯']);
    expect([info(S, 0).inKey, info(S, 2).inKey]).toEqual([true, true]);
    // the ♭5 is a chord tone of the half-diminished chord, not a target
    expect(info(S, 0).tones.map(t => `${t.n} ${t.role}`)).toEqual(['B root', 'D ♭3rd', 'F ♭5th', 'A ♭7th']);
  });
  it('a triad has no 7th: every note of it is a target; a power chord has only its root and 5th', () => {
    const S = st('G', 'major', [
      [0, 'maj'],
      [9, 'min'],
      [5, '5'],
      [7, 'sus4'],
      [0, '6']
    ]);
    expect(land(S, 0)).toBe('G root, B 3rd, D 5th');
    expect(land(S, 1)).toBe('E root, G ♭3rd, B 5th');
    expect(land(S, 2)).toBe('C root, G 5th');
    expect([info(S, 2).third, info(S, 2).seventh]).toEqual([null, null]);
    // a sus chord's 4th stands where the 3rd would be; a sixth chord's 6th where the 7th would be
    expect(land(S, 3)).toBe('D root, G 4th, A 5th');
    expect(land(S, 4)).toBe('B 3rd, E 6th');
  });
  it('extended and altered chords still land on the 3rd and 7th', () => {
    const S = st('C', 'major', [
      [7, '9'],
      [7, '7b9'],
      [0, 'maj9'],
      [2, 'm9'],
      [11, 'dim7']
    ]);
    expect([0, 1, 2, 3].map(i => land(S, i))).toEqual(['B 3rd, F ♭7th', 'B 3rd, F ♭7th', 'E 3rd, B 7th', 'F ♭3rd, C ♭7th']);
    expect(info(S, 4).targets.map(t => t.pc)).toEqual([2, 8]); // B dim7: D and A♭ (its diminished 7th)
  });
  it('has nothing to say with no chords, and takes the chord sounding over the one selected', () => {
    const S = st('C', 'major', []);
    expect(IM.chordInfo(S.prog, 0)).toBeNull();
    expect(IM.nextInfo(S.prog, 0)).toBeNull();
    const P = preset('12-bar blues').prog;
    P.sel = 4;
    expect([IM.curIndex(P, -1), IM.curIndex(P, 8), IM.curIndex(P, 99)]).toEqual([4, 8, P.items.length - 1]);
    // one chord has no next chord
    expect(IM.nextInfo(st('C', 'major', [[0, 'maj7']]).prog, 0)).toBeNull();
  });
});

describe('the scale for each chord', () => {
  it('is the mode of the key on each of its chords', () => {
    const S = st('C', 'major', ALL7);
    expect(S.prog.items.map((_x, i) => info(S, i).scale.name)).toEqual([
      'C Major (Ionian)',
      'D Dorian',
      'E Phrygian',
      'F Lydian',
      'G Mixolydian',
      'A Natural minor (Aeolian)',
      'B Locrian'
    ]);
    // all seven are the same seven notes
    S.prog.items.forEach((_x, i) => expect([...info(S, i).scale.pcs].sort((a, b) => a - b)).toEqual([0, 2, 4, 5, 7, 9, 11]));
    const B = st('Bb', 'major', II_V_I);
    expect([info(B, 0).scale.name, info(B, 1).scale.name]).toEqual(['C Dorian', 'F Mixolydian']);
  });
  it('in a minor key, and on chords from outside the key', () => {
    const S = preset('Minor ii–V–i');
    expect([0, 1, 2].map(i => info(S, i).name)).toEqual(['Dm7♭5', 'G7♭9', 'Cm7']);
    expect([0, 1, 2].map(i => info(S, i).scale.name)).toEqual(['D Locrian', 'G Phrygian dominant', 'C Natural minor (Aeolian)']);
    // G Phrygian dominant: G A♭ B C D E♭ F, the 5th mode of C harmonic minor
    expect(names(S, info(S, 1), info(S, 1).scale.pcs)).toEqual(['G', 'A♭', 'B', 'C', 'D', 'E♭', 'F']);
    const X = preset('Tritone sub ii–V–I');
    expect([0, 1, 2].map(i => info(X, i).name)).toEqual(['Dm7', 'D♭7', 'Cmaj7']);
    expect(info(X, 1).numeral).toBe('♭II7');
    expect(info(X, 1).inKey).toBe(false);
    // the notes to land on are in the scale chosen for the chord, whatever the chord (an altered scale has no plain 5th,
    // so not every chord tone is), and the instrument shows every chord tone all the same
    PRESETS.forEach(p => {
      const Y = preset(p.name, { inst: 'guitar' });
      Y.prog.items.forEach((_x, i) => {
        const c = info(Y, i),
          on = new Set<number>();
        c.targets.forEach(t => expect(c.scale.pcs, `${p.name}: ${c.name} in ${c.scale.name}`).toContain(t.pc));
        IM.shown(Y, i).dots.forEach((d, k) => {
          if (isLit(d)) on.add(pcOf(Y, k));
        });
        c.tones.forEach(t => expect(on.has(t.pc), `${p.name}: ${t.n} of ${c.name}`).toBe(true));
      });
    });
  });
  it('the Notes choices: the chord’s scale, the key’s, pentatonic, blues, chord tones', () => {
    const S = st('A', 'aeolian', [
      [0, 'm7'],
      [7, '7']
    ]);
    const c = info(S, 1),
      set = (n: string) =>
        names(
          S,
          c,
          [...IM.noteSet(S.prog, c, n).pcs].sort((a, b) => ((a - 9 + 12) % 12) - ((b - 9 + 12) % 12))
        );
    expect(set('key')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(set('pent')).toEqual(['A', 'C', 'D', 'E', 'G']);
    expect(IM.noteSet(S.prog, c, 'blues').pcs).toEqual(new Set([9, 0, 2, 3, 4, 7]));
    expect(IM.noteSet(S.prog, c, 'tones').pcs).toEqual(new Set([4, 8, 11, 2]));
    expect(IM.noteSet(S.prog, c, 'chord').pcs).toEqual(new Set(c.scale.pcs));
    expect(c.scale.name).toBe('E Phrygian dominant');
    expect(IM.noteSet(S.prog, c, 'blues').blue).toBe(3);
    expect(IM.noteSet(S.prog, c, 'pent').blue).toBeNull();
    expect(IM.noteSet(S.prog, c, 'pent').name).toBe('A minor pentatonic');
    // a major key takes the major pentatonic, and its blue note is the ♭3
    const M = st('G', 'major', [[0, 'maj7']]);
    expect([...IM.noteSet(M.prog, info(M, 0), 'pent').pcs].sort((a, b) => a - b)).toEqual([2, 4, 7, 9, 11]);
    expect(IM.noteSet(M.prog, info(M, 0), 'blues').blue).toBe(10);
    // with no chord the key's scale shows
    expect(IM.noteSet(M.prog, null, 'chord').pcs).toEqual(IM.keyPcs(M.prog));
    expect(IM.noteOpts(S.prog).map(o => o[0])).toEqual(IMP_NOTES.map(o => o[0]));
  });
});

describe('notes to pass through', () => {
  const pass = (S: AppState, i: number, notes = 'chord'): string[] => {
    const c = info(S, i);
    return names(S, c, IM.passNotes(c, IM.noteSet(S.prog, c, notes)));
  };
  it('are the scale notes a semitone above a chord tone', () => {
    const S = st('C', 'major', ALL7);
    // Cmaj7: F over E. Dm7: none. Em7: F over E, C over B. Fmaj7: none. G7: C over B. Am7: F over E. Bm7♭5: C over B.
    expect(S.prog.items.map((_x, i) => pass(S, i))).toEqual([['F'], [], ['F', 'C'], [], ['C'], ['F'], ['C']]);
  });
  it('a triad counts the notes it has; the blue note is always one to pass through', () => {
    const S = st('C', 'major', [
      [0, 'maj'],
      [0, '5']
    ]);
    expect(pass(S, 0)).toEqual(['F']);
    expect(pass(S, 1)).toEqual([]); // nothing sits a semitone above C or G in C major
    expect(pass(S, 0, 'blues')).toEqual(['E♭']);
    expect(pass(S, 0, 'tones')).toEqual([]);
  });
});

describe('into the next chord', () => {
  const mv = (S: AppState, a: number, b: number): string[] => IM.moves(info(S, a), info(S, b)).map(IM.moveLine).sort();
  it('ii–V–I: one note holds and the other falls a semitone, each time', () => {
    const S = st('C', 'major', II_V_I);
    expect(mv(S, 0, 1)).toEqual(['C down a semitone to B, the 3rd', 'Hold F: it becomes the ♭7th']);
    expect(mv(S, 1, 2)).toEqual(['F down a semitone to E, the 3rd', 'Hold B: it becomes the 7th']);
    const m = IM.moves(info(S, 0), info(S, 1));
    expect(m.find(x => x.hold)).toMatchObject({ from: 'F', to: 'F', d: 0, role: '♭7th' });
    expect(m.find(x => !x.hold)).toMatchObject({ from: 'C', to: 'B', d: -1, role: '3rd' });
  });
  it('the same in F and in a minor key', () => {
    const F = st('F', 'major', II_V_I);
    expect(mv(F, 0, 1)).toEqual(['F down a semitone to E, the 3rd', 'Hold B♭: it becomes the ♭7th']);
    expect(mv(F, 1, 2)).toEqual(['B♭ down a semitone to A, the 3rd', 'Hold E: it becomes the 7th']);
    const S = preset('Minor ii–V–i');
    expect(mv(S, 0, 1)).toEqual(['C down a semitone to B, the 3rd', 'Hold F: it becomes the ♭7th']);
    expect(mv(S, 1, 2)).toEqual(['B down a semitone to B♭, the ♭7th', 'D up a semitone to E♭, the ♭3rd']);
  });
  it('blues: I7 to IV7 moves both targets down a semitone; no step is ever more than a tritone', () => {
    const S = preset('12-bar blues');
    expect(mv(S, 3, 4)).toEqual(['B♭ down a semitone to A, the 3rd', 'E down a semitone to E♭, the ♭7th']);
    PRESETS.forEach(p => {
      const Y = preset(p.name);
      Y.prog.items.forEach((_x, i) => {
        const a = info(Y, i),
          b = IM.nextInfo(Y.prog, i);
        if (!b) return;
        const ms = IM.moves(a, b);
        expect(ms.length).toBe(b.targets.length);
        ms.forEach(m => {
          expect(Math.abs(m.d)).toBeLessThanOrEqual(6);
          expect(m.hold).toBe(m.d === 0);
        });
      });
    });
  });
  it('guide-tone lines run through the changes by the smallest steps', () => {
    const S = st('C', 'major', II_V_I);
    const lines = IM.guideLines(S.prog, 0, 3);
    expect(lines.map(l => l.tones.map(t => t.n).join(' ')).sort()).toEqual(['C B B', 'F F E']);
    lines.forEach(l => expect([l.cost, l.max]).toEqual([1, 1]));
  });
});

describe('drills', () => {
  it('each has its instruction, and only two limit the notes', () => {
    const S = st('C', 'major', TURN);
    IMP_DRILLS.forEach(([id]) => {
      const d = IM.drillText({ ...S, imp: { ...S.imp, drill: id } });
      expect(d.text.length).toBeGreaterThan(10);
      expect(d.why.length).toBeGreaterThan(10);
      expect(IM.drillSet(S.prog, id) !== null).toBe(id === 'three' || id === 'rhythm');
    });
  });
  it('Three notes: three notes of the key’s pentatonic that clash with no chord of the progression', () => {
    const S = st('C', 'major', TURN);
    const p = IM.drillPick(S.prog);
    expect(p.three.length).toBe(3);
    p.three.forEach(pc => expect([0, 2, 4, 7, 9]).toContain(pc));
    expect(p.clash3).toBe(0);
    // none of the three is a semitone above a chord tone of any chord
    S.prog.items.forEach((_x, i) => {
      const ch = info(S, i).tones.map(t => t.pc);
      p.three.forEach(pc => expect(!ch.includes(pc) && ch.includes((pc + 11) % 12)).toBe(false));
    });
    // in a minor key they come from the minor pentatonic
    const A = st('A', 'aeolian', [
      [0, 'm7'],
      [5, 'm7'],
      [7, 'm7']
    ]);
    IM.drillPick(A.prog).three.forEach(pc => expect([9, 0, 2, 4, 7]).toContain(pc));
  });
  it('One note: a note of the key that fits every chord, the key’s 5th when it does', () => {
    const S = st('C', 'major', TURN);
    expect(IM.drillPick(S.prog).one).toBe(7);
    expect(IM.drillPick(S.prog).clash1).toBe(0);
    expect(IM.drillSet(S.prog, 'rhythm')).toEqual(new Set([7]));
    expect(IM.drillText({ ...S, imp: { ...S.imp, drill: 'rhythm' } }).text).toContain('G');
  });
  it('the note-limiting drills really limit the instrument, on the neck and the keyboard', () => {
    (['guitar', 'bass', 'keys'] as const).forEach(inst => {
      const pcsOf = (drill: string): Set<number> => {
        const S = st('C', 'major', TURN, { inst }, { drill, ahead: false }),
          out = new Set<number>();
        IM.shown(S, 0).dots.forEach((d, k) => {
          if (isLit(d)) out.add(pcOf(S, k));
        });
        return out;
      };
      expect(pcsOf('free').size).toBe(7);
      expect(pcsOf('three')).toEqual(new Set(IM.drillPick(st('C', 'major', TURN).prog).three));
      expect(pcsOf('rhythm')).toEqual(new Set([7]));
      expect(pcsOf('beat1').size).toBe(7); // every note stays; the ones outside the chord are only fainter
    });
  });
  it('One string keeps to one string of the neck, and to one octave of the keyboard', () => {
    const S = st('C', 'major', [[0, 'maj7']], { inst: 'guitar' }, { drill: 'string' }),
      s = IM.drillString(SH.tuningOf(S));
    expect(s).toBe(4); // the B string of a guitar
    const lit = [...IM.shown(S, 0).dots].filter(([, d]) => isLit(d));
    expect(lit.length).toBeGreaterThan(5);
    lit.forEach(([k]) => expect(String(k).split(':')[0]).toBe(String(s)));
    const B = st('C', 'major', [[0, 'maj7']], { inst: 'bass' }, { drill: 'string' });
    expect(IM.drillString(SH.tuningOf(B))).toBe(2); // the D string of a bass
    // on the keyboard the drill is named for what it does there
    const label = (inst: AppState['inst']) => IM.drillOpts({ ...S, inst }).find(o => o[0] === 'string')![1];
    expect([label('guitar'), label('bass'), label('keys')]).toEqual(['One string', 'One string', 'One octave']);
    const K = st('C', 'major', [[0, 'maj7']], { inst: 'keys' }, { drill: 'string' }),
      keys = [...IM.shown(K, 0).dots].filter(([, d]) => isLit(d));
    expect(keys.length).toBeGreaterThan(5);
    keys.forEach(([k]) => {
      expect(+k).toBeGreaterThanOrEqual(IM.DRILL_OCTAVE[0]);
      expect(+k).toBeLessThanOrEqual(IM.DRILL_OCTAVE[1]);
    });
  });
  it('Target on beat 1 marks the first beat', () => {
    const S = preset('12-bar blues');
    expect(IM.top(S, stopped).mark1).toBe(false);
    S.imp.drill = 'beat1';
    const u = IM.top(S, stopped);
    expect(u.mark1).toBe(true);
    expect(u.bars.every(b => !b.tag)).toBe(true);
  });
});

describe('the instrument', () => {
  const kinds = (S: AppState, i: number) => {
    const by: Record<string, Set<number>> = {};
    IM.shown(S, i).dots.forEach((d, k) => {
      const c = d.cls || '',
        kind = d.sq ? 'target' : /\bps\b/.test(c) ? 'pass' : /\bsc\b/.test(c) ? 'scale' : /\bnxo\b/.test(c) ? 'nextonly' : 'chord';
      (by[kind] = by[kind] || new Set()).add(pcOf(S, k));
      if (d.ring) (by.ring = by.ring || new Set()).add(pcOf(S, k));
    });
    return by;
  };
  it('draws targets as squares, rings the next chord’s targets, and marks the notes to pass through', () => {
    const S = st('C', 'major', II_V_I, { inst: 'guitar' });
    const k = kinds(S, 1); // over G7, into Cmaj7
    expect(k.target).toEqual(new Set([11, 5])); // B and F
    expect(k.chord).toEqual(new Set([7, 2])); // G and D
    expect(k.pass).toEqual(new Set([0])); // C, a semitone above B
    expect(k.scale).toEqual(new Set([9, 4])); // A and E
    expect(k.ring).toEqual(new Set([4, 11])); // E and B, the targets of Cmaj7
    // the two switches take the rings and the pass marks away
    S.imp.ahead = false;
    S.imp.pass = false;
    const k2 = kinds(S, 1);
    expect(k2.ring).toBeUndefined();
    expect(k2.pass).toBeUndefined();
    expect(k2.scale).toEqual(new Set([9, 4, 0]));
  });
  it('a next target outside the notes on show is still shown, as a dark dot with a ring', () => {
    const S = preset('Minor ii–V–i', { inst: 'guitar' });
    const k = kinds(S, 0); // Dm7♭5 (D Locrian) into G7♭9, whose 3rd B is not in the scale
    expect(k.nextonly).toEqual(new Set([11]));
    expect(k.ring).toEqual(new Set([11, 5]));
  });
  it('the same on bass and keys; chord tones only shows nothing else', () => {
    (['bass', 'keys'] as const).forEach(inst => {
      const S = st(
        'C',
        'major',
        [
          [7, '7'],
          [0, 'maj7']
        ],
        { inst },
        { notes: 'tones', ahead: false }
      );
      expect(IM.shown(S, 0).inst).toBe(inst === 'keys' ? 'keys' : 'neck');
      const k = kinds(S, 0);
      expect(k.target).toEqual(new Set([11, 5]));
      expect(k.chord).toEqual(new Set([7, 2]));
      expect([k.scale, k.pass]).toEqual([undefined, undefined]);
    });
  });
  it('labels dots plainly, by note, by degree in the key or by degree of the chord', () => {
    const S = st(
      'C',
      'major',
      [
        [7, '7'],
        [0, 'maj7']
      ],
      { inst: 'guitar' },
      { ahead: false }
    );
    // the open B string (string 4, fret 0) over G7: the note B, the 7th degree of C, the 3rd of G7
    const lab = (l: string) => {
      S.imp.lab = l;
      return IM.shown(S, 0).dots.get('4:0')!.lab;
    };
    expect([lab('none'), lab('note'), lab('key'), lab('chord')]).toEqual(['', 'B', '7', '3']);
    expect(IM.labOpts().map(o => o[0])).toEqual(['none', 'note', 'key', 'chord']);
  });
  it('one position lights only its own frets and leaves the neighbours faint', () => {
    const S = st('A', 'aeolian', [[0, 'm7']], { inst: 'guitar' });
    const ps = IM.positions(S);
    expect(ps.length).toBeGreaterThanOrEqual(5);
    ps.forEach((p, i) => {
      expect(p.hi - p.lo).toBeLessThanOrEqual(6);
      if (i) expect(p.lo).toBeGreaterThanOrEqual(ps[i - 1].lo);
    });
    S.imp.pos = '1';
    const p = IM.position(S)!;
    let lit = 0,
      faint = 0;
    IM.shown(S, 0).dots.forEach((d, k) => {
      const f = +String(k).split(':')[1];
      if (d.st === 'ghost') faint++;
      else {
        lit++;
        expect(f).toBeGreaterThanOrEqual(p.lo);
        expect(f).toBeLessThanOrEqual(p.hi);
      }
    });
    expect(lit).toBeGreaterThan(10);
    expect(faint).toBeGreaterThan(10);
    S.imp.pos = 'all';
    expect(IM.position(S)).toBeNull();
    expect(IM.positions({ ...S, inst: 'keys' })).toEqual([]);
  });
});

describe('lick ideas', () => {
  const mk = (key: string) => st(key, 'major', TURN);
  it('are worked out in the key: the same ideas a 4th up are the same notes a 4th up', () => {
    const c = IM.licks(mk('C').prog, 0),
      f = IM.licks(mk('F').prog, 0);
    expect(c.length).toBe(5);
    expect(new Set(c.map(l => l.id)).size).toBe(5);
    c.forEach((l, i) => expect(f[i].pcs).toEqual(l.pcs.map(p => (p + 5) % 12)));
    // climb to the 3rd of Cmaj7 through the pentatonic: G A C D E
    expect(c[0].pcs).toEqual([7, 9, 0, 2, 4]);
    expect(c[0].notes).toContain('G A C D E');
    // one chord has no guide-tone line: there are no changes to outline
    expect(IM.licks(st('C', 'major', [[0, 'maj7']]).prog, 0).map(l => l.id)).not.toContain('guide');
    // the guide-tone line holds one target per chord
    expect(c[1].pcs.length).toBe(4);
    c[1].pcs.forEach((pc, i) => expect(info(mk('C'), i).targets.map(t => t.pc)).toContain(pc));
  });
  it('every lick has a direction for each note, in every library progression', () => {
    PRESETS.forEach(p => {
      const S = preset(p.name);
      S.prog.items.forEach((_x, i) =>
        IM.licks(S.prog, i).forEach(l => {
          expect(l.pcs.length).toBe(l.dirs.length);
          expect(l.pcs.length).toBeGreaterThan(1);
          expect(`${l.name}${l.notes}${l.text}${l.over}`).not.toMatch(/undefined|NaN/);
        })
      );
    });
  });
  it('are laid out in one position of the neck and in one stretch of the keyboard', () => {
    const S = mk('C'),
      t = SH.tuningOf(S);
    IM.licks(S.prog, 0).forEach(l => {
      const cells = IM.lickCells(t, S.frets, l, 4, 8);
      expect(cells.length).toBe(l.pcs.length);
      cells.forEach((c, i) => {
        const [s, f] = c;
        expect((t.midi[s] + f) % 12).toBe(l.pcs[i]);
        expect(f).toBeGreaterThanOrEqual(3);
        expect(f).toBeLessThanOrEqual(9);
      });
      const keys = IM.lickKeys(l);
      keys.forEach((m, i) => expect(m % 12).toBe(l.pcs[i]));
      expect(Math.max(...keys) - Math.min(...keys)).toBeLessThanOrEqual(14);
      // a step marked up goes up, one marked down goes down
      const steps = IM.lickSteps(l);
      l.dirs.forEach((d, i) => {
        if (i && d > 0) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
        if (i && d < 0) expect(steps[i]).toBeLessThan(steps[i - 1]);
      });
    });
  });
  it('the one on show is numbered on the instrument and joined by a route; the rest fades', () => {
    const S = { ...mk('C'), inst: 'guitar' as const };
    const x = IM.shown(S, 0, 0),
      lk = [...x.dots.values()].filter(d => /\blk\b/.test(d.cls || ''));
    expect(lk.map(d => d.lab).sort()).toEqual(['1', '2', '3', '4', '5']);
    expect(x.overlay.length).toBeGreaterThan(0);
    expect([...x.dots.values()].some(d => /lkdim/.test(d.cls || ''))).toBe(true);
    expect(IM.legend(S, { ...stopped, lick: 0 }).lickName).toBe(IM.licks(S.prog, 0)[0].name);
    expect(IM.legend(S, stopped).lick).toBe('');
  });
});

describe('lane, cards and legend', () => {
  it('the lane has every chord with its numeral, scale and targets; long progressions go compact', () => {
    const S = st('C', 'major', [
      [0, 'maj7'],
      [9, 'm7', 2],
      [2, 'm7'],
      [7, '7', 8]
    ]);
    const t = IM.top(S, stopped);
    expect(t.active).toBe(true);
    expect(t.keyName).toBe('C major');
    expect(t.bars.map(b => [b.name, b.numeral, b.land.join(' ')])).toEqual([
      ['Cmaj7', 'Imaj7', 'E B'],
      ['Am7', 'vi7', 'C G'],
      ['Dm7', 'ii7', 'F C'],
      ['G7', 'V7', 'B F']
    ]);
    expect(t.bars.map(b => b.beats)).toEqual([4, 2, 4, 8]);
    expect([t.compact, t.cur, t.playing]).toEqual([false, 0, false]);
    expect(IM.top(preset('12-bar blues'), stopped).compact).toBe(true);
  });
  it('Now and Next follow the chord sounding while the band plays, else the chord selected', () => {
    const S = st('C', 'major', II_V_I);
    S.prog.sel = 2;
    const a = IM.top(S, stopped);
    expect([a.cur, a.now!.name, a.next!.name]).toEqual([2, 'Cmaj7', 'Dm7']);
    const b = IM.top(S, { playing: true, idx: 0, beat: 2, lick: -1 });
    expect([b.cur, b.playing, b.beat, b.now!.name, b.next!.name]).toEqual([0, true, 2, 'Dm7', 'G7']);
    expect(b.now!.land.map(t => `${t.note} ${t.role}`)).toEqual(['F ♭3rd', 'C ♭7th']);
    expect(text(b.next!.moves)).toContain('Hold');
    expect(b.next!.moves.length).toBe(2);
    // the same chord twice: nothing to move to
    const same = IM.top(preset('12-bar blues'), stopped);
    expect(same.next!.moves).toEqual([]);
    expect(same.next!.note).toMatch(/same chord/i);
  });
  it('says what the chord is for: home, leaving, tension', () => {
    const S = st('C', 'major', [
      [0, 'maj7'],
      [2, 'm7'],
      [7, '7']
    ]);
    const say = (i: number) => IM.top({ ...S, prog: { ...S.prog, sel: i } }, stopped).now!.say;
    expect(say(0)).toMatch(/^Home/);
    expect(say(1)).toMatch(/^Leaving/);
    expect(say(2)).toMatch(/^Tension/);
    expect(say(2)).toContain('tritone');
    // a 7th chord from outside the key says which of its notes are outside
    const X = preset('Tritone sub ii–V–I');
    expect(IM.top({ ...X, prog: { ...X.prog, sel: 1 } }, stopped).now!.say).toMatch(/outside the key/);
  });
  it('with no chords the page still draws: the key’s scale, and every sheet', () => {
    (['guitar', 'bass', 'keys'] as const).forEach(inst => {
      const S = st('D', 'dorian', [], { inst });
      const t = IM.top(S, stopped);
      expect([t.bars, t.now, t.next]).toEqual([[], null, null]);
      expect(IM.shown(S, 0).dots.size).toBeGreaterThan(0);
      expect(IM.legend(S, stopped).items).toEqual([]);
      IMP_SHEETS.forEach(([id]) => expect(IM.sheet({ ...S, imp: { ...S.imp, sheet: id } }, stopped).title).toBeTruthy());
    });
  });
  it('the legend lists only the markers on show', () => {
    const S = st('C', 'major', [
      [7, '7'],
      [0, 'maj7']
    ]);
    const kinds = (imp: Partial<AppState['imp']>, inst: AppState['inst'] = 'guitar') =>
      IM.legend({ ...S, inst, imp: { ...S.imp, ...imp } }, stopped).items.map(x => x.kind);
    expect(kinds({})).toEqual(['target', 'chord', 'scale', 'pass', 'next']);
    expect(kinds({ ahead: false, pass: false })).toEqual(['target', 'chord', 'scale']);
    expect(kinds({ notes: 'tones', ahead: false })).toEqual(['target', 'chord']);
  });
});

describe('the reference panel', () => {
  const S = st('C', 'major', TURN);
  const sheet = (id: string, Y: AppState = S) => IM.sheet({ ...Y, imp: { ...Y.imp, sheet: id } }, stopped);
  it('opens where there is room beside the instrument, until the player chooses', () => {
    expect([IM.refOpen(S, true), IM.refOpen(S, false)]).toEqual([true, false]);
    const open = { ...S, imp: { ...S.imp, ref: 'open' } },
      shut = { ...S, imp: { ...S.imp, ref: 'shut' } };
    expect([IM.refOpen(open, false), IM.refOpen(shut, true)]).toEqual([true, false]);
    const r = IM.ref(S, stopped, true);
    expect([r.active, r.open, r.sheet]).toEqual([true, true, 'scales']);
    expect(r.sheets.map(c => c.value)).toEqual(IMP_SHEETS.map(s => s[0]));
    expect(r.sheets.filter(c => c.on).map(c => c.value)).toEqual(['scales']);
  });
  it('Scale per chord: one row per different chord; a row selects its chord', () => {
    const b = sheet('scales').table!;
    expect(b.rows.map(r => plain(r.cells[0]))).toEqual(['Cmaj7', 'Am7', 'Dm7', 'G7']);
    expect(b.rows.map(r => r.sel)).toEqual([0, 1, 2, 3]);
    expect(b.rows.map(r => r.cur)).toEqual([true, false, false, false]);
    expect(b.rows[3].cells.map(plain)).toEqual(['G7', 'G Mixolydian', 'B, F', 'C']);
    // the blues has twelve chords but three different ones
    const bl = sheet('scales', preset('12-bar blues')).table!;
    expect(bl.rows.map(r => r.sel)).toEqual([0, 4, 8]);
  });
  it('Targets: the moves between each pair of chords, and the lines through them', () => {
    const b = sheet('targets');
    expect(b.table!.rows.length).toBe(4);
    expect(b.table!.rows[2].cells.map(plain)).toEqual(['Dm7 → G7', 'C down a semitone to B, the 3rd / Hold F: it becomes the ♭7th']);
    expect(text(b.paras)).toContain('→');
  });
  it('Mode moods: each mode’s own note, from the app’s table', () => {
    const b = sheet('modes').table!;
    expect(b.rows.length).toBe(7);
    const note = (name: string) => text(b.rows.find(r => text(r.cells[0]).includes(name))!.cells[2]);
    expect(note('Dorian')).toContain('6');
    expect(note('Phrygian')).toContain('♭2');
    expect(note('Lydian')).toContain('♯4');
    expect(note('Mixolydian')).toContain('♭7');
    expect(note('Aeolian')).toContain('♭6');
    expect(note('Locrian')).toContain('♭5');
    T.MODES.forEach(m => expect(IM.modeNote(m.id)).toBe((SH.CHAR[m.id] || ['4'])[0]));
    // the mode in use over the chord selected is marked
    expect(b.rows.filter(r => r.cur).length).toBe(1);
    expect(text(b.rows.find(r => r.cur)!.cells[0])).toContain('Ionian');
  });
  it('Phrasing, Lick ideas and Games have their lists; a game starts its drill', () => {
    expect(sheet('phrase').tips!.length).toBeGreaterThanOrEqual(6);
    const l = sheet('licks').licks!;
    expect(l.length).toBe(5);
    expect(l.every(x => !x.on)).toBe(true);
    const on = IM.sheet({ ...S, imp: { ...S.imp, sheet: 'licks' } }, { ...stopped, lick: 2 }).licks!;
    expect(on.map(x => x.on)).toEqual([false, false, true, false, false]);
    const g = sheet('games', { ...S, imp: { ...S.imp, drill: 'three' } }).tips!;
    expect(g.filter(t => t.action === 'idrill').map(t => t.value)).toEqual(['beat1', 'three', 'string', 'rhythm']);
    expect(g.filter(t => t.on).map(t => t.value)).toEqual(['three']);
  });
  const SAMPLE = ['Minor ii–V–i', 'Tritone sub ii–V–I', '12-bar blues', 'Dominant funk'];
  const sweep = (list: typeof PRESETS) =>
    list.forEach(p =>
      (['guitar', 'bass', 'keys'] as const).forEach(inst => {
        const Y = preset(p.name, { inst });
        IMP_SHEETS.forEach(([id]) => {
          const b = sheet(id, Y);
          expect(b.title.length).toBeGreaterThan(3);
          expect(text(b)).not.toMatch(/undefined|NaN/);
        });
        expect(text(IM.top(Y, stopped))).not.toMatch(/undefined|NaN/);
        Y.prog.items.forEach((_x, i) => expect(IM.shown(Y, i, i % 5).dots.size).toBeGreaterThan(0));
      })
    );
  it('every sheet draws for progressions in major, in minor and with chords from outside the key, on every instrument', () => {
    expect(SAMPLE.every(n => PRESETS.some(p => p.name === n))).toBe(true);
    sweep(PRESETS.filter(p => SAMPLE.includes(p.name)));
  });
  slow('every sheet draws for every library progression on every instrument', () => sweep(PRESETS), 120000);
});

describe('with the band', () => {
  const S = st('C', 'major', [[0, 'maj7']]);
  const ctx = (inst: AppState['inst'], g: string, k: string): PG.ProgCtx => {
    const Y = clone(S);
    Y.inst = inst;
    Y.prog.parts.guitar.role = g;
    Y.prog.parts.keys.role = k;
    return { prog: Y.prog, inst, tuning: SH.tuningOf(Y), guitarTuning: Y.tun.guitar, frets: Y.frets };
  };
  it('the lead run of the instrument on show sits out; the saved role is not touched', () => {
    const c = ctx('guitar', 'run', 'chords'),
      s = IM.soloCtx(c);
    expect(s.prog.parts.guitar.role).toBe('off');
    expect(c.prog.parts.guitar.role).toBe('run');
    expect(s.prog.parts.keys).toBe(c.prog.parts.keys);
    const k = ctx('keys', 'chords', 'run');
    expect(IM.soloCtx(k).prog.parts.keys.role).toBe('off');
    expect(IM.soloCtx(k).prog.parts.guitar.role).toBe('chords');
    // no note of the plan belongs to the part that sits out, and the other part still plays
    const plan = PG.buildPlan(IM.soloCtx(k)),
      parts = new Set(plan.flatMap(pl => (pl ? pl.notes.map(n => n.part) : [])));
    expect([parts.has('keys'), parts.has('guitar')]).toEqual([false, true]);
  });
  it('everything else plays on: chords stay, the other instrument’s run stays, the bass has no run to drop', () => {
    const a = ctx('guitar', 'chords', 'run');
    expect(IM.soloCtx(a)).toBe(a);
    const b = ctx('bass', 'run', 'run');
    expect(IM.soloCtx(b)).toBe(b);
    const c = ctx('keys', 'run', 'chords');
    expect(IM.soloCtx(c)).toBe(c);
  });
});
