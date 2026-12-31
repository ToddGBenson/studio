// The Reading page, Learn side: what each topic shows for each instrument, the circle of fifths, and the saved settings.
// Expected notes and keys are written out by hand. (The trainer has its own file, trainer.test.ts.)
import { describe, it, expect } from 'vitest';
import * as RD from '../src/reading';
import * as N from '../src/notation';
import * as STG from '../src/stage';
import * as CH from '../src/chrome';
import * as ACTS from '../src/actions';
import { T } from '../src/theory';
import { clone, DEF, loadState, cleanSpots, type AppState, type Inst } from '../src/state';
import { READ_TOPICS, READ_PATS, READ_DRILLS, READ_SIGNS, KEYMODES } from '../src/data';
import type { NowPlaying } from '../src/play';
import type { ReadBlock, Rich } from '../src/ui/types';

const st = (over: Partial<AppState> = {}, read: Partial<AppState['read']> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = Object.assign(clone(DEF), { view: 'reading' }, over);
  Object.assign(S.read, read);
  Object.assign(S.prog, prog);
  return S;
};
const text = (r: Rich): string => r.map(x => (typeof x === 'string' ? x : x.b)).join('');
const env: RD.ReadEnv = { w: 900, step: -1, idx: -1 };
const INSTS: Inst[] = ['guitar', 'bass', 'keys'];
const idle: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
const scores = (bs: ReadBlock[]): N.Score[] =>
  bs.flatMap(b => (b.t === 'score' ? [b.score] : b.t === 'keysig' ? scores(b.left) : b.t === 'vals' ? b.items.map(i => i.score) : []));
const written = (S: AppState, m: number, key = 'C', mode = 'major') => {
  const w = RD.writeNote(S, m, N.keyOf(key, mode));
  return `${N.nameOf(w.p)}${w.p.o} ${w.clef} ${w.pos}`;
};

describe('how each instrument writes its notes', () => {
  it('the guitar reads treble clef, an octave above its sound', () => {
    const S = st({ inst: 'guitar' });
    expect(written(S, 40)).toBe('E3 treble -7');
    expect(written(S, 64)).toBe('E5 treble 7');
    expect(written(S, 48)).toBe('C4 treble -2');
    expect(written(S, 59)).toBe('B4 treble 4');
  });
  it('the bass guitar reads bass clef, an octave above its sound', () => {
    const S = st({ inst: 'bass' });
    expect(written(S, 28)).toBe('E2 bass -2');
    expect(written(S, 33)).toBe('A2 bass 1');
    expect(written(S, 43)).toBe('G3 bass 7');
  });
  it('the keyboard reads the grand staff at pitch, middle C on the treble staff', () => {
    const S = st({ inst: 'keys' });
    expect(written(S, 60)).toBe('C4 treble -2');
    expect(written(S, 59)).toBe('B3 bass 9');
    expect(written(S, 43)).toBe('G2 bass 0');
    expect(written(S, 77)).toBe('F5 treble 8');
  });
  it('notes are spelled the way the key spells them', () => {
    const S = st({ inst: 'keys' });
    expect(written(S, 61, 'A')).toBe('C#4 treble -2');
    expect(written(S, 61, 'Ab')).toBe('Db4 treble -1');
    expect(written(S, 71, 'Gb')).toBe('Cb5 treble 5');
  });
  it('the range is what the tuning and the frets reach', () => {
    const r = RD.range(st({ inst: 'guitar' }), null);
    expect([r[0], r[r.length - 1], r.length]).toEqual([40, 81, 42]);
    const d = RD.range(st({ inst: 'guitar', frets: 12, tun: { guitar: 'dropd', bass: 'std4' } }), null);
    expect([d[0], d[d.length - 1]]).toEqual([38, 76]);
    const b = RD.range(st({ inst: 'bass', frets: 20 }), null);
    expect([b[0], b[b.length - 1]]).toEqual([28, 63]);
    const k = RD.range(st({ inst: 'keys' }), null);
    expect([k[0], k[k.length - 1]]).toEqual([RD.KEYS_LO, RD.KEYS_HI]);
    // a hand position: only what it reaches
    const S = st({ inst: 'guitar' }, { pos: '5' });
    const p = RD.range(S, RD.position(S));
    expect([p[0], p[p.length - 1]]).toEqual([45, 73]);
    const o = RD.range(S, RD.positions(S)[0]);
    expect([o[0], o[o.length - 1]]).toEqual([40, 68]);
  });
});

describe('the row of choices', () => {
  it('starts with Learn and Practise, one of them chosen', () => {
    const r = RD.roots(st());
    expect(r.modes!.items.map(m => [m.value, m.on, m.action])).toEqual([
      ['learn', true, 'rmode'],
      ['quiz', false, 'rmode']
    ]);
    expect(RD.roots(st({}, { mode: 'quiz' })).modes!.items.map(m => m.on)).toEqual([false, true]);
    expect(r.roots).toEqual([]);
  });
  it('offers each topic its own dropdowns, and tab only on an instrument with frets', () => {
    const ids = (S: AppState) => RD.roots(S).selects.map(s => s.id);
    expect(ids(st({ inst: 'guitar' }, { topic: 'notes' }))).toEqual(['rdtopic', 'rdshow', 'rdpos']);
    expect(ids(st({ inst: 'keys' }, { topic: 'notes' }))).toEqual(['rdtopic', 'rdshow']);
    expect(ids(st({}, { topic: 'keysig' }))).toEqual(['rdtopic']);
    expect(ids(st({}, { topic: 'rhythm' }))).toEqual(['rdtopic', 'rdpat']);
    expect(ids(st({ inst: 'bass' }, { topic: 'tab' }))).toEqual(['rdtopic', 'rdpos']);
    expect(ids(st({}, { topic: 'chart' }))).toEqual(['rdtopic', 'rdnums']);
    const topics = (inst: Inst) => RD.roots(st({ inst })).selects[0].options.map(o => (o as string[])[0]);
    expect(topics('guitar')).toEqual(READ_TOPICS.map(t => t[0]));
    expect(topics('keys')).toEqual(READ_TOPICS.map(t => t[0]).filter(t => t !== 'tab'));
    // Tab and staff, left chosen when the keyboard is picked, shows Notes on the staff
    expect(RD.topicOf(st({ inst: 'keys' }, { topic: 'tab' }))).toBe('notes');
  });
  it("offers the trainer's settings: the hand on the keyboard, the position on a neck, none for the key drill", () => {
    const ids = (S: AppState) => RD.roots(S).selects.map(s => s.id);
    expect(ids(st({ inst: 'guitar' }, { mode: 'quiz' }))).toEqual(['rddrill', 'rdrange', 'rdacc', 'rdpos']);
    expect(ids(st({ inst: 'keys' }, { mode: 'quiz' }))).toEqual(['rddrill', 'rdclef', 'rdrange', 'rdacc']);
    expect(ids(st({ inst: 'keys' }, { mode: 'quiz', drill: 'key' }))).toEqual(['rddrill']);
    const drills = RD.roots(st({}, { mode: 'quiz' })).selects[0].options.map(o => (o as string[])[0]);
    expect(drills).toEqual(READ_DRILLS.map(d => d[0]));
  });
});

describe('every topic, on every instrument', () => {
  it('draws, with at least one staff', () => {
    INSTS.forEach(inst =>
      READ_TOPICS.forEach(([topic]) =>
        ['C', 'A', 'Eb', 'F#', 'Gb'].forEach(key =>
          ['major', 'aeolian', 'harmmin', 'dorian'].forEach(mode => {
            const S = st({ inst }, { topic }, { key, mode }),
              R = RD.newRead(),
              top = RD.top(S, R, env);
            expect(top.active).toBe(true);
            expect(top.quiz).toBe(null);
            expect(scores(top.blocks).length).toBeGreaterThan(0);
            expect(text(top.ctx).length).toBeGreaterThan(10);
            expect(RD.under(S, R).active).toBe(true);
            const sv = RD.stage(S, R, false);
            expect(sv.head.title).toBe('Notation');
            // rhythm and charts need no instrument
            expect(sv.inst).toBe(RD.topicOf(S) === 'rhythm' || RD.topicOf(S) === 'chart' ? 'none' : inst === 'keys' ? 'keys' : 'neck');
            expect(() => STG.stage(S, idle, -1, R)).not.toThrow();
          })
        )
      )
    );
  });
  it('a narrow screen gets more lines, not smaller notes', () => {
    const S = st({ inst: 'guitar' }),
      wide = scores(RD.top(S, RD.newRead(), { ...env, w: 1300 }).blocks)[0],
      narrow = scores(RD.top(S, RD.newRead(), { ...env, w: 360 }).blocks)[0];
    expect(narrow.w).toBeLessThanOrEqual(360);
    expect(narrow.h).toBeGreaterThan(wide.h * 1.8);
    expect(narrow.placed.length).toBe(wide.placed.length);
  });
});

describe('notes on the staff', () => {
  it('the guitar in C major: every natural note from the open low E, and the note on show lit in each place it is played', () => {
    const S = st({ inst: 'guitar' }),
      R = RD.newRead();
    R.pick = 64;
    const sc = scores(RD.top(S, R, env).blocks)[0],
      hits = sc.prims.filter(p => p.t === 'hit') as { v: string; say: string }[];
    expect(hits.length).toBe(25);
    expect(hits[0]).toMatchObject({ v: '40', say: 'E3, under the third ledger line below the staff' });
    expect(sc.placed[0]).toMatchObject({ pos: -7, clef: 'treble' });
    expect(sc.placed[0].ledgers.length).toBe(3);
    expect(sc.action).toBe('rpick');
    const dots = RD.stage(S, R, false).dots;
    const sel = [...dots].filter(([, d]) => d.cls === 'rd-sel').map(([k]) => k);
    expect(sel).toEqual(['2:14', '3:9', '4:5', '5:0']);
    expect(text(RD.top(S, R, env).ctx)).toBe(
      'E: fourth space. Guitar sounds an octave lower than written. It can be played in 4 places: D string fret 14, G string fret 9, B string fret 5, high E string open.'
    );
  });
  it('a position leaves the other places faint', () => {
    const S = st({ inst: 'guitar' }, { pos: '5' }),
      R = RD.newRead();
    R.pick = 64;
    const dots = [...RD.stage(S, R, false).dots].filter(([, d]) => /rd-(sel|far)/.test(d.cls || '')).map(([k, d]) => k + ' ' + d.cls);
    expect(dots).toEqual(['2:14 rd-far', '3:9 rd-sel', '4:5 rd-sel', '5:0 rd-far']);
  });
  it('the bass guitar: open E on the first ledger line below the bass staff', () => {
    const S = st({ inst: 'bass' }),
      R = RD.newRead();
    R.pick = 28;
    const sc = scores(RD.top(S, R, env).blocks)[0];
    expect(sc.placed[0]).toMatchObject({ pos: -2, clef: 'bass', ledgers: [-2] });
    expect(text(RD.top(S, R, env).ctx)).toContain('E: first ledger line below the staff. Bass sounds an octave lower than written.');
  });
  it('the keyboard: middle C is drawn on both staves, the bass one faint', () => {
    const S = st({ inst: 'keys' }),
      R = RD.newRead();
    R.pick = 60;
    const sc = scores(RD.top(S, R, env).blocks)[0],
      cs = sc.placed.filter(p => (p.clef === 'treble' && p.pos === -2) || (p.clef === 'bass' && p.pos === 10));
    expect(cs.map(p => [p.clef, p.ghost])).toEqual([
      ['treble', false],
      ['bass', true]
    ]);
    expect(text(RD.top(S, R, env).ctx)).toContain('C: first ledger line below the treble staff. Middle C sits on its own ledger line');
    expect([...RD.stage(S, R, false).dots].filter(([, d]) => d.cls === 'rd-sel').map(([k]) => k)).toEqual([60]);
    R.pick = 57;
    expect(text(RD.top(S, R, env).ctx)).toContain('A: fifth line of the bass staff (the top line).');
  });
  it('a note outside the key is drawn with its own sign, a natural included', () => {
    const S = st({ inst: 'guitar' }, {}, { key: 'A' }),
      R = RD.newRead();
    R.pick = 43; // G natural, in a key with G sharp
    const top = RD.top(S, R, env),
      sc = scores(top.blocks)[0],
      g = sc.placed.find(p => p.pos === -5)!;
    expect(g.acc).toBe(0);
    expect(text(top.ctx)).toContain('A major does not have this note, so it carries its own natural sign.');
    R.pick = 44; // G sharp: the signature says it
    const t2 = RD.top(S, R, env);
    expect(scores(t2.blocks)[0].placed.every(p => p.acc === undefined)).toBe(true);
    expect(text(t2.ctx)).toContain('The sharp comes from the key signature, so the note itself carries no sign.');
  });
  it('follows the tuning and the number of frets', () => {
    const S = st({ inst: 'guitar', frets: 12, tun: { guitar: 'dropd', bass: 'std4' } }),
      R = RD.newRead();
    R.pick = 38;
    const top = RD.top(S, R, env),
      hits = scores(top.blocks)[0].prims.filter(p => p.t === 'hit') as { v: string }[];
    expect([hits[0].v, hits[hits.length - 1].v]).toEqual(['38', '76']);
    expect(text(top.ctx)).toContain('D: fourth ledger line below the staff.');
    expect(text(top.ctx)).toContain('1 place: low D string open.');
    expect(RD.positions(S).map(p => p.id)).toEqual(['open', '1', '2', '3', '4', '5', '6', '7', '8']);
  });
});

describe('key signatures', () => {
  it('says what the signature holds and how to name the key from it', () => {
    const a = RD.sigFacts(N.keyOf('A', 'major')),
      e = RD.sigFacts(N.keyOf('Eb', 'major')),
      c = RD.sigFacts(N.keyOf('C', 'major')),
      f = RD.sigFacts(N.keyOf('F', 'major'));
    expect(text(a.ctx)).toBe(
      'A major has 3 sharps: F♯ C♯ G♯. Every F, C, G on the staff is played a semitone higher, without a sign next to the note.'
    );
    expect(text(a.rule)).toContain('A major and F♯ minor');
    expect(text(e.ctx)).toBe(
      'E♭ major has 3 flats: B♭ E♭ A♭. Every B, E, A on the staff is played a semitone lower, without a sign next to the note.'
    );
    expect(text(e.rule)).toContain('it is the second-to-last flat, E♭');
    expect(text(e.rule)).toContain('E♭ major and C minor');
    expect(text(c.ctx)).toContain('no sharps or flats');
    expect(text(f.rule)).toContain('F major and D minor');
  });
  it('lights the notes the signature changes, and only those', () => {
    const S = st({ inst: 'guitar' }, { topic: 'keysig' }, { key: 'A' }),
      open = [40, 45, 50, 55, 59, 64],
      dots = [...RD.stage(S, RD.newRead(), false).dots];
    const pcs = (on: boolean) =>
      [
        ...new Set(
          dots.filter(([, d]) => (d.cls === 'rd-alt') === on).map(([k]) => (open[+String(k).split(':')[0]] + +String(k).split(':')[1]) % 12)
        )
      ].sort((a, b) => a - b);
    // C sharp, F sharp and G sharp stand out; the other four notes of A major are there, plainer
    expect(pcs(true)).toEqual([1, 6, 8]);
    expect(pcs(false)).toEqual([2, 4, 9, 11]);
  });
  it('a key looked at on the circle does not move the session', () => {
    const S = st({}, { topic: 'keysig', ksig: 'M:-3' });
    expect(RD.lookKey(S)).toMatchObject({ tonic: 'Eb', mode: 'major', fifths: -3 });
    expect(S.prog.key).toBe('C');
    expect(RD.lookKey(st({}, { ksig: 'm:4' }))).toMatchObject({ tonic: 'C#', mode: 'aeolian', fifths: 4 });
    expect(RD.lookKey(st({}, { ksig: '' }, { key: 'G', mode: 'dorian' }))).toMatchObject({ tonic: 'G', mode: 'dorian', fifths: -1 });
    expect(RD.lookKey(st({}, { ksig: 'M:-7' }))).toMatchObject({ tonic: 'Cb', fifths: -7 });
  });
  it('the staff carries the signature in the clef of the instrument, and both on the keyboard', () => {
    const paths = (inst: Inst, ksig: string) =>
      scores(RD.top(st({ inst }, { topic: 'keysig', ksig }), RD.newRead(), env).blocks)[0].prims.filter(p => p.t === 'path').length;
    const one = paths('guitar', 'M:3') - paths('guitar', 'M:0');
    expect(one).toBeGreaterThan(0);
    expect(paths('keys', 'M:3') - paths('keys', 'M:0')).toBe(2 * one);
    expect(paths('bass', 'M:3') - paths('bass', 'M:0')).toBe(one);
  });
});

describe('the circle of fifths', () => {
  const C = (key: string, mode = 'major', show: 'sig' | 'chords' = 'sig', all = true) =>
    RD.circle({ key: N.keyOf(key, mode), show, action: 'x', all });
  const lab = (s: { lines: { s: string }[] }) => s.lines.map(l => l.s).join(' ');
  it('majors outside clockwise by fifths from C at the top, relative minors inside', () => {
    const c = C('C'),
      maj = c.sectors.filter(s => s.v.startsWith('M:')),
      min = c.sectors.filter(s => s.v.startsWith('m:'));
    expect(maj.map(s => s.v)).toEqual(['M:0', 'M:1', 'M:2', 'M:3', 'M:4', 'M:5', 'M:6', 'M:-5', 'M:-4', 'M:-3', 'M:-2', 'M:-1']);
    expect(maj.map(lab)).toEqual(['C', 'G', 'D', 'A', 'E', 'B / C♭', 'F♯ / G♭', 'D♭ / C♯', 'A♭', 'E♭', 'B♭', 'F']);
    expect(min.map(lab)).toEqual(['Am', 'Em', 'Bm', 'F♯m', 'C♯m', 'G♯m A♭m', 'D♯m E♭m', 'B♭m A♯m', 'Fm', 'Cm', 'Gm', 'Dm']);
    // each step clockwise is a fifth up, and each minor is three semitones under its major
    maj.forEach((s, i) => {
      expect(T.pc(RD.sectorKey(s.v)!.tonic)).toBe((7 * i) % 12);
      expect((T.pc(RD.sectorKey(s.v)!.tonic) - T.pc(RD.sectorKey(min[i].v)!.tonic) + 12) % 12).toBe(3);
    });
    // C is at the top, G to its right, and A (three o'clock) across from E flat (nine o'clock)
    expect(Math.min(...maj.map(s => s.y))).toBe(maj[0].y);
    expect(maj[1].x).toBeGreaterThan(maj[0].x);
    expect(maj[3].x).toBeGreaterThan(maj[9].x);
    expect(Math.max(...maj.map(s => s.y))).toBe(maj[6].y);
    // the minors sit nearer the middle than the majors
    const mid = c.size / 2,
      far = (s: { x: number; y: number }) => Math.hypot(s.x - mid, s.y - mid);
    maj.forEach((s, i) => expect(far(min[i])).toBeLessThan(far(s)));
  });
  it('counts the sharps and flats round the outside, both ways for the three pairs at the bottom', () => {
    expect(C('C').counts.map(c => c.s)).toEqual(['0', '1♯', '2♯', '3♯', '4♯', '5♯ · 7♭', '6♯ · 6♭', '5♭ · 7♯', '4♭', '3♭', '2♭', '1♭']);
    expect(
      C('A')
        .counts.filter(c => c.on)
        .map(c => c.s)
    ).toEqual(['3♯']);
  });
  it('marks the key on show and its relative', () => {
    const cls = (key: string, mode: string, v: string) => C(key, mode).sectors.find(s => s.v === v)!.cls;
    expect(cls('A', 'major', 'M:3')).toContain('cur');
    expect(cls('A', 'major', 'm:3')).toContain('rel');
    expect(cls('C', 'aeolian', 'm:-3')).toContain('cur');
    expect(cls('C', 'aeolian', 'M:-3')).toContain('rel');
    expect(C('A').sectors.filter(s => s.cls.includes('cur')).length).toBe(1);
    expect(C('A').centre[0]).toBe('A');
  });
  it('shows the seven chords of the key as one wedge: the key, its two neighbours, and the ring inside', () => {
    const wedge = (key: string, mode: string) =>
      C(key, mode, 'chords')
        .sectors.filter(s => /cur|in|dim/.test(s.cls))
        .map(s => `${s.v} ${lab(s)}`)
        .sort();
    expect(wedge('C', 'major')).toEqual(['M:-1 F IV', 'M:0 C I', 'M:1 G V', 'm:-1 Dm ii', 'm:0 Am vi', 'm:1 Em iii', 'm:2 B° vii°'].sort());
    expect(wedge('E', 'major').map(x => x.split(' ')[0])).toEqual(['M:3', 'M:4', 'M:5', 'm:3', 'm:4', 'm:5', 'm:6'].sort());
    // a minor key: the same seven slices as its relative major, the minor one marked
    expect(wedge('A', 'aeolian').map(x => x.split(' ').slice(0, 2).join(' '))).toEqual(
      ['M:-1 F', 'M:0 C', 'M:1 G', 'm:-1 Dm', 'm:0 Am', 'm:1 Em', 'm:2 B°'].sort()
    );
    expect(C('A', 'aeolian', 'chords').sectors.find(s => s.v === 'm:0')!.cls).toContain('cur');
  });
  it('a slice names its key; the session cannot be set to C flat major, which the app does not have', () => {
    expect(RD.sectorKey('M:3')).toEqual({ tonic: 'A', mode: 'major' });
    expect(RD.sectorKey('m:-3')).toEqual({ tonic: 'C', mode: 'aeolian' });
    expect(RD.sectorKey('M:6')).toEqual({ tonic: 'F#', mode: 'major' });
    expect(RD.sectorKey('M:-6')).toEqual({ tonic: 'Gb', mode: 'major' });
    expect(RD.sectorKey('m:7')).toEqual({ tonic: 'A#', mode: 'aeolian' });
    expect(['', 'M:8', 'x:1', 'M:1.5', 'M', 'M:-9'].map(RD.sectorKey)).toEqual([null, null, null, null, null, null]);
    expect(RD.sessionKeyFor('M:-7')).toBe(null);
    expect(RD.sessionKeyFor('M:5')).toEqual({ tonic: 'B', mode: 'major' });
    // every slice the session's circle offers is a key the app can be set to
    const pop = RD.keyPop(st(), true, 'chords').circle!;
    expect(pop.sectors.length).toBe(24);
    pop.sectors.forEach(s => {
      const k = RD.sessionKeyFor(s.v)!;
      expect(T.ROOTS.flat()).toContain(k.tonic);
      expect(['major', 'aeolian']).toContain(k.mode);
    });
    expect(pop.action).toBe('ckey');
  });
  it("the session's pop-over: the key in words, its chords or its signature, the mode and the tempo", () => {
    const S = st({ inst: 'bass' }, {}, { key: 'D', mode: 'dorian', tempo: 132 }),
      p = RD.keyPop(S, true, 'chords');
    expect(p).toMatchObject({ open: true, mode: 'dorian', tempo: 132, show: 'chords' });
    expect(p.name).toMatch(/^D dorian$/i);
    expect(p.modes.map(m => (m as string[])[0])).toEqual(KEYMODES.map(k => k[0]));
    expect(p.text).toContain('Dm (i)');
    const g = RD.keyPop(S, true, 'sig');
    expect(g.show).toBe('sig');
    expect(g.sig).not.toBe(null);
    expect(RD.keyPop(S, false, 'chords')).toMatchObject({ open: false, circle: null });
    // the strip's button says the key, and whether its pop-over is open
    const M = ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [] });
    expect(CH.session(S, M, idle).keyOpen).toBe(false);
    expect(CH.session(S, M, idle).keyName).toMatch(/^D dorian$/i);
    M.keyPop = true;
    expect(CH.session(S, M, idle).keyOpen).toBe(true);
  });
});

describe('rhythm', () => {
  it('every example fills its bars exactly', () => {
    READ_PATS.forEach(p => {
      p.bars.forEach(b => expect([p.id, b.reduce((a, d) => a + Math.abs(d), 0)]).toEqual([p.id, p.beats * 4]));
      const x = RD.patSteps(p);
      expect(x.per).toBe(p.beats * 4);
      expect(x.steps.length).toBe(p.bars.length * p.beats * 4);
      // every tie joins two notes
      p.ties.forEach(t => {
        const [b, j] = t.split('-').map(Number);
        expect(p.bars[b][j]).toBeGreaterThan(0);
        expect(p.bars[b][j + 1] ?? p.bars[b + 1]?.[0]).toBeGreaterThan(0);
      });
    });
  });
  it('the step grid says where each note starts, how long it sounds, and where there is silence', () => {
    const steps = (id: string) => RD.patSteps(READ_PATS.find(p => p.id === id)!).steps.join('');
    expect(steps('basic')).toBe('1222122212121222' + '1212121212222222');
    const x = RD.patSteps({
      id: 't',
      name: '',
      beats: 4,
      bars: [
        [4, -4, 2, 2, 4],
        [4, 12]
      ],
      ties: ['0-4'],
      text: ''
    });
    expect(x.steps.join('')).toBe('1222000012121222' + '2222122222222222');
    // the tied note is one sound of two beats
    expect([x.lens[0], x.lens[8], x.lens[10], x.lens[12], x.lens[16], x.lens[20]]).toEqual([4, 2, 2, 8, undefined, 12]);
  });
  it('the written example counts the beats under the notes and lights the note being played', () => {
    const S = st({}, { topic: 'rhythm', pat: 'basic' }),
      labels = (sc: N.Score) =>
        sc.prims.filter((p): p is N.TextPrim => p.t === 'text' && /^(\(?\d\)?|&|e|a)$/.test(p.s) && p.c !== '').map(p => p.s);
    const sc = scores(RD.top(S, RD.newRead(), env).blocks)[0];
    expect(labels(sc)).toEqual(['1', '2', '3', '&', '4', '1', '&', '2', '&', '3']);
    const off = scores(RD.top({ ...S, read: { ...S.read, count: false } }, RD.newRead(), env).blocks)[0];
    expect(labels(off)).toEqual([]);
    const hl = (step: number) =>
      scores(RD.top(S, RD.newRead(), { ...env, step }).blocks)[0].prims.filter(p => 'c' in p && p.c === 'hl').length;
    expect(hl(-1)).toBe(0);
    expect(hl(0)).toBeGreaterThan(0);
    const grid = (step: number) =>
      (RD.top(S, RD.newRead(), { ...env, step }).blocks.find(b => b.t === 'grid') as Extract<ReadBlock, { t: 'grid' }>).cells;
    expect(grid(-1).length).toBe(32);
    expect(grid(5).filter(c => c.includes('cur')).length).toBe(1);
    expect(grid(5)[5]).toContain('cur');
    expect(grid(-1)[0]).toContain('hit');
    expect(grid(-1)[1]).toContain('held');
  });
  it('has Play and the tempo above it, and no instrument', () => {
    const v = RD.stage(st({}, { topic: 'rhythm' }), RD.newRead(), false);
    expect(v.inst).toBe('none');
    expect(v.acts.map(a => (a as { action: string }).action)).toEqual(['rplay', 'ptempo']);
    expect(RD.stage(st({}, { topic: 'rhythm' }), RD.newRead(), true).acts[0].label).toBe('Stop');
  });
});

describe('tab and staff', () => {
  const frets = (S: AppState) => RD.tabPhrase(S).map(x => x.cell.join(':'));
  it('the C major scale on the guitar, in open position', () => {
    const S = st({ inst: 'guitar' }, { topic: 'tab' });
    expect(RD.tabPhrase(S).map(x => x.m)).toEqual([48, 50, 52, 53, 55, 57, 59, 60]);
    expect(frets(S)).toEqual(['1:3', '2:0', '2:2', '2:3', '3:0', '3:2', '4:0', '4:1']);
  });
  it('the same notes in fifth position: only the numbers move', () => {
    const S = st({ inst: 'guitar' }, { topic: 'tab', pos: '5' });
    expect(RD.tabPhrase(S).map(x => x.m)).toEqual([48, 50, 52, 53, 55, 57, 59, 60]);
    expect(frets(S)).toEqual(['0:8', '1:5', '1:7', '1:8', '2:5', '2:7', '2:9', '3:5']);
  });
  it('every number sounds the note written above it, on any tuning, key and position', () => {
    (['guitar', 'bass'] as Inst[]).forEach(inst =>
      ['C', 'A', 'Eb', 'F#'].forEach(key =>
        ['all', 'open', '3', '7'].forEach(pos =>
          ['std', 'dadgad', 'dropd'].forEach(guitar => {
            const S = st({ inst, tun: { guitar, bass: 'std4' } }, { topic: 'tab', pos }, { key }),
              nk = RD.neckOf(S)!,
              ph = RD.tabPhrase(S);
            expect(ph.length).toBe(8);
            ph.forEach(x => {
              expect(nk.tun[x.cell[0]] + x.cell[1]).toBe(x.m);
              expect(x.cell[1]).toBeLessThanOrEqual(S.frets);
              expect(x.cell[1]).toBeGreaterThanOrEqual(0);
            });
            // an octave of the key going up: from the key note where the position holds one with its octave
            const K = N.keyOf(key, 'major'),
              inP = RD.range(S, RD.position(S) || RD.positions(S)[0]);
            ph.forEach(x => expect(K.scale.has(x.m % 12)).toBe(true));
            expect(ph[7].m - ph[0].m).toBe(12);
            const whole = (m: number) => [0, 2, 4, 5, 7, 9, 11, 12].every(d => inP.includes(m + d));
            if (inP.some(m => m % 12 === T.pc(key) && whole(m))) {
              expect(ph.map(x => x.m - ph[0].m)).toEqual([0, 2, 4, 5, 7, 9, 11, 12]);
              expect(ph[0].m % 12).toBe(T.pc(key));
            }
          })
        )
      )
    );
  });
  it('the bass guitar gets a four-line tab under a bass clef staff', () => {
    const S = st({ inst: 'bass' }, { topic: 'tab' }),
      sc = scores(RD.top(S, RD.newRead(), env).blocks)[0];
    expect(sc.prims.filter(p => p.t === 'line' && p.c === 'staff').length).toBe(9);
    expect(sc.placed.every(p => p.clef === 'bass')).toBe(true);
  });
});

describe('charts and signs', () => {
  it('writes the session as a chart: a slash for each beat, the chord over the beat it starts on', () => {
    const S = st({}, { topic: 'chart' }),
      bars = RD.chartBars(S, -1);
    expect(bars.length).toBe(4);
    bars.forEach(b => expect(b.filter(e => e.slash).length).toBe(4));
    expect(bars.map(b => b[0].sym!.root + b[0].sym!.suf)).toEqual(['Cmaj7', 'Am7', 'Dm7', 'G7']);
    expect(bars.flat().filter(e => e.sym).length).toBe(4);
    // the chord being played is lit
    expect(RD.chartBars(S, 2)[2].every(e => e.c === 'hl')).toBe(true);
    expect(RD.chartBars(S, 2)[1].some(e => e.c === 'hl')).toBe(false);
  });
  it('chords of other lengths fill their beats, and share a bar when they are short', () => {
    const S = st({}, { topic: 'chart' });
    S.prog.items = [
      { ...S.prog.items[0], b: 2 },
      { ...S.prog.items[1], b: 2 },
      { ...S.prog.items[2], b: 8 }
    ];
    const bars = RD.chartBars(S, -1);
    expect(bars.length).toBe(3);
    expect(bars.map(b => b.filter(e => e.sym).length)).toEqual([2, 1, 0]);
    expect(bars.flat().filter(e => e.slash).length).toBe(12);
  });
  it('an empty session still draws', () => {
    const S = st({}, { topic: 'chart' });
    S.prog.items = [];
    expect(() => RD.top(S, RD.newRead(), env)).not.toThrow();
  });
  it('lists every sign once, each with words', () => {
    const g = RD.top(st({}, { topic: 'chart' }), RD.newRead(), env).blocks.find(b => b.t === 'gloss') as Extract<ReadBlock, { t: 'gloss' }>;
    expect(g.items.map(i => i.id)).toEqual(READ_SIGNS.map(s => s[0]));
    g.items.forEach(i => expect(i.text.length).toBeGreaterThan(15));
    expect(new Set(g.items.map(i => i.id)).size).toBe(g.items.length);
  });
});

describe('saved settings', () => {
  it('start on Learn, Notes on the staff, with nothing in the slow spots', () => {
    expect(DEF.read).toEqual({
      mode: 'learn',
      topic: 'notes',
      show: 'key',
      names: true,
      pos: 'all',
      pat: 'basic',
      count: true,
      nums: 'names',
      ksig: '',
      drill: 'name',
      clef: 'both',
      range: 'staff',
      acc: 'key',
      spots: {}
    });
    expect(loadState(null).read).toEqual(DEF.read);
    expect(loadState({ view: 'reading' }).view).toBe('reading');
  });
  it('come back as they were saved', () => {
    const read = {
      mode: 'quiz',
      topic: 'keysig',
      show: 'ledger',
      names: false,
      pos: '5',
      pat: 'synco',
      count: false,
      nums: 'names',
      ksig: 'm:-4',
      drill: 'find',
      clef: 'bass',
      range: 'ledger',
      acc: 'all',
      spots: { 'guitar|treble|B4': [3, 1, 2400], 'sig|-3': [1, 1, 0] }
    };
    expect(loadState(JSON.parse(JSON.stringify({ read }))).read).toEqual(read);
  });
  it('a choice that does not exist goes back to the first one; the rest is kept', () => {
    const s = loadState({
      read: {
        mode: 'x',
        topic: 'nope',
        show: 3,
        names: 'yes',
        pos: '5x',
        pat: null,
        count: 1,
        nums: {},
        ksig: 'M:9',
        drill: 'rhythm',
        clef: 'alto',
        range: [],
        acc: 'some',
        spots: 'none'
      }
    }).read;
    expect(s).toEqual(DEF.read);
    const t = loadState({ read: { topic: 'chart', drill: 'key', pos: '12', ksig: 'M:-7', bogus: 1 } }).read;
    expect(t).toMatchObject({ topic: 'chart', drill: 'key', pos: '12', ksig: 'M:-7', mode: 'learn' });
    expect(loadState({ read: null }).read).toEqual(DEF.read);
    expect(loadState({ read: [1, 2] }).read).toEqual(DEF.read);
  });
  it('slow spots keep only what a spot can be', () => {
    expect(cleanSpots(null)).toEqual({});
    expect(cleanSpots([1, 2])).toEqual({});
    const kept = cleanSpots({
      'guitar|treble|B4': [3, 1, 2400],
      'sig|-3': [2, 0, 900],
      bad1: [1, 2],
      bad2: 'x',
      bad4: [-1, 0, 0],
      bad5: [1, 0, NaN]
    });
    expect(kept['guitar|treble|B4']).toEqual([3, 1, 2400]);
    expect(kept['sig|-3']).toEqual([2, 0, 900]);
    expect(Object.keys(kept).filter(k => k.startsWith('bad'))).toEqual([]);
  });
});
