/* Studio — jamming, on the Jam page: the forms people jam on, what each player's job is on them, who in the band
   plays in each bar (trading, stop time, the shape of a long jam), and the Jamming reference sheet.
   Pure functions over plain data: no DOM, no audio. */
import { T, type NoteName, type PitchClass } from './theory';
import {
  GROOVES,
  PRESETS,
  BASSLINES,
  JAM_BANDS,
  JAM_FORMS,
  JAM_MEMBERS,
  JAM_ROLES,
  JAM_UNDER,
  JAM_TLENS,
  JAM_ANSWERS,
  JAM_INOUT,
  JAM_SOLOISTS,
  JAM_ENDINGS,
  JAM_COUNTS,
  JAM_SLENS,
  JAM_KEYIN,
  JAM_CHORUSES,
  type Groove
} from './data';
import type { AppState, JamState, ProgItem, ProgState, SavedJam } from './state';
import type { ChipItem, ImpSheet, JamTopProps, Opt, OptGroup } from './ui/types';
import * as PG from './prog';
import * as IM from './improv';
import * as JP from './jamparts';
import * as JB from './jambook';

/* ---------------- The forms ---------------- */
export type Role = 'lead' | 'rhythm' | 'bass' | 'keys';
/** A form to jam on. Its text names notes by their place in the key ({b7}, and {1|m7} for a chord), so it reads right in any key. */
export interface JamForm {
  id: string;
  name: string;
  /** the key it is usually called in, and its mode */
  key: NoteName;
  mode: string;
  tempo: number;
  /** the drum groove, the bass line and the guitar and keys patterns it is played with */
  groove: string;
  bass: string;
  gc: string;
  kc: string;
  /** its chords: semitones above the key note, chord type, beats */
  items: [number, string, number][];
  line: string;
  what: string;
  /** three things to do, for each player */
  roles: Record<Role, [string, string, string]>;
  /** and three for the drummer, whose chair the player cannot take: for whoever programs the groove */
  drums: [string, string, string];
}
export const FORMS: JamForm[] = [
  {
    id: 'funk',
    name: 'One-chord funk',
    key: 'E',
    mode: 'mixolydian',
    tempo: 100,
    groove: 'Funk 16ths',
    bass: 'funk',
    gc: 'funk',
    kc: 'push',
    items: [[0, '9', 16]],
    line: '{1|9}, for as long as it feels good',
    what: 'One chord means the interest has to come from rhythm and from who is playing. Nobody changes anything for eight bars.',
    drums: [
      'Kick on beat 1 with the bass’s root, every bar. That one note together is the groove.',
      'Ghost notes on the snare between the backbeats: keep 2 and 4 loud and everything else quiet.',
      'Change one thing at a time: open the hi-hat on one offbeat, and keep it for eight bars.'
    ],
    roles: {
      rhythm: [
        'Sixteenth-note strum with the left hand muting; let two or three stabs a bar ring.',
        'Play only the top three strings of {1|9}: {b7}, {2} and {5} sit side by side on one fret. The bass has the root.',
        'Pick one rhythm and keep it for eight bars before you change it.'
      ],
      lead: [
        'Two bars on, two bars off. The groove is the star.',
        'Slide or hammer from {b3} into {3}: the minor 3rd leaning into the chord’s major 3rd is the sound of funk.',
        'Repeat a rhythm rather than run a scale. Lock a short riff to the snare on 2 and 4.'
      ],
      bass: [
        'Land the root on beat 1 of every bar, hard. Everything else is optional.',
        'Leave holes: a sixteenth of silence before the snare makes the snare louder.',
        'The octave {1} for lift; {b7} up to {1} to come round to the 1 again.'
      ],
      keys: [
        'Short stabs between the guitar’s hits, not on top of them.',
        'Leave the root to the bass: {3}, {b7} and {2} in the right hand are the whole chord.',
        'A clav or organ sound cuts through. A held pad fills the holes the groove needs.'
      ]
    }
  },
  {
    id: 'dorian',
    name: 'Two-chord Dorian',
    key: 'A',
    mode: 'dorian',
    tempo: 116,
    groove: 'Cha-cha',
    bass: 'rootfifth',
    gc: 'offbeat',
    kc: 'charleston',
    items: [
      [0, 'm7', 4],
      [5, '7', 4],
      [0, 'm7', 4],
      [5, '7', 4]
    ],
    line: '{1|m7} | {4|7}, a bar each',
    what: 'The most common jam there is. The two chords share {1} and {b3}; the only thing that moves is {b7} falling to {6}.',
    drums: [
      'Keep the pulse even on the hi-hat or the bell. The two chords sway; the time does not.',
      'Mark the way back to {1|m7} with the kick, not with a fill.',
      'Build with the sound before the volume: closed hi-hat, then open, then the ride as the solo climbs.'
    ],
    roles: {
      rhythm: [
        'Two small shapes a fret apart: {b3} with {b7} over {1|m7}, {b3} with {6} over {4|7}.',
        'Strum the off-beats lightly. The percussion and the bass own beat 1.',
        'Stay in one place on the neck for a whole chorus.'
      ],
      lead: [
        'Land on {b3} over {1|m7} and on {6} over {4|7}. Those two notes spell the change.',
        '{1} minor pentatonic works throughout. Add {6} and {2} when you want the Dorian colour.',
        'Phrase across the bar line: start in the {1|m7} bar, finish in the {4|7} bar.'
      ],
      bass: [
        'Root on 1, fifth on 3. That is enough for the first chorus.',
        'Approach each new root from a fret below: {3} into {4}, {7} into {1}.',
        'Under a solo play less than you want to, and stay low until the soloist goes high.'
      ],
      keys: [
        'Right hand {b3}–{5}–{b7} over {1|m7}, then {b3}–{4}–{6} over {4|7}. {b3} stays; the other two move down.',
        'Find a two-bar figure and repeat it. This style runs on a fixed keyboard pattern.',
        'If there is a guitar, take the higher octave and half the notes.'
      ]
    }
  },
  {
    id: 'mixo',
    name: 'Mixolydian rock',
    key: 'D',
    mode: 'mixolydian',
    tempo: 112,
    groove: 'Rock',
    bass: 'eighths',
    gc: 'eighths',
    kc: 'pad',
    items: [
      [0, 'maj', 4],
      [10, 'maj', 4],
      [5, 'maj', 4],
      [0, 'maj', 4]
    ],
    line: '{1|maj} | {b7|maj} | {4|maj} | {1|maj}',
    what: 'Three major chords and no dominant: the ♭VII chord ({b7|maj}) gives it the open, unresolved rock sound.',
    drums: [
      'A plain backbeat, snare on 2 and 4, and the kick where the bass plays.',
      'Crash on beat 1 when the riff comes round, and nowhere else.',
      'A fill only in the last bar of four, and land it on the 1.'
    ],
    roles: {
      rhythm: [
        'Let the chords ring and change on the bar line. As barre chords, {b7|maj} is the {1|maj} shape two frets lower.',
        'On {1|maj}, add the 4th ({4}) and take it away: movement without leaving the chord.',
        'When someone solos, drop to muted eighths on the low strings.'
      ],
      lead: [
        '{1} major pentatonic ({1} {2} {3} {5} {6}) sits well over the whole loop.',
        'Lean on {2} over the {b7|maj} chord and on {6} over the {4|maj} chord: each is that chord’s 3rd.',
        'Do not rest on {7}. The 7th of this key is {b7}.'
      ],
      bass: [
        'Eighth notes on the root, changing with the chord. Pump; do not wander.',
        'End the {4|maj} bar on {5}, then drop to {1}: fifth to root is the strongest way home.',
        'For the last chorus play the root an octave up instead of playing more notes.'
      ],
      keys: [
        'Organ pad: hold each triad and change as few notes as you can.',
        'From {b7|maj} to {4|maj} keep {4} and move the other two down a step ({b7} to {6}, {2} to {1}). From {4|maj} to {1|maj} keep {1}.',
        'Right-hand octaves on the root for the big choruses.'
      ]
    }
  },
  {
    id: 'blues',
    name: '12-bar blues',
    key: 'A',
    mode: 'mixolydian',
    tempo: 92,
    groove: 'Blues shuffle',
    bass: 'walking',
    gc: 'quarters',
    kc: 'charleston',
    items: [
      [0, '7', 4],
      [0, '7', 4],
      [0, '7', 4],
      [0, '7', 4],
      [5, '7', 4],
      [5, '7', 4],
      [0, '7', 4],
      [0, '7', 4],
      [7, '7', 4],
      [5, '7', 4],
      [0, '7', 4],
      [7, '7', 4]
    ],
    line: '{1|7} ×4 | {4|7} ×2 | {1|7} ×2 | {5|7} | {4|7} | {1|7} | {5|7}',
    what: 'The form everybody knows. Twelve bars, three chords, and the last two bars (the turnaround) are where the band looks at each other.',
    drums: [
      'The shuffle lives on the hi-hat or the ride: long-short, long-short. Keep it the same under everything.',
      'Bars 9 and 10, {5|7} then {4|7}, are the peak: lift them with the ride or a louder snare.',
      'A short fill in bar 12 tells everyone where the top is.'
    ],
    roles: {
      rhythm: [
        'Shuffle on the low strings: the root with its 5th, then with its 6th ({1}+{5}, {1}+{6}), two strokes each.',
        'Or play only 3rd and 7th: {3}+{b7} for {1|7}, {b3}+{6} for {4|7}, {4}+{7} for {5|7}.',
        'Bars 11 and 12 are the turnaround. Watch whoever is leading for the ending.'
      ],
      lead: [
        'Over {1|7} bend or slide {b3} up to {3}. Over {4|7} leave {b3} alone: it is that chord’s 7th.',
        'Three phrases in twelve bars: say it (bars 1–4), say it again (5–8), answer it (9–12).',
        'Two choruses, then hand it on. Nod to the next player in bar 11.'
      ],
      bass: [
        'The same shape on every chord: root, 3rd, 5th, 6th, starting from {1}, {4} or {5}.',
        'Bar 12, on {5|7}: walk {5}, {6}, {b7}, {7} up into {1} for the next chorus.',
        'On a slow blues play half the notes and make them twice as long.'
      ],
      keys: [
        'Left hand, no roots: {3}+{b7} for {1|7}, {b3}+{6} for {4|7}, {4}+{7} for {5|7}.',
        'The right hand answers the singer or soloist in the gaps, never over them.',
        'A tremolo or a triplet figure when the IV chord arrives in bar 5 lifts the chorus.'
      ]
    }
  },
  {
    id: 'desc',
    name: 'Descending minor',
    key: 'A',
    mode: 'aeolian',
    tempo: 104,
    groove: 'Rock',
    bass: 'quarters',
    gc: 'strum',
    kc: 'pad',
    items: [
      [0, 'min', 4],
      [10, 'maj', 4],
      [8, 'maj', 4],
      [7, 'maj', 4]
    ],
    line: '{1|min} | {b7|maj} | {b6|maj} | {5|maj}',
    what: 'Four chords walking down to the dominant. The {5|maj} chord is the only one with a note from outside the natural minor: {7}.',
    drums: [
      'Hold one groove through all four chords and let the bass do the falling.',
      'Half-time, snare on 3, for a quiet chorus; back to 2 and 4 to lift it.',
      'Mark {5|maj}, the last chord before the top, with an open hi-hat or a crash on the 1 that follows.'
    ],
    roles: {
      rhythm: [
        'One strum pattern, four chords, a bar each. The pattern is the hook.',
        'Make the {5|maj} bar different: louder, or stop on beat 3. It is the question that {1|min} answers.',
        'As barre chords, {b7|maj}, {b6|maj} and {5|maj} are one shape that walks down the neck.'
      ],
      lead: [
        '{1} natural minor, or {1} minor pentatonic, over {1|min}, {b7|maj} and {b6|maj}.',
        'Over {5|maj} change {b7} to {7}: it is the 3rd of that chord and one fret below {1}.',
        'Follow the chords down: aim at {5}, then {4}, then {b3}, then {2}, one per bar. Each is the 5th of its chord.'
      ],
      bass: [
        'The line is the song: {1}, {b7}, {b6}, {5}. Play it plainly.',
        'In the {5|maj} bar, play {7} on beat 4 to pull back up to {1}.',
        'Long notes in the quiet sections, eighths when it builds.'
      ],
      keys: [
        'Take the chord down in parallel: {b3}–{5}–{1}, {2}–{4}–{b7}, {1}–{b3}–{b6}, {7}–{2}–{5}. Every note steps down each bar.',
        'Left hand: the root in octaves with the bass, or nothing.',
        'Broken chords in the quiet parts, block chords when it is loud.'
      ]
    }
  },
  {
    id: 'modal',
    name: 'Modal, 32 bars',
    key: 'D',
    mode: 'dorian',
    tempo: 132,
    groove: 'Jazz swing',
    bass: 'walking',
    gc: 'charleston',
    kc: 'charleston',
    items: [
      [0, 'm7', 32],
      [0, 'm7', 32],
      [1, 'm7', 32],
      [0, 'm7', 32]
    ],
    line: '{1|m7} ×16 | {b2|m7} ×8 | {1|m7} ×8',
    what: 'One chord for sixteen bars, the same thing a half step higher for eight, then back. Nothing tells you where you are except counting.',
    drums: [
      'The ride and the hi-hat on 2 and 4 carry the time. Keep the kick light.',
      'Mark the form: something small every eight bars, something clear going into {b2|m7} and coming out of it.',
      'Answer the soloist on the snare, in the gaps, quietly.'
    ],
    roles: {
      rhythm: [
        'Four to the bar, short and quiet, or sit out for a chorus. With one chord, less guitar is more.',
        'Fourths instead of thirds: stack {4}–{b7}–{b3} or {5}–{1}–{4} on the middle strings and move the shape through the scale.',
        'At the bridge move everything up exactly one fret.'
      ],
      lead: [
        'Eight bars is a long time on one chord. Play one idea and develop it, not three ideas.',
        '{6} is the colour. A phrase that rests on {6} says Dorian; one that avoids it says plain minor.',
        'The bridge is the same thing one fret higher. Count the eights or you will miss it.'
      ],
      bass: [
        'Walk the scale in quarter notes, with {1} on beat 1 at least every second bar.',
        'Mark the form: something clear in bar 8 of each section tells everyone where the top is.',
        'At the bridge, {b2} on beat 1, loud. You are the signpost.'
      ],
      keys: [
        'The “So What” voicing: left hand {2}–{5}–{1}, right hand {4}–{6}: three fourths with a third on top. Slide the whole shape down a step ({1}–{4}–{b7}–{b3}–{5}) and back.',
        'Comp in the gaps of the solo: two short chords, then a bar of nothing.',
        'At the bridge the shape moves up a half step: {b3}, {b6}, {b2}, {b5}, {b7}.'
      ]
    }
  }
];
export const formById = (id: string): JamForm | null => FORMS.find(f => f.id === id) || null;
/** The form's chords as progression chords. */
export const formItems = (f: JamForm): ProgItem[] => f.items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(f.mode, semi), q, b }));
/** The number of bars in a progression (four beats to the bar; a part of a bar counts as one). */
export const barsOf = (items: { b: number }[]): number => Math.max(1, Math.ceil(items.reduce((a, it) => a + it.b, 0) / 4));
/** A form's text with the notes and chords of a key filled in: {b7} is a note, {4|7} a chord. */
export function fill(text: string, key: NoteName): string {
  return text.replace(/\{([b#]*\d+)(?:\|(\w+))?\}/g, (_, iv: string, q?: string) => {
    const n = T.spell(key, iv);
    return q ? T.chordName(n, q) : T.pretty(n);
  });
}
/** The form the session is playing: the one last loaded, while the chords are still its chords (the key may have been changed). */
export function formOf(S: AppState): JamForm | null {
  const f = formById(S.jam.form),
    P = S.prog;
  if (!f || P.mode !== f.mode || P.items.length !== f.items.length) return null;
  return f.items.every(([semi, q, b], i) => P.items[i].semi === semi && P.items[i].q === q && P.items[i].b === b) ? f : null;
}
const roleOf = (S: AppState): Role => (JAM_ROLES.some(r => r[0] === S.jam.role) ? (S.jam.role as Role) : 'lead');
const roleName = (r: string): string => (JAM_ROLES.find(x => x[0] === r) || JAM_ROLES[0])[1];

/* ---------------- Who plays in each bar ---------------- */
/** What a part of the band does in a bar: plays, plays one hit on beat 1, or is silent. */
export type Part3 = 'on' | 'hit' | 'off';
/** The choices that decide who plays in each bar. */
export type JamPlan = Pick<JamState, 'band' | 'under' | 'tlen' | 'first' | 'answer' | 'members' | 'order' | 'shape' | 'choruses'>;
/** One bar of a jam: whose bar it is and what each part of the band does in it. */
export interface Cue {
  /** it is the player's bar to lead in */
  you: boolean;
  /** the band's own lead lines may sound */
  lead: boolean;
  /** the chords: guitar and keys together, as the bar asks; and each of them once the jam's In and Out settings are counted */
  comp: Part3;
  guitar: Part3;
  keys: Part3;
  bass: Part3;
  drums: Part3;
  /** how loud the band is: 1 is as written */
  level: number;
  /** what to call the bar ("Your 4", "Band’s 4", "Stop time", a section of the long jam) */
  label: string;
  /** the member of the band with the lead in this bar: '' none, 'auto' the one that answers by default, or 'keys', 'guitar', 'bass', 'drums' */
  solo: string;
}
/** A bar with the whole band playing as written: what every bar is when nothing is switched on. */
export const FULL: Cue = {
  you: true,
  lead: true,
  comp: 'on',
  guitar: 'on',
  keys: 'on',
  bass: 'on',
  drums: 'on',
  level: 1,
  label: '',
  solo: ''
};
/** The sections of a long jam: [name, how loud (1 to 5), who plays (D drums, B bass, C chords, L your solo), what to do]. */
export const SECTIONS: [string, number, string, string][] = [
  ['Intro', 2, 'DB', 'Drums and bass set the groove. You wait, or play one note per bar.'],
  ['Groove', 3, 'DBC', 'Everyone in, nobody soloing. Play your part, the same way, for the whole section.'],
  ['Solo starts', 3, 'DBCL', 'Low on the instrument, short phrases, half of each bar empty.'],
  ['Build', 4, 'DBCL', 'Longer phrases, move up. The rhythm section gets louder with you, not before you.'],
  ['Peak', 5, 'DBCL', 'Highest note, busiest playing, then get out.'],
  ['Drop', 1, 'DB', 'Chords out. Drums and bass only, quiet. Long notes, or nothing at all.'],
  ['Rebuild', 4, 'DBCL', 'Bring things back one at a time: the riff, then the volume.'],
  ['Out', 4, 'DBC', 'Back to the opening groove. Look up: the ending is next.']
];
const LEVELS = [0, 0.5, 0.64, 0.8, 0.92, 1];
/** How many bars each side of a trade lasts (0 when the band is not trading). A whole chorus is the form once through. */
export const tradeLen = (J: Pick<JamState, 'band' | 'tlen'>, formBars: number): number =>
  J.band !== 'trade' ? 0 : J.tlen === 'chorus' ? Math.max(1, formBars) : Math.max(1, +J.tlen || 4);
/** How long a section of the long jam is when its length is left to the form: whole forms adding up to eight bars or more;
 *  a form longer than sixteen bars is cut into eights when it divides into them. */
export const sectionBars = (formBars: number): number =>
  formBars > 16 && formBars % 8 === 0 ? 8 : formBars * Math.max(1, Math.ceil(8 / formBars));
/** One section of the long jam as it will be played. */
export interface Section {
  name: string;
  /** its first bar, and how many bars it lasts */
  start: number;
  bars: number;
  /** how loud, 1 to 5; who plays (D drums, B bass, C chords, L your solo); what to do */
  level: number;
  who: string;
  tip: string;
}
/** The long jam, section by section: the ones switched on, each as long as it is set to be. The last one runs on to the end
 *  of the form, so that the tune ends on a form boundary. */
export function shapePlan(J: Pick<JamState, 'shape'>, formBars: number): Section[] {
  const out: Section[] = [];
  let at = 0;
  SECTIONS.forEach((s, i) => {
    const x = J.shape[i] || { on: true, len: 'auto', level: s[1] };
    if (!x.on) return;
    const c = /^(\d+)c$/.exec(x.len),
      bars = c ? +c[1] * formBars : +x.len > 0 ? +x.len : sectionBars(formBars);
    out.push({ name: s[0], start: at, bars, level: Math.min(5, Math.max(1, Math.round(x.level) || s[1])), who: s[2], tip: s[3] });
    at += bars;
  });
  if (!out.length) return shapePlan({ shape: [] }, formBars);
  const last = out[out.length - 1],
    over = at % formBars;
  if (over) last.bars += formBars - over;
  return out;
}
/** The bar after which the tune ends by itself: the end of a long jam, or of so many times through the form; otherwise never. */
export function endBar(J: Pick<JamState, 'band' | 'shape' | 'choruses'>, formBars: number): number {
  if (J.band === 'shape') {
    const s = shapePlan(J, formBars),
      l = s[s.length - 1];
    return l.start + l.bars;
  }
  return J.choruses > 0 ? J.choruses * formBars : Infinity;
}
const SOLO_NAMES: Record<string, string> = {
  you: 'Your solo',
  keys: 'Keys solo',
  guitar: 'Guitar solo',
  bass: 'Bass solo',
  drums: 'Drums break'
};
/** Who has chorus number `chorus` (from 0) when the band solos in turn: the order goes round. */
export const soloistAt = (J: Pick<JamState, 'order'>, chorus: number): string =>
  J.order.length ? J.order[((chorus % J.order.length) + J.order.length) % J.order.length] : 'you';
/** A bar in which a member of the band has the lead: the others comp under keys or guitar, the chords stay and the bass line
 *  stops for a bass solo, and everyone but the drummer stops for a drums break. */
const bandSolo = (who: string, label: string): Cue =>
  who === 'drums'
    ? { ...FULL, you: false, lead: false, comp: 'off', bass: 'off', label, solo: 'drums' }
    : who === 'bass'
      ? { ...FULL, you: false, lead: false, bass: 'off', level: 0.8, label, solo: 'bass' }
      : { ...FULL, you: false, lead: true, label, solo: who };
/** What bar number `bar` (from 0, counted from the first bar of the form) asks of the band, before the In and Out settings. */
function baseCue(J: JamPlan, bar: number, formBars: number): Cue {
  const n = tradeLen(J, formBars);
  if (n) {
    const mine = (Math.floor(bar / n) % 2 === 0) === (J.first !== 'band'),
      what = J.tlen === 'chorus' ? 'chorus' : String(n);
    if (!mine) return bandSolo(J.answer, `Band’s ${what}`);
    const u = J.under;
    return {
      ...FULL,
      lead: false,
      comp: u === 'band' ? 'on' : 'off',
      bass: u === 'band' || u === 'rhythm' ? 'on' : 'off',
      drums: u === 'none' ? 'off' : 'on',
      label: `Your ${what}`
    };
  }
  if (J.band === 'stop') {
    // one hit on beat 1 of every bar; the last bar of a form of four bars or more is played in full, to lead back to the top
    const turn = formBars >= 4 && bar % formBars === formBars - 1;
    return turn
      ? { ...FULL, lead: false, label: 'Band in' }
      : { ...FULL, lead: false, comp: 'hit', bass: 'hit', drums: 'hit', label: 'Stop time' };
  }
  if (J.band === 'solos') {
    const who = soloistAt(J, Math.floor(bar / formBars));
    return who === 'you' ? { ...FULL, lead: false, label: SOLO_NAMES.you } : bandSolo(who, SOLO_NAMES[who] || 'Solo');
  }
  if (J.band === 'shape') {
    const plan = shapePlan(J, formBars),
      s = plan.find(x => bar < x.start + x.bars) || plan[plan.length - 1];
    return {
      ...FULL,
      you: s.who.includes('L'),
      lead: false,
      comp: s.who.includes('C') ? 'on' : 'off',
      level: LEVELS[s.level],
      label: s.name
    };
  }
  return FULL;
}
/** A bar with the jam's In and Out settings counted: a member set In plays whatever the bar asks, one set Out is silent.
 *  The lead line set In: a member of the band solos in every bar; set Out: none does, even when trading. */
function withMembers(c: Cue, m: Record<string, string>): Cue {
  const pick = (id: string, v: Part3): Part3 => (m[id] === 'in' ? 'on' : m[id] === 'out' ? 'off' : v),
    out: Cue = {
      ...c,
      guitar: pick('guitar', c.comp),
      keys: pick('keys', c.comp),
      bass: pick('bass', c.bass),
      drums: pick('drums', c.drums)
    };
  if (m.lead === 'out') {
    out.lead = false;
    if (out.solo === 'auto' || out.solo === 'keys' || out.solo === 'guitar') out.solo = '';
  } else if (m.lead === 'in') {
    out.lead = true;
    if (!out.solo) out.solo = 'auto';
  }
  if (out.solo === 'bass' && m.bass === 'out') out.solo = '';
  if (out.solo === 'bass') out.bass = 'off'; // its solo is its part in this bar
  return out;
}
/** Nothing is switched on: the band plays every bar as written, and playback need not ask bar by bar. */
export const plain = (J: Pick<JamState, 'band' | 'members'>): boolean =>
  J.band === 'all' && Object.keys(J.members).every(k => J.members[k] === 'auto');
/** What bar number `bar` (from 0, counted from the first bar of the form) is: whose it is and who in the band plays.
 *  band: 'all' the band plays throughout; 'trade' trading; 'stop' stop time; 'solos' a chorus each in turn; 'shape' a long jam. */
export const cueAt = (J: JamPlan, bar: number, formBars: number): Cue => withMembers(baseCue(J, bar, formBars), J.members);
/** A bar of the tag at the end (the last bars again): everyone who is in, nobody soloing. */
export const tagCue = (J: Pick<JamState, 'members'>): Cue => withMembers({ ...FULL, lead: false, label: 'Tag' }, J.members);

/* ---------------- How it starts and ends ---------------- */
/** How many bars of the form the tag repeats (0: the ending has no tag). A form shorter than the tag is repeated whole. */
export const tagBars = (ending: string, formBars: number): number =>
  ending === 'tag2' ? Math.min(2, formBars) : ending === 'tag4' ? Math.min(4, formBars) : 0;
/** The tag is played three times in all: once as the end of the form, then this many times more. */
export const TAG_REPEATS = 2;
/** How many beats the last chord rings, and how many bars the band stays on it. */
export const endRing = (ending: string): { beats: number; bars: number } =>
  ending === 'hold' || ending === 'rit' ? { beats: 7.5, bars: 2 } : { beats: 3.5, bars: 1 };
/** How many bars before the end a slowing-down starts. */
export const RIT_BARS = 2;
/** The tempo while slowing down, as a share of the tune's tempo: 1 until the last two bars of the last time through, then
 *  evenly down to two thirds on the last step. left: the steps still to play (this one included); steps: the steps in a bar. */
export function ritFactor(ending: string, left: number, steps: number): number {
  const span = RIT_BARS * steps;
  if (ending !== 'rit' || left > span || span <= 1) return 1;
  return 1 - (1 - 2 / 3) * ((span - Math.max(1, left)) / (span - 1));
}
/** The drums of a drums break: a pattern of two bars on the snare and the toms over a steady kick and hat, with a crash at
 *  the top. step: the step within the break's bar; steps: the steps in a bar (16, or 12 in a triplet feel); bar: the bar. */
export function breakHits(step: number, steps: number, bar: number): [string, number][] {
  const beat = steps / 4,
    out: [string, number][] = [];
  if (step % beat === 0) out.push(['kick', step === 0 ? 1 : 0.7]);
  if (steps === 16 && step % beat === 2) out.push(['chh', 0.5]);
  if (step === 0 && bar % 4 === 0) out.push(['ohh', 0.8]);
  // S snare, s soft snare, t high tom, T floor tom: one letter for each step of the bar
  const pat = steps === 16 ? ['S.SS.S.StT.S.STT', 'SSsSttTTS.StTTSS'] : ['S.sS.St.TS.T', 'SsSt.tT.TS.S'],
    ch = pat[bar % 2][step];
  if (ch === 'S') out.push(['snare', 0.9]);
  else if (ch === 's') out.push(['snare', 0.55]);
  else if (ch === 't') out.push(['tom1', 0.85]);
  else if (ch === 'T') out.push(['tom2', 0.9]);
  return out;
}
/** A note of a lead line brought down to where a bass solo sits: between the low E of a four-string bass and the C two octaves above. */
export const bassSoloNote = (m: number): number => {
  let x = m;
  while (x > 60) x -= 12;
  while (x < 40) x += 12;
  return x;
};

/* ---------------- The strip above the chords ---------------- */
/** The bars to come, grouped by whose they are, with the group being played marked.
 *  bar: the bar sounding (−1 when the band is not playing). */
export function lane(J: JamPlan, bar: number, formBars: number): { label: string; sub: string; you: boolean; on: boolean }[] {
  const n = tradeLen(J, formBars),
    b = Math.max(0, bar);
  if (n) {
    const first = Math.floor(b / (2 * n)) * 2,
      len = J.tlen === 'chorus' ? 'a chorus' : n === 1 ? '1 bar' : `${n} bars`,
      under = J.under === 'drums' ? ' · over drums' : J.under === 'rhythm' ? ' · bass and drums' : J.under === 'none' ? ' · alone' : '';
    return [0, 1, 2, 3].map(k => {
      const c = cueAt(J, (first + k) * n, formBars);
      return {
        label: c.you ? 'You' : J.answer === 'auto' ? 'Band' : memberName(J.answer),
        sub: len + (c.you ? under : ' · listen'),
        you: c.you,
        on: bar >= 0 && Math.floor(b / n) === first + k
      };
    });
  }
  if (J.band === 'solos') {
    const cur = Math.floor(b / formBars),
      len = Math.max(1, J.order.length),
      first = Math.floor(cur / len) * len;
    return J.order.map((who, k) => ({
      label: who === 'you' ? 'You' : who === 'drums' ? 'Drums break' : memberName(who),
      sub: who === 'you' ? 'your chorus' : 'a chorus · comp or listen',
      you: who === 'you',
      on: bar >= 0 && cur === first + k
    }));
  }
  if (J.band === 'shape') {
    const plan = shapePlan(J, formBars),
      cur = plan.find(x => b < x.start + x.bars) || plan[plan.length - 1];
    return plan.map(s => ({
      label: s.name,
      sub: (s.who.includes('L') ? 'solo' : s.who.includes('C') ? 'your part' : 'lay out') + ` · ${s.bars} bars · ` + '●'.repeat(s.level),
      you: s.who.includes('L'),
      on: bar >= 0 && s === cur
    }));
  }
  return [];
}
const memberName = (id: string): string => (JAM_MEMBERS.find(m => m[0] === id) || ['', 'Band'])[1];
/** What the band is doing, in a sentence, for the line under the Jam controls. */
export function bandText(J: JamPlan, bar: number, formBars: number): string {
  const n = tradeLen(J, formBars);
  if (n) {
    const len = J.tlen === 'chorus' ? 'a chorus' : n === 1 ? '1 bar' : `${n} bars`,
      what = J.tlen === 'chorus' ? 'choruses' : `${n}s`,
      under =
        J.under === 'drums'
          ? ' over the drums alone'
          : J.under === 'rhythm'
            ? ' over bass and drums'
            : J.under === 'none'
              ? ' with nobody under you'
              : ' while the band comps',
      who = J.answer === 'auto' ? 'the band’s lead' : J.answer === 'drums' ? 'the drummer' : `the ${memberName(J.answer).toLowerCase()}`;
    return (
      `Trading ${what}: ` +
      (J.first === 'band'
        ? `${who} plays ${len} first, then you answer${under}. `
        : `you play ${len}${under}, then ${who} answers for as long. `) +
      'In the band’s bars, stop and listen: answer what it played, do not talk over it.'
    );
  }
  if (J.band === 'stop')
    return (
      'Stop time: the band hits beat 1 of each bar and leaves the rest to you' +
      (formBars >= 4 ? '; it comes back in for the last bar of the form.' : '.') +
      ' Keep the time yourself: the silence is where it drifts.'
    );
  if (J.band === 'solos') {
    const who = soloistAt(J, Math.floor(Math.max(0, bar) / formBars));
    return (
      `A chorus each, in turn: ${J.order.map(o => (o === 'you' ? 'you' : o === 'drums' ? 'drums break' : memberName(o).toLowerCase())).join(', ')}, and round again. ` +
      (who === 'you'
        ? `${bar >= 0 ? 'Now' : 'First'}: your chorus.`
        : `${bar >= 0 ? 'Now' : 'First'}: the ${who === 'drums' ? 'drums break' : memberName(who).toLowerCase() + ' solo'}. Play your part under it, or lay out.`)
    );
  }
  if (J.band === 'shape') {
    const plan = shapePlan(J, formBars),
      s = plan.find(x => Math.max(0, bar) < x.start + x.bars) || plan[plan.length - 1],
      total = endBar(J, formBars);
    return `A long jam in ${plan.length} section${plan.length === 1 ? '' : 's'}, ${total} bars, then the ending. ${bar >= 0 ? 'Now' : 'First'}: ${s.name}. ${s.tip}`;
  }
  return '';
}
/** How the tune will end, in a sentence. */
export function endText(J: Pick<JamState, 'band' | 'shape' | 'choruses' | 'ending'>, formBars: number): string {
  const end = endBar(J, formBars),
    tb = tagBars(J.ending, formBars),
    when =
      J.band === 'shape'
        ? 'After the last section'
        : end < Infinity
          ? `After ${J.choruses} ${J.choruses === 1 ? 'time' : 'times'} through the form`
          : 'When you press Last time, at the end of that time through the form,';
  const how = tb
    ? `the band plays the last ${tb === 1 ? 'bar' : tb + ' bars'} twice more (three times in all) and stops on the home chord`
    : J.ending === 'rit'
      ? 'the band slows down through the last two bars and holds the home chord'
      : J.ending === 'hold'
        ? 'the band lands on the home chord and holds it for two bars'
        : 'the band lands on the home chord and stops';
  return `${when} ${how}.`;
}

/* ---------------- The band around the player's role ---------------- */
/** The band as it plays for a player in this role: that member of the band sits out. The saved roles are not touched.
 *  lead: the lead run of the instrument on show sits out (as the Improvise page has always done). */
export function roleCtx(c: PG.ProgCtx, role: string): PG.ProgCtx {
  if (role === 'rhythm') return { ...c, prog: { ...c.prog, parts: { ...c.prog.parts, guitar: { ...c.prog.parts.guitar, role: 'off' } } } };
  if (role === 'keys') return { ...c, prog: { ...c.prog, parts: { ...c.prog.parts, keys: { ...c.prog.parts.keys, role: 'off' } } } };
  if (role === 'bass') return { ...c, prog: { ...c.prog, bass: 'off' } };
  return IM.soloCtx(c);
}
/** The band for this jam: the player's chair empty, then each member as the jam sets it. In: it plays, whatever the role and
 *  the Band pages say (a guitar or keys that is off there plays chords; a bass that is off plays root and fifth).
 *  Out: it is silent. The lead line Out: a guitar or keys that plays a lead run is silent. The saved band is not touched. */
export function jamCtx(c: PG.ProgCtx, J: Pick<JamState, 'role' | 'members'>): PG.ProgCtx {
  const x = roleCtx(c, J.role),
    m = J.members,
    parts = { guitar: { ...x.prog.parts.guitar }, keys: { ...x.prog.parts.keys } };
  let bass = x.prog.bass;
  (['guitar', 'keys'] as const).forEach(p => {
    if (m[p] === 'out') parts[p].role = 'off';
    else if (m[p] === 'in') parts[p].role = c.prog.parts[p].role === 'off' ? 'chords' : c.prog.parts[p].role;
    if (m.lead === 'out' && parts[p].role === 'run') parts[p].role = 'off';
  });
  if (m.bass === 'out') bass = 'off';
  else if (m.bass === 'in') bass = c.prog.bass === 'off' ? 'rootfifth' : c.prog.bass;
  return { ...x, minorV: true, prog: { ...x.prog, bass, parts } };
}
/** The member of the band that answers by default: the keys, unless the player is the keys. */
export const answerPart = (c: PG.ProgCtx, role: string): 'guitar' | 'keys' =>
  role === 'keys' || (role === 'lead' && c.inst === 'keys') ? 'guitar' : 'keys';
/** The member whose lead line a band solo is taken from: the soloist itself when it is the guitar or the keys; for a bass solo
 *  (its notes are brought down to the bass) and for 'auto', the member that answers by default. */
export const linePart = (c: PG.ProgCtx, role: string, solo: string): 'guitar' | 'keys' =>
  solo === 'guitar' || solo === 'keys' ? solo : answerPart(c, role);
/** The band with one member playing a lead line: the plan this gives holds the solos for the band's bars. */
export function answerCtx(c: PG.ProgCtx, role: string, part: 'guitar' | 'keys' = answerPart(c, role)): PG.ProgCtx {
  return { ...c, minorV: true, prog: { ...c.prog, parts: { ...c.prog.parts, [part]: { ...c.prog.parts[part], role: 'run' } } } };
}
/** Who sits out, in words. */
export function sitsOut(S: AppState): string {
  const r = roleOf(S),
    P = S.prog;
  if (r === 'rhythm')
    return P.parts.guitar.role === 'off'
      ? 'The band has no guitar: the chords are yours.'
      : 'The band’s guitar sits out: the chords are yours.';
  if (r === 'keys')
    return P.parts.keys.role === 'off' ? 'The band has no keys: that chair is yours.' : 'The band’s keys sit out: that chair is yours.';
  if (r === 'bass')
    return P.bass === 'off' ? 'The band has no bass: the bottom is yours.' : 'The band’s bass sits out: the bottom is yours.';
  const own = S.inst === 'keys' ? 'keys' : S.inst === 'guitar' ? 'guitar' : null;
  return own && P.parts[own].role === 'run' ? `The band’s ${own} lead sits out: the solo is yours.` : ''; // (the whole band under a soloist is how the page has always been: nothing to say)
}

/* ---------------- The notes for a role ---------------- */
/** The notes a rhythm guitarist, a bass player or a keyboard player needs over a chord. hot: the ones to mark as squares. */
export interface RoleNotes {
  notes: { pc: PitchClass; n: string; iv: string; hot: boolean; root: boolean }[];
  cap: string;
}
/** Over chord i of the progression. Rhythm guitar and keys: the chord's notes, its 3rd and 7th marked (they are the chord;
 *  the bass has the root). Bass: the root and 5th, and marked, the note a fret below the next root. Lead: null (the Improvise
 *  page's own notes are used). */
export function roleNotes(P: ProgState, i: number, role: string): RoleNotes | null {
  const c = IM.chordInfo(P, i);
  if (!c || role === 'lead' || !JAM_ROLES.some(r => r[0] === role)) return null;
  if (role === 'bass') {
    const nx = IM.nextInfo(P, i),
      nm = IM.naming(P, c),
      fifth = c.tones.find(t => t.iv === '5' || t.iv === 'b5' || t.iv === '#5'),
      notes = [{ pc: c.rpc, n: T.pretty(c.root), iv: '1', hot: false, root: true }];
    if (fifth) notes.push({ pc: fifth.pc, n: fifth.n, iv: fifth.iv, hot: false, root: false });
    let cap = `${c.name}: its root ${T.pretty(c.root)}` + (fifth ? ` and ${fifth.role} ${fifth.n}` : '') + '.';
    if (nx && nx.rpc !== c.rpc) {
      const ap = (nx.rpc + 11) % 12;
      if (!notes.some(n => n.pc === ap)) notes.push({ pc: ap, n: nm(ap).n, iv: nm(ap).civ, hot: true, root: false });
      else notes.forEach(n => (n.hot = n.hot || n.pc === ap));
      cap += ` Square: ${nm(ap).n}, a fret below ${T.pretty(nx.root)}, the next root: play it on the last beat to lead in.`;
    }
    return { notes, cap };
  }
  const hot = [c.third, c.seventh].filter((t): t is IM.Tone => !!t);
  return {
    notes: c.tones.map(t => ({ pc: t.pc, n: t.n, iv: t.iv, hot: hot.some(h => h.pc === t.pc), root: t.pc === c.rpc })),
    cap:
      `${c.name}: ${c.tones.map(t => t.n).join(', ')}.` +
      (hot.length
        ? ` Squares: ${hot.map(t => `${t.n}, the ${t.role}`).join(', and ')}. With a bass player these are enough: the root is taken.`
        : '')
  };
}

/* ---------------- The Jamming sheet ---------------- */
const UNDER_SOLO: Record<Role, string> = {
  rhythm: 'Halve what you play. Smaller shapes, and stay out of the soloist’s register.',
  lead: 'Stop, or hold one long quiet note per chord. Listen for something to quote when your turn comes.',
  bass: 'Keep the root on 1 and the form clear. Follow the soloist’s volume, not their busyness. Do not solo under a solo.',
  keys: 'Comp in the gaps. If the guitar is comping too, one of you sits out: agree with a look.'
};
const DRUMS_UNDER_SOLO = 'Keep the pulse and come down in volume first. Fills only in the gaps between the soloist’s phrases.';
/** The Jamming sheet of the reference panel: the form in play and each player's job on it, then how a jam is run. */
export function sheet(S: AppState): ImpSheet {
  const f = formOf(S),
    r = roleOf(S),
    key = S.prog.key;
  const tips: NonNullable<ImpSheet['tips']> = [
    {
      head: 'Call the tune',
      text: 'Say four things before you start: the form, the key, the feel, and how it begins. “Blues in A, shuffle, from the five. One bar in.”'
    },
    {
      head: 'Start together',
      text: 'Whoever calls the tune counts it in, at the tempo of the tune, out loud: one bar for a fast tune, two for a slow one. Or the drums play four bars and everyone joins.'
    },
    {
      head: 'End together',
      text: 'Agree on the default before you start: play the form to its end and stop on beat 1 of the next bar, short. A raised fist during the last chorus means “this is the last time”.'
    },
    {
      head: 'Other endings',
      text: 'Tag: repeat the last two bars three times, then stop on the 1 (three fingers up). Slow down: the last two bars get slower and the leader cuts the final chord off. A fade is for recordings.'
    },
    {
      head: 'Hand signals',
      text: 'Common ones, not a standard. Pointing at you: your solo, from the next chorus. Patting the head: back to the head, the tune from the top. Raised fist: end at the close of this chorus. Finger circling: once more round. Flat hand pressing down: quieter, not slower. Four fingers, or eight: trade fours, or eights. Fingers up or down before a tune: the key, that many sharps (up) or flats (down).'
    },
    {
      head: 'When you are lost',
      text: 'Stop playing: silence is never a wrong note. Find the 1: listen for the kick and tap your foot until you are sure. Find the root: the bass plays it on most 1s; hum it. Find the top: wait for the home chord or the turnaround and count from there. Come back in small: one note, the root or the 5th of the key, on beat 1.'
    },
    { head: `While someone else solos, as ${roleName(r).toLowerCase()}`, text: UNDER_SOLO[r] },
    {
      head: 'While someone else solos, the others',
      text: (Object.keys(UNDER_SOLO) as Role[])
        .filter(x => x !== r)
        .map(x => `${roleName(x)}: ${UNDER_SOLO[x]}`)
        .concat('Drums: ' + DRUMS_UNDER_SOLO)
        .join(' ')
    },
    {
      head: 'Trading',
      text: 'Fours or eights: one player takes that many bars, the next answers, round the band or against the drummer. Keep the form going in your head through the other player’s bars, and start your answer from what you just heard.'
    },
    {
      head: 'Keys people call',
      text: 'E, A, D and G are guitar and bass keys: the open strings are the roots. C, F, B♭ and E♭ are keys and horn keys: trumpets and saxophones are built in B♭ and E♭, so flat keys are their easy ones. A singer decides: the key that suits the voice wins. Practise a tune in two keys.'
    },
    {
      head: 'Good manners',
      text: 'Tune before you play, silently. Play at the volume where you can hear everyone else. Two choruses, then hand it on: look at the next player. No noodling between tunes. If you call the tune, you count it in and you end it. The bass player and the drummer get a solo if they want one: ask with a look.'
    }
  ];
  const rows = f
    ? JAM_ROLES.map(([id, name]) => ({
        sel: -1,
        cur: id === r,
        cells: [[[{ b: name }]], f.roles[id as Role].map(l => [fill(l, key)])]
      })).concat({ sel: -1, cur: false, cells: [[[{ b: 'Drums' }]], f.drums.map(l => [fill(l, key)])] })
    : [];
  return {
    title: f ? `Jamming: ${f.name}` : 'Jamming',
    intro: f
      ? `${fill(f.line, key)}. ${fill(f.what, key)}`
      : 'Choose a form under “Jam on” to see each player’s job on it here. What follows holds for any tune.',
    table: f ? { head: ['Player', 'What to do'], rows } : null,
    paras: [],
    tips
  };
}
/** The three things to do on the form in play, for the player's role (none when no form is in play). */
export function roleLines(S: AppState): string[] {
  const f = formOf(S);
  return f ? f.roles[roleOf(S)].map(l => fill(l, S.prog.key)) : [];
}

/* ---------------- The Jam page's controls ---------------- */
/** What the controls read besides the settings: where the band is, and the saved lists. */
export interface JamNow {
  playing: boolean;
  /** counting in, in the form, in the tag or on the last chord; the bar sounding; "last time" has been called */
  jam?: { phase: string; bar: number; armed: boolean } | null;
  /** the last change can be taken back */
  undo?: boolean;
  jams?: SavedJam[];
  name?: string;
  grooves?: Groove[];
  /** the practice routine, while its clock runs */
  routine?: JB.RoutineNow | null;
}
const chips = (list: string[][], cur: string): ChipItem[] => list.map(([value, label]) => ({ value, label, on: cur === value }));
const opts = (list: string[][]): Opt[] => list.map(([v, l]): Opt => [v, l]);
/** The member's state in words, for the line beside its In / Out / Auto chips. */
function memberNote(S: AppState, id: string): string {
  const J = S.jam,
    P = S.prog,
    set = J.members[id],
    c = jamCtx({ prog: P, inst: S.inst } as PG.ProgCtx, J);
  if (set === 'out') return 'silent for this jam';
  if (id === 'drums') return P.mix.drums.m ? 'muted in the Mix' : 'plays the groove';
  if (id === 'bass')
    return c.prog.bass === 'off' ? (J.role === 'bass' ? 'sits out: the bass is you' : 'off on its Band page') : 'plays its line';
  if (id === 'lead') return set === 'in' ? 'a member of the band solos throughout' : 'only when it is the band’s turn';
  const r = c.prog.parts[id as 'guitar' | 'keys'].role,
    mine = (id === 'guitar' && J.role === 'rhythm') || (id === 'keys' && J.role === 'keys');
  return r === 'off'
    ? mine && set !== 'in'
      ? 'sits out: that chair is yours'
      : 'off on its Band page'
    : r === 'run'
      ? 'plays a lead run'
      : 'plays chords';
}
/** Everything the Jam page's controls show: the main row, the three groups and where the jam is. */
export function controls(S: AppState, now: JamNow): JamTopProps {
  const J = S.jam,
    P = S.prog,
    f = formOf(S),
    bars = barsOf(P.items),
    jn = now.playing && now.jam ? now.jam : null,
    bar = jn && jn.phase === 'form' ? jn.bar : -1,
    role = roleName(J.role),
    plan = shapePlan(J, bars),
    trading = J.band === 'trade',
    kpc = T.pc(P.key);
  const libAt = f
      ? -1
      : PRESETS.findIndex(
          p =>
            p.name === P.from &&
            p.items.length === P.items.length &&
            p.items.every(([semi, q], i) => P.items[i].semi === semi && P.items[i].q === q)
        ),
    forms: (Opt | OptGroup)[] = [
      {
        label: 'Yours',
        items: [['', libAt >= 0 || f ? 'The session’s chords as they are' : `The session’s chords${P.from ? ` (${P.from})` : ''}`]]
      },
      { label: 'Jam forms', items: formOpts() },
      { label: 'Library progressions', items: PRESETS.map((p, i): Opt => ['lib:' + i, p.name]) }
    ];
  const gname = S.groove.name,
    gi = GROOVES.findIndex(g => g.name === gname),
    si = (now.grooves || []).findIndex(g => g.name === gname),
    grooves: Opt[] = GROOVES.map((g, i): Opt => ['g' + i, g.name]).concat(
      (now.grooves || []).map((g, i): Opt => ['s' + i, g.name + ' (saved)'])
    );
  if (gi < 0 && si < 0) grooves.unshift(['', gname + ' (yours)']);
  const end = endBar(J, bars),
    open: Record<string, boolean> = {};
  ['parts', 'band', 'trade', 'shape', 'saved'].forEach(g => (open[g] = J.open.includes(g)));
  const parts = JP.controls(S);
  const inout = Object.keys(J.members).filter(k => J.members[k] !== 'auto');
  const long = endBar({ ...J, band: 'shape' }, bars);
  return {
    form: { value: f ? f.id : libAt >= 0 ? 'lib:' + libAt : '', options: forms },
    role: { value: J.role, options: opts(JAM_ROLES) },
    band: { value: J.band, options: bandOpts() },
    playing: now.playing,
    hasChords: P.items.length > 0,
    open,
    sums: {
      parts: parts.sum,
      band:
        `${T.pretty(P.key)} · ${P.tempo} bpm · ${gname}` +
        (inout.length ? ' · ' + inout.map(k => `${memberName(k).toLowerCase()} ${J.members[k]}`).join(', ') : ''),
      trade: trading
        ? `Trading ${J.tlen === 'chorus' ? 'choruses' : J.tlen + 's'}, ${J.first === 'band' ? 'the band first' : 'you first'}`
        : J.band === 'solos'
          ? 'Solos: ' + J.order.map(o => (JAM_SOLOISTS.find(x => x[0] === o) || ['', o])[1]).join(' → ')
          : 'Off',
      shape:
        (J.band === 'shape'
          ? `Long jam, ${end} bars`
          : end < Infinity
            ? `${J.choruses} ${J.choruses === 1 ? 'chorus' : 'choruses'}`
            : 'Until you stop it') +
        ` · ${(JAM_ENDINGS.find(x => x[0] === J.ending) || JAM_ENDINGS[0])[1].toLowerCase()}` +
        (J.count ? ` · count ${J.count}` : ''),
      saved: (now.jams || []).length ? `${(now.jams || []).length} saved` : 'None saved yet'
    },
    key: {
      value: T.ROOTS[kpc].includes(P.key) ? P.key : T.ROOTS[kpc][0],
      options: T.ROOTS.flatMap(names => names.map((n): Opt => [n, T.pretty(n)]))
    },
    keyName: IM.keyName(P),
    keyIn: chips(JAM_KEYIN, J.keyIn),
    usual: f ? `${f.name} is usually called in ${T.pretty(f.key)}.` : '',
    tempo: P.tempo,
    groove: { value: gi >= 0 ? 'g' + gi : si >= 0 ? 's' + si : '', options: grooves },
    feel: { value: JB.feelOf(S), options: JB.feelOpts() },
    bass: { value: P.bass, options: opts(BASSLINES) },
    members: JAM_MEMBERS.map(([id, label]) => ({
      id,
      label,
      items: JAM_INOUT.map(([v, l]): ChipItem => ({ value: id + '|' + v, label: l, on: J.members[id] === v })),
      note: memberNote(S, id)
    })),
    trading,
    solos: J.band === 'solos',
    tlen: chips(JAM_TLENS, J.tlen),
    first: chips(
      [
        ['you', 'You start'],
        ['band', 'The band starts']
      ],
      J.first
    ),
    answer: { value: J.answer, options: opts(JAM_ANSWERS) },
    under: chips(JAM_UNDER, J.under),
    order: J.order.map(o => (JAM_SOLOISTS.find(x => x[0] === o) || ['', o])[1]),
    soloists: opts(JAM_SOLOISTS),
    shapeOn: J.band === 'shape',
    shape: SECTIONS.map((sec, i) => {
      const x = J.shape[i],
        p = plan.find(y => y.name === sec[0]);
      return {
        i,
        name: sec[0],
        on: x.on,
        who: sec[2].includes('L') ? 'you solo' : sec[2].includes('C') ? 'everyone, no solo' : 'drums and bass',
        len: x.len,
        level: String(x.level),
        bars: p ? `${p.bars} bars` : 'left out'
      };
    }),
    lens: opts(JAM_SLENS),
    levels: [1, 2, 3, 4, 5].map((n): Opt => [String(n), '●'.repeat(n)]),
    shapeBars: `${long} bars in all` + (bars > 1 && long % bars === 0 ? ` (${long / bars} times through the form)` : ''),
    count: chips(JAM_COUNTS, String(J.count)),
    ending: { value: J.ending, options: opts(JAM_ENDINGS) },
    choruses: {
      value: String(J.choruses),
      options: JAM_CHORUSES.map((n): Opt => [String(n), n ? `${n} ${n === 1 ? 'chorus' : 'choruses'}, then end` : 'Until I stop it']),
      disabled: J.band === 'shape'
    },
    endText: P.items.length ? endText(J, bars) : '',
    lane: P.items.length ? lane(J, bar, bars) : [],
    text: [sitsOut(S), P.items.length ? bandText(J, bar, bars) : ''].filter(Boolean).join(' '),
    phase: jn ? jn.phase : '',
    countBars: J.count,
    armed: !!jn && jn.armed,
    canEnd: now.playing && !!jn && jn.phase === 'form',
    undo: !!now.undo,
    head: f ? `${role} on ${f.name}` : '',
    lines: roleLines(S),
    routine: JB.routineLine(now.routine),
    saved: (now.jams || []).map((j, i) => ({
      i: String(i),
      name: j.name,
      meta: `${T.pretty(j.key as NoteName)} · ${j.tempo} bpm · ${roleName(j.jam.role).toLowerCase()}`
    })),
    name: now.name || '',
    parts
  };
}
/** The forms for the "Jam on" dropdown, and the bands for "The band". */
export const formOpts = (): [string, string][] => JAM_FORMS.map(([id, name]): [string, string] => [id, name]);
export const bandOpts = (): [string, string][] => JAM_BANDS.map(([id, name]): [string, string] => [id, name]);
