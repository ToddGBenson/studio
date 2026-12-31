// The sound engine's settings and arithmetic. The sound itself needs a browser; these cover what can be
// checked without one: the preset tables, how player settings shape a note, waveforms and swing timing.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  A,
  SOUNDS,
  SERIES,
  DRUMS,
  soundDefaults,
  ksArgs,
  mtof,
  clamp,
  swingOffset,
  drumVoice,
  ksTuning,
  velTone,
  ringDamp,
  pluckLevel,
  pluckComb,
  PAN,
  type Part,
  type SoundSettings
} from '../src/audio';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
// the original audio.js, run in a sandbox (it only touches the browser once a sound is played)
const L: Any = (() => {
  const code = readFileSync(fileURLToPath(new URL('./reference/audio.legacy.js', import.meta.url)), 'utf8');
  const sandbox: Any = { window: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.window.ST.A;
})();
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
const PARTS: Part[] = ['guitar', 'bass', 'keys', 'drums'];

describe('same as the original engine', () => {
  it('preset tables are identical, but for what was added on purpose', () => {
    // the electric piano's bell partial came later; everything else in the tables is as it was
    const mine = plain(SOUNDS);
    for (const p of PARTS) for (const x of mine[p]) if (x[3].syn) delete x[3].syn.tine;
    expect(mine).toEqual(plain(L.SOUNDS));
    expect(SOUNDS.keys.filter(x => x[3].syn?.tine).map(x => x[0])).toEqual(['epiano']);
  });
  it('default settings for every preset are identical', () => {
    for (const p of PARTS) {
      expect(soundDefaults(p)).toEqual(plain(L.soundDefaults(p)));
      expect(soundDefaults(p, 'no-such-preset')).toEqual(plain(L.soundDefaults(p, 'no-such-preset')));
      for (const [id] of SOUNDS[p]) expect(soundDefaults(p, id)).toEqual(plain(L.soundDefaults(p, id)));
    }
  });
  it('has the same drum voices and the same public functions', () => {
    expect(Object.keys(DRUMS).sort()).toEqual(Object.keys(L.DRUMS).sort());
    for (const k of Object.keys(L)) if (typeof L[k] === 'function') expect(typeof (A as Any)[k], k).toBe('function');
  });
});

describe('presets', () => {
  it('every preset has exactly one sound source and effects in range', () => {
    for (const p of PARTS) {
      const ids = SOUNDS[p].map(x => x[0]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const [, name, desc, P] of SOUNDS[p]) {
        expect(name).toBeTruthy();
        expect(desc).toBeTruthy();
        expect([P.ks, P.syn, P.kit].filter(Boolean)).toHaveLength(1);
        if (p === 'drums') expect(P.kit).toBeDefined();
        else expect(P.kit).toBeUndefined();
        for (const v of Object.values(P.fx)) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(100);
        }
        if (P.syn)
          for (const [type, mult, gain] of P.syn.osc) {
            expect(SERIES[type]).toBeDefined();
            expect(mult).toBeGreaterThan(0);
            expect(gain).toBeGreaterThan(0);
          }
        if (P.syn?.fenv) expect(P.syn.fdec).toBeGreaterThan(0);
      }
    }
  });
  it('defaults start neutral with the preset’s own effects', () => {
    expect(soundDefaults('guitar', 'drive')).toEqual({
      preset: 'drive',
      tone: 50,
      sustain: 50,
      attack: 50,
      drive: 55,
      chorus: 0,
      reverb: 22,
      delay: 15
    });
    expect(soundDefaults('keys').preset).toBe('epiano');
  });
});

describe('notes', () => {
  it('converts MIDI to frequency', () => {
    expect(mtof(69)).toBe(440);
    expect(mtof(57)).toBeCloseTo(220, 6);
    expect(mtof(60)).toBeCloseTo(261.626, 2);
    expect(mtof(40)).toBeCloseTo(82.407, 2); // low E
  });
  it('clamps', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
  it('sustain lengthens a plucked note, attack hardens the pick', () => {
    const k = SOUNDS.guitar[0][3].ks!,
      at = (o: Partial<SoundSettings>) => ksArgs(52, 'guitar', k, { ...soundDefaults('guitar'), ...o });
    const [pick, decay, dur] = at({});
    expect(pick).toBeCloseTo(0.25);
    expect(decay).toBeCloseTo(0.998);
    expect(dur).toBeCloseTo(2.2);
    expect(at({ sustain: 100 })[1]).toBeGreaterThan(decay);
    expect(at({ sustain: 100 })[2]).toBeGreaterThan(dur);
    expect(at({ sustain: 0 })[1]).toBeLessThan(decay);
    expect(at({ sustain: 0 })[2]).toBeLessThan(dur);
    expect(at({ attack: 100 })[0]).toBeLessThan(pick);
    expect(at({ attack: 0 })[0]).toBeGreaterThan(pick);
    for (const s of [0, 50, 100])
      for (const a of [0, 50, 100])
        for (const m of [28, 52, 76, 88])
          for (const part of ['guitar', 'bass'] as const)
            for (const [, , , P] of SOUNDS[part]) {
              if (!P.ks) continue;
              const [p, d, u] = ksArgs(m, part, P.ks, { ...soundDefaults(part), sustain: s, attack: a });
              expect(p).toBeGreaterThanOrEqual(0);
              expect(p).toBeLessThanOrEqual(0.92);
              expect(d).toBeGreaterThan(0.9);
              expect(d).toBeLessThan(1); // a decay of 1 or more would never die away
              expect(u).toBeGreaterThanOrEqual(0.6);
              expect(u).toBeLessThanOrEqual(5);
            }
  });
  it('high guitar strings die away a little faster, bass strings do not', () => {
    const k = SOUNDS.guitar[0][3].ks!,
      s = soundDefaults('guitar');
    expect(ksArgs(76, 'guitar', k, s)[1]).toBeLessThan(ksArgs(52, 'guitar', k, s)[1]);
    expect(ksArgs(76, 'bass', k, s)[1]).toBe(ksArgs(52, 'bass', k, s)[1]);
    // the loss grows evenly up the neck: no step between one fret and the next
    const loss = (m: number) => 1 - ksArgs(m, 'guitar', k, s)[1];
    for (let m = 40; m < 88; m++) {
      expect(loss(m + 1)).toBeGreaterThanOrEqual(loss(m) - 1e-12);
      expect(loss(m + 1) / loss(m)).toBeLessThan(1.1);
    }
    expect(loss(40)).toBeCloseTo(0.002);
    expect(loss(88)).toBeCloseTo(0.0045);
  });
  it('tunes a string to the note, not to the nearest whole number of samples', () => {
    for (const sr of [44100, 48000])
      for (let m = 28; m <= 96; m++) {
        const f = mtof(m),
          { n, frac, c } = ksTuning(f, sr);
        // the loop: n samples, less half a sample for the averaging filter, plus the all-pass
        expect(sr / (n - 0.5 + frac)).toBeCloseTo(f, 6);
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(2);
        expect(frac).toBeGreaterThan(0.1);
        expect(frac).toBeLessThan(1.13);
        expect(Math.abs(c)).toBeLessThan(1); // a stable filter
        expect(c).toBeCloseTo((1 - frac) / (1 + frac));
      }
    // what it replaces: the E two octaves above the guitar's top string was 44 cents sharp at 48 kHz
    const f = mtof(88),
      was = 48000 / (Math.round(48000 / f) - 0.5);
    expect(1200 * Math.log2(was / f)).toBeGreaterThan(40);
  });
  it('a harder stroke is brighter, within limits', () => {
    expect(velTone(0.7, 0.7)).toBe(1);
    expect(velTone(0.95, 0.7)).toBeGreaterThan(1);
    expect(velTone(0.36, 0.7)).toBeLessThan(1);
    expect(velTone(0, 0.7)).toBeGreaterThanOrEqual(0.6);
    expect(velTone(2, 0.7)).toBeLessThanOrEqual(1.35);
  });
  it('low strings mellow as they ring, high ones are left alone', () => {
    expect(ringDamp(28)).toBe(0.5);
    expect(ringDamp(40)).toBeGreaterThan(0.5);
    expect(ringDamp(40)).toBeLessThan(ringDamp(52));
    expect(ringDamp(64)).toBe(1);
    expect(ringDamp(88)).toBe(1);
  });
  it('the pick softens the high harmonics, the plucking point silences the ones that are still there', () => {
    expect(pluckLevel(1, 0.6, 0)).toBeCloseTo(1);
    expect(pluckLevel(1, 0.6, 1)).toBeLessThan(pluckLevel(1, 0.6, 0.1));
    expect(pluckLevel(1, 0, 2)).toBeCloseTo(1); // a hard pick: every harmonic alike
    expect(pluckComb(4, 0.25)).toBeCloseTo(0); // plucked a quarter of the way along: no 4th harmonic
    expect(pluckComb(2, 0.25)).toBeCloseTo(2);
    expect(pluckComb(1, 0.17)).toBeGreaterThan(0.9);
  });
  it('guitar and keys sit either side of the bass and drums', () => {
    expect(PAN.guitar).toBeLessThan(0);
    expect(PAN.keys).toBe(-PAN.guitar!);
    expect(PAN.bass).toBeUndefined();
    expect(PAN.drums).toBeUndefined();
  });
});

describe('waveforms', () => {
  it('uses the textbook harmonic series', () => {
    expect([1, 2, 3].map(SERIES.sine)).toEqual([1, 0, 0]);
    expect(SERIES.square(1)).toBeCloseTo(4 / Math.PI);
    expect(SERIES.square(2)).toBe(0);
    expect(SERIES.square(3)).toBeCloseTo(4 / (3 * Math.PI));
    expect(SERIES.sawtooth(1)).toBeCloseTo(2 / Math.PI);
    expect(SERIES.sawtooth(2)).toBeCloseTo(-1 / Math.PI);
    expect(SERIES.triangle(1)).toBeCloseTo(8 / Math.PI ** 2);
    expect(SERIES.triangle(2)).toBe(0);
    expect(SERIES.triangle(3)).toBeCloseTo(-8 / (9 * Math.PI ** 2));
  });
});

describe('drum kits', () => {
  it('brush and 808 kits replace some voices and fall back to the acoustic ones', () => {
    const ac = { tune: 1, dec: 1 },
      br = { tune: 1, dec: 1, brush: true },
      el = { tune: 1, dec: 1, e808: true };
    expect(drumVoice('snare', ac)).toBe(DRUMS.snare);
    expect(drumVoice('snare', br)).not.toBe(DRUMS.snare);
    expect(drumVoice('snare', el)).not.toBe(DRUMS.snare);
    expect(drumVoice('snare', br)).not.toBe(drumVoice('snare', el));
    expect(drumVoice('clave', br)).toBe(DRUMS.clave); // no brush clave: the acoustic one
    expect(drumVoice('ride', el)).toBe(DRUMS.ride);
    expect(drumVoice('nope', ac)).toBeUndefined();
  });
});

describe('swing', () => {
  const step = 0.125; // a 16th at 120 bpm
  it('leaves straight time alone', () => {
    for (let i = 0; i < 8; i++) expect(swingOffset(i, step, 0, 4)).toBe(0);
  });
  it('delays only the off-beat 16ths', () => {
    expect(swingOffset(0, step, 0.5, 4)).toBe(0);
    expect(swingOffset(2, step, 0.5, 4)).toBe(0);
    expect(swingOffset(1, step, 0.5, 4)).toBeCloseTo(step * 0.33);
    expect(swingOffset(3, step, 0.5, 4)).toBeCloseTo(step * 0.33);
  });
  it('full swing is a triplet feel: pairs play 2 to 1', () => {
    const late = swingOffset(1, step, 0.5, 4),
      long = step + late,
      short = step - late;
    expect(long / short).toBeCloseTo(2, 1);
  });
  it('does not swing a 12/8 grid, unless pairs are asked for (scale runs)', () => {
    expect(swingOffset(1, step, 0.5, 3)).toBe(0);
    expect(swingOffset(1, step, 0.5, 1)).toBe(0);
    expect(swingOffset(1, step, 0.5, 1, true)).toBeCloseTo(step * 0.33);
    expect(swingOffset(2, step, 0.5, 1, true)).toBe(0);
  });
});

describe('without a browser', () => {
  it('is silent and safe before audio is started', () => {
    expect(A.ctx).toBeNull();
    expect(A.now()).toBe(0);
    expect(A.playing()).toBe(false);
    expect(A.meter('guitar')).toBe(0);
    expect(() => {
      A.setLevel('guitar', 0.5);
      A.setSound('guitar', { preset: 'jazz', reverb: 40 });
      A.setTempo(120);
    }).not.toThrow();
    expect(A.levels.guitar).toBe(0.5);
    expect(A.snd.guitar).toEqual({ preset: 'jazz', tone: 50, sustain: 50, attack: 50, drive: 0, chorus: 0, reverb: 40, delay: 0 });
  });
});
