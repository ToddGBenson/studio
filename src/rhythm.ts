/* Studio — chord rhythms: when the guitar and keys hit each chord of a progression.
   Either one of the named styles (pad, strum, bossa …), or a custom pattern drawn on a step grid,
   one box per 16th note, running the whole length of the progression. */

/** One chord hit, in beats from the chord's start. up: an upstroke (the top strings, high to low);
 *  pick: play only this note of the chord (fingerpicking). */
export interface CompEvent {
  at: number;
  len: number;
  vel: number;
  up?: boolean;
  pick?: number;
}
/** A box of the custom grid: 0 rest, 1 hit, 2 accent. A hit whose strum direction was chosen by hand is 3 / 4 (hit / accent,
 *  upstroke) or 5 / 6 (downstroke); 1 and 2 leave the direction to the beat: down on the beat, up off it. */
export type StepValue = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** How hard a box hits: 0 rest, 1 hit, 2 accent. */
export const level = (v: number | undefined): 0 | 1 | 2 => (!v ? 0 : ((((v - 1) % 2) + 1) as 1 | 2));
/** Whether the hit in box i is an upstroke: as chosen, or by its place in the beat. */
export const isUp = (v: number | undefined, i: number): boolean => (!v ? false : v > 4 ? false : v > 2 ? true : i % GRID !== 0);
/** The same hit strummed the other way. A rest stays a rest. */
export const flipDir = (v: number | undefined, i: number): StepValue => (!v ? 0 : ((level(v) + (isUp(v, i) ? 4 : 2)) as StepValue));

/** Boxes per beat in the custom grid (16th notes). */
export const GRID = 4;
export const stepsFor = (beats: number): number => Math.max(1, Math.round(beats * GRID));
/** A click moves a box on: rest → hit → accent → rest. A chosen strum direction is kept from hit to accent. */
export const cycleStep = (v: number | undefined): StepValue => {
  const l = (level(v) + 1) % 3;
  return (l && v && v > 2 ? l + (v > 4 ? 4 : 2) : l) as StepValue;
};
export const hasHits = (pat: number[] | undefined | null): boolean => !!pat && pat.some(v => v > 0);

/** The hits of a named style over a chord lasting B beats. */
export function compEvents(style: string, B: number): CompEvent[] {
  const ev: CompEvent[] = [];
  const E = (at: number, len: number, vel = 0.6, o: Partial<CompEvent> = {}) => {
    if (at < B - 1e-6) ev.push(Object.assign({ at, len: Math.min(len, B - at), vel }, o));
  };
  const each = (step: number, f: (x: number, k: number) => void) => {
    for (let x = 0, k = 0; x < B - 1e-6; x += step, k++) f(x, k);
  };
  switch (style) {
    case 'pad':
      E(0, B, 0.5);
      break;
    case 'halves':
      each(2, x => E(x, 1.9, 0.55));
      break;
    case 'quarters':
      each(1, (x, k) => E(x, 0.85, k % 2 ? 0.45 : 0.58));
      break;
    case 'eighths':
      each(0.5, (x, k) => E(x, 0.45, k % 2 ? 0.36 : 0.55, { up: k % 2 === 1 }));
      break;
    case 'strum':
      each(4, x =>
        (
          [
            [0, 1, 0.62],
            [1, 0.5, 0.5],
            [1.5, 0.5, 0.4, 1],
            [2.5, 0.5, 0.4, 1],
            [3, 0.5, 0.5],
            [3.5, 0.5, 0.4, 1]
          ] as number[][]
        ).forEach(([a, l, v, u]) => E(x + a, l, v, { up: !!u }))
      );
      break;
    case 'offbeat':
      each(1, x => E(x + 0.5, 0.3, 0.5, { up: true }));
      break;
    case 'charleston':
      each(4, x => {
        E(x, 0.9, 0.55);
        E(x + 1.5, 0.45, 0.5);
      });
      break;
    case 'push':
      each(4, x => {
        E(x, 1.4, 0.58);
        E(x + 1.5, 1.4, 0.5);
        E(x + 3, 0.9, 0.5);
      });
      break;
    case 'funk':
      each(4, x =>
        [
          [0, 0.6],
          [0.75, 0.42],
          [1.5, 0.5],
          [2.5, 0.42],
          [3, 0.55],
          [3.75, 0.42]
        ].forEach(([a, v], j) => E(x + a, 0.2, v, { up: j % 2 === 1 }))
      );
      break;
    case 'bossa':
      each(4, x => [0, 1.5, 2.5, 3.5].forEach((a, j) => E(x + a, j ? 0.45 : 1, j ? 0.42 : 0.5)));
      break;
    case 'picked':
      each(0.5, (x, k) => E(x, 1.2, k % 4 === 0 ? 0.6 : 0.45, { pick: [0, 2, 1, 2, 3, 2, 1, 2][k % 8] }));
      break;
  }
  return ev;
}

/** The hits of a custom pattern over a chord lasting `beats` beats. Each hit rings until the next one, or the
 *  chord change. With strum (guitar), hits off the beat are upstrokes (the "and", and any odd 16th) unless the box says otherwise. */
export function patternEvents(pat: number[] | undefined | null, beats: number, strum = false): CompEvent[] {
  const n = stepsFor(beats),
    ev: CompEvent[] = [];
  if (!pat) return ev;
  for (let i = 0; i < n; i++) {
    const v = pat[i];
    if (!v) continue;
    let j = i + 1;
    while (j < n && !pat[j]) j++;
    const at = i / GRID,
      e: CompEvent = { at, len: Math.min(j / GRID, beats) - at, vel: level(v) === 2 ? 0.66 : 0.48 };
    if (strum && isUp(v, i)) e.up = true;
    if (e.len > 1e-6) ev.push(e);
  }
  return ev;
}

/** A named style written out on the grid, as a starting point to edit: each hit lands on its nearest box;
 *  the louder hits of the style become accents. */
export function styleToPattern(style: string, beats: number): StepValue[] {
  const n = stepsFor(beats),
    pat: StepValue[] = Array(n).fill(0),
    ev = compEvents(style, beats);
  const loud = ev.length ? Math.max(...ev.map(e => e.vel)) : 0,
    soft = ev.length ? Math.min(...ev.map(e => e.vel)) : 0;
  for (const e of ev) {
    const i = Math.round(e.at * GRID);
    if (i >= n) continue;
    const v: StepValue = loud - soft > 0.05 && e.vel >= (loud + soft) / 2 ? 2 : 1;
    if (v > pat[i]) pat[i] = v;
  }
  return pat;
}

/** A pattern cut or padded with rests to exactly fit a chord of `beats` beats. */
export const fitPattern = (pat: number[] | undefined | null, beats: number): StepValue[] =>
  Array.from({ length: stepsFor(beats) }, (_, i) => ((pat && pat[i]) || 0) as StepValue);
