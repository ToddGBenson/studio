/* Studio — the written parts of a jam, on the Jam page: for every form a few bass lines, chord voicings with a comping
   rhythm, and arpeggios, so that nobody has to invent a part from nothing. For any other progression the same three
   kinds are worked out from rules and called "generated". The band plays the chosen bass line and chords; the player
   whose role it is sees them on the instrument and written out under it.
   The lines and voicings are written here in each form's usual key and moved as a block to the key of the jam.
   Pure functions over plain data: no DOM, no audio. */
import { T, type Cell, type Interval, type Midi, type NoteName, type PitchClass } from './theory';
import { BASSLINES, COMPS, JAM_ROLES, type Groove } from './data';
import type { AppState, ProgState } from './state';
import type { CompEvent } from './rhythm';
import { styleToPattern, level, isUp } from './rhythm';
import type { PlanBass } from './midi';
import type { ChipItem, JamPartsCtl, JamPartsProps, Opt, OptGroup } from './ui/types';
import { diagram, miniKeys, type Dot, type OverlayItem } from './draw/geometry';
import * as PG from './prog';
import * as SH from './shapes';
import * as N from './notation';
import { formOf, type JamForm } from './jam';

const mod = (x: number, n = 12): number => ((x % n) + n) % n;

/* ---------------- The written parts ---------------- */
/** A bass line for a form: its bars, repeated to fill the form. A bar is notes one after the other, "3/2" being the
 *  chord's 3rd for two sixteenths: "r" a rest, "1'" an octave up, "5," an octave down, "<" and ">" the note a fret
 *  below or above the next bar's root. swing: the off-beat eighths are played late. */
export interface BassPreset {
  id: string;
  name: string;
  note: string;
  swing?: boolean;
  bars: string[];
}
/** A guitar shape in the form's usual key, standard tuning: frets and fingers, low string first ("x" is not played),
 *  and the chord it spells. */
export interface GShape {
  fr: string;
  fg: string;
  q: string;
}
/** A keyboard voicing in the form's usual key: the notes of each hand, and the chord it spells. */
export interface KShape {
  lh: Midi[];
  rh: Midi[];
  q: string;
}
/** Voicings for every chord of a form (by "semitones above the key|chord type"), for guitar (one or more places on the
 *  neck) and keys, and the rhythm they are played in: one letter per sixteenth, X an accent, x a hit. ring: how many
 *  beats a hit lasts at most, guitar then keys. down: every stroke is a downstroke. */
export interface ChordPreset {
  id: string;
  name: string;
  note: string;
  g: Record<string, GShape[]>;
  k: Record<string, KShape>;
  gc: string;
  kc: string;
  ring: [number, number];
  swing?: boolean;
  down?: boolean;
}
/** Arpeggios for a form: which notes of each chord ('seventh' the seventh chord, 'triad' the triad), and the position
 *  in the usual key (its lowest fret). move: each arpeggio sits at its own root instead. */
export interface ArpPreset {
  id: string;
  name: string;
  note: string;
  kind: 'seventh' | 'triad';
  lo: number;
  move?: boolean;
}
/** Everything written for one form. reg: chord roots the bass plays below the key note (semitones above the key → below). */
export interface FormParts {
  reg: Record<number, number>;
  bass: BassPreset[];
  chords: ChordPreset[];
  arps: ArpPreset[];
}
const g = (fr: string, fg: string, q: string): GShape => ({ fr, fg, q });
const k = (lh: Midi[], rh: Midi[], q: string): KShape => ({ lh, rh, q });
/** A shape a number of frets higher, and a keyboard voicing as many semitones higher. */
const gUp = (s: GShape, n: number): GShape => ({
  ...s,
  fr: s.fr
    .split(' ')
    .map(x => (x === 'x' ? x : String(+x + n)))
    .join(' ')
});
const kUp = (s: KShape, n: number): KShape => ({ lh: s.lh.map(m => m + n), rh: s.rh.map(m => m + n), q: s.q });
const rep = (s: string, n: number): string[] => Array.from({ length: n }, () => s);

// the blues box: up the chord to its 6th, and back down from its flat 7th
const BOX_UP = '1/4 3/4 5/4 6/4',
  BOX_DOWN = 'b7/4 6/4 5/4 3/4',
  BOX_UP8 = '1/2 1/2 3/2 3/2 5/2 5/2 6/2 6/2',
  BOX_DOWN8 = 'b7/2 b7/2 6/2 6/2 5/2 5/2 3/2 3/2';
// barre chords: the two shapes every guitarist moves about the neck, on the 6th and on the 5th string
const E_MAJ = '1 3 4 2 1 1',
  E_MIN = '1 3 4 1 1 1',
  A_MAJ = 'x 1 3 3 3 1',
  A_MIN = 'x 1 3 4 2 1',
  E_7 = '1 3 1 2 1 1',
  A_7 = 'x 1 3 1 4 1',
  E_M7 = '1 3 1 1 1 1',
  A_M7 = 'x 1 3 1 2 1';
const DM7_BASIC = [g('x 5 7 5 6 5', A_M7, 'm7'), g('10 12 10 10 10 10', E_M7, 'm7')],
  DM7_SHELL = [g('x 5 3 5 x x', 'x 3 1 4 x x', 'm7'), g('10 x 10 10 x x', '2 x 3 4 x x', 'm7')],
  DM7_FOURTHS = [g('x 5 5 5 6 5', 'x 1 1 1 2 1', 'm11'), g('10 10 10 10 x x', '1 1 1 1 x x', 'm11')],
  DM7_K1 = k([50], [57, 60, 65], 'm7'),
  DM7_K2 = k([50], [60, 65], 'm7'),
  DM7_K3 = k([50, 55, 60], [65, 69], 'm11');

/** The parts written for each form, by the form's id. */
export const PARTS: Record<string, FormParts> = {
  funk: {
    reg: {},
    bass: [
      {
        id: 'simple',
        name: 'Simple: the one, and an octave pop',
        note: 'Two bars. The root on beat 1, hard, and room around every other note.',
        bars: ["1/2 r/1 1/1 r/2 1'/1 r/1 r/2 1/1 r/1 r/4", "1/2 r/1 1/1 r/2 1'/1 r/1 r/4 5/2 b7/2"]
      },
      {
        id: 'std',
        name: 'Standard: syncopated sixteenths',
        note: 'Two bars. The ♭3 slides into the 3 at the end of the second bar.',
        bars: ["1/2 r/1 1/1 r/1 1'/1 r/1 1'/1 r/2 b7/1 r/1 5/1 r/1 b7/1 r/1", "1/2 r/1 1/1 r/2 1'/1 r/1 b7/1 1'/1 r/2 5/1 r/1 b3/1 3/1"]
      },
      {
        id: 'busy',
        name: 'Busy: octaves in sixteenths',
        note: 'Two bars of running sixteenths. Keep every note short.',
        bars: [
          "1/1 1/1 1'/1 1/1 r/1 1'/1 b7/1 1'/1 1/1 r/1 5/1 b7/1 1'/1 r/1 b7/1 5/1",
          "1/1 1/1 1'/1 1/1 r/1 1'/1 b7/1 5/1 r/1 b3/1 3/1 5/1 b7/1 1'/1 b7/1 5/1"
        ]
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: the full 9th chord',
        note: 'Strum sixteenths with the left hand muting, and let only the marked hits ring.',
        g: { '0|9': [g('x 7 6 7 7 7', 'x 2 1 3 3 3', '9')] },
        k: { '0|9': k([52], [56, 59, 62, 66], '9') },
        gc: 'X..x..x...x.x...',
        kc: 'X.....x...x.....',
        ring: [0.22, 0.25]
      },
      {
        id: 'shell',
        name: 'Shell: 3rd, ♭7th and 9th',
        note: 'Three notes on the middle strings: the bass has the root.',
        g: { '0|9': [g('x x 6 7 7 x', 'x x 1 2 3 x', '9')] },
        k: { '0|9': k([], [56, 62, 66], '9') },
        gc: 'X.xx..x..x.x..x.',
        kc: '..x..x....x..x..',
        ring: [0.2, 0.22]
      },
      {
        id: 'colour',
        name: 'Colour: the 13th on top',
        note: 'The little finger adds the 13th to the 9th chord.',
        g: { '0|9': [g('x 7 6 7 7 9', 'x 2 1 3 3 4', '13')] },
        k: { '0|9': k([50, 56], [61, 66, 71], '13') },
        gc: 'x.xX.xx.x.xX.xx.',
        kc: 'X..x..x...x.x...',
        ring: [0.2, 0.22]
      }
    ],
    arps: [
      { id: 'seventh', name: 'Seventh chord, one position', note: 'Root, 3rd, 5th and ♭7th under one hand.', kind: 'seventh', lo: 6 },
      { id: 'triad', name: 'Triad, one position', note: 'Root, 3rd and 5th only.', kind: 'triad', lo: 6 }
    ]
  },
  dorian: {
    reg: {},
    bass: [
      {
        id: 'simple',
        name: 'Simple: root and fifth',
        note: 'Root on 1, fifth on 3. The fifth of the second chord is the first chord’s root.',
        bars: ['1/6 1/2 5/8', '1/6 1/2 5,/8']
      },
      {
        id: 'std',
        name: 'Standard: the vamp, with a way in to each chord',
        note: 'The last note of each bar leads to the next root.',
        bars: ["1/3 1/1 r/2 5/2 b7/2 1'/2 5/2 </2", '1/3 1/1 r/2 5,/2 b7,/2 1/2 r/2 6,/2']
      },
      {
        id: 'busy',
        name: 'Busy: sixteenth pushes',
        note: 'The same vamp with pushed sixteenths.',
        bars: ["1/2 1/1 1/1 r/1 5/1 b7/2 1'/2 r/1 b7/1 5/2 b3/1 </1", '1/2 1/1 1/1 r/1 3/1 5/2 b7/2 r/1 5/1 3/2 1/1 6,/1']
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: barre chords',
        note: 'Light strokes off the beat: the bass and the percussion own beat 1.',
        g: {
          '0|m7': [g('5 7 5 5 5 5', E_M7, 'm7'), g('x 12 14 12 13 12', A_M7, 'm7')],
          '5|7': [g('x 5 7 5 7 5', A_7, '7'), g('10 12 10 11 10 10', E_7, '7')]
        },
        k: { '0|m7': k([45], [60, 64, 67], 'm7'), '5|7': k([50], [60, 62, 66], '7') },
        gc: '..x...x...x...x.',
        kc: 'X..x..x...x.x...',
        ring: [0.3, 0.4]
      },
      {
        id: 'shell',
        name: 'Shell: root, 3rd and 7th',
        note: 'Three notes each. One note of the two moves a fret between the chords.',
        g: {
          '0|m7': [g('5 x 5 5 x x', '2 x 3 4 x x', 'm7'), g('x 12 10 12 x x', 'x 3 1 4 x x', 'm7')],
          '5|7': [g('x 5 4 5 x x', 'x 2 1 3 x x', '7'), g('10 x 10 11 x x', '1 x 2 3 x x', '7')]
        },
        k: { '0|m7': k([45], [60, 67], 'm7'), '5|7': k([50], [60, 66], '7') },
        gc: 'x...x.x...x.x...',
        kc: '..x..x....x..x..',
        ring: [0.3, 0.4]
      },
      {
        id: 'colour',
        name: 'Colour: two small shapes a fret apart',
        note: 'No roots. Minor 7th, then the 9th chord: one finger moves down a fret.',
        g: {
          '0|m7': [g('x x 5 5 5 x', 'x x 1 1 1 x', 'm7')],
          '5|7': [g('x x 4 5 5 x', 'x x 1 2 3 x', '9')]
        },
        k: { '0|m7': k([55, 60], [64, 71], 'm9'), '5|7': k([54, 60], [64, 71], '13') },
        gc: '..x.x...x.x...x.',
        kc: 'X..x..x.x..x..x.',
        ring: [0.3, 0.4]
      }
    ],
    arps: [
      { id: 'seventh', name: 'Seventh chords, one position', note: 'Both arpeggios under one hand.', kind: 'seventh', lo: 4 },
      { id: 'triad', name: 'Triads, one position', note: 'Root, 3rd and 5th of each chord.', kind: 'triad', lo: 4 }
    ]
  },
  mixo: {
    reg: { 10: -2 },
    bass: [
      {
        id: 'simple',
        name: 'Simple: eighths on the root',
        note: 'Pump the root. Change with the chord and do nothing else.',
        bars: rep('1/2 1/2 1/2 1/2 1/2 1/2 1/2 1/2', 4)
      },
      {
        id: 'std',
        name: 'Standard: eighths, with a move into the change',
        note: 'The last notes of a bar walk to the next root.',
        bars: [
          '1/2 1/2 1/2 1/2 1/2 1/2 1/2 1/2',
          '1/2 1/2 1/2 1/2 1/2 1/2 1/2 3/2',
          '1/2 1/2 1/2 1/2 1/2 1/2 3/2 2/2',
          '1/2 1/2 1/2 1/2 1/2 1/2 3/2 2/2'
        ]
      },
      {
        id: 'busy',
        name: 'Busy: octaves and runs',
        note: 'Octave jumps on beat 2, and a run up or down at the end of each bar.',
        bars: [
          "1/2 1/2 1'/2 1/2 1/2 5/2 b7/2 1'/2",
          "1/2 1/2 1'/2 1/2 1/2 5/2 6/2 5/2",
          '1/2 1/2 5,/2 1/2 1/2 3/2 4/2 5/2',
          "1/2 1/2 1'/2 1/2 1/1 1/1 5/2 3/2 2/2"
        ]
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: barre chords',
        note: 'Let the chords ring and change on the bar line.',
        g: {
          '0|maj': [g('x 5 7 7 7 5', A_MAJ, 'maj'), g('10 12 12 11 10 10', E_MAJ, 'maj')],
          '10|maj': [g('x 3 5 5 5 3', A_MAJ, 'maj'), g('8 10 10 9 8 8', E_MAJ, 'maj')],
          '5|maj': [g('3 5 5 4 3 3', E_MAJ, 'maj'), g('x 10 12 12 12 10', A_MAJ, 'maj')]
        },
        k: { '0|maj': k([50], [57, 62, 66], 'maj'), '10|maj': k([48], [55, 60, 64], 'maj'), '5|maj': k([43], [55, 59, 62], 'maj') },
        gc: 'X...x.x...x.x.x.',
        kc: 'X...............',
        ring: [1, 4]
      },
      {
        id: 'shell',
        name: 'Power chords: root and 5th',
        note: 'Muted eighths on the low strings, all downstrokes. No 3rd: the keys and the lead have it.',
        g: {
          '0|maj': [g('x 5 7 7 x x', 'x 1 3 4 x x', '5'), g('10 12 12 x x x', '1 3 4 x x x', '5')],
          '10|maj': [g('x 3 5 5 x x', 'x 1 3 4 x x', '5'), g('8 10 10 x x x', '1 3 4 x x x', '5')],
          '5|maj': [g('3 5 5 x x x', '1 3 4 x x x', '5'), g('x 10 12 12 x x', 'x 1 3 4 x x', '5')]
        },
        k: { '0|maj': k([], [62, 66, 69], 'maj'), '10|maj': k([], [60, 64, 67], 'maj'), '5|maj': k([], [59, 62, 67], 'maj') },
        gc: 'X.x.x.x.X.x.x.x.',
        kc: 'X.......x.......',
        ring: [0.45, 2],
        down: true
      },
      {
        id: 'colour',
        name: 'Colour: small triads, and the 9th on the keys',
        note: 'Three strings each, high on the neck, out of the bass player’s way.',
        g: {
          '0|maj': [g('x x 7 7 7 x', 'x x 1 1 1 x', 'maj'), g('x x x 7 7 5', 'x x x 3 4 1', 'maj')],
          '10|maj': [g('x x 5 5 5 x', 'x x 1 1 1 x', 'maj'), g('x x x 5 5 3', 'x x x 3 4 1', 'maj')],
          '5|maj': [g('x x 5 4 3 x', 'x x 3 2 1 x', 'maj'), g('x x x 12 12 10', 'x x x 3 4 1', 'maj')]
        },
        k: {
          '0|maj': k([50], [57, 64, 66], 'add9'),
          '10|maj': k([48], [55, 62, 64], 'add9'),
          '5|maj': k([43], [57, 59, 62], 'add9')
        },
        gc: 'X.....x.x.....x.',
        kc: 'X.....x...x.....',
        ring: [1.5, 1.5]
      }
    ],
    arps: [
      { id: 'triad', name: 'Triads, one position', note: 'All three arpeggios under one hand.', kind: 'triad', lo: 4 },
      {
        id: 'move',
        name: 'Triads, moving with the chords',
        note: 'Each arpeggio from its own root on the lowest string.',
        kind: 'triad',
        lo: 4,
        move: true
      }
    ]
  },
  blues: {
    reg: {},
    bass: [
      {
        id: 'simple',
        name: 'Simple: the box in quarters',
        note: 'Root, 3rd, 5th, 6th: the same shape from the root of every chord.',
        swing: true,
        bars: [...rep(BOX_UP, 11), '1/4 3/4 5/4 3/4']
      },
      {
        id: 'std',
        name: 'Standard: walking',
        note: 'Quarters that walk up the chord and back, with a step into each new root.',
        swing: true,
        bars: [
          BOX_UP,
          BOX_DOWN,
          BOX_UP,
          "1'/4 b7/4 6/4 5/4",
          BOX_UP,
          BOX_DOWN,
          BOX_UP,
          "1'/4 b7/4 5/4 </4",
          '1/4 3/4 1/4 >/4',
          BOX_UP,
          "1'/4 b7/4 6/4 >/4",
          '1/4 2/4 3/4 5,/4'
        ]
      },
      {
        id: 'busy',
        name: 'Busy: the shuffle box in eighths',
        note: 'Every note of the box twice, long then short.',
        swing: true,
        bars: [
          BOX_UP8,
          BOX_DOWN8,
          BOX_UP8,
          BOX_DOWN8,
          BOX_UP8,
          BOX_DOWN8,
          BOX_UP8,
          BOX_DOWN8,
          BOX_UP8,
          BOX_UP8,
          BOX_UP8,
          '1/2 1/2 3/2 3/2 5/2 5/2 3/2 3/2'
        ]
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: barre 7th chords',
        note: 'Four to the bar, short.',
        g: {
          '0|7': [g('5 7 5 6 5 5', E_7, '7'), g('x 12 14 12 14 12', A_7, '7')],
          '5|7': [g('x 5 7 5 7 5', A_7, '7'), g('10 12 10 11 10 10', E_7, '7')],
          '7|7': [g('x 7 9 7 9 7', A_7, '7'), g('0 2 0 1 0 0', E_7, '7')]
        },
        k: { '0|7': k([45], [55, 61, 64], '7'), '5|7': k([50], [57, 60, 66], '7'), '7|7': k([52], [56, 62, 64], '7') },
        gc: 'X...x...X...x...',
        kc: 'X.....x.........',
        ring: [0.8, 1],
        swing: true
      },
      {
        id: 'shell',
        name: 'Shell: root, 3rd and 7th',
        note: 'Three notes each; on the keys, the 3rd and 7th alone in the left hand.',
        g: {
          '0|7': [g('5 x 5 6 x x', '1 x 2 3 x x', '7'), g('x 12 11 12 x x', 'x 2 1 3 x x', '7')],
          '5|7': [g('x 5 4 5 x x', 'x 2 1 3 x x', '7'), g('10 x 10 11 x x', '1 x 2 3 x x', '7')],
          '7|7': [g('x 7 6 7 x x', 'x 2 1 3 x x', '7'), g('12 x 12 13 x x', '1 x 2 3 x x', '7')]
        },
        k: { '0|7': k([55, 61], [], '7'), '5|7': k([54, 60], [], '7'), '7|7': k([56, 62], [], '7') },
        gc: 'X.....x.........',
        kc: '..x...x...x...x.',
        ring: [0.9, 0.3],
        swing: true
      },
      {
        id: 'colour',
        name: 'Colour: 13th and 9th chords',
        note: 'A 13th on the I chord, 9ths on the IV and the V.',
        g: {
          '0|7': [g('5 x 5 6 7 x', '1 x 2 3 4 x', '13'), g('x 12 11 12 12 x', 'x 2 1 3 3 x', '9')],
          '5|7': [g('x 5 4 5 5 x', 'x 2 1 3 3 x', '9'), g('10 x 10 11 12 x', '1 x 2 3 4 x', '13')],
          '7|7': [g('x 7 6 7 7 x', 'x 2 1 3 3 x', '9'), g('12 x 12 13 14 x', '1 x 2 3 4 x', '13')]
        },
        k: { '0|7': k([55, 61], [66, 71], '13'), '5|7': k([54, 60], [64, 69], '9'), '7|7': k([56, 62], [66, 71], '9') },
        gc: '..x...x.....x...',
        kc: 'X.....x.....x...',
        ring: [0.5, 0.6],
        swing: true
      }
    ],
    arps: [
      { id: 'seventh', name: 'Seventh chords, one position', note: 'All three arpeggios under one hand.', kind: 'seventh', lo: 4 },
      { id: 'triad', name: 'Triads, one position', note: 'Root, 3rd and 5th of each chord.', kind: 'triad', lo: 4 }
    ]
  },
  desc: {
    reg: { 10: -2, 8: -4, 7: -5 },
    bass: [
      {
        id: 'simple',
        name: 'Simple: the roots, walking down',
        note: 'The line is the song. In the last bar the 3rd of the chord pulls back up to the top.',
        bars: ['1/6 1/2 1/8', '1/6 1/2 1/8', '1/6 1/2 1/8', '1/6 1/2 1/4 3/4']
      },
      {
        id: 'std',
        name: 'Standard: root and fifth',
        note: 'A quarter, two eighths, the fifth, two eighths.',
        bars: [...rep('1/4 1/2 1/2 5/4 1/2 1/2', 3), '1/4 1/2 1/2 5/4 3/2 3/2']
      },
      {
        id: 'busy',
        name: 'Busy: eighths with octaves',
        note: 'Eighths all the way, with a step into the next root.',
        bars: [
          "1/2 1/2 1'/2 1/2 5/2 1/2 5,/2 b6,/2",
          "1/2 1/2 1'/2 1/2 5/2 1/2 1/2 6,/2",
          "1/2 1/2 1'/2 1/2 5/2 5/2 1/2 1/2",
          "1/2 1/2 1'/2 1/2 5/2 5/2 3/2 3/2"
        ]
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: barre chords',
        note: 'One strum pattern, four chords, a bar each.',
        g: {
          '0|min': [g('5 7 7 5 5 5', E_MIN, 'min'), g('x 12 14 14 13 12', A_MIN, 'min')],
          '10|maj': [g('3 5 5 4 3 3', E_MAJ, 'maj'), g('x 10 12 12 12 10', A_MAJ, 'maj')],
          '8|maj': [g('1 3 3 2 1 1', E_MAJ, 'maj'), g('x 8 10 10 10 8', A_MAJ, 'maj')],
          '7|maj': [g('0 2 2 1 0 0', E_MAJ, 'maj'), g('x 7 9 9 9 7', A_MAJ, 'maj')]
        },
        k: {
          '0|min': k([45], [60, 64, 69], 'min'),
          '10|maj': k([43], [59, 62, 67], 'maj'),
          '8|maj': k([41], [57, 60, 65], 'maj'),
          '7|maj': k([40], [56, 59, 64], 'maj')
        },
        gc: 'X...x.x...x.x.x.',
        kc: 'X.......x.......',
        ring: [1, 2]
      },
      {
        id: 'shell',
        name: 'Power chords: root and 5th',
        note: 'Eighths, all downstrokes. One shape that walks down the neck.',
        g: {
          '0|min': [g('5 7 7 x x x', '1 3 4 x x x', '5'), g('x 12 14 14 x x', 'x 1 3 4 x x', '5')],
          '10|maj': [g('3 5 5 x x x', '1 3 4 x x x', '5'), g('x 10 12 12 x x', 'x 1 3 4 x x', '5')],
          '8|maj': [g('1 3 3 x x x', '1 3 4 x x x', '5'), g('x 8 10 10 x x', 'x 1 3 4 x x', '5')],
          '7|maj': [g('0 2 2 x x x', '1 3 4 x x x', '5'), g('x 7 9 9 x x', 'x 1 3 4 x x', '5')]
        },
        k: {
          '0|min': k([], [57, 60, 64], 'min'),
          '10|maj': k([], [55, 59, 62], 'maj'),
          '8|maj': k([], [53, 57, 60], 'maj'),
          '7|maj': k([], [52, 56, 59], 'maj')
        },
        gc: 'X.x.x.x.X.x.x.x.',
        kc: 'X...x...x...x...',
        ring: [0.45, 0.9],
        down: true
      },
      {
        id: 'colour',
        name: 'Colour: small triads, and sevenths on the keys',
        note: 'Three high strings, stepping down a chord at a time.',
        g: {
          '0|min': [g('x x x 5 5 5', 'x x x 1 1 1', 'min'), g('x x 7 5 5 x', 'x x 3 1 1 x', 'min')],
          '10|maj': [g('x x x 4 3 3', 'x x x 2 1 1', 'maj'), g('x x x 12 12 10', 'x x x 3 4 1', 'maj')],
          '8|maj': [g('x x x 2 1 1', 'x x x 2 1 1', 'maj'), g('x x x 10 10 8', 'x x x 3 4 1', 'maj')],
          '7|maj': [g('x x x 1 0 0', 'x x x 2 1 1', 'maj'), g('x x x 9 9 7', 'x x x 3 4 1', 'maj')]
        },
        k: {
          '0|min': k([45], [55, 60, 64], 'm7'),
          '10|maj': k([43], [55, 59, 62], 'maj'),
          '8|maj': k([41], [57, 60, 64], 'maj7'),
          '7|maj': k([40], [56, 59, 62], '7')
        },
        gc: 'x...x...x...x...',
        kc: 'X.....x...x.....',
        ring: [1, 1.5]
      }
    ],
    arps: [
      { id: 'triad', name: 'Triads, one position', note: 'All four arpeggios under one hand.', kind: 'triad', lo: 4 },
      {
        id: 'move',
        name: 'Triads, moving with the chords',
        note: 'Each arpeggio from its own root on the lowest string.',
        kind: 'triad',
        lo: 4,
        move: true
      }
    ]
  },
  modal: {
    reg: {},
    bass: [
      {
        id: 'simple',
        name: 'Simple: a pedal on root and fifth',
        note: 'Two bars that do not change for the whole section. Up a fret for the bridge.',
        swing: true,
        bars: ['1/6 1/2 5/8', '1/6 1/2 b7/4 5/4']
      },
      {
        id: 'std',
        name: 'Standard: a two-bar ostinato',
        note: 'A riff on the root, 5th and ♭7th. The 4th leans into the 5th at the end.',
        swing: true,
        bars: ["1/4 r/2 5/2 b7/4 1'/4", "1'/4 b7/2 5/2 r/2 4/2 5/4"]
      },
      {
        id: 'busy',
        name: 'Busy: walking the Dorian scale',
        note: 'Quarters for eight bars, the root on beat 1 of every other bar, and a signpost in bar 8.',
        swing: true,
        bars: [
          '1/4 2/4 b3/4 4/4',
          '5/4 6/4 b7/4 7/4',
          "1'/4 b7/4 5/4 4/4",
          'b3/4 2/4 1/4 2/4',
          '1/4 b3/4 5/4 b7/4',
          "1'/4 6/4 b7/4 5/4",
          '5/4 4/4 b3/4 2/4',
          '1/4 5/4 b3/4 >/4'
        ]
      }
    ],
    chords: [
      {
        id: 'basic',
        name: 'Basic: barre minor 7th',
        note: 'Four to the bar, short and quiet. Up a fret for the bridge.',
        g: { '0|m7': DM7_BASIC, '1|m7': DM7_BASIC.map(s => gUp(s, 1)) },
        k: { '0|m7': DM7_K1, '1|m7': kUp(DM7_K1, 1) },
        gc: 'x...x...x...x...',
        kc: 'X.....x.........',
        ring: [0.35, 0.8],
        swing: true
      },
      {
        id: 'shell',
        name: 'Shell: root, 3rd and 7th',
        note: 'Three notes, on 1 and on the “and” of 2.',
        g: { '0|m7': DM7_SHELL, '1|m7': DM7_SHELL.map(s => gUp(s, 1)) },
        k: { '0|m7': DM7_K2, '1|m7': kUp(DM7_K2, 1) },
        gc: 'X.....x.........',
        kc: '......x.....x...',
        ring: [0.6, 0.5],
        swing: true
      },
      {
        id: 'colour',
        name: 'Colour: stacked fourths',
        note: 'Fourths with a 3rd on top. Two short chords, then a bar of nothing.',
        g: { '0|m7': DM7_FOURTHS, '1|m7': DM7_FOURTHS.map(s => gUp(s, 1)) },
        k: { '0|m7': DM7_K3, '1|m7': kUp(DM7_K3, 1) },
        gc: 'X.....x.........................',
        kc: 'X.....x.........................',
        ring: [0.7, 0.8],
        swing: true
      }
    ],
    arps: [
      {
        id: 'seventh',
        name: 'Seventh chords, one position',
        note: 'The bridge is the same shape one fret higher.',
        kind: 'seventh',
        lo: 4
      },
      { id: 'triad', name: 'Triads, one position', note: 'Root, ♭3rd and 5th.', kind: 'triad', lo: 4 }
    ]
  }
};
/** What a form starts with when it is loaded, and what any other progression starts with. */
export const formDefaults = (f: JamForm | null): { bass: string; chords: string; arps: string } =>
  f && PARTS[f.id] ? { bass: 'std', chords: 'basic', arps: PARTS[f.id].arps[0].id } : { bass: '', chords: 'gen', arps: 'gen' };

/* ---------------- Reading a written bar ---------------- */
/** One note of a written bar: where it starts and how long it lasts, in sixteenths, and its token. */
interface Tok {
  t: number;
  d: number;
  n: string;
}
/** A written bar as its notes (rests left out). */
export function parseBar(bar: string): Tok[] {
  const out: Tok[] = [];
  let t = 0;
  bar
    .trim()
    .split(/\s+/)
    .forEach(x => {
      const [n, d] = x.split('/');
      if (n !== 'r') out.push({ t, d: +d, n });
      t += +d;
    });
  return out;
}
/** How many sixteenths a written bar adds up to (16 when it is whole). */
export const barLength = (bar: string): number =>
  bar
    .trim()
    .split(/\s+/)
    .reduce((s, x) => s + +x.split('/')[1], 0);
/** A token's semitones above its chord's root: "b7" 10, "1'" 12, "5," −5. */
const tokSemis = (n: string): number => {
  const up = (n.match(/'/g) || []).length,
    down = (n.match(/,/g) || []).length;
  return T.semi(n.replace(/[',]/g, '')) + 12 * (up - down);
};
/** A beat position with the swing in it: the second half of a beat starts two thirds of the way through. */
export const swung = (x: number, swing: boolean): number => {
  if (!swing) return x;
  const b = Math.floor(x + 1e-9),
    r = x - b;
  return b + (r < 0.5 ? (r * 4) / 3 : 2 / 3 + ((r - 0.5) * 2) / 3);
};

/* ---------------- Bass lines ---------------- */
/** One note of a bass line: the chord of the progression it falls under and when, in beats from that chord's start;
 *  its pitch as the band plays it; and for writing it down, its bar of the form and its place and length in sixteenths. */
export interface LineNote {
  ci: number;
  at: number;
  len: number;
  m: Midi;
  bar: number;
  t: number;
  d: number;
}
/** The lowest note of the band's bass (a four-string in standard tuning). */
export const BAND_LOW = 28;
/** Which chord of the progression each bar starts in, and the beat that chord starts on. */
function barChords(items: { b: number }[]): { ci: number; start: number }[] {
  const out: { ci: number; start: number }[] = [];
  let acc = 0;
  items.forEach((it, ci) => {
    for (let b = acc; b < acc + it.b - 1e-6; b += 4) if (Math.abs(b % 4) < 1e-6) out[Math.round(b / 4)] = { ci, start: acc };
    acc += it.b;
  });
  for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = out[i - 1] || { ci: 0, start: 0 };
  return out;
}
/** A written line in the key of the progression, as the band plays it: as low as a four-string bass allows. */
export function presetLine(P: ProgState, f: JamForm, pre: BassPreset): LineNote[] {
  const reg = PARTS[f.id].reg,
    rootOff = (semi: number): number => (reg[semi] != null ? reg[semi] : semi),
    bars = barChords(P.items),
    raw: (Omit<LineNote, 'm'> & { off: number })[] = [];
  bars.forEach((bc, bar) => {
    const it = P.items[bc.ci],
      nx = P.items[bars[(bar + 1) % bars.length].ci],
      beat0 = bar * 4 - bc.start;
    parseBar(pre.bars[bar % pre.bars.length]).forEach(x => {
      const off = x.n === '<' ? rootOff(nx.semi) - 1 : x.n === '>' ? rootOff(nx.semi) + 1 : rootOff(it.semi) + tokSemis(x.n),
        a = swung(x.t / 4, !!pre.swing),
        e = swung((x.t + x.d) / 4, !!pre.swing);
      raw.push({ ci: bc.ci, at: beat0 + a, len: (e - a) * 0.92, bar, t: x.t, d: x.d, off });
    });
  });
  const min = Math.min(...raw.map(x => x.off));
  let base = T.pc(P.key);
  while (base + min < BAND_LOW) base += 12;
  return raw.map(({ off, ...x }) => ({ ...x, m: base + off }));
}
const DURS = [16, 12, 8, 6, 4, 3, 2, 1];
/** One of the band's bass styles written out over the progression, the same way. */
export function styleLine(P: ProgState, style: string, groove?: Groove | null): LineNote[] {
  const out: LineNote[] = [],
    Q = { ...P, bass: style === 'off' ? 'rootfifth' : style };
  let acc = 0;
  P.items.forEach((it, ci) => {
    const ev = PG.bassEvents(Q, it, P.items[(ci + 1) % P.items.length], it.b, { start: acc, groove });
    ev.forEach((e, j) => {
      const abs = acc + e.at,
        bar = Math.floor(abs / 4 + 1e-6),
        t = Math.round((abs - bar * 4) * 4),
        nextT = j + 1 < ev.length ? Math.round((acc + ev[j + 1].at - bar * 4) * 4) : Math.round((acc + it.b - bar * 4) * 4),
        room = Math.max(1, Math.min(16 - t, nextT - t)),
        want = Math.max(1, Math.round(e.len * 4 + 0.3));
      out.push({ ci, at: e.at, len: e.len, m: e.m, bar, t, d: DURS.find(d => d <= room && d <= want) || 1 });
    });
    acc += it.b;
  });
  return out;
}
/** The bass line chosen for the jam: a written one while the form is in play and has it, otherwise the band's style
 *  (root and fifth when the band's bass is off). generated: it was worked out from a rule, not written for the form. */
export interface BassChoice {
  line: LineNote[];
  name: string;
  note: string;
  swing: boolean;
  generated: boolean;
}
export function bassChoice(S: AppState, preset = true): BassChoice {
  const f = formOf(S),
    pre = preset && f && PARTS[f.id] ? PARTS[f.id].bass.find(b => b.id === S.jam.parts.bass) : null;
  if (f && pre) return { line: presetLine(S.prog, f, pre), name: pre.name, note: pre.note, swing: !!pre.swing, generated: false };
  const style = S.prog.bass === 'off' ? 'rootfifth' : S.prog.bass;
  return {
    line: styleLine(S.prog, style, S.groove),
    name: (BASSLINES.find(b => b[0] === style) || ['', style])[1],
    note: 'Worked out from the band’s bass style.',
    swing: false,
    generated: true
  };
}
/** How many octaves up a line has to go to sit between two notes (null when it cannot). */
export function octaveFit(ms: Midi[], lo: Midi, hi: Midi): number | null {
  if (!ms.length) return 0;
  const min = Math.min(...ms),
    max = Math.max(...ms),
    kk = Math.max(0, Math.ceil((lo - min) / 12));
  return max + 12 * kk <= hi ? kk : null;
}
/** A note of a line on a neck: string, fret, and the finger that stops it (0 for an open string). */
export interface Fingered {
  s: number;
  f: number;
  fg: number;
}
/** Where to play each note of a line and with which finger: the hand keeps to four frets, one finger to a fret, and
 *  moves as little and as seldom as the line allows. Null when a note is not on the neck. */
export function layLine(ms: Midi[], tun: Midi[], frets: number): Fingered[] | null {
  interface St {
    s: number;
    f: number;
    lo: number;
    cost: number;
    prev: St | null;
  }
  let layer: St[] = [];
  for (let i = 0; i < ms.length; i++) {
    const next: St[] = [];
    tun.forEach((o, s) => {
      const f = ms[i] - o;
      if (f < 0 || f > frets) return;
      // an open string leaves the hand where it is; a fretted note is under one of four fingers
      const los = f === 0 ? (layer.length ? [...new Set(layer.map(x => x.lo))] : [1]) : [f - 3, f - 2, f - 1, f].filter(x => x >= 1);
      los.forEach(lo => {
        // (an open string belongs to the first position: higher up, the same note is under a finger)
        const own = lo * 0.08 + (f === 0 && lo > 1 ? (lo > 3 ? 2 : 0.6) : 0) + (f === lo + 3 ? 0.05 : 0);
        if (!layer.length) return void next.push({ s, f, lo, cost: own, prev: null });
        let best: St | null = null,
          bc = Infinity;
        for (const p of layer) {
          const c =
            p.cost + Math.abs(lo - p.lo) * 2.2 + Math.abs(s - p.s) * 0.25 + (ms[i] === ms[i - 1] && (p.s !== s || p.f !== f) ? 4 : 0);
          if (c < bc) {
            bc = c;
            best = p;
          }
        }
        next.push({ s, f, lo, cost: bc + own, prev: best });
      });
    });
    if (!next.length) return null;
    layer = next;
  }
  if (!layer.length) return [];
  let cur: St | null = layer.reduce((a, b) => (b.cost < a.cost ? b : a));
  const out: Fingered[] = [];
  while (cur) {
    out.unshift({ s: cur.s, f: cur.f, fg: cur.f === 0 ? 0 : cur.f - cur.lo + 1 });
    cur = cur.prev;
  }
  return out;
}
/** The instrument a part is laid out on: its strings (none on the keyboard) and how far up it goes. */
export interface Board {
  inst: 'guitar' | 'bass' | 'keys';
  tun: Midi[];
  frets: number;
}
export const boardOf = (S: AppState): Board => ({ inst: S.inst, tun: S.inst === 'keys' ? [] : SH.tuningOf(S).midi, frets: S.frets });
/** The lowest and highest key the keyboard draws. */
export const KEYS_LO = 36,
  KEYS_HI = 83;
/** A bass line laid out on the instrument on show. */
export interface BassLaid extends BassChoice {
  /** semitones the line was moved up to fit the instrument */
  up: number;
  /** where each note is played on a neck (empty on the keyboard) */
  cells: Fingered[];
  /** the written line did not fit this instrument: the generated one is shown in its place */
  misfit: boolean;
}
/** The chosen bass line on the instrument on show; when the written one does not fit it, the generated one. */
export function bassLaid(S: AppState, B: Board = boardOf(S)): BassLaid | null {
  const lay = (c: BassChoice): BassLaid | null => {
    const ms = c.line.map(x => x.m),
      lo = B.inst === 'keys' ? KEYS_LO : Math.min(...B.tun),
      hi = B.inst === 'keys' ? KEYS_HI : Math.max(...B.tun) + B.frets,
      oct = octaveFit(ms, lo, hi);
    if (oct == null || !ms.length) return null;
    const cells =
      B.inst === 'keys'
        ? []
        : layLine(
            ms.map(m => m + 12 * oct),
            B.tun,
            B.frets
          );
    return cells ? { ...c, up: 12 * oct, cells, misfit: false } : null;
  };
  const first = bassChoice(S),
    a = lay(first);
  if (a || first.generated) return a;
  const b = lay(bassChoice(S, false));
  return b ? { ...b, misfit: true } : null;
}

/* ---------------- Chords: voicings and the comping rhythm ---------------- */
/** A chord of the progression by where it sits in the key and what it is: the name its voicings are kept under. */
export const chordKey = (it: { semi: number; q: string }): string => it.semi + '|' + it.q;
/** The different chords of a progression in the order they first come, each with the first place it comes at. */
export function chordList(P: ProgState): { key: string; i: number; semi: number; q: string }[] {
  const out: { key: string; i: number; semi: number; q: string }[] = [];
  P.items.forEach((it, i) => {
    if (!out.some(x => x.key === chordKey(it))) out.push({ key: chordKey(it), i, semi: it.semi, q: it.q });
  });
  return out;
}
/** A chord as it is played: on a neck its frets (−1: not played) and fingers; on the keys the notes of each hand;
 *  either way its pitches low to high, its root, and the chord it spells. */
export interface Voiced {
  frets: number[];
  fingers: (number | null)[];
  lh: Midi[];
  rh: Midi[];
  midi: Midi[];
  root: PitchClass;
  q: string;
}
const STD = [40, 45, 50, 55, 59, 64];
/** How many semitones a guitar tuning sits above standard, when its strings are the same distances apart (null otherwise). */
export const stdOffset = (tun: Midi[]): number | null =>
  tun.length === 6 && tun.every((m, i) => m - tun[0] === STD[i] - STD[0]) ? tun[0] - STD[0] : null;
const nums = (s: string): number[] => s.split(' ').map(x => (x === 'x' ? -1 : +x));
const centre = (fr: number[]): number => {
  const p = fr.filter(x => x >= 0);
  return p.reduce((x, y) => x + y, 0) / Math.max(1, p.length);
};
const onNeck = (fr: number[], fingers: (number | null)[], tun: Midi[], root: PitchClass, q: string): Voiced => ({
  frets: fr,
  fingers,
  lh: [],
  rh: [],
  midi: fr.map((x, si) => (x < 0 ? -1 : tun[si] + x)).filter(m => m >= 0),
  root,
  q
});
/** The written guitar voicings of a preset in a key (kpc; home: the key they are written in): the whole set moved
 *  along the neck together, each chord in the written place that keeps the hand nearest. A string may be open only
 *  where the first finger was. Null when they cannot all be played on this neck. */
export function placeGuitar(
  pre: ChordPreset,
  keys: string[],
  kpc: PitchClass,
  home: PitchClass,
  tun: Midi[],
  frets: number
): Map<string, Voiced> | null {
  const d = stdOffset(tun);
  if (d == null || keys.some(kk => !pre.g[kk])) return null;
  interface Alt {
    fr: number[];
    fg: number[];
    q: string;
    ai: number;
  }
  const s0 = mod(kpc - home - d);
  let best: Alt[] | null = null,
    bestCost = Infinity;
  for (const s of [s0 - 12, s0, s0 + 12]) {
    const alts = keys.map(kk =>
      pre.g[kk]
        .map((a, ai): Alt => ({ fr: nums(a.fr).map(x => (x < 0 ? -1 : x + s < 0 ? -9 : x + s)), fg: nums(a.fg), q: a.q, ai }))
        .filter(a => a.fr.every((x, i) => x === -1 || (x >= 0 && x <= frets && (x > 0 || s === 0 || a.fg[i] === 1))))
    );
    if (alts.some(a => !a.length)) continue;
    const walk = (i: number, pick: Alt[]): void => {
      if (i === alts.length) {
        let cost = 0.25 * Math.max(...pick.flatMap(p => p.fr)) + 0.6 * pick.filter(p => p.ai).length;
        pick.forEach((p, j) => (cost += Math.abs(centre(p.fr) - centre(pick[(j + 1) % pick.length].fr))));
        if (s !== 0 && pick.some(p => p.fr.includes(0))) cost += 1.5;
        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          best = pick.slice();
        }
        return;
      }
      alts[i].forEach(a => walk(i + 1, pick.concat(a)));
    };
    walk(0, []);
  }
  if (!best) return null;
  const pick: Alt[] = best,
    out = new Map<string, Voiced>();
  keys.forEach((kk, i) => {
    const p = pick[i];
    out.set(
      kk,
      onNeck(
        p.fr,
        p.fr.map((x, si) => (x < 0 ? null : x === 0 ? 0 : p.fg[si])),
        tun,
        mod(kpc + +kk.split('|')[0]),
        p.q
      )
    );
  });
  return out;
}
/** The written keyboard voicings of a preset in a key: moved the shorter way, up or down. */
export function placeKeys(pre: ChordPreset, keys: string[], kpc: PitchClass, home: PitchClass): Map<string, Voiced> | null {
  if (keys.some(kk => !pre.k[kk])) return null;
  let s = mod(kpc - home);
  if (s > 6) s -= 12;
  const out = new Map<string, Voiced>();
  keys.forEach(kk => {
    const v = pre.k[kk],
      all = v.lh.concat(v.rh).map(m => m + s),
      // a voicing that would leave the keyboard comes back an octave
      o = Math.min(...all) < KEYS_LO ? 12 : Math.max(...all) > KEYS_HI ? -12 : 0,
      lh = v.lh.map(m => m + s + o),
      rh = v.rh.map(m => m + s + o);
    out.set(kk, {
      frets: [],
      fingers: [],
      lh,
      rh,
      midi: lh.concat(rh).sort((a, b) => a - b),
      root: mod(kpc + +kk.split('|')[0]),
      q: v.q
    });
  });
  return out;
}
/** The 3rd (or what stands in for it), the 7th (or 6th) and the 5th of a chord type, in semitones; null when it has none. */
const shellTones = (q: string): { third: number | null; sev: number | null; fifth: number } => {
  const p = T.CH[q].pcset,
    has = (x: number): boolean => p.includes(x);
  return {
    third: has(4) ? 4 : has(3) ? 3 : has(5) ? 5 : has(2) ? 2 : null,
    sev: has(10) ? 10 : has(11) ? 11 : has(9) ? 9 : null,
    fifth: has(7) ? 7 : has(6) ? 6 : has(8) ? 8 : 7
  };
};
/** A shell voicing worked out for any chord on a guitar tuned like standard: the root on the 6th or 5th string with the
 *  3rd and 7th above it (a chord without a 7th: root, 5th, root and 3rd), where it is nearest the chord before. */
export function shellGuitar(P: ProgState, tun: Midi[], frets: number): Map<string, Voiced> | null {
  if (stdOffset(tun) == null) return null;
  const out = new Map<string, Voiced>(),
    kpc = T.pc(P.key);
  let prev: number | null = null;
  for (const c of chordList(P)) {
    const pc = mod(kpc + c.semi),
      { third, sev, fifth } = shellTones(c.q),
      cands: number[][] = [];
    [0, 1].forEach(rs => {
      const r0 = mod(pc - tun[rs]);
      [r0, r0 + 12].forEach(R => {
        let fr: number[];
        if (sev != null && third != null)
          fr = rs === 0 ? [R, -1, R + sev - 10, R + third - 3, -1, -1] : [-1, R, R + third - 5, R + sev - 10, -1, -1];
        else if (rs === 0) fr = [R, R + fifth - 5, R + 2, third == null ? -1 : R + third - 3, -1, -1];
        else fr = [-1, R, R + fifth - 5, R + 2, third == null ? -1 : R + third - 2, -1];
        const fretted = fr.filter(x => x > 0);
        if (fr.every(x => x === -1 || (x >= 1 && x <= frets)) && Math.max(...fretted) - Math.min(...fretted) <= 3 && T.finger(fr))
          cands.push(fr);
      });
    });
    if (!cands.length) return null;
    const want: number = prev == null ? 5 : prev,
      fr = cands.sort((a, b) => Math.abs(centre(a) - want) - Math.abs(centre(b) - want))[0],
      fg = T.finger(fr);
    prev = centre(fr);
    out.set(c.key, onNeck(fr, fg ? fg.fingers : fr.map(() => null), tun, pc, c.q));
  }
  return out;
}
/** A shell voicing for any chord on the keys: the root in the left hand, the 3rd and 7th (or the 3rd and 5th) in the right. */
export function shellKeys(P: ProgState): Map<string, Voiced> {
  const out = new Map<string, Voiced>(),
    kpc = T.pc(P.key);
  chordList(P).forEach(c => {
    const pc = mod(kpc + c.semi),
      { third, sev, fifth } = shellTones(c.q),
      lh = [36 + pc + (pc < 4 ? 12 : 0)],
      up = [third == null ? fifth : third, sev == null ? (third == null ? 12 : fifth) : sev].map(x => {
        let m = 48 + pc + x;
        while (m < 54) m += 12;
        while (m > 66) m -= 12;
        return m;
      }),
      rh = [...new Set(up)].sort((a, b) => a - b);
    out.set(c.key, { frets: [], fingers: [], lh, rh, midi: lh.concat(rh), root: pc, q: c.q });
  });
  return out;
}
/** A comping rhythm: for each sixteenth 0 a rest, 1 a hit, 2 an accent; and whether a guitar's stroke there is an upstroke. */
export interface Comp {
  steps: number[];
  ups: boolean[];
}
/** A written rhythm ("X..x..x...x.x...") as a comping rhythm. Strokes go down and up by sixteenths when the rhythm has
 *  hits between the eighths, otherwise down on the beat and up off it. */
export function compOf(pat: string, down = false): Comp {
  const steps = [...pat].map(c => (c === 'X' ? 2 : c === 'x' ? 1 : 0)),
    fine = steps.some((v, i) => v && i % 2 === 1);
  return { steps, ups: steps.map((v, i) => !!v && !down && (fine ? i % 2 === 1 : i % 4 === 2)) };
}
/** One hit of a comping rhythm: k is its place in the rhythm. */
export type CompHit = CompEvent & { k: number };
/** The hits of a comping rhythm over a chord that starts `start` beats into the form and lasts `beats`. */
export function compHits(c: Comp, start: number, beats: number, o: { swing: boolean; ring: number; strum: boolean }): CompHit[] {
  const n = Math.round(beats * 4),
    s0 = Math.round(start * 4),
    L = c.steps.length,
    ev: CompHit[] = [];
  for (let i = 0; i < n; i++) {
    const kk = (s0 + i) % L,
      v = c.steps[kk];
    if (!v) continue;
    let j = i + 1;
    while (j < n && !c.steps[(s0 + j) % L]) j++;
    const at = swung(start + i / 4, o.swing) - start,
      end = swung(start + j / 4, o.swing) - start,
      e: CompHit = { at, len: Math.min(end - at, o.ring), vel: v === 2 ? 0.66 : 0.48, k: kk };
    if (o.strum && c.ups[kk]) e.up = true;
    if (e.len > 1e-6) ev.push(e);
  }
  return ev;
}
/** The chords chosen for the jam, for one chair: every different chord voiced, and the rhythm to play them in. */
export interface ChordChoice {
  name: string;
  note: string;
  generated: boolean;
  /** the written voicings did not fit this instrument: generated ones are shown in their place */
  misfit: boolean;
  voiced: Map<string, Voiced>;
  comp: Comp;
  ring: number;
  swing: boolean;
}
/** The band's own guitar: standard tuning, seventeen frets. */
export const BAND_GUITAR: Board = { inst: 'guitar', tun: STD, frets: 17 };
const BAND_KEYS: Board = { inst: 'keys', tun: [], frets: 0 };
const ctxOf = (S: AppState): PG.ProgCtx => ({
  prog: S.prog,
  inst: S.inst,
  tuning: SH.tuningOf(S),
  guitarTuning: S.tun.guitar,
  frets: S.frets,
  groove: S.groove
});
/** The chords for the instrument given (a guitar or the keys; a bass gets the app's own shapes for it): the written
 *  voicings and rhythm of the preset chosen while its form is in play, otherwise shells worked out from the chords,
 *  in the rhythm of the band's comping style. screen: the board is the instrument on show. */
export function chordChoice(S: AppState, B: Board, screen = false): ChordChoice | null {
  const P = S.prog,
    f = formOf(S),
    part = B.inst === 'keys' ? 'keys' : 'guitar',
    pre = f && PARTS[f.id] ? PARTS[f.id].chords.find(c => c.id === S.jam.parts.chords) : null,
    list = chordList(P),
    keys = list.map(c => c.key),
    kpc = T.pc(P.key);
  if (!list.length) return null;
  let voiced: Map<string, Voiced> | null = null;
  if (f && pre)
    voiced =
      B.inst === 'keys'
        ? placeKeys(pre, keys, kpc, T.pc(f.key))
        : B.inst === 'guitar'
          ? placeGuitar(pre, keys, kpc, T.pc(f.key), B.tun, B.frets)
          : null;
  const written = !!voiced;
  if (!voiced) voiced = B.inst === 'keys' ? shellKeys(P) : B.inst === 'guitar' ? shellGuitar(P, B.tun, B.frets) : null;
  if (!voiced && screen) {
    // a bass, or a guitar in a tuning the shapes were not written for: the shapes the app finds for it
    const pv = PG.progVoicings(ctxOf(S)),
      found = new Map<string, Voiced>();
    for (const c of list) {
      const v = pv[c.i];
      if (!v || !('frets' in v)) return null;
      found.set(c.key, onNeck(v.frets, v.fingers, B.tun, mod(kpc + c.semi), c.q));
    }
    voiced = found;
  }
  if (!voiced) return null;
  const style = P.parts[part].comp,
    own = COMPS.find(c => c[0] === style),
    sp = styleToPattern(style === 'custom' || !own ? 'quarters' : style, 4),
    comp: Comp = pre
      ? compOf(part === 'keys' ? pre.kc : pre.gc, !!pre.down)
      : { steps: sp.map(v => level(v)), ups: sp.map((v, i) => isUp(v, i)) };
  return {
    name: written && pre ? pre.name : 'Shell voicings',
    note:
      written && pre ? pre.note : 'Worked out from the chords: the root with the 3rd and 7th (a chord without a 7th: root, 5th and 3rd).',
    generated: !written,
    misfit: !!pre && !written,
    voiced,
    comp,
    ring: pre ? pre.ring[part === 'keys' ? 1 : 0] : 4,
    swing: !!pre && !!pre.swing
  };
}

/* ---------------- Arpeggios ---------------- */
/** The chord an arpeggio spells for a chord of the progression: its seventh chord (a 9th or 13th loses what is above
 *  the 7th), or its triad. */
export function arpQ(q: string, kind: 'seventh' | 'triad'): string {
  const p = T.CH[q].pcset,
    fits = (id: string): boolean => T.CH[id].pcset.every(x => p.includes(x));
  const sevs = ['maj7', '7', 'm7', 'm7b5', 'dim7', 'mmaj7', 'aug7', 'maj7s5', '7sus4', '6', 'm6'],
    tris = ['maj', 'min', 'dim', 'aug', 'sus4', 'sus2'];
  if (kind === 'seventh') {
    if (p.length === 4) return q;
    const s = sevs.find(fits);
    if (s) return s;
  }
  if (p.length === 3) return q;
  return tris.find(fits) || q;
}
/** The notes of a chord inside five frets from `lo`, on every string: each pitch once, under the finger its fret
 *  belongs to (the fifth fret is a stretch of the little finger). */
export function arpCells(tun: Midi[], pcs: Set<PitchClass>, lo: number): Fingered[] {
  const by = new Map<Midi, Fingered>(),
    base = Math.max(lo, 1);
  tun.forEach((o, s) => {
    for (let f = lo; f <= lo + 4; f++) {
      const m = o + f;
      if (!pcs.has(mod(m))) continue;
      const had = by.get(m);
      // the same pitch on two strings: the one that needs no stretch
      if (had && had.f <= lo + 3) continue;
      by.set(m, { s, f, fg: f === 0 ? 0 : Math.min(4, Math.max(1, f - base + 1)) });
    }
  });
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
/** One chord's arpeggio as it is shown: the chord it spells, where it sits, and its notes on a neck or on the keys. */
export interface ArpLaid {
  q: string;
  root: PitchClass;
  lo: number;
  cells: Fingered[];
  keys: { m: Midi; fg: number }[];
}
export interface ArpChoice {
  name: string;
  note: string;
  generated: boolean;
  /** every arpeggio sits in the same five frets */
  one: boolean;
  per: Map<string, ArpLaid>;
}
const KEY_FINGERS: Record<number, number[]> = { 1: [1], 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 3, 5], 5: [1, 2, 3, 4, 5] };
/** The arpeggios chosen for the jam on the instrument given: the preset's while its form is in play, otherwise each
 *  chord's own seventh chord or triad in one position at the key note. A position that would leave the neck is taken
 *  an octave lower, or failing that at the nut. */
export function arpChoice(S: AppState, B: Board = boardOf(S)): ArpChoice | null {
  const P = S.prog,
    f = formOf(S),
    list = chordList(P),
    kpc = T.pc(P.key);
  if (!list.length) return null;
  const all = f && PARTS[f.id] ? PARTS[f.id].arps : [],
    pre = S.jam.parts.arps === 'gen' ? null : all.find(a => a.id === S.jam.parts.arps) || all[0] || null,
    kind = pre ? pre.kind : 'seventh',
    fit = (lo: number): number => {
      let x = lo;
      while (x + 4 > B.frets && x - 12 >= 0) x -= 12;
      return x < 0 || x + 4 > B.frets ? 0 : x;
    };
  let one = 0;
  if (B.inst !== 'keys') {
    const low = B.tun[0];
    if (pre && f) {
      const s0 = mod(kpc - T.pc(f.key) - (low - (B.inst === 'bass' ? 28 : 40)));
      one = fit(pre.lo + s0 - 12 >= 0 ? pre.lo + s0 - 12 : pre.lo + s0);
    } else one = fit(Math.max(0, mod(kpc - low) - 1));
  }
  const per = new Map<string, ArpLaid>();
  list.forEach(c => {
    const q = arpQ(c.q, kind),
      root = mod(kpc + c.semi),
      pcs = new Set(T.CH[q].pcset.map(x => mod(root + x)));
    if (B.inst === 'keys') {
      const ms: Midi[] = [];
      if (pre && pre.move) {
        const b = 48 + root;
        for (let m = b; m <= b + 12; m++) if (pcs.has(mod(m))) ms.push(m);
      } else for (let m = 60; m <= 71; m++) if (pcs.has(mod(m))) ms.push(m);
      const fg = KEY_FINGERS[Math.min(5, ms.length)] || [];
      per.set(c.key, { q, root, lo: 0, cells: [], keys: ms.map((m, i) => ({ m, fg: fg[i] || 0 })) });
      return;
    }
    const rf = mod(root - B.tun[0]),
      lo = pre && pre.move ? fit(Math.max(0, rf - 1)) : one;
    per.set(c.key, { q, root, lo, cells: arpCells(B.tun, pcs, lo), keys: [] });
  });
  return {
    name: pre ? pre.name : 'Each chord’s own arpeggio, one position',
    note: pre ? pre.note : 'Worked out from the chords: every arpeggio in the same five frets, at the key note.',
    generated: !pre,
    one: !(pre && pre.move),
    per
  };
}

/* ---------------- What the player is shown ---------------- */
/** Which part the instrument and the box under it show: none ('notes': the page's own picture), the part of the
 *  player's role, or the arpeggios whatever the role. */
export function mode(S: AppState): 'bass' | 'chords' | 'arps' | null {
  if (S.view !== 'jam' || !S.prog.items.length) return null;
  const sh = S.jam.parts.show,
    role = JAM_ROLES.some(r => r[0] === S.jam.role) ? S.jam.role : 'lead';
  if (sh !== 'part' && sh !== 'arps') return null;
  return sh === 'arps' || role === 'lead' ? 'arps' : role === 'bass' ? 'bass' : 'chords';
}
/** The note of the written part that is sounding: the chord it is under, its number in the line (or its place in the
 *  comping rhythm), and its bar of the form. */
export interface NoteNow {
  ci: number;
  k: number;
  bar: number;
}
/** A note or hit of the part on show, for playback to light when it comes: when, in beats from its chord's start. */
export interface GuideEv {
  at: number;
  k: number;
  bar: number;
}
/** The beat each chord starts on. */
const starts = (P: ProgState): number[] => {
  let acc = 0;
  return P.items.map(it => {
    const x = acc;
    acc += it.b;
    return x;
  });
};
/** The notes and hits of the part on show, chord by chord (null when the part has none to follow, or none is on show). */
export function guide(S: AppState): GuideEv[][] | null {
  const m = mode(S),
    P = S.prog;
  if (m === 'bass') {
    const L = bassLaid(S);
    if (!L) return null;
    const out: GuideEv[][] = P.items.map(() => []);
    L.line.forEach((x, kk) => out[x.ci].push({ at: x.at, k: kk, bar: x.bar }));
    return out;
  }
  if (m === 'chords') {
    const C = chordChoice(S, boardOf(S), true);
    if (!C) return null;
    const st = starts(P);
    return P.items.map((it, ci) =>
      compHits(C.comp, st[ci], it.b, { swing: C.swing, ring: C.ring, strum: false }).map(e => ({
        at: e.at,
        k: e.k,
        bar: Math.floor((st[ci] + e.at) / 4 + 1e-6)
      }))
    );
  }
  return null;
}
/** The bar a chord starts in. */
export const barOfChord = (P: ProgState, i: number): number => Math.floor((starts(P)[i] || 0) / 4 + 1e-6);
const degree = (m: Midi, root: PitchClass, q: string): Interval => {
  const rel = mod(m - root);
  return (T.CH[q] ? T.CH[q].iv.find(iv => T.semi(iv) % 12 === rel) : undefined) || T.DEFAULT_IV[rel];
};
const fingerLab = (fg: number | null): string => (fg == null ? '' : fg === 0 ? 'o' : String(fg));
/** The instrument for the part on show over chord i (null when the page's own picture is on show).
 *  Bass: the notes of the bar sounding (stopped: of the chord's first two bars) under the fingers that play them, a line
 *  through them in playing order, the sounding one lit. Chords: the chord's voicing with its fingers. Arpeggios: the
 *  chord's arpeggio with its fingers, the form's other arpeggios faint when they share the position. Colours say what
 *  each note is in its chord; the root is ringed. */
export function shown(
  S: AppState,
  i: number,
  note: NoteNow | null = null
): { inst: 'neck' | 'keys'; dots: Map<string | number, Dot>; overlay: OverlayItem[] } | null {
  const m = mode(S),
    P = S.prog,
    it = P.items[i];
  if (!m || !it) return null;
  const B = boardOf(S),
    onKeys = B.inst === 'keys',
    dots = new Map<string | number, Dot>(),
    overlay: OverlayItem[] = [],
    kpc = T.pc(P.key),
    out = { inst: onKeys ? ('keys' as const) : ('neck' as const), dots, overlay };
  const dot = (x: Midi, root: PitchClass, q: string, lab: string | null): Dot => {
    const iv = degree(x, root, q),
      d: Dot = { st: 'on', k: T.kOf(iv), lab: lab == null ? T.prettyIv(iv) : lab };
    if (mod(x) === root) d.hi = true;
    return d;
  };
  if (m === 'bass') {
    const L = bassLaid(S, B);
    if (!L) return out;
    const bar0 = note ? note.bar : barOfChord(P, i),
      bars = note ? [bar0] : [bar0, bar0 + 1],
      route: Cell[] = [];
    L.line.forEach((x, kk) => {
      if (!bars.includes(x.bar) || (!note && x.ci !== i)) return;
      const ch = P.items[x.ci],
        c = L.cells[kk],
        key = onKeys ? x.m + L.up : c.s + ':' + c.f,
        had = dots.get(key),
        d = dot(x.m, mod(kpc + ch.semi), ch.q, onKeys ? null : fingerLab(c.fg));
      if ((note && note.k === kk) || (had && had.now)) d.now = true;
      dots.set(key, d);
      if (!onKeys && !(route.length && route[route.length - 1][0] === c.s && route[route.length - 1][1] === c.f)) route.push([c.s, c.f]);
    });
    if (route.length > 1) overlay.push({ route });
    return out;
  }
  if (m === 'chords') {
    const C = chordChoice(S, B, true),
      v = C ? C.voiced.get(chordKey(it)) : null;
    if (!v) return out;
    if (onKeys) v.midi.forEach(x => dots.set(x, dot(x, v.root, v.q, null)));
    else
      v.frets.forEach((f, s) => {
        if (f >= 0) dots.set(s + ':' + f, dot(B.tun[s] + f, v.root, v.q, fingerLab(v.fingers[s])));
      });
    return out;
  }
  const A = arpChoice(S, B),
    cur = A ? A.per.get(chordKey(it)) : null;
  if (!A || !cur) return out;
  if (A.one)
    A.per.forEach((a, key) => {
      if (key === chordKey(it)) return;
      a.cells.forEach(c => dots.set(c.s + ':' + c.f, { st: 'ghost', k: T.kOf(degree(B.tun[c.s] + c.f, a.root, a.q)), lab: '' }));
      a.keys.forEach(x => dots.set(x.m, { st: 'ghost', k: T.kOf(degree(x.m, a.root, a.q)), lab: '' }));
    });
  cur.cells.forEach(c => dots.set(c.s + ':' + c.f, dot(B.tun[c.s] + c.f, cur.root, cur.q, fingerLab(c.fg))));
  cur.keys.forEach(x => dots.set(x.m, dot(x.m, cur.root, cur.q, fingerLab(x.fg))));
  if (!onKeys) overlay.push({ band: [Math.max(1, cur.lo), cur.lo + 4], cur: true });
  return out;
}
/** A gap of silence as rests: the longest that start on their own beat division, so that the beats stay visible. */
const rests = (from: number, to: number): N.Ev[] => {
  const out: N.Ev[] = [];
  let t = from;
  while (t < to) {
    const d = [8, 4, 2, 1].find(v => t % v === 0 && t + v <= to) || 1;
    out.push({ d });
    t += d;
  }
  return out;
};
/** A written bass line as bars of staff (and tab, on a neck): `count` bars from bar `from`, the note sounding marked. */
export function bassScore(S: AppState, L: BassLaid, from: number, count: number, w: number, nowK: number): N.Score {
  const B = boardOf(S),
    K = N.keyOf(S.prog.key, S.prog.mode),
    shift = L.up + N.writtenShift(B.inst),
    bars: N.Ev[][] = [];
  for (let b = from; b < from + count; b++) {
    const evs: N.Ev[] = [];
    let at = 0;
    L.line.forEach((x, kk) => {
      if (x.bar !== b || x.t < at) return;
      const d = Math.max(1, Math.min(x.d, 16 - x.t)),
        ev: N.Ev = { h: [{ p: N.spellIn(x.m + shift, K) }], d };
      if (x.t > at) evs.push(...rests(at, x.t));
      if (B.inst !== 'keys') {
        ev.tab = [[L.cells[kk].s, L.cells[kk].f]];
        ev.lab = String(L.cells[kk].fg);
      }
      if (kk === nowK) ev.c = 'hl';
      evs.push(ev);
      at = x.t + d;
    });
    evs.push(...rests(at, 16));
    bars.push(evs);
  }
  return N.score({
    w,
    sp: 10,
    staff: B.inst === 'guitar' ? 'treble' : 'bass',
    key: K,
    time: w < 620 ? null : [4, 4],
    bars,
    perLine: w < 700 ? 1 : 2,
    len: 16,
    ...(B.inst === 'keys' ? {} : { tab: B.tun.length, oct8: B.inst === 'guitar' }),
    aria: `The bass line, bars ${from + 1} to ${from + count}, as staff${B.inst === 'keys' ? '' : ' and tab'}`
  });
}
const short = (name: string): string => name.split(':')[0];
/** What a caller knows about where the band is. */
export interface PartsNow {
  playing: boolean;
  idx: number;
  note?: NoteNow | null;
}
/** The box under the instrument for the part on show (null when the page's own picture is on show). w: the width to
 *  draw the staff to. */
export function view(S: AppState, now: PartsNow, w: number): JamPartsProps | null {
  const m = mode(S),
    P = S.prog;
  if (!m) return null;
  const i = Math.min(P.items.length - 1, Math.max(0, now.playing && now.idx >= 0 ? now.idx : P.sel)),
    it = P.items[i],
    note = now.playing ? now.note || null : null,
    B = boardOf(S),
    // a chord's root is spelled the way the progression spells it (E♭m7, not D♯m7)
    rootOf = (ci: number): NoteName => T.spell(P.key, P.items[ci].iv),
    base: JamPartsProps = { kind: m, title: '', name: '', tag: '', note: '', where: '', score: null, cards: [], rhythm: null, tones: [] };
  if (m === 'bass') {
    const L = bassLaid(S, B);
    if (!L) return { ...base, title: 'Bass line', note: 'This line does not fit on this instrument.' };
    const total = Math.max(1, ...L.line.map(x => x.bar + 1)),
      n = Math.min(total, w < 620 ? 2 : 4),
      bar = note ? note.bar : barOfChord(P, i),
      from = Math.min(Math.max(0, total - n), Math.floor(bar / n) * n);
    return {
      ...base,
      title: 'Bass line',
      name: L.name,
      tag: L.generated ? 'generated' : 'preset',
      note:
        (L.misfit ? 'The written line does not fit on this neck: this one is worked out from the band’s bass style. ' : L.note + ' ') +
        (L.swing ? 'Swing the eighths: long, short. ' : '') +
        (B.inst === 'keys' ? '' : 'The numbers under the staff are fingers (0: an open string). ') +
        (L.up ? 'Shown an octave above the band’s bass.' : ''),
      where: `Bars ${from + 1}–${from + n} of ${total}`,
      score: bassScore(S, L, from, n, w, note ? note.k : -1)
    };
  }
  if (m === 'chords') {
    const C = chordChoice(S, B, true);
    if (!C) return { ...base, title: 'Chords', note: 'No shapes were found for these chords on this instrument.' };
    const list = chordList(P),
      cards = list.map(c => {
        const v = C.voiced.get(c.key) as Voiced,
          ivs = v.midi.map(x => degree(x, v.root, v.q));
        let svg: string;
        if (B.inst === 'keys') svg = miniKeys(v.midi.map((x, j) => ({ m: x, k: T.kOf(ivs[j]) })));
        else {
          const played = v.frets.map((f, s) => (f < 0 ? null : degree(B.tun[s] + f, v.root, v.q))),
            ones = v.frets.map((f, s) => (v.fingers[s] === 1 && f > 0 ? s : -1)).filter(s => s >= 0),
            bf = ones.length > 1 && ones.every(s => v.frets[s] === v.frets[ones[0]]) ? v.frets[ones[0]] : 0,
            barre =
              bf && v.frets.slice(ones[0], ones[ones.length - 1] + 1).every(f => f < 0 || f >= bf)
                ? { fret: bf, from: ones[0], to: ones[ones.length - 1] }
                : null;
          svg = diagram(
            { frets: v.frets, barre },
            v.fingers.map(fingerLab),
            played.map(iv => (iv ? T.kOf(iv) : ''))
          );
        }
        return {
          name: T.chordName(rootOf(c.i), v.q),
          sub:
            [...new Set(ivs.map(T.prettyIv))].join(' ') +
            (B.inst === 'keys' && v.lh.length && v.rh.length ? ` · left hand ${v.lh.length}, right ${v.rh.length}` : ''),
          svg,
          on: c.key === chordKey(it),
          sel: c.i
        };
      });
    const L = C.comp.steps.length,
      nb = Math.max(1, L / 16),
      phase = note ? note.bar % nb : -1;
    return {
      ...base,
      title: 'Chords',
      name: C.name,
      tag: C.generated ? 'generated' : 'preset',
      note:
        (C.misfit ? 'The written shapes do not fit this tuning or neck: these are worked out from the chords. ' : C.note + ' ') +
        (B.inst === 'bass' ? 'Chord shapes are written for guitar and keys: these are the app’s own shapes for the bass. ' : '') +
        (B.inst === 'keys' ? '' : 'The numbers are fingers. ') +
        (C.swing ? 'Swing the eighths: long, short.' : ''),
      where: `${list.length} ${list.length === 1 ? 'chord' : 'chords'}, in the order they come`,
      cards,
      rhythm: {
        label: B.inst === 'keys' ? 'Rhythm' : 'Strum',
        bars: Array.from({ length: nb }, (_, b) => ({
          cols: C.comp.steps.slice(b * 16, b * 16 + 16).map((v, t) => ({
            mark: !v ? '' : B.inst === 'keys' ? '●' : C.comp.ups[b * 16 + t] ? '↑' : '↓',
            acc: v === 2,
            count: N.countOf(t),
            beat: t % 4 === 0,
            now: !!note && note.k === b * 16 + t && phase === b
          }))
        }))
      }
    };
  }
  const A = arpChoice(S, B);
  if (!A) return null;
  const tones = chordList(P).map(c => {
      const a = A.per.get(c.key) as ArpLaid;
      return {
        name: T.chordName(rootOf(c.i), a.q),
        notes: T.CH[a.q].iv.map(iv => T.pretty(T.spell(rootOf(c.i), iv))).join(' '),
        on: c.key === chordKey(it),
        sel: c.i
      };
    }),
    cur = A.per.get(chordKey(it)) as ArpLaid;
  return {
    ...base,
    title: 'Arpeggios',
    name: A.name,
    tag: A.generated ? 'generated' : 'preset',
    note:
      A.note +
      (B.inst === 'keys'
        ? ' The numbers are right-hand fingers.'
        : ` The numbers are fingers; the ringed notes are roots.${A.one ? ' Faint dots: the other chords’ arpeggios in the same frets.' : ''}`),
    where: B.inst === 'keys' ? 'around middle C' : cur.lo === 0 ? 'open position' : `frets ${cur.lo}–${cur.lo + 4}`,
    tones
  };
}

/* ---------------- The Parts controls ---------------- */
/** The three dropdowns of the Parts group, the choice of what the instrument shows, and a line that sums them up. */
export function controls(S: AppState): JamPartsCtl {
  const f = formOf(S),
    F = f ? PARTS[f.id] : null,
    J = S.jam.parts,
    lead = S.jam.role === 'lead' || !JAM_ROLES.some(r => r[0] === S.jam.role),
    bassPre = F ? F.bass.find(b => b.id === J.bass) : null,
    chordPre = F ? F.chords.find(c => c.id === J.chords) : null,
    arpPre = F && J.arps !== 'gen' ? F.arps.find(a => a.id === J.arps) || F.arps[0] : null,
    styles: OptGroup = { label: 'The band’s styles (generated)', items: BASSLINES.map((b): Opt => [b[0], b[1]]) },
    written = (items: Opt[]): OptGroup[] => (f && F ? [{ label: `Written for ${f.name}`, items }] : []);
  const show: string[][] = lead
    ? [
        ['part', 'Arpeggios'],
        ['notes', 'Scale notes']
      ]
    : [
        ['part', 'Your part'],
        ['arps', 'Arpeggios'],
        ['notes', 'Guide notes']
      ];
  const cur = J.show === 'arps' && lead ? 'part' : J.show;
  return {
    bass: {
      value: bassPre ? 'p:' + bassPre.id : S.prog.bass,
      options: [...written(F ? F.bass.map((b): Opt => ['p:' + b.id, b.name]) : []), styles]
    },
    chords: {
      value: chordPre ? chordPre.id : J.chords === '' ? '' : 'gen',
      options: [
        ...written(F ? F.chords.map((c): Opt => [c.id, c.name]) : []),
        {
          label: 'For any chords',
          items: [
            ['gen', 'Shell voicings (generated)'],
            ['', 'The band’s own shapes and rhythm']
          ]
        }
      ]
    },
    arps: {
      value: arpPre ? arpPre.id : 'gen',
      options: [
        ...written(F ? F.arps.map((a): Opt => [a.id, a.name]) : []),
        { label: 'For any chords', items: [['gen', 'Each chord’s own, one position (generated)']] }
      ]
    },
    show: show.map(([value, label]): ChipItem => ({ value, label, on: cur === value })),
    sum: [
      'Bass: ' + short(bassPre ? bassPre.name : (BASSLINES.find(b => b[0] === S.prog.bass) || ['', 'off'])[1]).toLowerCase(),
      'chords: ' + (chordPre ? short(chordPre.name).toLowerCase() : J.chords === '' ? 'the band’s own' : 'shells'),
      'arpeggios: ' + (arpPre ? (arpPre.kind === 'seventh' ? 'sevenths' : 'triads') + (arpPre.move ? ', moving' : '') : 'generated')
    ].join(' · '),
    note: f
      ? 'The band’s bass and chord players play what is chosen here. “Generated” means worked out from the chords, not written for this form.'
      : 'These chords are not one of the jam forms, so the parts are generated: worked out from the chords and the band’s feel.'
  };
}

/* ---------------- What the band plays ---------------- */
/** The band's plan with the parts chosen for the jam put in: the written bass line in place of the bass style (when
 *  the bass plays at all), and the chosen voicings and rhythm for a guitar or keys that plays chords. With no written
 *  line and the band's own chords chosen, the plan comes back as it was. c: the band as it plays for this jam. */
export function applyParts(plan: PG.ProgPlan[], c: PG.ProgCtx, S: AppState): PG.ProgPlan[] {
  const P = S.prog,
    J = S.jam.parts,
    f = formOf(S),
    pre = f && PARTS[f.id] ? PARTS[f.id].bass.find(b => b.id === J.bass) : null;
  let out = plan;
  if (f && pre && c.prog.bass !== 'off') {
    const line = presetLine(P, f, pre);
    out = out.map((pl, ci) => ({ ...pl, bass: line.filter(x => x.ci === ci).map((x): PlanBass => ({ at: x.at, m: x.m, len: x.len })) }));
  }
  if (J.chords !== '') {
    const st = starts(P);
    (['guitar', 'keys'] as const).forEach(part => {
      if (c.prog.parts[part].role !== 'chords') return;
      const C = chordChoice(S, part === 'keys' ? BAND_KEYS : BAND_GUITAR);
      if (!C) return;
      out = out.map((pl, ci) => {
        const v = C.voiced.get(chordKey(P.items[ci]));
        if (!v || !v.midi.length) return pl;
        const hits = compHits(C.comp, st[ci], P.items[ci].b, { swing: C.swing, ring: C.ring, strum: part === 'guitar' });
        return {
          ...pl,
          notes: pl.notes
            .filter(x => x.run || x.part !== part)
            .concat(
              hits.map((e): PG.ProgNote => ({
                at: e.at,
                len: e.len,
                vel: e.vel,
                part,
                ms: e.up ? v.midi.slice(-3).reverse() : v.midi,
                strum: null
              }))
            )
        };
      });
    });
  }
  return out;
}
