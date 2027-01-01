/* What each interface component is given to draw. Buttons carry the action name the app listens for
   (data-a) and its value (data-v), so clicks reach the app's existing handlers. */
import type { Score } from '../notation';

/** A section switch in the panel bar. */
export interface PanelChip {
  action: string;
  id: string;
  label: string;
  on: boolean;
}
export interface PanelBarProps {
  chips: PanelChip[];
}

/** One chord of the progression in the session strip. fits: null when the page has no scale to compare with.
    own: the player chose this chord's shape (not the automatic one). */
export interface SessionChord {
  numeral: string;
  name: string;
  fits: boolean | null;
  own: boolean;
}
export interface SessionProps {
  /** 'p-ideas' or 'p-build' when that section is showing (its button in the strip is down), else '' */
  tool: string;
  chords: SessionChord[];
  /** "C major · 92 bpm" */
  summary: string;
  /** the scale the chords are checked against, e.g. "C Dorian" */
  scaleName: string;
  /** selected chord, and the one sounding now (-1 when stopped) */
  sel: number;
  now: number;
  playing: boolean;
  loop: boolean;
  /** on the Progression page, where the instrument follows the session */
  page: boolean;
  follow: string;
  followOpts: [string, string][];
  /** the chord whose voicing pop-up is open, or -1 */
  pop: number;
  /** fretted instrument: chords have shapes to choose */
  canVoice: boolean;
  /** the key's pop-over (the circle of fifths) is open */
  keyOpen?: boolean;
  /** the key on its own, for the narrow strip: "C major" */
  keyName?: string;
  /** a song from the Song map is playing: the strip shows the chords of its section, and the mini-map under them */
  song?: MiniMap | null;
}
/** The mini-map of a song that is playing: its sections as blocks whose widths follow their bars, the playhead as a
 *  share of the whole (0 to 1), where the band is in words, and the bar out of the total. */
export interface MiniMap {
  name: string;
  secs: { kind: string; name: string; w: number; on: boolean }[];
  pos: number;
  here: string;
  bar: string;
}

export interface RigProps {
  inst: 'guitar' | 'bass' | 'keys';
  open: boolean;
  tuningName: string;
  tuningId: string;
  /** [id, "Standard · E A D G B E"] */
  tunings: [string, string][];
  frets: number;
  lefty: boolean;
}
/** The rail: the Rig facts plus which page ("lens") is current. */
/** lens: the page marked in the rail ('library' and 'saved' are views of the Progression page); saved: a Saved section is showing */
export interface RailProps extends RigProps {
  lens: string;
  /** the Repertoire is showing */
  saved: boolean;
  /** what stands in the middle in place of the instrument: '' (the instrument), 'repertoire', 'library', 'mix' or 'rig' */
  page: string;
  /** the Reference group (Chords, Scales, Arpeggios) is folded open; open (above) is the same for the Rig group */
  refOpen: boolean;
  /** the Repertoire group (Saved, Notebook) is folded open */
  repOpen: boolean;
}

/* ---- Transport bar and selector row ---- */
/** A dropdown option [value, label], or a named group of them. */
export type Opt = [string, string];
export type OptGroup = { label: string; items: Opt[] };
export interface SelectProps {
  id?: string;
  action?: string;
  label: string;
  title?: string;
  value: string;
  options: (Opt | OptGroup)[];
  disabled?: boolean;
}

export interface ButtonCtl {
  t: 'btn';
  action: string;
  value?: string;
  label: string;
  icon?: 'play' | 'stop';
  cls?: string;
}
/** An on/off chip. pressed: announce its state to screen readers (a true toggle, not one of a set). */
export interface ChipCtl {
  t: 'chip';
  action: string;
  value?: string;
  label: string;
  on: boolean;
  pressed?: boolean;
}
export interface SelectCtl extends SelectProps {
  t: 'sel';
}
/** A slider with its value shown beside it. */
export interface RangeCtl {
  t: 'range';
  id: string;
  action: string;
  label: string;
  min: number;
  max: number;
  value: number;
  out: string;
  outId?: string;
  cls?: string;
}
/** A labelled group where one choice is on ("Follow: Chords / Arpeggios / Bass line"). */
export interface SegCtl {
  t: 'seg';
  label: string;
  aria: string;
  cls?: string;
  items: { action: string; value: string; label: string; on: boolean }[];
}
export type Control = ButtonCtl | ChipCtl | SelectCtl | RangeCtl | SegCtl;
export interface TransportProps {
  items: Control[];
}

export interface RootButton {
  pc: number;
  name: string;
  on: boolean;
  alt: boolean;
  title: string;
}
export interface RootsProps {
  show: boolean;
  /** "Root" or "Key" */
  label: string;
  roots: RootButton[];
  /** the dropdowns that change what is on the neck: chord / scale / position / mode */
  selects: (SelectProps & { field: string })[];
  /** on/off switches beside the dropdowns (Chords: inversions, open strings) */
  toggles: { action: string; label: string; on: boolean }[];
  /** the scale's formula, to the right of the roots (Scales only) */
  formula: FormulaStep[];
  /** a switch at the start of the row where one choice is on (Reading: Learn or Practise) */
  modes?: { label: string; items: { action: string; value: string; label: string; on: boolean }[] };
}
export interface FormulaStep {
  k: string;
  iv: string;
  step: string;
}

/* ---- Scales page ---- */
export interface ChipItem {
  value: string;
  label: string;
  on: boolean;
  title?: string;
  disabled?: boolean;
  small?: string;
}
/** One saved scale or arpeggio shape in the list. */
export interface SavedShape {
  id: string;
  name: string;
  kindLabel: string;
  title: string;
  desc: string;
  current: boolean;
}
export interface SavedShapesProps {
  kind: 'scale' | 'arp';
  /** the name this exact shape is already saved under, if it is */
  savedAs: string | null;
  /** what has been typed in the name box, and the name used when it is left empty */
  name: string;
  placeholder: string;
  canSave: boolean;
  list: SavedShape[];
}
export interface ScalesPanelProps {
  active: boolean;
  /** which sections are switched on in the panel bar: shape, scales, chords, saved */
  shown: string[];
  rootName: string;
  scaleName: string;
  scale: string;
  scaleGroups: OptGroup[];
  modes: ChipItem[];
  /** guitar or bass (keys have no positions); the fingering systems are for guitar only */
  fretted: boolean;
  guitar: boolean;
  systems: ChipItem[];
  /** whether the system's overlay is drawn; null when the system has none */
  overlay: boolean | null;
  systemNote: string;
  positionKind: string;
  positions: ChipItem[];
  /** the fret-range sliders, when Fret range is chosen */
  range: { start: number; width: number; maxStart: number } | null;
  triads: { value: string; numeral: string; name: string }[];
  sevenths: { value: string; numeral: string; name: string }[];
  formula: { k: string; iv: string; step: string }[];
  /** the modes that share this scale's notes */
  relatives: ChipItem[];
  saved: SavedShapesProps;
}

/** One family of chord / arpeggio types ("Sevenths") and its chips. */
export interface QualityGroup {
  label: string;
  items: ChipItem[];
}

export interface ArpsPanelProps {
  active: boolean;
  /** which sections are switched on in the panel bar: shape, arp, create, saved */
  shown: string[];
  groups: QualityGroup[];
  /** guitar or bass: keys have no positions */
  fretted: boolean;
  positions: ChipItem[];
  widths: ChipItem[];
  /** the arpeggio being built or edited, or null when the builder is closed */
  builder: { editing: boolean; name: string; ivs: ChipItem[]; note: string; canSave: boolean } | null;
  /** your own arpeggios: ivs is the formula as text, "1 3 5 7" */
  own: { id: string; name: string; ivs: string }[];
  saved: SavedShapesProps;
}

/** One voicing in the grid. html is its diagram (an SVG string from draw/geometry). */
export interface VoicingCard {
  value: string;
  on: boolean;
  aria?: string;
  html: string;
  label: string;
  small: string;
}
export interface ChordsPanelProps {
  active: boolean;
  /** which sections are switched on in the panel bar: voicings, type, related */
  shown: string[];
  groups: QualityGroup[];
  fretted: boolean;
  regions: ChipItem[];
  sets: ChipItem[];
  inv: boolean;
  open: boolean;
  ghost: boolean;
  tuningName: string;
  cards: VoicingCard[];
  chordName: string;
  fits: ChipItem[];
}

/* ---- Progression page ---- */
/** One chord card in "Your progression". mini is its little diagram (an SVG string), or '' when the card is too narrow. */
/** where / frets: "Fret 3" and "x35453" under a fretted diagram, as on a voicing card ('' when there is none) */
export interface ProgCard {
  name: string;
  numeral: string;
  beats: number;
  own: boolean;
  mini: string;
  where: string;
  frets: string;
}
/** inst: the instrument on show, whose diagrams the cards carry */
export interface TimelineProps {
  summary: string;
  canUndo: boolean;
  cards: ProgCard[];
  sel: number;
  inst: string;
}

/** One channel of the mixer. value is 0–100. */
export interface MixStrip {
  bus: string;
  label: string;
  value: number;
  master: boolean;
  silent: boolean;
  sel: boolean;
  mute: boolean;
  solo: boolean;
  sub: string;
}
/** A sound-shaping slider: tone, sustain, drive… */
export interface SoundCtl {
  k: string;
  label: string;
  lo: string;
  hi: string;
  value: number;
}
export interface SoundProps {
  part: string;
  presets: ChipItem[];
  mine: { i: string; name: string }[];
  note: string;
  ctls: SoundCtl[];
  name: string;
}
/** The custom chord rhythm: a block of 16th-note boxes per chord. pat: 0 rest, 1 hit, 2 accent. */
export interface RhythmBlock {
  numeral: string;
  name: string;
  on: boolean;
  pat: number[];
}
export interface RhythmGridProps {
  x: string;
  title: string;
  grid: number;
  blocks: RhythmBlock[];
  fills: ChipItem[];
}
/** What the chosen mixer channel plays. */
export type MixBody =
  | {
      kind: 'part';
      x: string;
      plays: ChipItem[];
      role: string;
      comps: ChipItem[];
      compNote: string;
      /** which scale a scale run uses; null for arpeggios */
      leads: ChipItem[] | null;
      pats: ChipItem[];
      /** the typed pattern, when Custom is chosen */
      custom: { value: string; note: string } | null;
      rate: string;
      rates: Opt[];
      /** the note under a lead run, in three parts: the middle one is bold */
      runNote: [string, string, string];
      offNote: string;
    }
  | { kind: 'bass'; lines: ChipItem[]; note: string; /** what the line chosen is for */ job: string; cheat: CheatProps }
  | { kind: 'drums'; groove: string; grooves: Opt[]; note: string };
/** A cheat sheet that folds open: a table of three columns and a list of habits. */
export interface CheatProps {
  title: string;
  head: [string, string, string];
  rows: [string, string, string][];
  habits: string[];
  foot: string;
}
export interface MixProps {
  strips: MixStrip[];
  tabs: { bus: string; label: string; sub: string; on: boolean }[];
  body: MixBody;
  sound: SoundProps;
  rhythm: RhythmGridProps | null;
}

/** A suggested chord: tap to insert or replace. verb: "Insert before" / "Replace" on substitutes. */
export interface Suggestion {
  cls: string;
  action: string;
  value: string;
  numeral: string;
  name: string;
  why: string;
  verb?: string;
}
export interface IdeasProps {
  name: string;
  next: Suggestion[];
  subs: Suggestion[];
}
export interface KeyChord {
  value: string;
  numeral: string;
  name: string;
  title: string;
}
export interface BuildProps {
  mode: string;
  modes: Opt[];
  sev: boolean;
  inKey: KeyChord[];
  borrowed: KeyChord[];
  secondary: KeyChord[];
}
export interface LibCard {
  i: string;
  name: string;
  meta: string;
  nums: string;
  names: string;
  on: boolean;
}
export interface LibraryProps {
  count: number;
  keyName: string;
  query: string;
  feel: boolean;
  cats: ChipItem[];
  cards: LibCard[];
}
/** Everything saved, as the Library lists it. total: how many there are before the search narrows them. */
export interface MineProps {
  progs: { i: string; name: string; meta: string }[];
  shapes: { id: string; name: string; meta: string }[];
  grooves: { i: string; name: string; meta: string }[];
  total: number;
}
export interface SavedProgsProps {
  name: string;
  list: { i: string; name: string; meta: string }[];
}

export interface ProgPanelProps {
  active: boolean;
  /** the section showing: p-prog, p-mix, p-back, p-ideas, p-build, p-lib or p-saved */
  shown: string[];
  /** the chord sounding now, or -1 */
  now: number;
  timeline: TimelineProps;
  mix: MixProps;
  /** null when the progression is empty */
  ideas: IdeasProps | null;
  build: BuildProps;
  library: LibraryProps;
  mine: MineProps;
  saved: SavedProgsProps;
}

/** The voicing pop-up under the session strip. */
export interface VoicePopProps {
  open: boolean;
  chordName: string;
  where: string;
  /** the chord uses a shape the player picked; any: some chord does */
  own: boolean;
  anyOwn: boolean;
  canUndo: boolean;
  regions: ChipItem[];
  inv: boolean;
  cards: VoicingCard[];
  /** shown away from the Progression page: a link back to it */
  foot: boolean;
}

/** The pop-up under a chord of the session strip. voice is null on the keyboard and when there is no chord. */
export interface ChordPopProps {
  open: boolean;
  tab: string;
  tabs: ChipItem[];
  chordName: string;
  where: string;
  canUndo: boolean;
  voice: VoicePopProps | null;
  ideas: IdeasProps | null;
  build: BuildProps | null;
  /** scales that hold every note of the chord */
  fits: ChipItem[];
}
/** The Repertoire: what you have saved, by kind. *Now: what a Save button would save. */
export interface RepertoireProps {
  progs: SavedProgsProps;
  progNow: string;
  scale: SavedShapesProps;
  scaleNow: string;
  arp: SavedShapesProps;
  arpNow: string;
  /** arpeggios you built yourself */
  own: { id: string; name: string; ivs: string }[];
  /** arpeggios you wrote note by note on a blank sheet */
  sheets: { id: string; name: string; desc: string }[];
  grooves: { name: string; now: string; list: { i: string; name: string; meta: string }[] };
}
/** One instrument's page under Rig. */
export interface RigPageProps {
  label: string;
  body: MixBody;
  sound: SoundProps;
  rhythm: RhythmGridProps | null;
}
/** What stands in the middle in place of the instrument. */
export interface MidProps {
  page: string;
  rep: RepertoireProps | null;
  rig: RigPageProps | null;
  setup: RailProps | null;
  lib: ProgPanelProps | null;
  mix: MixProps | null;
  tempo: number;
  back: string;
  /** the Help page: the guide's section it opens at */
  helpAt: string;
}

/* ---- Title area above the instrument ---- */
/** A note of the chord or scale shown beside the title: k is its colour class. */
export interface Pill {
  k: string;
  note: string;
  iv: string;
}
export interface HeadProps {
  title: string;
  /** small word after the title: "arpeggio", or the chord's numeral */
  kind: string;
  sub: string;
  /** the extra line under the subtitle; sel: the quieter tip about switching notes on and off */
  over: { sel: boolean; pre: string; bold: string; post: string } | null;
  pills: Pill[];
  /** the page has its heading elsewhere (the Workshop's name stands above): this title is a smaller one under it */
  minor: boolean;
}

/* ---- Drums page ---- */
export interface StepRow {
  id: string;
  label: string;
  steps: number[];
}
/** The step grid above the panel. group: boxes per beat (4, or 3 on the triplet grid). */
export interface StepGridProps {
  active: boolean;
  group: number;
  groups: { title: string; rows: StepRow[] }[];
  /** the drummer's cheat sheet, under the grid */
  cheat?: CheatProps;
}
export interface DrumsPanelProps {
  active: boolean;
  /** which sections are switched on in the panel bar: grooves, save */
  shown: string[];
  show: ChipItem[];
  grid: ChipItem[];
  kits: ChipItem[];
  /** the stock grooves by feel */
  feels: QualityGroup[];
  name: string;
  saved: { i: string; name: string; meta: string }[];
}

/* ---- Improvise page ---- */
/** A line of text with some words in bold: plain strings, and { b } for the bold ones. */
export type Rich = (string | { b: string })[];
/** One chord of the lane: what to play over it and what to land on. tag: its part in call and answer; rest: a part to stay silent in. */
export interface ImpBar {
  name: string;
  numeral: string;
  scale: string;
  land: string[];
  tag: string;
  rest: boolean;
  beats: number;
  /** how many boxes its beat marker has */
  pips: number;
}
export interface ImpTopProps {
  active: boolean;
  keyName: string;
  bars: ImpBar[];
  /** a long progression: smaller cards */
  compact: boolean;
  /** the chord sounding, or the one selected; the beat within it while playing (−1 when stopped) */
  cur: number;
  playing: boolean;
  beat: number;
  /** mark beat 1 of every chord (the Target on beat 1 drill) */
  mark1: boolean;
  now: { name: string; scale: string; land: { note: string; role: string }[]; say: string; care: string } | null;
  next: { name: string; numeral: string; moves: Rich[]; note: string } | null;
  drill: { value: string; options: Opt[]; text: string; why: string };
  /** the Jam page: its controls stand above the chords, and the Now, Next and Drill cards are left out (null on the Improvise page) */
  jam: JamTopProps | null;
}
/** The Workshop's switch between its parts: one is on. Empty on every other page. */
export interface ShopTabsProps {
  items: ChipItem[];
}
/** The Jam page's controls: the main row, the folding groups, and where the jam is. */
export interface JamTopProps {
  form: { value: string; options: (Opt | OptGroup)[] };
  role: { value: string; options: Opt[] };
  band: { value: string; options: Opt[] };
  playing: boolean;
  hasChords: boolean;
  /** the groups folded open ('band', 'trade', 'shape', 'saved'), and a line that sums each one up */
  open: Record<string, boolean>;
  sums: Record<string, string>;
  /** the band: key, tempo, feel, and each member in or out */
  key: { value: string; options: Opt[] };
  keyName: string;
  keyIn: ChipItem[];
  usual: string;
  tempo: number;
  groove: { value: string; options: Opt[] };
  /** a feeling to play for: choosing one sets the groove and the bass line */
  feel: { value: string; options: Opt[] };
  bass: { value: string; options: Opt[] };
  members: { id: string; label: string; items: ChipItem[]; note: string }[];
  /** trading and solos */
  trading: boolean;
  solos: boolean;
  tlen: ChipItem[];
  first: ChipItem[];
  answer: { value: string; options: Opt[] };
  under: ChipItem[];
  order: string[];
  soloists: Opt[];
  /** shape and ending */
  shapeOn: boolean;
  shape: { i: number; name: string; on: boolean; who: string; len: string; level: string; bars: string }[];
  lens: Opt[];
  levels: Opt[];
  shapeBars: string;
  count: ChipItem[];
  ending: { value: string; options: Opt[] };
  choruses: { value: string; options: Opt[]; disabled: boolean };
  endText: string;
  /** the bars to come, grouped by whose they are; on: the group sounding */
  lane: { label: string; sub: string; you: boolean; on: boolean }[];
  text: string;
  /** 'count', 'form', 'tag' or 'end' while the band plays, else '' */
  phase: string;
  countBars: number;
  armed: boolean;
  canEnd: boolean;
  undo: boolean;
  /** the three things to do on the form in play, for the player's role */
  head: string;
  lines: string[];
  /** the practice routine while its clock runs: the stage, what to do in it, and the time left */
  routine: { n: number; of: number; name: string; text: string; hint: string; left: string } | null;
  /** the saved set-ups, and the name typed for the next one */
  saved: { i: string; name: string; meta: string }[];
  name: string;
  /** the written parts: the three dropdowns and what the instrument shows */
  parts: JamPartsCtl;
}
/** The Parts group of the Jam controls: the bass line, the chords and the arpeggios to choose from, what the instrument
 *  shows, a line that sums the choices up and a line of explanation. */
export interface JamPartsCtl {
  bass: { value: string; options: (Opt | OptGroup)[] };
  chords: { value: string; options: (Opt | OptGroup)[] };
  arps: { value: string; options: (Opt | OptGroup)[] };
  show: ChipItem[];
  sum: string;
  note: string;
}
/** The written part under the instrument on the Jam page. Bass: the line as staff and tab. Chords: a card for each
 *  chord (a chord box or a small keyboard) and the rhythm, a box to a sixteenth. Arpeggios: each chord's notes. */
export interface JamPartsProps {
  kind: 'bass' | 'chords' | 'arps';
  title: string;
  name: string;
  /** 'preset' or 'generated' */
  tag: string;
  note: string;
  where: string;
  score: Score | null;
  /** sel: the chord of the progression a tap on the card selects */
  cards: { name: string; sub: string; svg: string; on: boolean; sel: number }[];
  rhythm: { label: string; bars: { cols: { mark: string; acc: boolean; count: string; beat: boolean; now: boolean }[] }[] } | null;
  tones: { name: string; notes: string; on: boolean; sel: number }[];
}
/** The key to the markers under the instrument. lick…: the line about the lick on show. */
export interface ImpLegendProps {
  active: boolean;
  items: { kind: 'target' | 'chord' | 'scale' | 'miss' | 'pass' | 'next' | 'lick' | 'faint'; label: string }[];
  colour: string;
  lick: string;
  lickName: string;
  lickOver: string;
  /** the Jam page: the written part on show, in place of the markers */
  parts?: JamPartsProps | null;
}
/** One sheet of the reference panel: any of a table, paragraphs, a list of tips or game cards, and lick cards. */
export interface ImpSheet {
  title: string;
  intro: string;
  /** sel: the chord a row selects when tapped (−1: none); each cell is one or more lines */
  table: { head: string[]; rows: { sel: number; cur: boolean; cells: Rich[][] }[] } | null;
  paras: { muted: boolean; text: Rich }[];
  /** a tip, or a game with a button that starts it */
  tips?: { head: string; text: string; action?: string; value?: string; on?: boolean; button?: string }[];
  licks?: { i: number; name: string; on: boolean; button: string; code: string; text: string }[];
}
export interface ImpRefProps {
  active: boolean;
  open: boolean;
  sheet: string;
  sheets: ChipItem[];
  body: ImpSheet;
}

/* ---- Reading page and the circle of fifths ---- */
/** One slice of the circle: its outline, its look, its text (one or two lines, centred on x, y) and the key a tap on it names. */
export interface CircleSector {
  d: string;
  /** 'cur' the key on show, 'in' a chord of the key, 'dim' its diminished chord, 'rel' its relative, 'sig' its signature (modes) */
  cls: string;
  x: number;
  y: number;
  lines: { s: string; size: number; cls: string }[];
  v: string;
  say: string;
}
export interface CircleProps {
  size: number;
  sectors: CircleSector[];
  /** the number of sharps or flats, round the outside */
  counts: { x: number; y: number; s: string; on: boolean }[];
  centre: [string, string];
  /** the action a slice sends; '' when it is only a picture */
  action: string;
  aria: string;
}
/** A note or signature the trainer found slow or often missed. pct: how much trouble it gives (the share missed). */
export interface ReadSpot {
  label: string;
  text: string;
  pct: number;
}
/** The trainer's question, its answers and what came of the last one. */
export interface ReadQuiz {
  tag: string;
  title: string;
  score: Score | null;
  /** answer chips; state: 'ok' the right one, 'no' the wrong one given (both only once answered) */
  answers: { value: string; label: string; state: string }[];
  action: string;
  done: boolean;
  fb: Rich;
  why: string;
  /** "7 of 9 right · 3 in a row" */
  tally: string;
  spots: ReadSpot[];
  /** something has been recorded, so Reset has something to clear */
  hasSpots: boolean;
  uses: string[];
  /** where the key sits, shown once the key drill is answered */
  circle: CircleProps | null;
}
/** One piece of the Reading page above the instrument. */
export type ReadBlock =
  | { t: 'score'; score: Score }
  | { t: 'sub'; text: Rich }
  /** the rhythm example on the step grid: a look per sixteenth, per: sixteenths in a bar */
  | { t: 'grid'; cells: string[]; per: number }
  | { t: 'vals'; items: { score: Score; name: string; len: string }[] }
  | { t: 'gloss'; items: { id: string; name: string; text: string }[] }
  /** Key signatures: the staff and its words beside the circle of fifths */
  | { t: 'keysig'; left: ReadBlock[]; circle: CircleProps; acts: { action: string; value: string; label: string; on: boolean }[] };
export interface ReadTopProps {
  active: boolean;
  /** the line that says what is on show */
  ctx: Rich;
  blocks: ReadBlock[];
  quiz: ReadQuiz | null;
}
export interface ReadUnderProps {
  active: boolean;
  lines: Rich[];
}
/** The pop-over under the session strip's key. */
export interface KeyPopProps {
  open: boolean;
  circle: CircleProps | null;
  name: string;
  text: string;
  note: string;
  /** what the circle shows: 'chords' or 'sig' */
  show: string;
  mode: string;
  modes: Opt[];
  tempo: number;
  /** the signature in both clefs (when the circle shows signatures) */
  sig: Score | null;
}

/* ---- Write page ---- */
/** One chord on a row of the Write page: its name, numeral and job; changed by the tool, sounding now, pickable, picked. */
export interface WriteCard {
  name: string;
  numeral: string;
  /** 'home', 'away', 'tension' or 'colour' */
  fn: string;
  beats: number;
  chg: boolean;
  now: boolean;
  pick: boolean;
  on: boolean;
  value: string;
}
/** One note on the motif's grid: start and length in sixteenths, scale step, name. */
export interface WriteRollNote {
  s: number;
  l: number;
  d: number;
  name: string;
}
/** One piece of the Write page above the instrument. */
export type WriteBlock =
  | { t: 'text'; text: Rich; muted?: boolean }
  /** a row of chord cards; action: what a tap on a pickable card does */
  | { t: 'cards'; label: string; cards: WriteCard[]; action?: string }
  | { t: 'chips'; label: string; action: string; items: ChipItem[] }
  /** the skeleton's steps, each a row of chips */
  | { t: 'slots'; slots: { label: string; action: string; items: ChipItem[] }[] }
  | { t: 'select'; id: string; label: string; action: string; value: string; options: (Opt | OptGroup)[] }
  /** buttons (and dropdowns beside them), with a line of status */
  | {
      t: 'acts';
      items: { action: string; value: string; label: string; pri: boolean; on: boolean }[];
      selects?: { id: string; label: string; action: string; value: string; options: (Opt | OptGroup)[] }[];
      note: string;
    }
  | { t: 'tips'; items: { head: string; text: string; action?: string; value?: string; button?: string; on?: boolean }[] }
  | { t: 'table'; head: string[]; rows: Rich[][] }
  /** the motif's grid: bar 1 the motif (tap to edit), bar 2 what was made of it; beat: the beat sounding (0 to 7), or −1 */
  | {
      t: 'roll';
      rows: { d: number; name: string; strong: boolean }[];
      a: WriteRollNote[];
      b: WriteRollNote[];
      titleA: string;
      titleB: string;
      beat: number;
    }
  /** the level of each chorus as a line, and the chorus sounding (−1: none) */
  | { t: 'arc'; levels: number[]; cur: number }
  | { t: 'plan'; cards: { tag: string; title: string; text: string; drill: string; drillName: string; on: boolean }[] };
export interface WriteTopProps {
  active: boolean;
  /** the idea on show is a 'tool' or a 'tip', and what that means here */
  pill: { kind: string; text: string };
  ctx: Rich;
  blocks: WriteBlock[];
  /** the line under the instrument */
  cap?: string;
}
/** One list of rhymes on the Notebook's rhyme bank: its words grouped by syllable count. kept: the word is among the
 *  song's rhymes. more: how many words of the group are not shown. */
export interface NbRhymeList {
  title: string;
  note: string;
  groups: { label: string; words: { w: string; kept: boolean }[]; more: number }[];
}
/** One lyric line on the Notebook's meter check: each word with the marks over its syllables ('/' strong, '·' weak),
 *  its syllable count (est: it rests on a guess), the meter it fits, its rhyme letter, and whether it stands out. */
export interface NbLineView {
  words: { text: string; marks: string; known: boolean }[];
  syl: number;
  est: boolean;
  meter: string;
  letter: string;
  oddCount: boolean;
  oddStress: boolean;
  end: string;
}
/** The Songwriter's Notebook: its three tools, the song being worked on, and each tool's content. */
export interface NotebookProps {
  active: boolean;
  tools: ChipItem[];
  tool: string;
  /** how the loading of the dictionary stands */
  load: 'idle' | 'loading' | 'ready' | 'failed';
  songs: { value: string; options: Opt[] };
  songName: string;
  canDelete: boolean;
  rhyme: {
    word: string;
    known: boolean;
    asked: boolean;
    say: string;
    guess: string;
    lists: NbRhymeList[];
    /** none: the word has nothing at all; noPerfect: it has no perfect rhyme, but something nearer */
    none: boolean;
    noPerfect: boolean;
    kept: string[];
  };
  meter: {
    text: string;
    verses: { title: string; name: string; scheme: string; lines: NbLineView[] }[];
    unknown: string[];
  };
  titles: {
    list: { i: string; t: string; star: boolean; note: string }[];
    typed: string;
    shape: { value: string; options: Opt[] };
    shapeNote: string;
    ideas: string[];
    phrases: string[];
    rhymes: string[];
  };
}

/* ---- A written arpeggio on the Arpeggios page ---- */
/** The bar above the instrument while a written arpeggio is on show (worked out in sheet.ts). */
export interface SheetBarProps {
  /** it is being written, not only shown; it is one of the saved ones */
  edit: boolean;
  saved: boolean;
  name: string;
  placeholder: string;
  canSave: boolean;
  canUndo: boolean;
  /** "Delete?" is being asked */
  ask: boolean;
  /** why it cannot be shown on the instrument set up now ('' when it can), and the chip that sets the instrument up for it */
  problem: string;
  fix: string;
  /** a line about what a tap does, or where it moved */
  note: string;
  /** the notes in the order written: number, name, interval from the root, colour, finger */
  notes: { i: string; n: string; name: string; iv: string; k: string; root: boolean; finger: string; on: boolean; now: boolean }[];
  /** the note picked in the list: what it is, whether it is the root, and its finger choices */
  pick: { label: string; root: boolean; fingers: { value: string; label: string; on: boolean }[] } | null;
}

/* ---- The Exercises page ---- */
/** One bar of a drum exercise's sticking line: a column for each step. */
export interface ExGridLine {
  n: number;
  cols: {
    /** how the step is counted, and whether it starts a beat */
    count: string;
    beat: boolean;
    acc: boolean;
    /** "R", "L", or both; the small grace letters before it; the drum when it is not the snare */
    hand: string;
    grace: string;
    drum: string;
    kick: boolean;
    hat: boolean;
    now: boolean;
  }[];
}
/** What stands above and under the instrument on the Exercises page (worked out in exview.ts). */
export interface ExTopProps {
  active: boolean;
  /** how to practise it, and a word of care ('' when none is due) */
  how: string[];
  care: string;
  /** its variations: a row of chips each, or a dropdown when there are many */
  vars: { id: string; label: string; chips: boolean; value: string; options: Opt[]; items: ChipItem[] }[];
  /** the drums' sticking line (null on the other instruments), and which of its extra rows are needed */
  grid: ExGridLine[] | null;
  rows: { drum: boolean; kick: boolean; hat: boolean };
  /** the exercise as staff and tab (null for the drums) */
  score: Score | null;
  /** how it is counted, what the marks mean, and what is sounding or set to happen */
  rhythm: string;
  legend: string;
  status: string;
  /** the note kept about it: whether it is marked done today, and its best tempo and last day */
  done: { on: boolean; text: string };
}
