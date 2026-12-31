// Scales and arpeggios on the instrument: positions, the notes on show, switching notes off and on, run order, saved shapes —
// checked directly, and against the code as it was in the original app.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import * as SH from '../src/shapes';
import { leadSeq } from '../src/prog';
import { T } from '../src/theory';
import { clone, DEF, type AppState } from '../src/state';
import { SYSTEMS, RUN_PATS, LPATS } from '../src/data';

const state = (over: Partial<AppState> = {}): AppState => Object.assign(clone(DEF), { view: 'scales' }, over);
const plain = (x: unknown) =>
  JSON.parse(JSON.stringify(x, (_k, v) => (v instanceof Set ? [...v] : v instanceof Map ? [...v] : v === undefined ? null : v)));
const midiOf = (S: AppState, key: string) => {
  if (key[0] === 'k') return +key.slice(2);
  const [s, f] = key.split(':').map(Number);
  return SH.tuningOf(S).midi[s] + f;
};

describe('positions', () => {
  it('uses CAGED and Segovia only where they apply', () => {
    expect(SH.scaleSys(state({ ssys: 'caged' }))).toBe('caged');
    expect(SH.scaleSys(state({ ssys: 'caged', tun: { guitar: 'dropd', bass: 'std4' } }))).toBe('nps');
    expect(SH.scaleSys(state({ ssys: 'segovia', inst: 'bass' }))).toBe('nps');
    expect(SH.scaleSys(state({ ssys: 'segovia', tun: { guitar: 'dadgad', bass: 'std4' } }))).toBe('segovia');
  });
  it('every cell of a scale position is a note of the scale', () => {
    for (const ssys of SYSTEMS.map(x => x[0]))
      for (const scale of ['ionian', 'dorian', 'minpent', 'blues', 'harmmin']) {
        const S = state({ ssys, scale, root: 'A' }),
          t = SH.tuningOf(S),
          pcs = new Set(T.SC[scale].semis.map(x => (x + 9) % 12)),
          pl = SH.scalePosList(S);
        expect(pl.length).toBeGreaterThan(0);
        for (const p of pl)
          for (const [s, f] of p.cells) {
            expect(pcs.has((t.midi[s] + f) % 12)).toBe(true);
            expect(f).toBeLessThanOrEqual(S.frets);
          }
      }
  });
  it('a fret range shows those frets, plus open strings when it starts at the nut', () => {
    const S = state({ spos: 'range', rstart: 5, rwidth: 4, scale: 'ionian', root: 'C' });
    expect(SH.scaleCells(S).cells.every(([, f]) => f >= 5 && f <= 8)).toBe(true);
    S.rstart = 1;
    expect(SH.scaleCells(S).cells.some(([, f]) => f === 0)).toBe(true);
  });
  it('an arpeggio position stays inside its width', () => {
    const S = state({ arp: 'maj7', apos: '1', aw: 4 }),
      p = SH.arpCells(S),
      fr = p.cells.map(c => c[1]);
    expect(p.all).toBe(false);
    expect(Math.max(...fr) - Math.min(...fr)).toBeLessThan(4 + 1);
    expect(p.label).toMatch(/^position 2 · frets/);
    S.apos = 'all';
    expect(SH.arpCells(S).label).toBe('whole neck');
  });
  it('draws CAGED boxes over the whole neck and a chord form inside one position', () => {
    const S = state({ ssys: 'caged', scale: 'ionian', spos: 'all' });
    expect(SH.scaleOverlay(S, SH.scaleCells(S)).length).toBe(SH.scalePosList(S).length);
    S.spos = '1';
    const ov = SH.scaleOverlay(S, SH.scaleCells(S));
    expect(ov[0].cur).toBe(true);
    expect(ov[1].halo!.length).toBeGreaterThan(2);
    S.sov = false;
    expect(SH.scaleOverlay(S, SH.scaleCells(S))).toEqual([]);
  });
});

describe('switching notes off and on', () => {
  it('a tap switches a note off, a second tap brings it back', () => {
    const S = state({ spos: '0' }),
      N0 = SH.noteSel(S, 'scale'),
      k = N0.base[3].key,
      m = N0.base[3].m;
    expect(N0.edited).toBe(false);
    expect(SH.toggleNote(S, 'scale', m, k)).toBe('off');
    const N1 = SH.noteSel(S, 'scale');
    expect(N1.active.some(x => x.key === k)).toBe(false);
    expect(N1.ex.map(x => x.key)).toEqual([k]);
    expect(N1.edited).toBe(true);
    expect(SH.toggleNote(S, 'scale', m, k)).toBe('on');
    expect(S.edits).toEqual({});
  });
  it('a note of the scale outside the position can be added; a note outside the scale changes nothing', () => {
    const S = state({ spos: '0', scale: 'ionian', root: 'C' }),
      N = SH.noteSel(S, 'scale'),
      t = SH.tuningOf(S);
    let add = '',
      out = '';
    for (let f = 0; f <= S.frets; f++) {
      const k = '0:' + f,
        pc = (t.midi[0] + f) % 12;
      if (!N.baseKeys.has(k) && N.pcs.has(pc) && !add) add = k;
      if (!N.pcs.has(pc) && !out) out = k;
    }
    expect(SH.toggleNote(S, 'scale', midiOf(S, add), add)).toBe('on');
    expect(SH.noteSel(S, 'scale').added.map(x => x.key)).toEqual([add]);
    expect(SH.toggleNote(S, 'scale', midiOf(S, out), out)).toBe('outside');
    expect(SH.toggleNote(S, 'scale', midiOf(S, add), add)).toBe('off');
    expect(S.edits).toEqual({});
  });
  it('choices are kept per position and forgotten on reset', () => {
    const S = state({ spos: '0' }),
      a = SH.noteSel(S, 'scale').base[0];
    SH.toggleNote(S, 'scale', a.m, a.key);
    S.spos = '1';
    expect(SH.noteSel(S, 'scale').edited).toBe(false);
    S.spos = '0';
    expect(SH.noteSel(S, 'scale').edited).toBe(true);
    SH.resetNotes(S, 'scale');
    expect(SH.noteSel(S, 'scale').edited).toBe(false);
  });
  it('keeps only the 80 most recent sets of choices', () => {
    const S = state();
    for (let i = 0; i < 90; i++) S.edits['old' + i] = { off: ['0:0'], add: [] };
    const a = SH.noteSel(S, 'scale').base[0];
    SH.toggleNote(S, 'scale', a.m, a.key);
    expect(Object.keys(S.edits).length).toBe(80);
    expect(S.edits[SH.selSig(S, 'scale')]).toBeTruthy();
    expect(S.edits.old0).toBeUndefined();
  });
});

describe('the order a run plays', () => {
  it('goes up and back, one spot per pitch, and ends where it began when played once', () => {
    const S = state({ spos: '0', rpat: 'updown' }),
      seq = SH.runNotes(S, 'scale', false),
      once = SH.runNotes(S, 'scale', true);
    const ms = [...new Set(SH.noteSel(S, 'scale').active.map(x => x.m))].sort((a, b) => a - b);
    expect(seq.map(x => x.m)).toEqual(leadSeq(ms, 'updown'));
    expect(once.length).toBe(seq.length + 1);
    expect(once[once.length - 1].m).toBe(once[0].m);
  });
  it('over the whole neck runs from the lowest root to the highest', () => {
    const S = state({ spos: 'all', rpat: 'up', root: 'G' }),
      seq = SH.runNotes(S, 'scale');
    expect(seq[0].m % 12).toBe(7);
    expect(seq[seq.length - 1].m % 12).toBe(7);
  });
  it('is empty when every note is switched off', () => {
    const S = state({ inst: 'keys' });
    for (const x of SH.noteSel(S, 'scale').base) SH.toggleNote(S, 'scale', x.m, x.key);
    expect(SH.runNotes(S, 'scale')).toEqual([]);
  });
});

describe('saved shapes', () => {
  it('saves the shape on show and opens it again exactly', () => {
    const S = state({ spos: '2', ssys: 'caged', scale: 'dorian', root: 'D', rpat: 'thirds', rspeed: 'fast', rswing: 0.3 }),
      list: SH.SavedShape[] = [];
    const a = SH.noteSel(S, 'scale').base[1];
    SH.toggleNote(S, 'scale', a.m, a.key);
    const cells = SH.shapeNow(S, 'scale').cells;
    expect(SH.saveShape(S, 'scale', list, '  My Dorian  ', 5, 'id1')).toEqual({ name: 'My Dorian', updated: false });
    expect(list[0]).toMatchObject({
      id: 'id1',
      at: 5,
      name: 'My Dorian',
      kind: 'scale',
      scale: 'dorian',
      spos: '2',
      ssys: 'caged',
      rpat: 'thirds'
    });
    const S2 = state({ inst: 'keys', view: 'chords' });
    expect(SH.shapeProblem(list[0])).toBeNull();
    SH.openShape(S2, list[0]);
    expect(S2).toMatchObject({
      inst: 'guitar',
      root: 'D',
      scale: 'dorian',
      spos: '2',
      ssys: 'caged',
      rpat: 'thirds',
      rspeed: 'fast',
      rswing: 0.3
    });
    expect(SH.shapeNow(S2, 'scale').cells).toEqual(cells);
    expect(SH.shapeList(S2, 'scale', list, '').savedAs).toBe('My Dorian');
  });
  it('saving under the same name replaces, keeping its id; with no name typed one is offered', () => {
    const S = state(),
      list: SH.SavedShape[] = [];
    SH.saveShape(S, 'scale', list, 'Warm-up', 1, 'a');
    S.root = 'E';
    expect(SH.saveShape(S, 'scale', list, 'warm-UP', 2, 'b')).toEqual({ name: 'warm-UP', updated: true });
    expect(list.length).toBe(1);
    expect(list[0]).toMatchObject({ id: 'a', root: 'E', at: 2 });
    expect(SH.saveShape(S, 'scale', list, '', 3, 'c')!.name).toBe(SH.shapeDefaultName(S, 'scale'));
    expect(SH.saveShape(state({ arp: 'udraft' }), 'arp', list, 'x', 4, 'd')).toBeNull();
  });
  it('describes a shape and refuses one whose arpeggio is gone', () => {
    const S = state({ inst: 'bass', arp: 'm7', apos: '0', root: 'A' }),
      o = SH.shapeNow(S, 'arp');
    expect(SH.shapeTitle(o)).toBe('Am7 arpeggio');
    expect(SH.shapeDesc(o)).toMatch(/^Bass, .* · frets \d+–\d+ · \d+ notes$/);
    expect(SH.shapeProblem({ ...o, arp: 'gone' })).toMatch(/deleted/);
    expect(SH.shapeTitle({ ...o, arp: 'gone' })).toBe('A (deleted arpeggio) arpeggio');
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/shapes.legacy.js', import.meta.url), 'utf8');
  /** The old code over its own copy of the settings; taps, toasts and page changes are written to log. */
  function legacy(S: AppState, SHAPES: SH.SavedShape[], log: unknown[][]) {
    return new Function(
      'S',
      'T',
      'tuning',
      'rootPc',
      'leadSeq',
      'SYSTEMS',
      'RUN_PATS',
      'SHAPES',
      'store',
      'toast',
      '$',
      'A',
      'render',
      'runKind',
      'NOW',
      'stopAll',
      'go',
      'Date',
      'Math',
      src +
        '; return { scaleSys, scalePosList, scaleOverlay, scaleCells, arpCells, selSig, noteSel, noteClick, runNotes, shapeNow, shapeKey, shapeTitle, shapeDesc, shapeDefaultName, shapesData, saveShape, loadShape, CHAR, setName: v => { shapeName = v; } };'
    )(
      S,
      T,
      () => SH.tuningOf(S),
      () => T.pc(S.root),
      leadSeq,
      SYSTEMS,
      RUN_PATS,
      SHAPES,
      { set: () => {} },
      (m: string) => {
        log.push(['toast', m]);
      },
      () => null,
      {
        play: (ms: number[]) => {
          log.push(['play', ms[0]]);
        }
      },
      () => {
        log.push(['render']);
      },
      () => (S.view === 'scales' ? 'scale' : S.view === 'arpeggios' ? 'arp' : null),
      { playing: null },
      () => {},
      (v: AppState['view']) => {
        S.view = v;
      },
      { now: () => 1000 },
      Object.assign(Object.create(Math), { random: () => 0.5 })
    );
  }
  const compareView = (S: AppState, kind: SH.ShapeKind) => {
    const L = legacy(S, [], []);
    expect(SH.scaleSys(S)).toBe(L.scaleSys());
    expect(SH.selSig(S, kind)).toBe(L.selSig(kind));
    const N = SH.noteSel(S, kind);
    expect(plain(N)).toEqual(plain(L.noteSel(kind)));
    if (kind === 'scale') {
      expect(plain(SH.scalePosList(S))).toEqual(plain(L.scalePosList()));
      const p = SH.scaleCells(S);
      expect(plain(p)).toEqual(plain(L.scaleCells()));
      expect(plain(SH.scaleOverlay(S, p))).toEqual(plain(L.scaleOverlay(L.scaleCells())));
    } else expect(plain(SH.arpCells(S))).toEqual(plain(L.arpCells()));
    for (const once of [true, false]) expect(plain(SH.runNotes(S, kind, once))).toEqual(plain(L.runNotes(kind, once)));
    const o = SH.shapeNow(S, kind);
    expect(plain(o)).toEqual(plain(L.shapeNow(kind)));
    expect(SH.shapeKey(o)).toBe(L.shapeKey(o));
    expect(SH.shapeTitle(o)).toBe(L.shapeTitle(o));
    expect(SH.shapeDesc(o)).toBe(L.shapeDesc(o));
    expect(SH.shapeDefaultName(S, kind)).toBe(L.shapeDefaultName(kind));
  };
  const insts: Partial<AppState>[] = [
    { inst: 'guitar' },
    { inst: 'guitar', tun: { guitar: 'dropd', bass: 'std4' } },
    { inst: 'guitar', tun: { guitar: 'dadgad', bass: 'std4' }, frets: 12 },
    { inst: 'bass' },
    { inst: 'keys' }
  ];

  slow(
    'every scale, in each system and position, on each instrument',
    () => {
      let k = 0;
      for (const sc of T.SCALES)
        for (const over of insts)
          for (const ssys of SYSTEMS.map(x => x[0]))
            for (const spos of ['all', '0', '2', '9', 'range']) {
              k++;
              const S = state({
                ...over,
                scale: sc.id,
                ssys,
                spos,
                root: ['C', 'F#', 'Bb', 'E'][k % 4],
                rstart: 1 + (k % 7),
                rwidth: 3 + (k % 4),
                rpat: LPATS[k % RUN_PATS.length][0],
                sov: k % 5 !== 0
              });
              // Segovia's own fingerings replaced the original app's made-up ones; tests/segovia.test.ts covers them
              if (SH.scaleSys(S) === 'segovia' && SH.segoviaOwn(S)) continue;
              compareView(S, 'scale');
            }
    },
    240000
  );
  it('every arpeggio, in each position and width', () => {
    let k = 0;
    for (const ch of T.CHORDS)
      for (const over of insts)
        for (const apos of ['all', '0', '3']) {
          k++;
          compareView(
            state({
              ...over,
              view: 'arpeggios',
              arp: ch.id,
              apos,
              aw: 3 + (k % 4),
              root: ['A', 'Eb', 'G', 'C#'][k % 4],
              rpat: RUN_PATS[k % RUN_PATS.length][0]
            }),
            'arp'
          );
        }
    compareView(state({ view: 'arpeggios', arp: 'nothere' }), 'arp');
  }, 240000);
  it('tapping notes: the same choices, sounds and redraws', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (const over of insts)
      for (const view of ['scales', 'arpeggios', 'chords'] as const)
        for (const pos of ['all', '1']) {
          const mk = () => state({ ...over, view, spos: pos, apos: pos, scale: 'minpent', arp: 'm7' });
          const S1 = mk(),
            S2 = mk(),
            l1: unknown[][] = [],
            l2: unknown[][] = [],
            L = legacy(S1, [], l1),
            kind = view === 'scales' ? 'scale' : view === 'arpeggios' ? 'arp' : null;
          for (let j = 0; j < 60; j++) {
            const key =
                S2.inst === 'keys'
                  ? 'k:' + (40 + Math.floor(rnd() * 40))
                  : Math.floor(rnd() * SH.tuningOf(S2).midi.length) + ':' + Math.floor(rnd() * 9),
              m = midiOf(S2, key);
            L.noteClick(m, key);
            const r = kind ? SH.toggleNote(S2, kind, m, key) : 'outside';
            if (r !== 'off') l2.push(['play', m]);
            if (r !== 'outside') l2.push(['render']);
            expect(S2.edits).toEqual(S1.edits);
          }
          expect(l2).toEqual(l1);
          expect(l1.length).toBeGreaterThan(30);
          if (kind) compareView(S2, kind);
        }
  });
  it('saving, listing and opening shapes', () => {
    const id = 'sh' + (1000).toString(36) + (0.5).toString(36).slice(2, 6);
    const setups: Partial<AppState>[] = [
      { scale: 'dorian', spos: '1', ssys: 'caged', root: 'D' },
      { scale: 'blues', spos: 'range', rstart: 3, rwidth: 5 },
      { inst: 'keys', scale: 'lydian', root: 'F' },
      { view: 'arpeggios', arp: 'maj7', apos: '2', aw: 5, inst: 'bass' },
      { view: 'arpeggios', arp: '7', apos: 'all', tun: { guitar: 'dadgad', bass: 'std4' } },
      { view: 'arpeggios', arp: 'udraft' },
      { scale: 'ionian', spos: 'all', ssys: 'segovia' }
    ];
    const old: SH.SavedShape[] = [],
      now: SH.SavedShape[] = [],
      l1: unknown[][] = [],
      l2: unknown[][] = [];
    setups.forEach((over, i) => {
      const mk = () =>
        state({ ...over, rpat: RUN_PATS[i % RUN_PATS.length][0], rspeed: ['slow', 'med', 'fast'][i % 3], rswing: i % 2 ? 0.15 : 0 });
      const S1 = mk(),
        S2 = mk(),
        kind: SH.ShapeKind = S1.view === 'arpeggios' ? 'arp' : 'scale',
        L = legacy(S1, old, l1);
      const N = SH.noteSel(S2, kind);
      [N.base[0], N.base[2]].forEach(x => {
        L.noteClick(x.m, x.key);
        SH.toggleNote(S2, kind, x.m, x.key);
      });
      const typed = ['', 'Same name', 'same NAME', '  spaced  ', '', 'x', ''][i];
      L.setName(typed);
      L.saveShape(kind);
      const r = SH.saveShape(S2, kind, now, typed, 1000, id);
      if (r) l2.push(['toast', r.updated ? `Updated “${r.name}”` : `Saved “${r.name}”`]);
      expect(plain(now)).toEqual(plain(old));
      L.setName('typing');
      expect(plain(SH.shapeList(S2, kind, now, 'typing'))).toEqual(plain(L.shapesData(kind)));
    });
    expect(l2.filter(l => l[0] === 'toast')).toEqual(l1.filter(l => l[0] === 'toast'));
    expect(now.length).toBe(5);
    // open each one from a different starting point
    now.forEach((o, i) => {
      o.id = old[i].id = 'id' + i;
    }); // the fixed clock gave them all one id
    now.forEach((o, i) => {
      const mk = () =>
        state({
          inst: (['keys', 'bass', 'guitar'] as const)[i % 3],
          view: 'chords',
          root: 'B',
          edits: { junk: { off: ['1:1'], add: [] } }
        });
      const S1 = mk(),
        S2 = mk(),
        L = legacy(S1, old, []);
      L.loadShape(o.id);
      SH.openShape(S2, o);
      S2.view = o.kind === 'scale' ? 'scales' : 'arpeggios';
      expect(plain(S2)).toEqual(plain(S1));
      expect(SH.shapeNow(S2, o.kind).cells).toEqual(o.cells);
    });
  });
});
