// Playback: which notes are sent to the sound engine and when, and what the page is told —
// checked directly, and against the code as it was in the original app.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { createPlayer, chordStarts, chordAt, type Host, type RunNote, type AudioLike } from '../src/play';
import * as PG from '../src/prog';
import * as JM from '../src/jam';
import * as JP from '../src/jamparts';
import * as IM from '../src/improv';
import { T } from '../src/theory';
import { clone, DEF, type AppState } from '../src/state';
import { BUSES, TRACKS, PRESETS, SPEEDS, GROOVES, BASSLINES } from '../src/data';
import type { TransportConfig } from '../src/audio';
import * as R from '../src/rhythm';

type Log = unknown[][];
const r6 = (x: unknown) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x);
const flat = (x: unknown): unknown =>
  JSON.parse(JSON.stringify(x, (_k, v) => (v instanceof Set ? [...v] : typeof v === 'function' ? 'fn' : r6(v))));

/** A stand-in sound engine that writes down every call. The clock (now) is moved by the test. */
function fakeAudio(log: Log, ok = true) {
  const a = {
    t: 10,
    cfg: null as TransportConfig | null,
    init: () => ok,
    now: () => a.t,
    stop: () => {
      log.push(['stop']);
    },
    play: (ms: number[], part: string, o: unknown) => {
      log.push(['play', ms.slice(), part, flat(o)]);
    },
    pluck: (...x: unknown[]) => {
      log.push(['pluck', ...x.map(r6)]);
    },
    hit: (...x: unknown[]) => {
      log.push(['hit', ...x.map(r6)]);
    },
    withBus: (b: string, f: () => void) => {
      log.push(['bus', b]);
      f();
    },
    warm: (ms: number[], part: string) => {
      log.push(['warm', [...new Set(ms)].sort((x, y) => x - y), part]);
    },
    setTempo: (v: number) => {
      log.push(['tempo', v]);
    },
    setLevel: (b: string, v: number) => {
      log.push(['level', b, r6(v)]);
    },
    setSound: (b: string, s: unknown) => {
      log.push(['sound', b, flat(s)]);
    },
    start: (cfg: TransportConfig) => {
      a.cfg = cfg;
      log.push(['start']);
    }
  };
  return a;
}
const tuningOf = (S: AppState) => {
  const k = S.inst === 'keys' ? 'guitar' : S.inst;
  return T.TUNINGS[k].find(t => t.id === (S.tun as Record<string, string>)[S.inst]) || T.TUNINGS[k][0];
};
const ctx = (S: AppState): PG.ProgCtx => ({ prog: S.prog, inst: S.inst, tuning: tuningOf(S), guitarTuning: S.tun.guitar, frets: S.frets });
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = clone(DEF);
  Object.assign(S, over, { view: over.view || 'progressions' });
  Object.assign(S.prog, prog);
  return S;
};
const runSeq: RunNote[] = [60, 62, 64, 65, 67, 65, 64, 62].map((m, i) => ({ m, key: 'k:' + m + ':' + i }));

/** The new player with a page that writes down what it is asked to do. */
function rig(S: AppState, log: Log, ok = true, beats: [number, number][] | null = null) {
  const A = fakeAudio(log, ok);
  const H: Host = {
    state: () => S,
    ctx: () => ctx(S),
    runNotes: (_k, once) => (once ? runSeq.concat([runSeq[0]]) : runSeq),
    runKind: () => 'scale',
    render: () => {
      log.push(['render']);
    },
    renderStage: () => {
      log.push(['stage']);
    },
    paintProg: ci => {
      log.push(['paint', ci, flat(P.now.lead), flat(P.now.chord)]);
    },
    toast: m => {
      log.push(['toast', m]);
    },
    setNow: ci => {
      log.push(['now', ci]);
    },
    live: on => {
      log.push(['live', on]);
    },
    meters: () => {
      log.push(['meters']);
    },
    rhythmHead: (ci, n) => {
      log.push(['rhythmHead', ci + '|' + n]);
    },
    grooveHead: s => {
      log.push(['grooveHead', s]);
    },
    // (kept out of the log, which is compared with the original app's)
    beat: (ci, b) => {
      if (beats) beats.push([ci, b]);
    }
  };
  const P = createPlayer(A as unknown as AudioLike, H);
  return { A, P };
}
/** Run the transport by hand: n steps, a 16th-note apart at the tempo, calling onStep then onVisual, with timers in between. */
function drive(A: ReturnType<typeof fakeAudio>, n: number, log: Log) {
  const cfg = A.cfg!;
  for (let k = 0; k < n; k++) {
    const len = cfg.length ? cfg.length() : Infinity,
      i = cfg.loop && cfg.loop() ? k % len : k;
    if (i >= len) {
      if (cfg.onEnd) cfg.onEnd();
      break;
    }
    const step = 60 / cfg.tempo() / cfg.stepsPerBeat();
    log.push(['step', i, cfg.swing ? r6(cfg.swing()) : 0]);
    cfg.onStep(i, A.t + 0.1);
    A.t += step;
    vi.advanceTimersByTime(step * 1000);
    if (cfg.onVisual) cfg.onVisual(i);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('where chords start', () => {
  it('counts steps per chord', () => {
    const { starts, total } = chordStarts([4, 2, 2, 4], 4);
    expect(starts).toEqual([0, 16, 24, 32]);
    expect(total).toBe(48);
    expect(chordAt(starts, 0)).toBe(0);
    expect(chordAt(starts, 15)).toBe(0);
    expect(chordAt(starts, 16)).toBe(1);
    expect(chordAt(starts, 47)).toBe(3);
    expect(chordAt([], 3)).toBe(-1);
  });
});

describe('playing a progression', () => {
  it('sounds every note of the plan exactly once per pass, at its time', () => {
    const S = state(),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playProg();
    expect(P.now.playing).toBe('prog');
    const plan = P.now.plan,
      sec = 60 / S.prog.tempo,
      t0 = A.t + 0.1,
      total = S.prog.items.reduce((a, b) => a + b.b, 0) * 4;
    log.length = 0;
    drive(A, total, log);
    const want: string[] = [],
      got: string[] = [];
    let beat0 = 0;
    plan.forEach((pl, ci) => {
      pl.notes.forEach(e => want.push([e.part, e.ms.join(','), r6(t0 + (beat0 + e.at) * sec)].join(' ')));
      pl.bass.forEach(e => want.push(['bass', e.m, r6(t0 + (beat0 + e.at) * sec)].join(' ')));
      beat0 += S.prog.items[ci].b;
    });
    for (const l of log) {
      if (l[0] === 'play') got.push([l[2], (l[1] as number[]).join(','), (l[3] as { t: number }).t].join(' '));
      if (l[0] === 'pluck') got.push(['bass', l[1], l[2]].join(' '));
    }
    expect(got.slice().sort()).toEqual(want.slice().sort());
    expect(want.length).toBeGreaterThan(20);
  });
  it('plays the drum groove under it, accents louder', () => {
    const S = state(),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playProg();
    log.length = 0;
    drive(A, S.groove.steps, log);
    const hits = log.filter(l => l[0] === 'hit'),
      want = TRACKS.flatMap(([id]) => S.groove.tracks[id].filter(v => v > 0)).length;
    expect(hits.length).toBe(want);
    expect(hits.every(h => h[4] === 'drums' && (h[3] === 1 || h[3] === 0.6))).toBe(true);
  });
  it('tells the page which chord is playing, once per chord', () => {
    const S = state(),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playProg();
    log.length = 0;
    drive(A, S.prog.items.reduce((a, b) => a + b.b, 0) * 4, log);
    expect(log.filter(l => l[0] === 'now').map(l => l[1])).toEqual(S.prog.items.map((_x, i) => i));
    expect(P.now.idx).toBe(S.prog.items.length - 1);
  });
  it('tells the page each beat of the chord sounding, on any page', () => {
    const S = state(
        {},
        {
          items: [
            { semi: 0, iv: '1', q: 'maj7', b: 4 },
            { semi: 7, iv: '5', q: '7', b: 2 }
          ]
        }
      ),
      beats: [number, number][] = [],
      { A, P } = rig(S, [], true, beats);
    P.playProg();
    drive(A, 24, []);
    const seen = beats.filter((b, i) => !i || b.join() !== beats[i - 1].join());
    expect(seen).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 0],
      [1, 1]
    ]);
  });
  it('Improvise: the instrument follows the chord sounding, and the lead run of the instrument on show sits out', () => {
    const mk = (view: AppState['view'], inst: AppState['inst'] = 'keys') => {
      const S = state({ view, inst });
      S.prog.parts.keys.role = 'run';
      S.prog.parts.guitar.role = 'chords';
      const log: Log = [],
        r = rig(S, log);
      r.P.playProg();
      return { S, log, ...r };
    };
    const parts = (P: { now: { plan: ({ notes: { part: string; run?: boolean }[] } | null)[] } }) =>
      new Set(P.now.plan.flatMap(pl => (pl ? pl.notes.map(n => n.part + (n.run ? ':run' : '')) : [])));
    const imp = mk('improvise');
    expect([...parts(imp.P)].sort()).toEqual(['guitar']);
    // the saved role is as it was, and on the Rehearsal page the same settings play the run
    expect(imp.S.prog.parts.keys.role).toBe('run');
    expect(parts(mk('progressions').P).has('keys:run')).toBe(true);
    // with the guitar in hand the keys' run is someone else's: it plays on
    expect(parts(mk('improvise', 'guitar').P).has('keys:run')).toBe(true);
    // leaving the page while the band plays: the plan built again has the run back
    imp.S.view = 'progressions';
    imp.P.buildPlan();
    expect(parts(imp.P).has('keys:run')).toBe(true);
    // the stage is drawn again at each change of chord, so the squares move with the band
    const again = mk('improvise');
    again.log.length = 0;
    drive(again.A, again.S.prog.items.reduce((a, b) => a + b.b, 0) * 4, again.log);
    expect(again.log.filter(l => l[0] === 'stage').length).toBeGreaterThanOrEqual(again.S.prog.items.length - 1);
    again.P.playProg();
    expect(again.P.now).toMatchObject({ playing: null, idx: -1 });
  });
  it('stops when asked again, and clears what was sounding', () => {
    const S = state(),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playProg();
    drive(A, 6, log);
    P.playProg();
    expect(P.now).toMatchObject({ playing: null, idx: -1, lead: null, chord: null });
    expect(log[log.length - 1]).toEqual(['render']);
    expect(log.filter(l => l[0] === 'live').pop()).toEqual(['live', false]);
  });
  it('does nothing with no chords, and says so when there is no sound', () => {
    const S = state({}, { items: [] }),
      log: Log = [],
      { P } = rig(S, log);
    P.playProg();
    expect(log).toEqual([]);
    const S2 = state(),
      log2: Log = [],
      r2 = rig(S2, log2, false);
    r2.P.playProg();
    expect(log2.some(l => l[0] === 'toast')).toBe(true);
    expect(r2.P.now.playing).toBeNull();
  });
  it('following the bass: reports each bass note as it sounds', () => {
    const S = state({}, { follow: 'bass', bass: 'quarters' }),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playProg();
    log.length = 0;
    drive(A, 16, log);
    const leads = log.filter(l => l[0] === 'paint' && l[2]).map(l => l[2] as { m: number; bass: boolean });
    expect(leads.length).toBe(4);
    expect(leads.every(x => x.bass)).toBe(true);
  });
});

describe('a drum groove on its own', () => {
  it('plays the grid and moves the playhead', () => {
    const S = state({ view: 'rhythm' }),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playGroove();
    expect(P.now.playing).toBe('groove');
    log.length = 0;
    drive(A, S.groove.steps + 2, log);
    expect(log.filter(l => l[0] === 'grooveHead').map(l => l[1])).toEqual([...Array(S.groove.steps).keys(), 0, 1]);
    expect(log.filter(l => l[0] === 'hit').every(h => h.length === 4)).toBe(true); // no channel: straight to the drum sound
    P.playGroove();
    expect(P.now.playing).toBeNull();
    expect(P.now.step).toBe(-1);
  });
});

describe('a scale or arpeggio', () => {
  it('plays once through and ends', () => {
    const S = state({ view: 'scales', rloop: false }),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playRun('scale');
    expect(P.now.run!.seq.length).toBe(runSeq.length + 1);
    log.length = 0;
    drive(A, 20, log);
    expect(log.filter(l => l[0] === 'play').map(l => (l[1] as number[])[0])).toEqual(runSeq.concat([runSeq[0]]).map(n => n.m));
    expect(P.now.playing).toBeNull();
    expect(P.now.run).toBeNull();
  });
  it('loops when asked, at the chosen speed', () => {
    const S = state({ view: 'scales', rloop: true, rspeed: 'fast' }),
      log: Log = [],
      { A, P } = rig(S, log);
    P.playRun('scale');
    drive(A, 20, log);
    expect(P.now.playing).toBe('run');
    expect(A.cfg!.tempo()).toBeCloseTo(60 / SPEEDS.find(x => x[0] === 'fast')![2]);
    expect(log.filter(l => l[0] === 'play').length).toBe(20);
  });
});

describe('a written rhythm example (the Reading page)', () => {
  // one bar of 4/4: a quarter, a quarter rest, two eighths, a quarter
  const pat = {
    per: 16,
    steps: [1, 2, 2, 2, 0, 0, 0, 0, 1, 2, 1, 2, 1, 2, 2, 2],
    lens: [4, , , , , , , , 2, , 2, , 4] as number[],
    note: 59
  };
  /** A page that says nothing back, with whatever the test wants to watch. */
  const host = (S: AppState, extra: Partial<Host>): Host =>
    ({
      state: () => S,
      ctx: () => ctx(S),
      render: () => {},
      renderStage: () => {},
      toast: () => {},
      setNow: () => {},
      live: () => {},
      meters: () => {},
      rhythmHead: () => {},
      grooveHead: () => {},
      paintProg: () => {},
      beat: () => {},
      ...extra
    }) as unknown as Host;
  it('does nothing when the page has no example to give', () => {
    const log: Log = [],
      P = createPlayer(fakeAudio(log) as unknown as AudioLike, host(state({ view: 'reading' }), {}));
    P.playRead();
    expect(P.now.playing).toBe(null);
    expect(log.filter(l => l[0] === 'play' || l[0] === 'hit')).toEqual([]);
  });
  it('clicks every beat, the first of the bar apart, and sounds each note for its written length', () => {
    const log: Log = [],
      S = state({ view: 'reading', inst: 'guitar' }, { tempo: 120 }),
      A = fakeAudio(log),
      heads: number[] = [];
    const P = createPlayer(A as unknown as AudioLike, host(S, { readPat: () => pat, readHead: s => void heads.push(s) }));
    P.playRead();
    expect(P.now.playing).toBe('read');
    drive(A, 20, log);
    const hits = log.filter(l => l[0] === 'hit').map(l => l[1]),
      plays = log.filter(l => l[0] === 'play');
    // 20 sixteenths: beats at 0 4 8 12 16; the first of each bar is the clave, the others the rim
    expect(hits).toEqual(['clave', 'rim', 'rim', 'rim', 'clave']);
    // notes start at 0, 8, 10, 12 and again at 16: five of them, all the one pitch on the guitar
    expect(plays.map(l => [l[1], l[2]])).toEqual([
      [[59], 'guitar'],
      [[59], 'guitar'],
      [[59], 'guitar'],
      [[59], 'guitar'],
      [[59], 'guitar']
    ]);
    // at 120 a sixteenth is an eighth of a second: a quarter sounds for 0.46 s, an eighth for 0.23 s
    const durs = plays.map(l => Math.round((l[3] as { dur: number }).dur * 1000) / 1000);
    expect(durs).toEqual([0.46, 0.23, 0.23, 0.46, 0.46]);
    // the playhead goes round the example
    expect(heads.slice(0, 3).concat(heads.slice(15, 18))).toEqual([0, 1, 2, 15, 0, 1]);
    // Play again stops it
    P.playRead();
    expect(P.now.playing).toBe(null);
    expect(log.filter(l => l[0] === 'stop').length).toBeGreaterThan(0);
  });
  it('says so when there is no sound', () => {
    const log: Log = [],
      S = state({ view: 'reading' }),
      toasts: string[] = [];
    const P = createPlayer(fakeAudio(log, false) as unknown as AudioLike, host(S, { readPat: () => pat, toast: m => void toasts.push(m) }));
    P.playRead();
    expect(P.now.playing).toBe(null);
    expect(toasts.length).toBe(1);
  });
  it('starting it stops the progression, and starting the progression stops it', () => {
    const log: Log = [],
      S = state({ view: 'reading' }),
      A = fakeAudio(log);
    const P = createPlayer(A as unknown as AudioLike, host(S, { readPat: () => pat, readHead: () => {} }));
    P.playProg();
    expect(P.now.playing).toBe('prog');
    P.playRead();
    expect(P.now.playing).toBe('read');
    P.playProg();
    expect(P.now.playing).toBe('prog');
  });
});

describe('heard once through on the Write page', () => {
  const alt = (S: AppState, chords: [number, string][]): AppState['prog'] => ({
    ...S.prog,
    sel: 0,
    items: chords.map(([semi, q]) => ({ semi, iv: PG.ivFor(S.prog.mode, semi), q, b: 4 }))
  });
  it('plays another progression with the band, once, and leaves the session as it is', () => {
    const log: Log = [],
      S = state({ view: 'write' }, { items: [{ semi: 0, iv: '1', q: 'maj7', b: 4 }], tempo: 100 }),
      before = JSON.stringify(S),
      { A, P } = rig(S, log);
    const Q = alt(S, [
      [7, '7'],
      [0, 'maj']
    ]);
    const plan = PG.buildPlan({ ...ctx(S), prog: Q });
    P.playAlt('after', Q);
    expect(P.now.playing).toBe('alt');
    expect(P.now.alt).toEqual({ tag: 'after', idx: -1 });
    expect(A.cfg!.loop!()).toBe(false);
    expect(A.cfg!.length!()).toBe(32);
    // the chord being heard is kept for the page: the second one by the end
    const seen: number[] = [],
      vis = A.cfg!.onVisual!;
    A.cfg!.onVisual = i => {
      vis(i);
      seen.push(P.now.alt!.idx);
    };
    drive(A, 40, log);
    expect([seen.length, seen[0], seen[15], seen[16], seen[31]]).toEqual([32, 0, 0, 1, 1]);
    // every note of the other progression's plan sounded exactly once; none of the session's own chord
    const want = plan.reduce((n, pl) => n + pl.notes.length, 0),
      bass = plan.reduce((n, pl) => n + pl.bass.length, 0);
    expect(want).toBeGreaterThan(0);
    expect(log.filter(l => l[0] === 'play').length).toBe(want);
    expect(log.filter(l => l[0] === 'pluck').length).toBe(bass);
    // it ended by itself and the session is untouched
    expect(P.now.playing).toBe(null);
    expect(P.now.alt).toBe(null);
    expect(JSON.stringify(S)).toBe(before);
  });
  it('the same button again stops it; another one takes over; the progression stops it', () => {
    const log: Log = [],
      S = state({ view: 'write' }, { items: [{ semi: 0, iv: '1', q: 'maj7', b: 4 }] }),
      { A, P } = rig(S, log),
      Q = alt(S, [[7, '7']]);
    P.playAlt('before', Q);
    drive(A, 3, log);
    P.playAlt('before', Q);
    expect(P.now.playing).toBe(null);
    expect(log.filter(l => l[0] === 'stop').length).toBeGreaterThan(0);
    P.playAlt('before', Q);
    P.playAlt('after', Q);
    expect(P.now.alt).toEqual({ tag: 'after', idx: -1 });
    P.playProg();
    expect(P.now.playing).toBe('prog');
    expect(P.now.alt).toBe(null);
    // nothing to play: nothing starts
    P.stopAll();
    const starts = log.filter(l => l[0] === 'start').length;
    P.playAlt('x', alt(S, []));
    expect(log.filter(l => l[0] === 'start').length).toBe(starts);
  });
  it('a line of notes: each sounds once at its time for its length, with a click on every beat', () => {
    const log: Log = [],
      S = state({ view: 'write' }, { tempo: 120 }),
      { A, P } = rig(S, log);
    P.playLine('motif', {
      beats: 8,
      notes: [
        { at: 0.5, len: 0.5, ms: [64], part: 'guitar', vel: 0.8 },
        { at: 2, len: 1.5, ms: [67], part: 'guitar', vel: 0.8 },
        { at: 4, len: 3.8, ms: [48, 52, 55], part: 'keys', vel: 0.4 }
      ]
    });
    expect(A.cfg!.length!()).toBe(32);
    drive(A, 40, log);
    const plays = log.filter(l => l[0] === 'play');
    expect(plays.map(l => l[1])).toEqual([[64], [67], [48, 52, 55]]);
    // at 120 bpm a beat is half a second: the notes start 0.25 s, 1 s and 2 s after the first step
    expect(plays.map(l => r6((l[3] as { t: number }).t - 10.1))).toEqual([0.25, 1, 2]);
    expect(plays.map(l => r6((l[3] as { dur: number }).dur))).toEqual([0.25, 0.75, 1.9]);
    expect(log.filter(l => l[0] === 'hit').length).toBe(8);
    expect(P.now.playing).toBe(null);
  });
  it('says so when there is no sound', () => {
    const log: Log = [],
      S = state({ view: 'write' }),
      { P } = rig(S, log, false);
    P.playAlt('after', alt(S, [[7, '7']]));
    expect(P.now.playing).toBe(null);
    expect(log.some(l => l[0] === 'toast')).toBe(true);
  });
});

describe('mixer and sounds', () => {
  it('mute and solo set channel levels', () => {
    const S = state(),
      log: Log = [],
      { P } = rig(S, log);
    S.prog.mix.bass.m = true;
    P.applyMix();
    expect(log).toContainEqual(['level', 'bass', 0]);
    expect(log).toContainEqual(['level', 'guitar', S.prog.mix.guitar.v]);
    expect(log).toContainEqual(['level', 'master', S.prog.mix.master]);
    log.length = 0;
    S.prog.mix.keys.s = true;
    P.applyMix();
    for (const [b] of BUSES) expect(log).toContainEqual(['level', b, b === 'keys' ? S.prog.mix.keys.v : 0]);
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/play.legacy.js', import.meta.url), 'utf8');
  /** The old code with the same stand-in sound engine and a page that writes the same log lines. */
  function legacy(S: AppState, log: Log, ok = true) {
    const A = fakeAudio(log, ok);
    let L: any; // eslint-disable-line @typescript-eslint/no-explicit-any
    const stp = S.prog.items.flatMap((it, ci) =>
      Array.from({ length: R.stepsFor(it.b) }, (_x, n) => ({
        dataset: { k: ci + '|' + n },
        classList: {
          toggle: (_c: string, on: boolean) => {
            if (on) log.push(['rhythmHead', ci + '|' + n]);
          }
        }
      }))
    );
    const document = {
      body: {
        classList: {
          add: () => {
            log.push(['live', true]);
          },
          remove: () => {
            log.push(['live', false]);
          }
        }
      },
      querySelector: () => true,
      querySelectorAll: (q: string) => {
        if (q === '.crs .stp') {
          const before = log.length;
          const out = {
            forEach: (f: (b: unknown) => void) => {
              stp.forEach(f);
              if (log.length === before) log.push(['rhythmHead', 'none']);
            }
          };
          return out;
        }
        const m = /data-v\$="\|(\d+)"/.exec(q);
        if (m) log.push(['grooveHead', +m[1]]);
        return [];
      }
    };
    L = new Function(
      'S',
      'A',
      'T',
      'BUSES',
      'TRACKS',
      'PRESETS',
      'SPEEDS',
      'R',
      'UI',
      'document',
      'render',
      'renderStage',
      'paintProg',
      'toast',
      'meters',
      'runPart',
      'runNotes',
      'runKind',
      'planFor',
      'guitarVoicings',
      'vMidis',
      'bassRoot',
      'progVoicings',
      src +
        '; return { playProg, playGroove, playRun, stopAll, applyMix, applySound, hearSound, auditionPreset, warmPlan, buildPlan, get: () => ({ playing, playIdx, playStep, leadNow, chordNow, RUN, PLAN }) };'
    )(
      S,
      A,
      T,
      BUSES,
      TRACKS,
      PRESETS,
      SPEEDS,
      R,
      {
        setNow: (ci: number) => {
          log.push(['now', ci]);
        }
      },
      document,
      () => {
        log.push(['render']);
      },
      () => {
        log.push(['stage']);
      },
      (ci: number) => {
        const g = L.get();
        log.push(['paint', ci, flat(g.leadNow), flat(g.chordNow)]);
      },
      (m: string) => {
        log.push(['toast', m]);
      },
      () => {
        log.push(['meters']);
      },
      () => PG.runPart(ctx(S)),
      (_k: string, once: boolean) => (once ? runSeq.concat([runSeq[0]]) : runSeq),
      () => 'scale',
      () => PG.buildPlan(ctx(S)),
      (pc: number, q: string, o: PG.VoicingAsk) => PG.guitarVoicings(ctx(S), pc, q, o),
      PG.vMidis,
      PG.bassRoot,
      () => PG.progVoicings(ctx(S))
    );
    return { A, L };
  }
  // the new page reports the rhythm playhead every step; the old one only moved it when a step matched
  const norm = (log: Log, items: AppState['prog']['items']) =>
    log.map(l => {
      if (l[0] !== 'rhythmHead' || l[1] === 'none') return l;
      const [ci, n] = String(l[1]).split('|').map(Number);
      return n < R.stepsFor(items[ci].b) ? l : ['rhythmHead', 'none'];
    });
  const both = (
    make: () => AppState,
    act: (p: {
      prog(): void;
      groove(): void;
      run(k: string, r?: boolean, pv?: boolean): void;
      S: AppState;
      drive(n: number): void;
      mix(): void;
      sound(): void;
      hear(part: string): void;
      audition(i: number): void;
      warm(): void;
    }) => void,
    ok = true
  ) => {
    const S1 = make(),
      S2 = make(),
      l1: Log = [],
      l2: Log = [];
    const o = legacy(S1, l1, ok),
      n = rig(S2, l2, ok);
    act({
      S: S1,
      prog: o.L.playProg,
      groove: o.L.playGroove,
      run: o.L.playRun,
      drive: k => drive(o.A, k, l1),
      mix: o.L.applyMix,
      sound: o.L.applySound,
      hear: o.L.hearSound,
      audition: o.L.auditionPreset,
      warm: o.L.warmPlan
    });
    const g = o.L.get(),
      oldLog = l1.slice(),
      oldNow = flat({ playing: g.playing, idx: g.playIdx, step: g.playStep, lead: g.leadNow, chord: g.chordNow, run: g.RUN });
    vi.clearAllTimers(); // nothing left over from the first run may fire during the second
    act({
      S: S2,
      prog: n.P.playProg,
      groove: n.P.playGroove,
      run: n.P.playRun,
      drive: k => drive(n.A, k, l2),
      mix: n.P.applyMix,
      sound: n.P.applySound,
      hear: p => n.P.hearSound(p as 'guitar'),
      audition: n.P.audition,
      warm: n.P.warmPlan
    });
    expect(norm(l2, S2.prog.items)).toEqual(oldLog);
    expect(
      flat({ playing: n.P.now.playing, idx: n.P.now.idx, step: n.P.now.step, lead: n.P.now.lead, chord: n.P.now.chord, run: n.P.now.run })
    ).toEqual(oldNow);
    vi.clearAllTimers();
    expect(l1.length).toBeGreaterThan(0);
  };

  it('progressions: every follow mode, instrument and part setup, two passes', () => {
    let k = 0;
    for (const inst of ['guitar', 'bass', 'keys'] as const)
      for (const follow of ['chords', 'run', 'bass'])
        for (const roles of [
          ['chords', 'chords'],
          ['run', 'chords'],
          ['chords', 'run'],
          ['off', 'run']
        ]) {
          k++;
          const p = PRESETS[(k * 7) % PRESETS.length],
            groove = GROOVES[k % GROOVES.length];
          both(
            () => {
              const S = state(
                { inst, groove: clone(groove) },
                {
                  follow,
                  bass: BASSLINES[k % BASSLINES.length][0],
                  tempo: 70 + k * 3,
                  loop: true,
                  mode: p.mode,
                  items: p.items.slice(0, 5).map(([semi, q, b]) => ({ semi, iv: PG.ivFor(p.mode, semi), q, b }))
                }
              );
              TRACKS.forEach(([id]) => {
                if (!S.groove.tracks[id]) S.groove.tracks[id] = Array(S.groove.steps).fill(0);
              });
              S.prog.parts.guitar.role = roles[0];
              S.prog.parts.keys.role = roles[1];
              S.prog.parts.guitar.lrate = String(1 + (k % 4));
              return S;
            },
            x => {
              x.prog();
              x.drive(x.S.prog.items.reduce((a, b) => a + b.b, 0) * (x.S.groove.steps === 12 ? 3 : 4) * 2 + 3);
            }
          );
        }
  }, 120000);
  it('progressions: changes while playing, the end of a single pass, and stopping', () => {
    both(
      () => state({}, { loop: false }),
      x => {
        x.prog();
        x.drive(200);
      }
    );
    both(
      () => state(),
      x => {
        x.prog();
        x.drive(9);
        x.S.prog.tempo = 140;
        x.S.prog.follow = 'run';
        x.S.prog.parts.keys.role = 'run';
        x.drive(20);
        x.S.view = 'chords';
        x.drive(12);
        x.prog();
        x.drive(0);
      }
    );
    both(
      () => state(),
      x => {
        x.prog();
        x.drive(5);
        x.groove();
        x.drive(8);
        x.run('scale');
        x.drive(4);
        x.prog();
        x.drive(3);
      }
    );
    both(
      () => state({}, { items: [] }),
      x => {
        x.prog();
        x.mix();
      }
    );
    both(
      () => state(),
      x => {
        x.prog();
        x.groove();
        x.run('arp');
      },
      false
    );
  });
  it('grooves and runs', () => {
    for (const g of GROOVES.slice(0, 6))
      both(
        () => state({ view: 'rhythm', groove: clone(g), gtempo: g.tempo }),
        x => {
          TRACKS.forEach(([id]) => {
            if (!x.S.groove.tracks[id]) x.S.groove.tracks[id] = Array(x.S.groove.steps).fill(0);
          });
          x.groove();
          x.drive(40);
          x.S.gtempo = 133;
          x.drive(7);
          x.groove();
        }
      );
    for (const rloop of [true, false])
      for (const sp of SPEEDS)
        both(
          () => state({ view: 'scales', rloop, rspeed: sp[0], rswing: 0.3 }),
          x => {
            x.run('scale');
            x.drive(13);
            x.run('scale', true);
            x.drive(4);
            x.run('scale', true, true);
            x.drive(30);
            x.run('scale');
          }
        );
  });
  it('mixer, sounds, the short sound check and library listening', () => {
    both(
      () => {
        const S = state();
        S.prog.mix.guitar.s = true;
        S.prog.mix.drums.m = true;
        return S;
      },
      x => {
        x.mix();
        x.sound();
        for (const [b] of BUSES) x.hear(b);
      }
    );
    for (const inst of ['guitar', 'bass', 'keys'] as const)
      both(
        () => state({ inst }, { key: 'Eb' }),
        x => {
          x.audition(3);
          x.prog();
          x.audition(11);
          x.hear('keys');
          x.warm();
        }
      );
  });
});

describe('a jam on the Jam page: who plays in each bar', () => {
  type Ev = { kind: 'bass' | 'guitar' | 'keys' | 'drum' | 'click'; id: string; ms: number[]; t: number; end: number; vel: number };
  /** The settings with a form loaded, as the page loads it. */
  const jam = (
    id: string,
    j: Partial<AppState['jam']> = {},
    over: Partial<AppState> = {},
    prog: Partial<AppState['prog']> = {}
  ): AppState => {
    const f = JM.formById(id)!,
      S = state({ view: 'jam', ...over }, { key: f.key, mode: f.mode, items: JM.formItems(f), tempo: 120, sel: 0, loop: true, ...prog });
    Object.assign(S.jam, { form: id }, j);
    return S;
  };
  /** Play, and run the transport as the sound engine runs it: a step, then the end of the form is looked for (looping or
   *  ending there). What sounds is written down bar by bar; t0 is the time of the first step. */
  function play(S: AppState, maxBars: number, during: (bar: number, P: ReturnType<typeof rig>['P']) => void = () => {}) {
    const log: Log = [],
      { A, P } = rig(S, log),
      evs: Ev[] = [],
      phases: string[] = [],
      tempos: number[] = [];
    A.play = (ms: number[], part: string, o: unknown) => {
      const x = o as { t: number; dur: number; vel: number };
      evs.push({ kind: part as 'guitar' | 'keys', id: part, ms: ms.slice(), t: x.t, end: x.t + x.dur, vel: x.vel });
    };
    A.pluck = (...x: unknown[]) => {
      evs.push({
        kind: 'bass',
        id: 'bass',
        ms: [x[0] as number],
        t: x[1] as number,
        end: (x[1] as number) + (x[4] as number),
        vel: x[2] as number
      });
    };
    A.hit = (...x: unknown[]) => {
      evs.push({
        kind: x[3] === 'drums' ? 'drum' : 'click',
        id: x[0] as string,
        ms: [],
        t: x[1] as number,
        end: x[1] as number,
        vel: x[2] as number
      });
    };
    P.playProg();
    const cfg = A.cfg!,
      spb = cfg.stepsPerBeat(),
      step = 60 / cfg.tempo() / spb,
      t0 = A.t + 0.1;
    let i = 0,
      n = 0,
      ended = false;
    while (n < maxBars * 4 * spb) {
      if (n % (4 * spb) === 0) during(n / (4 * spb), P);
      cfg.onStep(i, A.t + 0.1);
      tempos.push(cfg.tempo());
      A.t += step;
      vi.advanceTimersByTime(step * 1000);
      cfg.onVisual!(i);
      if (n % (4 * spb) === 0) phases.push(P.now.jam ? P.now.jam.phase + ':' + P.now.jam.bar : '-');
      i++;
      n++;
      if (i >= cfg.length!()) {
        if (cfg.loop!()) i = 0;
        else {
          cfg.onEnd!();
          ended = true;
          break;
        }
      }
    }
    const barLen = 4 * spb * step,
      /** what starts in bar b (from 0, counted from the first step) */
      inBar = (b: number, kind?: Ev['kind']): Ev[] =>
        evs.filter(e => (!kind || e.kind === kind) && e.t >= t0 + b * barLen - 1e-6 && e.t < t0 + (b + 1) * barLen - 1e-6),
      /** what is still sounding when bar b starts */
      ringingInto = (b: number, kinds: Ev['kind'][]): Ev[] =>
        evs.filter(e => kinds.includes(e.kind) && e.t < t0 + b * barLen - 1e-6 && e.end > t0 + b * barLen + 1e-6);
    return { P, S, evs, bars: n / (4 * spb), ended, inBar, ringingInto, phases, tempos, t0, barLen, log };
  }
  const lead = (es: Ev[]): Ev[] => es.filter(e => e.kind === 'keys' && e.ms.length === 1);
  const count = (r: ReturnType<typeof play>, b: number): number[] => [
    r.inBar(b, 'bass').length,
    r.inBar(b, 'guitar').length,
    r.inBar(b, 'keys').length,
    r.inBar(b, 'drum').length
  ];

  it('with nothing switched on, every note of the band’s plan sounds once a time through, and nothing else', () => {
    const S = jam('blues'),
      r = play(S, 24),
      plan = PG.buildPlan(IM.soloCtx(ctx(S)));
    const want = plan.reduce((n, p) => n + p.notes.length, 0),
      bass = plan.reduce((n, p) => n + p.bass.length, 0);
    expect(r.evs.filter(e => e.kind === 'guitar' || e.kind === 'keys').length).toBe(2 * want);
    expect(r.evs.filter(e => e.kind === 'bass').length).toBe(2 * bass);
    expect(r.evs.filter(e => e.kind === 'click').length).toBe(0);
    // the two times through are the same, bar for bar
    for (let b = 0; b < 12; b++) expect(count(r, b + 12)).toEqual(count(r, b));
    expect(r.ended).toBe(false);
    expect(r.phases[0]).toBe('form:0');
    expect(r.phases[13]).toBe('form:13');
  });
  it('the written parts: the band plays the bass line and the chords chosen, and the part on show is followed note by note', () => {
    const parts = { bass: 'std', chords: 'shell', arps: 'seventh', show: 'part' },
      S = jam('blues', { parts }),
      r = play(S, 12),
      line = JP.presetLine(S.prog, JM.formById('blues')!, JP.PARTS.blues.bass[1]);
    // the walking line, note for note, in place of the bass style
    expect(r.evs.filter(e => e.kind === 'bass').map(e => e.ms[0])).toEqual(line.map(x => x.m));
    // the guitar: the A7 shell on beat 1 and on the "and" of 2; the keys: its 3rd and 7th on every off-beat
    expect(r.inBar(0, 'guitar').map(e => e.ms.slice().sort((a, b) => a - b))).toEqual([
      [45, 55, 61],
      [45, 55, 61]
    ]);
    expect(r.inBar(0, 'keys').map(e => e.ms)).toEqual([
      [55, 61],
      [55, 61],
      [55, 61],
      [55, 61]
    ]);
    expect(r.inBar(4, 'keys')[0].ms).toEqual([54, 60]);
    // the soloist's part (arpeggios) has no notes to follow
    expect(r.P.now.jamNote == null).toBe(true);
    // with no part chosen the band plays what it always played, whatever is on show
    const none = play(jam('blues'), 12),
      same = play(jam('blues', { parts: { bass: '', chords: '', arps: 'triad', show: 'arps' } }), 12);
    expect(same.evs).toEqual(none.evs);
    expect(none.evs.filter(e => e.kind === 'bass').map(e => e.ms[0])).not.toEqual(line.map(x => x.m));
    // in the bass chair: no bass sounds, and the line on show is followed note by note
    const seen: number[] = [],
      B = play(jam('blues', { role: 'bass', parts }), 2, (_b, P) => seen.push(P.now.jamNote ? P.now.jamNote.k : -1));
    expect(B.evs.filter(e => e.kind === 'bass').length).toBe(0);
    expect(seen).toEqual([-1, 3]);
    expect(B.P.now.jamNote).toEqual({ ci: 1, k: 7, bar: 1 });
    B.P.stopAll();
    expect(B.P.now.jamNote == null).toBe(true);
    // in the rhythm chair: the guitar is the player's, and each hit of the written rhythm is followed
    const R = play(jam('blues', { role: 'rhythm', parts }), 1);
    expect(R.evs.filter(e => e.kind === 'guitar').length).toBe(0);
    expect(R.P.now.jamNote).toEqual({ ci: 0, k: 6, bar: 0 });
  });
  it('off the Jam page the jam’s choices change nothing', () => {
    const run = (j: Partial<AppState['jam']>): Log => {
      const log: Log = [],
        S = state({ view: 'progressions' }, { tempo: 120, loop: true });
      Object.assign(S.jam, j);
      const { A, P } = rig(S, log);
      P.playProg();
      drive(A, 80, log);
      // (a copy: timers still waiting write to the log later)
      return log.slice();
    };
    const plain = run({});
    expect(plain.length).toBeGreaterThan(100);
    expect(run({ form: 'blues', role: 'bass', band: 'trade', tlen: '2', under: 'drums', count: 2, choruses: 2, ending: 'tag4' })).toEqual(
      plain
    );
    expect(run({ band: 'solos', ending: 'rit', members: { drums: 'out', bass: 'out', keys: 'in', guitar: 'out', lead: 'in' } })).toEqual(
      plain
    );
    expect(run({ role: 'rhythm', band: 'stop' })).toEqual(plain);
    expect(run({ form: 'blues', role: 'bass', parts: { bass: 'busy', chords: 'colour', arps: 'triad', show: 'part' } })).toEqual(plain);
    expect(run({ role: 'keys', band: 'shape' })).toEqual(plain);
  });
  it('trading 2s, 4s and 8s over the band: the band’s lead answers in its bars and is silent in the player’s, for two full cycles', () => {
    ([2, 4, 8] as const).forEach(n => {
      const r = play(jam('blues', { band: 'trade', tlen: String(n) }), 4 * n);
      expect(r.bars).toBe(4 * n);
      for (let b = 0; b < 4 * n; b++) {
        const mine = Math.floor(b / n) % 2 === 0,
          c = count(r, b);
        expect(lead(r.inBar(b)).length > 0).toBe(!mine);
        // the band comps throughout
        expect(c[0]).toBeGreaterThan(0);
        expect(c[1]).toBeGreaterThan(0);
        expect(r.inBar(b, 'keys').filter(e => e.ms.length > 1).length).toBeGreaterThan(0);
        expect(c[3]).toBeGreaterThan(0);
        // and the answer has stopped by the time the player's bars start
        if (mine) expect(lead(r.ringingInto(b, ['keys']))).toEqual([]);
        expect(r.phases[b]).toBe('form:' + b);
      }
    });
  });
  it('trading over the drums alone: nothing but drums sounds in the player’s bars, and nothing rings into them', () => {
    ([2, 4, 8] as const).forEach(n => {
      const r = play(jam('blues', { band: 'trade', tlen: String(n), under: 'drums' }), 4 * n);
      for (let b = 0; b < 4 * n; b++) {
        const mine = Math.floor(b / n) % 2 === 0,
          c = count(r, b);
        if (mine) {
          expect(c.slice(0, 3)).toEqual([0, 0, 0]);
          expect(r.ringingInto(b, ['bass', 'guitar', 'keys'])).toEqual([]);
        } else {
          expect(Math.min(c[0], c[1], c[2])).toBeGreaterThan(0);
          expect(lead(r.inBar(b)).length).toBeGreaterThan(0);
        }
        expect(c[3]).toBeGreaterThan(0);
      }
    });
  });
  it('the answers are notes of the chord’s own scale, from the keys; from the guitar when the player is the keys', () => {
    const S = jam('blues', { band: 'trade', tlen: '4' }),
      r = play(S, 8);
    for (let b = 4; b < 8; b++) {
      const scale = new Set(IM.chordInfo(S.prog, b)!.scale.pcs.concat(IM.chordInfo(S.prog, b)!.tones.map(t => t.pc)));
      lead(r.inBar(b)).forEach(e => expect(scale.has(e.ms[0] % 12)).toBe(true));
    }
    // over the E chord of the descending minor the answer has G♯ and no F♯, C♯ or D♯ (A harmonic minor, not E major)
    const D = play(jam('desc', { band: 'trade', tlen: '2' }), 4),
      overE = lead(D.inBar(3)).map(e => e.ms[0] % 12);
    expect(overE.length).toBeGreaterThan(0);
    overE.forEach(pc => expect([4, 5, 8, 9, 11, 0, 2]).toContain(pc));
    const K = play(jam('blues', { band: 'trade', tlen: '4', role: 'keys' }), 8);
    expect(K.evs.filter(e => e.kind === 'keys')).toEqual([]);
    expect(K.inBar(5, 'guitar').filter(e => e.ms.length === 1).length).toBeGreaterThan(0);
    expect(K.inBar(1, 'guitar').filter(e => e.ms.length === 1).length).toBe(0);
  });
  it('each role takes its member out for the whole tune', () => {
    const base = play(jam('dorian'), 8),
      total = (r: ReturnType<typeof play>, k: Ev['kind']): number => r.evs.filter(e => e.kind === k).length;
    expect(Math.min(total(base, 'bass'), total(base, 'guitar'), total(base, 'keys'))).toBeGreaterThan(0);
    const R = play(jam('dorian', { role: 'rhythm' }), 8),
      B = play(jam('dorian', { role: 'bass' }), 8),
      K = play(jam('dorian', { role: 'keys' }), 8);
    expect([total(R, 'bass'), total(R, 'guitar'), total(R, 'keys')]).toEqual([total(base, 'bass'), 0, total(base, 'keys')]);
    expect([total(B, 'bass'), total(B, 'guitar'), total(B, 'keys')]).toEqual([0, total(base, 'guitar'), total(base, 'keys')]);
    expect([total(K, 'bass'), total(K, 'guitar'), total(K, 'keys')]).toEqual([total(base, 'bass'), total(base, 'guitar'), 0]);
    // the saved band is as it was
    expect(R.S.prog.parts).toEqual(clone(DEF).prog.parts);
    expect(B.S.prog.bass).toBe(DEF.prog.bass);
  });
  it('“last time”: the band plays to the end of the form and lands on the home chord on the next form boundary', () => {
    ([0, 5, 11, 17] as const).forEach(at => {
      const r = play(jam('blues'), 60, (b, P) => {
        if (b === at) P.lastTime();
      });
      const formEnd = at < 12 ? 12 : 24;
      // the tune is over one bar after the boundary
      expect(r.ended).toBe(true);
      expect(r.bars).toBe(formEnd + 1);
      // the last bar holds one hit from each: the home chord A7 with A in the bass, and a kick with an open hat
      const last = r.inBar(formEnd);
      last.forEach(e => expect(e.t).toBeCloseTo(r.t0 + formEnd * r.barLen, 6));
      expect(last.map(e => e.id).sort()).toEqual(['bass', 'guitar', 'keys', 'kick', 'ohh']);
      expect(last.find(e => e.kind === 'bass')!.ms[0] % 12).toBe(9);
      last.filter(e => e.kind === 'guitar' || e.kind === 'keys').forEach(e => e.ms.forEach(m => expect([9, 1, 4, 7]).toContain(m % 12)));
      // up to the boundary the band played as written
      expect(count(r, formEnd - 1)[0]).toBeGreaterThan(0);
      expect(r.phases[formEnd]).toBe('end:' + (formEnd - 1));
      expect(r.P.now.playing).toBeNull();
      expect(r.P.now.jam).toBeNull();
    });
  });
  it('“last time” works with repeat off, can be taken back, and ends on the home chord when the tune starts elsewhere', () => {
    const off = play(jam('mixo', {}, {}, { loop: false }), 20, (b, P) => {
      if (b === 2) P.lastTime();
    });
    expect([off.ended, off.bars]).toEqual([true, 5]);
    expect(off.inBar(4).length).toBe(5);
    // without it, repeat off ends as it always has: no last chord
    const plain = play(jam('mixo', {}, {}, { loop: false }), 20);
    expect([plain.ended, plain.bars]).toEqual([true, 4]);
    // called and taken back: the band plays on
    const back = play(jam('mixo'), 12, (b, P) => {
      if (b === 1 || b === 2) P.lastTime();
    });
    expect([back.ended, back.bars]).toEqual([false, 12]);
    // a tune that starts on its IV chord ends on its I chord: G C in the key of C ends on C
    const S = jam(
      'mixo',
      {},
      {},
      {
        key: 'C',
        mode: 'ionian',
        items: [
          { semi: 7, iv: '5', q: 'maj', b: 4 },
          { semi: 0, iv: '1', q: 'maj', b: 4 }
        ]
      }
    );
    const r = play(S, 20, (b, P) => {
      if (b === 0) P.lastTime();
    });
    expect(r.bars).toBe(3);
    expect(r.inBar(2, 'bass')[0].ms[0] % 12).toBe(0);
    expect(r.P.now.idx).toBe(-1);
    // nothing playing: the call does nothing
    const idle = rig(jam('mixo'), []);
    idle.P.lastTime();
    expect(idle.P.now.jam == null).toBe(true);
  });
  it('the count-in: one bar of four clicks, then the top of the form', () => {
    const r = play(jam('mixo', { count: 1 }), 9);
    expect(r.inBar(0).map(e => [e.kind, e.id])).toEqual([
      ['click', 'clave'],
      ['click', 'rim'],
      ['click', 'rim'],
      ['click', 'rim']
    ]);
    expect(r.inBar(0).map(e => Math.round((e.t - r.t0) / (r.barLen / 4)))).toEqual([0, 1, 2, 3]);
    expect(r.phases.slice(0, 3)).toEqual(['count:0', 'form:0', 'form:1']);
    // then the band, exactly as without a count-in, one bar later
    const plain = play(jam('mixo'), 8);
    for (let b = 0; b < 8; b++) expect(count(r, b + 1)).toEqual(count(plain, b));
    expect(r.evs.filter(e => e.kind === 'click').length).toBe(4);
    // a shuffle has three steps to the beat: still four clicks, one a beat
    const sh = jam('blues', { count: 1 });
    sh.groove = clone(GROOVES.find(g => g.name === 'Blues shuffle')!);
    const s = play(sh, 3);
    expect(s.inBar(0).map(e => e.id)).toEqual(['clave', 'rim', 'rim', 'rim']);
    expect(s.inBar(0).map(e => Math.round((e.t - s.t0) / (s.barLen / 4)))).toEqual([0, 1, 2, 3]);
    expect(count(s, 1)[0]).toBeGreaterThan(0);
    // a count-in and an ending together
    const both = play(jam('mixo', { count: 1 }), 20, (b, P) => {
      if (b === 2) P.lastTime();
    });
    expect([both.ended, both.bars]).toEqual([true, 6]);
  });
  it('stop time: one hit on beat 1 of each bar, and the band back in for the last bar of the form', () => {
    const r = play(jam('blues', { band: 'stop' }), 24);
    for (let b = 0; b < 24; b++) {
      const es = r.inBar(b);
      if (b % 12 === 11) {
        expect(Math.min(...count(r, b))).toBeGreaterThan(0);
        expect(count(r, b)[3]).toBeGreaterThan(2);
        continue;
      }
      es.forEach(e => expect(e.t).toBeCloseTo(r.t0 + b * r.barLen, 6));
      expect(es.map(e => e.id).sort()).toEqual(['bass', 'chh', 'guitar', 'keys', 'kick']);
      // short: the rest of the bar is the player's
      es.forEach(e => expect(e.end - e.t).toBeLessThanOrEqual(r.barLen / 8 + 1e-6));
      // the hit is the chord of the bar
      const c = IM.chordInfo(r.S.prog, b % 12)!;
      expect(es.find(e => e.kind === 'bass')!.ms[0] % 12).toBe(c.rpc);
    }
    // the bar after the band's bar starts clean
    expect(r.ringingInto(12, ['bass', 'guitar', 'keys'])).toEqual([]);
  });
  it('a long jam: chords out for the intro and the drop, loudest at the peak, and it ends by itself on the home chord', () => {
    const r = play(jam('mixo', { band: 'shape' }, {}, { loop: false }), 80);
    expect([r.ended, r.bars]).toEqual([true, 65]);
    const sec = (k: number): number[] => count(r, k * 8 + 3);
    [0, 5].forEach(k => expect([sec(k)[1], sec(k)[2]]).toEqual([0, 0]));
    [1, 2, 3, 4, 6, 7].forEach(k => expect(Math.min(sec(k)[1], sec(k)[2])).toBeGreaterThan(0));
    for (let k = 0; k < 8; k++) expect(Math.min(sec(k)[0], sec(k)[3])).toBeGreaterThan(0);
    const loud = (k: number): number => Math.max(...r.inBar(k * 8 + 3, 'drum').map(e => e.vel));
    expect(loud(4)).toBe(1);
    expect(loud(5)).toBeLessThan(loud(0));
    expect(loud(0)).toBeLessThan(loud(1));
    expect(loud(3)).toBeLessThan(loud(4));
    // the chords stop at the bar line when the drop starts
    expect(r.ringingInto(40, ['guitar', 'keys'])).toEqual([]);
    expect(
      r
        .inBar(64)
        .map(e => e.id)
        .sort()
    ).toEqual(['bass', 'guitar', 'keys', 'kick', 'ohh']);
    // "last time" ends it early, on a form boundary
    const early = play(jam('mixo', { band: 'shape' }), 80, (b, P) => {
      if (b === 9) P.lastTime();
    });
    expect([early.ended, early.bars]).toEqual([true, 13]);
  });
  it('every form plays with every kind of band, and stops on a form boundary when the ending is called', () => {
    JM.FORMS.forEach(f =>
      ['all', 't2', 't4', 't8', 'tchorus', 'stop', 'solos', 'shape'].forEach(band => {
        const S = jam(f.id, band[0] === 't' ? { band: 'trade', tlen: band.slice(1) } : { band });
        S.groove = clone(GROOVES.find(g => g.name === f.groove)!);
        const bars = JM.barsOf(S.prog.items),
          r = play(S, 200, (b, P) => {
            if (b === 1) P.lastTime();
          });
        expect([f.id, band, r.ended, r.bars]).toEqual([f.id, band, true, bars + 1]);
        expect(r.inBar(bars).filter(e => e.kind !== 'drum').length).toBe(3);
        r.evs.forEach(e => expect(isFinite(e.t) && isFinite(e.end) && e.end >= e.t && e.vel > 0).toBe(true));
      })
    );
  });
  it('on the Workshop’s Improvise part the player is the soloist, whatever was chosen for a jam', () => {
    const run = (j: Partial<AppState['jam']>): Log => {
      const log: Log = [],
        S = jam('blues', j, { view: 'improvise' });
      const { A, P } = rig(S, log);
      P.playProg();
      drive(A, 80, log);
      return log.slice();
    };
    const plain = run({});
    expect(plain.length).toBeGreaterThan(100);
    expect(run({ role: 'bass', band: 'trade', tlen: '2', under: 'drums', count: 2, choruses: 1, ending: 'tag2' })).toEqual(plain);
    expect(run({ band: 'solos', members: { ...DEF.jam.members, drums: 'out', bass: 'out' } })).toEqual(plain);
  });
  it('a count-in of two bars: eight clicks, the first of each bar marked, then the top of the form', () => {
    const r = play(jam('mixo', { count: 2 }), 10);
    expect(r.inBar(0).map(e => e.id)).toEqual(['clave', 'rim', 'rim', 'rim']);
    expect(r.inBar(1).map(e => e.id)).toEqual(['clave', 'rim', 'rim', 'rim']);
    expect(r.phases.slice(0, 4)).toEqual(['count:0', 'count:0', 'form:0', 'form:1']);
    const plain = play(jam('mixo'), 8);
    for (let b = 0; b < 8; b++) expect(count(r, b + 2)).toEqual(count(plain, b));
    expect(r.evs.filter(e => e.kind === 'click').length).toBe(8);
    // no count-in: the band starts at once
    expect(play(jam('mixo', { count: 0 }), 2).phases[0]).toBe('form:0');
  });
  it('a number of choruses: the band ends by itself on the home chord after that many times through', () => {
    ([1, 2, 3] as const).forEach(n => {
      const r = play(jam('blues', { choruses: n }), 100);
      expect([r.ended, r.bars]).toEqual([true, 12 * n + 1]);
      expect(
        r
          .inBar(12 * n)
          .map(e => e.id)
          .sort()
      ).toEqual(['bass', 'guitar', 'keys', 'kick', 'ohh']);
      // every chorus before it is the band as written
      for (let b = 0; b < 12 * n; b++) expect(count(r, b)).toEqual(count(r, b % 12));
    });
    // it does so with repeat off too, and with a count-in before it
    const off = play(jam('mixo', { choruses: 2, count: 1 }, {}, { loop: false }), 100);
    expect([off.ended, off.bars]).toEqual([true, 1 + 8 + 1]);
    // "last time" still ends it sooner
    const early = play(jam('mixo', { choruses: 8 }), 100, (b, P) => {
      if (b === 5) P.lastTime();
    });
    expect([early.ended, early.bars]).toEqual([true, 9]);
    // endless: it plays on
    expect(play(jam('mixo', { choruses: 0 }), 40).ended).toBe(false);
  });
  it('a tag: the last two or four bars come round twice more, then the home chord', () => {
    ([2, 4] as const).forEach(n => {
      const r = play(jam('blues', { ending: 'tag' + n, choruses: 1 }), 100);
      // twelve bars, the tag twice more, and the bar of the last chord
      expect([r.ended, r.bars]).toEqual([true, 12 + 2 * n + 1]);
      for (let k = 0; k < 2 * n; k++) {
        // each bar of the tag is the same bar of the form again: the same number of notes from everyone
        expect(count(r, 12 + k)).toEqual(count(r, 12 - n + (k % n)));
        // and the same bass notes
        expect(r.inBar(12 + k, 'bass').map(e => e.ms[0])).toEqual(r.inBar(12 - n + (k % n), 'bass').map(e => e.ms[0]));
        expect(r.phases[12 + k].startsWith('tag:')).toBe(true);
      }
      expect(
        r
          .inBar(12 + 2 * n)
          .map(e => e.id)
          .sort()
      ).toEqual(['bass', 'guitar', 'keys', 'kick', 'ohh']);
      expect(r.inBar(12 + 2 * n, 'bass')[0].ms[0] % 12).toBe(9);
    });
    // called with "last time" in a tune that plays on
    const r = play(jam('mixo', { ending: 'tag2' }), 100, (b, P) => {
      if (b === 5) P.lastTime();
    });
    expect([r.ended, r.bars]).toEqual([true, 8 + 4 + 1]);
    // a four-bar tag on a four-bar form repeats the whole form
    const whole = play(jam('mixo', { ending: 'tag4', choruses: 1 }), 100);
    expect([whole.ended, whole.bars]).toEqual([true, 4 + 8 + 1]);
    // in a triplet feel too
    const sh = jam('blues', { ending: 'tag2', choruses: 1 });
    sh.groove = clone(GROOVES.find(g => g.name === 'Blues shuffle')!);
    const s = play(sh, 100);
    expect([s.ended, s.bars]).toEqual([true, 12 + 4 + 1]);
  });
  it('a held ending: the home chord rings for two bars; slowing down: the tempo falls through the last two bars only', () => {
    const hold = play(jam('mixo', { ending: 'hold', choruses: 1 }), 100),
      home = play(jam('mixo', { ending: 'home', choruses: 1 }), 100);
    expect([home.ended, home.bars]).toEqual([true, 5]);
    expect([hold.ended, hold.bars]).toEqual([true, 6]);
    const ring = (r: ReturnType<typeof play>): number => Math.max(...r.inBar(4).map(e => e.end - e.t));
    expect(ring(hold)).toBeGreaterThan(1.9 * ring(home));
    expect(ring(hold)).toBeLessThanOrEqual(2 * hold.barLen);
    expect(hold.tempos.every(t => t === 120)).toBe(true);
    // slowing down, two choruses of four bars: full tempo for six bars, then down, never up, to two thirds
    const rit = play(jam('mixo', { ending: 'rit', choruses: 2 }), 100),
      per = rit.tempos.length / rit.bars;
    expect([rit.ended, rit.bars]).toEqual([true, 8 + 2]);
    rit.tempos.slice(0, 6 * per + 1).forEach(t => expect(t).toBe(120));
    for (let k = 6 * per + 2; k < rit.tempos.length; k++) expect(rit.tempos[k]).toBeLessThanOrEqual(rit.tempos[k - 1]);
    expect(rit.tempos[7 * per]).toBeLessThan(120);
    expect(rit.tempos[rit.tempos.length - 1]).toBeCloseTo(80, 4);
    // called with "last time" it slows through the end of that time through
    const called = play(jam('mixo', { ending: 'rit' }), 100, (b, P) => {
      if (b === 1) P.lastTime();
    });
    expect([called.ended, called.bars]).toEqual([true, 4 + 2]);
    expect(called.tempos[per]).toBe(120);
    expect(called.tempos[called.tempos.length - 1]).toBeCloseTo(80, 4);
    // and a tune that is not ending never slows
    expect(play(jam('mixo', { ending: 'rit' }), 24).tempos.every(t => t === 120)).toBe(true);
  });
  it('trading: a bar each, a chorus each, the band first, and what is under the player’s bars', () => {
    const ones = play(jam('blues', { band: 'trade', tlen: '1' }), 8);
    for (let b = 0; b < 8; b++) expect(lead(ones.inBar(b)).length > 0).toBe(b % 2 === 1);
    const ch = play(jam('mixo', { band: 'trade', tlen: 'chorus' }), 16);
    for (let b = 0; b < 16; b++) expect(lead(ch.inBar(b)).length > 0).toBe(Math.floor(b / 4) % 2 === 1);
    const first = play(jam('blues', { band: 'trade', tlen: '4', first: 'band' }), 16);
    for (let b = 0; b < 16; b++) expect(lead(first.inBar(b)).length > 0).toBe(Math.floor(b / 4) % 2 === 0);
    // bass and drums under the player: no chords in those bars, and none ringing into them
    const rh = play(jam('blues', { band: 'trade', tlen: '4', under: 'rhythm' }), 16);
    for (let b = 0; b < 16; b++) {
      const c = count(rh, b);
      if (Math.floor(b / 4) % 2 === 0) {
        expect([c[1], c[2]]).toEqual([0, 0]);
        expect(Math.min(c[0], c[3])).toBeGreaterThan(0);
        expect(rh.ringingInto(b, ['guitar', 'keys'])).toEqual([]);
      } else expect(Math.min(...c)).toBeGreaterThan(0);
    }
    // silence under the player: nothing at all, drums included
    const none = play(jam('blues', { band: 'trade', tlen: '4', under: 'none' }), 16);
    for (let b = 0; b < 16; b++) {
      if (Math.floor(b / 4) % 2 === 0) {
        expect(count(none, b)).toEqual([0, 0, 0, 0]);
        expect(none.ringingInto(b, ['bass', 'guitar', 'keys'])).toEqual([]);
      } else expect(Math.min(...count(none, b))).toBeGreaterThan(0);
    }
  });
  it('who answers: the guitar, the bass in its own register in place of its line, or the drums alone', () => {
    const G = play(jam('blues', { band: 'trade', tlen: '4', answer: 'guitar' }), 8),
      single = (r: ReturnType<typeof play>, b: number, k: Ev['kind']): Ev[] => r.inBar(b, k).filter(e => e.ms.length === 1);
    expect(single(G, 5, 'guitar').length).toBeGreaterThan(0);
    expect(single(G, 1, 'guitar').length).toBe(0);
    expect(lead(G.inBar(5)).length).toBe(0);
    // the bass: its solo is in the bass, from the notes of the chord's scale, and busier than its own line
    const S = jam('blues', { band: 'trade', tlen: '4', answer: 'bass' }),
      B = play(S, 8),
      plain = play(jam('blues'), 8);
    for (let b = 4; b < 8; b++) {
      const scale = new Set(IM.chordInfo(S.prog, b)!.scale.pcs.concat(IM.chordInfo(S.prog, b)!.tones.map(t => t.pc)));
      expect(B.inBar(b, 'bass').length).toBeGreaterThan(0);
      B.inBar(b, 'bass').forEach(e => {
        expect(e.ms[0] >= 40 && e.ms[0] <= 60).toBe(true);
        expect(scale.has(e.ms[0] % 12)).toBe(true);
      });
      // the chords stay under it; no other lead line sounds
      expect(Math.min(count(B, b)[1], count(B, b)[2])).toBeGreaterThan(0);
      expect(lead(B.inBar(b)).length).toBe(0);
    }
    expect(B.inBar(4, 'bass').map(e => e.ms[0])).not.toEqual(plain.inBar(4, 'bass').map(e => e.ms[0]));
    // the player's bars have the bass's own line
    expect(B.inBar(1, 'bass').map(e => e.ms[0])).toEqual(plain.inBar(1, 'bass').map(e => e.ms[0]));
    // the drums: only the drummer in the band's bars, playing more than the groove
    const D = play(jam('blues', { band: 'trade', tlen: '4', answer: 'drums' }), 8);
    for (let b = 4; b < 8; b++) {
      expect(count(D, b).slice(0, 3)).toEqual([0, 0, 0]);
      expect(count(D, b)[3]).toBeGreaterThan(count(D, 1)[3]);
      expect(D.ringingInto(b, ['bass', 'guitar', 'keys'])).toEqual([]);
    }
    expect(Math.min(...count(D, 1))).toBeGreaterThan(0);
  });
  it('solos in turn: you, the keys, the bass, a drums break, a chorus each, and round again', () => {
    const r = play(jam('mixo', { band: 'solos', order: ['you', 'keys', 'bass', 'drums'] }), 32),
      plain = play(jam('mixo'), 4);
    for (let b = 0; b < 32; b++) {
      const who = ['you', 'keys', 'bass', 'drums'][Math.floor(b / 4) % 4],
        c = count(r, b);
      // a keys lead line in the keys' chorus only
      expect(lead(r.inBar(b)).length > 0).toBe(who === 'keys');
      if (who === 'you') expect(c).toEqual(count(plain, b % 4));
      if (who === 'bass') {
        r.inBar(b, 'bass').forEach(e => expect(e.ms[0] >= 40 && e.ms[0] <= 60).toBe(true));
        expect(Math.min(c[0], c[1], c[2], c[3])).toBeGreaterThan(0);
      }
      if (who === 'drums') {
        expect(c.slice(0, 3)).toEqual([0, 0, 0]);
        expect(c[3]).toBeGreaterThan(count(plain, b % 4)[3]);
      }
    }
    // the second round is the first again, bar for bar
    for (let b = 0; b < 16; b++) expect(count(r, b + 16)).toEqual(count(r, b));
    // with a number of choruses it ends after them, wherever the order has got to
    const three = play(jam('mixo', { band: 'solos', order: ['you', 'guitar'], choruses: 3 }), 100);
    expect([three.ended, three.bars]).toEqual([true, 13]);
    expect(three.inBar(5, 'guitar').some(e => e.ms.length === 1)).toBe(true);
    expect(three.inBar(9, 'guitar').some(e => e.ms.length === 1)).toBe(false);
  });
  it('each member In or Out for the jam: Out is silent throughout, In plays through stop time, and the saved band is as it was', () => {
    const m = (over: Record<string, string>): Partial<AppState['jam']> => ({ members: { ...DEF.jam.members, ...over } }),
      total = (r: ReturnType<typeof play>, k: Ev['kind']): number => r.evs.filter(e => e.kind === k).length,
      base = play(jam('dorian'), 8);
    const noDrums = play(jam('dorian', m({ drums: 'out' })), 8);
    expect([total(noDrums, 'drum'), total(noDrums, 'bass'), total(noDrums, 'guitar'), total(noDrums, 'keys')]).toEqual([
      0,
      total(base, 'bass'),
      total(base, 'guitar'),
      total(base, 'keys')
    ]);
    const noBass = play(jam('dorian', m({ bass: 'out', keys: 'out' })), 8);
    expect([total(noBass, 'drum'), total(noBass, 'bass'), total(noBass, 'guitar'), total(noBass, 'keys')]).toEqual([
      total(base, 'drum'),
      0,
      total(base, 'guitar'),
      0
    ]);
    // the role takes the guitar out; In puts it back
    const back = play(jam('dorian', { role: 'rhythm', ...m({ guitar: 'in' }) }), 8);
    expect(total(back, 'guitar')).toBe(total(base, 'guitar'));
    // stop time with the drums In: the groove plays on under the hits
    const stop = play(jam('blues', { band: 'stop', ...m({ drums: 'in' }) }), 4),
      plainStop = play(jam('blues', { band: 'stop' }), 4);
    expect(count(stop, 1)[3]).toBeGreaterThan(count(plainStop, 1)[3]);
    expect(count(stop, 1).slice(0, 3)).toEqual([1, 1, 1]);
    // an ending without the member that is out
    const end = play(jam('mixo', { choruses: 1, ...m({ keys: 'out', drums: 'out' }) }), 20);
    expect(
      end
        .inBar(4)
        .map(e => e.id)
        .sort()
    ).toEqual(['bass', 'guitar']);
    // the lead line In: a band member solos in every bar
    const leadIn = play(jam('blues', m({ lead: 'in' })), 4);
    for (let b = 0; b < 4; b++) expect(lead(leadIn.inBar(b)).length).toBeGreaterThan(0);
    // and Out: no answers when trading
    const leadOut = play(jam('blues', { band: 'trade', tlen: '2', ...m({ lead: 'out' }) }), 8);
    expect(lead(leadOut.evs).length).toBe(0);
    expect(noBass.S.prog.parts).toEqual(clone(DEF).prog.parts);
    expect(noBass.S.prog.bass).toBe(DEF.prog.bass);
    expect(noDrums.S.prog.mix).toEqual(clone(DEF).prog.mix);
  });
});
