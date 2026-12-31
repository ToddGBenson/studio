// The Write page's theory: what each progression tool does to the chords and the reason it gives, the cadences, the
// motif's transforms, the plan of a solo, and the page as data. The expected chords and notes are written out by hand
// from the theory, in several keys, major and minor, triads and sevenths.
import { describe, it, expect } from 'vitest';
import * as WR from '../src/write';
import * as PG from '../src/prog';
import { T } from '../src/theory';
import { clone, DEF, loadState, cleanMotif, type AppState, type ProgItem, type ProgState, type MotifNote } from '../src/state';
import { PRESETS, WRITE_IDEAS, WRITE_XF, WRITE_ARCS, WRITE_MOTIFS, IMP_DRILLS, IMP_SHEETS, JAM_TLENS } from '../src/data';

type Ch = [semi: number, q: string, beats?: number];
/** The settings with a progression: its key, mode and chords (semitones above the key note, chord type, beats). */
function st(
  key: string,
  mode: string,
  chords: Ch[],
  sev = true,
  write: Partial<AppState['write']> = {},
  over: Partial<AppState> = {}
): AppState {
  const S = Object.assign(clone(DEF), { view: 'write' }, over);
  Object.assign(S.prog, { key, mode, sev, sel: 0, items: chords.map(([semi, q, b = 4]) => ({ semi, iv: PG.ivFor(mode, semi), q, b })) });
  Object.assign(S.write, write);
  return S;
}
const pr = (key: string, mode: string, chords: Ch[], sev = true): ProgState => st(key, mode, chords, sev).prog;
/** The chords by name; a chord that is not four beats long says how long it is. */
const names = (P: ProgState, items: ProgItem[]): string =>
  items.map(it => T.chordName(PG.chordRoot(P.key, it), it.q) + (it.b === 4 ? '' : ':' + it.b)).join(' ');
const after = (t: WR.Tool): string => names(t.P, t.after);
const plain = (r: unknown): string => (r as (string | { b: string })[]).map(x => (typeof x === 'string' ? x : x.b)).join('');
const pcsOf = (P: ProgState, it: ProgItem): number[] => T.CH[it.q].pcset.map(x => (x + T.pc(P.key) + it.semi) % 12).sort((a, b) => a - b);

const II_V_I: Ch[] = [
  [2, 'm7'],
  [7, '7'],
  [0, 'maj7'],
  [0, 'maj7']
];
const FIFTIES: Ch[] = [
  [0, 'maj'],
  [9, 'min'],
  [5, 'maj'],
  [7, 'maj']
];
const C_251 = (): ProgState => pr('C', 'major', II_V_I);
const C_50S = (): ProgState => pr('C', 'major', FIFTIES, false);
const EB_TURN = (): ProgState =>
  pr('Eb', 'major', [
    [0, 'maj7'],
    [9, 'm7'],
    [2, 'm7'],
    [7, '7']
  ]);
const A_MIN = (): ProgState =>
  pr(
    'A',
    'aeolian',
    [
      [0, 'min'],
      [5, 'min'],
      [7, 'min'],
      [0, 'min']
    ],
    false
  );
const D_MIN_251 = (): ProgState =>
  pr('D', 'harmmin', [
    [2, 'm7b5'],
    [7, '7'],
    [0, 'm7'],
    [0, 'm7']
  ]);
const G_BLUES = (): ProgState =>
  pr('G', 'mixolydian', [
    [0, '7'],
    [5, '7'],
    [0, '7'],
    [7, '7']
  ]);
const FS_MAJ = (): ProgState =>
  pr(
    'F#',
    'major',
    [
      [0, 'maj'],
      [5, 'maj'],
      [7, '7'],
      [0, 'maj']
    ],
    false
  );
const EMPTY = (): ProgState => pr('C', 'major', []);

describe('what a chord does in its key', () => {
  it('home, away and tension in a major key, with sevenths and without', () => {
    const P = C_251();
    expect(P.items.map(it => WR.chordFn(P, it))).toEqual(['away', 'tension', 'home', 'home']);
    const Q = C_50S();
    expect(Q.items.map(it => WR.chordFn(Q, it))).toEqual(['home', 'home', 'away', 'tension']);
    expect(WR.keyItems(P).map(it => WR.chordFn(P, it))).toEqual(['home', 'away', 'home', 'away', 'tension', 'home', 'tension']);
  });
  it('in a minor key, and a chord from outside the key', () => {
    const P = D_MIN_251();
    expect(P.items.map(it => WR.chordFn(P, it))).toEqual(['away', 'tension', 'home', 'home']);
    const C = C_251(),
      it7 = (semi: number, q: string): ProgItem => ({ semi, iv: PG.ivFor('major', semi), q, b: 4 });
    // D♭7 and A7 have a tritone and pull somewhere; Fm and A♭ are trips away
    expect([it7(1, '7'), it7(9, '7'), it7(5, 'min'), it7(8, 'maj')].map(x => WR.chordFn(C, x))).toEqual([
      'tension',
      'tension',
      'away',
      'away'
    ]);
  });
  it('in a mode, the chords that carry its own note are its colour', () => {
    const P = pr('D', 'dorian', [
      [0, 'm7'],
      [5, '7']
    ]);
    // G7 holds B, the raised 6th that makes Dorian
    expect(P.items.map(it => WR.chordFn(P, it))).toEqual(['home', 'colour']);
  });
  it('the key’s chords: seven chords with their jobs, in major and in minor', () => {
    const k = WR.keyChords(C_251());
    expect(k.rows.map(r => plain(r[1]))).toEqual(['Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7', 'Am7', 'Bm7♭5']);
    expect(k.rows.map(r => plain(r[0]))).toEqual(['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7']);
    expect(k.rows.map(r => plain(r[2]))).toEqual(['Home', 'Leaving', 'Home, weaker', 'Leaving', 'Tension', 'Home, darker', 'Tension']);
    expect(k.rows.map(r => plain(r[3]))).toEqual(['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian']);
    const m = WR.keyChords(A_MIN());
    expect(m.rows.map(r => plain(r[1]))).toEqual(['Am7', 'Bm7♭5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7']);
    expect(plain(m.rows[0][2])).toContain('Home');
    // in a mode the note under the table names the note that makes the mode
    expect(WR.keyChords(pr('D', 'dorian', [])).note).toContain('Colour chords carry B,');
  });
});

describe('tritone substitution', () => {
  it('the dominant three whole tones away, which has the same 3rd and 7th', () => {
    const t = WR.tritone(C_251());
    expect(t.ok).toBe(true);
    expect(after(t)).toBe('Dm7 D♭7 Cmaj7 Cmaj7');
    expect([t.targets, t.target, t.chg]).toEqual([[1], 1, [1]]);
    // G7 has B and F; D♭7 has F and C♭: the same two notes
    const g = pcsOf(t.P, t.before[1]),
      d = pcsOf(t.P, t.after[1]);
    expect(g.filter(p => d.includes(p))).toEqual([5, 11]);
    expect(plain(t.why)).toBe(
      'G7 and D♭7 share their two restless notes, B and F (D♭7 spells B as C♭): the 3rd of one is the ♭7th of the other. So D♭7 pulls to Cmaj7 just as hard, and the bass now slides D, D♭, C by half steps.'
    );
    expect(t.show!.hot.slice().sort((a, b) => a - b)).toEqual([5, 11]);
  });
  it('in other keys: every result is a dominant 7th six semitones away sharing the tritone', () => {
    const cases: [ProgState, string][] = [
      [D_MIN_251(), 'Em7♭5 E♭7 Dm7 Dm7'],
      [G_BLUES(), 'G7 C7 G7 A♭7'],
      [FS_MAJ(), 'F♯ B G7 F♯'],
      [EB_TURN(), 'E♭maj7 Cm7 Fm7 F♭7']
    ];
    cases.forEach(([P, want]) => {
      const t = WR.tritone(P),
        o = t.before[t.target],
        n = t.after[t.target];
      expect(after(t)).toBe(want);
      expect([(n.semi - o.semi + 12) % 12, n.q]).toEqual([6, '7']);
      const third = (it: ProgItem): number => (T.pc(P.key) + it.semi + 4) % 12,
        seventh = (it: ProgItem): number => (T.pc(P.key) + it.semi + 10) % 12;
      expect([third(o), seventh(o)]).toEqual([seventh(n), third(n)]);
    });
    // every dominant of a blues can be picked, and the pick is honoured
    const b = WR.tritone(G_BLUES(), 1);
    expect(b.targets).toEqual([0, 1, 2, 3]);
    // the substitute's root is spelled from the key: in G the note between F and G is F♯
    expect(after(b)).toBe('G7 F♯7 G7 D7');
    expect(plain(WR.tritone(D_MIN_251()).why)).toContain('A7 and E♭7 share their two restless notes, C♯ and G (E♭7 spells C♯ as D♭)');
  });
  it('says so when no chord is a dominant, or there are no chords', () => {
    const t = WR.tritone(C_50S());
    expect(t.ok).toBe(false);
    expect(t.none).toContain('No chord here has both a major 3rd and a ♭7th');
    expect(WR.tritone(EMPTY()).none).toContain('no chords in the session');
  });
});

describe('secondary dominant', () => {
  it('the V7 of each degree of C major, placed before it', () => {
    // one chord of the key after C, a bar each: its dominant takes the second half of the C bar
    // (for F the C chord itself stands a fifth above, so it only becomes C7)
    const want: Record<number, [string, string]> = {
      2: ['A7', 'C♯'],
      4: ['B7', 'D♯'],
      5: ['C7', 'E'],
      7: ['D7', 'F♯'],
      9: ['E7', 'G♯']
    };
    const dia = WR.keyItems(pr('C', 'major', [], false));
    Object.entries(want).forEach(([semi, [dom, third]]) => {
      const tgt = dia.find(d => d.semi === +semi)!,
        P = pr(
          'C',
          'major',
          [
            [0, 'maj'],
            [tgt.semi, tgt.q]
          ],
          false
        ),
        t = WR.secdom(P),
        tn = T.chordName(PG.chordRoot('C', tgt), tgt.q);
      const at = +semi === 5 ? 0 : 1;
      expect(after(t)).toBe(at ? `C:2 ${dom}:2 ${tn}` : `C7 ${tn}`);
      expect(t.labels).toEqual({ [at]: 'V7 of ' + T.numeral(tgt.iv, tgt.q) });
      expect(plain(t.why)).toContain(`${dom} is the V7 of ${tn}. Its 3rd, ${third}, sits a semitone below`);
      // the dominant stands a fifth above its target and holds the target's leading note
      const d = t.after[at];
      expect([(d.semi - tgt.semi + 12) % 12, d.q]).toEqual([7, '7']);
      expect(pcsOf(P, d)).toContain((tgt.semi + 11) % 12);
    });
  });
  it('a chord already on the right root only becomes a dominant 7th', () => {
    const t = WR.secdom(C_251(), 1);
    expect(after(t)).toBe('D7 G7 Cmaj7 Cmaj7');
    expect(t.labels).toEqual({ 0: 'V7 of V7' });
    expect(plain(t.why)).toContain('F♯ is from outside the key');
    expect(after(WR.secdom(EB_TURN(), 2))).toBe('E♭maj7 C7 Fm7 B♭7');
    expect(after(WR.secdom(EB_TURN(), 3))).toBe('E♭maj7 Cm7 F7 B♭7');
  });
  it('wraps round the loop, keeps the length, and works in a minor key', () => {
    const t = WR.secdom(C_251(), 0);
    expect(after(t)).toBe('Dm7 G7 Cmaj7 Cmaj7:2 A7:2');
    expect(WR.beatsOf(t.after)).toBe(WR.beatsOf(t.before));
    const m = WR.secdom(A_MIN(), 1);
    // Am stands a fifth above Dm already: it becomes A7
    expect(after(m)).toBe('A7 Dm Em Am');
    expect(plain(m.why)).toContain('A7 is the V7 of Dm. Its 3rd, C♯, sits a semitone below D');
    expect(after(WR.secdom(A_MIN(), 2))).toBe('Am Dm:2 B7:2 Em Am');
  });
  it('never offers the home chord or a chord that has its dominant already', () => {
    expect(WR.secdom(C_251()).targets).toEqual([0, 1]);
    // after D7 the G7 has its dominant in front of it; D7 itself can take one more (A7), and so the tool stacks
    const again = withItems(C_251(), WR.secdom(C_251(), 1).after);
    expect(WR.secdom(again).targets).toEqual([0]);
    expect(after(WR.secdom(again))).toBe('D7 G7 Cmaj7 Cmaj7:2 A7:2');
    const none = WR.secdom(pr('C', 'major', [[0, 'maj7']]));
    expect(none.ok).toBe(false);
    expect(none.none).toContain('No chord here can take a secondary dominant');
  });
});
const withItems = (P: ProgState, items: ProgItem[]): ProgState => ({ ...P, items });

describe('borrowed chord', () => {
  it('a major key borrows from the parallel minor: iv, ♭VI, ♭VII, the half-diminished ii', () => {
    const P = C_50S();
    expect(after(WR.borrow(P))).toBe('C Am Fm G');
    expect(WR.borrow(P).targets).toEqual([1, 2, 3]);
    expect(after(WR.borrow(P, 1))).toBe('C A♭ F G');
    expect(WR.borrow(P, 3).opts).toEqual(['Fm', 'B♭']);
    expect(after(WR.borrow(P, 3, 1))).toBe('C Am F B♭');
    expect(T.numeral(WR.borrow(P, 1).after[1].iv, 'maj')).toBe('♭VI');
    expect(T.numeral(WR.borrow(P, 3, 1).after[3].iv, 'maj')).toBe('♭VII');
    expect(T.numeral(WR.borrow(P).after[2].iv, 'min')).toBe('iv');
    expect(plain(WR.borrow(P).why)).toBe(
      'Fm is the minor iv, borrowed from C minor: A♭ is the note it brings. A♭ falls a semitone to G as G arrives.'
    );
    expect(plain(WR.borrow(P, 1).why)).toContain('A♭ is the ♭VI, borrowed from C minor: A♭ and E♭ are the notes it brings.');
  });
  it('with sevenths, and in a flat key', () => {
    const t = WR.borrow(C_251(), 0);
    expect(t.opts).toEqual(['Dm7♭5', 'Fm6']);
    expect(after(t)).toBe('Dm7♭5 G7 Cmaj7 Cmaj7');
    expect(after(WR.borrow(C_251(), 1, 1))).toBe('Dm7 B♭7 Cmaj7 Cmaj7');
    const e = WR.borrow(EB_TURN(), 1);
    expect(after(e)).toBe('E♭maj7 C♭maj7 Fm7 B♭7');
    expect(plain(e.why)).toContain('borrowed from E♭ minor: C♭ and G♭ are the notes it brings');
    expect(after(WR.borrow(EB_TURN(), 3, 1))).toBe('E♭maj7 Cm7 Fm7 D♭7');
  });
  it('every borrowed chord holds a note from outside the key, and its notes belong to the parallel key', () => {
    [C_251(), C_50S(), EB_TURN(), FS_MAJ(), A_MIN(), D_MIN_251()].forEach(P => {
      const key = new Set(T.SC[PG.keyScale(P.mode)].semis),
        major = ['major', 'mixolydian', 'lydian'].includes(P.mode),
        // the parallel minor is taken with its natural and its raised 6th and 7th; the parallel major with the ♭7 of its V7 of IV
        par = new Set(major ? [0, 2, 3, 5, 7, 8, 9, 10, 11] : [0, 2, 4, 5, 7, 9, 10, 11]);
      const t = WR.borrow(P);
      expect(t.ok).toBe(true);
      t.targets.forEach(i =>
        WR.borrow(P, i).opts.forEach((_, k) => {
          const it = WR.borrow(P, i, k).after[i],
            pcs = T.CH[it.q].pcset.map(x => (x + it.semi) % 12);
          expect(pcs.some(p => !key.has(p))).toBe(true);
          expect(pcs.filter(p => !par.has(p))).toEqual([]);
        })
      );
    });
  });
  it('a minor key borrows from the parallel major: IV, V7, and the major I to end on', () => {
    const P = A_MIN();
    expect(WR.borrow(P).targets).toEqual([1, 2, 3]);
    expect(after(WR.borrow(P))).toBe('Am D Em Am');
    expect(after(WR.borrow(P, 2))).toBe('Am Dm E7 Am');
    expect(after(WR.borrow(P, 3))).toBe('Am Dm Em A');
    expect(plain(WR.borrow(P, 3).why)).toBe(
      'A is the major I, to end on (a Picardy third), borrowed from A major: C♯ is the note it brings.'
    );
    expect(plain(WR.borrow(P, 2).why)).toContain('G♯ is the note it brings. G♯ rises a semitone to A as Am arrives.');
  });
  it('says so when nothing can be borrowed', () => {
    const t = WR.borrow(G_BLUES());
    expect(t.ok).toBe(false);
    expect(t.none).toContain('None of these chords has a counterpart to borrow from G minor');
    expect(WR.borrow(EMPTY()).ok).toBe(false);
  });
});

describe('relative swap', () => {
  it('a chord of the key a third away, sharing most of its notes', () => {
    const t = WR.relative(C_50S());
    // left alone it swaps the chord that leaves home: F for Dm, which makes a library progression
    expect(after(t)).toBe('C Am Dm G');
    expect(t.opts).toEqual(['Dm', 'Am']);
    expect(plain(t.why)).toBe(
      'F and Dm share 2 notes (F, A) and do the same job: leaving home. What changes is the bass, which now moves a fourth from D to G instead of a step from F. The result is “I–vi–ii–V turnaround” from Studio’s library.'
    );
    expect(after(WR.relative(C_50S(), 0))).toBe('Em Am F G');
    expect(after(WR.relative(C_50S(), 1))).toBe('C C F G');
    expect(plain(WR.relative(C_50S(), 3).why)).toContain(
      'G and Em share 2 notes (G, B), but the job changes: from pulling towards home to being home.'
    );
  });
  it('with sevenths, in flat and sharp keys and in minor: roots a third apart, all but one note shared', () => {
    expect(after(WR.relative(EB_TURN()))).toBe('E♭maj7 Cm7 A♭maj7 B♭7');
    expect(plain(WR.relative(EB_TURN()).why)).toContain('Fm7 and A♭maj7 share 3 notes (A♭, C, E♭)');
    expect(plain(WR.relative(EB_TURN()).why)).toContain('“Doo-wop”');
    expect(after(WR.relative(A_MIN(), 0))).toBe('C Dm Em Am');
    [C_251(), C_50S(), EB_TURN(), FS_MAJ(), A_MIN(), D_MIN_251()].forEach(P =>
      WR.relative(P).targets.forEach(i =>
        WR.relative(P, i).opts.forEach((_, k) => {
          const t = WR.relative(P, i, k),
            o = t.before[i],
            n = t.after[i],
            shared = pcsOf(P, o).filter(p => pcsOf(P, n).includes(p)).length;
          expect([3, 4, 8, 9]).toContain((n.semi - o.semi + 12) % 12);
          expect(shared).toBeGreaterThanOrEqual(Math.min(T.CH[o.q].pcset.length, T.CH[n.q].pcset.length) - 1);
          expect(shared).toBeGreaterThanOrEqual(2);
          // the new chord is one of the key's own, and as long as the one it replaces
          expect(WR.keyItems(P).some(d => d.semi === n.semi && d.q === n.q)).toBe(true);
          expect(n.b).toBe(o.b);
        })
      )
    );
  });
});

describe('pedal point, and question and answer', () => {
  it('pedal point: the chords stay, the bass holds the key note, and each chord says what that note is to it', () => {
    const t = WR.pedal(C_50S());
    expect(t.ok).toBe(true);
    expect(t.after).toEqual(t.before);
    expect([t.set, t.over, t.chg]).toEqual([{ bass: 'pedal' }, 'C', [1, 2, 3]]);
    expect(plain(t.why)).toContain('C is the ♭3rd of Am, the 5th of F and the 4th of G.');
    expect(plain(WR.pedal(EB_TURN()).why)).toContain('E♭ is the ♭3rd of Cm7, the ♭7th of Fm7 and the 4th of B♭7.');
    expect(plain(WR.pedal(D_MIN_251()).why)).toContain('D is the ♭7th of Em7♭5 and the 4th of A7.');
    // the cards of After name the bass note under each chord that does not stand on it
    const S = st('C', 'major', FIFTIES, false, { half: 'prog', pidea: 'pedal' }),
      rows = WR.top(S, WR.newWrite(), null, false).blocks.filter(b => b.t === 'cards');
    expect(rows[1].t === 'cards' && rows[1].cards.map(c => c.name)).toEqual(['C', 'Am/C', 'F/C', 'G/C']);
  });
  it('pedal point says so when the bass already holds, or no chord moves', () => {
    const P = C_50S();
    P.bass = 'pedal';
    expect(WR.pedal(P).none).toContain('already holding the key note');
    expect(WR.pedal(pr('C', 'major', [[0, 'maj7']])).none).toContain('needs chords that move');
    expect(WR.pedal(EMPTY()).ok).toBe(false);
  });
  it('question and answer: four bars become eight, open ending then closed', () => {
    const t = WR.qa(C_50S());
    expect(after(t)).toBe('C Am F G C Am F:2 G:2 C');
    expect(WR.beatsOf(t.after)).toBe(32);
    expect(t.chg).toEqual([6, 7, 8]);
    expect(plain(t.why)).toContain('The first 4 bars stop on G: an open ending');
    expect(after(WR.qa(EB_TURN()))).toBe('E♭maj7 Cm7 Fm7 B♭7 E♭maj7 Cm7 Fm7:2 B♭7:2 E♭maj7');
    // the first half ends away from home and the second half on it
    [C_50S(), EB_TURN(), G_BLUES(), C_251(), A_MIN(), D_MIN_251(), FS_MAJ()].forEach(P => {
      const x = WR.qa(P),
        half = WR.beatsOf(P.items);
      let sum = 0;
      const first = x.after.filter(it => (sum += it.b) <= half);
      expect(WR.beatsOf(x.after)).toBe(2 * half);
      expect(WR.beatsOf(first)).toBe(half);
      expect(first[first.length - 1].semi).not.toBe(0);
      expect(x.after[x.after.length - 1].semi).toBe(0);
    });
  });
  it('a progression that ends at home stops on the dominant the first time', () => {
    expect(after(WR.qa(C_251()))).toBe('Dm7 G7 Cmaj7 G7 Dm7 G7 Cmaj7 Cmaj7');
    expect(after(WR.qa(A_MIN()))).toBe('Am Dm Em E7 Am Dm Em Am');
    expect(plain(WR.qa(A_MIN()).why)).toContain('it now stops on E7 instead');
    expect(WR.qa(pr('C', 'major', [[0, 'maj']])).none).toContain('Every chord here is the home chord');
    expect(
      WR.qa(
        pr(
          'C',
          'major',
          Array.from({ length: 17 }, (): Ch => [7, '7'])
        )
      ).none
    ).toContain('longer than sixteen bars');
  });
});

describe('the skeleton and the library', () => {
  it('the skeleton: a chord for each step, each row doing its job', () => {
    const P = C_251(),
      rows = WR.skelRows(P);
    expect(rows.map(r => r.label)).toEqual(['Home', 'Away', 'Tension', 'Home']);
    expect(rows.map(r => names(P, r.items))).toEqual(['Cmaj7 Em7 Am7', 'Dm7 Fmaj7 Fm6', 'G7 Bm7♭5 D♭7', 'Cmaj7 Em7 Am7']);
    rows.forEach(r => r.items.forEach(it => expect(WR.chordFn(P, it)).toBe(r.fn)));
    expect(after(WR.skel(P, [0, 0, 0, 0]))).toBe('Cmaj7 Dm7 G7 Cmaj7');
    expect(after(WR.skel(P, [2, 1, 2, 0]))).toBe('Am7 Fmaj7 D♭7 Cmaj7');
    // a choice outside the row falls back inside it
    expect(after(WR.skel(P, [9, -3, 0, 0]))).toBe('Am7 Dm7 G7 Cmaj7');
    expect(names(FS_MAJ(), WR.skelRows(FS_MAJ())[2].items)).toBe('C♯ E♯dim G7');
  });
  it('the skeleton in a minor key and in a mode', () => {
    const A = A_MIN();
    expect(WR.skelRows(A).map(r => names(A, r.items))).toEqual(['Am C', 'Bdim Dm F', 'Em G E7', 'Am C']);
    WR.skelRows(A).forEach(r => r.items.forEach(it => expect(WR.chordFn(A, it)).toBe(r.fn)));
    const D = pr('D', 'dorian', []);
    expect(WR.skelRows(D).map(r => r.label)).toEqual(['Home', 'Away', 'Colour', 'Home']);
    expect(names(D, WR.skelRows(D)[2].items)).toBe('Em7 G7 Bm7♭5 Cmaj7');
  });
  it('a library progression in the session’s key, and the single changes on offer', () => {
    const P = pr('G', 'major', []),
      i = PRESETS.findIndex(p => p.name === 'Doo-wop'),
      L = WR.libProg(P, i);
    expect(names(L, L.items)).toBe('G Em C D');
    expect([L.mode, L.sev, L.key]).toEqual(['major', false, 'G']);
    const labels = WR.changes(L).map(c => c.label);
    expect(labels).toContain('Borrowed: C → Cm');
    expect(labels).toContain('Secondary dominant: Em gets B7');
    expect(labels).toContain('Relative: Em → G');
    expect(new Set(labels).size).toBe(labels.length);
    const t = WR.libTool(P, i, labels.indexOf('Borrowed: C → Cm'));
    expect(after(t)).toBe('G Em Cm D');
    expect(t.set).toEqual({ mode: 'major', sev: false, from: 'Doo-wop, changed' });
    // every change is one change: at most one chord more, the length kept
    PRESETS.forEach((_, k) => {
      const Lk = WR.libProg(P, k);
      WR.changes(Lk).forEach(c => {
        expect(c.tool.ok).toBe(true);
        expect(c.tool.chg.length).toBe(1);
        expect(c.tool.after.length - Lk.items.length).toBeLessThanOrEqual(1);
        expect(WR.beatsOf(c.tool.after)).toBe(WR.beatsOf(Lk.items));
      });
    });
  });
  it('names the library progression a result matches', () => {
    const P = C_50S();
    expect(WR.libMatch(P, P.items)).toBe('Doo-wop');
    expect(WR.libMatch(P, WR.tritone(C_251()).after)).toBe('');
  });
});

describe('cadences and forms', () => {
  const two = (P: ProgState): string[] => WR.cadences(P).map(c => c.name + ': ' + names(WR.cadenceProg(P, c), c.items));
  it('five cadences in major keys', () => {
    expect(two(C_251())).toEqual(['Authentic: G7 C', 'Plagal: F C', 'Half: Dm7 G7', 'Deceptive: G7 Am', 'Backdoor: B♭7 C']);
    expect(two(EB_TURN())).toEqual(['Authentic: B♭7 E♭', 'Plagal: A♭ E♭', 'Half: Fm7 B♭7', 'Deceptive: B♭7 Cm', 'Backdoor: D♭7 E♭']);
    expect(two(FS_MAJ())).toEqual(['Authentic: C♯7 F♯', 'Plagal: B F♯', 'Half: G♯m7 C♯7', 'Deceptive: C♯7 D♯m', 'Backdoor: E7 F♯']);
    expect(WR.cadences(C_251())[0].text).toBe('A full stop. The leading note B rises to C.');
    expect(WR.cadences(FS_MAJ())[0].text).toContain('E♯ rises to F♯');
  });
  it('and their counterparts in minor keys, whichever minor the session is in', () => {
    const want = ['Authentic: E7 Am', 'Plagal: Dm Am', 'Half: Bm7♭5 E7', 'Deceptive: E7 F', 'Modal: G Am'];
    expect(two(A_MIN())).toEqual(want);
    expect(two(pr('A', 'harmmin', []))).toEqual(want);
    expect(two(pr('A', 'dorian', []))).toEqual(want);
    expect(two(D_MIN_251())).toEqual(['Authentic: A7 Dm', 'Plagal: Gm Dm', 'Half: Em7♭5 A7', 'Deceptive: A7 B♭', 'Modal: C Dm']);
    expect(WR.cadences(A_MIN())[0].text).toContain('G♯ rises to A');
    expect(WR.cadences(A_MIN())[4].text).toContain('G steps up a whole tone to A');
    // a mode that is major-like takes the major set
    expect(two(G_BLUES())[0]).toBe('Authentic: D7 G');
  });
  it('a cadence is heard as two bars at the session’s tempo, the session untouched', () => {
    const P = EB_TURN(),
      before = JSON.stringify(P),
      Q = WR.cadenceProg(P, WR.cadences(P)[3]);
    expect([Q.key, Q.tempo, Q.items.length, WR.beatsOf(Q.items)]).toEqual(['Eb', P.tempo, 2, 8]);
    expect(JSON.stringify(P)).toBe(before);
  });
  it('the forms spell the blues and the turnaround in the session’s key', () => {
    const f = WR.forms(pr('A', 'major', []));
    expect(f[0].text).toContain('A7 ×4 | D7 ×2, A7 ×2 | E7, D7, A7, E7');
    expect(f[4].text).toContain('A, F♯m, Bm, E7');
    expect(WR.forms(pr('Bb', 'aeolian', []))[0].text).toContain('B♭7 ×4 | E♭7 ×2, B♭7 ×2 | F7, E♭7, B♭7, F7');
  });
});

describe('the motif', () => {
  const M = (): MotifNote[] => WRITE_MOTIFS[0][2].map(([s, l, d]) => ({ s, l, d }));
  const C = pr('C', 'major', []),
    Am = pr('A', 'aeolian', []),
    Eb = pr('Eb', 'major', []);
  const noteNames = (P: ProgState, m: MotifNote[]): string =>
    m.map(n => T.pretty(T.spell(P.key, T.SC[PG.keyScale(P.mode)].iv[((n.d % 7) + 7) % 7]))).join(' ');
  const steps = (m: MotifNote[]): number[] => m.map(n => n.d),
    starts = (m: MotifNote[]): number[] => m.map(n => n.s),
    lens = (m: MotifNote[]): number[] => m.map(n => n.l);
  it('the first motif is E G A G in C, and follows the key', () => {
    expect(noteNames(C, M())).toBe('E G A G');
    expect(noteNames(Am, M())).toBe('C E F E');
    expect(noteNames(Eb, M())).toBe('G B♭ C B♭');
    expect([0, 1, 2, 7, -1, -2, 8].map(d => WR.degSemi(C, d))).toEqual([0, 2, 4, 12, -1, -3, 14]);
    expect([0, 2, 5, -1].map(d => WR.degSemi(Am, d))).toEqual([0, 3, 8, -2]);
  });
  it('repeat, sequence, invert and retrograde keep the rhythm and move by scale steps', () => {
    expect(WR.transform(M(), 'repeat')).toEqual(M());
    expect(steps(WR.transform(M(), 'sequp'))).toEqual([3, 5, 6, 5]);
    expect(noteNames(C, WR.transform(M(), 'sequp'))).toBe('F A B A');
    expect(noteNames(C, WR.transform(M(), 'seqdown'))).toBe('D F G F');
    expect(noteNames(Am, WR.transform(M(), 'seqdown'))).toBe('B D E D');
    // upside down around the first note: up a third becomes down a third
    expect(steps(WR.transform(M(), 'invert'))).toEqual([2, 0, -1, 0]);
    expect(noteNames(C, WR.transform(M(), 'invert'))).toBe('E C B C');
    expect(noteNames(C, WR.transform(M(), 'retro'))).toBe('G A G E');
    ['repeat', 'sequp', 'seqdown', 'invert', 'retro'].forEach(x => {
      expect(starts(WR.transform(M(), x))).toEqual([2, 4, 6, 8]);
      expect(lens(WR.transform(M(), x))).toEqual([2, 2, 2, 6]);
    });
  });
  it('displace, fragment, augment and diminish change the rhythm and keep the notes', () => {
    const d = WR.transform(M(), 'displace');
    expect([starts(d), lens(d), steps(d)]).toEqual([
      [6, 8, 10, 12],
      [2, 2, 2, 4],
      [2, 4, 5, 4]
    ]);
    const f = WR.transform(M(), 'fragment');
    expect([starts(f), lens(f), steps(f)]).toEqual([
      [2, 4, 10, 12],
      [2, 4, 2, 4],
      [5, 4, 5, 4]
    ]);
    const a = WR.transform(M(), 'augment');
    expect([starts(a), lens(a), steps(a)]).toEqual([
      [0, 4, 8, 12],
      [4, 4, 4, 4],
      [2, 4, 5, 4]
    ]);
    const h = WR.transform(M(), 'diminish');
    expect([starts(h), lens(h), steps(h)]).toEqual([
      [2, 3, 4, 5],
      [1, 1, 1, 3],
      [2, 4, 5, 4]
    ]);
  });
  it('every transform of every starting motif stays in the bar, in order, on the grid and in the key', () => {
    const keys = [C, Am, Eb, pr('F#', 'harmmin', []), pr('D', 'dorian', [])];
    WRITE_MOTIFS.forEach(([, , raw]) => {
      const m = raw.map(([s, l, d]) => ({ s, l, d }));
      expect(cleanMotif(m)).toEqual(m);
      WRITE_XF.forEach(([xf]) => {
        const out = WR.transform(m, xf);
        expect(out.length).toBeGreaterThan(0);
        // what the transform gives is a motif the app would save: whole numbers, in order, no overlap, inside the bar
        expect(cleanMotif(out)).toEqual(out);
        let end = 0;
        out.forEach(n => {
          expect(n.s).toBeGreaterThanOrEqual(end);
          end = n.s + n.l;
        });
        expect(end).toBeLessThanOrEqual(WR.BAR);
        keys.forEach(P => {
          const scale = new Set(T.SC[PG.keyScale(P.mode)].semis.map(x => (x + T.pc(P.key)) % 12));
          out.forEach(n => expect(scale.has(WR.degPc(P, n.d))).toBe(true));
        });
      });
    });
  });
  it('a tap on the grid adds a note, takes one off, and makes room', () => {
    const add = WR.editMotif(M(), 0, 0, 2);
    expect(add.motif.length).toBe(5);
    expect(add.motif[0]).toEqual({ s: 0, l: 2, d: 0 });
    // a tap on a note takes it off
    expect(WR.editMotif(M(), 5, 4, 2).motif.map(n => n.s)).toEqual([2, 6, 8]);
    // a note put where another sounds cuts that one short; one that starts inside the new note goes
    const over = WR.editMotif(M(), 3, 7, 4).motif;
    expect(over).toEqual([
      { s: 2, l: 1, d: 2 },
      { s: 3, l: 4, d: 7 },
      { s: 8, l: 6, d: 4 }
    ]);
    expect(cleanMotif(over)).toEqual(over);
    // a note near the bar line is cut at it
    expect(WR.editMotif(M(), 15, 0, 4).motif.slice(-1)).toEqual([{ s: 15, l: 1, d: 0 }]);
    const one: MotifNote[] = [{ s: 0, l: 2, d: 0 }];
    expect(WR.editMotif(one, 0, 0, 2)).toEqual({ motif: one, msg: 'A motif needs at least one note' });
    const six: MotifNote[] = [0, 2, 4, 6, 8, 10].map(s => ({ s, l: 2, d: 0 }));
    expect(WR.editMotif(six, 14, 1, 2).msg).toContain('6 notes at most');
    expect(WR.editMotif(M(), 99, 0, 2).motif).toEqual(M());
    expect(WR.editMotif(M(), 0, 99, 2).motif).toEqual(M());
  });
  it('the line to hear: two bars, the chords underneath, the motif then its answer on the instrument', () => {
    const S = st(
      'C',
      'major',
      [
        [0, 'maj7'],
        [5, 'maj7']
      ],
      true,
      { xf: 'seqdown' },
      { inst: 'guitar' }
    );
    const line = WR.motifLine(S),
      mine = line.notes.filter(n => n.part === 'guitar');
    expect(line.beats).toBe(8);
    expect(line.notes.filter(n => n.part === 'keys').map(n => n.at)).toEqual([0, 4]);
    expect(mine.map(n => n.at)).toEqual([0.5, 1, 1.5, 2, 4.5, 5, 5.5, 6]);
    // E G A G, then D F G F
    expect(mine.map(n => n.ms[0] % 12)).toEqual([4, 7, 9, 7, 2, 5, 7, 5]);
    line.notes.forEach(n => expect(n.at + n.len).toBeLessThanOrEqual(8));
    // the key note sits low on the bass, an octave up on the guitar, at middle C on the keys
    const base = (inst: AppState['inst']): number => WR.motifBase({ ...S, inst });
    expect([base('bass'), base('guitar'), base('keys')]).toEqual([48, 60, 60]);
    (['C', 'E', 'G', 'Bb'] as const).forEach(key =>
      (['bass', 'guitar', 'keys'] as const).forEach(inst => {
        const X = { ...S, inst, prog: { ...S.prog, key } };
        expect(WR.motifBase(X) % 12).toBe(T.pc(key));
      })
    );
  });
  it('says what the transform did and what its notes are over the chord', () => {
    const S = st('C', 'major', [
      [0, 'maj7'],
      [5, 'maj7']
    ]);
    const t = WR.motifText(S.prog, S.write.motif, 'seqdown');
    expect(t).toContain('The shape moves down one step of C major: D F G F.');
    // over Fmaj7, D is the 6th and F the root
    expect(t).toContain('Over Fmaj7 it starts on D, the 6th, and ends on F, the root.');
    expect(WR.motifText(S.prog, S.write.motif, 'repeat')).toContain('E G A G again, now over Fmaj7');
    expect(WR.motifText(S.prog, S.write.motif, 'sequp')).toContain('F A B A');
    WRITE_XF.forEach(([xf]) => expect(WR.motifText(S.prog, S.write.motif, xf).length).toBeGreaterThan(40));
    WRITE_XF.forEach(([xf]) => expect(WR.motifText(EMPTY(), M(), xf).length).toBeGreaterThan(20));
  });
  it('the notes are placed inside one hand position on a neck, and on the keys where they sound', () => {
    const S = st('C', 'major', [[0, 'maj7']], true, { half: 'solo', sidea: 'motif', xf: 'seqdown' }, { inst: 'guitar' });
    (['guitar', 'bass'] as const).forEach(inst => {
      const x = WR.shown({ ...S, inst }, WR.newWrite(), null),
        frets = [...x.dots.keys()].map(k => +String(k).split(':')[1]);
      expect(x.inst).toBe('neck');
      expect(x.dots.size).toBe(5);
      expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(4);
    });
    const k = WR.shown({ ...S, inst: 'keys' }, WR.newWrite(), null);
    expect(k.inst).toBe('keys');
    // E G A G, then D F G F: five different notes from D to A above middle C
    expect([...k.dots.keys()].sort()).toEqual([62, 64, 65, 67, 69]);
    // square: only in bar 2 (D, F); ringed: in both bars (G)
    expect([62, 64, 65, 67, 69].map(m => [!!k.dots.get(m)!.sq, !!k.dots.get(m)!.hi])).toEqual([
      [true, false],
      [false, false],
      [true, false],
      [false, true],
      [false, false]
    ]);
  });
});

describe('the plan of a solo', () => {
  it('each shape has four choruses with a level from 1 to 5, and each level names a real drill', () => {
    WRITE_ARCS.forEach(([, , lv]) => {
      expect(lv.length).toBe(4);
      lv.forEach(l => expect(WR.LEVELS[l][0]).toBeTruthy());
    });
    WR.LEVELS.forEach(l => expect(IMP_DRILLS.some(d => d[0] === l[2])).toBe(true));
    WR.SOLO_TIPS.forEach(([, , go]) => {
      if (!go) return;
      const [k, x] = go.split(':');
      // (a jam link names a trade length: "t4" is trading fours on the Jam page)
      if (k === 'jam') expect(JAM_TLENS.some(d => 't' + d[0] === x)).toBe(true);
      else expect((k === 'drill' ? IMP_DRILLS : IMP_SHEETS).some(d => d[0] === x)).toBe(true);
    });
  });
  it('the plan is practised over the progression four times, and the chorus being heard is known', () => {
    const S = st('C', 'major', [
      [2, 'm7'],
      [7, '7'],
      [0, 'maj7']
    ]);
    const A = WR.arcProg(S.prog);
    expect(A.items.length).toBe(12);
    expect(S.prog.items.length).toBe(3);
    expect([0, 2, 3, 5, 6, 11].map(idx => WR.arcChorus(S, { tag: 'arc', idx }))).toEqual([0, 0, 1, 1, 2, 3]);
    expect(WR.arcChorus(S, null)).toBe(-1);
    expect(WR.arcChorus(S, { tag: 'after', idx: 2 })).toBe(-1);
    // the instrument shows the drill of the chorus being heard, over the chord being heard
    const X = { ...S, write: { ...S.write, half: 'solo', sidea: 'arc', arc: 'build' } };
    expect(WR.shown(X, WR.newWrite(), { tag: 'arc', idx: 4 }).cap).toContain('Chorus 2, over G7');
    expect(WR.shown(X, WR.newWrite(), null).cap).toContain('Chorus 1, over Dm7');
  });
});

describe('the page', () => {
  it('every idea draws, as a tool or a tip, on every instrument and with no chords', () => {
    const full = st('C', 'major', II_V_I),
      none = st('C', 'major', []);
    WRITE_IDEAS.forEach(([half, , id, kind]) =>
      [full, none].forEach(S0 =>
        (['guitar', 'bass', 'keys'] as const).forEach(inst => {
          const S = {
              ...S0,
              inst,
              write: { ...S0.write, half, pidea: half === 'prog' ? id : 'tritone', sidea: half === 'solo' ? id : 'motif' }
            },
            p = WR.top(S, WR.newWrite(), null, false);
          expect(p.pill.kind).toBe(kind);
          expect(p.ctx.length).toBeGreaterThan(0);
          expect(WR.head(S).title).toBe(half === 'prog' ? 'Write a progression' : 'Write a solo');
          WR.shown(S, WR.newWrite(), null);
          const r = WR.roots(S);
          // (the switch between the Workshop's parts is its own row: see chrome.shopTabs)
          expect(r.modes).toBeUndefined();
          expect(r.selects[0].value).toBe(id);
        })
      )
    );
  });
  it('a tool shows Before and After, marks what changed, and offers to hear both and apply', () => {
    const S = st('C', 'major', II_V_I, true, { half: 'prog', pidea: 'tritone' });
    const p = WR.top(S, WR.newWrite(), null, false),
      rows = p.blocks.filter(b => b.t === 'cards'),
      acts = p.blocks.find(b => b.t === 'acts');
    expect(rows.map(r => r.t === 'cards' && r.label)).toEqual(['Before', 'After']);
    const aft = rows[1].t === 'cards' ? rows[1].cards : [];
    expect(aft.map(c => [c.name, c.numeral, c.fn, c.chg])).toEqual([
      ['Dm7', 'ii7', 'away', false],
      ['D♭7', '♭II7', 'tension', true],
      ['Cmaj7', 'Imaj7', 'home', false],
      ['Cmaj7', 'Imaj7', 'home', false]
    ]);
    expect(acts && acts.t === 'acts' && acts.items.map(a => a.label)).toEqual(['Hear before', 'Hear after', 'Apply to the session']);
    // while one is heard its button stops it and its card is marked
    const q = WR.top(S, WR.newWrite(), { tag: 'after', idx: 1 }, false),
      qa = q.blocks.find(b => b.t === 'acts'),
      qr = q.blocks.filter(b => b.t === 'cards')[1];
    expect(qa && qa.t === 'acts' && qa.items.map(a => a.label)).toEqual(['Hear before', 'Stop', 'Apply to the session']);
    expect(qr.t === 'cards' && qr.cards.map(c => c.now)).toEqual([false, true, false, false]);
    // Undo is offered while the progression has a change to take back
    const W = { ...WR.newWrite(), applied: 'tritone' },
      u = WR.top(S, W, null, true).blocks.find(b => b.t === 'acts');
    expect(u && u.t === 'acts' && u.items.map(a => a.label)).toContain('Undo');
  });
  it('where a tool does not apply it says so and offers nothing to apply', () => {
    const S = st(
      'C',
      'major',
      [
        [0, 'maj'],
        [5, 'maj']
      ],
      false,
      { half: 'prog', pidea: 'tritone' }
    );
    const p = WR.top(S, WR.newWrite(), null, false);
    expect(plain(p.ctx)).toContain('No chord here has both a major 3rd and a ♭7th');
    expect(p.blocks.some(b => b.t === 'acts')).toBe(false);
    expect(WR.shown(S, WR.newWrite(), null).inst).toBe('none');
    // a pedal point that is in the session no longer applies, and can still be taken back
    const Pd = st('C', 'major', FIFTIES, false, { half: 'prog', pidea: 'pedal' });
    Pd.prog.bass = 'pedal';
    const u = WR.top(Pd, { ...WR.newWrite(), applied: 'pedal' }, null, true).blocks.find(b => b.t === 'acts');
    expect(u && u.t === 'acts' && u.items.map(a => a.label)).toEqual(['Undo']);
    expect(WR.top(Pd, WR.newWrite(), null, false).blocks.some(b => b.t === 'acts')).toBe(false);
  });
  it('the Before row lets a chord be picked when there is a choice, and the pick is used', () => {
    const S = st('C', 'major', FIFTIES, false, { half: 'prog', pidea: 'borrow' });
    const row = (W: WR.WriteSession) => {
      const r = WR.top(S, W, null, false).blocks.filter(b => b.t === 'cards')[0];
      return r.t === 'cards' ? r : null;
    };
    expect(row(WR.newWrite())!.action).toBe('wtarget');
    expect(row(WR.newWrite())!.cards.map(c => [c.pick, c.on])).toEqual([
      [false, false],
      [true, false],
      [true, true],
      [true, false]
    ]);
    expect(row({ ...WR.newWrite(), target: 1 })!.cards.map(c => c.on)).toEqual([false, true, false, false]);
    expect(WR.toolOf(S, { ...WR.newWrite(), target: 3, opt: 1 })!.after[3].semi).toBe(10);
  });
  it('the instrument shows the new chord’s notes, the ones the reason speaks of as squares', () => {
    const S = st('C', 'major', II_V_I, true, { half: 'prog', pidea: 'tritone' }, { inst: 'keys' });
    const x = WR.shown(S, WR.newWrite(), null);
    expect(x.inst).toBe('keys');
    // D♭7: D♭ F A♭ C♭, in every octave of the keyboard
    expect([...new Set([...x.dots.keys()].map(k => +k % 12))].sort((a, b) => a - b)).toEqual([1, 5, 8, 11]);
    x.dots.forEach((d, k) => expect(!!d.sq).toBe([5, 11].includes(+k % 12)));
    expect(x.cap).toContain('Squares: F and C♭');
    const n = WR.shown({ ...S, inst: 'guitar' }, WR.newWrite(), null);
    expect(n.inst).toBe('neck');
    expect(n.dots.size).toBeGreaterThan(10);
  });
  it('saved choices are checked on load: a damaged one falls back', () => {
    const bad = loadState({
      write: { half: 'nope', pidea: 'motif', sidea: 'tritone', xf: 1, len: '3', arc: 'x', motif: [{ s: 0, l: 99, d: 0 }] }
    }).write;
    expect(bad).toEqual(DEF.write);
    const good = { half: 'solo', pidea: 'qa', sidea: 'arc', xf: 'retro', len: '4', arc: 'hot', motif: [{ s: 0, l: 4, d: -2 }] };
    expect(loadState({ write: good }).write).toEqual(good);
    expect(loadState({ view: 'write' }).view).toBe('write');
    expect(
      cleanMotif([
        { s: 0, l: 4, d: 0 },
        { s: 2, l: 2, d: 1 }
      ])
    ).toBeNull();
    expect(cleanMotif([])).toBeNull();
    expect(cleanMotif('x')).toBeNull();
  });
});
