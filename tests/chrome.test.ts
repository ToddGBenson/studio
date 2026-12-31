// The page around the instrument: rail, session strip, root row, panel bar, the split of the window, and the song for MIDI export —
// checked directly, and against the code as it was in the original app.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as CH from '../src/chrome';
import * as IM from '../src/improv';
import * as ACTS from '../src/actions';
import * as PN from '../src/panels';
import * as PG from '../src/prog';
import * as SH from '../src/shapes';
import * as STG from '../src/stage';
import * as DATA from '../src/data';
import * as MIDI from '../src/midi';
import * as SG from '../src/songs';
import * as SM from '../src/songmap';
import type { SongNow } from '../src/play';
import { T } from '../src/theory';
import { clone, DEF, type AppState } from '../src/state';
import type { NowPlaying } from '../src/play';

const { PRESETS, PSECTIONS, DTABS, KEYMODES, GROOVES } = DATA;
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = Object.assign(clone(DEF), over);
  Object.assign(S.prog, prog);
  return S;
};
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
const OWN = [{ id: 'uchr1', name: 'Quartal', iv: ['1', '4', 'b7'] }];
OWN.forEach(ACTS.regArp);
const sess = (S: AppState, over: Partial<ACTS.Session> = {}): ACTS.Session =>
  Object.assign(ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [] }), over);
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
const fromPreset = (i: number) => PRESETS[i].items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(PRESETS[i].mode, semi), q, b }));

describe('rail and rig', () => {
  it('shows the page, the tuning and its strings', () => {
    const S = state({ view: 'scales', inst: 'guitar', tun: { guitar: 'dadgad', bass: 'std' } }),
      r = CH.rig(S, sess(S, { rigOpen: true }));
    expect(r).toMatchObject({ lens: 'scales', inst: 'guitar', open: true, tuningId: 'dadgad', frets: S.frets });
    expect(r.tunings.find(t => t[0] === 'dadgad')![1]).toMatch(/D A D G A D$/);
  });
  it('has no tunings on the keyboard (its Rig group still opens), and calls the library view by its own name', () => {
    const S = state({ view: 'progressions', inst: 'keys' }),
      M = sess(S, { rigOpen: true, page: 'library' }),
      r = CH.rig(S, M);
    expect([r.lens, r.open, r.tunings, M.rigOpen]).toEqual(['library', true, [], true]);
  });
});

describe('session strip', () => {
  it('names each chord and sums up the key and tempo', () => {
    const S = state(
        {},
        {
          key: 'G',
          mode: 'major',
          tempo: 96,
          items: [
            { semi: 0, iv: '1', q: 'maj7', b: 4 },
            { semi: 7, iv: '5', q: '7', b: 4 }
          ]
        }
      ),
      s = CH.session(S, sess(S), idle());
    expect(s.chords.map(c => c.name)).toEqual([T.chordName('G', 'maj7'), T.chordName('D', '7')]);
    expect(s.summary).toBe('G major · 96 bpm');
    expect(s.chords[0].fits).toBe(null);
    expect(s.scaleName).toBe('');
    expect(CH.session(state({}, { items: [] }), sess(S), idle()).summary).toBe('no chords yet');
  });
  it('on the Scales page marks which chords fit the scale on show', () => {
    const S = state(
        { view: 'scales', root: 'C', scale: 'ionian' },
        {
          key: 'C',
          items: [
            { semi: 0, iv: '1', q: 'maj7', b: 4 },
            { semi: 2, iv: '2', q: '7', b: 4 }
          ]
        }
      ),
      s = CH.session(S, sess(S), idle());
    expect(s.chords.map(c => c.fits)).toEqual([true, false]);
    expect(s.scaleName).toBe('C ' + T.SC.ionian.name);
  });
  it('shows what is playing, the pop-up and a hand-picked shape', () => {
    const S = state({ view: 'progressions' }, { sel: 1, follow: 'odd' });
    S.prog.items[1].vo = { [PG.vKey(STG.progCtx(S))]: '3,2,0,0,0,3' };
    const s = CH.session(S, sess(S, { vpick: true }), idle({ playing: 'prog', idx: 2 }));
    expect([s.now, s.playing, s.pop, s.page, s.follow, s.canVoice, s.chords[1].own]).toEqual([2, true, 1, true, 'chords', true, true]);
    // the keyboard has no voicings to pick, but its chords still open the pop-up (ideas, build, scales)
    const k = state({ inst: 'keys' }, { sel: 1 });
    expect(CH.session(k, sess(k, { vpick: true }), idle())).toMatchObject({ pop: 1, canVoice: false });
  });
  it('names the Follow choice after the lead the running part plays', () => {
    const S = state();
    Object.assign(S.prog.parts.guitar, { role: 'run', lead: 'scale' });
    expect(CH.session(S, sess(S), idle()).followOpts[1]).toEqual(['run', 'chord scales']);
  });
});

describe('root row', () => {
  it('lights the root, spelled as chosen, and offers the page’s dropdowns', () => {
    const S = state({ view: 'chords', root: 'Db' }),
      r = CH.roots(S, sess(S));
    expect(r.label).toBe('Root');
    expect(r.roots.filter(x => x.on).map(x => x.name)).toEqual(['D♭']);
    expect(r.roots[1].title).toContain('click again');
    expect(r.selects.map(s => s.field)).toEqual(['Chord', 'Neck region', 'Strings']);
  });
  it('Improvise: no roots (the key is the session’s); the row is what the instrument shows, as dropdowns', () => {
    const S = state({ view: 'improvise', inst: 'guitar' }),
      r = CH.roots(S, sess(S));
    expect([r.show, r.roots, r.formula, r.toggles]).toEqual([true, [], [], []]);
    expect(r.selects.map(s => [s.field, s.action, s.value])).toEqual([
      ['Notes', 'inotes', 'chord'],
      ['Position', 'ipos', 'all'],
      ['Dots', 'ilab', 'note']
    ]);
    expect(r.selects[0].options.map(o => (o as string[])[0])).toEqual(DATA.IMP_NOTES.map(o => o[0]));
    expect(r.selects[1].options[0]).toEqual(['all', 'Whole neck']);
    expect(r.selects[1].options.length).toBe(IM.positions(S).length + 1);
    expect(r.selects[2].options.map(o => (o as string[])[0])).toEqual(['none', 'note', 'key', 'chord']);
    // a position that is on show is the one selected; one past the end shows as the whole neck
    S.imp.pos = '2';
    expect(CH.roots(S, sess(S)).selects[1].value).toBe('2');
    S.imp.pos = '99';
    expect(CH.roots(S, sess(S)).selects[1].value).toBe('all');
    // the keyboard has no positions; the bass has its own
    const K = state({ view: 'improvise', inst: 'keys' });
    expect(CH.roots(K, sess(K)).selects.map(s => s.field)).toEqual(['Notes', 'Dots']);
    const B = state({ view: 'improvise', inst: 'bass' });
    expect(CH.roots(B, sess(B)).selects.map(s => s.field)).toEqual(['Notes', 'Position', 'Dots']);
  });
  it('Improvise: the rail marks it, and nothing stands at the bottom or in place of the instrument', () => {
    (['guitar', 'bass', 'keys'] as const).forEach(inst => {
      const S = state({ view: 'improvise', inst }),
        M = sess(S);
      expect(CH.rig(S, M).lens).toBe('improvise');
      expect([CH.noDrawer(S, M), CH.underInst(S, M)]).toEqual([true, false]);
      expect(CH.session(S, M, idle()).chords.length).toBe(S.prog.items.length);
    });
    // the Library standing in the middle takes the rail's mark, as on every page
    const S = state({ view: 'improvise' });
    expect(CH.rig(S, sess(S, { page: 'library' })).lens).toBe('library');
  });
  it('is the key on the Progression page and hidden on Drums', () => {
    const S = state({ view: 'progressions' }, { key: 'A' }),
      r = CH.roots(S, sess(S));
    expect([r.label, r.roots[9].on, r.selects.map(s => s.field)]).toEqual(['Key', true, ['Mode']]);
    // the drums have no roots: their row is four dropdowns and Clear all
    const D = state({ view: 'rhythm' }),
      d = CH.roots(D, sess(D));
    expect([d.show, d.roots, d.formula]).toEqual([true, [], []]);
    expect(d.selects.map(s => [s.field, s.action])).toEqual([
      ['Groove', 'gpreset'],
      ['Show', 'gkit'],
      ['Grid', 'gsteps'],
      ['Kit sound', 'gsnd']
    ]);
    expect(d.toggles.map(t => t.action)).toEqual(['gclear']);
    expect([d.selects[1].value, d.selects[2].value, d.selects[3].value]).toEqual([D.gkit, String(D.groove.steps), D.sound.drums.preset]);
    const gi = d.selects[0].value;
    expect(DATA.GROOVES[+gi].name).toBe(D.groove.name);
    D.groove.name = 'My own';
    const d2 = CH.roots(D, sess(D)).selects[0];
    expect([d2.value, d2.options[0]]).toEqual(['', ['', 'My own (yours)']]);
  });
  it('offers positions on a fretted instrument only, named by the system', () => {
    const S = state({ view: 'scales', ssys: 'caged' });
    expect(CH.railSelects(S, sess(S)).map(s => s.field)).toEqual(['Scale', 'Fingering', 'CAGED shape']);
    const sy = CH.railSelects(S, sess(S))[1];
    expect([sy.action, sy.value, (sy.options as [string, string][]).map(o => o[0])]).toEqual([
      'ssys',
      'caged',
      ['nps', 'caged', 'segovia']
    ]);
    const dd = state({ view: 'scales', tun: { guitar: 'dropd', bass: 'std' } });
    expect((CH.railSelects(dd, sess(dd))[1].options as [string, string][]).map(o => o[0])).not.toContain('caged');
    const b = state({ view: 'scales', inst: 'bass' });
    expect(CH.railSelects(b, sess(b)).map(s => s.field)).toEqual(['Scale', 'Position']);
    const ar = state({ view: 'arpeggios', aw: 5 }),
      w = CH.railSelects(ar, sess(ar));
    expect(w.map(s => s.field)).toEqual(['Arpeggio', 'Position', 'Shape width']);
    expect([w[2].action, w[2].value]).toEqual(['aw', '5']);
    const k = state({ view: 'scales', inst: 'keys' });
    expect(CH.railSelects(k, sess(k)).map(s => s.field)).toEqual(['Scale']);
  });
  it('Chords: neck region, strings and the options sit beside the chord dropdown; Scales: the formula beside the roots', () => {
    const S = state({ view: 'chords', inst: 'guitar', reg: 'open', sset: 'all', inv: true, open: false }),
      r = CH.roots(S, sess(S));
    expect(r.selects.map(s => [s.field, s.action, s.value])).toEqual([
      ['Chord', 'chord', S.chord],
      ['Neck region', 'reg', 'open'],
      ['Strings', 'sset', 'all']
    ]);
    expect((r.selects[1].options as [string, string][]).map(o => o[0])).toEqual(STG.REG.map(x => x[0]));
    expect((r.selects[2].options as [string, string][])[0]).toEqual(['all', 'Any']);
    expect(r.toggles).toEqual([
      { action: 'inv', label: 'Inversions', on: true },
      { action: 'open', label: 'Open strings', on: false }
    ]);
    expect(r.formula).toEqual([]);
    const k = state({ view: 'chords', inst: 'keys', ghost: true }),
      rk = CH.roots(k, sess(k));
    expect([rk.selects.map(s => s.field), rk.toggles]).toEqual([['Chord'], []]);
    const sc = state({ view: 'scales', scale: 'ionian', ssys: 'nps' }),
      f = CH.roots(sc, sess(sc));
    expect(f.toggles).toEqual([]);
    // the overlay switch shows with CAGED or Segovia fingering
    const cg = state({ view: 'scales', ssys: 'caged', sov: true });
    expect(CH.roots(cg, sess(cg)).toggles).toEqual([{ action: 'sov', label: 'Show overlay', on: true }]);
    const bs = state({ view: 'scales', inst: 'bass', ssys: 'caged' });
    expect(CH.roots(bs, sess(bs)).toggles).toEqual([]);
    expect(f.formula.map(x => x.iv + x.step).join(' ')).toBe('1W 2W 3H 4W 5W 6W 7H');
    expect(f.formula).toEqual(PN.scales(sc, ACTS.panelCtx(sess(sc))).formula);
    expect(CH.roots(state({ view: 'arpeggios' }), sess(S)).formula).toEqual([]);
  });
  it('lists your arpeggios and the draft with the stock ones', () => {
    const S = state({ view: 'arpeggios', arp: 'udraft' }),
      a = CH.railSelects(S, sess(S, { arps: OWN }))[0].options as { label: string; items: [string, string][] }[];
    expect(a.find(g => g.label === 'Your arpeggios')!.items).toEqual([['uchr1', 'Quartal']]);
    expect(a.at(-1)).toEqual({ label: 'Draft', items: [['udraft', 'Draft (being built)']] });
  });
});

describe('panel bar', () => {
  it('the Progression page has no tabs: the Library opens from the rail', () => {
    PSECTIONS.forEach(([id]) => expect(CH.panelChips(state({ view: 'progressions' }, { psel: [id] }), new Set())).toEqual([]));
    expect(PSECTIONS.map(x => x[0])).toEqual(['p-prog', 'p-lib']);
  });
  it('no page has tabs now; only an arpeggio being built keeps a panel at the bottom', () => {
    (['chords', 'scales', 'arpeggios', 'rhythm'] as const).forEach(view => {
      expect(DTABS[view].length).toBe(1);
      expect(CH.panelChips(state({ view }), new Set(DTABS[view].map(x => x[0])))).toEqual([]);
    });
    const A = state({ view: 'arpeggios' });
    expect([CH.noDrawer(A, sess(A)), CH.noDrawer(A, sess(A, { builder: { name: '', iv: ['3'], prevArp: 'm7' } }))]).toEqual([true, false]);
    const P = state({ view: 'progressions', inst: 'bass' }),
      D = state({ view: 'rhythm' });
    expect([CH.noDrawer(P, sess(P)), CH.noDrawer(D, sess(D))]).toEqual([true, true]);
    (['repertoire', 'library', 'mix', 'rig'] as const).forEach(page =>
      expect([CH.noDrawer(P, sess(P, { page })), CH.underInst(state({ view: 'chords' }), sess(P, { page }))]).toEqual([true, false])
    );
    const X = state({ view: 'chords' });
    expect([CH.noDrawer(X, sess(X)), CH.underInst(X, sess(X))]).toEqual([true, true]);
    // Scales has nothing under the neck but the fret-range sliders
    const Y = state({ view: 'scales', spos: 'all' }),
      Z = state({ view: 'scales', spos: 'range' }),
      K = state({ view: 'scales', spos: 'range', inst: 'keys' });
    expect([CH.noDrawer(Y, sess(Y)), CH.underInst(Y, sess(Y)), CH.underInst(Z, sess(Z)), CH.underInst(K, sess(K))]).toEqual([
      true,
      false,
      true,
      false
    ]);
    expect([CH.underInst(A, sess(A)), CH.underInst(P, sess(P))]).toEqual([false, false]);
  });
  it('Progression: the chord cards stand in the middle when the guitar or the keys are on show and set to play chords; otherwise the instrument stays and the cards are not shown; no panel at the bottom either way', () => {
    const mk = (inst: AppState['inst'], g: string, k: string, view: AppState['view'] = 'progressions') => {
      const S = state({ view, inst });
      S.prog.parts.guitar.role = g as never;
      S.prog.parts.keys.role = k as never;
      return S;
    };
    const all = (S: AppState, over: Partial<ACTS.Session> = {}) => [
      CH.progMid(S, sess(S, over)),
      CH.noDrawer(S, sess(S, over)),
      CH.underInst(S, sess(S, over))
    ];
    expect(all(mk('guitar', 'chords', 'off'))).toEqual([true, true, true]);
    expect(all(mk('keys', 'off', 'chords'))).toEqual([true, true, true]);
    // any other role: the neck or the keyboard, and still no panel at the bottom
    (['run', 'off'] as const).forEach(r => {
      expect(all(mk('guitar', r, 'chords'))).toEqual([false, true, false]);
      expect(all(mk('keys', 'chords', r))).toEqual([false, true, false]);
    });
    // the bass has no chords role
    expect(all(mk('bass', 'chords', 'chords'))).toEqual([false, true, false]);
    // only on the Progression page itself: not on another page, nor when the Library, Mix, Repertoire or a Rig page fills the middle
    (['chords', 'scales', 'arpeggios', 'rhythm'] as const).forEach(v =>
      expect(CH.progMid(mk('guitar', 'chords', 'chords', v), sess(mk('guitar', 'chords', 'chords', v)))).toBe(false)
    );
    (['repertoire', 'library', 'mix', 'rig'] as const).forEach(page =>
      expect(all(mk('guitar', 'chords', 'chords'), { page })).toEqual([false, true, false])
    );
  });
  it('the rail marks the Library, the Repertoire and a Rig page, and says which groups are open', () => {
    const rail = (S: AppState, m = {}) => {
      const r = CH.rig(S, sess(S, m));
      return [r.lens, r.saved, r.page, r.refOpen, r.open];
    };
    expect(rail(state({ view: 'progressions' }, { psel: ['p-lib'] }))).toEqual(['progressions', false, '', true, false]);
    expect(rail(state({ view: 'chords' }), { page: 'library' })).toEqual(['library', false, 'library', true, false]);
    expect(rail(state({ view: 'chords' }), { page: 'mix' })).toEqual(['chords', false, 'mix', true, false]);
    expect(rail(state({ view: 'scales' }, { psel: ['p-lib'] }), { page: 'repertoire', refOpen: false })).toEqual([
      'scales',
      true,
      'repertoire',
      false,
      false
    ]);
    expect(rail(state({ view: 'chords' }), { page: 'rig', rigOpen: true })).toEqual(['chords', false, 'rig', true, true]);
    const X = state({ view: 'progressions' });
    expect(CH.session(X, sess(X), idle()).tool).toBe('');
  });
  it('the panel never folds away: an older save that hid it, or set it tall, opens', () => {
    const S = state();
    delete S.drawer;
    CH.settleDrawer(S);
    expect(S.drawer).toBe('open');
    S.drawer = 'tall';
    CH.settleDrawer(S);
    expect([S.drawer, S.dh]).toEqual(['open', 0.54]);
    S.drawer = 'min';
    CH.settleDrawer(S);
    expect([S.drawer, S.dh]).toEqual(['open', 0.54]);
    expect(CH.DH_MIN).toBeGreaterThan(0.1);
    expect(CH.DH_MAX).toBeLessThan(0.8);
    delete S.dh;
    expect([CH.drawerFrac(S, 700), CH.drawerFrac(S, 900)]).toEqual([0.3, 0.36]);
    S.dh = 0.5;
    expect(CH.drawerFrac(S, 700)).toBe(0.5);
  });
});

describe('sharing the window', () => {
  const base: CH.FitIn = { winH: 900, bar: 40, above: 50, content: 400, instH: 300, natural: 330, rhythm: false, frac: 0.36, dragPx: null };
  it('gives the panel its share and the instrument the rest', () => {
    expect(CH.fit(base)).toEqual({ nh: 330, dh: 900 - 50 - (100 + 330) });
    expect(CH.fit({ ...base, winH: 600 })).toEqual({ nh: 234, dh: 216 });
  });
  it('never squeezes the instrument below a readable height, nor above what it can draw', () => {
    expect(CH.fit({ ...base, winH: 380 }).nh).toBe(120);
    expect(CH.fit({ ...base, natural: 900 }).nh).toBe(400);
  });
  it('follows a drag, and always leaves the panel room for its content', () => {
    expect(CH.fit({ ...base, dragPx: 500, winH: 800 })).toEqual({ nh: 150, dh: 500 });
    [0, 20, 47].forEach(dragPx => expect(CH.fit({ ...base, dragPx }).dh).toBeGreaterThanOrEqual(base.bar + 100));
    expect(CH.fit({ ...base, winH: 300 }).dh).toBeGreaterThanOrEqual(base.bar + 100);
  });
  it('has no instrument on the Drums page', () => {
    expect(CH.fit({ ...base, rhythm: true })).toEqual({ nh: null, dh: 450 });
    expect(CH.fit({ ...base, rhythm: true, content: 700 }).dh).toBe(900 - 50 - 558);
  });
  it('works out the instrument’s full height from its drawing', () => {
    expect(CH.naturalHeight(1000, 1000, 300)).toBe(300);
    expect(CH.naturalHeight(500, 1000, 300)).toBe(228);
    expect(CH.naturalHeight(500, 0, 0)).toBe(330);
  });
});

describe('the song for MIDI export', () => {
  it('lists the chords, which parts are heard and the groove', () => {
    const S = state({}, { from: 'Tune', bass: 'off' });
    S.prog.mix.guitar.s = true;
    S.prog.parts.keys.role = 'chords';
    S.prog.parts.guitar.role = 'chords';
    const s = CH.song(S, PG.buildPlan(STG.progCtx(S)));
    expect(s.title).toBe('Tune');
    expect(s.chords.length).toBe(S.prog.items.length);
    expect(s.parts.map(p => p.on)).toEqual([true, false]);
    expect([s.bassOn, s.drums.on]).toEqual([false, false]);
    expect(MIDI.progressionMidi(s).parts.length).toBeGreaterThan(0);
  });
  it('names the export after the progression, key and tempo', () => {
    expect(CH.exportName(state({}, { from: '', key: 'Bb', mode: 'dorian', tempo: 104 }))).toBe('Progression - B♭ dorian 104 bpm');
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/chrome.legacy.js', import.meta.url), 'utf8');
  interface Dom {
    wide: boolean;
    winH: number;
    grip: number;
    dtop: number;
    above: number;
    pad: number;
    span: number;
    instH: number;
    width: number;
    vb: [number, number] | null;
    sections: string[];
  }
  /** The old code with stand-ins for the page that answer its measurements and write down what it drew. */
  function legacy(S: AppState, M: ACTS.Session, NOW: NowPlaying, dom: Dom) {
    const out: Record<string, unknown> = {},
      style: Record<string, string> = {},
      cls: Record<string, boolean> = {};
    const w = {
      offsetHeight: dom.instH,
      clientWidth: dom.width,
      offsetParent: {},
      querySelector: () => (dom.vb ? { viewBox: { baseVal: { width: dom.vb[0], height: dom.vb[1] } } } : null),
      getBoundingClientRect: () => ({ top: 10, bottom: 10 + dom.span })
    };
    const first = { offsetParent: {}, getBoundingClientRect: () => ({ top: 10, bottom: 60 }) },
      gone = { offsetParent: null, getBoundingClientRect: () => ({ top: -500, bottom: 9000 }) };
    const els: Record<string, unknown> = {
      '#instwrap': w,
      '#dgrip': {
        offsetHeight: dom.grip,
        setAttribute: (_: string, v: string) => {
          out.aria = v;
        }
      },
      '.dtop': { offsetHeight: dom.dtop },
      '#session': { offsetHeight: dom.above },
      '.stage': { children: [gone, first, w] },
      '#panel': { querySelectorAll: () => dom.sections.map(tab => ({ dataset: { tab } })) }
    };
    const L = new Function(
      'S',
      'M',
      'T',
      'PG',
      'SH',
      'PN',
      'ACTS',
      'UI',
      '$',
      'document',
      'matchMedia',
      'innerHeight',
      'getComputedStyle',
      'requestAnimationFrame',
      'NOW',
      'buildPlan',
      'DATA',
      src + '; return { fitNeck, renderCtx, renderSession, renderDrawer, renderRoots, railSelects, progSong, exportBase, drawerFrac };'
    )(
      S,
      M,
      T,
      PG,
      SH,
      PN,
      ACTS,
      {
        setRig: (p: unknown) => {
          out.rig = p;
        },
        setSession: (p: unknown) => {
          out.session = p;
        },
        setRoots: (p: unknown) => {
          out.roots = p;
        },
        setPanel: (p: unknown) => {
          out.panel = p;
        }
      },
      (q: string) => els[q],
      {
        body: {
          style: {
            setProperty: (k: string, v: string) => {
              style[k] = v;
            },
            removeProperty: (k: string) => {
              delete style[k];
            }
          },
          classList: {
            toggle: (k: string, on: boolean) => {
              cls[k] = on;
            }
          }
        },
        querySelector: () => null
      },
      () => ({ matches: dom.wide }),
      dom.winH,
      () => ({ paddingTop: dom.pad + 'px', paddingBottom: dom.pad + 'px' }),
      () => 0,
      NOW,
      () => {
        NOW.plan = PG.buildPlan(STG.progCtx(S));
      },
      DATA
    );
    return { L, out, style, cls };
  }
  const DOM: Dom = {
    wide: true,
    winH: 900,
    grip: 12,
    dtop: 34,
    above: 52,
    pad: 8,
    span: 380,
    instH: 300,
    width: 1100,
    vb: [1000, 290],
    sections: []
  };
  const INSTS = ['guitar', 'bass', 'keys'] as const,
    VIEWS = ['chords', 'scales', 'arpeggios', 'progressions', 'rhythm'] as const,
    ROOTS = ['C', 'F#', 'Bb', 'E'];
  let count = 0;

  it('rail, session strip, root row and panel bar on every page', () => {
    let n = 0;
    VIEWS.forEach(view =>
      INSTS.forEach(inst =>
        PRESETS.forEach((p, pi) => {
          if ((pi + n++) % 4) return;
          const k = pi + n,
            make = () => {
              const S = state(
                {
                  view,
                  inst,
                  root: ROOTS[k % 4],
                  chord: T.CHORDS[k % T.CHORDS.length].id,
                  scale: T.SCALES[k % T.SCALES.length].id,
                  arp: k % 9 === 0 ? 'udraft' : k % 5 === 0 ? 'uchr1' : T.CHORDS[(k * 3) % T.CHORDS.length].id,
                  ssys: ['nps', 'caged', 'segovia'][k % 3],
                  spos: ['all', '0', 'range'][k % 3],
                  tun: { guitar: k % 6 === 5 ? 'dropd' : 'std', bass: 'std' },
                  lefty: k % 2 === 0,
                  drawer: [undefined, 'open', 'tall'][k % 3],
                  dh: k % 3 ? undefined : 0.42
                },
                {
                  key: ROOTS[(k + 1) % 4],
                  mode: p.mode,
                  items: k % 11 === 0 ? [] : fromPreset(pi),
                  sel: k % 5,
                  tempo: 80 + (k % 60),
                  loop: k % 2 === 0,
                  follow: ['chords', 'run', 'bass', 'odd'][k % 4],
                  psel: [PSECTIONS[k % PSECTIONS.length][0]]
                }
              );
              Object.assign(S.prog.parts.guitar, { role: ['chords', 'run', 'off'][k % 3], lead: ['arp', 'scale', 'key'][k % 3] });
              if (k % 7 === 3 && S.prog.items[0] && inst !== 'keys') S.prog.items[0].vo = { [PG.vKey(STG.progCtx(S))]: '3,2,0,0,0,3' };
              if (k % 5 === 2) delete S.dsel;
              return S;
            };
          const now = () => idle(k % 4 === 0 ? { playing: 'prog', idx: k % 3 } : {}),
            ses = (S: AppState) =>
              sess(S, {
                arps: k % 2 ? OWN : [],
                vpick: k % 3 === 0,
                rigOpen: k % 2 === 0 && inst !== 'keys',
                scrollTo: k % 4 === 1 ? 'p-mix' : null
              });
          const sections = (DTABS[view] || []).map(x => x[0]).filter((_, i) => (i + k) % 3 !== 0),
            dom = { ...DOM, sections, winH: k % 2 ? 900 : 760 };
          const S1 = make(),
            S2 = make(),
            M1 = ses(S1),
            M2 = ses(S2),
            o = legacy(S1, M1, now(), dom);
          o.L.renderCtx();
          o.L.renderSession();
          o.L.renderRoots();
          o.L.renderDrawer();
          // newer: the rail's page and groups; the pop-up opens on the keyboard too; fingering system and shape width are dropdowns;
          // the strip's key is a button that opens the circle of fifths
          const { saved: _s, page: _p, refOpen: _r, repOpen: _o, ...rg } = CH.rig(S2, M2),
            { tool: _t, keyOpen: _ko, keyName: _kn, ...sn } = CH.session(S2, M2, now()),
            oldRig = plain(o.out.rig) as { lens: string };
          if (inst === 'keys') sn.pop = -1;
          if (oldRig.lens === 'library') oldRig.lens = rg.lens; // the Library is a page of its own now
          const { toggles: _g, formula: _f, ...rt } = CH.roots(S2, M2);
          rt.selects = rt.selects.filter(x => !['rssys', 'raw', 'rreg', 'rsset'].includes(x.id as string));
          expect(plain(rg)).toEqual(oldRig);
          expect(plain(sn)).toEqual(plain(o.out.session));
          if (view !== 'rhythm') expect(plain(rt)).toEqual(plain(o.out.roots)); // the drums' row is new
          CH.settleDrawer(S2);
          const old = o.out.panel as { hidden: boolean };
          // the tabs themselves are laid out differently now (see 'panel bar' above), so only the rest is compared
          CH.panelChips(S2, new Set(sections));
          expect(old.hidden).toBe(false);
          expect(String(Math.round(CH.drawerFrac(S2, dom.winH) * 100))).toBe(o.out.aria);
          expect(CH.drawerFrac(S2, dom.winH)).toBe(o.L.drawerFrac());
          expect(S2).toEqual(S1);
          expect(M2.rigOpen).toBe(M1.rigOpen);
          count++;
        })
      )
    );
  });

  it('the split of the window, across window sizes, pages and drags', () => {
    const fitNew = (S: AppState, d: Dom, dragPx: number | null) =>
      CH.fit({
        winH: d.winH,
        bar: d.grip + d.dtop + 1,
        above: d.above,
        content: Math.round(d.span + 2 * d.pad),
        instH: d.instH,
        natural: d.vb && S.view !== 'rhythm' ? CH.naturalHeight(d.width, d.vb[0], d.vb[1]) : 330,
        rhythm: S.view === 'rhythm',
        frac: CH.drawerFrac(S, d.winH),
        dragPx
      });
    [560, 640, 760, 819, 820, 900, 1080, 1440].forEach(winH =>
      [300, 380, 520.4, 760].forEach(span =>
        [[1000, 290], [1400, 210], [0, 0], null].forEach((vb, vi) =>
          [700, 1100, 1900].forEach((width, wi) =>
            VIEWS.forEach((view, wv) =>
              ['open'].forEach(drawer =>
                [null, 0, 47, 180, 400, 900].forEach((dragPx, di) => {
                  if ((vi + wi + wv + di) % 3) return;
                  const S = state({ view, drawer, dh: (vi + di) % 2 ? undefined : 0.15 + 0.1 * wi }),
                    d = { ...DOM, winH, span, instH: 120 + 60 * wi, width, vb: vb as Dom['vb'], pad: 4 + vi, above: 40 + 6 * wv };
                  const o = legacy(S, sess(S), idle(), d);
                  o.L.fitNeck(dragPx === null ? undefined : dragPx);
                  const r = fitNew(S, d, dragPx);
                  expect(
                    { '--nh': r.nh == null ? undefined : r.nh + 'px', '--dhpx': r.dh + 'px' },
                    JSON.stringify({ winH, span, vb, width, view, drawer, dragPx })
                  ).toEqual({ '--nh': o.style['--nh'], '--dhpx': o.style['--dhpx'] });
                  count++;
                })
              )
            )
          )
        )
      )
    );
    // on a phone the page flows and nothing is set
    const S = state(),
      o = legacy(S, sess(S), idle(), { ...DOM, wide: false });
    o.L.fitNeck();
    expect(o.style).toEqual({});
  });

  it('the song handed to MIDI export, and its file name', () => {
    PRESETS.forEach((p, pi) =>
      INSTS.forEach((inst, ii) => {
        if ((pi + ii) % 3) return;
        const k = pi + ii,
          make = () => {
            const S = state(
              { inst },
              {
                key: ROOTS[k % 4],
                mode: p.mode,
                items: fromPreset(pi),
                from: k % 2 ? p.name : '',
                bass: k % 4 ? 'rootfifth' : 'off',
                tempo: 70 + k
              }
            );
            Object.assign(S.prog.parts.guitar, { role: ['chords', 'run', 'off'][k % 3] });
            Object.assign(S.prog.parts.keys, { role: ['off', 'chords', 'run'][k % 3] });
            S.prog.mix.bass.m = k % 4 === 0;
            S.prog.mix.keys.s = k % 5 === 0;
            S.prog.mix.drums.m = k % 3 === 0;
            S.groove = clone(GROOVES[k % GROOVES.length]);
            return S;
          };
        const S1 = make(),
          S2 = make(),
          o = legacy(S1, sess(S1), idle(), DOM);
        expect(plain(CH.song(S2, PG.buildPlan(STG.progCtx(S2))))).toEqual(plain(o.L.progSong()));
        expect(CH.exportName(S2)).toBe(o.L.exportBase());
        count++;
      })
    );
    KEYMODES.forEach(k => {
      const S = state({}, { mode: k[0] });
      expect(CH.exportName(S)).toBe(legacy(S, sess(S), idle(), DOM).L.exportBase());
    });
  });

  it('covered a wide spread of setups', () => {
    expect(count).toBeGreaterThan(1500);
  });
});

describe('the session strip while a song plays from the Song map', () => {
  const it4 = (semi: number, q = 'maj', b = 4) => ({ semi, iv: T.DEFAULT_IV[semi], q, b });
  function song(): SG.Song {
    const s = SG.newSong('Night bus');
    s.sections = [];
    (
      [
        ['intro', 2, 1],
        ['verse', 8, 1],
        ['chorus', 4, 2]
      ] as const
    ).forEach(([kind, bars, times]) => {
      const i = SG.addSection(s, kind);
      s.sections[i].map = { ...SM.newSecMap(kind), bars, times };
    });
    SM.startFrom(s, 2, [it4(5, 'min'), it4(7, '7')]);
    return s;
  }
  const S = state({ view: 'jam' }, { key: 'A', mode: 'aeolian', tempo: 100, items: [it4(0, 'min'), it4(8), it4(3), it4(10)], sel: 2 });
  const at = (s: SG.Song, over: Partial<SongNow>): SongNow => {
    const base = { si: 0, rep: 0, bar: 0, beat: 0, ci: 0, phase: 'form' as const, ...over },
      se = { key: 'A', mode: 'aeolian', tempo: 100, items: S.prog.items };
    return {
      song: s,
      id: s.sections[base.si].id,
      n: 0,
      pass: 0,
      tag: false,
      items: SM.itemsOf(s, s.sections[base.si], se),
      key: 'A',
      mode: 'aeolian',
      tempo: 100,
      ...base
    };
  };
  it('shows the chords of the section sounding with the chord sounding marked, and the mini-map of the song', () => {
    const s = song(),
      v = CH.session(S, sess(S), idle({ playing: 'song', song: at(s, { si: 2, rep: 1, bar: 1, beat: 2, ci: 1 }) }));
    expect(v.chords.map(c => c.name)).toEqual(['Dm', 'E7']);
    expect([v.playing, v.now, v.sel, v.pop]).toEqual([true, 1, -1, -1]);
    expect(v.song).toEqual({
      name: 'Night bus',
      secs: [
        { kind: 'intro', name: 'Intro', w: 2, on: false },
        { kind: 'verse', name: 'Verse 1', w: 8, on: false },
        { kind: 'chorus', name: 'Chorus', w: 8, on: true }
      ],
      pos: (2 + 8 + 4 + 1 + 0.5) / 18,
      here: 'Chorus · bar 2 of 4 · time 2 of 2',
      bar: 'bar 16 of 18'
    });
  });
  it('the count-in stands at the start of the section coming, and the last chord at the very end', () => {
    const s = song(),
      c = CH.miniMap(at(s, { si: 1, phase: 'count', beat: 3, ci: -1 })),
      e = CH.miniMap(at(s, { si: 2, rep: 1, bar: 3, phase: 'end' }));
    expect([c.pos, c.here, c.bar]).toEqual([2 / 18, 'Count-in · Verse 1 next', '18 bars']);
    expect([e.pos, e.here, e.bar]).toEqual([1, 'Last chord', 'bar 18 of 18']);
  });
  it('with no song playing the strip is the session’s own, with no mini-map', () => {
    const v = CH.session(S, sess(S), idle());
    expect(v.chords.length).toBe(4);
    expect(v.sel).toBe(2);
    expect('song' in v).toBe(false);
    // a song that plays something else's leftovers does not count either
    expect('song' in CH.session(S, sess(S), idle({ playing: 'prog', idx: 1 }))).toBe(false);
  });
  it('the Song map is a page of its own: named on the rail under Repertoire, with no root row', () => {
    const m = state({ view: 'songmap' });
    expect(CH.roots(m, sess(m)).show).toBe(false);
    expect(JSON.stringify(STG.stage(m, idle()))).toContain('Song map');
  });
});
