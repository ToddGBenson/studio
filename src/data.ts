/* Studio — the fixed data: drum grooves, the progression library, bass-line / strumming / run styles,
   and the names of pages and panels. Nothing here changes while the app runs. */
import type { Part } from './audio';

/** A drum pattern: per voice, one value per step (0 rest, 1 hit, 2 accent). steps is 16 (4/4 in 16ths) or 12 (12/8). */
export interface Groove {
  name: string;
  feel: string;
  steps: number;
  swing: number;
  tempo: number;
  tracks: Record<string, number[]>;
}
/** The backing a style suggests: groove name (null = no drums), bass line, tempo, guitar and keys rhythm. */
export interface Feel {
  g: string | null;
  bass: string;
  tempo: number;
  gc: string;
  kc: string;
}
/** [semitones above the key note, chord type id, beats] */
export type PresetItem = [number, string, number];
export interface Preset {
  name: string;
  cat: string;
  mode: string;
  items: PresetItem[];
  feel: Feel;
}

/* ================= Rhythm presets ================= */
export const KIT = [
  ['kick', 'Kick'],
  ['snare', 'Snare'],
  ['chh', 'Closed hat'],
  ['ohh', 'Open hat'],
  ['ride', 'Ride'],
  ['tom1', 'High tom'],
  ['tom2', 'Floor tom'],
  ['clap', 'Clap'],
  ['rim', 'Rim click']
];
export const PERC = [
  ['congah', 'Conga high'],
  ['congal', 'Conga low'],
  ['bongo', 'Bongo'],
  ['shaker', 'Shaker'],
  ['cowbell', 'Cowbell'],
  ['clave', 'Clave'],
  ['tamb', 'Tambourine']
];
export const TRACKS = KIT.concat(PERC);
const G = (name: string, feel: string, steps: number, swing: number, tempo: number, p: Record<string, string>): Groove => {
  const tracks: Record<string, number[]> = {};
  TRACKS.forEach(([id]) => {
    const s = p[id] || '';
    tracks[id] = Array.from({ length: steps }, (_, i) => (s[i] === 'X' ? 2 : s[i] === 'x' ? 1 : 0));
  });
  return { name, feel, steps, swing, tempo, tracks };
};
export const GROOVES: Groove[] = [
  G('Rock', 'Drum kit', 16, 0, 100, { kick: 'x.......x.x.....', snare: '....X.......X...', chh: 'X.x.X.x.X.x.X.x.' }),
  G('Four on the floor', 'Drum kit', 16, 0, 122, {
    kick: 'X...X...X...X...',
    clap: '....x.......x...',
    chh: 'x...x...x...x...',
    ohh: '..x...x...x...x.'
  }),
  G('Funk 16ths', 'Drum kit', 16, 0.15, 98, { kick: 'X..x..x...x..x..', snare: '....X..x.x..X..x', chh: 'Xxxxxxxxxxxxxxxx' }),
  G('Boom bap', 'Drum kit', 16, 0.3, 88, { kick: 'X......x.xx.....', snare: '....X.......X...', chh: 'x.x.x.x.x.x.x.x.' }),
  G('Half-time shuffle', 'Drum kit', 12, 0, 80, { kick: 'x.....x..x..', snare: '......X.....', chh: 'x.xx.xx.xx.x', rim: '...x.....x..' }),
  G('Blues shuffle', 'Drum kit', 12, 0, 92, { kick: 'x.....x.....', snare: '...X.....X..', ride: 'X.xX.xX.xX.x' }),
  G('Reggae one drop', 'Drum kit', 16, 0.2, 76, { kick: '........X.......', rim: '........x.......', chh: '..x...x...x...x.' }),
  G('Train beat', 'Drum kit', 16, 0, 140, { kick: 'x.......x.......', snare: 'xxXxxxXxxxXxxxXx' }),
  G('Bossa nova', 'Latin', 16, 0, 130, {
    kick: 'x..xx..xx..xx..x',
    rim: 'x..x..x...x..x..',
    chh: 'x.x.x.x.x.x.x.x.',
    shaker: 'xxxxxxxxxxxxxxxx'
  }),
  G('Son clave 3-2 + tumbao', 'Latin', 16, 0, 104, {
    clave: 'x..x..x...x.x...',
    congal: '......x.....x.x.',
    congah: '..x...x...x.....',
    cowbell: 'x.x.x.x.x.x.x.x.',
    kick: '...x.......x....'
  }),
  G('Rumba clave 3-2', 'Latin', 16, 0, 108, {
    clave: 'x..x...x..x.x...',
    congah: '..x.....x...x...',
    congal: '.......x......x.',
    shaker: 'x.xxx.xxx.xxx.xx'
  }),
  G('Samba', 'Latin', 16, 0.08, 104, {
    kick: 'x.......X.......',
    tamb: 'XxxxXxxxXxxxXxxx',
    shaker: 'x.xxx.xxx.xxx.xx',
    cowbell: 'x.x..x.x..x.x...',
    tom2: '.......x.......x'
  }),
  G('6/8 Afro-Cuban bell', 'Percussion', 12, 0, 110, {
    cowbell: 'x.x.xx.x.x.x',
    shaker: 'Xxxxxxxxxxxx',
    congal: '......x..x..',
    congah: '..x.....x...',
    kick: 'x.....x.....'
  }),
  G('Tambourine & shaker pop', 'Percussion', 16, 0.1, 100, {
    tamb: '....X.......X...',
    shaker: 'xxXxxxXxxxXxxxXx',
    bongo: '..x.....x.x.....',
    clap: '....x.......x...'
  }),
  G('Jazz swing', 'Drum kit', 12, 0, 132, { ride: 'X..x.xX..x.x', chh: '...x.....x..', kick: 'x.....x.....' }),
  G('Soft ballad', 'Drum kit', 16, 0, 72, { kick: 'x.......x.x.....', rim: '....x.......x...', chh: 'x.x.x.x.x.x.x.x.' }),
  G('Motown soul', 'Drum kit', 16, 0, 104, {
    kick: 'x..x..x.x.......',
    snare: '....X.......X...',
    tamb: '....x.......x...',
    chh: 'x.x.x.x.x.x.x.x.'
  }),
  // ---- added later (new ones go at the end: saved work and the tests count on the order above) ----
  G('Half-time rock', 'Drum kit', 16, 0, 90, { kick: 'x.....x...x.....', snare: '........X.......', chh: 'X.x.X.x.X.x.X.x.' }),
  G('Floor-tom rock', 'Drum kit', 16, 0, 112, { kick: 'x.......x.x.....', snare: '....X.......X...', tom2: 'X.x.x.x.X.x.x.x.' }),
  G('Disco', 'Drum kit', 16, 0, 118, {
    kick: 'X...X...X...X...',
    snare: '....X.......X...',
    chh: 'x.x.x.x.x.x.x.x.',
    ohh: '..x...x...x...x.'
  }),
  G('Trap half-time', 'Drum kit', 16, 0, 70, {
    kick: 'X......x..x.....',
    clap: '........X.......',
    chh: 'x.xxx.x.x.xxx.xx',
    ohh: '......x.........'
  }),
  G('Drum & bass two-step', 'Drum kit', 16, 0, 172, { kick: 'X.........x.....', snare: '....X.......X...', chh: 'x.x.x.x.x.x.x.x.' }),
  G('Country two-step', 'Drum kit', 16, 0, 104, {
    kick: 'x.......x.......',
    snare: '....x.......x...',
    chh: 'x.x.x.x.x.x.x.x.',
    rim: '..x...x...x...x.'
  }),
  G('Second line', 'Drum kit', 16, 0.25, 96, { kick: 'X.....x.x.....x.', snare: '..x.x.X..x.x..X.', tamb: 'x.x.x.x.x.x.x.x.' }),
  G('Ska', 'Drum kit', 16, 0, 140, { kick: 'x...x...x...x...', snare: '....X.......X...', chh: '..x...x...x...x.' }),
  G('Slow blues 12/8', 'Drum kit', 12, 0, 60, { kick: 'x.....x.....', snare: '...X.....X..', chh: 'XxxXxxXxxXxx' }),
  G('Jazz ballad', 'Drum kit', 12, 0, 66, { kick: 'x.....x.....', ride: 'x..x.xx..x.x', chh: '...x.....x..', rim: '.........x..' }),
  G('Afrobeat', 'Drum kit', 16, 0.1, 108, {
    kick: 'x..x....x.x.....',
    snare: '....x..x.x..x...',
    chh: 'x.xxx.xxx.xxx.xx',
    shaker: 'xxxxxxxxxxxxxxxx'
  }),
  G('Bo Diddley beat', 'Percussion', 16, 0, 104, { kick: 'x.......x.......', tom2: 'X..X..X...X.X...', shaker: 'xxxxxxxxxxxxxxxx' }),
  G('Reggaeton', 'Latin', 16, 0, 92, { kick: 'X...X...X...X...', snare: '...x..x....x..x.', chh: 'x.x.x.x.x.x.x.x.' }),
  G('Cha-cha', 'Latin', 16, 0, 116, {
    kick: 'x.......x.......',
    rim: '....x.......x...',
    cowbell: 'X...X...X...X...',
    congal: '............x.x.',
    shaker: 'x...x.x.x...x.x.'
  }),
  G('Baião', 'Latin', 16, 0, 100, {
    kick: 'X..x....X..x....',
    rim: '......x.......x.',
    shaker: 'xxxxxxxxxxxxxxxx',
    tamb: 'x.xxx.xxx.xxx.xx'
  })
];

/* ================= Progression presets ================= */
// Progressions are written in Roman numerals: case = major/minor, then a suffix, then :beats (default 4).
// e.g. "ii7 V7 Imaj7:8", "bVII", "#iv°7", "iiø7", "V7b9", "I5".
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
  MAJ_SEMI = [0, 2, 4, 5, 7, 9, 11];
const SUF_MAJ: Record<string, string> = {
  '': 'maj',
  7: '7',
  maj7: 'maj7',
  6: '6',
  9: '9',
  13: '13',
  11: '11',
  maj9: 'maj9',
  69: '69',
  add9: 'add9',
  sus4: 'sus4',
  sus2: 'sus2',
  '7sus4': '7sus4',
  '+': 'aug',
  '+7': 'aug7',
  '7b9': '7b9',
  '7#9': '7s9',
  5: '5',
  'maj7#11': 'maj7s11'
};
const SUF_MIN: Record<string, string> = {
  '': 'min',
  7: 'm7',
  9: 'm9',
  6: 'm6',
  11: 'm11',
  ø7: 'm7b5',
  '°': 'dim',
  '°7': 'dim7',
  maj7: 'mmaj7',
  add9: 'madd9',
  5: '5'
};
/** "I vi ii7 V7:2" → [semitones above the key, chord type, beats] for each chord. */
export function parseProg(str: string): PresetItem[] {
  return str
    .trim()
    .split(/\s+/)
    .map(tok => {
      const [body, beats] = tok.split(':');
      const m = body.match(/^([b#]*)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/);
      if (!m) throw new Error('Unknown chord numeral in ' + tok);
      const acc = [...m[1]].reduce((a: number, c) => a + (c === '#' ? 1 : -1), 0),
        up = m[2] === m[2].toUpperCase();
      const q = (up ? SUF_MAJ : SUF_MIN)[m[3]];
      if (!q) throw new Error('Unknown chord suffix in ' + tok);
      return [(MAJ_SEMI[ROMAN.indexOf(m[2].toUpperCase())] + acc + 12) % 12, q, beats ? +beats : 4];
    });
}
// feel = groove name, bass style, tempo; each style has one, a progression can override it
export const FEELS: Record<string, Feel> = {
  Pop: { g: 'Rock', bass: 'eighths', tempo: 100, gc: 'strum', kc: 'pad' },
  Rock: { g: 'Rock', bass: 'eighths', tempo: 118, gc: 'eighths', kc: 'pad' },
  Blues: { g: 'Blues shuffle', bass: 'walking', tempo: 92, gc: 'quarters', kc: 'charleston' },
  Jazz: { g: 'Jazz swing', bass: 'walking', tempo: 132, gc: 'quarters', kc: 'charleston' },
  'Soul & gospel': { g: 'Motown soul', bass: 'arp', tempo: 84, gc: 'offbeat', kc: 'halves' },
  Funk: { g: 'Funk 16ths', bass: 'funk', tempo: 100, gc: 'funk', kc: 'push' },
  'Folk & country': { g: 'Train beat', bass: 'rootfifth', tempo: 120, gc: 'strum', kc: 'pad' },
  Latin: { g: 'Bossa nova', bass: 'bossa', tempo: 128, gc: 'bossa', kc: 'pad' },
  'Minor & cinematic': { g: 'Soft ballad', bass: 'root', tempo: 76, gc: 'picked', kc: 'pad' },
  Modal: { g: 'Rock', bass: 'rootfifth', tempo: 100, gc: 'halves', kc: 'pad' },
  Classical: { g: null, bass: 'root', tempo: 84, gc: 'picked', kc: 'picked' },
  Metal: { g: 'Rock', bass: 'eighths', tempo: 140, gc: 'eighths', kc: 'pad' }
};
const L_ = (name: string, cat: string, mode: string, prog: string, feel?: Partial<Feel>): Preset => ({
  name,
  cat,
  mode,
  items: parseProg(prog),
  feel: Object.assign({}, FEELS[cat], feel || {})
});
export const PRESETS: Preset[] = [
  L_('Axis of awesome', 'Pop', 'major', 'I V vi IV'),
  L_('Sensitive minor start', 'Pop', 'major', 'vi IV I V'),
  L_('Doo-wop', 'Pop', 'major', 'I vi IV V', { g: 'Half-time shuffle', bass: 'arp', tempo: 76 }),
  L_('Ballad climb', 'Pop', 'major', 'I iii IV V', { g: 'Soft ballad', bass: 'root', tempo: 72 }),
  L_('Pop-punk pivot', 'Pop', 'major', 'I V vi iii IV I IV V', { tempo: 160 }),
  L_('Royal road', 'Pop', 'major', 'IVmaj7 V7 iii7 vi', { bass: 'rootfifth' }),
  L_('Just the two of us', 'Pop', 'major', 'IVmaj7 III7 vi7 v7:2 I7:2', { g: 'Boom bap', bass: 'arp', tempo: 92 }),
  L_('Bittersweet borrowed iv', 'Pop', 'major', 'I III IV iv', { bass: 'rootfifth', tempo: 92 }),
  L_('Three-chord rock', 'Rock', 'major', 'I IV V IV'),
  L_('Mixolydian rock', 'Rock', 'mixolydian', 'I bVII IV I'),
  L_('Twist & shout turn', 'Rock', 'major', 'I:2 IV:2 V:4'),
  L_('Classic rock descent', 'Rock', 'mixolydian', 'I bVII IV IV'),
  L_('Grunge power chords', 'Rock', 'aeolian', 'i5 bIII5 IV5 bVI5'),
  L_('Minor rock cycle', 'Rock', 'aeolian', 'i iv bVII bIII'),
  L_('12-bar blues', 'Blues', 'mixolydian', 'I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7'),
  L_('Quick-change 12-bar', 'Blues', 'mixolydian', 'I7 IV7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7'),
  L_('Minor blues', 'Blues', 'aeolian', 'i7 i7 i7 i7 iv7 iv7 i7 i7 bVI7 V7 i7 V7'),
  L_('8-bar blues', 'Blues', 'mixolydian', 'I7 V7 IV7 IV7 I7 V7 I7 V7'),
  L_('Jazz blues', 'Blues', 'mixolydian', 'I7 IV7 I7 v7:2 I7:2 IV7 #iv°7 I7 VI7 ii7 V7 iii7:2 VI7:2 ii7:2 V7:2', {
    g: 'Jazz swing',
    tempo: 120
  }),
  L_('Major ii–V–I', 'Jazz', 'major', 'ii7 V7 Imaj7:8'),
  L_('Minor ii–V–i', 'Jazz', 'aeolian', 'iiø7 V7b9 i7:8'),
  L_('I–vi–ii–V turnaround', 'Jazz', 'major', 'Imaj7 vi7 ii7 V7'),
  L_('Rhythm changes (A section)', 'Jazz', 'major', 'Imaj7:2 vi7:2 ii7:2 V7:2 iii7:2 VI7:2 ii7:2 V7:2', { tempo: 168 }),
  L_('Circle of fifths', 'Jazz', 'major', 'ii7 V7 Imaj7 IVmaj7 viiø7 III7 vi7:8'),
  L_('Tritone sub ii–V–I', 'Jazz', 'major', 'ii7 bII7 Imaj7:8'),
  L_('Backdoor ii–V', 'Jazz', 'major', 'iv7 bVII7 Imaj7:8'),
  L_('Modal jazz half-step', 'Jazz', 'dorian', 'i7:8 i7:8 #i7:8 i7:8', { bass: 'walking', tempo: 140 }),
  L_('Neo-soul descent', 'Soul & gospel', 'major', 'IVmaj7 iii7 ii7 Imaj7', { bass: 'rootfifth', tempo: 78 }),
  L_('Gospel walk-up', 'Soul & gospel', 'major', 'I:2 I7:2 IV:2 #iv°7:2 I:2 VI7:2 ii7:2 V7:2'),
  L_('R&B ballad', 'Soul & gospel', 'major', 'Imaj9 vi9 ii9 V13', { g: 'Soft ballad', tempo: 68 }),
  L_('Soul vamp', 'Soul & gospel', 'mixolydian', 'I9:8 IV9:8'),
  L_('Dorian funk vamp', 'Funk', 'dorian', 'i7:8 IV7:8'),
  L_('Dominant funk', 'Funk', 'mixolydian', 'I7#9:8 IV9:8'),
  L_('Disco minor', 'Funk', 'aeolian', 'i7 iv7 i7 iv7', { g: 'Four on the floor', bass: 'octaves', tempo: 120 }),
  L_('Country I–IV–I–V', 'Folk & country', 'major', 'I IV I V'),
  L_('Bluegrass', 'Folk & country', 'major', 'I IV I V I IV V I', { tempo: 150 }),
  L_('Ragtime circle', 'Folk & country', 'major', 'III7 VI7 II7 V7 I:8', { g: 'Train beat', bass: 'rootfifth' }),
  L_('Celtic modal', 'Folk & country', 'dorian', 'i bVII i bVII bIII bVII i i', { g: '6/8 Afro-Cuban bell', tempo: 110 }),
  L_('Bossa nova opening', 'Latin', 'major', 'Imaj7:8 II7:8 ii7 V7 Imaj7:8'),
  L_('Andalusian cadence', 'Latin', 'aeolian', 'i bVII bVI V', { g: 'Rumba clave 3-2', bass: 'rootfifth', tempo: 108 }),
  L_('Son montuno', 'Latin', 'major', 'I IV V IV', { g: 'Son clave 3-2 + tumbao', bass: 'rootfifth', tempo: 104 }),
  L_('Minor salsa vamp', 'Latin', 'aeolian', 'i iv V7 i', { g: 'Son clave 3-2 + tumbao', bass: 'rootfifth', tempo: 100 }),
  L_('Samba ii–V', 'Latin', 'major', 'ii7 V7 Imaj7 VI7', { g: 'Samba', tempo: 104 }),
  L_('Epic minor', 'Minor & cinematic', 'aeolian', 'i bVI bIII bVII'),
  L_('Dark pop', 'Minor & cinematic', 'aeolian', 'i bVI bVII i'),
  L_('Minor lament', 'Minor & cinematic', 'harmmin', 'i v bVI bIII iv i iv V'),
  L_('Heroic rise', 'Minor & cinematic', 'aeolian', 'bVI bVII i:8'),
  L_('Chromatic mediants', 'Minor & cinematic', 'major', 'I bVI I III', { bass: 'root' }),
  L_('Dorian i–IV', 'Modal', 'dorian', 'i7:8 IV7:8'),
  L_('Mixolydian I–♭VII', 'Modal', 'mixolydian', 'I:8 bVII:8'),
  L_('Lydian float', 'Modal', 'lydian', 'Imaj7:8 II:8', { g: 'Soft ballad', bass: 'root', tempo: 80 }),
  L_('Phrygian i–♭II', 'Modal', 'phrygian', 'i:8 bII:8'),
  L_('Aeolian shuttle', 'Modal', 'aeolian', 'i bVII bVI bVII'),
  L_('Phrygian metal', 'Metal', 'phrygian', 'i5 bII5 i5 bVII5'),
  L_('Galloping minor', 'Metal', 'aeolian', 'i5 bVI5 bVII5 i5'),
  L_('Pachelbel canon', 'Classical', 'major', 'I:2 V:2 vi:2 iii:2 IV:2 I:2 IV:2 V:2'),
  L_('Authentic cadence', 'Classical', 'major', 'I IV V7 I'),
  L_('Circle progression', 'Classical', 'major', 'vi ii V I'),
  L_('Neapolitan cadence', 'Classical', 'harmmin', 'i bII V7 i'),
  L_('Picardy third', 'Classical', 'harmmin', 'i iv V I'),
  // ---- added later (new ones go at the end) ----
  L_('Optimistic I–IV–vi–V', 'Pop', 'major', 'I IV vi V'),
  L_('Anthem IV–I–V–vi', 'Pop', 'major', 'IV I V vi'),
  L_('50s with a ii', 'Pop', 'major', 'I vi ii V', { g: 'Half-time shuffle', bass: 'arp', tempo: 80 }),
  L_('Line cliché', 'Pop', 'major', 'I Imaj7 I7 IV', { bass: 'root', tempo: 84 }),
  L_('Add9 shimmer', 'Pop', 'major', 'Iadd9 Vsus4 vi7 IVadd9'),
  L_('Minor plagal lift', 'Pop', 'major', 'I IV iv I', { bass: 'rootfifth' }),
  L_('Dance-floor climb', 'Pop', 'major', 'IV V vi vi', { g: 'Disco', bass: 'octaves', tempo: 120 }),
  L_('Flat-three rock', 'Rock', 'major', 'I bIII IV I'),
  L_('Sus riff', 'Rock', 'mixolydian', 'I Isus4 bVII IV'),
  L_('Dorian rock cycle', 'Rock', 'dorian', 'i bIII bVII IV'),
  L_('Double plagal', 'Rock', 'mixolydian', 'bVII IV I I'),
  L_('Half-time stomp', 'Rock', 'aeolian', 'i5:8 bVI5 bVII5', { g: 'Half-time rock', tempo: 88 }),
  L_('16-bar blues', 'Blues', 'mixolydian', 'I7 I7 I7 I7 I7 I7 I7 I7 IV7 IV7 I7 I7 V7 IV7 I7 V7'),
  L_('Slow blues with a ii–V', 'Blues', 'mixolydian', 'I7 IV7 I7 I7 IV7 IV7 I7 VI7 ii7 V7 I7:2 VI7:2 ii7:2 V7:2', {
    g: 'Slow blues 12/8',
    tempo: 60
  }),
  L_('Minor blues with a ii–V', 'Blues', 'aeolian', 'i7 iv7 i7 i7 iv7 iv7 i7 i7 iiø7 V7b9 i7 V7b9'),
  L_('Boogie three-chord', 'Blues', 'mixolydian', 'I7 I7 IV7 I7 V7 IV7 I7 I7', { bass: 'boogie', tempo: 126 }),
  L_('Major thirds cycle', 'Jazz', 'major', 'Imaj7:2 bIII7:2 bVImaj7:2 VII7:2 IIImaj7:2 V7:2 Imaj7:4', { tempo: 150 }),
  L_('Step-down ii–Vs', 'Jazz', 'major', 'Imaj7 viiø7:2 III7b9:2 vi7 v7:2 I7:2 IVmaj7:8'),
  L_('Flat-side turnaround', 'Jazz', 'major', 'Imaj7:2 bIII7:2 bVImaj7:2 bII7:2'),
  L_('Minor line cliché', 'Jazz', 'aeolian', 'i:2 imaj7:2 i7:2 i6:2', { bass: 'root', tempo: 96 }),
  L_('Diminished passing chords', 'Jazz', 'major', 'Imaj7:2 #i°7:2 ii7:2 #ii°7:2 iii7:2 VI7:2 ii7:2 V7:2'),
  L_('Jazz ballad ii–V–I–VI', 'Jazz', 'major', 'ii9 V13 Imaj9 VI7b9', { g: 'Jazz ballad', bass: 'halves', tempo: 66 }),
  L_('Gospel 3–6–2–5–1', 'Soul & gospel', 'major', 'iii7:2 VI7:2 ii7:2 V7:2 Imaj7:8'),
  L_('Motown walk-up', 'Soul & gospel', 'major', 'Imaj7 ii7 iii7 IVmaj7', { g: 'Motown soul', tempo: 104 }),
  L_('Neo-soul turnaround', 'Soul & gospel', 'major', 'ii9 V13 Imaj9 VI7#9', { g: 'Boom bap', bass: 'rootfifth', tempo: 82 }),
  L_('Gospel I–I7–IV–iv', 'Soul & gospel', 'major', 'I I7 IV iv', { bass: 'halves' }),
  L_('Funk-rock Dorian', 'Funk', 'dorian', 'i7 i7 bVII IV'),
  L_('One-chord vamp', 'Funk', 'mixolydian', 'I9:16'),
  L_('Jazz-funk i9–IV13', 'Funk', 'dorian', 'i9:8 IV13:8'),
  L_('Afrobeat two-chord', 'Funk', 'dorian', 'i7:8 iv7:8', { g: 'Afrobeat', bass: 'push', tempo: 108 }),
  L_('Old-time Mixolydian', 'Folk & country', 'mixolydian', 'I I bVII I'),
  L_('Mountain minor', 'Folk & country', 'aeolian', 'i bVII i V'),
  L_('Country two-step', 'Folk & country', 'major', 'I I IV IV V V I I', { g: 'Country two-step', tempo: 104 }),
  L_('Cha-cha ii–V vamp', 'Latin', 'major', 'ii7 V7 ii7 V7', { g: 'Cha-cha', bass: 'tumbao', tempo: 116 }),
  L_('Bossa minor', 'Latin', 'aeolian', 'i7:8 iiø7 V7b9 i7:8'),
  L_('Reggaeton loop', 'Latin', 'aeolian', 'i bVI iv V', { g: 'Reggaeton', bass: 'push', tempo: 92 }),
  L_('Salsa I–IV–V with tumbao', 'Latin', 'major', 'I IV V IV', { g: 'Son clave 3-2 + tumbao', bass: 'tumbao', tempo: 96 }),
  L_('Ska upstroke', 'Latin', 'major', 'I IV I V', { g: 'Ska', bass: 'walking', gc: 'offbeat', tempo: 140 }),
  L_('Minor wander', 'Minor & cinematic', 'aeolian', 'i bIII bVII bVI'),
  L_('Dorian hope', 'Minor & cinematic', 'dorian', 'i IV bIII bVII'),
  L_('Harmonic-minor drama', 'Minor & cinematic', 'harmmin', 'i V7 bVI V7'),
  L_('Heroic major', 'Minor & cinematic', 'major', 'I bVI bVII I', { bass: 'pedal' }),
  L_('Dorian i–ii', 'Modal', 'dorian', 'i7 ii7 i7 ii7'),
  L_('Mixolydian I–v', 'Modal', 'mixolydian', 'I:8 v7:8'),
  L_('Lydian I–II over a pedal', 'Modal', 'lydian', 'Imaj7 II Imaj7 II', { bass: 'pedal', tempo: 92 }),
  L_('Harmonic-minor metal', 'Metal', 'harmmin', 'i5 bVI5 V5 i5'),
  L_('Tritone menace', 'Metal', 'phrygian', 'i5 bV5 i5 bII5'),
  L_('Power-metal gallop', 'Metal', 'aeolian', 'i5 bVII5 bVI5 bVII5', { bass: 'gallop', tempo: 150 }),
  L_('Descending fifths', 'Classical', 'harmmin', 'i iv bVII bIII bVI ii° V i'),
  L_('Deceptive cadence', 'Classical', 'major', 'I IV V vi')
];
export const CATS = Object.keys(FEELS);
export const KEYMODES = [
  ['major', 'Major', 'ionian'],
  ['aeolian', 'Natural minor', 'aeolian'],
  ['harmmin', 'Harmonic minor', 'harmmin'],
  ['dorian', 'Dorian', 'dorian'],
  ['mixolydian', 'Mixolydian', 'mixolydian'],
  ['lydian', 'Lydian', 'lydian'],
  ['phrygian', 'Phrygian', 'phrygian']
];
export const MAJORLIKE = ['major', 'mixolydian', 'lydian'];

/* ================= Improvise: what the instrument shows, the drills and the reference sheets ================= */
/** Which notes the Improvise page puts on the instrument. */
export const IMP_NOTES = [
  ['chord', 'Scale for each chord'],
  ['key', 'Key scale'],
  ['pent', 'Pentatonic'],
  ['blues', 'Blues'],
  ['tones', 'Chord tones only']
];
/** What its dots say: nothing, the note, its degree in the key, or its degree in the chord sounding. */
export const IMP_LABS = [
  ['none', 'Plain'],
  ['note', 'Notes'],
  ['key', 'Degree in key'],
  ['chord', 'Degree of chord']
];
/** One rule to practise under. Three of them limit the notes on show. */
export const IMP_DRILLS = [
  ['free', 'Free play'],
  ['beat1', 'Target on beat 1'],
  ['three', 'Three notes'],
  ['string', 'One string'],
  ['rhythm', 'One note, rhythm only']
];
/** The sheets of the reference panel beside the instrument. */
export const IMP_SHEETS = [
  ['scales', 'Scale per chord'],
  ['targets', 'Targets'],
  ['modes', 'Mode moods'],
  ['phrase', 'Phrasing'],
  ['licks', 'Lick ideas'],
  ['games', 'Games']
];
/* ================= The Workshop: the one section that holds writing a progression, writing a solo and improvising ================= */
/** The section's name, everywhere it is shown. */
export const SHOP_NAME = 'Workshop';
/** Its three parts: [id, name]. Progression and Solo are the Write tools; Improvise is the play-along page. */
export const SHOP_TABS = [
  ['prog', 'Progression'],
  ['solo', 'Solo'],
  ['imp', 'Improvise']
];

/* ================= Jamming, on the Jam page ================= */
/** The forms to jam on (their chords, feel and advice are in jam.ts). */
export const JAM_FORMS = [
  ['funk', 'One-chord funk'],
  ['dorian', 'Two-chord Dorian'],
  ['mixo', 'Mixolydian rock'],
  ['blues', '12-bar blues'],
  ['desc', 'Descending minor'],
  ['modal', 'Modal, 32 bars']
];
/** The sheets of the Jam page's reference panel: Jamming (jam.ts), then the drum and bass playbook (jambook.ts). */
export const JAM_SHEETS = [
  ['jam', 'Jamming'],
  ['drums', 'Drums'],
  ['bass', 'Bass'],
  ['both', 'Drums and bass'],
  ['feel', 'Feel'],
  ['grow', 'Growing a jam'],
  ['rules', 'The rules'],
  ['routine', 'Routine']
];
/** The player's place in the band: that member of the band sits out. */
export const JAM_ROLES = [
  ['lead', 'Lead'],
  ['rhythm', 'Rhythm guitar'],
  ['bass', 'Bass'],
  ['keys', 'Keys']
];
/** What the band does bar by bar. */
export const JAM_BANDS = [
  ['all', 'Plays throughout'],
  ['trade', 'Trades with you'],
  ['stop', 'Stop time: a hit on beat 1'],
  ['solos', 'Solos in turn, a chorus each'],
  ['shape', 'A long jam: build, drop, out']
];
/** What is under the player's bars when trading. */
export const JAM_UNDER = [
  ['band', 'The band comps'],
  ['rhythm', 'Bass and drums'],
  ['drums', 'Drums alone'],
  ['none', 'Silence']
];
/** How long each side of a trade is. */
export const JAM_TLENS = [
  ['1', '1 bar'],
  ['2', '2 bars'],
  ['4', '4 bars'],
  ['8', '8 bars'],
  ['chorus', 'A whole chorus']
];
/** Who answers the player when trading. */
export const JAM_ANSWERS = [
  ['auto', 'Keys (guitar when you are the keys)'],
  ['keys', 'Keys'],
  ['guitar', 'Guitar'],
  ['bass', 'Bass'],
  ['drums', 'Drums']
];
/** The members of the band that can be put in or out for the jam, and the three settings of each. */
export const JAM_MEMBERS = [
  ['drums', 'Drums'],
  ['bass', 'Bass'],
  ['keys', 'Keys'],
  ['guitar', 'Guitar'],
  ['lead', 'Lead line']
];
export const JAM_INOUT = [
  ['auto', 'Auto'],
  ['in', 'In'],
  ['out', 'Out']
];
/** Who can take a chorus when the band solos in turn. */
export const JAM_SOLOISTS = [
  ['you', 'You'],
  ['keys', 'Keys'],
  ['guitar', 'Guitar'],
  ['bass', 'Bass'],
  ['drums', 'Drums break']
];
/** How a jam ends. */
export const JAM_ENDINGS = [
  ['home', 'Stop on the home chord'],
  ['hold', 'Hold the home chord'],
  ['rit', 'Slow down into the home chord'],
  ['tag2', 'Tag: the last 2 bars three times'],
  ['tag4', 'Tag: the last 4 bars three times']
];
export const JAM_COUNTS = [
  ['0', 'No count-in'],
  ['1', 'Count 1 bar'],
  ['2', 'Count 2 bars']
];
/** How long a section of the long jam can be: worked out from the form, a number of bars, or a number of times through the form. */
export const JAM_SLENS = [
  ['auto', 'Auto'],
  ['4', '4 bars'],
  ['8', '8 bars'],
  ['12', '12 bars'],
  ['16', '16 bars'],
  ['1c', '1 chorus'],
  ['2c', '2 choruses'],
  ['3c', '3 choruses'],
  ['4c', '4 choruses']
];
/** Whether a form is loaded in the key it is usually called in, or in the session's key. */
export const JAM_KEYIN = [
  ['usual', 'Its usual key'],
  ['session', 'The session’s key']
];
/** How many times through the form before the band ends by itself (0: until it is stopped). */
export const JAM_CHORUSES = [0, 1, 2, 3, 4, 6, 8, 12, 16];
/** The written parts of a jam (the lines and voicings themselves are in jamparts.ts): the ids a bass line, a set of chord
 *  voicings and a set of arpeggios can have ('gen': worked out from the chords), and what the instrument shows:
 *  'notes' the page's own picture, 'part' the part of the player's role, 'arps' the arpeggios. */
export const JAM_PART_BASS = ['simple', 'std', 'busy'];
export const JAM_PART_CHORDS = ['basic', 'shell', 'colour', 'gen'];
export const JAM_PART_ARPS = ['seventh', 'triad', 'move', 'gen'];
export const JAM_PART_SHOW = ['notes', 'part', 'arps'];

/* ================= The Songwriter's Notebook ================= */
export const NB_TOOLS = [
  ['rhyme', 'Rhyme bank'],
  ['meter', 'Meter check'],
  ['titles', 'Title bank']
];
/** The three views of a song in the Notebook. */
export const NB_LOOKS = [
  ['page', 'Page'],
  ['board', 'Board'],
  ['path', 'Path']
];
/** What the lyric can show besides its words. */
export const NB_SHOWS = [
  ['counts', 'Counts'],
  ['stress', 'Stress'],
  ['chords', 'Chords'],
  ['map', 'Rhyme map']
];
/** The steps of the Path: [id, name, what it is for]. */
export const NB_STEPS = [
  ['spark', 'Spark', 'find something to write about'],
  ['gather', 'Gather', 'collect words before you need them'],
  ['shape', 'Shape', 'plan the sections and the hook'],
  ['draft', 'Draft', 'write the lines'],
  ['polish', 'Polish', 'check it and fix it']
];

/* ================= Write: the ideas of the page, the motif's transforms and the shapes of a solo ================= */
/** The ideas of the Write page: [half ('prog' or 'solo'), group in the dropdown, id, kind ('tool' does something, 'tip' is text), name]. */
export const WRITE_IDEAS: [string, string, string, string, string][] = [
  ['prog', 'Start', 'skel', 'tool', 'Skeleton: home, away, tension, home'],
  ['prog', 'Start', 'lib', 'tool', 'A library progression with one thing changed'],
  ['prog', 'Substitute a chord', 'tritone', 'tool', 'Tritone substitution'],
  ['prog', 'Substitute a chord', 'secdom', 'tool', 'Secondary dominant'],
  ['prog', 'Substitute a chord', 'borrow', 'tool', 'Borrow from the parallel key'],
  ['prog', 'Substitute a chord', 'relative', 'tool', 'Swap for a relative'],
  ['prog', 'Bass line first', 'pedal', 'tool', 'Pedal point'],
  ['prog', 'Shape and length', 'qa', 'tool', 'Question and answer: twice as long'],
  ['prog', 'Shape and length', 'cad', 'tip', 'Cadences: five ways to end a phrase'],
  ['prog', 'Shape and length', 'forms', 'tip', 'Common forms'],
  ['prog', 'The key', 'keychords', 'tip', 'The key’s chords and their jobs'],
  ['solo', 'Tools', 'motif', 'tool', 'Motif and development'],
  ['solo', 'Tools', 'arc', 'tool', 'The arc, chorus by chorus'],
  ['solo', 'Tips', 'tips', 'tip', 'Solo-writing tips']
];
/** What can be done to a motif: [id, name]. */
export const WRITE_XF = [
  ['repeat', 'Repeat'],
  ['sequp', 'Sequence up'],
  ['seqdown', 'Sequence down'],
  ['invert', 'Invert'],
  ['retro', 'Retrograde'],
  ['displace', 'Displace'],
  ['fragment', 'Fragment'],
  ['augment', 'Augment'],
  ['diminish', 'Diminish']
];
/** The shapes of a four-chorus solo: [id, name, the level (1 calm to 5 busiest) of each chorus]. */
export const WRITE_ARCS: [string, string, number[]][] = [
  ['build', 'Slow build', [1, 2, 4, 5]],
  ['late', 'Peak in chorus 3, then land', [2, 3, 5, 2]],
  ['hot', 'Start hot, cool, build', [4, 2, 3, 5]]
];
/** The note lengths the motif grid adds: [sixteenths, name]. */
export const WRITE_LENS = [
  ['1', '16th'],
  ['2', '8th'],
  ['4', 'Quarter'],
  ['8', 'Half']
];
/** Motifs to start from: [id, name, notes as [start in sixteenths, length in sixteenths, scale step above the key note]]. */
export const WRITE_MOTIFS: [string, string, [number, number, number][]][] = [
  [
    'third',
    'Up a third and back',
    [
      [2, 2, 2],
      [4, 2, 4],
      [6, 2, 5],
      [8, 6, 4]
    ]
  ],
  [
    'step',
    'Three steps up',
    [
      [0, 2, 0],
      [2, 2, 1],
      [4, 4, 2]
    ]
  ],
  [
    'leap',
    'Leap, then fall by step',
    [
      [0, 4, 0],
      [4, 2, 4],
      [6, 2, 3],
      [8, 4, 2]
    ]
  ],
  [
    'push',
    'Off the beat',
    [
      [2, 3, 4],
      [5, 3, 4],
      [8, 2, 2],
      [10, 2, 1],
      [12, 4, 0]
    ]
  ],
  [
    'turn',
    'A turn round one note',
    [
      [0, 2, 4],
      [2, 2, 5],
      [4, 2, 4],
      [6, 2, 3],
      [8, 8, 4]
    ]
  ]
];

/* ================= Reading: the topics of the reference, the rhythm examples and the drills ================= */
/** The topics of the Reading page. Tab and staff is for fretted instruments only. */
export const READ_TOPICS = [
  ['notes', 'Notes on the staff'],
  ['keysig', 'Key signatures'],
  ['rhythm', 'Rhythm'],
  ['tab', 'Tab and staff'],
  ['chart', 'Charts and signs']
];
/** Which notes the Notes topic writes on the staff. */
export const READ_SHOWS = [
  ['key', 'Notes of the key'],
  ['open', 'Open strings only'],
  ['ledger', 'Ledger-line notes only']
];
/** How the chart names its chords. */
export const READ_NUMS = [
  ['names', 'Names'],
  ['roman', 'Roman numerals'],
  ['nash', 'Nashville numbers']
];
/** A written rhythm example: the beats in its bar, its bars as note lengths in sixteenths (negative: a rest),
 *  the notes tied to the next one ("bar-note"), and what it shows. */
export interface ReadPat {
  id: string;
  name: string;
  beats: number;
  bars: number[][];
  ties: string[];
  text: string;
}
export const READ_PATS: ReadPat[] = [
  {
    id: 'basic',
    name: 'Quarters and eighths',
    beats: 4,
    bars: [
      [4, 4, 2, 2, 4],
      [2, 2, 2, 2, 8]
    ],
    ties: [],
    text: 'A *quarter note* lasts one beat. Two *eighth notes* share a beat: count “1 and”. A *half note* lasts two beats.'
  },
  {
    id: 'dotted',
    name: 'Dotted quarter',
    beats: 4,
    bars: [
      [6, 2, 4, 4],
      [6, 2, 8]
    ],
    ties: [],
    text: 'A *dot* adds half the note’s length again. A dotted quarter lasts a beat and a half, so the next note lands on an “and”.'
  },
  {
    id: 'synco',
    name: 'Ties across the beat',
    beats: 4,
    bars: [
      [2, 4, 2, 2, 2, 4],
      [4, 2, 2, 4, 4]
    ],
    ties: ['0-2', '1-2'],
    text: 'A *tie* joins two notes of the same pitch into one sound. Play the first and hold through the second. Counts in brackets are held or silent, not played.'
  },
  {
    id: 'sixteen',
    name: 'Sixteenths',
    beats: 4,
    bars: [
      [1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 4],
      [3, 1, 4, 2, 2, -4]
    ],
    ties: [],
    text: 'Four *sixteenth notes* fill a beat: count “1 e and a”. Two beams, or two flags, mean sixteenths. This is the size of one step on Studio’s grid.'
  },
  {
    id: 'rests',
    name: 'Rests',
    beats: 4,
    bars: [
      [4, -4, 2, 2, -4],
      [-2, 2, 4, -8]
    ],
    ties: [],
    text: 'A *rest* is counted like a note and played as silence. The half rest sits on the middle line; the quarter rest is the zigzag.'
  },
  {
    id: 'three',
    name: 'Three in a bar (3/4)',
    beats: 3,
    bars: [[4, 2, 2, 4], [12]],
    ties: [],
    text: 'The *time signature* is read top to bottom: the top number is the beats in a bar, the bottom the note that gets one beat (4 means a quarter note). 3/4 is three quarter-note beats; a *dotted half note* fills the bar.'
  }
];
/** The trainer's drills, and its settings. */
export const READ_DRILLS = [
  ['name', 'Name the note'],
  ['find', 'Find it on the instrument'],
  ['key', 'Name the key']
];
export const READ_CLEFS = [
  ['both', 'Both hands'],
  ['treble', 'Right hand · treble'],
  ['bass', 'Left hand · bass']
];
export const READ_RANGES = [
  ['staff', 'On the staff only'],
  ['ledger', 'With ledger lines']
];
export const READ_ACCS = [
  ['none', 'None'],
  ['key', 'Key signature only'],
  ['all', 'All, with signs']
];
/** The signs glossary of the Charts topic: a name, what it means, and the small drawing that goes with it ('' for none). */
export const READ_SIGNS: [string, string, string][] = [
  ['repeat', 'Repeat signs', 'Play everything between them once more.'],
  ['endings', '1st and 2nd endings', 'First time play bracket 1; on the repeat skip it and play bracket 2.'],
  ['simile', 'Repeat the bar', 'Play the bar before it again.'],
  ['dc', 'D.C. (da capo)', 'Go back to the very start. “D.C. al Fine”: and stop at the word Fine.'],
  ['ds', 'D.S. (dal segno)', 'Go back to the sign and play from there. “D.S. al Coda”: then jump to the coda when told.'],
  ['coda', 'Coda', 'A separate ending. “To Coda” means jump to this sign.'],
  ['slash', 'Slash', 'One beat of the chord above it. The rhythm is yours.'],
  ['symbol', 'Chord symbol', 'The letter is the root; what follows is the chord type. It lasts until the next symbol.'],
  ['dyn', 'Dynamics', 'How loud: pp very soft, p soft, mp and mf medium, f loud, ff very loud.'],
  ['hairpin', 'Louder, softer', 'An opening hairpin (crescendo): get louder. A closing one (diminuendo): get softer.'],
  ['tie', 'Tie and slur', 'Same pitch joined: one sound, both lengths. Over different pitches the curve is a slur: play them smoothly.'],
  ['stacc', 'Staccato and accent', 'A dot over or under the note: play it short. A wedge: play it louder than its neighbours.'],
  ['tenuto', 'Tenuto', 'A dash: hold the note for its full length.'],
  ['fermata', 'Fermata', 'Hold the note longer than written; the band waits.'],
  ['tabmarks', 'Tab marks', 'h hammer-on, p pull-off, / slide, b bend, x muted.']
];

/* ================= Backing: bass lines & lead runs over the changes ================= */
export const BASSLINES = [
  ['off', 'Off'],
  ['root', 'Roots · whole notes'],
  ['quarters', 'Root quarters'],
  ['rootfifth', 'Root & fifth · two-feel'],
  ['walking', 'Walking · jazz'],
  ['eighths', 'Driving 8ths · rock'],
  ['octaves', 'Octaves · disco'],
  ['arp', 'Arpeggiated · 1-3-5-8'],
  ['bossa', 'Bossa nova'],
  ['funk', 'Funk syncopation'],
  ['reggae', 'Reggae · one drop'],
  ['halves', 'Half notes · roots'],
  ['pedal', 'Pedal · 8ths on the key note'],
  ['push', 'Push · 3+3+2'],
  ['boogie', 'Boogie · 1-3-5-6-♭7'],
  ['gallop', 'Gallop · metal'],
  ['tumbao', 'Tumbao · salsa'],
  ['comp', 'With the chords · doubles the strum'],
  ['kick', 'With the kick · doubles the bass drum']
];
export const LEADS = [
  ['arp', 'Arpeggios'],
  ['scale', 'Chord scales'],
  ['key', 'Key scale']
];
export const PLAYS = [
  ['chords', 'Chords'],
  ['arp', 'Arpeggios'],
  ['scale', 'Scales'],
  ['off', 'Sit out']
];
export const playsOf = (c: { role: string; lead: string }): string => (c.role === 'run' ? (c.lead === 'arp' ? 'arp' : 'scale') : c.role);
// run patterns: [id, name, example in note numbers (1 = the root, 2 = the next note up …)]
export const LPATS = [
  ['updown', 'Up & down', '1 2 3 4 3 2'],
  ['up', 'Up', '1 2 3 4'],
  ['down', 'Down', '4 3 2 1'],
  ['downup', 'Down & up', '4 3 2 1 2 3'],
  ['thirds', 'In 3rds', '1 3 2 4 3 5'],
  ['groups3', 'Groups of 3', '123 234 345'],
  ['groups4', 'Groups of 4', '1234 2345'],
  ['pedal', 'Pedal on the root', '1 2 1 3 1 4'],
  ['alberti', 'Alberti', '1 3 2 3'],
  ['leap', 'Octave leap', '1 8 7 6 5'],
  ['fourths', 'In 4ths', '1 4 2 5 3 6'],
  ['sixths', 'In 6ths', '1 6 2 7 3 8'],
  ['random', 'Random', 'a new order each chord'],
  ['custom', 'Custom', 'type your own']
];
export const RUN_PATS = LPATS.filter(p => p[0] !== 'custom'); // for the Scales and Arpeggios pages, which have no chord to count from
export const LRATES = [
  ['1', 'Quarter notes'],
  ['2', '8th notes'],
  ['3', 'Triplets'],
  ['4', '16th notes']
];
export const COMPS = [
  ['pad', 'Pad · held chord'],
  ['halves', 'Half notes'],
  ['quarters', 'Quarter-note strums'],
  ['eighths', 'Straight 8ths'],
  ['strum', 'Pop strum · D DU UDU'],
  ['offbeat', 'Offbeat skank'],
  ['charleston', 'Charleston · 1 and &2'],
  ['push', 'Push · 3+3+2'],
  ['funk', 'Funk 16th stabs'],
  ['bossa', 'Bossa comp'],
  ['picked', 'Fingerpicked · broken chord'],
  ['custom', 'Custom · draw your own on a step grid']
];

export const PSECTIONS: [string, string][] = [
  ['p-prog', 'Progression'],
  ['p-lib', 'Library']
];
// The Progression page shows one of these at a time and has no tabs: the Library opens from the rail.
// (Ideas and Build from the key are in the chord pop-up; the mix and the backing are on the Rig pages; saving is in the Repertoire.)
export const BUSES: [Part, string][] = [
  ['guitar', 'Guitar'],
  ['keys', 'Keys'],
  ['bass', 'Bass'],
  ['drums', 'Drums']
];
export const PARTS: ['guitar' | 'keys', string][] = [
  ['guitar', 'Guitar'],
  ['keys', 'Keys']
];

// the drawer under the neck: one tab bar for every section of the page
export const DTABS: Record<string, [string, string][]> = {
  // one section each: what the dropdowns above the instrument do not already cover
  chords: [['voicings', 'Voicings']],
  scales: [['shape', 'Scale']],
  // nothing, except while an arpeggio of your own is being built
  arpeggios: [['create', 'Create your own']],
  rhythm: [['grooves', 'Grooves & kit']]
};

export const SYSTEMS = [
  ['nps', 'Positions', 'Three notes per string, or the five boxes for pentatonic and blues scales'],
  ['caged', 'CAGED', 'Five shapes, each built around one of the open C, A, G, E and D chord forms'],
  [
    'segovia',
    'Segovia',
    'Andrés Segovia’s own fingerings for the major and minor scales (standard tuning), often one way up and another way down; other scales get fingerings in his style'
  ]
];
export const SPEEDS: [string, string, number][] = [
  ['slow', 'Slow', 0.32],
  ['med', 'Medium', 0.18],
  ['fast', 'Fast', 0.11]
];
// swing: every second note (or 16th) comes late, so pairs go long–short; 0.5 is a full triplet feel
export const SWINGS: [number, string][] = [
  [0, 'Straight'],
  [0.15, 'Light swing'],
  [0.3, 'Medium swing'],
  [0.5, 'Triplet swing']
];
