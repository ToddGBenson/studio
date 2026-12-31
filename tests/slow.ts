// The exhaustive sweeps (every root, scale, tuning, chord …, and the comparisons with the original app) take about four minutes
// of the five the whole suite needs. They run with `npm run test:full`; plain `npm test` leaves them out.
import { it } from 'vitest';
export const slow = import.meta.env.MODE === 'full' ? it : it.skip;
