/* Studio — Web Audio: sound presets for guitar, bass, keys and drums (Karplus-Strong strings tuned with a
   fractional delay, subtractive synth voices, a synthesized kit), per-part drive / chorus / reverb / delay,
   mix buses with meters and a place in the stereo picture, and a look-ahead step scheduler.
   Exposed to the rest of the app as window.ST.A (see expose.ts). Nothing here touches the browser until init(). */
import type { Midi } from './theory';

/* ---------------- Types ---------------- */
export type Part = 'guitar' | 'bass' | 'keys' | 'drums';
/** A mix bus: a part name, a preview bus ("guitar~": same sound at full level), or "master". */
export type BusName = string;

/** Plucked string. pick: 0 hard … 0.9 soft; decay per sample; lp: tone filter Hz; mute: longest note in seconds. */
export interface KsPreset {
  pick: number;
  decay: number;
  lp: number;
  body?: boolean;
  mute?: number;
  lvl?: number;
}
/** One oscillator of a synth voice: [waveform, frequency multiple, gain, detune in cents]. */
export type OscSpec = [OscillatorType, number, number, number];
/** Synth voice. f: filter × pitch; fenv: extra filter at the attack; fdec: its decay; a: attack s; s: sustain level; tau: decay time; r: release.
 *  tine: a bell partial struck with the note, [frequency multiple, level, decay time in s]: louder the harder the key is hit. */
export interface SynPreset {
  osc: OscSpec[];
  tine?: [number, number, number];
  f: number;
  fenv?: number;
  fdec?: number;
  q?: number;
  a: number;
  s: number;
  tau: number;
  r: number;
  lvl?: number;
}
export interface KitPreset {
  tune: number;
  dec: number;
  brush?: boolean;
  e808?: boolean;
}
/** Effect amounts, 0..100. */
export interface Fx {
  drive: number;
  chorus: number;
  reverb: number;
  delay: number;
}
export interface Preset {
  ks?: KsPreset;
  syn?: SynPreset;
  kit?: KitPreset;
  fx: Fx;
}
/** [id, name, description, preset] */
export type SoundDef = [string, string, string, Preset];
/** A part's sound as the player set it: the preset plus tone / sustain / attack (0..100, 50 = as designed) and effects. */
export interface SoundSettings extends Fx {
  preset: string;
  tone: number;
  sustain: number;
  attack: number;
}

export interface PlayOptions {
  t?: number;
  strum?: number | null;
  dur?: number;
  vel?: number;
  bus?: BusName;
}
/** What the scheduler needs: read every step, so tempo, swing and loop can change while playing. */
export interface TransportConfig {
  tempo: () => number;
  stepsPerBeat: () => number;
  /** 0 straight … 0.5 triplet feel */
  swing?: () => number;
  /** swing every second step whatever the grid (scale and arpeggio runs) */
  swingPairs?: boolean;
  length?: () => number;
  loop?: () => boolean;
  /** schedule the sounds of step i at audio time t */
  onStep: (i: number, t: number) => void;
  /** called when step i is heard */
  onVisual?: (i: number) => void;
  onEnd?: () => void;
}
type DrumFn = (t: number, v: number) => void;

interface Bus {
  in: GainNode;
  pre: GainNode;
  sh: WaveShaperNode;
  post: GainNode;
  cab: BiquadFilterNode;
  dry: GainNode;
  chd: DelayNode;
  wet: GainNode;
  lfo: OscillatorNode;
  lfoG: GainNode;
  g: GainNode;
  an: AnalyserNode;
  buf: Float32Array<ArrayBuffer>;
  rs: GainNode;
  ds: GainNode;
  chOn: boolean;
}

/* ---------------- Pure helpers (no audio context needed) ---------------- */
/** MIDI note number → frequency in Hz (A4 = 69 = 440). */
export const mtof = (m: Midi): number => 440 * 2 ** ((m - 69) / 12);
export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export const SOUNDS: Record<Part, SoundDef[]> = {
  guitar: [
    [
      'clean',
      'Clean electric',
      'Bright single-coil with a touch of chorus',
      { ks: { pick: 0.25, decay: 0.998, lp: 5200 }, fx: { drive: 0, chorus: 25, reverb: 20, delay: 0 } }
    ],
    [
      'acoustic',
      'Acoustic steel',
      'Ringing steel strings with body',
      { ks: { pick: 0.08, decay: 0.9982, lp: 8000, body: true, lvl: 0.8 }, fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 } }
    ],
    [
      'nylon',
      'Nylon classical',
      'Soft, round, thumb-plucked',
      { ks: { pick: 0.62, decay: 0.9976, lp: 3200, body: true }, fx: { drive: 0, chorus: 0, reverb: 30, delay: 0 } }
    ],
    [
      'jazz',
      'Jazz archtop',
      'Warm, dark neck pickup',
      { ks: { pick: 0.55, decay: 0.997, lp: 1700, lvl: 1.25 }, fx: { drive: 0, chorus: 0, reverb: 18, delay: 0 } }
    ],
    [
      'drive',
      'Overdrive',
      'Crunchy amp that sustains',
      { ks: { pick: 0.2, decay: 0.9988, lp: 4200 }, fx: { drive: 55, chorus: 0, reverb: 22, delay: 15 } }
    ],
    [
      'muted',
      'Palm-muted',
      'Short, chunky, damped notes',
      { ks: { pick: 0.35, decay: 0.986, lp: 2400, mute: 0.22 }, fx: { drive: 25, chorus: 0, reverb: 10, delay: 0 } }
    ]
  ],
  bass: [
    [
      'finger',
      'Fingered',
      'Round, warm electric bass',
      { ks: { pick: 0.6, decay: 0.9975, lp: 1400, lvl: 1.2 }, fx: { drive: 0, chorus: 0, reverb: 5, delay: 0 } }
    ],
    [
      'pick',
      'Picked',
      'Punchy, with a clear attack',
      { ks: { pick: 0.15, decay: 0.9975, lp: 2600 }, fx: { drive: 12, chorus: 0, reverb: 5, delay: 0 } }
    ],
    [
      'slap',
      'Slap',
      'Bright pop and thump',
      { ks: { pick: 0, decay: 0.996, lp: 5200, lvl: 0.55 }, fx: { drive: 0, chorus: 0, reverb: 6, delay: 0 } }
    ],
    [
      'upright',
      'Upright',
      'Woody acoustic double bass',
      { ks: { pick: 0.75, decay: 0.9945, lp: 850, body: true, lvl: 1.35 }, fx: { drive: 0, chorus: 0, reverb: 15, delay: 0 } }
    ],
    [
      'synth',
      'Synth bass',
      'Analog saw with a filter snap',
      {
        syn: {
          osc: [
            ['sawtooth', 1, 0.6, 0],
            ['square', 0.5, 0.5, 0]
          ],
          f: 2,
          fenv: 6,
          fdec: 0.16,
          q: 2,
          a: 0.004,
          s: 0.7,
          tau: 0.6,
          r: 0.06,
          lvl: 1.25
        },
        fx: { drive: 0, chorus: 0, reverb: 4, delay: 0 }
      }
    ]
  ],
  keys: [
    [
      'epiano',
      'Electric piano',
      'Soft tine piano',
      {
        syn: {
          osc: [
            ['triangle', 1, 1, 0],
            ['sine', 2, 0.25, 0]
          ],
          tine: [7, 0.16, 0.07],
          f: 6,
          a: 0.006,
          s: 0.35,
          tau: 0.5,
          r: 0.12
        },
        fx: { drive: 0, chorus: 20, reverb: 20, delay: 0 }
      }
    ],
    [
      'grand',
      'Grand piano',
      'Bright hammer, natural decay',
      {
        syn: {
          osc: [
            ['triangle', 1, 1, 0],
            ['sawtooth', 1, 0.3, 4],
            ['sine', 2, 0.25, 0],
            ['sine', 3, 0.08, 0]
          ],
          f: 2.5,
          fenv: 8,
          fdec: 0.35,
          a: 0.002,
          s: 0.12,
          tau: 1.4,
          r: 0.25
        },
        fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 }
      }
    ],
    [
      'organ',
      'Organ',
      'Drawbar organ, full sustain',
      {
        syn: {
          osc: [
            ['sine', 1, 1, 0],
            ['sine', 2, 0.55, 0],
            ['sine', 3, 0.35, 0],
            ['sine', 4, 0.25, 0],
            ['sine', 8, 0.12, 0]
          ],
          f: 12,
          a: 0.006,
          s: 1,
          tau: 1,
          r: 0.05,
          lvl: 0.8
        },
        fx: { drive: 15, chorus: 45, reverb: 18, delay: 0 }
      }
    ],
    [
      'pad',
      'Warm pad',
      'Slow swell, lush and wide',
      {
        syn: {
          osc: [
            ['sawtooth', 1, 0.5, -8],
            ['sawtooth', 1, 0.5, 8],
            ['triangle', 0.5, 0.4, -8]
          ],
          f: 2.5,
          a: 0.35,
          s: 0.85,
          tau: 1,
          r: 0.7,
          lvl: 1.1
        },
        fx: { drive: 0, chorus: 40, reverb: 45, delay: 10 }
      }
    ],
    [
      'lead',
      'Synth lead',
      'Bright, buzzy square and saw',
      {
        syn: {
          osc: [
            ['square', 1, 0.5, 0],
            ['sawtooth', 1, 0.5, 6]
          ],
          f: 3,
          fenv: 5,
          fdec: 0.2,
          a: 0.01,
          s: 0.7,
          tau: 0.8,
          r: 0.1,
          lvl: 0.55
        },
        fx: { drive: 0, chorus: 0, reverb: 20, delay: 25 }
      }
    ]
  ],
  drums: [
    [
      'acoustic',
      'Acoustic kit',
      'Natural, open studio kit',
      { kit: { tune: 1, dec: 1 }, fx: { drive: 0, chorus: 0, reverb: 18, delay: 0 } }
    ],
    [
      'tight',
      'Tight & funky',
      'Dry, short, tuned up',
      { kit: { tune: 1.15, dec: 0.65 }, fx: { drive: 0, chorus: 0, reverb: 6, delay: 0 } }
    ],
    [
      'brushes',
      'Brushes',
      'Soft jazz brushes, swishy snare',
      { kit: { tune: 0.95, dec: 1.1, brush: true }, fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 } }
    ],
    [
      'electro',
      'Electronic 808',
      'Booming kick, snappy synth snare',
      { kit: { tune: 1, dec: 1, e808: true }, fx: { drive: 0, chorus: 0, reverb: 12, delay: 0 } }
    ]
  ]
};
const PARTS = Object.keys(SOUNDS) as Part[];
const isPart = (x: string | null): x is Part => !!x && x in SOUNDS;

/** A part's settings with a preset's starting effects (the part's first preset when id is unknown). */
export const soundDefaults = (part: Part, id?: string): SoundSettings => {
  const p = SOUNDS[part].find(x => x[0] === id) || SOUNDS[part][0];
  return Object.assign({ preset: p[0], tone: 50, sustain: 50, attack: 50 }, p[3].fx);
};

/** How a string is plucked for a note, given the player's settings: [pick softness, decay per sample, seconds to render]. */
export function ksArgs(m: Midi, part: Part, k: KsPreset, s: SoundSettings): [number, number, number] {
  const bass = part === 'bass',
    sus = (s.sustain - 50) / 50;
  const pick = clamp(k.pick + ((50 - s.attack) / 50) * 0.35, 0, 0.92);
  // the higher guitar strings lose their ring sooner: the loss grows evenly from the B flat below middle C to the C above it
  const hiDecay = !bass && k.decay > 0.996 ? k.decay - 0.0025 * clamp((m - 58) / 14, 0, 1) : k.decay;
  const decay = Math.min(0.99995, 1 - (1 - hiDecay) * 2 ** (-sus * 2.3));
  const dur = clamp((bass ? 2.6 : 2.2) * 2 ** (sus * 1.2), 0.6, 5);
  return [pick, decay, dur];
}

/** How a string's loop is tuned: n whole samples of delay and an all-pass filter (coefficient c) for the part of a sample
 *  left over. The averaging filter in the loop is half a sample early, so n + frac - 0.5 is the period: without the
 *  all-pass a string can only be a whole number of samples long, which puts the top of a guitar's neck up to 40 cents out. */
export function ksTuning(freq: number, sampleRate: number): { n: number; frac: number; c: number } {
  const period = sampleRate / freq,
    n = Math.max(2, Math.floor(period + 0.5 - 0.12)),
    frac = Math.max(0.05, period + 0.5 - n);
  return { n, frac, c: (1 - frac) / (1 + frac) };
}
/** How strong a pick of softness `pick` leaves a harmonic at w radians per sample (a one-pole low-pass: 1 at the bottom). */
export const pluckLevel = (_k: number, pick: number, w: number): number => (1 - pick) / Math.sqrt(1 - 2 * pick * Math.cos(w) + pick * pick);
/** How strong harmonic k is for a string plucked at `pos` of its length: none where the plucking point is one of its still points. */
export const pluckComb = (k: number, pos: number): number => 2 * Math.abs(Math.sin(Math.PI * k * pos));
/** How bright a note is for how hard it is played: 1 at an ordinary stroke (mid), darker when soft, brighter when hard. */
export const velTone = (vel: number, mid: number): number => clamp(1 + (vel - mid) * 0.8, 0.6, 1.35);
/** How far a plucked note's tone filter closes while it rings (1: not at all). Low strings start with their full buzz and
 *  mellow; high ones lose their top in the string itself. */
export const ringDamp = (m: Midi): number => clamp(0.5 + (m - 33) / 60, 0.5, 1);
/** Where each part sits from left (-1) to right (1): guitar and keys either side of the bass and drums. */
export const PAN: Partial<Record<Part, number>> = { guitar: -0.22, keys: 0.22 };

/** Fourier series of the basic waveforms: the level of harmonic n. */
export const SERIES: Record<string, (n: number) => number> = {
  sine: n => (n === 1 ? 1 : 0),
  square: n => (n % 2 ? 4 / (Math.PI * n) : 0),
  sawtooth: n => (2 / (Math.PI * n)) * (n % 2 ? 1 : -1),
  triangle: n => (n % 2 ? (8 / (Math.PI * Math.PI * n * n)) * (((n - 1) / 2) % 2 ? -1 : 1) : 0)
};

/** How late (in seconds) step i plays because of swing. Odd steps are delayed: 16ths on a 4-steps-per-beat grid,
 *  or every second step when pairs is set. stepSec is one step's length; swing 0.5 gives a 2:1 triplet feel. */
export const swingOffset = (i: number, stepSec: number, swing: number, stepsPerBeat: number, pairs?: boolean): number =>
  (pairs || stepsPerBeat === 4) && i % 2 === 1 ? stepSec * swing * 0.66 : 0;

/* ---------------- Engine state ---------------- */
let actx: AudioContext | null = null;
let revConv: ConvolverNode | null = null,
  revOn = false;
let master!: GainNode, noiseBuf!: AudioBuffer, metalBuf!: AudioBuffer, revIn!: GainNode, dlyIn!: GainNode;
let dly: DelayNode | null = null;
let cur: AudioNode | null = null,
  curBase: string | null = null;
const cache = new Map<string, AudioBuffer>(),
  buses: Record<BusName, Bus> = {};
const VOL = 0.8;
/** mixer: bus name → gain 0..1 */
const levels: Record<BusName, number> = {};
/** part → its current sound */
const snd: Partial<Record<Part, SoundSettings>> = {};

const sndOf = (part: Part): SoundSettings => snd[part] || (snd[part] = soundDefaults(part));
const presetOf = (part: Part): Preset => {
  const s = sndOf(part);
  return (SOUNDS[part].find(x => x[0] === s.preset) || SOUNDS[part][0])[3];
};
const ac = (): AudioContext => actx as AudioContext; // only called after init() has succeeded

// the reverb is the costliest thing in the mix: keep it unplugged while no part sends to it
function revCheck(): void {
  if (!revConv) return;
  const on = PARTS.some(p => (sndOf(p).reverb || 0) > 0);
  if (on !== revOn) {
    revOn = on;
    if (on) revIn.connect(revConv);
    else revIn.disconnect(revConv);
  }
}
function setSound(part: Part, s?: Partial<SoundSettings> | null): void {
  const next = Object.assign(soundDefaults(part, s ? s.preset : undefined), s || {});
  snd[part] = next;
  Object.keys(buses).forEach(n => {
    if (n.replace('~', '') === part) applyFx(buses[n], next);
  });
  revCheck();
}

/* ---------- buses: in → drive → chorus → level → master (+ analyser, reverb & delay sends) ---------- */
const dest = (): AudioNode => cur || master;
function driveCurve(): Float32Array<ArrayBuffer> {
  const n = 1024,
    c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * 3) / Math.tanh(3);
  }
  return c;
}
let DCURVE: Float32Array<ArrayBuffer> | null = null;
function makeBus(name: BusName): Bus {
  const c = ac();
  const b: Bus = {
    in: c.createGain(),
    pre: c.createGain(),
    sh: c.createWaveShaper(),
    post: c.createGain(),
    cab: c.createBiquadFilter(),
    dry: c.createGain(),
    chd: c.createDelay(0.05),
    wet: c.createGain(),
    lfo: c.createOscillator(),
    lfoG: c.createGain(),
    g: c.createGain(),
    an: c.createAnalyser(),
    buf: new Float32Array(512),
    rs: c.createGain(),
    ds: c.createGain(),
    chOn: false
  };
  b.cab.type = 'lowpass';
  b.cab.frequency.value = 20000;
  b.cab.frequency.automationRate = 'k-rate';
  b.chd.delayTime.value = 0.018;
  b.wet.gain.value = 0;
  try {
    b.chd.delayTime.automationRate = 'k-rate';
  } catch {
    /* the chorus sweeps once per block where the browser allows it */
  }
  b.lfo.frequency.value = 0.8;
  b.lfoG.gain.value = 0.004;
  b.lfo.connect(b.lfoG);
  b.lfoG.connect(b.chd.delayTime);
  b.lfo.start();
  b.an.fftSize = 512;
  b.rs.gain.value = 0;
  b.ds.gain.value = 0;
  b.in.connect(b.pre);
  b.pre.connect(b.sh);
  b.sh.connect(b.post);
  b.post.connect(b.cab);
  b.cab.connect(b.dry);
  b.chd.connect(b.wet);
  b.dry.connect(b.g);
  b.wet.connect(b.g);
  // a part's place in the stereo picture (its preview bus, heard alone, stays in the middle)
  const side = name.endsWith('~') ? 0 : PAN[name as Part] || 0;
  if (side && c.createStereoPanner) {
    const pan = c.createStereoPanner();
    pan.pan.value = side;
    b.g.connect(pan);
    pan.connect(master);
  } else b.g.connect(master);
  b.g.connect(b.an);
  b.g.connect(b.rs);
  b.g.connect(b.ds);
  b.rs.connect(revIn);
  b.ds.connect(dlyIn);
  const preview = name.endsWith('~');
  b.g.gain.value = preview || levels[name] == null ? 1 : levels[name];
  const part = name.replace('~', '');
  if (isPart(part)) applyFx(b, sndOf(part));
  return b;
}
// move a setting smoothly to v with a short ramp that ends: a never-ending glide keeps the browser
// recomputing that parameter (and a filter's coefficients) every sample for as long as the node lives
function glide(prm: AudioParam, v: number, t: number, len = 0.04): void {
  prm.cancelScheduledValues(t);
  prm.setValueAtTime(prm.value, t);
  prm.linearRampToValueAtTime(v, t + len);
}
function applyFx(b: Bus, s: SoundSettings): void {
  if (!actx) return;
  const t = actx.currentTime,
    d = (s.drive || 0) / 100;
  if (d > 0) {
    if (!DCURVE) DCURVE = driveCurve();
    b.sh.curve = DCURVE;
  } else b.sh.curve = null;
  const pre = 1 + d * 14;
  glide(b.pre.gain, pre, t);
  glide(b.post.gain, d > 0 ? (0.42 / Math.min(1, 0.42 * pre)) * (1 - d * 0.35) : 1, t);
  glide(b.cab.frequency, d > 0 ? 6500 - d * 2500 : 20000, t);
  const ch = (s.chorus || 0) > 0; // the chorus is only patched in when it's used
  if (ch !== b.chOn) {
    b.chOn = ch;
    if (ch) b.cab.connect(b.chd);
    else b.cab.disconnect(b.chd);
  }
  glide(b.wet.gain, ((s.chorus || 0) / 100) * 0.85, t);
  glide(b.dry.gain, 1 - ((s.chorus || 0) / 100) * 0.25, t);
  glide(b.rs.gain, ((s.reverb || 0) / 100) * 0.9, t);
  glide(b.ds.gain, ((s.delay || 0) / 100) * 0.55, t);
}
/** A named mix bus (guitar, keys, bass, drums); "name~" is a preview bus with the same sound at full level. */
function bus(name?: BusName | null): AudioNode {
  if (!name || !actx) return master;
  if (!buses[name]) buses[name] = makeBus(name);
  return buses[name].in;
}
function setLevel(name: BusName, v: number): void {
  levels[name] = v;
  if (!actx) return;
  if (name === 'master') {
    glide(master.gain, (v * VOL) / 0.8, actx.currentTime, 0.06);
    return;
  }
  bus(name);
  glide(buses[name].g.gain, v, actx.currentTime, 0.06);
}
/** Peak level 0..1 of a bus right now. */
function meter(name: BusName): number {
  const b = buses[name];
  if (!b) return 0;
  b.an.getFloatTimeDomainData(b.buf);
  let pk = 0;
  for (let i = 0; i < b.buf.length; i++) {
    const x = Math.abs(b.buf[i]);
    if (x > pk) pk = x;
  }
  return Math.min(1, pk);
}
/** Run fn with every sound it makes routed to this bus. */
function withBus(name: BusName | null | undefined, fn: () => void): void {
  const prev = cur,
    pb = curBase;
  cur = name ? bus(name) : null;
  curBase = name ? name.replace('~', '') : null;
  try {
    fn();
  } finally {
    cur = prev;
    curBase = pb;
  }
}
/** The delay repeats on the dotted eighth of the current tempo. */
function setTempo(bpm: number): void {
  if (dly && actx) glide(dly.delayTime, clamp((0.75 * 60) / bpm, 0.05, 1.9), actx.currentTime, 0.1);
}

/** Create (or wake) the audio context. Must first be called from a click or key press. Returns null when audio is unavailable. */
function init(): AudioContext | null {
  try {
    if (!actx) {
      const C: typeof AudioContext | undefined =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      actx = new C();
      // iPhone and iPad: without this the page's sound obeys the silent switch (and the iPad's mute), like a ringtone.
      // Saying it is playback, as a music app does, lets it sound regardless. Other browsers do not have the setting.
      try {
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = 'playback';
      } catch {
        // the setting is optional
      }
      const c = actx,
        comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master = c.createGain();
      master.gain.value = levels.master == null ? VOL : (levels.master * VOL) / 0.8;
      master.connect(comp);
      comp.connect(c.destination);
      const sr = c.sampleRate;
      noiseBuf = c.createBuffer(1, sr, sr);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // cymbal metal: six clashing pitches as trains of clicks (a square wave's edges), as even across the spectrum as the
      // noise and as loud. Whole numbers of cycles in the second it lasts, so it loops without a seam.
      metalBuf = c.createBuffer(1, sr, sr);
      {
        const x = metalBuf.getChannelData(0);
        METAL.forEach(f => {
          const half = sr / (2 * f);
          for (let k = 0; k < 2 * f; k++) {
            const at = k * half,
              i = Math.floor(at),
              fr = at - i,
              sgn = k % 2 ? -1 : 1;
            x[i % sr] += sgn * (1 - fr);
            x[(i + 1) % sr] += sgn * fr;
          }
        });
        let sq = 0;
        for (let i = 0; i < sr; i++) sq += x[i] * x[i];
        const k = Math.sqrt(1 / 3 / (sq / sr));
        for (let i = 0; i < sr; i++) x[i] *= k;
      }
      // shared reverb: a generated room tail
      // one channel of convolution (a stereo one costs twice as much and made playback crackle on busy machines),
      // spread to stereo by offsetting the right side a few milliseconds
      const len = Math.floor(sr * 1.3),
        ir = c.createBuffer(1, len, sr); // a 1.3 s tail: convolution cost grows with its length
      {
        // the tail darkens as it dies away, as a room's does: the filter on the noise closes from start to end.
        // Its level is held to that of the plain tail it replaces (a filter that stays at 0.55), so the reverb amounts mean the same.
        const x = ir.getChannelData(0);
        let lp = 0,
          sq = 0,
          was = 0;
        for (let i = 0; i < len; i++) {
          const a = 0.3 + (0.62 * i) / len,
            e = Math.exp((-4.2 * i) / len) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
          lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
          x[i] = lp * e;
          sq += x[i] * x[i];
          was += ((0.45 * 0.45) / (1 - 0.55 * 0.55) / 3) * e * e;
        }
        const k = Math.sqrt(was / sq);
        for (let i = 0; i < len; i++) x[i] *= k;
      }
      const conv = c.createConvolver();
      conv.buffer = ir;
      revIn = c.createGain();
      const rret = c.createGain();
      rret.gain.value = 0.8;
      const wide = c.createDelay(0.05);
      wide.delayTime.value = 0.017;
      const mg = c.createChannelMerger(2);
      revConv = conv;
      conv.connect(mg, 0, 0);
      conv.connect(wide);
      wide.connect(mg, 0, 1);
      mg.connect(rret);
      rret.connect(master);
      revCheck();
      // shared delay with darkening repeats
      dlyIn = c.createGain();
      dly = c.createDelay(2);
      dly.delayTime.value = 0.375;
      const dlp = c.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 3200;
      const fb = c.createGain();
      fb.gain.value = 0.36;
      const dret = c.createGain();
      dret.gain.value = 0.7;
      dlyIn.connect(dly);
      dly.connect(dlp);
      dlp.connect(fb);
      fb.connect(dly);
      dlp.connect(dret);
      dret.connect(master);
    }
    // "interrupted" is Safari's word for a context stopped by a call, the lock screen or another app
    if (actx.state !== 'running') void actx.resume();
  } catch {
    return null;
  }
  return actx;
}
const now = (): number => (actx ? actx.currentTime : 0);
const outFor = (base: string): AudioNode => cur || bus(base + '~');

/* ---------- plucked string (Karplus-Strong) ---------- */
/** Takes of each string sound: a note played again alternates between them, so repeated notes are not one recording. */
const TAKES = 2;
const takeOf = new Map<string, number>();
/** One plucked note as a recording. pos: where along the string it is plucked (0.2: a fifth of the way from the bridge),
 *  which thins out every 1/pos-th harmonic, as it does on a real string. */
function ks(m: Midi, pick: number, decay: number, dur: number, pos: number, take = 0): AudioBuffer {
  const key = [m, pick.toFixed(2), decay.toFixed(5), dur.toFixed(1), pos, take].join('|'),
    hit = cache.get(key);
  if (hit) return hit;
  const c = ac(),
    sr = c.sampleRate,
    N = Math.floor(sr * dur);
  const buf = c.createBuffer(1, N, sr),
    d = buf.getChannelData(0);
  const { n: p, c: ap } = ksTuning(mtof(m), sr);
  const ring = new Float32Array(p),
    h = decay * 0.5;
  // the pluck: one period of noise softened by the pick, built harmonic by harmonic. Each harmonic is as strong as
  // the pick and the plucking point make it, and only where it sits in the period is left to chance: a burst of
  // random numbers would give every note its own luck of loudness, brightness and ring. No harmonic 0: a standing
  // offset would thump at each end of the note.
  const top = Math.floor((p - 1) / 2);
  for (let k = 1; k <= top; k++) {
    const w = (2 * Math.PI * k) / p,
      a = (pluckLevel(k, pick, w) * (p >= 8 ? pluckComb(k, pos) : 1)) / top,
      ph = Math.random() * 2 * Math.PI,
      cw = Math.cos(w),
      sw = Math.sin(w);
    // a * cos(w * i + ph), turned one step at a time: no cosine per sample
    let re = a * Math.cos(ph),
      im = a * Math.sin(ph);
    for (let i = 0; i < p; i++) {
      ring[i] += re;
      const r = re * cw - im * sw;
      im = im * cw + re * sw;
      re = r;
    }
  }
  // as loud as noise softened by that pick is on average
  let sq = 0;
  for (let i = 0; i < p; i++) sq += ring[i] * ring[i];
  const lvl = sq > 0 ? Math.sqrt((1 - pick) / (1 + pick) / 3 / (sq / p)) : 0;
  for (let i = 0; i < p; i++) ring[i] *= lvl;
  let idx = 0,
    lpWas = 0,
    apWas = 0;
  for (let i = 0; i < N; i++) {
    const nx = idx + 1 === p ? 0 : idx + 1,
      v = ring[idx];
    d[i] = v;
    // round the loop: the averaging filter that makes the string die away, then the all-pass that tunes it
    const lp = h * (v + ring[nx]),
      out = ap * lp + lpWas - ap * apWas;
    lpWas = lp;
    apWas = out;
    ring[idx] = out;
    idx = nx;
  }
  if (cache.size > 600) cache.clear();
  cache.set(key, buf);
  return buf;
}
/** Where along the string each part plucks. */
const pluckPos = (part: Part): number => (part === 'bass' ? 0.22 : 0.17);
/** Build the string sounds a part will need before playback starts, so the first time through doesn't stall. */
function warm(ms: Midi[], part: Part): void {
  if (!init()) return;
  const k = presetOf(part).ks;
  if (!k) return;
  const s = sndOf(part);
  new Set(ms).forEach(m => {
    const [pick, decay, dur] = ksArgs(m, part, k, s);
    for (let take = 0; take < TAKES; take++) ks(m, pick, decay, dur, pluckPos(part), take);
  });
}
function pluckKS(m: Midi, t: number, vel: number, len: number, part: Part, k: KsPreset, s: SoundSettings): void {
  const c = ac(),
    bass = part === 'bass',
    sus = (s.sustain - 50) / 50;
  const [pick, decay, dur] = ksArgs(m, part, k, s);
  if (k.mute) len = Math.min(len, k.mute * 2 ** (sus * 1.5));
  const src = c.createBufferSource(),
    tk = [part, m, pick.toFixed(2), decay.toFixed(5)].join('|'),
    take = ((takeOf.get(tk) || 0) + 1) % TAKES;
  if (takeOf.size > 2000) takeOf.clear();
  takeOf.set(tk, take);
  src.buffer = ks(m, pick, decay, dur, pluckPos(part), take);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  // a harder stroke is brighter; a low string mellows as it rings
  const open = clamp(k.lp * 2 ** ((s.tone - 50) / 20) * velTone(vel, bass ? 0.85 : 0.7), 180, 16000),
    damp = ringDamp(m);
  if (damp < 0.98 && !k.mute) {
    f.frequency.automationRate = 'k-rate'; // the filter's coefficients once per block, not every sample
    f.frequency.setValueAtTime(open, t);
    f.frequency.setTargetAtTime(Math.max(180, open * damp), t + 0.03, 0.4);
  } else f.frequency.value = open;
  let tail: AudioNode = f;
  if (k.body) {
    const b1 = c.createBiquadFilter();
    b1.type = 'peaking';
    b1.frequency.value = bass ? 110 : 210;
    b1.Q.value = 1.1;
    b1.gain.value = 5;
    const b2 = c.createBiquadFilter();
    b2.type = 'highshelf';
    b2.frequency.value = 3500;
    b2.gain.value = bass ? 0 : 3;
    f.connect(b1);
    b1.connect(b2);
    tail = b2;
  }
  const g = c.createGain();
  g.gain.setValueAtTime(vel * (bass ? 0.9 : 0.55) * (k.lvl || 1), t);
  const tc = k.mute ? 0.03 : 0.08 * 2 ** sus;
  g.gain.setTargetAtTime(0, t + len, tc);
  // stop once the fade is inaudible (-50 dB) rather than a fixed second later: strums overlap far less
  src.connect(f);
  tail.connect(g);
  g.connect(outFor(part));
  src.start(t);
  src.stop(t + Math.min(dur, len + tc * 6));
}

/* ---------- synth voice (keys presets, synth bass) ---------- */
// Oscillators that share a detune become one oscillator playing their summed waveform (organ: 5 → 1),
// which sounds the same and costs a fraction: fewer nodes per note is what keeps playback from crackling.
interface Wave {
  det: number;
  mult: number;
  wave: PeriodicWave;
}
const waveCache = new Map<SynPreset, { ctx: AudioContext; list: Wave[] }>();
function waves(y: SynPreset): Wave[] {
  const c = ac(),
    w = waveCache.get(y);
  if (w && w.ctx === c) return w.list;
  const groups = new Map<number, OscSpec[]>();
  y.osc.forEach(o => {
    const g = groups.get(o[3]) || [];
    g.push(o);
    groups.set(o[3], g);
  });
  const list = [...groups].map(([det, os]): Wave => {
    const mult = Math.min(...os.map(o => o[1])),
      N = 96,
      real = new Float32Array(N + 1),
      imag = new Float32Array(N + 1);
    os.forEach(([type, m, gain]) => {
      const h = Math.round(m / mult);
      for (let n = 1; n * h <= N; n++) imag[n * h] += gain * SERIES[type](n);
    });
    return { det, mult, wave: c.createPeriodicWave(real, imag, { disableNormalization: true }) };
  });
  waveCache.set(y, { ctx: c, list });
  return list;
}
function synth(m: Midi, t: number, dur: number, vel: number, part: Part, y: SynPreset, s: SoundSettings): void {
  const c = ac(),
    fq = mtof(m),
    sus = (s.sustain - 50) / 50,
    tf = 2 ** ((s.tone - 50) / 20);
  const at = clamp(y.a * 2 ** ((50 - s.attack) / 12.5), 0.001, 2.5);
  const sl = Math.min(1, y.s * 2 ** (sus * 1.4)),
    tau = y.tau * 2 ** (sus * 2),
    rel = y.r * 2 ** (sus * 1.6);
  const sum = y.osc.reduce((a, o) => a + o[2], 0),
    peak = vel * 0.32 * (1.25 / sum) * (y.lvl || 1);
  const f = c.createBiquadFilter(),
    g = c.createGain();
  f.type = 'lowpass';
  f.Q.value = y.q || 0.7;
  const vt = velTone(vel, 0.6), // a harder key is brighter
    base = Math.min(16000, fq * y.f * tf * vt);
  f.frequency.automationRate = 'k-rate'; // the filter's coefficients once per block, not every sample
  if (y.fenv) {
    f.frequency.setValueAtTime(Math.min(16000, fq * (y.f + y.fenv) * tf * vt), t);
    f.frequency.exponentialRampToValueAtTime(base, t + 0.002 + (y.fdec as number) * 2 ** sus * 2.5);
  } else f.frequency.value = base;
  const end = t + Math.max(dur, at);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + at);
  g.gain.setTargetAtTime(peak * sl, t + at, tau);
  g.gain.setTargetAtTime(0, end, rel);
  // one oscillator per detune group, its partials and their levels baked into a single waveform
  const oscs = waves(y).map(w => {
    const o = c.createOscillator();
    o.setPeriodicWave(w.wave);
    o.frequency.value = fq * w.mult;
    o.detune.value = w.det;
    o.connect(f);
    return o;
  });
  f.connect(g);
  g.connect(outFor(part));
  // the tine: a bell partial past the filter, gone in a few hundredths of a second
  if (y.tine && fq * y.tine[0] < 12000) {
    const o = c.createOscillator(),
      tg = c.createGain(),
      tt = y.tine[2] * 2 ** sus;
    o.frequency.value = fq * y.tine[0];
    tg.gain.setValueAtTime(y.tine[1] * clamp(0.3 + vel * 1.15, 0.3, 1.5), t);
    tg.gain.setTargetAtTime(0, t, tt);
    o.connect(tg);
    tg.connect(g);
    o.start(t);
    o.stop(Math.min(end + rel * 4 + 0.05, t + tt * 8 + 0.05));
  }
  oscs.forEach(o => {
    o.start(t);
    o.stop(end + rel * 4 + 0.05);
  }); // -35 dB by then, under the reverb
}

/** One note in a part's current sound. */
function note(m: Midi, t: number, dur: number, vel: number, part: Part): void {
  const P = presetOf(part),
    s = sndOf(part);
  if (P.syn) synth(m, t, dur, vel, part, P.syn, s);
  else if (P.ks) pluckKS(m, t, vel, dur, part, P.ks, s);
}
const pluck = (m: Midi, t: number, vel = 0.7, bass = false, len = 2): void =>
  note(m, t, len, vel, isPart(curBase) ? curBase : bass ? 'bass' : 'guitar');
const key = (m: Midi, t: number, dur = 1.2, vel = 0.6): void => note(m, t, dur, vel, 'keys');

/** Play a set of MIDI notes in the voice of an instrument (through its mix bus, or its preview bus). */
function play(midis: Midi[], inst: Part, opts: PlayOptions = {}): void {
  if (!init()) return;
  const t = opts.t || now() + 0.02,
    strum = opts.strum == null ? (inst === 'keys' ? 0 : 0.028) : opts.strum;
  const sorted = midis.slice().sort((a, b) => a - b);
  withBus(opts.bus || inst + '~', () =>
    sorted.forEach((m, i) =>
      note(m, t + i * strum, opts.dur || (inst === 'keys' ? 1.4 : 2), opts.vel || (inst === 'keys' ? 0.6 : 0.7), inst)
    )
  );
}
/** Play a melodic sequence; returns its length in seconds. */
function seq(midis: Midi[], inst: Part, gap = 0.22): number {
  if (!init()) return 0;
  const t = now() + 0.03;
  midis.forEach((m, i) => play([m], inst, { t: t + i * gap, dur: gap * 1.6 }));
  return midis.length * gap;
}

/* ---------- drums & percussion ---------- */
let kT = 1,
  kD = 1; // the current kit's tuning and decay
function env(g: GainNode, t: number, a: number, peak: number, d: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
/** The six pitches of the cymbal metal, in Hz: whole numbers, so a second of them loops without a seam. */
const METAL = [205, 304, 370, 523, 540, 800];
/** A filtered burst of a looping sound. It starts somewhere new in the loop each time, so no two hits are the same. */
function burst(buf: AudioBuffer, t: number, d: number, type: BiquadFilterType, fq: number, q: number, peak: number, a = 0.001): void {
  const c = ac(),
    s = c.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  d *= kD;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = Math.min(16000, fq * kT);
  if (q) f.Q.value = q;
  const g = c.createGain();
  env(g, t, a, peak, d);
  s.connect(f);
  f.connect(g);
  g.connect(dest());
  s.start(t, Math.random() * buf.duration * 0.9);
  s.stop(t + a + d + 0.05);
}
const noise = (t: number, d: number, type: BiquadFilterType, fq: number, q: number, peak: number, a?: number): void =>
  burst(noiseBuf, t, d, type, fq, q, peak, a);
const metal = (t: number, d: number, type: BiquadFilterType, fq: number, q: number, peak: number, a?: number): void =>
  burst(metalBuf, t, d, type, fq, q, peak, a);
function tone(t: number, f0: number, f1: number, d: number, peak: number, type: OscillatorType = 'sine', fd?: number): void {
  const c = ac(),
    o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  d *= kD;
  o.frequency.setValueAtTime(f0 * kT, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1 * kT, t + (fd || d * 0.6));
  env(g, t, 0.002, peak, d);
  o.connect(g);
  g.connect(dest());
  o.start(t);
  o.stop(t + d + 0.05);
}
export const DRUMS: Record<string, DrumFn> = {
  // the drum's note falls fast from the stroke to where it rings; the beater is a click of noise
  kick: (t, v) => {
    tone(t, 125, 44, 0.42, 1.1 * v, 'sine', 0.085);
    tone(t, 1000, 190, 0.02, 0.2 * v, 'triangle');
    noise(t, 0.012, 'bandpass', 3200, 0.8, 0.3 * v);
  },
  // the wires (long, thin), the crack of the stick (short, in the middle), and two notes of the shell
  snare: (t, v) => {
    noise(t, 0.2, 'highpass', 1800, 0, 0.5 * v);
    noise(t, 0.085, 'bandpass', 3600, 0.9, 0.46 * v);
    tone(t, 215, 165, 0.1, 0.48 * v, 'triangle');
    tone(t, 345, 285, 0.055, 0.23 * v);
  },
  // cymbals: hiss and metal in equal parts
  chh: (t, v) => {
    noise(t, 0.045, 'highpass', 7500, 0, 0.23 * v);
    metal(t, 0.045, 'highpass', 7000, 0, 0.23 * v);
  },
  ohh: (t, v) => {
    noise(t, 0.32, 'highpass', 7000, 0, 0.19 * v);
    metal(t, 0.32, 'highpass', 6500, 0, 0.19 * v);
  },
  ride: (t, v) => {
    metal(t, 0.7, 'bandpass', 8200, 1.2, 0.17 * v);
    noise(t, 0.5, 'bandpass', 8200, 1.2, 0.13 * v);
    tone(t, 3300, 3300, 0.5, 0.03 * v, 'square');
  },
  tom1: (t, v) => {
    tone(t, 240, 150, 0.32, 0.8 * v);
    noise(t, 0.014, 'bandpass', 2600, 1, 0.14 * v);
  },
  tom2: (t, v) => {
    tone(t, 150, 88, 0.42, 0.9 * v);
    noise(t, 0.014, 'bandpass', 2000, 1, 0.14 * v);
  },
  clap: (t, v) => {
    [0, 0.011, 0.023].forEach(o => noise(t + o, 0.02, 'bandpass', 1200, 1.4, 0.7 * v));
    noise(t + 0.03, 0.16, 'bandpass', 1100, 1.2, 0.45 * v);
  },
  rim: (t, v) => {
    tone(t, 1750, 1700, 0.03, 0.5 * v, 'triangle');
    noise(t, 0.015, 'highpass', 4000, 0, 0.3 * v);
  },
  congah: (t, v) => tone(t, 360, 330, 0.2, 0.75 * v),
  congal: (t, v) => tone(t, 235, 205, 0.3, 0.8 * v),
  bongo: (t, v) => tone(t, 520, 480, 0.11, 0.6 * v),
  shaker: (t, v) => noise(t, 0.06, 'highpass', 6500, 0, 0.22 * v, 0.018),
  cowbell: (t, v) => {
    tone(t, 562, 562, 0.28, 0.16 * v, 'square');
    tone(t, 845, 845, 0.28, 0.16 * v, 'square');
  },
  clave: (t, v) => tone(t, 2500, 2450, 0.06, 0.55 * v),
  tamb: (t, v) => {
    metal(t, 0.16, 'highpass', 8500, 0, 0.26 * v);
    noise(t, 0.1, 'bandpass', 5200, 4, 0.18 * v);
  }
};
const BRUSH: Record<string, DrumFn> = {
  snare: (t, v) => {
    noise(t, 0.3, 'bandpass', 2600, 0.6, 0.42 * v, 0.025);
    tone(t, 200, 170, 0.06, 0.12 * v, 'triangle');
  },
  chh: (t, v) => noise(t, 0.07, 'highpass', 6000, 0, 0.16 * v, 0.006),
  ohh: (t, v) => noise(t, 0.4, 'highpass', 5500, 0, 0.14 * v, 0.01),
  kick: (t, v) => tone(t, 110, 48, 0.32, 0.8 * v, 'sine', 0.1),
  rim: (t, v) => tone(t, 1600, 1550, 0.03, 0.3 * v, 'triangle')
};
const E808: Record<string, DrumFn> = {
  kick: (t, v) => {
    tone(t, 120, 45, 0.95, 1.2 * v, 'sine', 0.07);
    tone(t, 1800, 300, 0.012, 0.3 * v, 'square');
  },
  snare: (t, v) => {
    tone(t, 190, 175, 0.11, 0.45 * v, 'sine');
    noise(t, 0.16, 'highpass', 2200, 0, 0.55 * v);
  },
  chh: (t, v) => metal(t, 0.04, 'bandpass', 10000, 0.9, 0.42 * v),
  ohh: (t, v) => metal(t, 0.36, 'bandpass', 9500, 0.9, 0.34 * v),
  clap: (t, v) => {
    [0, 0.009, 0.019, 0.03].forEach(o => noise(t + o, 0.012, 'bandpass', 1300, 1.6, 0.75 * v));
    noise(t + 0.035, 0.22, 'bandpass', 1250, 1.4, 0.4 * v);
  },
  tom1: (t, v) => tone(t, 200, 140, 0.5, 0.85 * v),
  tom2: (t, v) => tone(t, 120, 80, 0.65, 0.95 * v),
  cowbell: (t, v) => {
    tone(t, 540, 540, 0.35, 0.18 * v, 'square');
    tone(t, 800, 800, 0.35, 0.18 * v, 'square');
  }
};
/** Which drum voice plays for an id with a given kit: brush and 808 kits replace some voices and fall back to the acoustic one. */
export const drumVoice = (id: string, kit: KitPreset): DrumFn | undefined =>
  (kit.brush && BRUSH[id]) || (kit.e808 && E808[id]) || DRUMS[id];
/** Play a drum or percussion voice (id from DRUMS) at audio time t, loudness v 0..1. */
function hit(id: string, t?: number, v = 1, busName?: BusName): void {
  if (!init()) return;
  const kit = presetOf('drums').kit as KitPreset,
    s = sndOf('drums');
  kT = kit.tune * 2 ** ((s.tone - 50) / 50);
  kD = kit.dec * 2 ** ((s.sustain - 50) / 35);
  const fn = drumVoice(id, kit) as DrumFn; // like the original: an unknown id is a programming error and throws
  withBus(busName || 'drums~', () => fn(t || now() + 0.01, v));
  kT = 1;
  kD = 1;
}

/* ---------- transport: calls onStep(i, time) for every step ---------- */
// Notes are queued AHEAD s in advance, so a busy page (redraws, a slow phone) can't make them late.
// The tick comes from a worker when possible: page timers slow to once a second in a background tab.
const AHEAD = 0.3;
const TR: { on: boolean; timer: ReturnType<typeof setInterval> | null; i: number; cfg: TransportConfig | null; next: number | null } = {
  on: false,
  timer: null,
  i: 0,
  cfg: null,
  next: null
};
let clock: Worker | null = null;
function startClock(fn: () => void): ReturnType<typeof setInterval> {
  // the page timer always runs; the worker (if the page allows one) covers background tabs
  try {
    if (!clock) {
      const u = URL.createObjectURL(
        new Blob(['let h=null;onmessage=e=>{clearInterval(h);if(e.data)h=setInterval(()=>postMessage(0),e.data)}'], {
          type: 'text/javascript'
        })
      );
      clock = new Worker(u);
      clock.onerror = () => {
        clock = null;
      };
    }
    clock.onmessage = fn;
    clock.postMessage(25);
  } catch {
    clock = null;
  }
  return setInterval(fn, 25);
}
function stopClock(): void {
  if (clock) {
    clock.postMessage(0);
    clock.onmessage = null;
  }
  if (TR.timer != null) clearInterval(TR.timer);
  TR.timer = null;
}
function start(cfg: TransportConfig): void {
  if (!init()) return;
  stop();
  TR.on = true;
  TR.i = 0;
  TR.cfg = cfg;
  TR.next = null;
  TR.timer = startClock(() => {
    const c = TR.cfg;
    if (!TR.on || !c) return;
    if (TR.next == null) TR.next = now() + 0.06; // the clock starts on the first tick, after the page has finished redrawing
    while (TR.next < now() + AHEAD) {
      const spb = 60 / c.tempo() / c.stepsPerBeat(),
        sw = c.swing ? c.swing() : 0;
      const t = TR.next + swingOffset(TR.i, spb, sw, c.stepsPerBeat(), c.swingPairs),
        i = TR.i;
      // after a long stall (a background tab, a busy machine) drop the steps that are long gone, rather than play them all at once
      if (t > now() - 0.15) c.onStep(i, t);
      const delay = Math.max(0, (t - now()) * 1000);
      if (c.onVisual)
        setTimeout(() => {
          if (TR.on && c.onVisual) c.onVisual(i);
        }, delay);
      TR.next += spb;
      TR.i++;
      if (c.length && TR.i >= c.length()) {
        if (c.loop && c.loop()) TR.i = 0;
        else {
          setTimeout(
            () => {
              stop();
              if (c.onEnd) c.onEnd();
            },
            delay + spb * 1000
          );
          TR.next = Infinity;
        }
      }
    }
  });
}
function stop(): void {
  TR.on = false;
  stopClock();
}
const playing = (): boolean => TR.on;

/** The sound engine, as the single object the rest of the app knows as A. */
export const A = {
  SOUNDS,
  DRUMS,
  levels,
  snd,
  vol: VOL,
  get ctx(): AudioContext | null {
    return actx;
  },
  soundDefaults,
  setSound,
  bus,
  setLevel,
  meter,
  withBus,
  setTempo,
  init,
  now,
  warm,
  note,
  pluck,
  key,
  play,
  seq,
  hit,
  start,
  stop,
  playing
};
export type Audio = typeof A;
