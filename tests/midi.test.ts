// MIDI export: the files it writes, and that they match what the original app wrote.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { progressionMidi, midiFiles, midiFile, midiTrack, zipBytes, crc32, vlq, fileSafe, PPQ, GM_DRUMS, type MidiSong } from '../src/midi';
import { GROOVES, TRACKS, PARTS, BUSES } from '../src/data';
import { compEvents } from '../src/rhythm';

const groove = (name: string) => GROOVES.find(g => g.name === name) || GROOVES[0];
const song = (over: Partial<MidiSong> = {}): MidiSong => {
  const g = groove('Rock');
  const chords = [
    { name: 'Cmaj7', beats: 4, held: [48, 55, 59, 64] },
    { name: 'Am7', beats: 2, held: [45, 52, 55, 60] },
    { name: 'G7', beats: 4, held: [43, 50, 53, 59] }
  ];
  return {
    title: 'Test tune',
    tempo: 96,
    chords,
    plan: chords.map(c => ({
      bass: [
        { m: c.held[0] - 12, at: 0, len: c.beats / 2 },
        { m: c.held[0] - 5, at: c.beats / 2, len: c.beats / 2 }
      ],
      notes: compEvents('strum', c.beats)
        .map(e => ({ at: e.at, len: e.len, vel: e.vel, part: 'guitar', ms: c.held, strum: null }))
        .concat([{ at: 0, len: c.beats, vel: 0.5, part: 'keys', ms: c.held.map(m => m + 12), strum: null }])
    })),
    parts: [
      { part: 'guitar', label: 'Guitar', on: true },
      { part: 'keys', label: 'Keys', on: true }
    ],
    bassOn: true,
    drums: { on: true, steps: g.steps, swing: 0.2, tracks: g.tracks },
    ...over
  };
};

/** Read a MIDI file back: its header and, per track, the events with their time in ticks. */
function parse(b: Uint8Array) {
  const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  expect(String.fromCharCode(...b.slice(0, 4))).toBe('MThd');
  const format = b[9],
    count = b[11],
    ppq = (b[12] << 8) | b[13],
    tracks: { t: number; bytes: number[] }[][] = [];
  let i = 14;
  while (i < b.length) {
    expect(String.fromCharCode(...b.slice(i, i + 4))).toBe('MTrk');
    const end = i + 8 + u32(i + 4);
    i += 8;
    const evs: { t: number; bytes: number[] }[] = [];
    let t = 0;
    while (i < end) {
      let d = 0;
      for (;;) {
        const c = b[i++];
        d = (d << 7) | (c & 127);
        if (!(c & 128)) break;
      }
      t += d;
      if (b[i] === 0xff) {
        const len = b[i + 2];
        evs.push({ t, bytes: [...b.slice(i, i + 3 + len)] });
        i += 3 + len;
      } else {
        const n = (b[i] & 0xf0) === 0xc0 ? 2 : 3;
        evs.push({ t, bytes: [...b.slice(i, i + n)] });
        i += n;
      }
    }
    expect(i).toBe(end);
    tracks.push(evs);
  }
  return { format, count, ppq, tracks };
}

describe('the small pieces', () => {
  it('writes variable-length numbers the MIDI way', () => {
    expect(vlq(0)).toEqual([0]);
    expect(vlq(127)).toEqual([0x7f]);
    expect(vlq(128)).toEqual([0x81, 0x00]);
    expect(vlq(480)).toEqual([0x83, 0x60]);
    expect(vlq(0x200000)).toEqual([0x81, 0x80, 0x80, 0x00]);
  });
  it('orders note-offs before note-ons on the same tick, and ends the track on the bar line', () => {
    const tr = midiTrack(
      [
        { t: 480, o: 1, b: [0x90, 60, 90] },
        { t: 480, o: 0, b: [0x80, 62, 0] },
        { t: 0, o: 1, b: [0x90, 62, 90] }
      ],
      1920
    );
    expect(tr.slice(8)).toEqual([0, 0x90, 62, 90, 0x83, 0x60, 0x80, 62, 0, 0, 0x90, 60, 90, 0x8b, 0x20, 0xff, 0x2f, 0]);
    expect(tr[7]).toBe(tr.length - 8);
  });
  it('makes file names safe', () => {
    expect(fileSafe('ii–V–I: "jazz" / C♯ <fast> #1')).toBe('ii-V-I jazz C# fast 1');
    expect(fileSafe('///')).toBe('Progression');
    expect(fileSafe('x'.repeat(90)).length).toBe(60);
  });
  it('knows the usual checksum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});

describe('a progression as MIDI', () => {
  const m = progressionMidi(song()),
    files = midiFiles('Test', m);
  it('has a chords track and one per player, in order', () => {
    expect(m.parts.map(p => p[0])).toEqual(['chords', 'guitar', 'keys', 'bass', 'drums']);
    expect(files.map(f => f.name)).toEqual([
      'Test - all parts.mid',
      'Test - Chords.mid',
      'Test - Guitar.mid',
      'Test - Keys.mid',
      'Test - Bass.mid',
      'Test - Drums.mid'
    ]);
  });
  it('writes readable format-1 files: the tempo track plus the parts', () => {
    const all = parse(files[0].data);
    expect([all.format, all.count, all.ppq]).toEqual([1, 6, PPQ]);
    for (const f of files.slice(1)) expect(parse(f.data).count).toBe(2);
    const tempo = all.tracks[0].find(e => e.bytes[1] === 0x51)!.bytes;
    expect((tempo[3] << 16) | (tempo[4] << 8) | tempo[5]).toBe(Math.round(60e6 / 96));
    const markers = all.tracks[0].filter(e => e.bytes[1] === 0x06);
    expect(markers.map(e => [e.t, String.fromCharCode(...e.bytes.slice(3))])).toEqual([
      [0, 'Cmaj7'],
      [4 * PPQ, 'Am7'],
      [6 * PPQ, 'G7']
    ]);
  });
  it('ends every track on the bar line after the last chord (10 beats → 3 bars)', () => {
    expect(m.end).toBe(12 * PPQ);
    for (const tr of parse(files[0].data).tracks) {
      const last = tr[tr.length - 1];
      expect(last.bytes.slice(0, 2)).toEqual([0xff, 0x2f]);
      expect(last.t).toBe(12 * PPQ);
    }
  });
  it('every note that starts also stops, inside the tune, on its own channel', () => {
    const all = parse(files[0].data),
      chans = [3, 0, 1, 2, 9];
    all.tracks.slice(1).forEach((tr, k) => {
      const open = new Map<number, number>();
      let ons = 0;
      for (const e of tr) {
        const s = e.bytes[0] & 0xf0;
        if (s !== 0x90 && s !== 0x80) continue;
        expect(e.bytes[0] & 15).toBe(chans[k]);
        expect(e.t).toBeLessThanOrEqual(10 * PPQ);
        if (s === 0x90) {
          ons++;
          expect(e.bytes[2]).toBeGreaterThan(0);
          open.set(e.bytes[1], (open.get(e.bytes[1]) || 0) + 1);
        } else {
          expect(open.get(e.bytes[1]) || 0).toBeGreaterThan(0);
          open.set(e.bytes[1], open.get(e.bytes[1])! - 1);
        }
      }
      expect(ons).toBeGreaterThan(0);
      expect([...open.values()].every(v => v === 0)).toBe(true);
    });
  });
  it('holds each chord for its length on the reference track, and puts the bass where the plan says', () => {
    const all = parse(files[0].data),
      on = (tr: number) => all.tracks[tr].filter(e => (e.bytes[0] & 0xf0) === 0x90);
    expect(on(1).map(e => e.t)).toEqual([0, 0, 0, 0, 1920, 1920, 1920, 1920, 2880, 2880, 2880, 2880]);
    expect(on(4).map(e => [e.t, e.bytes[1]])).toEqual([
      [0, 36],
      [960, 43],
      [1920, 33],
      [2400, 40],
      [2880, 31],
      [3840, 38]
    ]);
  });
  it('uses General MIDI drum notes, accents louder, and swings the off 16ths', () => {
    const all = parse(files[0].data),
      ons = all.tracks[5].filter(e => (e.bytes[0] & 0xf0) === 0x90);
    const used = new Set(Object.values(GM_DRUMS));
    expect(ons.every(e => used.has(e.bytes[1]))).toBe(true);
    expect(new Set(ons.map(e => e.bytes[2]))).toEqual(new Set([78, 112]));
    expect(ons.filter(e => e.bytes[1] === GM_DRUMS.kick && e.t === 0).length).toBe(1);
    const straight = parse(midiFiles('T', progressionMidi(song({ drums: { ...song().drums, swing: 0 } })))[5].data).tracks[1].filter(
      e => (e.bytes[0] & 0xf0) === 0x90
    );
    expect(straight.every(e => e.t % 120 === 0)).toBe(true);
    const odd = straight.filter(e => e.t % 240 === 120).length;
    expect(ons.filter(e => e.t % 120 !== 0).length).toBe(odd);
  });
  it('leaves out players that are muted or sitting out', () => {
    const q = progressionMidi(
      song({
        bassOn: false,
        drums: { ...song().drums, on: false },
        parts: [
          { part: 'guitar', label: 'Guitar', on: false },
          { part: 'keys', label: 'Keys', on: true }
        ]
      })
    );
    expect(q.parts.map(p => p[0])).toEqual(['chords', 'keys']);
    expect(q.parts[1][2].some(e => (e.b[0] & 0xf0) === 0x90 && (e.b[0] & 15) !== 1)).toBe(false);
  });
});

describe('the zip', () => {
  const files = [
    { name: 'a – b.mid', data: new Uint8Array([1, 2, 3, 4, 5]) },
    { name: 'second.mid', data: new Uint8Array(300).map((_, i) => i & 255) }
  ];
  it('holds every file whole, with a directory that points at each', () => {
    const z = zipBytes(files, new Date(2026, 11, 19, 10, 30, 8)),
      v = new DataView(z.buffer);
    const eocd = z.length - 22;
    expect(v.getUint32(eocd, true)).toBe(0x06054b50);
    expect(v.getUint16(eocd + 10, true)).toBe(2);
    let c = v.getUint32(eocd + 16, true);
    expect(c + v.getUint32(eocd + 12, true)).toBe(eocd);
    for (const f of files) {
      expect(v.getUint32(c, true)).toBe(0x02014b50);
      const nl = v.getUint16(c + 28, true),
        off = v.getUint32(c + 42, true),
        len = v.getUint32(c + 24, true);
      expect(new TextDecoder().decode(z.slice(c + 46, c + 46 + nl))).toBe(f.name);
      expect(v.getUint32(off, true)).toBe(0x04034b50);
      expect(v.getUint32(c + 16, true)).toBe(crc32(f.data));
      expect([...z.slice(off + 30 + nl, off + 30 + nl + len)]).toEqual([...f.data]);
      c += 46 + nl;
    }
  });
});

describe('matches the original app', () => {
  // the code as it was in app.js, run with the same progression
  const src = readFileSync(new URL('./reference/midi.legacy.js', import.meta.url), 'utf8');
  const legacy = (s: MidiSong) => {
    const S = {
      prog: {
        items: s.chords.map(c => ({ b: c.beats, name: c.name, held: c.held })),
        tempo: s.tempo,
        from: s.title,
        bass: s.bassOn ? 'root' : 'off',
        mix: Object.fromEntries(
          BUSES.map(([b]) => [
            b,
            { m: b === 'drums' ? !s.drums.on : b === 'bass' ? false : !s.parts.find(p => p.part === b)!.on, s: false }
          ])
        ),
        parts: Object.fromEntries(s.parts.map(p => [p.part, { role: 'chords' }]))
      },
      groove: { steps: s.drums.steps, swing: s.drums.swing, tracks: s.drums.tracks }
    };
    return new Function(
      'S',
      'BUSES',
      'PARTS',
      'TRACKS',
      'PLAN',
      'buildPlan',
      'progVoicings',
      'partChord',
      'T',
      'chordRoot',
      src + '; return { progMidi, midiFile, zipFiles };'
    )(
      S,
      BUSES,
      PARTS,
      TRACKS,
      s.plan,
      () => {},
      () => null,
      (_p: string, ci: number) => s.chords[ci].held,
      { chordName: (n: string) => n },
      (it: { name: string }) => it.name
    );
  };
  const cases: [string, MidiSong][] = [
    ['straight', song()],
    [
      'guitar muted, no bass',
      song({
        bassOn: false,
        parts: [
          { part: 'guitar', label: 'Guitar', on: false },
          { part: 'keys', label: 'Keys', on: true }
        ]
      })
    ],
    [
      'triplet groove',
      (g => song({ drums: { on: true, steps: g.steps, swing: 0, tracks: g.tracks } }))(GROOVES.find(x => x.steps === 12)!)
    ],
    [
      'fast with percussion',
      (g => song({ tempo: 174, drums: { on: true, steps: g.steps, swing: 0.4, tracks: g.tracks } }))(
        GROOVES.find(x => x.feel !== 'Drum kit')!
      )
    ]
  ];
  for (const [name, s] of cases)
    it(name, async () => {
      const L = legacy(s),
        old = L.progMidi(),
        now = progressionMidi(s);
      expect(now.parts.map(p => p[0])).toEqual(old.parts.map((p: [string]) => p[0]));
      expect(now.end).toBe(old.end);
      const oldAll = L.midiFile([old.conductor].concat(old.parts.map((p: unknown[]) => p[2])), old.end) as Uint8Array;
      expect([...midiFile([now.conductor].concat(now.parts.map(p => p[2])), now.end)]).toEqual([...oldAll]);
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 5, 4, 12, 0, 30));
      const files = midiFiles('T', now),
        blob = L.zipFiles(files) as Blob,
        zip = zipBytes(files);
      vi.useRealTimers();
      expect([...zip]).toEqual([...new Uint8Array(await blob.arrayBuffer())]);
    });
});
