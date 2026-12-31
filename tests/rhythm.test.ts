// Chord rhythms: the named styles, and custom patterns drawn on the 16th-note grid.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  compEvents,
  patternEvents,
  styleToPattern,
  fitPattern,
  cycleStep,
  hasHits,
  stepsFor,
  GRID,
  level,
  isUp,
  flipDir
} from '../src/rhythm';
import { COMPS } from '../src/data';

const STYLES = COMPS.map(c => c[0]).filter(s => s !== 'custom');

describe('named styles', () => {
  it('every style in the list plays something, inside the chord', () => {
    expect(STYLES.length).toBeGreaterThan(8);
    for (const s of STYLES)
      for (const B of [1, 2, 4, 8]) {
        const ev = compEvents(s, B);
        expect(ev.length, s + ' over ' + B).toBeGreaterThan(0);
        for (const e of ev) {
          expect(e.at).toBeGreaterThanOrEqual(0);
          expect(e.at).toBeLessThan(B);
          expect(e.at + e.len).toBeLessThanOrEqual(B + 1e-9);
          expect(e.vel).toBeGreaterThan(0);
          expect(e.vel).toBeLessThanOrEqual(1);
        }
      }
    expect(compEvents('nope', 4)).toEqual([]);
  });
  it('match the original app', () => {
    // the function as it was in app.js before it moved here
    const src = readFileSync(new URL('./reference/compEvents.legacy.js', import.meta.url), 'utf8');
    const legacy = new Function(src + '; return compEvents;')() as typeof compEvents;
    for (const s of STYLES) for (const B of [1, 2, 3, 4, 6, 8]) expect(compEvents(s, B), s + ' ' + B).toEqual(legacy(s, B));
  });
  it('a pad is one held chord; a pop strum is down, down-up, up-down-up', () => {
    expect(compEvents('pad', 4)).toEqual([{ at: 0, len: 4, vel: 0.5 }]);
    const st = compEvents('strum', 4);
    expect(st.map(e => e.at)).toEqual([0, 1, 1.5, 2.5, 3, 3.5]);
    expect(st.map(e => !!e.up)).toEqual([false, false, true, true, false, true]);
  });
});

describe('custom patterns', () => {
  it('the grid has four boxes to a beat', () => {
    expect(GRID).toBe(4);
    expect(stepsFor(4)).toBe(16);
    expect(stepsFor(2)).toBe(8);
    expect(stepsFor(1.5)).toBe(6);
    expect(stepsFor(0)).toBe(1);
  });
  it('each hit has a strum direction: by its place in the beat, or as chosen', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(level)).toEqual([0, 1, 2, 1, 2, 1, 2]);
    expect([isUp(1, 0), isUp(1, 1), isUp(2, 2), isUp(2, 4), isUp(0, 1)]).toEqual([false, true, true, false, false]);
    expect([isUp(3, 0), isUp(4, 0), isUp(5, 1), isUp(6, 3)]).toEqual([true, true, false, false]);
    expect([flipDir(1, 0), flipDir(2, 0), flipDir(1, 1), flipDir(2, 3), flipDir(3, 0), flipDir(5, 0), flipDir(0, 0)]).toEqual([
      3, 4, 5, 6, 5, 3, 0
    ]);
    expect([cycleStep(3), cycleStep(4), cycleStep(5), cycleStep(6)]).toEqual([4, 0, 6, 0]);
    // played: only the guitar strums; a chosen direction beats the beat's
    const ev = patternEvents([3, 5, 1, 0, 6, 1, 0, 0], 2, true);
    expect(ev.map(e => !!e.up)).toEqual([true, false, true, false, true]);
    expect(ev.map(e => e.vel)).toEqual([0.48, 0.48, 0.48, 0.66, 0.48]);
    expect(patternEvents([3, 5, 4], 1, false).some(e => e.up)).toBe(false);
    expect(fitPattern([3, 6], 1)).toEqual([3, 6, 0, 0]);
    expect(hasHits([0, 5])).toBe(true);
  });
  it('a click cycles rest → hit → accent → rest', () => {
    expect(cycleStep(0)).toBe(1);
    expect(cycleStep(1)).toBe(2);
    expect(cycleStep(2)).toBe(0);
    expect(cycleStep(undefined)).toBe(1);
  });
  it('an empty or missing pattern is silence', () => {
    expect(patternEvents(undefined, 4)).toEqual([]);
    expect(patternEvents(null, 4)).toEqual([]);
    expect(patternEvents(Array(16).fill(0), 4)).toEqual([]);
    expect(hasHits(undefined)).toBe(false);
    expect(hasHits([0, 0])).toBe(false);
    expect(hasHits([0, 2])).toBe(true);
  });
  it('each hit rings until the next hit, the last until the chord changes', () => {
    const pat = [2, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0];
    expect(patternEvents(pat, 4)).toEqual([
      { at: 0, len: 1, vel: 0.66 },
      { at: 1, len: 0.5, vel: 0.48 },
      { at: 1.5, len: 1.5, vel: 0.48 },
      { at: 3, len: 1, vel: 0.48 }
    ]);
  });
  it('a chord with nothing in its first box stays silent until its first hit', () => {
    expect(patternEvents([0, 0, 0, 0, 0, 0, 1, 0], 2)).toEqual([{ at: 1.5, len: 0.5, vel: 0.48 }]);
  });
  it('ignores boxes past the end of the chord, and copes with a pattern that is too short', () => {
    expect(patternEvents([1, 0, 0, 0, 0, 0, 0, 0, 2, 0], 2)).toEqual([{ at: 0, len: 2, vel: 0.48 }]);
    expect(patternEvents([1], 4)).toEqual([{ at: 0, len: 4, vel: 0.48 }]);
  });
  it('on guitar, hits off the beat are upstrokes', () => {
    const ev = patternEvents([1, 1, 1, 1, 1, 0, 1, 0], 2, true);
    expect(ev.map(e => !!e.up)).toEqual([false, true, true, true, false, true]);
    expect(patternEvents([1, 0, 1, 0], 1, false).some(e => e.up)).toBe(false);
  });
  it('fits a pattern to a chord of a new length', () => {
    expect(fitPattern([1, 0, 2], 1)).toEqual([1, 0, 2, 0]);
    expect(fitPattern([1, 0, 2, 0, 1, 1], 1)).toEqual([1, 0, 2, 0]);
    expect(fitPattern(undefined, 0.5)).toEqual([0, 0]);
  });
});

describe('starting a custom pattern from a style', () => {
  it('lands every hit on a box and keeps the rhythm', () => {
    for (const s of STYLES)
      for (const B of [2, 4, 8]) {
        const pat = styleToPattern(s, B),
          ev = compEvents(s, B);
        expect(pat).toHaveLength(B * 4);
        const want = [...new Set(ev.map(e => Math.round(e.at * 4)))].sort((a, b) => a - b);
        expect(
          pat.map((v, i) => (v ? i : -1)).filter(i => i >= 0),
          s
        ).toEqual(want);
        expect(patternEvents(pat, B).map(e => e.at)).toEqual(want.map(i => i / 4));
      }
  });
  it('pop strum becomes D . . . D . U . . . U . D . U . with the downbeat accented', () => {
    expect(styleToPattern('strum', 4)).toEqual([2, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0]);
    expect(styleToPattern('pad', 4)).toEqual([1, ...Array(15).fill(0)]);
  });
});
