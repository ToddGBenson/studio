// Damaged or outdated saves: whatever is in the browser's storage, the settings load into something every page can draw,
// and the saved lists keep only whole items.
import { describe, it, expect } from 'vitest';
import * as CH from '../src/chrome';
import * as ACTS from '../src/actions';
import * as PN from '../src/panels';
import * as STG from '../src/stage';
import * as IM from '../src/improv';
import * as RD from '../src/reading';
import * as WR from '../src/write';
import * as EXV from '../src/exview';
import { DEF, loadState, cleanSaved, cleanItems, cleanGroove, store, type AppState, type View, type Inst } from '../src/state';
import { GROOVES, TRACKS, IMP_SHEETS, READ_TOPICS, READ_DRILLS, WRITE_IDEAS } from '../src/data';
import type { NowPlaying } from '../src/play';

const idle: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
const ctx: PN.PanelCtx = {
  shapes: [],
  arps: [],
  progs: [],
  grooves: [],
  sounds: [],
  builder: null,
  canUndo: false,
  pvReg: 'all',
  pvInv: false,
  libQuery: '',
  progName: '',
  grooveName: '',
  soundName: '',
  shapeName: ''
};
const VIEWS: View[] = [
    'chords',
    'scales',
    'arpeggios',
    'progressions',
    'improvise',
    'reading',
    'exercises',
    'write',
    'jam',
    'notebook',
    'rhythm'
  ],
  INSTS: Inst[] = ['guitar', 'bass', 'keys'];
/** Everything a page draws from, on every page and instrument. */
function drawAll(S0: AppState): void {
  VIEWS.forEach(view =>
    INSTS.forEach(inst => {
      const S = { ...S0, view, inst },
        M = ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [] });
      STG.stage(S, idle);
      // the Improvise page: its lane and cards, legend, and every reference sheet, with a lick on show
      const imp: IM.ImpNow = { playing: false, idx: -1, beat: -1, lick: 0 };
      STG.stage(S, idle, 0);
      IM.top(S, imp);
      IM.legend(S, imp);
      IMP_SHEETS.forEach(([sheet]) => IM.ref({ ...S, imp: { ...S.imp, sheet } }, imp, true));
      // the Reading page: every topic and every drill, with a question up, and the session key's pop-over
      const readAs = (read: Partial<AppState['read']>): void => {
        const X = { ...S, read: { ...S.read, ...read } },
          R = RD.newRead();
        if (RD.quizOn(X)) RD.ensure(X, R, 0.5, 0);
        STG.stage(X, idle, -1, R);
        RD.top(X, R, { w: 700, step: -1, idx: -1 });
        RD.under(X, R);
        RD.roots(X);
      };
      // the Write page: every idea of both halves
      if (view === 'write')
        WRITE_IDEAS.forEach(([half, , id]) => {
          const X = {
              ...S,
              write: { ...S.write, half, pidea: half === 'prog' ? id : S.write.pidea, sidea: half === 'solo' ? id : S.write.sidea }
            },
            W = WR.newWrite();
          STG.stage(X, idle, -1, undefined, W);
          WR.top(X, W, null, false);
          WR.top(X, W, { tag: 'after', idx: 0 }, true);
          WR.roots(X);
        });
      if (view === 'reading') {
        readAs({});
        READ_TOPICS.forEach(([topic]) => readAs({ topic, mode: 'learn' }));
        READ_DRILLS.forEach(([drill]) => readAs({ drill, mode: 'quiz' }));
      }
      // the Exercises page: each hand, on this instrument and on the drums, written out and ready to play
      if (view === 'exercises')
        (['l', 'r', 'b'] as const).forEach(hand =>
          [false, true].forEach(drums => {
            const X = { ...S, ex: { ...S.ex, hand, drums } };
            STG.stage(X, idle);
            CH.roots(X, M);
            EXV.top(X, idle, 600, '2026-12-22');
            EXV.top(X, idle, 320, '2026-12-22');
            EXV.playOf(X);
          })
        );
      RD.keyPop(S, true, 'chords');
      RD.keyPop(S, true, 'sig');
      CH.rig(S, M);
      CH.session(S, M, idle);
      CH.roots(S, M);
      CH.noDrawer(S, M);
      CH.underInst(S, M);
      PN.chords(S);
      PN.scales(S, ctx);
      PN.prog(S, ctx, -1);
      PN.mix(S, ctx);
      PN.drums(S, ctx);
      PN.repertoire(S, ctx);
      PN.rigPage(S, ctx);
      PN.chordPop(S, ctx, 'voicing');
    })
  );
}
const BAD: [string, unknown][] = [
  ['a root that is no note', { root: 'X' }],
  ['an unknown instrument', { inst: 'banjo' }],
  ['an unknown page', { view: 'nope' }],
  ['an unknown scale', { scale: 'zzz' }],
  ['an unknown label and tuning', { lab: 'q', tun: { guitar: 'zzz', bass: 7 } }],
  ['frets as text', { frets: 'a' }],
  ['900 frets', { frets: 900 }],
  ['numbers as junk', { vsel: 'x', rstart: null, rwidth: 99, aw: -4, rswing: 'x', gtempo: 1e9 }],
  ['chords that are empty objects', { prog: { items: [{}] } }],
  ['chords as text', { prog: { items: 'x' } }],
  [
    'a chord of an unknown type',
    {
      prog: {
        items: [
          { semi: 0, iv: '1', q: 'nope', b: 4 },
          { semi: 7, iv: 'zz', q: 'maj', b: 'x' }
        ]
      }
    }
  ],
  ['a key that is no note', { prog: { key: 'Q' } }],
  [
    'junk Reading choices',
    { view: 'reading', read: { mode: 5, topic: 'zz', pos: '99', pat: [], ksig: 'M:99', drill: {}, clef: 'x', spots: { a: 'b', c: [1] } } }
  ],
  ['Reading settings as text', { view: 'reading', read: 'x' }],
  ['Exercises settings as text', { view: 'exercises', ex: 'x' }],
  [
    'junk Exercises choices',
    {
      view: 'exercises',
      ex: {
        hand: 9,
        drums: 'x',
        pick: { 'guitar:l': 'zz', 'keys:r': 5, x: 'chrom' },
        opt: { 'guitar:chrom': { v: { route: 9 }, pos: 'x', str: 99, key: -1, bpm: 'fast' }, 'bass:im': 7 },
        loop: 'x',
        up: 1,
        by: 99,
        every: -1,
        top: 'x',
        log: { 'guitar:chrom': 'x', zz: { best: 9, day: 'x' } }
      }
    }
  ],
  [
    'Exercises choices the instrument does not have',
    {
      view: 'exercises',
      frets: 12,
      tun: { guitar: 'dropd' },
      ex: {
        pick: { 'guitar:l': 'barre', 'guitar:r': 'arp', 'guitar:b': 'frag' },
        opt: {
          'guitar:barre': { v: { kind: 'chord' }, pos: 24 },
          'guitar:arp': { v: { over: 'am', pat: 'zz' } },
          'guitar:frag': { v: { shape: 'zz' }, key: 11, pos: 30 }
        }
      }
    }
  ],
  ['a Reading position the neck does not have', { view: 'reading', frets: 12, read: { mode: 'quiz', pos: '20', drill: 'find' } }],
  ['a selected chord past the end', { prog: { sel: 99 } }],
  ['an unknown mode, bass line and follow', { prog: { mode: 'zz', bass: 'zz', follow: 'zz' } }],
  [
    'unknown backing choices',
    { prog: { parts: { guitar: { role: 'zz', comp: 'zz', lead: 3, lpat: null, lrate: 'x', lcustom: 5 }, keys: 'x' } } }
  ],
  ['a junk mix', { prog: { mix: { master: 'x', guitar: { v: 'loud', m: 'yes' }, drums: null } } }],
  ['a groove with no grid', { groove: { tracks: {} } }],
  ['a groove with short and junk rows', { groove: { name: 5, steps: 16, tracks: { kick: [1, 'x', 9], snare: 'x' } } }],
  ['a huge groove', { groove: { steps: 1e7, tracks: {} } }],
  ['an unknown keyboard voicing', { kv: 'zz', vsel: 999 }],
  ['junk edits', { edits: { x: 5, y: { off: 'a', add: [] }, z: { off: ['1:2'], add: ['3:4'] } } }],
  ['an unknown position', { spos: 'zz', apos: 9 }],
  [
    'Improvise choices that are unknown',
    { imp: { notes: 'zz', pos: 'zz', ahead: 'yes', pass: 3, lab: 'q', drill: 'zz', sheet: 'zz', ref: 'zz' } }
  ],
  ['Improvise choices as text, and a position past the end', { imp: 'x' }],
  ['an Improvise position past the end of the neck', { imp: { pos: '99' }, view: 'improvise' }],
  ['no Improvise choices', { imp: null }],
  ['no progression', { prog: null }],
  ['junk sounds', { sound: { guitar: { preset: 'clean', tone: 'x', sustain: null }, bass: 'x', keys: { preset: 'nope' } } }],
  ['text', 'hello'],
  ['a list', [1, 2]],
  ['a number', 7],
  ['a prototype key', JSON.parse('{"__proto__":{"view":"nope"},"prog":{"__proto__":{"items":"x"}}}')]
];

describe('damaged saved settings', () => {
  BAD.forEach(([name, saved]) =>
    it('loads and draws every page with ' + name, () => {
      const S = loadState(JSON.parse(JSON.stringify(saved)));
      expect(() => drawAll(S)).not.toThrow();
      expect(VIEWS).toContain(S.view);
      expect(INSTS).toContain(S.inst);
      expect(Array.isArray(S.prog.items)).toBe(true);
      TRACKS.forEach(([id]) => expect(S.groove.tracks[id]).toHaveLength(S.groove.steps));
    })
  );
  it('keeps what is sound and replaces only what is not', () => {
    const s = loadState({
      root: 'F#',
      scale: 'zzz',
      frets: 22,
      prog: {
        key: 'Bb',
        mode: 'zz',
        tempo: 140,
        items: [{ semi: 0, iv: '1', q: 'maj7', b: 2 }, {}, { semi: 7, iv: 'zz', q: '7', b: 4, vo: { a: 'x' }, rh: { guitar: [1, 0] } }]
      }
    });
    expect([s.root, s.scale, s.frets, s.prog.key, s.prog.mode, s.prog.tempo]).toEqual(['F#', DEF.scale, 22, 'Bb', DEF.prog.mode, 140]);
    expect(s.prog.items).toEqual([
      { semi: 0, iv: '1', q: 'maj7', b: 2 },
      { semi: 7, iv: '5', q: '7', b: 4, vo: { a: 'x' }, rh: { guitar: [1, 0] } }
    ]);
    expect(s.edits).toEqual({});
    expect(loadState({ edits: { z: { off: ['1:2'], add: [] }, bad: 5 } }).edits).toEqual({ z: { off: ['1:2'], add: [] } });
    expect(Object.getPrototypeOf(loadState(JSON.parse('{"__proto__":{"zz":1}}')))).toBe(Object.prototype);
  });
  it('Improvise: each choice that is sound is kept, each that is not goes back to its default', () => {
    const good = { notes: 'blues', pos: '3', ahead: false, pass: false, lab: 'chord', drill: 'rhythm', sheet: 'licks', ref: 'shut' };
    expect(loadState({ imp: good }).imp).toEqual(good);
    expect(loadState({ imp: { ...good, notes: 'zz', ref: 'open' } }).imp).toEqual({ ...good, notes: DEF.imp.notes, ref: 'open' });
    expect(loadState({ imp: { ...good, pos: 'x', ahead: 'no', drill: 5 } }).imp).toEqual({
      ...good,
      pos: 'all',
      ahead: DEF.imp.ahead,
      drill: DEF.imp.drill
    });
    expect(loadState({ imp: { pos: -1 } }).imp.pos).toBe('all');
    expect(loadState({ imp: { pos: '123' } }).imp.pos).toBe('all');
    expect(loadState({}).imp).toEqual(DEF.imp);
    expect(loadState({ view: 'improvise' }).view).toBe('improvise');
    // a save from before the page existed loads with its defaults, and nothing else changes
    const old = JSON.parse(JSON.stringify(DEF));
    delete old.imp;
    expect(loadState(old)).toEqual(DEF);
  });
  it('a sound default save is left exactly as it was', () => {
    expect(loadState(JSON.parse(JSON.stringify(DEF)))).toEqual(DEF);
  });
});

describe('saved lists', () => {
  it('keep whole items and leave out the rest', () => {
    const good = {
      shapes: [
        { kind: 'scale', inst: 'guitar', tun: 'std', frets: 17, root: 'C', cells: ['1:2'], scale: 'dorian', name: 'Mine', at: 1, id: 's1' },
        { kind: 'arp', inst: 'keys', tun: null, frets: 17, root: 'A', cells: [], arp: 'm7', name: 'A', at: 2, id: 's2' }
      ],
      arps: [{ id: 'u1', name: 'Quartal', iv: ['4', 'b7'] }],
      progs: [{ name: 'P', key: 'C', mode: 'major', items: [{ semi: 0, iv: '1', q: 'maj', b: 4 }], tempo: 100 }],
      grooves: [{ ...GROOVES[0], name: 'G' }],
      sounds: [{ name: 'S', part: 'guitar', s: { ...DEF.sound.guitar } }],
      jams: [],
      sheets: [{ id: 'w1', name: 'Sweep', inst: 'guitar', tun: 'std', n: 6, notes: ['0:5', '1:7', '0:5'], fg: [1, 3, 1], root: 0, at: 3 }]
    };
    expect(cleanSaved(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const bad = cleanSaved({
      shapes: [
        null,
        5,
        { kind: 'zz' },
        { ...good.shapes[0], root: 'X' },
        { ...good.shapes[0], cells: 'x' },
        { ...good.shapes[0], scale: 'nope' }
      ],
      arps: [{ id: 'u1', name: 'x', iv: ['zz'] }, { id: 'u2', name: 'x', iv: [] }, 'x'],
      progs: [
        { name: 'P', key: 'C', mode: 'major', items: [{}] },
        { name: 'P', key: 'Q', mode: 'major', items: good.progs[0].items },
        { key: 'C' }
      ],
      grooves: [{ steps: 5 }, 'x'],
      sounds: [
        { name: 'S', part: 'banjo', s: {} },
        { name: 'S', part: 'guitar', s: { preset: 'nope' } }
      ],
      jams: [null, 'x', { name: 'J' }, { name: 'J', key: 'C', mode: 'major', items: [{ semi: 40, q: 'maj' }] }],
      sheets: [
        null,
        'x',
        { id: 'w' },
        { ...good.sheets[0], notes: ['9:9'] },
        { ...good.sheets[0], tun: 'nope' },
        { ...good.sheets[0], notes: [] }
      ]
    });
    expect(bad).toEqual({ shapes: [], arps: [], progs: [], grooves: [], sounds: [], jams: [], sheets: [] });
    expect(cleanSaved({ shapes: 'x', arps: null, progs: 7 })).toEqual({
      shapes: [],
      arps: [],
      progs: [],
      grooves: [],
      sounds: [],
      jams: [],
      sheets: []
    });
  });
  it('mend a progression and a groove piece by piece', () => {
    expect(cleanItems('x', [{ semi: 0, iv: '1', q: 'maj', b: 4 }])).toHaveLength(1);
    expect(
      cleanItems([
        { semi: 12, q: 'maj' },
        { semi: 1.5, q: 'maj' }
      ])
    ).toEqual([]);
    const g = cleanGroove({ steps: 12, tracks: { kick: [1, 2, 3, 'x'] } })!;
    expect([g.steps, g.tracks.kick, g.name]).toEqual([12, [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Groove']);
    expect(cleanGroove(null)).toBeNull();
  });
});

describe('storage that does not save', () => {
  it('tells the app instead of failing silently', () => {
    let told = 0;
    store.failed = () => {
      told++;
    };
    (globalThis as { localStorage?: unknown }).localStorage = {
      setItem: () => {
        throw new Error('full');
      },
      getItem: () => null
    };
    store.set('x', 1);
    expect(told).toBe(1);
    expect(store.get('x', 'd')).toBe('d');
    delete (globalThis as { localStorage?: unknown }).localStorage;
    store.failed = null;
  });
});
