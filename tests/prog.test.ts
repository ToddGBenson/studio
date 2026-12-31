// The progression model: suggestions, chord shapes, bass lines, runs and the plan of notes —
// checked directly, and against the code as it was in the original app.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import * as PG from '../src/prog';
import { T } from '../src/theory';
import { clone, DEF, type AppState, type ProgItem } from '../src/state';
import { PRESETS, KEYMODES, MAJORLIKE, BASSLINES, PARTS, LPATS, COMPS, LEADS, GROOVES } from '../src/data';
import * as R from '../src/rhythm';

const tuningOf = (S: AppState) => {
  const k = S.inst === 'keys' ? 'guitar' : S.inst;
  return T.TUNINGS[k].find(t => t.id === (S.tun as Record<string, string>)[S.inst]) || T.TUNINGS[k][0];
};
const ctx = (S: AppState): PG.ProgCtx => ({ prog: S.prog, inst: S.inst, tuning: tuningOf(S), guitarTuning: S.tun.guitar, frets: S.frets });
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = clone(DEF);
  Object.assign(S, over);
  Object.assign(S.prog, prog);
  return S;
};
const items = (name: string, mode = 'major'): ProgItem[] =>
  PRESETS.find(p => p.name === name)!.items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(mode, semi), q, b }));
// Sets and Maps as plain lists, so results can be compared
const plain = (x: unknown) =>
  JSON.parse(JSON.stringify(x, (_k, v) => (v instanceof Set ? [...v] : v instanceof Map ? [...v] : v === undefined ? null : v)));

// Bass lines and run patterns added after the original app: it has nothing to compare them with, so they are checked directly below.
const NEW_BASS = ['halves', 'pedal', 'push', 'boogie', 'gallop', 'tumbao', 'comp', 'kick'],
  NEW_PATS = ['fourths', 'sixths'];
const OLD_BASS = BASSLINES.filter(b => !NEW_BASS.includes(b[0])),
  OLD_PATS = LPATS.filter(p => !NEW_PATS.includes(p[0]));

describe('bass lines and run patterns added later', () => {
  const it4 = (semi: number, q = 'maj', b = 4): ProgItem => ({ semi, iv: PG.ivFor('major', semi), q, b });
  const ev = (bass: string, cur: ProgItem, next?: ProgItem, key = 'C') =>
    PG.bassEvents({ ...clone(DEF.prog), key, bass }, cur, next, cur.b);
  const C = PG.bassRoot(0),
    F = PG.bassRoot(5),
    G = PG.bassRoot(7);
  it('every new one is on the list and plays in time, inside the chord', () => {
    NEW_BASS.forEach(id => {
      expect(BASSLINES.some(b => b[0] === id)).toBe(true);
      for (const b of [1, 2, 3, 4, 6, 8]) {
        const e = ev(id, it4(0, 'maj7', b), it4(5));
        expect(e.length).toBeGreaterThan(0);
        e.forEach(x => {
          expect(x.at).toBeGreaterThanOrEqual(0);
          expect(x.at + x.len).toBeLessThanOrEqual(b + 1e-6);
          expect(x.m).toBeGreaterThanOrEqual(23);
          expect(x.m).toBeLessThanOrEqual(60);
        });
      }
    });
  });
  it('half notes, pedal, push, boogie, gallop and tumbao play what their names say', () => {
    expect(ev('halves', it4(0)).map(x => [x.at, x.m])).toEqual([
      [0, C],
      [2, C]
    ]);
    // the pedal stays on the key note whatever the chord
    expect(new Set(ev('pedal', it4(5)).map(x => x.m))).toEqual(new Set([C]));
    expect(new Set(ev('pedal', it4(5), undefined, 'G').map(x => x.m))).toEqual(new Set([G]));
    expect(ev('pedal', it4(5))).toHaveLength(8);
    expect(ev('push', it4(0)).map(x => x.at)).toEqual([0, 1.5, 3]);
    // boogie: root, 3rd, 5th, 6th, flat 7th and back; a minor chord takes its own third
    expect(ev('boogie', it4(0, '7', 4)).map(x => x.m - C)).toEqual([0, 4, 7, 9, 10, 9, 7, 4]);
    expect(ev('boogie', it4(0, 'm7', 2)).map(x => x.m - C)).toEqual([0, 3, 7, 9]);
    expect(ev('gallop', it4(0, '5', 2)).map(x => x.at)).toEqual([0, 0.5, 0.75, 1, 1.5, 1.75]);
    // tumbao: beat one, the fifth on the and of two, then the NEXT chord's root on four
    expect(ev('tumbao', it4(0), it4(5)).map(x => [x.at, x.m])).toEqual([
      [0, C],
      [1.5, C + 7],
      [3, F]
    ]);
    // in a two-bar chord only the last bar looks ahead
    expect(ev('tumbao', it4(0, 'maj', 8), it4(7)).map(x => [x.at, x.m])).toEqual([
      [0, C],
      [1.5, C + 7],
      [3, C],
      [5.5, C + 7],
      [7, G]
    ]);
  });
  it('with the chords: the root on every hit of the chord players, never longer than the strum or the gap to the next', () => {
    const P = (parts: Partial<Record<'guitar' | 'keys', object>>) => {
      const p = { ...clone(DEF.prog), key: 'C', bass: 'comp' };
      Object.assign(p.parts.guitar, parts.guitar || {});
      Object.assign(p.parts.keys, parts.keys || {});
      return p;
    };
    const hits = (p: ReturnType<typeof P>, cur = it4(0)) => PG.bassEvents(p, cur, it4(5), cur.b);
    // the guitar's pop strum: D DU UDU
    const strum = hits(P({ guitar: { role: 'chords', comp: 'strum' }, keys: { role: 'chords', comp: 'pad' } }));
    expect(strum.map(x => x.at)).toEqual([0, 1, 1.5, 2.5, 3, 3.5]);
    expect(new Set(strum.map(x => x.m))).toEqual(new Set([C]));
    strum.forEach((x, k) => expect(x.at + x.len).toBeLessThanOrEqual((strum[k + 1] ? strum[k + 1].at : 4) + 1e-9));
    // the keys' rhythm when the guitar plays a run or sits out
    const keys = hits(P({ guitar: { role: 'run', comp: 'strum' }, keys: { role: 'chords', comp: 'charleston' } }));
    expect(keys.map(x => x.at)).toEqual([0, 1.5]);
    // nobody on chords: the guitar's pattern as it is set
    expect(hits(P({ guitar: { role: 'off', comp: 'quarters' }, keys: { role: 'off' } })).map(x => x.at)).toEqual([0, 1, 2, 3]);
    // a pattern drawn on the grid, and one with nothing drawn (the root, held)
    const drawn = { ...it4(0), rh: { guitar: [2, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0] } };
    expect(hits(P({ guitar: { role: 'chords', comp: 'custom' } }), drawn).map(x => x.at)).toEqual([0, 0.75, 1.5, 3]);
    expect(hits(P({ guitar: { role: 'chords', comp: 'custom' } }))).toEqual([{ at: 0, m: C, len: 4 }]);
    // overlapping fingerpicked notes become eighths that stop before the next one
    hits(P({ guitar: { role: 'chords', comp: 'picked' } })).forEach(x => expect(x.len).toBeLessThan(0.5));
  });
  it('with the kick: the root wherever the groove has a bass drum, counted in bars from the top of the progression', () => {
    const g = (name: string) => GROOVES.find(x => x.name === name)!,
      kick = (cur: ProgItem, w: PG.BassWith) => PG.bassEvents({ ...clone(DEF.prog), key: 'C', bass: 'kick' }, cur, it4(5), cur.b, w);
    // Rock: x.......x.x.....
    expect(kick(it4(0), { groove: g('Rock') }).map(x => x.at)).toEqual([0, 2, 2.5]);
    expect(kick(it4(0, 'maj', 8), { groove: g('Rock') }).map(x => x.at)).toEqual([0, 2, 2.5, 4, 6, 6.5]);
    // a chord that starts on beat 3 takes the second half of the bar's pattern
    expect(kick(it4(0, 'maj', 2), { groove: g('Rock'), start: 2 }).map(x => x.at)).toEqual([0, 0.5]);
    expect(kick(it4(0, 'maj', 2), { groove: g('Rock'), start: 6 }).map(x => x.at)).toEqual([0, 0.5]);
    // a triplet-feel groove counts three steps to the beat: Blues shuffle x.....x.....
    expect(kick(it4(0), { groove: g('Blues shuffle') }).map(x => x.at)).toEqual([0, 2]);
    kick(it4(0), { groove: g('Half-time shuffle') }).forEach((x, k) => expect(x.at).toBeCloseTo([0, 2, 3][k], 9));
    // one drop: the bass drum only on 3. A chord over beats 1 and 2 has no bass drum in it and still gets its root
    expect(kick(it4(0), { groove: g('Reggae one drop') }).map(x => x.at)).toEqual([2]);
    expect(kick(it4(0, 'maj', 2), { groove: g('Reggae one drop') })).toEqual([{ at: 0, m: C, len: 2 }]);
    // no groove, or one without a bass drum: beats 1 and 3
    expect(kick(it4(0), {}).map(x => x.at)).toEqual([0, 2]);
    const bare = { ...clone(g('Rock')), tracks: { ...clone(g('Rock')).tracks, kick: Array(16).fill(0) } };
    expect(kick(it4(0), { groove: bare }).map(x => x.at)).toEqual([0, 2]);
    // every stock groove: one note per bass drum hit, each ending before the next
    GROOVES.forEach(gr => {
      const e = kick(it4(0), { groove: gr }),
        n = gr.tracks.kick.filter(v => v > 0).length;
      expect(e).toHaveLength(n || 2);
      e.forEach((x, k) => expect(x.at + x.len).toBeLessThanOrEqual((e[k + 1] ? e[k + 1].at : 4) + 1e-9));
    });
  });
  it('the plan and the line on the instrument follow the groove in the context', () => {
    const S = state({}, { bass: 'kick', follow: 'bass', items: [it4(0, 'maj', 2), it4(7, 'maj', 2), it4(5)] });
    S.groove = clone(GROOVES.find(x => x.name === 'Rock')!);
    // without a groove in the context the bass drum is taken to be on 1 and 3
    expect(PG.buildPlan(ctx(S)).map(p => p.bass.map(e => e.at))).toEqual([[0], [0], [0, 2]]);
    const c = { ...ctx(S), groove: S.groove },
      plan = PG.buildPlan(c);
    expect(plan.map(p => p.bass.map(e => e.at))).toEqual([[0], [0, 0.5], [0, 2, 2.5]]);
    expect(PG.bassFor(c, 1)!.midis.map(m => m % 12)).toEqual([7]); // on the guitar's neck, an octave up
    expect(PG.chordBeats(S.prog.items)).toEqual([0, 2, 4]);
  });
  it('runs in fourths and sixths skip up the notes, and fall back when there are too few', () => {
    const ms = [60, 62, 64, 65, 67, 69, 71, 72];
    expect(PG.leadSeq(ms, 'fourths')).toEqual([60, 65, 62, 67, 64, 69, 65, 71, 67, 72]);
    expect(PG.leadSeq(ms, 'sixths')).toEqual([60, 69, 62, 71, 64, 72]);
    expect(PG.leadSeq([60, 64, 67], 'fourths')).toEqual([60, 64, 67]);
    NEW_PATS.forEach(id => expect(LPATS.some(p => p[0] === id)).toBe(true));
  });
  it('every library progression names a drum pattern, bass line and chord rhythm that exist', () => {
    PRESETS.forEach(p => {
      if (p.feel.g !== null) expect(GROOVES.map(g => g.name)).toContain(p.feel.g);
      expect(BASSLINES.map(b => b[0])).toContain(p.feel.bass);
      expect(COMPS.map(c => c[0])).toContain(p.feel.gc);
      expect(COMPS.map(c => c[0])).toContain(p.feel.kc);
      expect(p.items.reduce((a, x) => a + x[2], 0) % 4).toBe(0); // whole bars
    });
    expect(PRESETS.length).toBeGreaterThanOrEqual(110);
    expect(new Set(GROOVES.map(g => g.name)).size).toBe(GROOVES.length);
    GROOVES.forEach(g => {
      expect([12, 16]).toContain(g.steps);
      expect(Object.values(g.tracks).some(t => t.some(v => v > 0))).toBe(true);
    });
  });
});

describe('key and chord basics', () => {
  it('spells degrees by the mode', () => {
    expect(PG.ivFor('major', 4)).toBe('3');
    expect(PG.ivFor('aeolian', 3)).toBe('b3');
    expect(PG.ivFor('major', 3)).toBe('b3'); // outside the key: the default spelling
    expect(PG.keyScale('major')).toBe('ionian');
    expect(PG.keyScale('nonsense')).toBe('ionian');
    expect(PG.chordRoot('Eb', { semi: 7, iv: '5', q: '7', b: 4 })).toBe('Bb');
  });
});

describe('suggestions and substitutes', () => {
  const P = state().prog; // C major with sevenths
  const V: ProgItem = { semi: 7, iv: '5', q: '7', b: 4 },
    I: ProgItem = { semi: 0, iv: '1', q: 'maj7', b: 4 };
  it('sends the dominant home first', () => {
    const n = PG.suggestNext(P, V);
    expect(n[0]).toMatchObject({ semi: 0, q: 'maj7', tag: 'resolve' });
    expect(n.length).toBeLessThanOrEqual(8);
    expect(n.some(o => o.semi === V.semi && o.q === V.q)).toBe(false);
  });
  it('offers borrowed chords and a secondary dominant after the tonic', () => {
    const tags = PG.suggestNext(P, I).map(o => o.tag);
    expect(tags).toContain('diatonic');
    expect(tags).toContain('borrowed');
    expect(tags).toContain('secondary');
  });
  it('gives a tritone substitute for a dominant, and chords to put in front', () => {
    const s = PG.substitutes(P, V);
    expect(s.some(o => o.semi === 1 && o.q === '7' && o.act === 'replace')).toBe(true);
    expect(s.some(o => o.act === 'before')).toBe(true);
    expect(s.length).toBeLessThanOrEqual(10);
  });
  it('never suggests the chord itself', () => {
    for (const mode of KEYMODES.map(k => k[0]))
      for (const sev of [true, false]) {
        const Q = state({}, { mode, sev }).prog;
        for (const d of PG.dia(Q)) {
          const it: ProgItem = { ...d, b: 4 };
          for (const o of [...PG.suggestNext(Q, it), ...PG.substitutes(Q, it)]) {
            expect(o.semi === it.semi && o.q === it.q).toBe(false);
            expect(T.CH[o.q]).toBeTruthy();
            expect(o.semi).toBeGreaterThanOrEqual(0);
            expect(o.semi).toBeLessThan(12);
          }
        }
      }
  });
});

describe('bass lines', () => {
  const P = state().prog,
    C: ProgItem = { semi: 0, iv: '1', q: 'maj7', b: 4 },
    F: ProgItem = { semi: 5, iv: '4', q: 'maj7', b: 4 };
  const line = (bass: string, B = 4, it = C, next: ProgItem | undefined = F) => PG.bassEvents({ ...P, bass }, it, next, B);
  it('every line starts inside the chord and never runs past it', () => {
    for (const [id] of BASSLINES)
      for (const B of [1, 2, 3, 4, 6, 8])
        for (const e of line(id, B)) {
          expect(e.at).toBeGreaterThanOrEqual(0);
          expect(e.at).toBeLessThan(B);
          expect(e.at + e.len).toBeLessThanOrEqual(B + 1e-9);
          expect(e.len).toBeGreaterThan(0);
        }
  });
  it('roots: one held note; quarters: one per beat', () => {
    expect(line('root')).toEqual([{ at: 0, m: 36, len: 4 }]);
    expect(line('quarters').map(e => e.m)).toEqual([36, 36, 36, 36]);
    expect(line('off')).toEqual([]);
  });
  it('walking: chord tones, then a half step into the next root', () => {
    expect(line('walking').map(e => e.m)).toEqual([36, 40, 43, 30]); // C E G, then a half step above the F it lands on
    expect(line('walking', 4, C, C).map(e => e.m)[3]).toBe(43); // same chord next: the fifth
  });
  it('keeps the root between E1 and D#2', () => {
    for (let pc = 0; pc < 12; pc++) {
      const m = PG.bassRoot(pc);
      expect(m % 12).toBe(pc);
      expect(m).toBeGreaterThanOrEqual(28);
      expect(m).toBeLessThanOrEqual(39);
    }
  });
});

describe('runs', () => {
  const ms = [60, 62, 64, 65, 67];
  it('orders the notes by pattern', () => {
    expect(PG.leadSeq(ms, 'up')).toEqual(ms);
    expect(PG.leadSeq(ms, 'down')).toEqual([67, 65, 64, 62, 60]);
    expect(PG.leadSeq(ms, 'updown')).toEqual([60, 62, 64, 65, 67, 65, 64, 62]);
    expect(PG.leadSeq(ms, 'thirds')).toEqual([60, 64, 62, 65, 64, 67]);
    expect(PG.leadSeq(ms, 'pedal')).toEqual([60, 62, 60, 64, 60, 65, 60, 67]);
    expect(PG.leadSeq([60], 'down')).toEqual([60]);
  });
  it('Random is the same every time for one chord and keeps every note', () => {
    const a = PG.leadSeq(ms, 'random', 3);
    expect(PG.leadSeq(ms, 'random', 3)).toEqual(a);
    expect(a[0]).toBe(60);
    expect(a.slice().sort()).toEqual(ms);
  });
  it('reads a typed pattern', () => {
    expect(PG.parseCustom('1 3, 5-8 x 0 23')).toEqual([1, 3, 5, 8]);
    expect(PG.parseCustom(null)).toEqual([]);
    expect(PG.parseCustom(Array(40).fill('1').join(' ')).length).toBe(32);
  });
  it('a custom arpeggio pattern counts chord degrees and skips ones the chord lacks', () => {
    const S = state({ inst: 'keys' }, { items: [{ semi: 0, iv: '1', q: 'maj', b: 4 }] });
    Object.assign(S.prog.parts.keys, { role: 'run', lead: 'arp', lpat: 'custom', lcustom: '1 3 5 7 8' });
    expect(PG.runSeqFor(ctx(S), 0, 'keys')).toEqual([60, 64, 67, 72]);
  });
  it('a custom scale pattern counts scale steps', () => {
    const S = state({ inst: 'keys' }, { items: [{ semi: 0, iv: '1', q: 'maj7', b: 4 }] });
    Object.assign(S.prog.parts.keys, { role: 'run', lead: 'scale', lpat: 'custom', lcustom: '1 2 3 8 9' });
    expect(PG.runSeqFor(ctx(S), 0, 'keys')).toEqual([60, 62, 64, 72, 74]);
  });
  it('picks the mode of the key for a chord in the key, and by chord type outside it', () => {
    const P = state().prog;
    expect(PG.chordScale(P, { semi: 2, iv: '2', q: 'm7', b: 4 })).toEqual({ root: 'D', id: 'dorian' });
    expect(PG.chordScale(P, { semi: 7, iv: '5', q: '7', b: 4 })).toEqual({ root: 'G', id: 'mixolydian' });
    expect(PG.chordScale(P, { semi: 1, iv: 'b2', q: '7', b: 4 }).id).toBe('mixolydian');
    expect(PG.chordScale({ ...P, mode: 'aeolian' }, { semi: 7, iv: '5', q: '7', b: 4 }).id).toBe('phrygdom');
  });
  it('lays a run out on the neck near the chord, starting on its root', () => {
    const S = state();
    Object.assign(S.prog.parts.guitar, { role: 'run', lead: 'arp' });
    S.prog.items.forEach((it, i) => {
      const L = PG.leadFor(ctx(S), i),
        rpc = T.pc(PG.chordRoot(S.prog.key, it));
      expect(L.part).toBe('guitar');
      expect(L.exact).toBe(true);
      expect(L.midis[0] % 12).toBe(rpc);
      expect(L.midis.every(m => L.pcs.has(m % 12))).toBe(true);
      expect(L.cells.every(([s, f]) => L.pcs.has((ctx(S).tuning.midi[s] + f) % 12))).toBe(true);
      const fr = L.cells.map(c => c[1]);
      expect(Math.max(...fr) - Math.min(...fr)).toBeLessThanOrEqual(4);
    });
  });
});

describe('chord shapes for a progression', () => {
  it('gives every chord a shape with the right notes, on each instrument', () => {
    for (const inst of ['guitar', 'bass', 'keys'] as const) {
      const S = state({ inst }),
        pv = PG.progVoicings(ctx(S));
      expect(pv.length).toBe(S.prog.items.length);
      pv.forEach((v, i) => {
        const it = S.prog.items[i],
          pc = T.pc(PG.chordRoot(S.prog.key, it)),
          set = new Set(T.CH[it.q].pcset.map(x => (x + pc) % 12));
        expect(v).toBeTruthy();
        expect(PG.vMidis(v).every(m => set.has(m % 12))).toBe(true);
      });
    }
  });
  it('keeps keyboard chords close together', () => {
    const S = state({ inst: 'keys' }),
      tops = PG.progVoicings(ctx(S)).map(v => Math.max(...PG.vMidis(v)));
    for (let i = 1; i < tops.length; i++) expect(Math.abs(tops[i] - tops[i - 1])).toBeLessThanOrEqual(7);
  });
  it('uses a shape you picked, for that instrument and tuning only', () => {
    const S = state(),
      c = ctx(S),
      it0 = S.prog.items[0],
      pc = T.pc(PG.chordRoot(S.prog.key, it0));
    const list = PG.guitarVoicings(c, pc, it0.q, { inv: false, open: true, mask: null }),
      pick = list[list.length - 1],
      frets = pick.frets.join(',');
    expect(PG.progVoicings(c)[0]).not.toEqual(pick);
    it0.vo = { [PG.vKey(c)]: frets };
    expect((PG.progVoicings(ctx(S))[0] as { frets: number[] }).frets.join(',')).toBe(frets);
    S.tun.guitar = 'dropd';
    expect(PG.ownVoicing(ctx(S), it0, pc)).toBeNull();
    // the guitar part still plays the picked shape while the keyboard is on screen
    S.tun.guitar = 'std';
    S.inst = 'keys';
    expect(PG.partChord(ctx(S), 'guitar', 0)).toEqual(pick.midi.slice().sort((a, b) => a - b));
  });
});

describe('the plan', () => {
  it('has bass and both parts for every chord, all inside the chord', () => {
    const S = state(),
      plan = PG.buildPlan(ctx(S));
    expect(plan.length).toBe(S.prog.items.length);
    plan.forEach((p, i) => {
      const B = S.prog.items[i].b;
      expect(p.bass.length).toBeGreaterThan(0);
      for (const part of ['guitar', 'keys']) expect(p.notes.some(n => n.part === part)).toBe(true);
      for (const n of p.notes) {
        expect(n.at).toBeGreaterThanOrEqual(0);
        expect(n.at).toBeLessThan(B);
        expect(n.ms.length).toBeGreaterThan(0);
      }
    });
  });
  it('a part that sits out plays nothing; a run plays single notes at its rate', () => {
    const S = state();
    S.prog.parts.keys.role = 'off';
    Object.assign(S.prog.parts.guitar, { role: 'run', lead: 'arp', lrate: '4' });
    S.prog.bass = 'off';
    const plan = PG.buildPlan(ctx(S));
    plan.forEach((p, i) => {
      expect(p.bass).toEqual([]);
      expect(p.notes.every(n => n.part === 'guitar' && n.run && n.ms.length === 1)).toBe(true);
      expect(p.notes.length).toBe(S.prog.items[i].b * 4);
    });
  });
  it('a custom rhythm is used for the chord it belongs to', () => {
    const S = state();
    S.prog.parts.keys.comp = 'custom';
    S.prog.items[0].rh = { keys: [2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].slice(0, R.stepsFor(S.prog.items[0].b)) };
    const k = PG.buildPlan(ctx(S))[0].notes.filter(n => n.part === 'keys');
    expect(k.map(n => n.at)).toEqual([0, 1]);
  });
});

describe('matches the original app', () => {
  // the code as it was in app.js, run with the same settings
  const src = readFileSync(new URL('./reference/prog.legacy.js', import.meta.url), 'utf8');
  const legacy = (S: AppState) =>
    new Function(
      'T',
      'S',
      'KEYMODES',
      'MAJORLIKE',
      'BASSLINES',
      'PARTS',
      'R',
      'compEvents',
      src +
        '; return { suggestNext, substitutes, progVoicings, bassEvents, chordScale, leadFor, leadSeq, customNote, runSeqFor, bassFor, partChord, buildPlan, plan: () => PLAN, dia, tri, guitarVoicings };'
    )(T, S, KEYMODES, MAJORLIKE, BASSLINES, PARTS, R, R.compEvents);

  const compare = (S: AppState) => {
    const L = legacy(S),
      c = ctx(S),
      P = S.prog,
      n = P.items.length;
    expect(plain(PG.dia(P))).toEqual(plain(L.dia()));
    expect(plain(PG.tri(P))).toEqual(plain(L.tri()));
    const pv = PG.progVoicings(c);
    expect(plain(pv)).toEqual(plain(L.progVoicings()));
    P.items.forEach((it, i) => {
      expect(plain(PG.suggestNext(P, it))).toEqual(plain(L.suggestNext(it)));
      expect(plain(PG.substitutes(P, it))).toEqual(plain(L.substitutes(it)));
      expect(PG.chordScale(P, it)).toEqual(L.chordScale(it));
      expect(plain(PG.bassEvents(P, it, P.items[(i + 1) % n], it.b))).toEqual(plain(L.bassEvents(it, P.items[(i + 1) % n], it.b)));
      expect(plain(PG.bassFor(c, i))).toEqual(plain(L.bassFor(i)));
      expect(plain(PG.leadFor(c, i))).toEqual(plain(L.leadFor(i)));
      for (const [part] of PARTS) {
        expect(plain(PG.leadFor(c, i, part, false))).toEqual(plain(L.leadFor(i, part, false)));
        expect(plain(PG.leadFor(c, i, part, true))).toEqual(plain(L.leadFor(i, part, true)));
        expect(PG.runSeqFor(c, i, part)).toEqual(L.runSeqFor(i, part));
        expect(PG.partChord(c, part, i, pv)).toEqual(L.partChord(part, i, L.progVoicings()));
      }
    });
    for (const [part] of PARTS) expect(PG.customNote(P.parts[part])).toBe(L.customNote(part));
    L.buildPlan();
    expect(plain(PG.buildPlan(c))).toEqual(plain(L.plan()));
  };

  const names = PRESETS.map(p => p.name);
  slow(
    'every library progression, on guitar, bass and keys',
    () => {
      PRESETS.forEach((p, k) => {
        const inst = (['guitar', 'bass', 'keys'] as const)[k % 3];
        const S = state(
          { inst },
          {
            mode: p.mode,
            key: ['C', 'Eb', 'F#', 'A', 'Bb', 'E'][k % 6],
            sev: k % 2 === 0,
            items: items(p.name, p.mode),
            bass: OLD_BASS[k % OLD_BASS.length][0]
          }
        );
        Object.assign(S.prog.parts.guitar, {
          role: ['chords', 'run', 'off'][k % 3],
          comp: COMPS[k % COMPS.length][0],
          lead: LEADS[k % LEADS.length][0],
          lpat: OLD_PATS[k % OLD_PATS.length][0],
          lrate: String(1 + (k % 4))
        });
        Object.assign(S.prog.parts.keys, {
          role: ['run', 'chords', 'chords'][k % 3],
          comp: COMPS[(k + 3) % COMPS.length][0],
          lead: LEADS[(k + 1) % LEADS.length][0],
          lpat: OLD_PATS[(k + 5) % OLD_PATS.length][0],
          lrate: String(1 + ((k + 2) % 4))
        });
        compare(S);
      });
    },
    120000
  );
  slow(
    'every bass line and every run pattern',
    () => {
      for (const inst of ['guitar', 'bass', 'keys'] as const)
        for (const [b] of OLD_BASS) {
          const S = state({ inst }, { bass: b, items: items(names[3]) });
          compare(S);
        }
      for (const inst of ['guitar', 'keys'] as const)
        for (const [lp] of OLD_PATS)
          for (const [ld] of LEADS) {
            const S = state({ inst });
            Object.assign(S.prog.parts.guitar, { role: 'run', lead: ld, lpat: lp, lcustom: '1 3 5 7 8 10 5 3' });
            Object.assign(S.prog.parts.keys, { role: 'run', lead: ld, lpat: lp, lcustom: '1 2 3 5 8 9 12 15 22' });
            compare(S);
          }
    },
    120000
  );
  it('other tunings, a short neck, odd bar lengths, custom rhythms and picked shapes', () => {
    for (const tun of T.TUNINGS.guitar.map(t => t.id)) {
      const S = state(
        { frets: 12 },
        { mode: 'aeolian', key: 'A', items: items(names[7], 'aeolian').map((it, i) => ({ ...it, b: [4, 2, 3, 1, 6, 8][i % 6] })) }
      );
      S.tun.guitar = tun;
      S.prog.parts.guitar.comp = 'custom';
      S.prog.parts.keys.comp = 'custom';
      S.prog.items.forEach((it, i) => {
        it.rh = {
          guitar: R.styleToPattern(COMPS[(i + 2) % COMPS.length][0], it.b),
          keys: R.styleToPattern('eighths', it.b).map((v, j) => (j % 3 ? v : 2))
        };
      });
      // pick a shape for the first two chords, one from each list
      const L = legacy(S);
      S.prog.items.slice(0, 2).forEach((it, i) => {
        const vs = L.guitarVoicings(T.pc(T.spell(S.prog.key, it.iv)), it.q, { inv: i === 0, open: true, mask: null });
        if (vs.length) it.vo = { ['guitar:' + tun]: vs[vs.length - 1].frets.join(',') };
      });
      compare(S);
      S.inst = 'keys';
      compare(S);
    }
    for (const tun of T.TUNINGS.bass.map(t => t.id)) {
      const S = state({ inst: 'bass' }, { bass: 'walking' });
      S.tun.bass = tun;
      compare(S);
    }
  }, 120000);
});
