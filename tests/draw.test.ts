// Drawing maths and the static pictures, checked against the original draw.js and against a real neck's proportions.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { T } from '../src/theory';
import { diagram, miniKeys, esc, neckGeo, keyLayout, isBlack, dotClass, stringLook } from '../src/draw/geometry';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const L: any = (() => {
  const code = readFileSync(fileURLToPath(new URL('./reference/draw.legacy.js', import.meta.url)), 'utf8');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sandbox: any = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.ST.D;
})();

describe('same pictures as the original', () => {
  it('chord diagrams are identical for every voicing of a spread of chords and tunings', () => {
    let n = 0;
    for (const [inst, tid] of [
      ['guitar', 'std'],
      ['guitar', 'dropd'],
      ['guitar', 'dadgad'],
      ['bass', 'std']
    ] as const) {
      const tun = T.TUNINGS[inst].find(t => t.id === tid) ?? T.TUNINGS[inst][0];
      for (const [root, type] of [
        [0, 'maj'],
        [9, 'm7'],
        [6, '7'],
        [10, 'maj7'],
        [4, 'sus4']
      ] as const) {
        for (const v of T.voicings(tun.midi, root, type, {
          span: 3,
          maxFret: 14,
          open: true,
          inv: false,
          min: inst === 'bass' ? 3 : 4
        }).slice(0, 40)) {
          const labs = v.frets.map(f => (f < 0 ? '' : String(f))),
            ks = v.frets.map((_, i) => 'k' + ((i % 7) + 1));
          for (const names of [null, tun.notes.map(x => x.replace(/\d/g, ''))]) {
            expect(diagram(v, labs, ks, names)).toBe(L.diagram(v, labs, ks, names));
            n++;
          }
        }
      }
    }
    expect(n).toBeGreaterThan(200);
  });
  it('mini keyboards are identical', () => {
    for (const notes of [[60, 64, 67], [48, 55, 64, 71, 74], [59], [61, 66, 70, 85], [36, 43, 52, 58, 62, 65]]) {
      const a = notes.map((m, i) => ({ m, k: 'k' + ((i % 7) + 1) }));
      expect(miniKeys(a)).toBe(L.miniKeys(a));
    }
  });
  it('escapes text the same way', () => {
    const s = `<b a="1">Tom & 'Jerry'</b>`;
    expect(esc(s)).toBe(L.esc(s));
    expect(esc(s)).not.toMatch(/[<>"']/);
  });
});

describe('fretboard', () => {
  it('spaces frets like a real neck', () => {
    const G = neckGeo(6, 24, false, false);
    expect(G.xf(0)).toBe(G.L);
    expect(G.xf(24)).toBeCloseTo(G.R);
    // the 12th fret is the octave: two thirds of the way along a 24-fret board (half the string)
    expect((G.xf(12) - G.L) / (G.R - G.L)).toBeCloseTo(2 / 3, 6);
    for (let f = 1; f < 24; f++) expect((G.xf(f + 1) - G.xf(f)) / (G.xf(f) - G.xf(f - 1))).toBeCloseTo(2 ** (-1 / 12), 6);
  });
  it('puts fingers between the fret wires and open strings left of the nut', () => {
    const G = neckGeo(6, 17, false, false);
    expect(G.cx(0)).toBeLessThan(G.L);
    for (let f = 1; f <= 17; f++) {
      expect(G.cx(f)).toBeGreaterThan(G.xf(f - 1));
      expect(G.cx(f)).toBeLessThan(G.xf(f));
    }
  });
  it('draws the lowest string at the bottom, evenly spaced', () => {
    const G = neckGeo(6, 17, false, false);
    expect(G.y(0)).toBe(G.yb);
    expect(G.y(5)).toBe(G.top);
    for (let i = 0; i < 5; i++) expect(G.y(i) - G.y(i + 1)).toBe(G.sp);
    expect(G.H).toBeGreaterThan(G.yb);
  });
  it('mirrors for left-handed players', () => {
    const R = neckGeo(6, 17, false, false),
      Lh = neckGeo(6, 17, true, false);
    for (const f of [0, 1, 5, 12, 17]) expect(Lh.X(Lh.cx(f))).toBeCloseTo(R.W - R.X(R.cx(f)));
    expect(Lh.X(Lh.cx(1))).toBeGreaterThan(Lh.X(Lh.cx(12)));
  });
  it('gives a bass wider strings and bigger dots', () => {
    const g = neckGeo(6, 17, false, false),
      b = neckGeo(4, 17, false, true);
    expect(b.sp).toBeGreaterThan(g.sp);
    expect(b.r).toBeGreaterThan(g.r);
    expect(stringLook(0, 6, false).w).toBeGreaterThan(stringLook(5, 6, false).w); // low strings are thicker
    expect(stringLook(2, 6, false).wound).toBe(true);
    expect(stringLook(3, 6, false).wound).toBe(false);
    expect(stringLook(3, 4, true).wound).toBe(true);
  });
});

describe('keyboard', () => {
  it('knows the black keys', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(isBlack)).toEqual([1, 3, 6, 8, 10]);
    expect(isBlack(61)).toBe(true);
    expect(isBlack(60)).toBe(false);
  });
  it('lays out three octaves: 22 white keys, 15 black, each black key between its neighbours', () => {
    const K = keyLayout(48, 84);
    expect(K.whites).toHaveLength(22);
    expect(K.blacks).toHaveLength(15);
    expect(K.whites[0].x).toBe(0);
    expect(K.whites[21].x + K.ww).toBeCloseTo(K.W);
    for (const b of K.blacks) {
      const left = K.whites.find(w => w.m === b.m - 1)!,
        mid = b.x + K.bw / 2;
      expect(mid).toBeCloseTo(left.x + K.ww); // centred on the gap between two white keys
    }
    expect(K.bh).toBeLessThan(K.H);
  });
});

describe('note markers', () => {
  it('builds the class list the stylesheet expects', () => {
    expect(dotClass(undefined)).toBe('n off');
    expect(dotClass({ st: 'on', k: 'k1', lab: 'C' })).toBe('n on k1');
    expect(dotClass({ st: 'ghost', k: 'k5', lab: 'G', hi: true, now: true, ex: true })).toBe('n ghost k5 hi now ex');
  });
});

describe('chord diagram', () => {
  it('shows a nut for open chords and a fret number higher up', () => {
    const open = diagram({ frets: [-1, 3, 2, 0, 1, 0] }, ['', 'C', 'E', '', 'C', ''], Array(6).fill('k1'));
    expect(open).toContain('class="nut"');
    expect(open).toContain('×');
    expect(open.match(/class="open/g)).toHaveLength(2);
    const high = diagram({ frets: [8, 10, 10, 9, 8, 8], barre: { fret: 8, from: 0, to: 5 } }, Array(6).fill('x'), Array(6).fill('k1'));
    expect(high).not.toContain('class="nut"');
    expect(high).toContain('class="bf">8<');
    expect(high).toContain('class="barre"');
  });
});
