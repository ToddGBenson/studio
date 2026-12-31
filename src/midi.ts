/* MIDI export: turns a progression, as it plays, into standard MIDI files (for Ableton Live or any DAW),
   and packs files into a plain .zip. Nothing here touches the page or the saved settings: the app hands in
   plain data, so this can be tested on its own. */

/** Ticks per quarter note. */
export const PPQ = 480;
/** General MIDI drum notes for Studio's drum and percussion sounds. */
export const GM_DRUMS: Record<string, number> = {
  kick: 36,
  snare: 38,
  chh: 42,
  ohh: 46,
  ride: 51,
  tom1: 48,
  tom2: 41,
  clap: 39,
  rim: 37,
  congah: 62,
  congal: 64,
  bongo: 60,
  shaker: 70,
  cowbell: 56,
  clave: 75,
  tamb: 54
};

/** One MIDI event: t in ticks, o orders events on the same tick (note-offs before note-ons), b its bytes. */
export interface MidiEvent {
  t: number;
  o: number;
  b: number[];
}

/** A variable-length quantity, as MIDI writes delta times and lengths. */
export const vlq = (n: number): number[] => {
  const b = [n & 127];
  while ((n >>= 7)) b.unshift((n & 127) | 128);
  return b;
};
const txt = (s: string): number[] => [...new TextEncoder().encode(s)];
const tk = (beats: number): number => Math.round(beats * PPQ);

/** One track chunk. Every track ends at endT (the bar line), so clips loop cleanly. */
export function midiTrack(evs: MidiEvent[], endT = 0): number[] {
  const out: number[] = [];
  let last = 0;
  evs
    .slice()
    .sort((a, b) => a.t - b.t || a.o - b.o)
    .forEach(e => {
      out.push(...vlq(Math.max(0, e.t - last)), ...e.b);
      last = Math.max(last, e.t);
    });
  out.push(...vlq(Math.max(0, endT - last)), 0xff, 0x2f, 0);
  return [0x4d, 0x54, 0x72, 0x6b, (out.length >>> 24) & 255, (out.length >>> 16) & 255, (out.length >>> 8) & 255, out.length & 255, ...out];
}
/** A format-1 MIDI file from its tracks. */
export function midiFile(tracks: MidiEvent[][], endT: number): Uint8Array {
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255];
  return new Uint8Array(head.concat(...tracks.map(t => midiTrack(t, endT))));
}
const meta = (t: number, type: number, bytes: number[]): MidiEvent => ({ t, o: -1, b: [0xff, type, ...vlq(bytes.length), ...bytes] });
const note = (evs: MidiEvent[], ch: number, m: number, t0: number, t1: number, vel: number): void => {
  if (m < 0 || m > 127 || t1 <= t0) return;
  evs.push({ t: t0, o: 1, b: [0x90 | ch, m, Math.max(1, Math.min(127, Math.round(vel)))] }, { t: t1, o: 0, b: [0x80 | ch, m, 0] });
};

/** A bass note inside one chord: at and len in beats from the chord's start. */
export interface PlanBass {
  m: number;
  at: number;
  len: number;
}
/** A guitar or keys event inside one chord. strum: seconds between its notes; null or absent for the part's usual strum. */
export interface PlanNote {
  at: number;
  len: number;
  vel: number;
  part: string;
  ms: number[];
  strum?: number | null;
}
export interface ChordPlan {
  bass: PlanBass[];
  notes: PlanNote[];
}

export interface MidiSong {
  /** the track name of the tempo track */
  title: string;
  tempo: number;
  /** each chord in order: its name (written as a marker), its length in beats, and its held notes for the reference track */
  chords: { name: string; beats: number; held: number[] }[];
  /** what bass, guitar and keys play over each chord (same order as chords) */
  plan: ChordPlan[];
  /** the guitar and keys parts to write; its place in the list is its MIDI channel */
  parts: { part: string; label: string; on: boolean }[];
  bassOn: boolean;
  /** the groove: tracks holds 0 / 1 (hit) / 2 (accent) per step for each drum id */
  drums: { on: boolean; steps: number; swing: number; tracks: Record<string, number[]> };
}
export interface MidiParts {
  conductor: MidiEvent[];
  /** [id, label, events] for each part: chords, guitar, keys, bass, drums */
  parts: [string, string, MidiEvent[]][];
  /** the end of the last bar, in ticks */
  end: number;
}

/** Every part of the progression as it plays: one pass, at the progression's tempo. */
export function progressionMidi(song: MidiSong): MidiParts {
  const spb = song.drums.steps === 12 ? 3 : 4,
    bps = song.tempo / 60;
  const starts: number[] = [];
  let acc = 0;
  song.chords.forEach(c => {
    starts.push(acc);
    acc += c.beats;
  });
  const total = acc,
    end = tk(total);
  const conductor = [
    meta(0, 0x03, txt(song.title)),
    meta(0, 0x51, (u => [(u >> 16) & 255, (u >> 8) & 255, u & 255])(Math.round(60e6 / song.tempo))),
    meta(0, 0x58, [4, 2, 24, 8])
  ];
  song.chords.forEach((c, ci) => conductor.push(meta(tk(starts[ci]), 0x06, txt(c.name))));
  const parts: [string, string, MidiEvent[]][] = [];
  const named = (name: string, ch: number, prog: number | null): MidiEvent[] => {
    const e = [meta(0, 0x03, txt(name))];
    if (prog != null) e.push({ t: 0, o: -0.5, b: [0xc0 | ch, prog] });
    return e;
  };
  // the chords themselves, held, as a reference track
  const chords = named('Chords', 3, 0);
  song.chords.forEach((c, ci) => c.held.forEach(m => note(chords, 3, m, tk(starts[ci]), tk(starts[ci] + c.beats) - 1, 80)));
  parts.push(['chords', 'Chords', chords]);
  song.parts.forEach(({ part, label, on }, ch) => {
    if (!on) return;
    const evs = named(label, ch, part === 'keys' ? 4 : 27);
    song.plan.forEach((pl, ci) =>
      pl.notes.forEach(e => {
        if (e.part !== part) return;
        const strum = e.strum != null ? e.strum : part === 'guitar' ? (e.len < 0.5 ? 0.012 : 0.024) : 0;
        e.ms
          .slice()
          .sort((a, b) => a - b)
          .forEach((m, i) => {
            const at = starts[ci] + e.at + i * strum * bps;
            note(evs, ch, m, tk(at), Math.min(end, tk(starts[ci] + e.at + e.len * 0.96)), e.vel * 165);
          });
      })
    );
    parts.push([part, label, evs]);
  });
  if (song.bassOn) {
    const evs = named('Bass', 2, 33);
    song.plan.forEach((pl, ci) =>
      pl.bass.forEach(e => note(evs, 2, e.m, tk(starts[ci] + e.at), tk(starts[ci] + e.at + e.len * 0.95), 100))
    );
    parts.push(['bass', 'Bass', evs]);
  }
  if (song.drums.on) {
    const evs = named('Drums', 9, null),
      g = song.drums,
      sw = g.swing || 0;
    for (let i = 0; i < total * spb; i++) {
      const at = i / spb + (spb === 4 && i % 2 === 1 ? (sw * 0.66) / spb : 0),
        gi = i % g.steps;
      Object.keys(GM_DRUMS).forEach(id => {
        const v = g.tracks[id] && g.tracks[id][gi];
        if (v) note(evs, 9, GM_DRUMS[id], tk(at), tk(at + 0.5 / spb), v === 2 ? 112 : 78);
      });
    }
    parts.push(['drums', 'Drums', evs]);
  }
  return { conductor, parts, end: tk(Math.ceil(total / 4) * 4) };
}

/** The files of an export: one with every part, then one per part (each with the tempo track). */
export function midiFiles(base: string, m: MidiParts): { name: string; data: Uint8Array }[] {
  return [{ name: `${base} - all parts.mid`, data: midiFile([m.conductor].concat(m.parts.map(p => p[2])), m.end) }].concat(
    m.parts.map(([, label, evs]) => ({ name: `${base} - ${label}.mid`, data: midiFile([m.conductor, evs], m.end) }))
  );
}

/** A name that is safe as a file name on any system. */
export const fileSafe = (s: string): string =>
  String(s)
    .replace(/[\\/:*?"<>|#]+/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'Progression';

const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export const crc32 = (b: Uint8Array): number => {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** A plain (stored, uncompressed) zip, as its bytes. */
export function zipBytes(files: { name: string; data: Uint8Array }[], d = new Date()): Uint8Array {
  const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
    tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const put = (len: number, fields: [number, number, number][]): Uint8Array => {
    const v = new DataView(new ArrayBuffer(len));
    fields.forEach(([o, x, z]) => (z === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true)));
    return new Uint8Array(v.buffer);
  };
  const out: Uint8Array[] = [],
    cen: Uint8Array[] = [];
  let off = 0,
    cenLen = 0;
  files.forEach(f => {
    const nm = new TextEncoder().encode(f.name),
      c = crc32(f.data),
      L = f.data.length;
    out.push(
      put(30, [
        [0, 0x04034b50, 4],
        [4, 20, 2],
        [6, 0x0800, 2],
        [8, 0, 2],
        [10, tm, 2],
        [12, dt, 2],
        [14, c, 4],
        [18, L, 4],
        [22, L, 4],
        [26, nm.length, 2],
        [28, 0, 2]
      ]),
      nm,
      f.data
    );
    cen.push(
      put(46, [
        [0, 0x02014b50, 4],
        [4, 20, 2],
        [6, 20, 2],
        [8, 0x0800, 2],
        [10, 0, 2],
        [12, tm, 2],
        [14, dt, 2],
        [16, c, 4],
        [20, L, 4],
        [24, L, 4],
        [28, nm.length, 2],
        [30, 0, 2],
        [32, 0, 2],
        [34, 0, 2],
        [36, 0, 2],
        [38, 0, 4],
        [42, off, 4]
      ]),
      nm
    );
    off += 30 + nm.length + L;
    cenLen += 46 + nm.length;
  });
  const all = [
    ...out,
    ...cen,
    put(22, [
      [0, 0x06054b50, 4],
      [4, 0, 2],
      [6, 0, 2],
      [8, files.length, 2],
      [10, files.length, 2],
      [12, cenLen, 4],
      [16, off, 4],
      [20, 0, 2]
    ])
  ];
  const bytes = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let at = 0;
  all.forEach(a => {
    bytes.set(a, at);
    at += a.length;
  });
  return bytes;
}
