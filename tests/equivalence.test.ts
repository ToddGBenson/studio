// The TypeScript theory engine must answer exactly like the original theory.js it replaced.
// The original is kept in tests/reference and run in a sandbox; both get the same inputs across
// every root, chord, scale and tuning, and every answer must match. Delete this test (and the
// reference file) once the theory engine is meant to change behaviour on purpose.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { T } from '../src/theory';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const loadLegacy = (): Any => {
  const code = readFileSync(fileURLToPath(new URL('./reference/theory.legacy.js', import.meta.url)), 'utf8');
  const sandbox: Any = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.ST.T;
};
const L = loadLegacy();
// values from another realm (the sandbox) have their own Array/Map prototypes (instanceof fails): compare as plain JSON
const isMap = (v: unknown): v is Map<unknown, unknown> => Object.prototype.toString.call(v) === '[object Map]';
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (_k, v) => (isMap(v) ? [...v.entries()] : v)));
const same = (a: unknown, b: unknown) => expect(plain(a)).toEqual(plain(b));

const NAMES = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B', 'Cb', 'E#', 'Fb', 'B#'];
const IVS = Object.keys(T.IV);
const CHORD_IDS = T.CHORDS.map(c => c.id);
const SCALE_IDS = T.SCALES.map(s => s.id);
const TUNS = [...T.TUNINGS.guitar, ...T.TUNINGS.bass];

describe('data tables', () => {
  it('roots, intervals, chords, scales, modes and tunings are identical', () => {
    for (const k of ['ROOTS', 'IV', 'DEFAULT_IV', 'CHORDS', 'SCALES', 'ORD', 'TUNINGS']) same(T[k as keyof typeof T], L[k]);
    same(
      T.MODES.map(m => m.id),
      L.MODES.map((m: Any) => m.id)
    );
    same(Object.keys(T.CH).sort(), Object.keys(L.CH).sort());
    same(Object.keys(T.SC).sort(), Object.keys(L.SC).sort());
  });
});

describe('notes and names', () => {
  it('pc, isFlatName, pretty, spell, kOf, semi, deg, prettyIv', () => {
    for (const n of NAMES) {
      expect(T.pc(n)).toBe(L.pc(n));
      expect(T.isFlatName(n)).toBe(L.isFlatName(n));
      expect(T.pretty(n)).toBe(L.pretty(n));
      for (const iv of IVS) expect(T.spell(n, iv)).toBe(L.spell(n, iv));
    }
    for (const iv of IVS) {
      expect(T.kOf(iv)).toBe(L.kOf(iv));
      expect(T.semi(iv)).toBe(L.semi(iv));
      expect(T.deg(iv)).toBe(L.deg(iv));
      expect(T.prettyIv(iv)).toBe(L.prettyIv(iv));
    }
    expect(T.pretty('')).toBe(L.pretty(''));
  });
  it('pcName, midiName, noteMidi', () => {
    for (let p = -14; p < 26; p++) {
      expect(T.pcName(p)).toBe(L.pcName(p));
      expect(T.pcName(p, true)).toBe(L.pcName(p, true));
    }
    for (let m = 0; m < 128; m++) {
      expect(T.midiName(m)).toBe(L.midiName(m));
      expect(T.midiName(m, true)).toBe(L.midiName(m, true));
    }
    for (const s of ['E2', 'A1', 'G#3', 'Bb0', 'C-1', 'B9']) expect(T.noteMidi(s)).toBe(L.noteMidi(s));
  });
});

describe('chords and harmony', () => {
  it('chordName, chordNotes, isDom, isMinor, fitScales, numeral', () => {
    for (const q of CHORD_IDS) {
      expect(T.isDom(q)).toBe(L.isDom(q));
      expect(T.isMinor(q)).toBe(L.isMinor(q));
      same(
        T.fitScales(q).map(s => s.id),
        L.fitScales(q).map((s: Any) => s.id)
      );
      for (const n of NAMES) {
        expect(T.chordName(n, q)).toBe(L.chordName(n, q));
        same(T.chordNotes(n, q), L.chordNotes(n, q));
      }
      for (const iv of IVS) expect(T.numeral(iv, q)).toBe(L.numeral(iv, q));
    }
  });
  it('identify every subset of the twelve semitones', () => {
    for (let mask = 0; mask < 4096; mask++) {
      const semis = [...Array(12).keys()].filter(i => mask & (1 << i));
      expect(T.identify(semis)?.id ?? null).toBe(L.identify(semis)?.id ?? null);
    }
  });
  it('modeParent and diatonic chords for every root and scale', () => {
    for (const sid of SCALE_IDS) {
      same(T.diatonic(sid, false), L.diatonic(sid, false));
      same(T.diatonic(sid, true), L.diatonic(sid, true));
      for (const n of NAMES) same(T.modeParent(n, sid), L.modeParent(n, sid));
    }
  });
  it('prepChord registers custom arpeggios the same way', () => {
    const mk = () => ({ id: 'utest', sym: ' (x)', name: 'test', g: 'Your arpeggios', iv: ['1', 'b3', '#4', 'b7', '9'], opt: [] });
    same(T.prepChord(mk()), L.prepChord(mk()));
    expect(T.CH.utest.pcset).toEqual([0, 2, 3, 6, 10]);
    delete T.CH.utest;
  });
});

describe('fingering and voicings', () => {
  it('finger every shape on four strings up to fret 5', () => {
    const fr = [-1, 0, 1, 2, 3, 4, 5];
    for (const a of fr)
      for (const b of fr)
        for (const c of fr)
          for (const d of fr) {
            same(T.finger([a, b, c, d, 1]), L.finger([a, b, c, d, 1]));
            same(T.finger([3, a, b, c, d, 5]), L.finger([3, a, b, c, d, 5]));
          }
  });
  // The search is slow (~0.2 s a call), so: every chord with every option set in standard tuning (roots rotating),
  // and every other tuning with a rotating sample of chords and roots.
  const opts = [
    { span: 3, maxFret: 15, open: true, inv: false, min: 4, gaps: 1 },
    { span: 4, maxFret: 15, open: true, inv: true, min: 3 },
    { span: 3, maxFret: 12, open: false, inv: false, min: 2, gaps: 0 },
    { span: 3, maxFret: 15, open: true, inv: true, min: 3, mask: [false, true, true, true, true, false] }
  ];
  slow(
    'guitar voicings: every chord and option set in standard tuning',
    () => {
      const tu = T.TUNINGS.guitar[0].midi;
      CHORD_IDS.forEach((q, i) =>
        opts.forEach((o, j) => {
          const r = (i * 5 + j * 7) % 12;
          same(T.voicings(tu, r, q, o), L.voicings(tu, r, q, o));
        })
      );
    },
    300_000
  );
  it('guitar and bass voicings: a sample of chords and roots in every other tuning', () => {
    TUNS.slice(1).forEach((tu, t) =>
      [0, 1, 2, 3].forEach(k => {
        const i = (t * 7 + k * 8) % CHORD_IDS.length,
          q = CHORD_IDS[i],
          r = (t * 3 + k * 5) % 12;
        const o = { ...opts[k % 3] };
        same(T.voicings(tu.midi, r, q, o), L.voicings(tu.midi, r, q, o));
      })
    );
  }, 300_000);
  it('keyboard voicings for every root and chord', () => {
    for (let r = 0; r < 12; r++) for (const q of CHORD_IDS) same(T.keyVoicings(r, q), L.keyVoicings(r, q));
  });
});

describe('positions', () => {
  slow(
    'scale positions, CAGED, Segovia and arpeggio windows for every root, scale and tuning',
    () => {
      for (const tu of TUNS)
        for (let r = 0; r < 12; r++) {
          for (const sid of SCALE_IDS) {
            const sc = T.SC[sid];
            same(T.scalePositions(tu.midi, r, sid), L.scalePositions(tu.midi, r, sid));
            for (const N of r % 3 ? [17] : [12, 24]) {
              same(T.cagedPositions(tu.midi, r, sc.semis, false, N), L.cagedPositions(tu.midi, r, sc.semis, false, N));
              same(T.cagedPositions(tu.midi, r, sc.semis, true, N), L.cagedPositions(tu.midi, r, sc.semis, true, N));
              same(T.segoviaPositions(tu.midi, r, sc.semis, N), L.segoviaPositions(tu.midi, r, sc.semis, N));
            }
            for (const k of [2, 3]) same(T.nps(tu.midi, r, sc.semis, k), L.nps(tu.midi, r, sc.semis, k));
          }
          CHORD_IDS.forEach((q, i) => {
            const w = 3 + ((i + r) % 4);
            same(T.windows(tu.midi, r, T.CH[q].semis, w), L.windows(tu.midi, r, L.CH[q].semis, w));
          });
        }
    },
    400_000
  );
  slow('fingerCells for every position the app can show', () => {
    const tu = T.TUNINGS.guitar[0].midi;
    for (let r = 0; r < 12; r++)
      for (const sid of SCALE_IDS) {
        const sc = T.SC[sid];
        const shapes = [
          ...T.scalePositions(tu, r, sid),
          ...T.cagedPositions(tu, r, sc.semis, false, 17).map(p => p.cells),
          ...T.segoviaPositions(tu, r, sc.semis, 17).map(p => p.cells)
        ];
        for (const cells of shapes)
          for (const mode of ['box', 'shift'] as const) same(T.fingerCells(cells, mode), L.fingerCells(cells, mode));
      }
    same(
      T.fingerCells([
        [0, 0],
        [1, 0]
      ]),
      L.fingerCells([
        [0, 0],
        [1, 0]
      ])
    );
  });
});
