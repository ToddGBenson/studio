/* Studio — the drum and bass playbook: what each part of the kit and each note of a bass line is for, how the two work as one
   rhythm section, what to play for a feeling, how a jam grows, and a twenty-minute routine. It is shown as sheets of the Jam
   page's reference panel and as cheat sheets on the Drums and Bass pages; a feel can also set the band's groove and bass line.
   Pure functions over plain data: no DOM, no audio. */
import { BASSLINES, GROOVES, JAM_SHEETS } from './data';
import type { AppState } from './state';
import type { CheatProps, ImpSheet, Opt, Rich } from './ui/types';

/* ---------------- The drummer ---------------- */
/** Each part of the kit: its job in one word, and what to try with it. */
export const KIT_JOBS: [string, string, string][] = [
  ['Kick', 'Foundation', 'Follow the accents of the bass and the riff. Try moving one hit off the beat.'],
  ['Snare', 'Attitude', 'Start with a backbeat on 2 and 4. Then half-time, ghost notes, or a rim click.'],
  ['Hi-hat', 'Momentum', 'Quarters, eighths or sixteenths, accents, and how open it is: these set the energy.'],
  ['Ride', 'Flow', 'A wider, more sustained sound than the hi-hat. Move to it when the music opens up.'],
  ['Crash', 'Emphasis', 'Marks arrivals, resolutions and changes of section. Nowhere else.'],
  ['Toms', 'Expression', 'Rhythmic motifs, fills, tension and movement.']
];
export const DRUM_HABITS = [
  'Set up a simple groove you can repeat.',
  'Change one part of the kit at a time.',
  'Get louder or quieter before you get busier.',
  'Accent the phrases that matter in the music.',
  'Use a fill to answer a melody, not to cover it.',
  'Try half-time and double-time over the same tempo.',
  'Build tension before a change of section.',
  'Leave hits out: silence is part of the rhythm.',
  'Keep the pulse when the others experiment.',
  'Come back to the first groove after a variation.'
];

/* ---------------- The bass player ---------------- */
/** Each note or technique of a bass line: its job in one word, and what it does. */
export const BASS_JOBS: [string, string, string][] = [
  ['Root', 'Foundation', 'Says which chord this is. Play it where the chord changes.'],
  ['Fifth', 'Stability', 'Movement without changing the harmony.'],
  ['Third', 'Character', 'Says whether the chord is major or minor.'],
  ['Seventh', 'Colour', 'Tension that belongs to the chord.'],
  ['Octave', 'Energy', 'Lift, and a change of register.'],
  ['Scale notes', 'Movement', 'Join one chord tone to the next as a melody.'],
  ['Chromatic notes', 'Tension', 'A fret above or below the target, briefly, then resolve onto it.'],
  ['Pedal note', 'Continuity', 'One note held under chords that change.'],
  ['Ghost notes', 'Percussion', 'Muted notes for rhythmic texture.'],
  ['Rests', 'Space', 'Let the other instruments breathe.']
];
export const BASS_HABITS = [
  'Play the roots before you explore.',
  'Lock in with the kick’s important accents.',
  'Make a rhythmic motif people can recognise.',
  'Try the same notes long, then short.',
  'Join chords with walking or approach notes.',
  'Try lines that rise and lines that fall.',
  'Answer a melody; do not compete with it.',
  'Slides, hammer-ons and pull-offs add expression.',
  'Change octave or register for contrast.',
  'Go back to the root when the music needs to settle.'
];
/** What each of the band's bass lines is for, in the cheat sheet's words. */
const LINE_JOBS: Record<string, string> = {
  root: 'Roots only: the foundation, and all the space there is.',
  quarters: 'Roots on every beat: foundation with a steady push.',
  rootfifth: 'Root and fifth: movement without changing the harmony.',
  walking: 'Scale and chromatic notes join each root to the next.',
  eighths: 'Repeated roots: the simplest way to raise the energy.',
  octaves: 'Root and octave: energy and lift.',
  arp: 'Root, third, fifth and octave: the third gives the chord its character.',
  bossa: 'Root and fifth in a long-short rhythm.',
  funk: 'Short notes and rests: the holes are part of the line.',
  reggae: 'Nothing on beat 1: the space is the feel.',
  halves: 'Two roots a bar: settled, with room for everyone else.',
  pedal: 'A pedal: the key note held under every chord, for continuity.',
  push: 'A three-note motif that repeats in every bar.',
  boogie: 'Chord tones and the sixth, walking up and back.',
  gallop: 'Driving repeated roots.',
  tumbao: 'Lands ahead of the beat: anticipation.',
  comp: 'Locks with the chords: one rhythm, two players.',
  kick: 'Locks with the kick: drums and bass as one voice.'
};
export const lineJob = (id: string): string => LINE_JOBS[id] || '';

/* ---------------- The two together ---------------- */
/** What the music needs, and what each of the two does about it. */
export const TOGETHER: [string, string, string][] = [
  ['Set the foundation', 'Simple kick and snare', 'Root notes'],
  ['Create movement', 'Syncopated kick', 'Syncopated notes'],
  ['Raise the energy', 'Faster subdivisions', 'Repeated notes and octaves'],
  ['Lower the energy', 'Closed hi-hat, softer snare', 'Sustained notes'],
  ['Build tension', 'Rolls and toms', 'Rising or chromatic lines'],
  ['Release tension', 'Kick and crash together', 'Land on the root'],
  ['Make space', 'Take hits out', 'Add rests'],
  ['Add detail', 'Ghost notes', 'Ghost and passing notes'],
  ['Change the atmosphere', 'Other cymbals, or the toms', 'Another register or articulation'],
  ['Keep it steady', 'The same backbeat', 'The same motif']
];

/* ---------------- Feels ---------------- */
/** A feeling to jam for: what the drums and the bass do, and the groove and bass line of the band that come nearest. */
export interface Feel {
  id: string;
  name: string;
  drums: string;
  bass: string;
  groove: string;
  line: string;
}
export const FEELS: Feel[] = [
  { id: 'relaxed', name: 'Relaxed', drums: 'Soft backbeat', bass: 'Warm, sustained notes', groove: 'Soft ballad', line: 'root' },
  {
    id: 'reflective',
    name: 'Reflective',
    drums: 'Sparse half-time',
    bass: 'Melodic lines that fall',
    groove: 'Half-time rock',
    line: 'halves'
  },
  { id: 'dreamy', name: 'Dreamy', drums: 'Cymbal swells', bass: 'Sustained notes and slides', groove: 'Jazz ballad', line: 'root' },
  { id: 'funky', name: 'Funky', drums: 'Syncopation and ghost notes', bass: 'Short, syncopated notes', groove: 'Funk 16ths', line: 'funk' },
  { id: 'aggressive', name: 'Aggressive', drums: 'Heavy kick and snare', bass: 'Driving eighth notes', groove: 'Rock', line: 'eighths' },
  {
    id: 'mysterious',
    name: 'Mysterious',
    drums: 'Floor toms and sparse cymbals',
    bass: 'Pedal tones',
    groove: 'Floor-tom rock',
    line: 'pedal'
  },
  { id: 'joyful', name: 'Joyful', drums: 'Bright, lively rhythm', bass: 'Melodic phrases that rise', groove: 'Motown soul', line: 'arp' },
  {
    id: 'dramatic',
    name: 'Dramatic',
    drums: 'Builds and crashes',
    bass: 'Octaves and strong resolutions',
    groove: 'Half-time rock',
    line: 'octaves'
  },
  {
    id: 'hypnotic',
    name: 'Hypnotic',
    drums: 'A groove that repeats',
    bass: 'A repeating ostinato',
    groove: 'Four on the floor',
    line: 'push'
  },
  {
    id: 'tense',
    name: 'Tense',
    drums: 'More and more rhythmic activity',
    bass: 'Chromatic movement',
    groove: 'Train beat',
    line: 'walking'
  }
];
export const feelById = (id: string): Feel | null => FEELS.find(f => f.id === id) || null;
const lineName = (id: string): string => (BASSLINES.find(b => b[0] === id) || ['', id])[1];
/** The feel the band is set to: its groove and its bass line both ('' none; a written jam part is not a feel's line). */
export const feelOf = (S: AppState): string =>
  S.jam.parts.bass ? '' : (FEELS.find(f => f.groove === S.groove.name && f.line === S.prog.bass) || { id: '' }).id;
/** The Feel dropdown of the Jam page. */
export const feelOpts = (): Opt[] => [['', 'Choose a feel…'] as Opt].concat(FEELS.map((f): Opt => [f.id, f.name]));
/** The groove of a feel, as the groove dropdowns name it ("g3"); '' when the groove is gone. */
export const feelGroove = (f: Feel): string => {
  const i = GROOVES.findIndex(g => g.name === f.groove);
  return i < 0 ? '' : 'g' + i;
};

/* ---------------- How a jam grows ---------------- */
export const LISTEN = [
  'the key and the chords',
  'the tempo and the time signature',
  'where the chords change and where they resolve',
  'the accents and the subdivision',
  'the mood',
  'the phrases, and what repeats',
  'the space that is left',
  'where the energy rises and falls'
];
export const CYCLE: [string, string][] = [
  ['Listen', 'Find out where the music is going.'],
  ['Establish', 'Play a simple foundation.'],
  ['Lock in', 'Get in time with the others.'],
  ['Repeat', 'Keep it until it is a groove people recognise.'],
  ['Explore', 'Make small changes.'],
  ['Respond', 'React to what the others play.'],
  ['Build', 'Add intensity and movement.'],
  ['Release', 'Resolve the tension, or simplify.'],
  ['Reset', 'Go back to the foundation.']
];
export const MOVES: [string, string][] = [
  ['Call and response', 'One instrument plays a phrase and another answers.'],
  ['Question and answer', 'Tension, then its resolution.'],
  ['Motif development', 'Repeat an idea and change it a little each time.'],
  ['Rhythmic displacement', 'Move a familiar pattern to another beat.'],
  ['Subdivision changes', 'Switch between quarters, eighths, sixteenths and triplets.'],
  ['Dynamic contrast', 'Quiet against loud.'],
  ['Anticipation', 'An accent or a note just before the change everyone expects.'],
  ['Layering', 'Bring parts in one at a time.'],
  ['Subtraction', 'Take parts out to make space.'],
  ['Breakdown', 'Strip the music back to its bare groove.'],
  ['Climax', 'Everything together at its most intense.'],
  ['Resolution', 'Back to a stable foundation.']
];
export const RULES = [
  'Listen as much as you play.',
  'Groove before complexity.',
  'Feel before technique.',
  'Intention before improvisation.',
  'Repetition before variation.',
  'Dynamics before speed.',
  'Conversation before self-expression.',
  'Simple when the arrangement is busy.',
  'Creative when the arrangement has space.',
  'Never give up the groove to show what you can do.',
  'Do not fear a mistake: explore it.',
  'Serve the music, not your instrument.'
];

/* ---------------- The routine ---------------- */
/** One stage of the practice routine: its length in minutes, what to do, and where in Studio to set it up. */
export interface Stage {
  name: string;
  min: number;
  text: string;
  hint: string;
}
export const ROUTINE: Stage[] = [
  { name: 'Foundation', min: 2, text: 'A simple drum groove and root notes, nothing else.', hint: 'Parts, Bass line: Roots.' },
  {
    name: 'Rhythm',
    min: 2,
    text: 'Kick and bass together: where they meet, and where one leaves room for the other.',
    hint: 'Bass line: With the kick. Move a kick on the Drums page and hear the bass follow.'
  },
  {
    name: 'Variation',
    min: 2,
    text: 'The same notes in other subdivisions: quarters, eighths, sixteenths, triplets.',
    hint: 'Bass line: Root quarters, then Driving 8ths.'
  },
  {
    name: 'Melody',
    min: 2,
    text: 'Add chord tones and passing notes to the bass.',
    hint: 'The instrument shows: guide notes. Bass line: Arpeggiated, then Walking.'
  },
  {
    name: 'Conversation',
    min: 2,
    text: 'Fills and answers: play a phrase, leave a gap, answer what you hear.',
    hint: 'Trading and solos: Trades with you, 2 bars each side.'
  },
  {
    name: 'Texture',
    min: 2,
    text: 'Change the cymbals, the articulation and the tone.',
    hint: 'Kit sound on the Drums page; Sound on the Bass page.'
  },
  {
    name: 'Dynamics',
    min: 2,
    text: 'Build the energy and bring it down again, without changing the tempo.',
    hint: 'Shape and ending: the long jam builds, drops and rebuilds.'
  },
  { name: 'Free jam', min: 6, text: 'Use all of it as it comes.', hint: 'Record it if you can: a phone is enough.' }
];
export const ROUTINE_MIN = ROUTINE.reduce((a, s) => a + s.min, 0);
/** Where a routine started at t0 is at time now (both in milliseconds): the stage, the seconds left in it, or done. */
export interface RoutineNow {
  stage: number;
  left: number;
  done: boolean;
}
export function routineAt(t0: number, now: number): RoutineNow {
  let s = Math.max(0, Math.floor((now - t0) / 1000));
  for (let i = 0; i < ROUTINE.length; i++) {
    const len = ROUTINE[i].min * 60;
    if (s < len) return { stage: i, left: len - s, done: false };
    s -= len;
  }
  return { stage: ROUTINE.length - 1, left: 0, done: true };
}
/** The start time that puts a routine at the top of stage i at time now. */
export const routineFrom = (i: number, now: number): number => now - ROUTINE.slice(0, i).reduce((a, s) => a + s.min, 0) * 60000;
export const clockText = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
/** The line the Jam page shows while the routine runs. */
export function routineLine(
  r: RoutineNow | null | undefined
): { n: number; of: number; name: string; text: string; hint: string; left: string } | null {
  if (!r || r.done) return null;
  const st = ROUTINE[r.stage];
  return { n: r.stage + 1, of: ROUTINE.length, name: st.name, text: st.text, hint: st.hint, left: clockText(r.left) };
}

/* ---------------- The cheat sheets of the Drums and Bass pages ---------------- */
export const drumCheat = (): CheatProps => ({
  title: 'Drummer’s cheat sheet',
  head: ['Part of the kit', 'Its job', 'Try'],
  rows: KIT_JOBS,
  habits: DRUM_HABITS,
  foot: 'The drummer sets the pulse, the momentum and the energy. More on the Jam page, in its Reference panel.'
});
export const bassCheat = (): CheatProps => ({
  title: 'Bass player’s cheat sheet',
  head: ['Note or technique', 'Its job', 'What it does'],
  rows: BASS_JOBS,
  habits: BASS_HABITS,
  foot: 'The bass sets the harmony, the groove and the direction. More on the Jam page, in its Reference panel.'
});

/* ---------------- The sheets of the Jam page's reference panel ---------------- */
const row = (cells: string[], cur = false) => ({ sel: -1, cur, cells: cells.map((c, i): Rich[] => [i ? [c] : [{ b: c }]]) });
/** One sheet of the playbook; null for the Jamming sheet, which jam.ts writes. */
export function sheet(S: AppState, id: string, routine?: RoutineNow | null): ImpSheet | null {
  const bassist = S.jam.role === 'bass';
  switch (id) {
    case 'drums':
      return {
        title: 'Drums',
        intro: 'The drummer sets the pulse, the momentum and the energy. Each part of the kit has one job.',
        table: { head: ['Part', 'Job', 'Try'], rows: KIT_JOBS.map(r => row(r)) },
        paras: [],
        tips: DRUM_HABITS.map((h, i) => ({ head: String(i + 1), text: h }))
      };
    case 'bass':
      return {
        title: 'Bass',
        intro: 'The bass sets the harmony, the groove and the direction. Each note of a line has a job.',
        table: { head: ['Note', 'Job', 'What it does'], rows: BASS_JOBS.map(r => row(r)) },
        paras: [],
        tips: BASS_HABITS.map((h, i) => ({ head: String(i + 1), text: h }))
      };
    case 'both':
      return {
        title: 'Drums and bass',
        intro: 'One rhythm section with two voices. When one of you gets adventurous, the other holds the foundation.',
        table: { head: ['The music needs', 'Drums', 'Bass'], rows: TOGETHER.map(r => row(r)) },
        paras: [
          {
            muted: true,
            text: bassist
              ? ['You have the bass chair: read the Bass column as yours, and listen for the Drums column in the groove.']
              : [
                  'To hear the two lock, choose the bass line ',
                  { b: 'With the kick' },
                  ' under Parts: the bass plays wherever the bass drum does.'
                ]
          }
        ]
      };
    case 'feel': {
      const cur = feelOf(S);
      return {
        title: 'Feel',
        intro:
          'Decide what the jam should feel like, then play for that. “Set the band” chooses the nearest groove and bass line; the tempo and the chords stay.',
        table: null,
        paras: [
          {
            muted: true,
            text: [
              'The band can only come near a feeling. Slides, swells and builds are yours to add: see ',
              { b: 'Shape and ending' },
              ' for a jam that builds and drops.'
            ]
          }
        ],
        tips: FEELS.map(f => ({
          head: f.name,
          text: `Drums: ${f.drums.toLowerCase()}. Bass: ${f.bass.toLowerCase()}. Sets ${f.groove} and ${lineName(f.line)}.`,
          action: 'jamfeel',
          value: f.id,
          on: cur === f.id,
          button: cur === f.id ? 'Set' : 'Set the band'
        }))
      };
    }
    case 'grow':
      return {
        title: 'Growing a jam',
        intro: `Listen before you play. Do not start with everything you know: find out what the music needs. Listen for ${LISTEN.join('; ')}.`,
        table: { head: ['The cycle', 'What you do'], rows: CYCLE.map((r, i) => row([`${i + 1}. ${r[0]}`, r[1]])) },
        paras: [{ muted: true, text: ['The cycle goes round for as long as the jam lasts. Under it: ways to develop what you have.'] }],
        tips: MOVES.map(([head, text]) => ({ head, text }))
      };
    case 'rules':
      return {
        title: 'The rules',
        intro:
          'The drummer has the pulse, the momentum and the energy. The bass player has the harmony, the groove and the direction. Together they make the room everyone else plays in.',
        table: null,
        paras: [],
        tips: RULES.map((r, i) => ({ head: String(i + 1), text: r }))
      };
    case 'routine': {
      const on = !!routine && !routine.done;
      return {
        title: 'Routine',
        intro: `${ROUTINE_MIN} minutes over a loop of four chords, in ${ROUTINE.length} stages. Studio keeps the time and tells you when to move on.`,
        table: null,
        paras: [{ muted: true, text: ['Afterwards, listen back for ideas that could become a groove, a riff or a song.'] }],
        tips: [
          {
            head: on ? `Running: stage ${(routine as RoutineNow).stage + 1} of ${ROUTINE.length}` : `${ROUTINE_MIN} minutes`,
            text: on
              ? `${clockText((routine as RoutineNow).left)} left in this stage.`
              : 'Starts the clock, and the band if it is not playing.',
            action: 'jamroutine',
            value: on ? 'stop' : 'start',
            on,
            button: on ? 'Stop the routine' : 'Start the routine'
          }
        ].concat(
          ROUTINE.map((st, i) => ({
            head: `${i + 1}. ${st.name} · ${st.min} min`,
            text: `${st.text} ${st.hint}`,
            action: 'jamroutine',
            value: 'go|' + i,
            on: on && (routine as RoutineNow).stage === i,
            button: on && (routine as RoutineNow).stage === i ? 'Now' : 'From here'
          }))
        )
      };
    }
  }
  return null;
}
/** The chips that choose a sheet. */
export const sheetChips = (cur: string) => JAM_SHEETS.map(([value, label]) => ({ value, label, on: cur === value }));
