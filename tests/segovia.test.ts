// Segovia's 24 scale fingerings as data: every one is a real scale on the neck, fingered note by note, up and down.
import { describe, it, expect } from 'vitest';
import { segoviaRun, runCells, runFingers, type FingeredNote } from '../src/segovia';

const OPEN = [40, 45, 50, 55, 59, 64]; // standard tuning, low E first
const midi = (r: FingeredNote[]) => r.map(([s, f]) => OPEN[s] + f);
const pcs = (r: FingeredNote[], root: number) => [...new Set(midi(r).map(m => (((m - root) % 12) + 12) % 12))].sort((a, b) => a - b);
const MAJOR = [0, 2, 4, 5, 7, 9, 11],
  MELODIC = [0, 2, 3, 5, 7, 9, 11],
  NATURAL = [0, 2, 3, 5, 7, 8, 10];
const each = (f: (pc: number, kind: 'major' | 'minor') => void) => {
  for (let pc = 0; pc < 12; pc++) (['major', 'minor'] as const).forEach(k => f(pc, k));
};

describe('Segovia fingerings', () => {
  it('each is the right scale on the right key note: two or three octaves up, and back down to where it began', () => {
    each((pc, kind) => {
      const r = segoviaRun(pc, kind),
        up = midi(r.up),
        down = midi(r.down);
      expect(up[0] % 12).toBe(pc);
      expect(up[up.length - 1] - up[0]).toBe(12 * r.oct);
      expect([2, 3]).toContain(r.oct);
      expect(down[0]).toBe(up[up.length - 1]); // the top note is shared
      expect(down[down.length - 1]).toBe(up[0]);
      up.slice(1).forEach((m, i) => expect([1, 2]).toContain(m - up[i]));
      down.slice(1).forEach((m, i) => expect([1, 2]).toContain(down[i] - m));
      expect(pcs(r.up, up[0])).toEqual(kind === 'major' ? MAJOR : MELODIC);
      expect(pcs(r.down, up[0])).toEqual(kind === 'major' ? MAJOR : NATURAL); // minor scales come down natural
    });
  });
  it('every note has a finger: 1 to 4, or 0 on an open string, and nothing is off the neck', () => {
    each((pc, kind) => {
      const r = segoviaRun(pc, kind);
      [...r.up, ...r.down].forEach(([s, f, k]) => {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(5);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(19);
        if (f === 0) expect(k).toBe(0);
        else expect([1, 2, 3, 4]).toContain(k);
      });
      // a finger cannot be further from the index than the frets allow, between neighbours on one string
      [r.up, r.down].forEach(run =>
        run.slice(1).forEach(([s, f, k], i) => {
          const [ps, pf, pk] = run[i];
          if (s !== ps || !k || !pk) return;
          // same hand position: the finger moves the same way as the fret; otherwise it is a shift, where the finger starts over
          if (Math.sign(f - pf) === Math.sign(k - pk)) expect(Math.abs(f - pf)).toBeLessThanOrEqual(Math.abs(k - pk) + 1);
        })
      );
      expect(runCells(r.up)).toHaveLength(r.up.length);
      expect(runFingers(r.up).size).toBe(r.up.length); // no place is used twice on the way up
      expect(runFingers(r.down).size).toBe(r.down.length);
    });
  });
  it('most come down by another route than they went up', () => {
    let same = 0,
      differ = 0;
    each((pc, kind) => (segoviaRun(pc, kind).same ? same++ : differ++));
    expect([same, differ]).toEqual([5, 19]);
    // every minor differs (the notes themselves change); C major is one that mirrors
    for (let pc = 0; pc < 12; pc++) expect(segoviaRun(pc, 'minor').same).toBe(false);
    expect(segoviaRun(0, 'major').same).toBe(true);
    expect(segoviaRun(7, 'major').same).toBe(false); // G major has its own way down
  });
  it('known landmarks: C major from the 5th string with the second finger, A minor to the 17th fret', () => {
    const c = segoviaRun(0, 'major');
    expect(c.up.slice(0, 5)).toEqual([
      [1, 3, 2],
      [1, 5, 4],
      [2, 2, 1],
      [2, 3, 2],
      [2, 5, 4]
    ]);
    expect(c.oct).toBe(2);
    const a = segoviaRun(9, 'minor');
    expect(a.oct).toBe(3);
    expect(a.up[0]).toEqual([0, 5, 1]);
    expect(a.up[a.up.length - 1].slice(0, 2)).toEqual([5, 17]);
    expect(a.down[1].slice(0, 2)).toEqual([5, 15]); // G natural on the way down
  });
});

// The fingerings on the Scales page: positions, finger labels, note names and the order a run plays.
import * as SH from '../src/shapes';
import * as STG from '../src/stage';
import { clone, DEF, type AppState } from '../src/state';
import type { NowPlaying } from '../src/play';

const state = (over: Partial<AppState> = {}): AppState =>
  Object.assign(
    clone(DEF),
    { inst: 'guitar', view: 'scales', ssys: 'segovia', scale: 'ionian', root: 'G', spos: '0', lab: 'fing', frets: 19 },
    over
  );
const idle = (over: Partial<NowPlaying> = {}): NowPlaying => ({
  playing: null,
  idx: -1,
  step: -1,
  lead: null,
  chord: null,
  run: null,
  plan: [],
  ...over
});
const neck = (S: AppState, now = idle()) =>
  STG.stage(S, now) as unknown as { inst: string; dots: Map<string, { st: string; lab: string; now?: boolean }> };

describe('Segovia fingerings on the Scales page', () => {
  it('major and minor scales get his fingering, one position each way; a scale that mirrors gets one', () => {
    expect(SH.scalePosList(state()).map(p => p.short)).toEqual(['Going up', 'Coming down']);
    expect(SH.scalePosList(state({ root: 'C' })).map(p => p.short)).toEqual(['Up & down']);
    for (const scale of ['melmin', 'aeolian']) {
      const pl = SH.scalePosList(state({ scale, root: 'A' }));
      expect(pl.map(p => p.name)).toEqual(['Going up · melodic minor', 'Coming down · natural minor']);
      expect(pl[0].cells).toEqual(runCells(segoviaRun(9, 'minor').up));
      expect(pl[1].cells).toEqual(runCells(segoviaRun(9, 'minor').down));
    }
  });
  it('other scales, other tunings and a neck too short fall back to fingerings in his style', () => {
    expect(SH.segoviaOwn(state({ scale: 'dorian' }))).toBeNull();
    expect(SH.segoviaOwn(state({ tun: { guitar: 'dadgad', bass: 'std4' } }))).toBeNull();
    expect(SH.segoviaOwn(state({ root: 'A', scale: 'aeolian', frets: 15 }))).toBeNull(); // needs the 17th fret
    expect(SH.segoviaOwn(state({ inst: 'bass' }))).toBeNull();
    const pl = SH.scalePosList(state({ scale: 'dorian' }));
    expect(pl.length).toBeGreaterThan(0);
    expect(pl.every(p => !p.run && /octaves from/.test(p.name as string))).toBe(true);
    expect(STG.stage(state({ scale: 'dorian' }), idle()).head.sub).toContain('in Segovia’s style');
  });
  it('the dots carry his fingers, and each direction its own', () => {
    for (const [root, pc] of [
      ['G', 7],
      ['E', 4],
      ['Bb', 10]
    ] as const) {
      const run = segoviaRun(pc, 'major');
      (['up', 'down'] as const).forEach((dir, i) => {
        const dots = neck(state({ root, spos: String(i) })).dots;
        run[dir].forEach(([s, f, k]) => expect(dots.get(s + ':' + f)).toMatchObject({ st: 'on', lab: k ? String(k) : 'o' }));
      });
    }
    expect(STG.stage(state(), idle()).head.sub).toContain('Segovia’s fingering · going up');
  });
  it('the minor names its notes both ways: raised 6th and 7th going up, natural coming down', () => {
    const up = neck(state({ scale: 'aeolian', root: 'A', lab: 'note' })).dots,
      down = neck(state({ scale: 'melmin', root: 'A', spos: '1', lab: 'note' })).dots;
    expect(up.get('1:9')!.lab).toBe('F♯'); // 5th string, 9th fret
    expect(up.get('1:11')!.lab).toBe('G♯');
    expect(down.get('5:15')!.lab).toBe('G'); // 1st string, 15th fret
    expect(down.get('5:13')!.lab).toBe('F');
    expect([...up.values()].filter(d => d.st === 'on')).toHaveLength(22);
    expect([...down.values()].filter(d => d.st === 'on')).toHaveLength(22);
  });
  it('a run goes up his way and comes down his way', () => {
    const run = segoviaRun(7, 'major'),
      keys = (r: FingeredNote[]) => r.map(([s, f]) => s + ':' + f),
      seq = (over: Partial<AppState>, once?: boolean) => SH.runNotes(state(over), 'scale', once).map(x => x.key);
    expect(seq({ rpat: 'up' })).toEqual(keys(run.up));
    expect(seq({ rpat: 'down' })).toEqual(keys(run.down));
    expect(seq({ rpat: 'updown' }, true)).toEqual(keys(run.up).concat(keys(run.down).slice(1)));
    expect(seq({ rpat: 'updown' })).toEqual(keys(run.up).concat(keys(run.down).slice(1, -1))); // looping: the ends are not doubled
    expect(seq({ rpat: 'downup' }, true)).toEqual(keys(run.down).concat(keys(run.up).slice(1)));
    expect(seq({ rpat: 'updown', spos: '1' }, true)).toEqual(seq({ rpat: 'updown' }, true)); // whichever direction is on show
    // every step is a scale step, and the pitches rise then fall
    const ms = SH.runNotes(state({ rpat: 'updown' }), 'scale', true).map(x => x.m);
    ms.slice(1).forEach((m, i) => expect([1, 2]).toContain(Math.abs(m - ms[i])));
    // another pattern still works from the notes on show
    expect(seq({ rpat: 'thirds' }).length).toBeGreaterThan(10);
    // a note switched off is left out
    const S = state({ rpat: 'up' }),
      n = SH.noteSel(S, 'scale').base[3];
    SH.toggleNote(S, 'scale', n.m, n.key);
    expect(SH.runNotes(S, 'scale').map(x => x.key)).toEqual(keys(run.up).filter(k => k !== n.key));
  });
  it('a note sounding on the other route lights up where it is played, with its finger', () => {
    const run = segoviaRun(7, 'major'),
      S = state({ rpat: 'updown' }),
      seq = SH.runNotes(S, 'scale', true),
      shownUp = new Set(run.up.map(([s, f]) => s + ':' + f)),
      i = seq.findIndex((x, j) => j >= run.up.length && !shownUp.has(x.key));
    expect(i).toBeGreaterThan(0);
    const [s, f, k] = run.down[i - run.up.length + 1];
    expect(seq[i].key).toBe(s + ':' + f);
    const d = neck(S, idle({ playing: 'run', run: { kind: 'scale', seq, i, once: true } })).dots.get(seq[i].key)!;
    expect(d).toMatchObject({ st: 'on', now: true, lab: String(k) });
    expect(neck(S).dots.get(seq[i].key)?.st).not.toBe('on');
  });
});
