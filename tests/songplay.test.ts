// Playing a whole song from the Song map: which bar the band is in, what each member sounds in it, and how the loop,
// "go next", "stay", the practise options, the count-in and the ending come out bar by bar.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPlayer, type Host, type AudioLike } from '../src/play';
import * as PG from '../src/prog';
import * as SM from '../src/songmap';
import * as SG from '../src/songs';
import { T } from '../src/theory';
import { clone, DEF, type AppState, type ProgItem } from '../src/state';
import { GROOVES } from '../src/data';
import type { TransportConfig } from '../src/audio';

type Ev = { kind: 'bass' | 'guitar' | 'keys' | 'drum' | 'click'; id: string; ms: number[]; t: number; dur: number; vel: number };
const it4 = (semi: number, q = 'maj', b = 4): ProgItem => ({ semi, iv: T.DEFAULT_IV[semi], q, b });
const tuningOf = (S: AppState) => {
  const k = S.inst === 'keys' ? 'guitar' : S.inst;
  return T.TUNINGS[k].find(t => t.id === (S.tun as Record<string, string>)[S.inst]) || T.TUNINGS[k][0];
};
const ctx = (S: AppState): PG.ProgCtx => ({ prog: S.prog, inst: S.inst, tuning: tuningOf(S), guitarTuning: S.tun.guitar, frets: S.frets });
/** The settings on the Song map, with a session of four chords, a bar each, at 120. */
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = clone(DEF);
  Object.assign(S, { view: 'songmap' }, over);
  Object.assign(S.prog, { key: 'A', mode: 'aeolian', tempo: 120, items: [it4(0, 'min'), it4(8), it4(3), it4(10)], sel: 0 }, prog);
  return S;
};
/** A song with the given sections: [kind, bars, times]; no count-in unless asked. */
function song(secs: [string, number, number][], count = 0): SG.Song {
  const s = SG.newSong('Test');
  s.sections = [];
  secs.forEach(([kind, bars, times]) => {
    const i = SG.addSection(s, kind);
    s.sections[i].map = { ...SM.newSecMap(kind), bars, times };
  });
  s.map.count = count;
  return s;
}
/** Play a song with a stand-in sound engine, running the transport as the engine runs it. What sounds is written down
 *  with its time; `bars` is what the page was told at the start of each bar; `during` is called before each bar. */
function play(
  S: AppState,
  s: SG.Song,
  o: {
    from?: number;
    max?: number;
    ok?: boolean;
    during?: (bar: number, P: ReturnType<typeof createPlayer>) => void;
    prog?: boolean;
    setup?: (P: ReturnType<typeof createPlayer>) => void;
  } = {}
) {
  const evs: Ev[] = [],
    log: string[] = [],
    A = {
      t: 10,
      cfg: null as TransportConfig | null,
      init: () => o.ok !== false,
      now: () => A.t,
      stop: () => {},
      play: (ms: number[], part: string, x: { t: number; dur: number; vel: number }) => {
        evs.push({ kind: part as 'guitar', id: part, ms: ms.slice(), t: x.t, dur: x.dur, vel: x.vel });
      },
      pluck: (m: number, t: number, vel: number, _s: boolean, dur: number) => {
        evs.push({ kind: 'bass', id: 'bass', ms: [m], t, dur, vel });
      },
      hit: (id: string, t: number, vel: number, bus?: string) => {
        evs.push({ kind: bus === 'drums' ? 'drum' : 'click', id, ms: [], t, dur: 0, vel });
      },
      withBus: (_b: string, f: () => void) => f(),
      warm: () => {},
      setTempo: () => {},
      setLevel: () => {},
      setSound: () => {},
      start: (cfg: TransportConfig) => {
        A.cfg = cfg;
      }
    };
  let heads = 0;
  const H: Host = {
    state: () => S,
    ctx: () => ctx(S),
    runNotes: () => [],
    runKind: () => null,
    render: () => log.push('render'),
    renderStage: () => log.push('stage'),
    paintProg: () => log.push('paint'),
    toast: m => log.push('toast:' + m),
    setNow: ci => log.push('now:' + ci),
    live: on => log.push('live:' + on),
    meters: () => {},
    rhythmHead: () => {},
    grooveHead: () => {},
    beat: () => {},
    song: () => s,
    grooves: () => [],
    songHead: () => {
      heads++;
    }
  };
  const P = createPlayer(A as unknown as AudioLike, H);
  if (o.setup) o.setup(P);
  if (o.prog) P.playProg();
  else P.playSong(o.from);
  const bars: string[] = [],
    starts: number[] = [],
    tempos: number[] = [],
    spbs: number[] = [],
    chords: string[] = [],
    nm = (): string[] => SM.names(s);
  let ended = false;
  if (A.cfg) {
    const cfg = A.cfg;
    let i = 0;
    for (let n = 0; n < (o.max || 4000) && !ended; n++) {
      if (i === 0 && o.during) o.during(starts.length, P);
      const step = 60 / cfg.tempo() / cfg.stepsPerBeat(),
        t = A.t + 0.1;
      if (i === 0) {
        starts.push(t);
        spbs.push(cfg.stepsPerBeat());
      }
      cfg.onStep(i, t);
      tempos.push(cfg.tempo());
      A.t += step;
      vi.advanceTimersByTime(step * 1000);
      cfg.onVisual!(i);
      const sn = P.now.song;
      if (i === 0 && sn)
        bars.push(
          sn.phase === 'count' ? 'c' : sn.phase === 'end' ? 'end' : `${nm()[sn.si]}:${sn.rep + 1}:${sn.bar + 1}${sn.tag ? 't' : ''}`
        );
      if (sn && sn.phase === 'form' && i % cfg.stepsPerBeat() === 0) {
        const c = sn.ci >= 0 ? SM.chordName(sn.key, sn.items[sn.ci]) : '-';
        if (i === 0) chords.push(c);
        else if (!chords[chords.length - 1].endsWith(c)) chords[chords.length - 1] += ' ' + c;
      }
      i++;
      if (i >= cfg.length!()) {
        if (cfg.loop!()) i = 0;
        else {
          cfg.onEnd!();
          ended = true;
        }
      }
    }
    starts.push(A.t + 0.1);
  }
  /** what starts in bar b (from 0, counted from the first bar handed out, count-in included) */
  const inBar = (b: number, kind?: Ev['kind']): Ev[] =>
    evs.filter(e => (!kind || e.kind === kind) && e.t >= starts[b] - 1e-6 && e.t < starts[b + 1] - 1e-6);
  const count = (b: number): number[] => (['drum', 'bass', 'guitar', 'keys'] as const).map(k => inBar(b, k).length);
  return { P, evs, bars, starts, tempos, spbs, chords, ended, inBar, count, log, heads: () => heads };
}
const barsOf = (name: string, n: number, time = 1): string[] => Array.from({ length: n }, (_x, i) => `${name}:${time}:${i + 1}`);
const loud = (es: Ev[]): number => es.reduce((a, e) => a + e.vel, 0) / Math.max(1, es.length);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('playing a song from the Song map', () => {
  it('the whole form, bar by bar, with repeats, then the last chord, and it stops by itself', () => {
    const s = song([
      ['intro', 2, 1],
      ['verse', 4, 2],
      ['chorus', 3, 1]
    ]);
    const r = play(state(), s);
    expect(r.bars).toEqual([...barsOf('Intro', 2), ...barsOf('Verse 1', 4), ...barsOf('Verse 1', 4, 2), ...barsOf('Chorus', 3), 'end']);
    expect(r.ended).toBe(true);
    expect(r.P.now.playing).toBeNull();
    expect(r.P.now.song).toBeNull();
    expect(r.log).toContain('live:true');
    expect(r.log[r.log.length - 1]).toBe('render');
    // the page is told of every beat
    expect(r.heads()).toBeGreaterThanOrEqual(13 * 4);
    // (and never through the session's own chord marker, which counts the session's chords)
    expect(r.log.some(l => l.startsWith('now:'))).toBe(false);
  });
  it('the chords follow each section’s own progression, which goes round inside the section', () => {
    const s = song([
      ['verse', 6, 1],
      ['chorus', 2, 1],
      ['bridge', 2, 1]
    ]);
    const S = state();
    SM.startFrom(s, 1, [it4(5, 'min', 2), it4(7, '7', 2)]);
    SM.unlink(s, 2, { key: 'A', mode: 'aeolian', tempo: 120, items: S.prog.items });
    SM.startFrom(s, 2, [it4(3, 'maj', 8)]);
    const r = play(S, s);
    expect(r.chords).toEqual(['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm E7', 'Dm E7', 'C', 'C']);
    // the bass plays the root of the chord under it: D then E in the chorus, C in the bridge
    expect(r.inBar(6, 'bass')[0].ms[0] % 12).toBe(2);
    expect(r.inBar(6, 'bass').some(e => e.ms[0] % 12 === 4)).toBe(true);
    expect(r.inBar(8, 'bass')[0].ms[0] % 12).toBe(0);
    // a section with no chords is the drums alone
    SM.startFrom(s, 1, []);
    const q = play(S, s, { from: 1, max: 40 });
    expect(q.count(0).slice(1)).toEqual([0, 0, 0]);
    expect(q.count(0)[0]).toBeGreaterThan(0);
  });
  it('everyone In at intensity 3 over the session’s chords sounds exactly what Rehearsal sounds', () => {
    const S = state(),
      s = song([['verse', 4, 1]]),
      a = play(S, s),
      S2 = state({ view: 'progressions' });
    S2.prog.loop = false;
    const b = play(S2, s, { prog: true });
    const flat = (r: ReturnType<typeof play>): string[] =>
      r.evs
        .filter(e => e.t < r.starts[0] + 8 - 1e-6)
        .map(e => [e.kind, e.id, e.ms.join('.'), (e.t - r.starts[0]).toFixed(4), e.dur.toFixed(4), e.vel.toFixed(3)].join('|'))
        .sort();
    expect(flat(a).length).toBeGreaterThan(40);
    expect(flat(a)).toEqual(flat(b));
  });
  it('who plays: Out is silent, Light is thinner and quieter, Full is busier and louder', () => {
    const s = song([
      ['verse', 2, 1],
      ['chorus', 2, 1],
      ['bridge', 2, 1],
      ['outro', 2, 1]
    ]);
    ['drums', 'bass', 'keys', 'guitar'].forEach(m => {
      SM.setMix(s, 1, m, 0);
      SM.setMix(s, 2, m, 1);
      SM.setMix(s, 3, m, 3);
    });
    const r = play(state(), s),
      inn = r.count(0),
      out = r.count(2),
      light = r.count(4),
      full = r.count(6);
    expect(out).toEqual([0, 0, 0, 0]);
    inn.forEach(n => expect(n).toBeGreaterThan(0));
    [0, 2].forEach(k => expect(light[k]).toBeLessThan(inn[k]));
    [1, 3].forEach(k => expect(light[k]).toBeLessThanOrEqual(inn[k]));
    light.forEach(n => expect(n).toBeGreaterThan(0));
    [0, 2, 3].forEach(k => expect(full[k]).toBeGreaterThan(inn[k]));
    (['drum', 'bass', 'guitar', 'keys'] as const).forEach(k => {
      expect(loud(r.inBar(4, k))).toBeLessThan(loud(r.inBar(0, k)));
      const top = (b: number): number => Math.max(...r.inBar(b, k).map(e => e.vel));
      expect(top(6)).toBeGreaterThan(top(0));
    });
    // nothing sounds in a bar its member is out of, right through the song
    expect(r.evs.filter(e => e.t >= r.starts[2] - 1e-6 && e.t < r.starts[4] - 1e-6 && e.kind !== 'click').length).toBe(0);
  });
  it('one member out at a time: only that member is missing', () => {
    const s = song([
      ['verse', 1, 1],
      ['chorus', 1, 1],
      ['bridge', 1, 1],
      ['outro', 1, 1],
      ['intro', 1, 1]
    ]);
    ['drums', 'bass', 'guitar', 'keys'].forEach((m, i) => SM.setMix(s, i + 1, m, 0));
    const r = play(state(), s),
      all = r.count(0);
    [1, 2, 3, 4].forEach(b => {
      const c = r.count(b);
      c.forEach((n, k) => (k === b - 1 ? expect(n).toBe(0) : expect(n).toBeGreaterThan(0)));
    });
    all.forEach(n => expect(n).toBeGreaterThan(0));
  });
  it('intensity: the same band louder as it goes up, bar by bar', () => {
    const s = song([
      ['verse', 1, 1],
      ['chorus', 1, 1],
      ['bridge', 1, 1],
      ['outro', 1, 1],
      ['intro', 1, 1]
    ]);
    [1, 2, 3, 4, 5].forEach((l, i) => SM.setLevel(s, i, l));
    const S = state({}, { items: [it4(0, 'min')] }),
      r = play(S, s),
      v = [0, 1, 2, 3, 4].map(b => loud(r.inBar(b).filter(e => e.kind !== 'click')));
    for (let i = 1; i < 5; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
    // the notes are the same ones: only how loud they are changes
    expect(r.count(0)).toEqual(r.count(4));
  });
  it('the lead line: a member of the band plays single notes over the chords when it is in, none when it is out', () => {
    const s = song([
      ['verse', 2, 1],
      ['chorus', 2, 1]
    ]);
    SM.setMix(s, 1, 'lead', 2);
    SM.setMix(s, 1, 'keys', 0);
    const r = play(state(), s),
      lead = (b: number): Ev[] => r.inBar(b, 'keys').filter(e => e.ms.length === 1);
    expect(lead(0).length + lead(1).length).toBe(0);
    expect(lead(2).length).toBeGreaterThan(3);
    // the player on the keys hears the guitar take it
    const k = play(state({ inst: 'keys' }), s);
    expect(k.inBar(2, 'keys').length).toBe(0);
    expect(k.inBar(2, 'guitar').some(e => e.ms.length === 1)).toBe(true);
  });
  it('the band’s part for the player’s own instrument can be muted, and nothing else changes', () => {
    const s = song([['verse', 2, 1]]),
      S = state({ inst: 'bass' });
    S.sm.mine = true;
    const r = play(S, s),
      full = play(state({ inst: 'bass' }), s);
    expect(r.count(0)[1]).toBe(0);
    expect(r.count(0)[0]).toBe(full.count(0)[0]);
    expect(r.count(0)[2]).toBe(full.count(0)[2]);
    const G = state();
    G.sm.mine = true;
    expect(play(G, s).count(0)).toEqual([full.count(0)[0], full.count(0)[1], 0, full.count(0)[3]]);
  });
  it('guitar and keys play chords and the bass plays, whatever the Band pages have them doing', () => {
    const S = state();
    S.prog.parts.guitar.role = 'off';
    S.prog.parts.keys.role = 'run';
    S.prog.bass = 'off';
    const r = play(S, song([['verse', 1, 1]]));
    r.count(0).forEach(n => expect(n).toBeGreaterThan(0));
    expect(r.inBar(0, 'keys').every(e => e.ms.length > 1)).toBe(true);
    // and the Band pages are as they were
    expect([S.prog.parts.guitar.role, S.prog.parts.keys.role, S.prog.bass]).toEqual(['off', 'run', 'off']);
  });
  it('a section’s feel is the groove it names; the clock runs on it for that section only', () => {
    const s = song([
      ['verse', 1, 1],
      ['chorus', 2, 1],
      ['outro', 1, 1]
    ]);
    SM.setFeel(s, 1, 'Blues shuffle');
    const r = play(state(), s);
    expect(r.spbs.slice(0, 4)).toEqual([4, 3, 3, 4]);
    const shuffle = GROOVES.find(g => g.name === 'Blues shuffle')!;
    expect(new Set(r.inBar(1, 'drum').map(e => e.id))).toEqual(
      new Set(Object.keys(shuffle.tracks).filter(k => shuffle.tracks[k].some(Boolean)))
    );
    // every bar is four beats long at the tempo, whatever the grid
    for (let b = 0; b < 4; b++) expect(r.starts[b + 1] - r.starts[b]).toBeCloseTo(2, 5);
    // a groove that is gone plays the session's
    SM.setFeel(s, 1, 'No such groove');
    expect(play(state(), s).spbs.slice(0, 4)).toEqual([4, 4, 4, 4]);
  });
});

describe('starting, counting in and ending', () => {
  it('the count-in: clicks only, the first of each bar marked, then the first bar of the song', () => {
    const s = song(
      [
        ['verse', 2, 1],
        ['chorus', 2, 1]
      ],
      2
    );
    const r = play(state(), s);
    expect(r.bars.slice(0, 3)).toEqual(['c', 'c', 'Verse 1:1:1']);
    [0, 1].forEach(b => {
      expect(r.inBar(b).map(e => e.kind + ':' + e.id)).toEqual(['click:clave', 'click:rim', 'click:rim', 'click:rim']);
    });
    expect(r.inBar(2, 'click').length).toBe(0);
  });
  it('from a section: its first bar, after the count-in', () => {
    const s = song(
      [
        ['verse', 2, 1],
        ['chorus', 2, 1],
        ['outro', 1, 1]
      ],
      1
    );
    expect(play(state(), s, { from: 1 }).bars).toEqual(['c', ...barsOf('Chorus', 2), 'Outro:1:1', 'end']);
    // asked again while it plays, it starts again from there
    const r = play(state(), s, { from: 2 });
    expect(r.bars).toEqual(['c', 'Outro:1:1', 'end']);
  });
  it('the last chord: everybody who is in lands on beat 1 of the home chord and lets it ring', () => {
    const s = song([['verse', 3, 1]]),
      r = play(state(), s),
      end = r.inBar(3);
    expect(r.bars[3]).toBe('end');
    expect(end.map(e => e.kind).sort()).toEqual(['bass', 'drum', 'drum', 'guitar', 'keys']);
    end.forEach(e => expect(e.t).toBeCloseTo(r.starts[3], 6));
    expect(end.find(e => e.kind === 'bass')!.ms[0] % 12).toBe(9);
    expect(end.find(e => e.kind === 'bass')!.dur).toBeCloseTo(3.5 * 0.5, 5);
    // a member that is out of the last section does not play the last chord
    SM.setMix(s, 0, 'guitar', 0);
    SM.setMix(s, 0, 'drums', 0);
    expect(
      play(state(), s)
        .inBar(3)
        .map(e => e.kind)
        .sort()
    ).toEqual(['bass', 'keys']);
  });
  it('a held ending rings for two bars; slowing down takes the tempo down through the last two bars only', () => {
    const s = song([['verse', 4, 1]]);
    SM.setEnding(s, 'hold');
    const h = play(state(), s);
    expect(h.starts[5] - h.starts[4]).toBeCloseTo(4, 5);
    expect(h.inBar(4, 'bass')[0].dur).toBeCloseTo(7.5 * 0.5, 5);
    SM.setEnding(s, 'rit');
    const r = play(state(), s);
    expect(r.tempos.slice(0, 32).every(t => t === 120)).toBe(true);
    for (let i = 33; i < 64; i++) expect(r.tempos[i]).toBeLessThan(r.tempos[i - 1]);
    expect(r.tempos[63]).toBeCloseTo(80, 5);
    expect(r.starts[3] - r.starts[2]).toBeGreaterThan(r.starts[1] - r.starts[0]);
    expect(r.ended).toBe(true);
  });
  it('a tag: the last bars twice more, then the last chord', () => {
    const s = song([['verse', 4, 1]]);
    SM.setEnding(s, 'tag2');
    const r = play(state(), s);
    expect(r.bars).toEqual([...barsOf('Verse 1', 4), 'Verse 1:1:3t', 'Verse 1:1:4t', 'Verse 1:1:3t', 'Verse 1:1:4t', 'end']);
    expect(r.chords.slice(4)).toEqual(['C', 'G', 'C', 'G']);
  });
  it('Play again stops it; with no sound it says so; starting a song stops the progression', () => {
    const s = song([['verse', 4, 1]]),
      r = play(state(), s, { max: 20 });
    expect(r.P.now.playing).toBe('song');
    r.P.playSong();
    expect(r.P.now.playing).toBeNull();
    expect(r.P.now.song).toBeNull();
    const q = play(state(), s, { ok: false });
    expect(q.log).toContain('toast:Audio is not available in this browser');
    expect(q.P.now.playing).toBeNull();
    const p = play(state({ view: 'progressions' }), s, { prog: true, max: 8 });
    expect(p.P.now.playing).toBe('prog');
    p.P.playSong(0);
    expect(p.P.now.playing).toBe('song');
    p.P.playProg();
    expect(p.P.now.playing).toBe('prog');
    expect(p.P.now.song).toBeNull();
  });
});

describe('steering the band while it plays', () => {
  const s4 = (): SG.Song =>
    song([
      ['intro', 2, 1],
      ['verse', 4, 1],
      ['chorus', 2, 2],
      ['outro', 2, 1]
    ]);
  const whole = [
    ...barsOf('Intro', 2),
    ...barsOf('Verse 1', 4),
    ...barsOf('Chorus', 2),
    ...barsOf('Chorus', 2, 2),
    ...barsOf('Outro', 2),
    'end'
  ];
  it('a loop set before Play starts at its first section and goes round; switched off, the song runs out', () => {
    const s = s4(),
      round = [...barsOf('Verse 1', 4), ...barsOf('Chorus', 2), ...barsOf('Chorus', 2, 2)];
    const r = play(state(), s, {
      setup: P => (P.steer.loop = { from: s.sections[1].id, to: s.sections[2].id, count: false }),
      during: (bar, P) => {
        if (bar === 12) P.steer.loop = null;
      }
    });
    expect(r.bars).toEqual([...round, ...round, ...barsOf('Outro', 2), 'end']);
  });
  it('a loop: the range comes round, with a bar counted in each time when asked', () => {
    const s = s4();
    const round = [...barsOf('Verse 1', 4), ...barsOf('Chorus', 2), ...barsOf('Chorus', 2, 2)];
    const r = play(state(), s, {
      from: 1,
      max: 16 * 26,
      during: (bar, P) => {
        if (bar === 0) P.steer.loop = { from: s.sections[1].id, to: s.sections[2].id, count: false };
        if (bar === 15) P.steer.loop!.count = true;
      }
    });
    expect(r.bars).toEqual([...round, ...round, 'c', ...round, 'c']);
    // the counted bar is clicks alone
    expect(r.inBar(16).every(e => e.kind === 'click')).toBe(true);
    expect(r.inBar(16).length).toBe(4);
  });
  it('go next on the next bar line, and at the end of the section', () => {
    const s = s4();
    const a = play(state(), s, {
      during: (bar, P) => {
        if (bar === 2) P.steer.next = { id: s.sections[3].id, when: 'bar' };
      }
    });
    expect(a.bars).toEqual([...barsOf('Intro', 2), 'Verse 1:1:1', ...barsOf('Outro', 2), 'end']);
    expect(a.P.steer.next).toBeNull();
    const b = play(state(), s, {
      during: (bar, P) => {
        if (bar === 3) P.steer.next = { id: s.sections[3].id, when: 'end' };
      }
    });
    expect(b.bars).toEqual([...barsOf('Intro', 2), ...barsOf('Verse 1', 4), ...barsOf('Outro', 2), 'end']);
    // the chords are those of the section jumped to, from its first bar
    expect(a.chords.slice(3, 5)).toEqual(['Am', 'F']);
  });
  it('stay, and a section so many times', () => {
    const s = s4();
    const a = play(state(), s, {
      from: 3,
      during: (bar, P) => {
        if (bar === 0) P.steer.stay = true;
        if (bar === 5) P.steer.stay = false;
      }
    });
    expect(a.bars).toEqual([...barsOf('Outro', 2), ...barsOf('Outro', 2), ...barsOf('Outro', 2), 'end']);
    const b = play(state(), s, {
      from: 3,
      during: (bar, P) => {
        if (bar === 0) {
          P.steer.stay = false;
          P.steer.drill = { id: s.sections[3].id, times: 3 };
        }
      }
    });
    expect(b.bars).toEqual([...barsOf('Outro', 2), ...barsOf('Outro', 2), ...barsOf('Outro', 2), 'end']);
    expect(play(state(), s).bars).toEqual(whole);
  });
  it('speed: the whole band slower, by the share chosen', () => {
    const s = song([['verse', 2, 1]]);
    for (const v of SM.MAP_SPEEDS) {
      const S = state();
      S.sm.speed = v;
      const r = play(S, s);
      expect(r.tempos[0]).toBeCloseTo(120 * v, 6);
      expect(r.starts[1] - r.starts[0]).toBeCloseTo(2 / v, 5);
    }
    // the song's own tempo is the one that counts
    const t = song([['verse', 2, 1]]);
    SM.setTempo(t, 90);
    expect(play(state(), t).tempos[0]).toBe(90);
  });
  it('changes made while it plays count from the next bar: a level, a chord, the key', () => {
    const s = song([['verse', 8, 1]]),
      S = state();
    const sess = { key: 'A', mode: 'aeolian', tempo: 120, items: S.prog.items };
    const r = play(S, s, {
      during: bar => {
        if (bar === 2) SM.setMix(s, 0, 'drums', 0);
        if (bar === 4) SM.setChord(s, 0, 0, 5, 'min', sess);
        if (bar === 6) SM.setKey(s, 'D', 'aeolian');
      }
    });
    expect(r.count(1)[0]).toBeGreaterThan(0);
    expect(r.count(2)[0]).toBe(0);
    expect(r.chords).toEqual(['Am', 'F', 'C', 'G', 'Dm', 'F', 'F', 'C']);
  });
});
