// What every control does: checked directly, and against the handlers as they were in the original app
// (both are driven through thousands of random actions and must agree after every one).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import * as ACTS from '../src/actions';
import * as PN from '../src/panels';
import * as PG from '../src/prog';
import * as IM from '../src/improv';
import * as RD from '../src/reading';
import * as N from '../src/notation';
import * as SH from '../src/shapes';
import * as STG from '../src/stage';
import * as R from '../src/rhythm';
import * as DATA from '../src/data';
import * as stateMod from '../src/state';
import { T } from '../src/theory';
import { soundDefaults, SOUNDS } from '../src/audio';
import { clone, DEF, cleanJams, type AppState } from '../src/state';
import type { NowPlaying, Player } from '../src/play';
import * as WR from '../src/write';
import * as JM from '../src/jam';
import * as SG from '../src/songs';
import * as SM from '../src/songmap';

const { PRESETS, GROOVES, COMPS, BASSLINES, LPATS, LRATES, KEYMODES, PSECTIONS, DTABS, TRACKS, CATS, RUN_PATS, SPEEDS } = DATA;
const plain = <X>(x: X): X => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = Object.assign(clone(DEF), over);
  Object.assign(S.prog, prog);
  return S;
};
type Lists = Pick<ACTS.Session, 'shapes' | 'arps' | 'progs' | 'grooves' | 'sounds'>;
const noLists = (): Lists => ({ shapes: [], arps: [], progs: [], grooves: [], sounds: [] });

/* ---- stand-ins for the page, the sound engine and the player: they write down what they were asked to do ---- */
interface Node {
  textContent: string;
  value: string;
}
function world() {
  const log: unknown[][] = [],
    nodes: Record<string, Node> = {},
    queue: (() => void)[] = [],
    location = { hash: '' };
  const $ = (sel: string): Node => nodes[sel] || (nodes[sel] = { textContent: '', value: 'typed' });
  const A = {
    init: () => {
      log.push(['init']);
      return true as unknown as AudioContext;
    },
    now: () => 0,
    play: (...a: unknown[]) => {
      log.push(['play', plain(a)]);
    },
    pluck: (...a: unknown[]) => {
      log.push(['pluck', plain(a)]);
    },
    withBus: (n: unknown, fn: () => void) => {
      log.push(['bus', n]);
      fn();
    },
    seq: (...a: unknown[]) => {
      log.push(['seq', plain(a)]);
      return 0;
    },
    hit: (...a: unknown[]) => {
      log.push(['hit', plain(a)]);
    },
    setTempo: (b: number) => {
      log.push(['tempo', b]);
    },
    soundDefaults,
    setSound: (...a: unknown[]) => {
      log.push(['setSound', plain(a)]);
    }
  };
  const now: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
  const say =
    (n: string) =>
    (...a: unknown[]) => {
      log.push([n, plain(a)]);
    };
  const PLAY = {
    now,
    stopAll: () => {
      log.push(['stopAll']);
      now.playing = null;
      now.idx = -1;
    },
    applyMix: say('applyMix'),
    applySound: say('applySound'),
    hearSound: say('hearSound'),
    audition: say('audition'),
    buildPlan: say('buildPlan'),
    warmPlan: say('warmPlan'),
    playProg: say('playProg'),
    playSong: say('playSong'),
    playGroove: say('playGroove'),
    playRun: say('playRun'),
    playRead: say('playRead'),
    playAlt: say('playAlt'),
    playLine: say('playLine'),
    lastTime: say('lastTime')
  } as unknown as Player;
  const setText = (el: Node | null, v: string) => {
    if (el) el.textContent = v;
  };
  const flush = () => {
    while (queue.length) (queue.shift() as () => void)();
  };
  return { log, nodes, queue, location, $, A, PLAY, now, setText, flush };
}
type World = ReturnType<typeof world>;
/** A control on the page, as far as the handlers touch it. */
function control(dataset: Record<string, string>) {
  const near: Node = { textContent: '', value: '' };
  let aria = 'Chord 1, step 1: rest';
  const el = {
    dataset,
    className: '',
    getAttribute: () => aria,
    setAttribute: (_: string, v: string) => {
      aria = v;
    },
    closest: () => ({ querySelector: () => near }),
    parentNode: { querySelector: () => near },
    nextElementSibling: near
  };
  return { el, snap: () => ({ cls: el.className, aria, text: near.textContent }) };
}
type Ctl = ReturnType<typeof control>['el'];
/** The new module, joined to the stand-ins the way the page joins it to the real thing. */
function fresh(S: AppState, lists: Lists = noLists(), W: World = world()) {
  const M = ACTS.newSession(S, lists);
  const X = ACTS.createActions(M, W.A, W.PLAY, {
    toast: m => {
      W.log.push(['toast', m]);
    },
    save: () => {
      W.log.push(['store', 'prefs', plain(S)]);
    },
    keep: (k, l) => {
      W.log.push(['store', k, plain(l)]);
    },
    go: v => {
      if (W.location.hash !== '#' + v) W.location.hash = v;
    },
    later: fn => {
      W.queue.push(fn);
    },
    clock: () => Date.now(),
    rand: () => Math.random().toString(36).slice(2, 6),
    exportProg: () => {
      W.log.push(['export']);
    },
    redrawSteps: () => {
      W.log.push(['steps']);
    },
    redrawLibrary: () => {
      W.log.push(['library', plain(PN.library(S, ACTS.panelCtx(M)))]);
    },
    clearShapeName: () => {
      const box = W.$('#shname');
      if (box) box.value = '';
    },
    echo: {
      tempo: v => W.setText(W.$('#ptv'), v),
      grooveTempo: v => W.setText(W.$('#gtv'), v),
      customNote: (part, text) => W.setText(W.$('#' + part[0] + 'lcnote'), text),
      mix: (el, v) => W.setText((el as Ctl).closest().querySelector(), v),
      sound: (el, v) => W.setText((el as Ctl).parentNode.querySelector(), v),
      swing: (el, text) => W.setText((el as Ctl).nextElementSibling, text),
      rhythmStep: (el, val, beat) => {
        const c = el as Ctl;
        c.className = 'stp' + (val ? ' v' + val : '') + (beat ? ' beat' : '');
        c.setAttribute('aria-label', c.getAttribute().replace(/: \w+$/, ': ' + (val === 2 ? 'accent' : val ? 'hit' : 'rest')));
      }
    }
  });
  const run = (name: string, v = '', ds: Record<string, string> = {}) => {
    const c = control(ds),
      r = X.ACT[name](v, c.el);
    W.flush();
    return { r, c };
  };
  return { S, M, X, W, run, said: (kind: string) => W.log.filter(l => l[0] === kind) };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('chords, scales and arpeggios', () => {
  it('a root button sets the root, and a second tap swaps its spelling', () => {
    const a = fresh(state({ view: 'chords', root: 'C' }));
    a.run('root', '1');
    const first = a.S.root;
    a.run('root', '1');
    expect(T.ROOTS[1]).toContain(first);
    expect(a.S.root).not.toBe(first);
    expect(T.pc(a.S.root)).toBe(1);
    expect(a.said('play').length).toBe(2);
  });
  it('on the Progression page a root button sets the key instead, silently', () => {
    const a = fresh(state({ view: 'progressions', root: 'C' }, { key: 'C' }));
    a.run('root', '7');
    expect(a.S.prog.key).toBe('G');
    expect(a.S.root).toBe('C');
    expect(a.said('play')).toEqual([]);
  });
  it('choosing a voicing plays it; stepping wraps round the list', () => {
    const a = fresh(state({ view: 'chords', chord: 'maj7', vsel: 0 })),
      n = STG.chordList(a.S).length;
    a.run('vstep', '-1');
    expect(a.S.vsel).toBe(n - 1);
    a.run('vstep', '1');
    expect(a.S.vsel).toBe(0);
    a.run('vsel', '2');
    expect(a.S.vsel).toBe(2);
    expect(a.said('play').length).toBe(3);
  });
  it('adds the chord on show to the progression, undoably', () => {
    const a = fresh(state({ root: 'A', chord: 'm7' }, { key: 'C' })),
      n = a.S.prog.items.length;
    a.run('addprog');
    expect(a.S.prog.items.at(-1)).toEqual({ semi: 9, iv: '6', q: 'm7', b: 4 });
    expect(a.S.prog.sel).toBe(n);
    expect(a.said('toast')[0][1]).toContain('Added');
    a.run('pundo');
    expect(a.S.prog.items.length).toBe(n);
  });
  it('keeps the scale position in range when the scale or system changes', () => {
    const a = fresh(state({ scale: 'ionian', spos: '6' }));
    a.run('scale', 'minpent');
    expect(+a.S.spos).toBeLessThan(SH.scalePosList(a.S).length);
    a.run('spos', 'range');
    a.run('ssys', 'caged');
    expect(a.S.spos).toBe('range');
    a.run('pstep', '1');
    expect(a.S.spos).toBe('0');
    a.run('pstep', '-1');
    expect(a.S.spos).toBe(String(SH.scalePosList(a.S).length - 1));
  });
  it('moves between pages carrying the chord or scale across', () => {
    const a = fresh(state({ view: 'chords', chord: 'm7', root: 'D' }));
    a.run('toarp');
    expect([a.S.view, a.S.arp, a.S.apos, a.W.location.hash]).toEqual(['arpeggios', 'm7', '0', 'arpeggios']);
    a.run('toscale', 'dorian');
    expect([a.S.view, a.S.scale, a.S.spos]).toEqual(['scales', 'dorian', 'all']);
    a.run('gochord', 'G|7');
    expect([a.S.view, a.S.root, a.S.chord, a.S.vsel]).toEqual(['chords', 'G', '7', 0]);
  });
  it('switches every note back on', () => {
    const a = fresh(state({ view: 'scales' }));
    a.S.edits[SH.selSig(a.S, 'scale')] = { off: ['1:3'], add: [] };
    a.run('nreset');
    expect(a.S.edits).toEqual({});
  });
});

describe('building and saving', () => {
  it('builds an arpeggio: draft on the instrument, sorted intervals, saved under a name', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1e12);
    const a = fresh(state({ view: 'arpeggios', arp: 'maj' }));
    a.run('bnew');
    expect(a.S.arp).toBe('udraft');
    a.run('btog', '9');
    a.run('btog', 'b7');
    a.run('btog', '5');
    expect(a.M.builder!.iv).toEqual(['3', 'b7', '9']);
    expect(a.run('bname', ' Mine ').r).toBe('norender');
    a.run('bsave');
    const id = 'u' + (1e12).toString(36);
    expect(a.M.arps).toEqual([{ id, name: 'Mine', iv: ['1', '3', 'b7', '9'] }]);
    expect(a.S.arp).toBe(id);
    expect(T.CH[id].name).toBe('Mine');
    expect(a.M.builder).toBe(null);
    expect(a.said('store')).toEqual([['store', 'arps', a.M.arps]]);
    a.run('bedit', id);
    a.run('bcancel');
    expect(a.S.arp).toBe(id);
    a.run('bdel', id);
    expect(a.M.arps).toEqual([]);
    expect(a.S.arp).toBe('m7');
  });
  it('will not save an arpeggio with fewer than two intervals', () => {
    const a = fresh(state());
    a.run('bnew');
    a.run('btog', '3');
    a.run('bsave');
    expect(a.M.arps).toEqual([]);
    expect(a.M.builder).not.toBe(null);
  });
  it('saves, reopens and deletes a shape', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5e11);
    const a = fresh(state({ view: 'scales', scale: 'dorian', root: 'D', spos: '1' }));
    a.run('shname', 'Box two');
    a.run('shsave', 'scale');
    expect(a.M.shapes.length).toBe(1);
    expect(a.M.shapes[0].name).toBe('Box two');
    expect(a.M.shapeName).toBe('');
    expect(a.W.nodes['#shname'].value).toBe('');
    expect(a.said('toast')[0][1]).toBe('Saved “Box two”');
    Object.assign(a.S, { view: 'chords', scale: 'ionian', root: 'C', spos: 'all' });
    a.run('shload', a.M.shapes[0].id);
    expect([a.S.view, a.S.scale, a.S.root, a.S.spos]).toEqual(['scales', 'dorian', 'D', '1']);
    a.run('shdel', a.M.shapes[0].id);
    expect(a.M.shapes).toEqual([]);
    expect(a.said('toast').at(-1)![1]).toBe('Deleted “Box two”');
  });
  it('saves a progression under the typed name, replacing one of the same name, and loads it back', () => {
    const a = fresh(state({}, { key: 'F' }));
    a.run('pname', 'Tune');
    a.run('psave');
    a.S.prog.tempo = 77;
    a.run('pname', 'Tune');
    a.run('psave');
    expect(a.M.progs.length).toBe(1);
    expect(a.M.progs[0].tempo).toBe(77);
    expect(a.M.progName).toBe('');
    a.S.prog.items = [];
    a.run('psave');
    expect(a.said('toast').at(-1)![1]).toBe('Add some chords first');
    a.S.prog.key = 'C';
    a.S.prog.tempo = 120;
    a.run('pload', '0');
    expect([a.S.prog.key, a.S.prog.tempo, a.S.prog.items.length]).toEqual(['F', 77, a.M.progs[0].items.length]);
    a.run('pdelsaved', '0');
    expect(a.M.progs).toEqual([]);
  });
  it('saves and reloads a sound and a groove', () => {
    const a = fresh(state());
    a.run('sndv', '81', { part: 'keys', k: 'tone' });
    a.run('sndsave', 'keys');
    expect(a.M.sounds[0]).toMatchObject({ name: 'My keys 1', part: 'keys' });
    expect(a.M.sounds[0].s.tone).toBe(81);
    a.run('sndreset', 'keys');
    expect(a.S.sound.keys.tone).not.toBe(81);
    a.run('sndload', '0');
    expect(a.S.sound.keys.tone).toBe(81);
    a.run('gname', 'Mine');
    a.run('gsave');
    expect(a.M.grooves[0].name).toBe('Mine');
    expect(a.S.groove.name).toBe('Mine');
    a.run('gclear');
    expect(a.S.groove.name).toBe('New groove');
    a.run('gload', '0');
    expect(a.S.groove.name).toBe('Mine');
    a.run('gdel', '0');
    expect(a.M.grooves).toEqual([]);
  });
});

describe('editing the progression', () => {
  it('adds after the selected chord, replaces it, or squeezes one in before it', () => {
    const a = fresh(
      state(
        {},
        {
          key: 'C',
          mode: 'major',
          sel: 0,
          items: [
            { semi: 0, iv: '1', q: 'maj', b: 4 },
            { semi: 7, iv: '5', q: '7', b: 4 }
          ]
        }
      )
    );
    a.run('padd', '9|min');
    expect(a.S.prog.items.map(i => i.q)).toEqual(['maj', 'min', '7']);
    expect(a.S.prog.sel).toBe(1);
    a.S.prog.items[1].vo = { x: '1' };
    a.run('psub', '5|maj');
    expect(a.S.prog.items[1]).toEqual({ semi: 5, iv: '4', q: 'maj', b: 4 });
    a.run('pbefore', '2|7');
    expect(a.S.prog.items.map(i => [i.q, i.b])).toEqual([
      ['maj', 4],
      ['7', 2],
      ['maj', 2],
      ['7', 4]
    ]);
    expect(a.S.prog.sel).toBe(2);
    expect(a.said('play').length).toBe(3);
    expect(a.M.hist.length).toBe(3);
  });
  it('moves, deletes, clears and undoes', () => {
    const a = fresh(state({}, { items: PRESETS[0].items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor('major', semi), q, b })), sel: 0 })),
      before = plain(a.S.prog.items);
    a.run('pmove', '0|1');
    expect(a.S.prog.items[1]).toEqual(before[0]);
    expect(a.S.prog.sel).toBe(1);
    a.run('pmove', '0|-1');
    expect(a.M.hist.length).toBe(1);
    a.run('pdel', '0');
    a.run('pclear');
    expect(a.S.prog.items).toEqual([]);
    expect(a.said('stopAll').length).toBe(1);
    a.run('pundo');
    a.run('pundo');
    a.run('pundo');
    expect(a.S.prog.items).toEqual(before);
    a.run('pundo');
    expect(a.S.prog.items).toEqual(before);
  });
  it('keeps at most 60 steps of undo', () => {
    const a = fresh(state());
    for (let i = 0; i < 70; i++) a.X.pushHist();
    expect(a.M.hist.length).toBe(60);
  });
  it('respells the chords when the key mode changes', () => {
    const a = fresh(state({}, { mode: 'major', items: [{ semi: 3, iv: PG.ivFor('major', 3), q: 'maj', b: 4 }] }));
    a.run('pmode', 'aeolian');
    expect(a.S.prog.items[0].iv).toBe('b3');
  });
  it('loads a library progression with its feel when asked to', () => {
    const i = PRESETS.findIndex(p => p.feel.g),
      p = PRESETS[i],
      a = fresh(state({}, { feel: true, psel: [] }));
    a.run('preset', String(i));
    expect(a.S.prog.items.length).toBe(p.items.length);
    expect([a.S.prog.from, a.S.prog.tempo, a.S.prog.bass, a.S.groove.name]).toEqual([p.name, p.feel.tempo, p.feel.bass, p.feel.g]);
    expect(a.S.prog.psel).toEqual(['p-prog']);
    expect(a.M.scrollTo).toBe('p-prog');
    expect(a.said('applyMix').length).toBe(1);
    const b = fresh(state({}, { feel: false, tempo: 91 }));
    b.run('preset', String(i));
    expect(b.S.prog.tempo).toBe(91);
    b.run('libappend', '0');
    expect(b.S.prog.items.length).toBe(p.items.length + PRESETS[0].items.length);
  });
  it('remembers a hand-picked voicing per instrument and tuning, and forgets it again', () => {
    const a = fresh(state({}, { sel: 0 })),
      k = PG.vKey(STG.progCtx(a.S));
    a.run('pvset', '-1,3,2,0,1,0');
    expect(a.S.prog.items[0].vo).toEqual({ [k]: '-1,3,2,0,1,0' });
    expect(a.said('play')[0][1]).toEqual([[48, 52, 55, 60, 64], 'guitar']);
    a.run('pvauto');
    expect(a.S.prog.items[0].vo).toEqual({});
    a.run('pvset', '3,2,0,0,0,3');
    a.run('pvautoall');
    expect(a.S.prog.items[0].vo).toEqual({});
  });
});

describe('backing, mixer and drums', () => {
  it('following a part that is not playing switches it on', () => {
    const a = fresh(state({ inst: 'keys' }, { bass: 'off', follow: 'chords' }));
    Object.assign(a.S.prog.parts.keys, { role: 'chords' });
    Object.assign(a.S.prog.parts.guitar, { role: 'chords' });
    a.run('pfollow', 'bass');
    expect([a.S.prog.bass, a.S.prog.mtab, a.S.prog.follow]).toEqual(['rootfifth', 'bass', 'bass']);
    a.run('pfollow', 'run');
    expect(a.S.prog.parts.keys).toMatchObject({ role: 'run', lead: 'arp' });
    expect(a.S.prog.mtab).toBe('keys');
    expect(a.said('toast').length).toBe(2);
    a.run('pbass', 'off');
    expect(a.S.prog.follow).toBe('run');
    a.S.prog.follow = 'bass';
    a.run('pbass', 'off');
    expect(a.S.prog.follow).toBe('chords');
  });
  it('what a part plays sets its role and lead, and what the instrument follows', () => {
    const a = fresh(state({}, { follow: 'chords' }));
    a.run('gplays', 'arp');
    expect(a.S.prog.parts.guitar).toMatchObject({ role: 'run', lead: 'arp' });
    expect(a.S.prog.follow).toBe('run');
    a.run('gplays', 'scale');
    expect(a.S.prog.parts.guitar.lead).toBe('scale');
    a.run('glead', 'key');
    a.run('gplays', 'scale');
    expect(a.S.prog.parts.guitar.lead).toBe('key');
    a.S.prog.parts.keys.role = 'chords';
    a.run('gplays', 'off');
    expect([a.S.prog.parts.guitar.role, a.S.prog.follow]).toEqual(['off', 'chords']);
  });
  it('choosing a custom rhythm starts the grid from the style in use', () => {
    const a = fresh(state());
    a.S.prog.parts.guitar.comp = 'quarters';
    a.run('gcomp', 'custom');
    expect(a.S.prog.items[0].rh!.guitar).toEqual(R.styleToPattern('quarters', a.S.prog.items[0].b));
    a.run('grclear');
    expect(a.S.prog.items.every(it => !R.hasHits(it.rh!.guitar))).toBe(true);
    a.run('grfill', 'eighths');
    expect(R.hasHits(a.S.prog.items[0].rh!.guitar)).toBe(true);
  });
  it('a rhythm box cycles rest, hit, accent, shows it at once and sounds the chord', () => {
    const a = fresh(state());
    a.run('grclear');
    const s1 = a.run('grstep', '0|4');
    expect(s1.r).toBe('norender');
    expect(s1.c.snap()).toEqual({ cls: 'stp v1 beat', aria: 'Chord 1, step 1: hit', text: '' });
    expect(a.S.prog.items[0].rh!.guitar[4]).toBe(1);
    expect(a.run('grstep', '0|4').c.snap().aria).toMatch(/accent$/);
    expect(a.run('grstep', '0|5').c.snap().cls).toBe('stp v1');
    expect(a.said('play').length).toBe(3);
    a.W.now.playing = 'prog';
    a.run('grstep', '0|4');
    expect(a.S.prog.items[0].rh!.guitar[4]).toBe(0);
    expect(a.said('play').length).toBe(3);
    expect(a.said('warmPlan').length).toBe(1);
    expect(a.run('grstep', '99|0').r).toBe('norender');
  });
  it('a typed pattern is kept and described without a redraw', () => {
    const a = fresh(state()),
      r = a.run('klcustom', '1 3 5');
    expect(r.r).toBe('norender');
    expect(a.S.prog.parts.keys.lcustom).toBe('1 3 5');
    expect(a.W.nodes['#klcnote'].textContent).toBe(PG.customNote(a.S.prog.parts.keys));
    expect(a.said('store').length).toBe(1);
  });
  it('mixer faders, mute and solo', () => {
    const a = fresh(state()),
      f = a.run('mixv', '40', { bus: 'bass' });
    expect(f.r).toBe('norender');
    expect(a.S.prog.mix.bass.v).toBe(0.4);
    expect(f.c.snap().text).toBe('40');
    a.run('mixv', '90', { bus: 'master' });
    expect(a.S.prog.mix.master).toBe(0.9);
    a.run('mixm', 'keys');
    a.run('mixs', 'guitar');
    expect([a.S.prog.mix.keys.m, a.S.prog.mix.guitar.s]).toEqual([true, true]);
    a.run('mixreset');
    expect(a.S.prog.mix).toEqual(DEF.prog.mix);
    expect(a.said('applyMix').length).toBe(5);
  });
  it('tempo and swing sliders show their value at once', () => {
    const a = fresh(state());
    expect(a.run('ptempo', '132').r).toBe('norender');
    expect([a.S.prog.tempo, a.W.nodes['#ptv'].textContent]).toEqual([132, '132']);
    expect(a.said('tempo')).toEqual([['tempo', 132]]);
    a.run('gtempo', '88');
    expect([a.S.gtempo, a.W.nodes['#gtv'].textContent]).toEqual([88, '88']);
    const s = a.run('gswing', '30');
    expect(a.S.groove.swing).toBe(0.3);
    expect(s.c.snap().text).toBe('30%');
  });
  it('a drum box cycles and sounds; changing the grid keeps hits in place', () => {
    const a = fresh(state());
    a.run('gclear');
    a.run('step', 'kick|0');
    a.run('step', 'kick|0');
    a.run('step', 'snare|8');
    expect([a.S.groove.tracks.kick[0], a.S.groove.tracks.snare[8]]).toEqual([2, 1]);
    expect(a.said('hit').map(h => h[1])).toEqual([
      ['kick', 0, 0.6],
      ['kick', 0, 1],
      ['snare', 0, 0.6]
    ]);
    expect(a.said('steps').length).toBe(3);
    a.run('gsteps', '12');
    expect([a.S.groove.steps, a.S.groove.tracks.kick.length, a.S.groove.tracks.kick[0], a.S.groove.tracks.snare[6]]).toEqual([
      12, 12, 2, 1
    ]);
  });
  it('choosing a groove while the progression plays stops it', () => {
    const a = fresh(state());
    a.W.now.playing = 'prog';
    a.run('pgroove', 'g2');
    expect(a.S.groove.name).toBe(GROOVES[2].name);
    expect(a.said('stopAll').length).toBe(1);
    a.run('pgroove', 'cur');
    expect(a.S.groove.name).toBe(GROOVES[2].name);
  });
});

describe('the Jam page', () => {
  const jm = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}) => fresh(state({ view: 'jam', ...over }, prog));
  const chords = (S: AppState): string => S.prog.items.map(it => T.chordName(T.spell(S.prog.key, it.iv), it.q)).join(' ');
  it('a form loads in its usual key with its tempo and feel, starts the band, and Undo puts everything back', () => {
    const a = jm({}, { key: 'F', mode: 'major', tempo: 77 });
    a.S.prog.parts.guitar.comp = 'picked';
    const before = plain(a.S);
    a.run('jamform', 'blues');
    expect(chords(a.S)).toBe('A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7');
    expect(a.S.prog).toMatchObject({ key: 'A', mode: 'mixolydian', tempo: 92, bass: 'walking', sel: 0, from: '12-bar blues', sev: true });
    expect(a.S.groove.name).toBe('Blues shuffle');
    expect(a.S.jam.form).toBe('blues');
    expect(JM.formOf(a.S)!.id).toBe('blues');
    // what was there is not lost silently: the message says how to get it back, and the band starts
    expect(String(a.said('toast')[0][1])).toContain('Undo');
    expect(a.said('playProg').length).toBe(1);
    expect(a.said('stopAll').length).toBe(1);
    expect(a.M.hist.length).toBe(1);
    a.run('jamundo');
    expect(plain(a.S)).toEqual(before);
    expect(a.M.hist.length).toBe(0);
  });
  it('one form after another: each Undo goes back one, and every form loads what jam.ts says', () => {
    const a = jm(),
      seen: unknown[] = [plain(a.S)];
    JM.FORMS.forEach(f => {
      a.run('jamform', f.id);
      expect(a.S.prog).toMatchObject({ key: f.key, mode: f.mode, tempo: f.tempo, bass: f.bass });
      expect(a.S.prog.items).toEqual(JM.formItems(f));
      expect(a.S.prog.items.every(it => it.iv === PG.ivFor(f.mode, it.semi))).toBe(true);
      expect([a.S.prog.parts.guitar.comp, a.S.prog.parts.keys.comp, a.S.groove.name]).toEqual([f.gc, f.kc, f.groove]);
      expect(a.S.prog.sev).toBe(f.id !== 'mixo' && f.id !== 'desc');
      expect(a.S.prog.mix.drums.m).toBe(false);
      seen.push(plain(a.S));
    });
    expect(a.said('playProg').length).toBe(6);
    for (let k = JM.FORMS.length - 1; k >= 0; k--) {
      a.run('jamundo');
      expect(plain(a.S)).toEqual(seen[k]);
    }
  });
  it('a form that is not offered does nothing; "your own chords" keeps the chords and drops the form', () => {
    const a = jm(),
      before = plain(a.S);
    a.run('jamform', 'nope');
    expect(plain(a.S)).toEqual(before);
    expect(a.M.hist.length).toBe(0);
    a.run('jamform', 'funk');
    const loaded = plain(a.S.prog);
    a.run('jamform', '');
    expect(a.S.jam.form).toBe('');
    expect(plain(a.S.prog)).toEqual(loaded);
    expect(a.said('playProg').length).toBe(1);
  });
  it('Undo on the Jam page takes back a loaded form and nothing else', () => {
    const a = jm();
    expect(ACTS.jamUndo(a.M)).toBe(false);
    // a change made on the Rehearsal page is not the Jam page's to take back
    a.run('pclear');
    expect(a.M.hist.length).toBe(1);
    expect(ACTS.jamUndo(a.M)).toBe(false);
    const cleared = plain(a.S);
    a.run('jamundo');
    expect(plain(a.S)).toEqual(cleared);
    expect(a.M.hist.length).toBe(1);
    a.run('jamform', 'desc');
    expect(ACTS.jamUndo(a.M)).toBe(true);
    a.run('jamundo');
    expect(plain(a.S)).toEqual(cleared);
    expect(ACTS.jamUndo(a.M)).toBe(false);
  });
  it('a feel sets the groove and the bass line, keeps the chords and the tempo, and Undo puts both back', () => {
    const a = jm({}, { tempo: 77, bass: 'walking' });
    const groove = a.S.groove.name,
      items = plain(a.S.prog.items);
    a.run('jamfeel', 'nope');
    expect([a.S.groove.name, a.S.prog.bass]).toEqual([groove, 'walking']);
    a.S.jam.parts.bass = 'std';
    a.run('jamfeel', 'mysterious');
    expect([a.S.groove.name, a.S.prog.bass, a.S.jam.parts.bass, a.S.prog.tempo]).toEqual(['Floor-tom rock', 'pedal', '', 77]);
    expect(plain(a.S.prog.items)).toEqual(items);
    expect(a.said('playProg').length).toBe(0);
    a.run('jamundo');
    expect([a.S.groove.name, a.S.prog.bass, a.S.jam.parts.bass]).toEqual([groove, 'walking', 'std']);
    // a band that is playing starts again with the feel
    a.W.now.playing = 'prog';
    a.run('jamfeel', 'funky');
    expect([a.S.groove.name, a.S.prog.bass]).toEqual(['Funk 16ths', 'funk']);
    expect(a.said('playProg').length).toBe(1);
  });
  it('the reference sheets of the Jam page are its own, and the routine’s clock starts, moves on and stops', () => {
    const a = jm();
    a.run('isheet', 'feel');
    expect([a.S.jam.sheet, a.S.imp.sheet]).toEqual(['feel', DEF.imp.sheet]);
    a.run('isheet', 'licks');
    expect([a.S.jam.sheet, a.S.imp.sheet]).toEqual(['feel', DEF.imp.sheet]);
    expect(a.M.routine).toBe(0);
    a.run('jamroutine', 'next');
    expect(a.M.routine).toBe(0);
    a.run('jamroutine', 'start');
    expect(a.M.routine).toBeGreaterThan(0);
    expect(a.said('playProg').length).toBe(1);
    const t0 = a.M.routine;
    a.run('jamroutine', 'next');
    expect(t0 - a.M.routine).toBeGreaterThanOrEqual(120_000 - 50);
    a.run('jamroutine', 'go|7');
    expect(t0 - a.M.routine).toBeGreaterThanOrEqual(14 * 60_000 - 50);
    a.run('jamroutine', 'next');
    expect(a.M.routine).toBe(0);
    a.run('jamroutine', 'go|9');
    expect(a.M.routine).toBe(0);
    a.run('jamroutine', 'start');
    a.run('jamroutine', 'stop');
    expect(a.M.routine).toBe(0);
  });
  it('the role, what the band does, what is under you and the count-in take only what is offered', () => {
    const a = jm(),
      parts = plain(a.S.prog.parts),
      bass = a.S.prog.bass;
    ['rhythm', 'bass', 'keys', 'drums', 'lead'].forEach(r => a.run('jamrole', r));
    expect(a.S.jam.role).toBe('lead');
    a.run('jamrole', 'bass');
    a.run('jamrole', 'nope');
    expect(a.S.jam.role).toBe('bass');
    // the saved band is not changed by the role
    expect(plain(a.S.prog.parts)).toEqual(parts);
    expect(a.S.prog.bass).toBe(bass);
    a.run('jamband', 'trade');
    a.run('jamband', 't3');
    expect(a.S.jam.band).toBe('trade');
    // (choosing to trade folds its group of controls open)
    expect(a.S.jam.open).toEqual(['trade']);
    a.run('jamunder', 'drums');
    a.run('jamunder', 'nope');
    expect(a.S.jam.under).toBe('drums');
    a.run('jamcount', '2');
    expect(a.S.jam.count).toBe(2);
    a.run('jamcount', '7');
    a.run('jamcount', '');
    expect(a.S.jam.count).toBe(2);
    a.run('jamcount', '0');
    expect(a.S.jam.count).toBe(0);
    [
      ['jamtlen', 'chorus', '3', 'tlen'],
      ['jamfirst', 'band', 'me', 'first'],
      ['jamanswer', 'drums', 'sax', 'answer'],
      ['jamending', 'tag4', 'fade', 'ending'],
      ['jamkeyin', 'session', 'x', 'keyIn']
    ].forEach(([act, good, bad, k]) => {
      a.run(act, good);
      a.run(act, bad);
      expect((a.S.jam as unknown as Record<string, unknown>)[k]).toBe(good);
    });
    a.run('jamchoruses', '4');
    a.run('jamchoruses', '5');
    a.run('jamchoruses', 'x');
    expect(a.S.jam.choruses).toBe(4);
    expect(a.said('buildPlan').length).toBe(0);
  });
  it('the key: a form loads in its usual key or the session’s, and the tune can be moved after loading', () => {
    const a = jm({}, { key: 'F' });
    a.run('jamkeyin', 'session');
    a.run('jamform', 'blues');
    expect(a.S.prog.key).toBe('F');
    expect(chords(a.S)).toBe('F7 F7 F7 F7 B♭7 B♭7 F7 F7 C7 B♭7 F7 C7');
    expect(JM.formOf(a.S)!.id).toBe('blues');
    // up a semitone, and down again; then straight to a key
    const items = plain(a.S.prog.items);
    a.run('jamkey', '+1');
    expect(T.pc(a.S.prog.key)).toBe(6);
    a.run('jamkey', '-1');
    expect(a.S.prog.key).toBe('F');
    a.run('jamkey', '-1');
    expect(a.S.prog.key).toBe('E');
    expect(chords(a.S).split(' ')[0]).toBe('E7');
    a.run('jamkey', 'Bb');
    expect(a.S.prog.key).toBe('Bb');
    a.run('jamkey', 'H');
    a.run('jamkey', '');
    expect(a.S.prog.key).toBe('Bb');
    // the chords keep their places in the key, so the form is still the form
    expect(plain(a.S.prog.items)).toEqual(items);
    expect(JM.formOf(a.S)!.id).toBe('blues');
    // twelve steps up come back to the same key
    for (let k = 0; k < 12; k++) a.run('jamkey', '+1');
    expect(T.pc(a.S.prog.key)).toBe(10);
    // in its usual key again
    a.run('jamkeyin', 'usual');
    a.run('jamform', 'blues');
    expect(a.S.prog.key).toBe('A');
  });
  it('a library progression can be jammed on: it loads in the session’s key, the band starts, and Undo takes it back', () => {
    const a = jm({}, { key: 'G' }),
      before = plain(a.S),
      i = PRESETS.findIndex(p => p.name !== a.S.prog.from && p.items.length > 2);
    a.run('jamform', 'lib:' + i);
    expect(a.S.prog.from).toBe(PRESETS[i].name);
    expect(a.S.prog.key).toBe('G');
    expect(a.S.prog.items.map(it => [it.semi, it.q, it.b])).toEqual(PRESETS[i].items.map(x => [x[0], x[1], x[2]]));
    expect(a.S.jam.form).toBe('');
    expect(a.said('playProg').length).toBe(1);
    expect(ACTS.jamUndo(a.M)).toBe(true);
    a.run('jamundo');
    expect(plain(a.S)).toEqual(before);
    a.run('jamform', 'lib:9999');
    a.run('jamform', 'lib:x');
    expect(plain(a.S)).toEqual(before);
  });
  it('each member of the band In, Out or Auto: only what is offered, and the saved band is never changed', () => {
    const a = jm(),
      band = plain([a.S.prog.parts, a.S.prog.bass, a.S.prog.mix]);
    a.run('jammember', 'bass|out');
    a.run('jammember', 'drums|in');
    a.run('jammember', 'kazoo|in');
    a.run('jammember', 'keys|loud');
    a.run('jammember', 'guitar');
    expect(a.S.jam.members).toEqual({ drums: 'in', bass: 'out', keys: 'auto', guitar: 'auto', lead: 'auto' });
    expect(plain([a.S.prog.parts, a.S.prog.bass, a.S.prog.mix])).toEqual(band);
    // a band that is playing takes the change at once
    a.W.now.playing = 'prog';
    a.run('jammember', 'keys|out');
    expect(a.said('buildPlan').length).toBe(1);
    // leaving the page: the band is itself again (the plan is rebuilt), and the choices wait for the next jam
    a.run('nav', 'progressions');
    expect(a.said('buildPlan').length).toBe(2);
    expect(a.S.jam.members.keys).toBe('out');
    expect(plain([a.S.prog.parts, a.S.prog.bass, a.S.prog.mix])).toEqual(band);
    // back to how the page starts
    a.run('jamreset');
    expect(a.S.jam).toEqual({ ...DEF.jam, open: a.S.jam.open });
  });
  it('the solo order: soloists are added at the end and taken out, one always stays, eight at most', () => {
    const a = jm();
    expect(a.S.jam.order).toEqual(['you', 'keys']);
    a.run('jamorder', 'add|drums');
    a.run('jamorder', 'add|sax');
    a.run('jamorder', 'add|you');
    expect(a.S.jam.order).toEqual(['you', 'keys', 'drums', 'you']);
    a.run('jamorder', 'del|1');
    a.run('jamorder', 'del|9');
    expect(a.S.jam.order).toEqual(['you', 'drums', 'you']);
    a.run('jamorder', 'del|0');
    a.run('jamorder', 'del|0');
    a.run('jamorder', 'del|0');
    expect(a.S.jam.order).toEqual(['you']);
    for (let k = 0; k < 12; k++) a.run('jamorder', 'add|bass');
    expect(a.S.jam.order.length).toBe(8);
  });
  it('the long jam’s sections: in or out (one always stays), a length and a level each, and a reset', () => {
    const a = jm();
    a.run('jamsec', '0|on');
    expect(a.S.jam.shape[0].on).toBe(false);
    a.run('jamsec', '0|on');
    expect(a.S.jam.shape[0].on).toBe(true);
    a.run('jamsec', '9|on');
    a.run('jamsec', '2c', { k: 'len', i: '3' });
    a.run('jamsec', '99', { k: 'len', i: '3' });
    a.run('jamsec', '2', { k: 'level', i: '4' });
    a.run('jamsec', '9', { k: 'level', i: '4' });
    expect(a.S.jam.shape[3]).toEqual({ on: true, len: '2c', level: 4 });
    expect(a.S.jam.shape[4]).toEqual({ on: true, len: 'auto', level: 2 });
    for (let i = 0; i < 8; i++) if (a.S.jam.shape[i].on) a.run('jamsec', i + '|on');
    expect(a.S.jam.shape.filter(s => s.on).length).toBe(1);
    a.run('jamshapereset');
    expect(a.S.jam.shape).toEqual(DEF.jam.shape);
  });
  it('a jam set-up is saved under a name and loaded again: the tune and every choice; Undo puts the tune back', () => {
    const a = jm();
    a.run('jamform', 'dorian');
    a.run('jamrole', 'bass');
    a.run('jamband', 'solos');
    a.run('jamorder', 'add|drums');
    a.run('jamending', 'tag2');
    a.run('jamchoruses', '6');
    a.run('jammember', 'guitar|out');
    a.run('ptempo', '131');
    a.run('jamname', '  Friday  ');
    a.run('jamsave');
    expect(a.M.jams.map(j => j.name)).toEqual(['Friday']);
    expect(a.M.jamName).toBe('');
    expect(a.said('store').map(c => c[1])).toContain('jams');
    const kept = plain(a.M.jams[0]),
      tune = plain([a.S.prog.key, a.S.prog.mode, a.S.prog.items, a.S.prog.tempo, a.S.groove.name]),
      jam = plain(a.S.jam);
    // what is saved survives the check every saved list gets on load
    expect(cleanJams(plain(a.M.jams))).toEqual([kept]);
    // change everything, then load it back
    a.run('jamform', 'funk');
    a.run('jamreset');
    a.run('jamrole', 'keys');
    expect(a.S.prog.from).toBe('One-chord funk');
    const funk = plain(a.S.prog.items);
    a.run('jamload', '0');
    expect(plain([a.S.prog.key, a.S.prog.mode, a.S.prog.items, a.S.prog.tempo, a.S.groove.name])).toEqual(tune);
    expect({ ...a.S.jam, open: [] }).toEqual({ ...(jam as AppState['jam']), open: [] });
    expect(JM.formOf(a.S)!.id).toBe('dorian');
    // changing the session afterwards does not change what was saved
    a.S.prog.items[0].b = 2;
    a.S.jam.order.push('you');
    expect(plain(a.M.jams[0])).toEqual(kept);
    // Undo: the tune that was there before the load
    a.run('jamundo');
    expect(plain(a.S.prog.items)).toEqual(funk);
    // the same name again replaces it; with no name typed it is named after the tune and its key
    a.run('jamname', 'Friday');
    a.run('jamsave');
    expect(a.M.jams.length).toBe(1);
    a.run('jamsave');
    expect(a.M.jams.map(j => j.name)).toEqual(['Friday', 'One-chord funk in E']);
    a.run('jamload', '7');
    a.run('jamdel', '0');
    expect(a.M.jams.map(j => j.name)).toEqual(['One-chord funk in E']);
    // nothing to save without chords
    a.S.prog.items = [];
    a.run('jamsave');
    expect(a.M.jams.length).toBe(1);
  });
  it('the written parts: a form loads with its standard ones on show, each can be chosen, and they are saved and undone', () => {
    const a = jm();
    expect(a.S.jam.parts).toEqual({ bass: '', chords: '', arps: '', show: 'notes' });
    a.run('jamform', 'blues');
    expect(a.S.jam.parts).toEqual({ bass: 'std', chords: 'basic', arps: 'seventh', show: 'part' });
    // the bass: a written line, or one of the band's styles (which also sets the style)
    a.run('jambass', 'p:busy');
    expect([a.S.jam.parts.bass, a.S.prog.bass]).toEqual(['busy', 'walking']);
    a.run('jambass', 'eighths');
    expect([a.S.jam.parts.bass, a.S.prog.bass]).toEqual(['', 'eighths']);
    a.run('jambass', 'p:nope');
    a.run('jambass', 'nope');
    expect([a.S.jam.parts.bass, a.S.prog.bass]).toEqual(['', 'eighths']);
    a.run('jambass', 'p:simple');
    expect([a.S.jam.parts.bass, a.S.prog.bass]).toEqual(['simple', 'eighths']);
    a.run('jamchords', 'colour');
    a.run('jamchords', 'nope');
    a.run('jamarps', 'triad');
    a.run('jamarps', 'nope');
    a.run('jamarps', '');
    a.run('jamshow', 'arps');
    a.run('jamshow', 'nope');
    expect(a.S.jam.parts).toEqual({ bass: 'simple', chords: 'colour', arps: 'triad', show: 'arps' });
    a.run('jamchords', '');
    expect(a.S.jam.parts.chords).toBe('');
    a.run('jamchords', 'shell');
    // saved with the set-up, and back when it is loaded
    a.run('jamname', 'Parts');
    a.run('jamsave');
    expect(a.M.jams[0].jam.parts).toEqual({ bass: 'simple', chords: 'shell', arps: 'triad', show: 'arps' });
    a.run('jamform', 'funk');
    expect(a.S.jam.parts).toEqual({ bass: 'std', chords: 'basic', arps: 'seventh', show: 'part' });
    // Undo brings back the tune that was there with the parts it had
    a.run('jamundo');
    expect(a.S.jam.parts).toEqual({ bass: 'simple', chords: 'shell', arps: 'triad', show: 'arps' });
    a.run('jamform', 'mixo');
    a.run('jamload', '0');
    expect(a.S.jam.parts).toEqual({ bass: 'simple', chords: 'shell', arps: 'triad', show: 'arps' });
    expect(JM.formOf(a.S)!.id).toBe('blues');
    // a set-up saved before there were parts loads with none chosen
    delete (a.M.jams[0].jam as Partial<AppState['jam']>).parts;
    a.run('jamload', '0');
    expect(a.S.jam.parts).toEqual({ bass: '', chords: '', arps: '', show: 'notes' });
    // Reset: the form's standard parts again; a progression from the library: generated ones
    a.run('jamshow', 'notes');
    a.run('jamreset');
    expect(a.S.jam.parts).toEqual({ bass: 'std', chords: 'basic', arps: 'seventh', show: 'part' });
    a.run('jamform', 'lib:0');
    expect(a.S.jam.parts).toEqual({ bass: '', chords: 'gen', arps: 'gen', show: 'part' });
    // the Parts group folds like the others
    a.run('jamgrp', 'parts');
    expect(a.S.jam.open).toContain('parts');
  });
  it('the groups of controls fold open and shut, and the groove can be changed in place', () => {
    const a = jm();
    a.run('jamgrp', 'band');
    a.run('jamgrp', 'shape');
    a.run('jamgrp', 'nope');
    expect(a.S.jam.open).toEqual(['band', 'shape']);
    a.run('jamgrp', 'band');
    expect(a.S.jam.open).toEqual(['shape']);
    a.run('jamgroove', 'g3');
    expect(a.S.groove.name).toBe(GROOVES[3].name);
    expect(a.said('playProg').length).toBe(0);
    // a band that is playing starts again with the new groove
    a.W.now.playing = 'prog';
    a.run('jamgroove', 'g1');
    expect(a.S.groove.name).toBe(GROOVES[1].name);
    expect(a.said('playProg').length).toBe(1);
  });
  it('a band that is playing takes a new role at once, and "last time" is passed to the player', () => {
    const a = jm();
    a.W.now.playing = 'prog';
    a.run('jamrole', 'rhythm');
    expect(a.said('buildPlan').length).toBe(1);
    a.run('jamend');
    expect(a.said('lastTime').length).toBe(1);
    // leaving the page: the band is put back together (the plan is built again without the role)
    a.run('nav', 'progressions');
    expect(a.said('buildPlan').length).toBe(2);
    expect(a.S.jam.role).toBe('rhythm');
  });
});

describe('the Write page', () => {
  const FIFTIES = [
    { semi: 0, iv: '1', q: 'maj', b: 4 },
    { semi: 9, iv: '6', q: 'min', b: 4 },
    { semi: 5, iv: '4', q: 'maj', b: 4 },
    { semi: 7, iv: '5', q: 'maj', b: 4 }
  ];
  const wr = (write: Partial<AppState['write']> = {}, prog: Partial<AppState['prog']> = {}) => {
    const S = state({ view: 'write' }, { key: 'C', mode: 'major', sev: false, items: plain(FIFTIES), ...prog });
    Object.assign(S.write, { half: 'prog', pidea: 'borrow' }, write);
    return fresh(S);
  };
  const chords = (S: AppState): string =>
    S.prog.items.map(it => T.chordName(T.spell(S.prog.key, it.iv), it.q) + (it.b === 4 ? '' : ':' + it.b)).join(' ');
  it('the half and the idea take only what is offered, and a new idea forgets the chord picked', () => {
    const a = wr();
    a.run('wtarget', '3');
    a.run('wopt', '1');
    expect(a.M.write).toMatchObject({ target: 3, opt: 1 });
    a.run('widea', 'relative');
    expect(a.S.write.pidea).toBe('relative');
    expect(a.M.write).toMatchObject({ target: -1, opt: 0 });
    a.run('widea', 'motif');
    a.run('widea', 'nope');
    expect(a.S.write.pidea).toBe('relative');
    a.run('whalf', 'solo');
    a.run('widea', 'arc');
    expect(a.S.write).toMatchObject({ half: 'solo', sidea: 'arc', pidea: 'relative' });
    a.run('whalf', 'nope');
    expect(a.S.write.half).toBe('solo');
  });
  it('Apply puts the result in the session and Undo restores the session exactly', () => {
    const a = wr(),
      before = plain(a.S);
    a.run('wapply');
    expect(chords(a.S)).toBe('C Am Fm G');
    expect(a.M.write.applied).toBe('borrow');
    expect(a.S.prog.sel).toBe(2);
    a.run('wundo');
    expect(plain(a.S)).toEqual(before);
    expect(a.M.write.applied).toBe('');
    expect(a.M.hist.length).toBe(0);
  });
  it('the tools stack: each works on what the last one left, and each Undo takes one step back', () => {
    const a = wr();
    a.run('wapply');
    a.run('widea', 'secdom');
    a.run('wtarget', '1');
    a.run('wapply');
    expect(chords(a.S)).toBe('C:2 E7:2 Am Fm G');
    a.run('widea', 'qa');
    a.run('wapply');
    expect(chords(a.S)).toBe('C:2 E7:2 Am Fm G C:2 E7:2 Am Fm:2 G:2 C');
    a.run('widea', 'tritone');
    a.run('wapply');
    // left to itself the tritone tool takes the last dominant
    expect(chords(a.S)).toBe('C:2 E7:2 Am Fm G C:2 B♭7:2 Am Fm:2 G:2 C');
    expect(a.M.hist.length).toBe(4);
    a.run('wundo');
    a.run('wundo');
    expect(chords(a.S)).toBe('C:2 E7:2 Am Fm G');
    a.run('wundo');
    a.run('wundo');
    expect(chords(a.S)).toBe('C Am F G');
  });
  it('the progression page’s own Undo takes a tool’s change back too, and its own changes still undo as before', () => {
    const a = wr({ pidea: 'pedal' }, { bass: 'root' });
    a.run('wapply');
    expect(a.S.prog.bass).toBe('pedal');
    expect(chords(a.S)).toBe('C Am F G');
    a.run('pundo');
    expect(a.S.prog.bass).toBe('root');
    a.X.pushHist();
    a.S.prog.items.pop();
    a.run('pundo');
    expect(chords(a.S)).toBe('C Am F G');
  });
  it('a tool that does not apply changes nothing', () => {
    const a = wr({ pidea: 'tritone' }),
      before = plain(a.S);
    a.run('wapply');
    expect(plain(a.S)).toEqual(before);
    expect(a.M.hist.length).toBe(0);
  });
  it('the skeleton: a chip chooses the chord of a step and sounds it; Apply writes the four chords', () => {
    const a = wr({ pidea: 'skel' }, { sev: true });
    a.run('wsk', '1.1');
    a.run('wsk', '2.2');
    a.run('wsk', '7.0');
    expect(a.M.write.sk).toEqual([0, 1, 2, 0]);
    expect(a.said('play').length).toBe(2);
    a.run('wapply');
    expect(chords(a.S)).toBe('Cmaj7 Fmaj7 D♭7 Cmaj7');
    expect(a.S.prog.from).toBe('Skeleton');
    a.run('wundo');
    expect(chords(a.S)).toBe('C Am F G');
  });
  it('a library progression with one change loads like the library does, in the session’s key, and undoes fully', () => {
    const a = wr({ pidea: 'lib' }, { key: 'G', tempo: 77, feel: true }),
      before = plain(a.S),
      i = PRESETS.findIndex(p => p.name === 'Doo-wop');
    a.run('wlib', String(i));
    a.run('wlib', '9999');
    expect(a.M.write.lib).toBe(i);
    a.run('wchg', '2');
    const want = WR.libTool(a.S.prog, i, 2);
    a.run('wapply');
    expect(a.S.prog.items).toEqual(want.after);
    expect(a.S.prog.key).toBe('G');
    expect(a.S.prog.from).toBe('Doo-wop, changed');
    // its feel came with it, as when it is loaded from the library
    expect(a.S.prog.tempo).toBe(PRESETS[i].feel.tempo);
    a.run('wundo');
    expect(plain(a.S)).toEqual(before);
  });
  it('hearing a version asks the player for it and changes nothing', () => {
    const a = wr(),
      before = plain(a.S);
    expect(a.run('whear', 'before').r).toBe('norender');
    a.run('whear', 'after');
    a.run('whear', 'cad:0');
    a.run('whear', 'cad:9');
    const alts = a.said('playAlt').map(l => (l[1] as [string, AppState['prog']])[0]),
      progs = a.said('playAlt').map(l => (l[1] as [string, AppState['prog']])[1]);
    expect(alts).toEqual(['before', 'after', 'cad:0']);
    expect(progs.map(p => p.items.map(it => it.q).join(' '))).toEqual(['maj min maj maj', 'maj min min maj', '7 maj']);
    a.run('widea', 'pedal');
    a.run('whear', 'after');
    expect((a.said('playAlt')[3][1] as [string, AppState['prog']])[1].bass).toBe('pedal');
    a.run('whalf', 'solo');
    a.run('whear', 'motif');
    a.run('whear', 'arc');
    expect(a.said('playLine').length).toBe(1);
    expect((a.said('playAlt')[4][1] as [string, AppState['prog']])[1].items.length).toBe(16);
    expect(plain(a.S.prog)).toEqual(before.prog);
  });
  it('the motif: a transform, a starting motif, the length a tap adds, and taps on the grid', () => {
    const a = wr({ half: 'solo', sidea: 'motif' });
    a.run('wxf', 'invert');
    a.run('wxf', 'nope');
    a.run('wlen', '4');
    a.run('wlen', '3');
    expect(a.S.write).toMatchObject({ xf: 'invert', len: '4' });
    // a quarter note put on beat 1 takes the place of the note that started inside it
    a.run('wcell', '1|7');
    expect(a.S.write.motif.map(n => [n.s, n.l, n.d])).toEqual([
      [1, 4, 7],
      [6, 2, 5],
      [8, 6, 4]
    ]);
    a.run('wmotif', 'step');
    expect(a.S.write.motif).toEqual(DATA.WRITE_MOTIFS.find(m => m[0] === 'step')![2].map(([s, l, d]) => ({ s, l, d })));
    a.run('wmotif', 'third');
    a.run('wlen', '2');
    a.run('wcell', '0|0');
    expect(a.S.write.motif[0]).toEqual({ s: 0, l: 2, d: 0 });
    expect(a.S.write.motif.length).toBe(5);
    // a note added is heard (two so far); one taken off is not
    expect(a.said('play').length).toBe(2);
    a.run('wcell', '1|0');
    expect(a.S.write.motif.length).toBe(4);
    expect(a.said('play').length).toBe(2);
    a.run('wcell', 'x|y');
    expect(a.S.write.motif.length).toBe(4);
  });
  it('a link opens the Improvise part with the drill on or a sheet of its reference open, or the Jam page trading', () => {
    const a = wr({ half: 'solo', sidea: 'tips' });
    a.run('wgo', 'drill:beat1');
    expect(a.S.imp.drill).toBe('beat1');
    expect(a.W.location.hash).toBe('improvise');
    a.run('wgo', 'sheet:games');
    expect(a.S.imp).toMatchObject({ sheet: 'games', ref: 'open' });
    a.run('wgo', 'drill:nope');
    a.run('wgo', 'sheet:nope');
    a.run('wgo', 'jam:nope');
    expect(a.S.imp).toMatchObject({ drill: 'beat1', sheet: 'games' });
    expect(a.S.jam.band).toBe('all');
    expect(a.S.view).toBe('improvise');
    // the tip about trading opens the Jam page with the band trading fours
    a.run('wgo', 'jam:t4');
    expect([a.S.jam.band, a.S.jam.tlen]).toEqual(['trade', '4']);
    expect(a.S.view).toBe('jam');
  });
  it('the Workshop is one section: the rail opens the part last on show, and its switch moves between the three', () => {
    const a = fresh(state({ view: 'chords' }));
    a.run('nav', 'workshop');
    expect([a.S.view, a.S.write.half]).toEqual(['write', 'prog']);
    a.run('shop', 'solo');
    expect([a.S.view, a.S.write.half]).toEqual(['write', 'solo']);
    a.run('shop', 'imp');
    expect([a.S.view, a.S.shop]).toEqual(['improvise', 'improvise']);
    // away and back: the part last on show
    a.run('nav', 'chords');
    a.run('nav', 'workshop');
    expect(a.S.view).toBe('improvise');
    a.run('shop', 'prog');
    expect([a.S.view, a.S.write.half, a.S.shop]).toEqual(['write', 'prog', 'write']);
    a.run('shop', 'nope');
    expect(a.S.view).toBe('write');
    a.run('nav', 'jam');
    a.run('nav', 'workshop');
    expect(a.S.view).toBe('write');
    // the old entries still go to their halves; a page that does not exist goes nowhere
    a.run('nav', 'improvise');
    expect(a.S.view).toBe('improvise');
    a.run('nav', 'nowhere');
    expect(a.S.view).toBe('improvise');
    a.run('nav', 'notebook');
    expect(a.S.view).toBe('notebook');
  });
  it('leaving the page stops what it was playing', () => {
    const a = wr();
    a.W.now.playing = 'alt';
    a.run('nav', 'chords');
    expect(a.said('stopAll').length).toBe(1);
  });
});

describe('the Improvise page', () => {
  const imp = (over: Partial<AppState> = {}) => fresh(state({ view: 'improvise', ...over }));
  it('each dropdown takes only a choice it offers', () => {
    const a = imp();
    a.run('inotes', 'blues');
    a.run('ilab', 'chord');
    a.run('idrill', 'three');
    a.run('isheet', 'modes');
    expect(a.S.imp).toMatchObject({ notes: 'blues', lab: 'chord', drill: 'three', sheet: 'modes' });
    a.run('inotes', 'nope');
    a.run('ilab', 'nope');
    a.run('idrill', 'nope');
    a.run('isheet', 'nope');
    expect(a.S.imp).toMatchObject({ notes: 'blues', lab: 'chord', drill: 'three', sheet: 'modes' });
    DATA.IMP_DRILLS.forEach(([id]) => {
      a.run('idrill', id);
      expect(a.S.imp.drill).toBe(id);
    });
  });
  it('the two switches turn, and nothing else changes', () => {
    const a = imp(),
      was = plain(a.S.imp);
    a.run('iahead');
    a.run('ipass');
    expect(a.S.imp).toEqual({ ...was, ahead: false, pass: false });
    a.run('iahead');
    a.run('ipass');
    expect(a.S.imp).toEqual(was);
  });
  it('a position must be one the neck has; changing the notes keeps the nearest position', () => {
    const a = imp({ inst: 'guitar' });
    a.run('ipos', '2');
    expect(a.S.imp.pos).toBe('2');
    a.run('ipos', '99');
    expect(a.S.imp.pos).toBe('all');
    a.run('ipos', 'junk');
    expect(a.S.imp.pos).toBe('all');
    a.run('ipos', '3');
    const lo = IM.position(a.S)!.lo;
    a.run('inotes', 'pent');
    const p = IM.position(a.S)!;
    expect(p).toBeTruthy();
    IM.positions(a.S).forEach(q => expect(Math.abs(p.lo - lo)).toBeLessThanOrEqual(Math.abs(q.lo - lo)));
    // the whole neck stays the whole neck
    a.run('ipos', 'all');
    a.run('inotes', 'key');
    expect(a.S.imp.pos).toBe('all');
  });
  it('the reference folds away and opens, and remembers which', () => {
    const a = imp();
    expect(a.S.imp.ref).toBe('auto');
    a.run('iref', 'shut');
    expect([a.S.imp.ref, IM.refOpen(a.S, true)]).toEqual(['shut', false]);
    a.run('iref', 'open');
    expect([a.S.imp.ref, IM.refOpen(a.S, false)]).toEqual(['open', true]);
  });
  it('a lick goes on the instrument, comes off when chosen again, and goes with its sheet', () => {
    const a = imp();
    a.run('isheet', 'licks');
    a.run('ilick', '2');
    expect(a.M.lick).toBe(2);
    a.run('ilick', '3');
    expect(a.M.lick).toBe(3);
    a.run('ilick', '3');
    expect(a.M.lick).toBe(-1);
    a.run('ilick', 'x');
    expect(a.M.lick).toBe(-1);
    a.run('ilick', '1');
    a.run('isheet', 'scales');
    expect(a.M.lick).toBe(-1);
    // it is not part of the saved settings
    expect(JSON.stringify(a.S)).not.toContain('lick"');
  });
  it('a chord of the lane is selected and sounds; while the band plays it is only selected', () => {
    const a = imp();
    a.run('isel', '2');
    expect(a.S.prog.sel).toBe(2);
    expect(a.said('play').length).toBe(1);
    a.run('isel', '99');
    expect(a.S.prog.sel).toBe(2);
    a.W.now.playing = 'prog';
    a.run('isel', '1');
    expect(a.S.prog.sel).toBe(1);
    expect(a.said('play').length).toBe(1);
  });
  it('the rail goes there and back; the band’s plan is redone when it is playing, since its lead sits out there', () => {
    const a = fresh(state({ view: 'progressions' }));
    a.run('nav', 'improvise');
    expect([a.S.view, a.M.page, a.W.location.hash]).toEqual(['improvise', '', 'improvise']);
    expect(a.said('buildPlan').length).toBe(0);
    a.W.now.playing = 'prog';
    a.run('nav', 'progressions');
    expect(a.S.view).toBe('progressions');
    expect(a.said('buildPlan').length).toBe(1);
    a.run('nav', 'chords');
    expect(a.said('buildPlan').length).toBe(1);
    a.run('nav', 'improvise');
    expect(a.said('buildPlan').length).toBe(2);
    // Play with the band is the Rehearsal's own Play
    a.run('pplay');
    expect(a.said('playProg').length).toBe(1);
  });
});

describe('the Reading page', () => {
  const rd = (over: Partial<AppState> = {}, read: Partial<AppState['read']> = {}) => {
    const S = state({ view: 'reading', ...over });
    Object.assign(S.read, read);
    return fresh(S);
  };
  it('Learn and Practise, the topic and each dropdown take only a choice they offer', () => {
    const a = rd();
    a.run('rmode', 'quiz');
    a.run('rtopic', 'chart');
    a.run('rshow', 'ledger');
    a.run('rpat2', 'synco');
    a.run('rnums', DATA.READ_NUMS[1][0]);
    a.run('rdrill', 'find');
    a.run('rclef', 'bass');
    a.run('rrange', 'ledger');
    a.run('racc', 'all');
    const want = {
      mode: 'quiz',
      topic: 'chart',
      show: 'ledger',
      pat: 'synco',
      nums: DATA.READ_NUMS[1][0],
      drill: 'find',
      clef: 'bass',
      range: 'ledger',
      acc: 'all'
    };
    expect(a.S.read).toMatchObject(want);
    ['rmode', 'rtopic', 'rshow', 'rpat2', 'rnums', 'rdrill', 'rclef', 'rrange', 'racc'].forEach(n => a.run(n, 'nope'));
    expect(a.S.read).toMatchObject(want);
    DATA.READ_TOPICS.forEach(([id]) => {
      a.run('rtopic', id);
      expect(a.S.read.topic).toBe(id);
    });
  });
  it('the two switches turn, and nothing else changes', () => {
    const a = rd(),
      was = plain(a.S.read);
    a.run('rnames');
    a.run('rcount');
    expect(a.S.read).toEqual({ ...(was as object), names: false, count: false });
    a.run('rnames');
    a.run('rcount');
    expect(a.S.read).toEqual(was);
  });
  it('a position must be one the neck has', () => {
    const a = rd({ inst: 'guitar', frets: 12 });
    a.run('rpos', '5');
    expect(a.S.read.pos).toBe('5');
    a.run('rpos', '11');
    expect(a.S.read.pos).toBe('all');
    a.run('rpos', 'open');
    expect(a.S.read.pos).toBe('open');
    a.run('rpos', 'x');
    expect(a.S.read.pos).toBe('all');
  });
  it('a note tapped on the staff goes on show and sounds; one the instrument does not have is left alone', () => {
    const a = rd({ inst: 'guitar' });
    a.run('rpick', '64');
    expect(a.M.read.pick).toBe(64);
    expect(a.said('play').length).toBe(1);
    a.run('rpick', '20');
    a.run('rpick', 'x');
    expect(a.M.read.pick).toBe(64);
    expect(a.said('play').length).toBe(1);
  });
  it('a fret tapped on the neck goes on show on the staff', () => {
    const a = rd({ inst: 'guitar' });
    a.run('rtap', '2:2');
    expect(a.M.read.pick).toBe(52);
    expect(a.said('play').length).toBe(1);
    const k = rd({ inst: 'keys' });
    k.run('rtap', 'k:61');
    expect(k.M.read.pick).toBe(61);
    k.run('rtap', '9:1');
    expect(k.M.read.pick).toBe(61);
  });
  it('a note of the tab phrase is picked by its number', () => {
    const a = rd({ inst: 'guitar' }, { topic: 'tab' });
    a.run('rtab', '4');
    expect(a.M.read.tabsel).toBe(4);
    a.run('rtab', '40');
    expect(a.M.read.tabsel).toBe(4);
    expect(a.said('play').length).toBe(1);
  });
  it('a key looked at on the circle leaves the session alone until it is made the session key', () => {
    const a = rd({}, { topic: 'keysig' });
    a.run('rksig', 'M:-3');
    expect([a.S.read.ksig, a.S.prog.key, a.S.prog.mode]).toEqual(['M:-3', 'C', 'major']);
    a.run('rksig', 'junk');
    expect(a.S.read.ksig).toBe('');
    a.run('rksig', 'm:4');
    a.run('rkuse');
    expect([a.S.read.ksig, a.S.prog.key, a.S.prog.mode]).toEqual(['', 'C#', 'aeolian']);
    // C flat major can be looked at, and not set
    a.run('rksig', 'M:-7');
    a.run('rkuse');
    expect([a.S.read.ksig, a.S.prog.key, a.S.prog.mode]).toEqual(['M:-7', 'C#', 'aeolian']);
    expect(a.said('toast').length).toBe(1);
  });
  it("the strip's key opens and shuts its pop-over, which sets a major or a minor key and keeps the chords", () => {
    const a = fresh(state({ view: 'scales' }, { key: 'C', mode: 'dorian' })),
      items = plain(a.S.prog.items);
    a.run('keypop');
    expect(a.M.keyPop).toBe(true);
    a.run('ckey', 'M:3');
    expect([a.S.prog.key, a.S.prog.mode, a.M.keyPop]).toEqual(['A', 'major', true]);
    a.run('ckey', 'm:-3');
    expect([a.S.prog.key, a.S.prog.mode]).toEqual(['C', 'aeolian']);
    a.run('ckey', 'M:-7');
    a.run('ckey', 'junk');
    expect([a.S.prog.key, a.S.prog.mode]).toEqual(['C', 'aeolian']);
    expect(a.S.prog.items.map(i => [i.semi, i.q, i.b])).toEqual(
      (items as { semi: number; q: string; b: number }[]).map(i => [i.semi, i.q, i.b])
    );
    expect(a.S.view).toBe('scales');
    a.run('kshow', 'sig');
    expect(a.M.keyShow).toBe('sig');
    a.run('kshow', 'x');
    expect(a.M.keyShow).toBe('chords');
    a.run('keypop');
    expect(a.M.keyPop).toBe(false);
    // going to another page shuts it
    a.run('keypop');
    a.run('nav', 'reading');
    expect([a.M.keyPop, a.M.refOpen]).toEqual([false, true]);
  });
  it('the trainer: an answer is scored once, Next asks again, Reset clears the slow spots', () => {
    const a = rd({ inst: 'guitar' }, { mode: 'quiz' });
    RD.ensure(a.S, a.M.read, 0, Date.now());
    expect(a.M.read.q!.id).toBe('guitar|treble|D4');
    a.run('rans', 'E');
    a.run('rans', 'D');
    expect(a.M.read).toMatchObject({ total: 1, right: 0, streak: 0 });
    expect(a.S.read.spots['guitar|treble|D4']).toEqual([1, 1, 0]);
    expect(a.said('play').length).toBe(1);
    a.run('rnext');
    expect(a.M.read.ans).toBe(null);
    expect(a.M.read.q!.id).not.toBe('guitar|treble|D4');
    a.run('rdrill', 'find');
    RD.ensure(a.S, a.M.read, 0, Date.now());
    const m = a.M.read.q!.m,
      cell = N.places(m, [40, 45, 50, 55, 59, 64], 17)[0];
    a.run('rtap', cell.join(':'));
    expect(a.M.read).toMatchObject({ total: 2, right: 1, streak: 1 });
    // in the trainer a tap does not move the note of the Learn side
    expect(a.M.read.pick).toBe(null);
    a.run('rreset');
    expect(a.S.read.spots).toEqual({});
    expect(a.M.read.total).toBe(2);
  });
  it('Play sounds the rhythm example; changing the example, the topic or the page stops it', () => {
    const a = rd({}, { topic: 'rhythm' });
    a.run('rplay');
    expect(a.said('playRead').length).toBe(1);
    const stops = () => a.said('stopAll').length;
    a.W.now.playing = 'read';
    a.run('rpat2', 'dotted');
    expect(stops()).toBe(1);
    a.W.now.playing = 'read';
    a.run('rtopic', 'notes');
    expect(stops()).toBe(2);
    a.W.now.playing = 'read';
    a.run('rmode', 'quiz');
    expect(stops()).toBe(3);
    a.W.now.playing = 'read';
    a.run('nav', 'scales');
    expect(stops()).toBe(4);
    expect(a.S.view).toBe('scales');
  });
});

describe('pages and panel sections', () => {
  it('a tab shows its section in place of the one showing; choosing it again changes nothing', () => {
    const a = fresh(state({ view: 'progressions', drawer: 'open' }, { psel: ['p-prog'] }));
    a.run('ptab', 'p-mix');
    expect([a.S.prog.psel, a.S.prog.ptab, a.M.scrollTo]).toEqual([['p-mix'], 'p-mix', 'p-mix']);
    a.run('ptab', 'p-mix');
    expect([a.S.prog.psel, a.S.drawer]).toEqual([['p-mix'], 'open']);
    a.run('ptab', 'p-lib');
    expect(a.S.prog.psel).toEqual(['p-lib']);
  });
  it('tabs on the other pages work the same, and nothing folds the panel away', () => {
    const a = fresh(state({ view: 'scales', drawer: 'open' }));
    a.S.dsel = { scales: ['shape', 'saved'] };
    a.run('dtab', 'chords');
    expect([a.S.dsel!.scales, a.M.scrollTo, a.S.drawer]).toEqual([['chords'], 'chords', 'open']);
    a.run('dtab', 'chords');
    expect(a.S.dsel!.scales).toEqual(['chords']);
    expect(Object.keys(a.X.ACT).filter(n => n === 'dtog' || n === 'ptog')).toEqual([]);
  });
  it('the Library and the Mix stand in the middle on any page; again, or going to a page, puts the instrument back', () => {
    const a = fresh(state({ view: 'chords' }));
    a.M.vpick = true;
    a.run('nav', 'library');
    expect([a.S.view, a.M.page, a.M.vpick, ACTS.libLens(a.S, a.M)]).toEqual(['chords', 'library', false, true]);
    a.run('nav', 'mix');
    expect([a.S.view, a.M.page, ACTS.libLens(a.S, a.M)]).toEqual(['chords', 'mix', false]);
    a.run('nav', 'mix');
    expect(a.M.page).toBe('');
    a.run('nav', 'library');
    a.run('nav', 'library');
    expect(a.M.page).toBe('');
    a.run('nav', 'library');
    a.run('nav', 'progressions');
    expect([a.S.view, a.S.prog.psel, a.M.page]).toEqual(['progressions', ['p-prog'], '']);
    a.run('nav', 'rhythm');
    expect(a.W.location.hash).toBe('rhythm');
    a.run('nav', 'mix');
    a.run('rigsel', 'bass');
    expect(a.M.page).toBe('rig');
    a.run('nav', 'mix');
    expect(a.M.page).toBe('mix');
  });
  it('the Repertoire stands in the middle on any page: again, or going to a page, puts the instrument back', () => {
    const a = fresh(state({ view: 'scales' }));
    a.M.vpick = true;
    a.run('nav', 'repertoire');
    expect([a.S.view, a.M.page, a.M.vpick]).toEqual(['scales', 'repertoire', false]);
    a.run('nav', 'repertoire');
    expect(a.M.page).toBe('');
    a.run('nav', 'repertoire');
    a.run('nav', 'arpeggios');
    expect([a.S.view, a.M.page]).toEqual(['arpeggios', '']);
    a.run('nav', 'repertoire');
    a.run('nav', 'library');
    expect([a.S.view, a.M.page]).toEqual(['arpeggios', 'library']);
    a.run('nav', 'repertoire');
    a.run('pageclose');
    expect([a.S.view, a.M.page]).toEqual(['arpeggios', '']);
  });
  it('what the Repertoire opens: a progression, a saved shape, an arpeggio you built, a new one', () => {
    const a = fresh(state({ view: 'chords' }));
    a.run('nav', 'repertoire');
    a.run('repprog', '3');
    expect(a.M.page).toBe('repertoire'); // nothing saved there
    a.M.progs.push({ name: 'Mine', key: 'F', mode: 'major', items: clone(a.S.prog.items).slice(0, 2), tempo: 100 } as never);
    a.run('repprog', String(a.M.progs.length - 1));
    expect([a.S.view, a.S.prog.psel, a.M.page, a.S.prog.key, a.S.prog.items.length]).toEqual(['progressions', ['p-prog'], '', 'F', 2]);
    a.run('nav', 'repertoire');
    a.run('repnew');
    expect([a.S.view, a.M.page, !!a.M.builder]).toEqual(['arpeggios', '', true]);
    a.run('bcancel');
    a.run('nav', 'repertoire');
    a.run('reparp', 'm7');
    expect([a.S.view, a.S.arp, a.M.page]).toEqual(['arpeggios', 'm7', '']);
    a.run('nav', 'repertoire');
    a.run('reparp', 'nope');
    a.run('repedit', 'nope');
    expect(a.M.page).toBe('repertoire');
    a.run('nav', 'scales');
    a.X.saveShape('scale');
    const id = a.M.shapes[a.M.shapes.length - 1].id;
    a.run('nav', 'chords');
    a.run('nav', 'repertoire');
    a.run('repshape', id);
    expect([a.S.view, a.M.page]).toEqual(['scales', '']);
  });
  it('the rail’s two groups fold open and shut', () => {
    const a = fresh(state({ view: 'progressions' }));
    expect([a.M.refOpen, a.M.rigOpen]).toEqual([true, false]);
    a.run('ref');
    a.run('rig');
    expect([a.M.refOpen, a.M.rigOpen]).toEqual([false, true]);
    a.run('nav', 'scales');
    expect(a.M.refOpen).toBe(true);
    a.run('rig');
    expect(a.M.rigOpen).toBe(false);
  });
  it('Repertoire folds open to Saved and the Notebook, and Band holds the Mix and Jam: opening one opens its group', () => {
    const a = fresh(state({ view: 'chords' }));
    expect([a.M.repOpen, a.M.rigOpen]).toEqual([false, false]);
    a.run('rep');
    expect(a.M.repOpen).toBe(true);
    a.run('rep');
    a.run('nav', 'notebook');
    expect([a.S.view, a.M.repOpen, a.M.rigOpen]).toEqual(['notebook', true, false]);
    a.run('rep');
    a.run('nav', 'repertoire');
    expect([a.M.page, a.M.repOpen]).toEqual(['repertoire', true]);
    a.run('nav', 'mix');
    expect([a.M.page, a.M.rigOpen]).toEqual(['mix', true]);
    a.run('rig');
    a.run('nav', 'jam');
    expect([a.S.view, a.M.page, a.M.rigOpen]).toEqual(['jam', '', true]);
  });
  it('Progressions (the library) sits in the Reference group, so opening it opens the group', () => {
    const a = fresh(state({ view: 'progressions' }));
    a.run('ref');
    expect(a.M.refOpen).toBe(false);
    a.run('nav', 'library');
    expect([a.M.page, a.M.refOpen, a.S.view]).toEqual(['library', true, 'progressions']);
    a.run('nav', 'library');
    expect([a.M.page, a.M.refOpen]).toEqual(['', true]);
  });
  it('an instrument under Band becomes the one on show and its page stands in the middle; the drums’ page is the step grid', () => {
    const a = fresh(state({ view: 'scales', inst: 'guitar' }));
    a.M.vpick = true;
    a.run('rigsel', 'bass');
    expect([a.S.view, a.S.inst, a.M.page, a.S.prog.mtab, a.M.vpick, a.M.rigOpen]).toEqual(['scales', 'bass', 'rig', 'bass', false, true]);
    a.run('rigsel', 'keys');
    expect([a.S.inst, a.M.page, a.S.prog.mtab]).toEqual(['keys', 'rig', 'keys']);
    a.run('pageclose');
    expect([a.S.view, a.M.page, a.S.inst]).toEqual(['scales', '', 'keys']);
    a.run('rigsel', 'drums');
    expect([a.S.view, a.M.page, a.S.inst, a.S.prog.mtab, a.M.back]).toEqual(['rhythm', '', 'keys', 'drums', 'scales']);
    a.run('rigsel', 'guitar');
    expect([a.S.view, a.M.page, a.S.inst]).toEqual(['scales', 'rig', 'guitar']);
    a.run('rigsel', 'kazoo');
    expect(a.S.inst).toBe('guitar');
    a.run('nav', 'chords');
    expect(a.M.page).toBe('');
    const b = fresh(state({ view: 'rhythm' }));
    b.run('rigsel', 'keys');
    expect([b.S.view, b.S.inst, b.M.page]).toEqual(['chords', 'keys', 'rig']);
    const c = fresh(state({ view: 'rhythm' }));
    c.run('instgo', 'bass');
    expect([c.S.view, c.S.inst]).toEqual(['chords', 'bass']);
  });
  it('a strum arrow flips one hit between down and up, can be undone, and leaves rests alone', () => {
    const a = fresh(state({ view: 'progressions' })),
      it0 = a.S.prog.items[0];
    a.run('grstep', '0|0');
    a.run('grstep', '0|1');
    expect(it0.rh!.guitar.slice(0, 3)).toEqual([1, 1, 0]);
    a.run('grdir', '0|0');
    a.run('grdir', '0|1');
    expect(it0.rh!.guitar.slice(0, 3)).toEqual([3, 5, 0]); // on the beat: down → up; off it: up → down
    a.run('grdir', '0|0');
    expect(it0.rh!.guitar[0]).toBe(5);
    a.run('grstep', '0|0');
    expect(it0.rh!.guitar[0]).toBe(6); // stays a downstroke as it becomes an accent
    const before = JSON.stringify(it0.rh);
    expect(a.run('grdir', '0|2').r).toBe('norender');
    expect(JSON.stringify(it0.rh)).toBe(before);
    a.run('pundo');
    expect(a.S.prog.items[0].rh!.guitar[0]).toBe(5);
  });
  it('a saved groove picked in the Library loads and shows the drums', () => {
    const a = fresh(state({ view: 'progressions' }));
    a.run('libgroove', '7');
    expect(a.S.view).toBe('progressions');
    a.M.grooves.push({ ...clone(a.S.groove), name: 'Mine', steps: 12 });
    a.run('libgroove', String(a.M.grooves.length - 1));
    expect([a.S.view, a.S.groove.name, a.S.groove.steps]).toEqual(['rhythm', 'Mine', 12]);
  });
  it('a session chip opens its chord’s pop-up on Voicing, on any page and instrument; again shuts it', () => {
    const a = fresh(state({ view: 'progressions' }, { sel: 0 }));
    a.M.vtab = 'build';
    a.run('sgo', '1');
    expect([a.S.prog.sel, a.M.vpick, a.M.vtab]).toEqual([1, true, 'voicing']);
    a.run('vtab', 'ideas');
    a.run('sgo', '2');
    expect([a.S.prog.sel, a.M.vpick, a.M.vtab]).toEqual([2, true, 'ideas']);
    a.run('sgo', '2');
    expect(a.M.vpick).toBe(false);
    const b = fresh(state({ view: 'scales' }, { sel: 0 }));
    b.run('sgo', '2');
    expect([b.S.prog.sel, b.M.vpick, b.S.view]).toEqual([2, true, 'scales']);
    const k = fresh(state({ view: 'scales', inst: 'keys' }));
    k.run('sgo', '2');
    expect([k.S.prog.sel, k.M.vpick, k.S.view]).toEqual([2, true, 'scales']);
  });
  it('“+ chord” opens the pop-up on Build from the key without leaving the page', () => {
    const a = fresh(state({ view: 'scales' }));
    a.run('sadd');
    expect([a.S.view, a.M.vpick, a.M.vtab]).toEqual(['scales', true, 'build']);
    a.run('sopen');
    expect([a.S.view, a.S.prog.psel, a.M.vpick]).toEqual(['progressions', ['p-prog'], false]);
  });
  it('from the pop-up: a scale that fits, the arpeggio, or the chord, each on its own page with the chord’s root', () => {
    const mk = () => {
      const a = fresh(state({ view: 'progressions', root: 'C' }, { key: 'C', sel: 1 }));
      a.M.vpick = true;
      return a;
    };
    const a = mk(),
      it1 = a.S.prog.items[1],
      r = PG.chordRoot('C', it1),
      fit = T.fitScales(it1.q)[0].id;
    a.run('pvscale', 'nope');
    expect(a.S.view).toBe('progressions');
    a.run('pvscale', fit);
    expect([a.S.view, a.S.root, a.S.scale, a.S.spos, a.M.vpick]).toEqual(['scales', r, fit, 'all', false]);
    const b = mk();
    b.run('pvarp');
    expect([b.S.view, b.S.root, b.S.arp, b.M.vpick]).toEqual(['arpeggios', r, it1.q, false]);
    const c = mk();
    c.run('pvchord');
    expect([c.S.view, c.S.root, c.S.chord, c.M.vpick]).toEqual(['chords', r, it1.q, false]);
    const e = fresh(state({ view: 'progressions' }, { items: [] }));
    e.run('pvscale', 'ionian');
    e.run('pvarp');
    e.run('pvchord');
    expect(e.S.view).toBe('progressions');
  });
  it('searching the library redraws only the library', () => {
    const a = fresh(state()),
      r = a.run('libq', 'blues');
    expect(r.r).toBe('norender');
    expect(a.M.libQuery).toBe('blues');
    expect((a.said('library')[0][1] as { query: string }).query).toBe('blues');
  });
});

/* ================= Against the original handlers ================= */
describe('the Songwriter’s Notebook', () => {
  const nb = (over: Partial<AppState> = {}) => fresh(state({ view: 'notebook', ...over }));
  it('a tool is chosen from the three; a word is looked up; a word tapped elsewhere opens the rhyme bank on it', () => {
    const a = nb();
    expect(a.S.nb.tool).toBe('rhyme');
    a.run('nbtool', 'meter');
    a.run('nbtool', 'nope');
    expect(a.S.nb.tool).toBe('meter');
    a.run('nbword', 'x'.repeat(60));
    expect(a.S.nb.word.length).toBe(40);
    a.run('nblook', 'river');
    expect([a.S.nb.tool, a.S.nb.word]).toEqual(['rhyme', 'river']);
    a.run('nbtool', 'titles');
    a.run('nblook', '');
    expect([a.S.nb.tool, a.S.nb.word]).toEqual(['titles', 'river']);
  });
  it('a rhyme is kept with the song on show and let go again; each song keeps its own', () => {
    const a = nb();
    a.run('nbkeep', 'Climb');
    a.run('nbkeep', 'rhyme');
    a.run('nbkeep', 'not a word!');
    a.run('nbkeep', '');
    const songs = a.M.nb.book.songs;
    expect(songs[0].rhymes).toEqual(['climb', 'rhyme']);
    a.run('nbkeep', 'climb');
    expect(songs[0].rhymes).toEqual(['rhyme']);
    a.run('nbsongadd');
    expect([a.S.nb.cur, songs.map(d => d.name)]).toEqual([1, ['Song 1', 'Song 2']]);
    a.run('nbkeep', 'stone');
    expect(songs.map(d => d.rhymes)).toEqual([['rhyme'], ['stone']]);
    // the songs are kept under their own key, not with the settings
    expect(a.said('store').every(x => x[1] === 'songs')).toBe(true);
    expect(a.said('store').length).toBe(5);
    // no more than a song may keep
    songs[1].rhymes = Array.from({ length: stateMod.NB_MAX.rhymes }, (_, i) => 'w' + 'a'.repeat(i % 30));
    a.run('nbkeep', 'more');
    expect(songs[1].rhymes.length).toBe(stateMod.NB_MAX.rhymes);
    expect(a.said('toast').length).toBe(1);
  });
  it('songs: add, name, write, choose, delete; the last one stays, and there are no more than the Notebook keeps', () => {
    const a = nb();
    a.run('nbtext', 'The moon was low\nabove the hill');
    a.run('nbsongname', 'Mill song');
    a.run('nbsongadd');
    a.run('nbtext', 'x'.repeat(stateMod.NB_MAX.text + 50));
    const songs = a.M.nb.book.songs;
    // the text box of the meter check holds the whole lyric: it is cut into sections of lines
    expect(songs.map(d => [d.name, d.sections.map(x => x.lines.map(l => l.t))])).toEqual([
      ['Mill song', [['The moon was low', 'above the hill']]],
      ['Song 2', [['x'.repeat(SG.SONG_MAX.text)]]]
    ]);
    a.run('nbsong', '0');
    a.run('nbsong', '7');
    a.run('nbsong', '');
    a.run('nbsong', 'x');
    expect(a.S.nb.cur).toBe(0);
    a.run('nbsongdel');
    expect([a.S.nb.cur, songs.map(d => d.name)]).toEqual([0, ['Song 2']]);
    a.run('nbsongdel');
    expect(songs.length).toBe(1);
    for (let i = 0; i < 40; i++) a.run('nbsongadd');
    expect(songs.length).toBe(stateMod.NB_MAX.drafts);
    expect(new Set(songs.map(d => d.name)).size).toBe(stateMod.NB_MAX.drafts);
    expect(a.S.nb.cur).toBe(stateMod.NB_MAX.drafts - 1);
    // what the actions leave is what a load would keep
    expect(stateMod.cleanNotebook(plain(a.S.nb))).toEqual(a.S.nb);
    expect(SG.cleanBook(plain(a.M.nb.book))).toEqual(a.M.nb.book);
  });
  it('titles: typed or tapped, newest first, none twice; edit, note, star, delete', () => {
    const a = nb();
    expect(a.run('nbtitletyped', '  Low Tide  ').r).toBe('norender');
    a.run('nbtitleadd');
    expect(a.M.nb.typed).toBe('');
    a.run('nbtitleadd');
    a.run('nbtitleadd', 'The Kettle Remembers');
    a.run('nbtitleadd', 'low tide');
    expect(a.S.nb.titles).toEqual([
      { t: 'The Kettle Remembers', star: false, note: '' },
      { t: 'Low Tide', star: false, note: '' }
    ]);
    expect(a.said('toast').length).toBe(1);
    a.run('nbtitlestar', '1');
    a.run('nbtitlestar', '5');
    a.run('nbtitlestar', '');
    a.run('nbtitleedit', 'The Kettle Forgets', { i: '0' });
    a.run('nbtitlenote', 'for the slow one', { i: '0' });
    a.run('nbtitleedit', 'nowhere', { i: '9' });
    a.run('nbtitlenote', 'x'.repeat(999), { i: '1' });
    expect(a.S.nb.titles).toEqual([
      { t: 'The Kettle Forgets', star: false, note: 'for the slow one' },
      { t: 'Low Tide', star: true, note: 'x'.repeat(stateMod.NB_MAX.note) }
    ]);
    a.run('nbtitledel', '0');
    a.run('nbtitledel', '');
    a.run('nbtitledel', '4');
    expect(a.S.nb.titles.map(t => t.t)).toEqual(['Low Tide']);
    expect(stateMod.cleanNotebook(plain(a.S.nb))).toEqual(a.S.nb);
  });
  it('title prompts: a shape gives a handful, More gives another; the dictionary can be asked for again after a failure', () => {
    const a = nb();
    a.run('nbshape', 'question');
    expect(a.M.nb.shape).toBe('question');
    expect(a.M.nb.ideas.length).toBeGreaterThan(2);
    expect(a.M.nb.ideas.every(t => t.endsWith('?'))).toBe(true);
    a.run('nbshape', 'nope');
    expect(a.M.nb.shape).toBe('question');
    a.run('nbshape', 'contra');
    a.run('nbideas');
    expect(a.M.nb.ideas.length).toBeGreaterThan(2);
    a.run('nbload');
    expect(a.M.nb.load).toBe('idle');
    a.M.nb.load = 'failed';
    a.run('nbload');
    expect(a.M.nb.load).toBe('idle');
    // none of this touches the progression or the band
    expect(plain(a.S.prog)).toEqual(plain(state().prog));
    expect(a.said('playProg').length + a.said('buildPlan').length).toBe(0);
  });
});

describe('the Song map', () => {
  const sm = (over: Partial<AppState> = {}) => fresh(state({ view: 'songmap', ...over }));
  const calls = (a: ReturnType<typeof fresh>, n: string) => a.W.log.filter(l => l[0] === n);
  it('the strip’s Play plays the song there and the progression elsewhere; while a song plays it stops it on any page', () => {
    const a = sm();
    a.run('pplay');
    expect(calls(a, 'playSong')).toEqual([['playSong', []]]);
    expect(calls(a, 'playProg')).toEqual([]);
    a.run('nav', 'progressions');
    a.run('pplay');
    expect(calls(a, 'playProg').length).toBe(1);
    a.W.now.playing = 'song';
    a.run('pplay');
    expect(calls(a, 'stopAll').length).toBe(1);
    expect(calls(a, 'playProg').length).toBe(1);
    expect(a.W.now.playing).toBeNull();
  });
  it('a section is played from by its number; with no number the song stops, and only a song', () => {
    const a = sm();
    a.run('smplay', '2');
    a.run('smplay', '-4');
    a.run('smplay', 'x');
    expect(calls(a, 'playSong')).toEqual([
      ['playSong', [2]],
      ['playSong', [0]],
      ['playSong', [0]]
    ]);
    a.run('smplay', '');
    expect(calls(a, 'stopAll').length).toBe(0);
    a.W.now.playing = 'prog';
    a.run('smplay', '');
    expect(a.W.now.playing).toBe('prog');
    a.W.now.playing = 'song';
    a.run('smplay', '');
    expect(a.W.now.playing).toBeNull();
  });
  it('a section goes to Rehearsal with the song’s key and tempo, and Undo brings the session back', () => {
    const a = sm(),
      song = a.M.nb.book.songs[0],
      before = plain(a.S.prog);
    SM.setKey(song, 'E', 'aeolian');
    SM.setTempo(song, 96);
    const i = SG.addSection(song, 'chorus');
    SM.startFrom(song, i, [
      { semi: 0, iv: '1', q: 'min', b: 4 },
      { semi: 7, iv: '5', q: 'maj', b: 4 }
    ]);
    a.run('smsend', String(i));
    expect(a.S.view).toBe('progressions');
    expect([a.S.prog.key, a.S.prog.mode, a.S.prog.tempo]).toEqual(['E', 'aeolian', 96]);
    expect(a.S.prog.items.map(x => [x.semi, x.q, x.b])).toEqual([
      [0, 'min', 4],
      [7, 'maj', 4]
    ]);
    expect(a.S.prog.from).toContain('Chorus');
    // the session has its own copy: changing it leaves the song alone
    a.S.prog.items[0].q = 'maj';
    expect(SM.itemsOf(song, song.sections[i], { key: 'C', mode: 'ionian', tempo: 100, items: [] })[0].q).toBe('min');
    expect(a.W.log.some(l => l[0] === 'toast' && /Undo/.test(String(l[1])))).toBe(true);
    a.run('pundo');
    expect([a.S.prog.key, a.S.prog.mode, a.S.prog.tempo, a.S.prog.from]).toEqual([before.key, before.mode, before.tempo, before.from]);
    expect(plain(a.S.prog.items)).toEqual(before.items);
  });
  it('a section opens in Jam the same way; a section with no chords goes nowhere; a playing song is stopped first', () => {
    const a = sm(),
      song = a.M.nb.book.songs[0];
    a.S.prog.items = [];
    a.run('smjam', '0');
    expect(a.S.view).toBe('songmap');
    expect(a.W.log.some(l => l[0] === 'toast' && /no chords/.test(String(l[1])))).toBe(true);
    a.run('smjam', '99');
    expect(a.S.view).toBe('songmap');
    SM.startFrom(song, 0, [{ semi: 5, iv: '4', q: 'maj', b: 8 }]);
    a.W.now.playing = 'song';
    a.run('smjam', '0');
    expect(a.W.now.playing).toBeNull();
    expect(a.S.view).toBe('jam');
    expect(a.S.prog.items.map(x => [x.semi, x.b])).toEqual([[5, 8]]);
    expect(a.S.jam.form).toBe('');
    a.run('pundo');
    expect(a.S.prog.items).toEqual([]);
  });
  it('the rail opens the Song map with the Repertoire group; removing a song stops it when it plays', () => {
    const a = fresh(state());
    a.run('nav', 'songmap');
    expect(a.S.view).toBe('songmap');
    expect(a.M.repOpen).toBe(true);
    a.run('nbsongadd');
    a.W.now.playing = 'song';
    a.run('nbsongdel');
    expect(a.W.now.playing).toBeNull();
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/actions.legacy.js', import.meta.url), 'utf8');
  function legacy(S: AppState, lists: Lists, W: World) {
    const INIT = {
      SHAPES: lists.shapes,
      ARPS: lists.arps,
      PROGS: lists.progs,
      SGROOVES: lists.grooves,
      USOUNDS: lists.sounds,
      builder: null,
      hist: [],
      vpick: false,
      pvReg: 'all',
      pvInv: false,
      rigOpen: false,
      libQuery: '',
      progName: '',
      grooveName: '',
      soundName: '',
      shapeName: '',
      scrollToSec: null
    };
    const L = new Function(
      'S',
      'T',
      'A',
      'R',
      'PG',
      'SH',
      'STG',
      'PN',
      'UI',
      '$',
      'document',
      'location',
      'setTimeout',
      'store',
      'toast',
      'setText',
      'renderSeq',
      'exportProg',
      'PLAY',
      'DATA',
      'state',
      'INIT',
      src + '; return { ACT, saveShape, playVoicing, pushHist, dump };'
    )(
      S,
      T,
      W.A,
      R,
      PG,
      SH,
      STG,
      PN,
      {
        setProg: (p: { library: unknown }) => {
          W.log.push(['library', plain(p.library)]);
        }
      },
      W.$,
      { getElementById: (id: string) => W.$('#' + id) },
      W.location,
      (fn: () => void) => {
        W.queue.push(fn);
      },
      {
        set: (k: string, v: unknown) => {
          W.log.push(['store', k, plain(v)]);
        }
      },
      (m: string) => {
        W.log.push(['toast', m]);
      },
      W.setText,
      () => {
        W.log.push(['steps']);
      },
      () => {
        W.log.push(['export']);
      },
      W.PLAY,
      DATA,
      stateMod,
      INIT
    );
    return L as {
      ACT: Record<string, (v: string, el: unknown, e?: unknown) => unknown>;
      saveShape(k: string): void;
      playVoicing(): void;
      pushHist(): void;
      dump(): Record<string, unknown>;
    };
  }
  /** The session as the old code named it. */
  const dumpNew = (M: ACTS.Session) => ({
    SHAPES: M.shapes,
    ARPS: M.arps,
    PROGS: M.progs,
    SGROOVES: M.grooves,
    USOUNDS: M.sounds,
    builder: M.builder,
    hist: M.hist,
    vpick: M.vpick,
    pvReg: M.pvReg,
    pvInv: M.pvInv,
    rigOpen: M.rigOpen,
    libQuery: M.libQuery,
    progName: M.progName,
    grooveName: M.grooveName,
    soundName: M.soundName,
    shapeName: M.shapeName,
    scrollToSec: M.scrollTo
  });

  // a small repeatable random source
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const OWN = [
    { id: 'uact1', name: 'Quartal', iv: ['1', '4', 'b7'] },
    { id: 'uact2', name: 'Shell', iv: ['1', '3', 'b7', '9'] }
  ];
  OWN.forEach(ACTS.regArp);
  const CH = T.CHORDS.map(c => c.id),
    SC = T.SCALES.map(s => s.id),
    PARTS4 = ['guitar', 'keys', 'bass', 'drums'],
    VIEWS = ['chords', 'scales', 'arpeggios', 'progressions', 'rhythm'];
  const lists = (n: number): Lists => {
    const a = state({ scale: 'dorian', root: 'D', spos: '1' }),
      b = state({ arp: 'm7', root: 'A', view: 'arpeggios' });
    return clone({
      shapes:
        n % 2
          ? [
              { ...SH.shapeNow(a, 'scale'), name: 'Dorian box', at: 5, id: 's1' },
              { ...SH.shapeNow(b, 'arp'), name: 'Am7 run', at: 9, id: 's2' },
              { ...SH.shapeNow(b, 'arp'), arp: 'ugone', name: 'Lost', at: 11, id: 's3' }
            ]
          : [],
      arps: n % 3 ? OWN : [],
      progs:
        n % 2
          ? []
          : [
              {
                name: 'Mine',
                key: 'A',
                mode: 'aeolian',
                tempo: 96,
                items: [
                  { semi: 0, iv: '1', q: 'm7', b: 4, rh: { keys: [1, 0, 2] } },
                  { semi: 5, iv: '4', q: 'm7', b: 2 },
                  { semi: 7, iv: '5', q: '7', b: 2 }
                ]
              },
              { name: 'No tempo', key: 'Eb', mode: 'major', items: [{ semi: 0, iv: '1', q: 'maj7', b: 4 }] }
            ],
      grooves:
        n % 4 < 2
          ? [
              { ...GROOVES[1], name: 'Kept', tempo: 101, tracks: { kick: GROOVES[1].tracks.kick, snare: GROOVES[1].tracks.snare } },
              GROOVES[4]
            ]
          : [],
      sounds:
        n % 3 === 1
          ? []
          : [
              { name: 'Glass', part: 'keys', s: { ...soundDefaults('keys'), tone: 80 } },
              { name: 'Sub', part: 'bass', s: soundDefaults('bass') }
            ]
    }) as Lists;
  };
  /** A value (and the control's data) for an action, mostly sensible, now and then not. */
  function ask(name: string, S: AppState, d: Record<string, unknown>, r: () => number): { v: string; ds: Record<string, string> } {
    const pick = <X>(a: readonly X[]): X => a[Math.floor(r() * a.length)],
      n = (k: number) => String(Math.floor(r() * k)),
      ds: Record<string, string> = {};
    const items = S.prog.items.length,
      idx = () => (r() < 0.08 ? '99' : n(Math.max(1, items))),
      sq = () => `${n(12)}|${pick(['maj', 'min', '7', 'm7', 'maj7', 'dim', 'sus4'])}`;
    const text = () => pick(['', 'Name', '  spaced  ', 'Mine', 'Kept', 'Glass', 'Dorian box', 'blues', 'ii']);
    const part = name.length > 1 && /^[gk](plays|role|comp|lead|lpat|lrate|lcustom|rstep|rfill|rclear)$/.test(name) ? name.slice(1) : '';
    if (part) {
      const v = (
        {
          plays: () => pick(['chords', 'arp', 'scale', 'off']),
          role: () => pick(['chords', 'run', 'off']),
          comp: () => pick(COMPS)[0],
          lead: () => pick(['arp', 'scale', 'key']),
          lpat: () => pick(LPATS)[0],
          lrate: () => pick(LRATES)[0],
          lcustom: () => pick(['', '1 3 5 8', '9 x 2', '1-2-3']),
          rstep: () => `${idx()}|${n(16)}`,
          rfill: () => pick(COMPS.filter(c => c[0] !== 'custom'))[0],
          rclear: () => ''
        } as Record<string, () => string>
      )[part]();
      return { v, ds };
    }
    const G: Record<string, () => string> = {
      inst: () => pick(['guitar', 'bass', 'keys']),
      tuning: () => pick((T.TUNINGS[S.inst === 'keys' ? 'guitar' : S.inst] || []).map(t => t.id)),
      frets: () => pick(['12', '15', '22', '24']),
      lab: () => pick(['note', 'iv', 'fing', 'seq']),
      root: () => n(12),
      chord: () => pick(CH),
      reg: () => pick(STG.REG)[0],
      sset: () => pick(['all', '3:0', '4:1']),
      vsel: () => n(5),
      kv: () => pick(['root', 'inv1', 'inv2', 'shell']),
      vstep: () => pick(['1', '-1']),
      toscale: () => pick(SC),
      scale: () => pick(SC),
      ssys: () => pick(['nps', 'caged', 'segovia']),
      relmode: () => `${pick(['D', 'F#', 'Bb'])}|${pick(['dorian', 'lydian', 'aeolian'])}`,
      spos: () => pick(['all', '0', '1', '4', 'range']),
      pstep: () => pick(['1', '-1']),
      rstart: () => n(12),
      rwidth: () => pick(['3', '4', '5']),
      gochord: () => `${pick(['A', 'Eb', 'G'])}|${pick(CH)}`,
      rpat: () => pick(RUN_PATS)[0],
      rspeed: () => pick(SPEEDS)[0],
      rswing: () => pick(['0', '0.15', '0.5']),
      pswing: () => pick(['0', '0.3']),
      arp: () => pick(CH.concat(['uact1', 'uact2'])),
      apos: () => pick(['all', '0', '2']),
      aw: () => pick(['3', '4', '5']),
      astep: () => pick(['1', '-1']),
      btog: () => pick(PN.IVS),
      bname: text,
      shname: text,
      shsave: () => pick(['scale', 'arp']),
      shload: () => pick(['s1', 's2', 's3', 'nope'].concat((d.SHAPES as { id: string }[]).map(x => x.id))),
      shdel: () => pick(['s1', 'nope'].concat((d.SHAPES as { id: string }[]).map(x => x.id))),
      bedit: () => pick((d.ARPS as { id: string }[]).map(x => x.id).concat(r() < 0.1 ? ['nope'] : [])) || 'nope',
      bdel: () => pick(['uact1', 'nope'].concat((d.ARPS as { id: string }[]).map(x => x.id))),
      pmode: () => pick(KEYMODES)[0],
      psev: () => pick(['1', '0']),
      ptrans: () => pick(['1', '-1', '5']),
      padd: sq,
      pnext: sq,
      psub: sq,
      pbefore: sq,
      hear: sq,
      psel: idx,
      pbeats: () => {
        ds.i = idx();
        return pick(['1', '2', '4', '8']);
      },
      pmove: () => `${idx()}|${pick(['1', '-1'])}`,
      pdel: idx,
      pvreg: () => pick(STG.REG)[0],
      pvstep: () => pick(['1', '-1']),
      pvset: () => pick(['-1,3,2,0,1,0', '3,2,0,0,0,3', '-1,-1,0,2,3,2', '8,10,10,9,8,8']),
      ptempo: () => pick(['60', '120', '183']),
      pbass: () => pick(BASSLINES)[0],
      pfollow: () => pick(['chords', 'run', 'bass']),
      mtab: () => pick(PARTS4),
      preset: () => n(PRESETS.length),
      libappend: () => n(PRESETS.length),
      libhear: () => n(PRESETS.length),
      libcat: () => pick(['All'].concat(CATS)),
      libq: text,
      pname: text,
      pload: () => (r() < 0.1 ? '9' : n(Math.max(1, (d.PROGS as unknown[]).length))),
      pdelsaved: () => n(3),
      ptab: () => pick(PSECTIONS)[0],
      ptog: () => pick(PSECTIONS)[0],
      dtab: () => pick((DTABS[S.view] || [['x', '']]).map(x => x[0]).concat(['shape'])),
      sgo: idx,
      nav: () => pick(VIEWS.concat(['library'])),
      mixv: () => {
        ds.bus = pick(PARTS4.concat(['master']));
        return n(101);
      },
      mixm: () => pick(PARTS4),
      mixs: () => pick(PARTS4),
      pgroove: () => pick(['g0', 'g3', 's0', 's1', 's7', 'cur']),
      sndp: () => {
        const p = pick(PARTS4) as keyof typeof SOUNDS;
        return `${p}|${pick(SOUNDS[p])[0]}`;
      },
      sndv: () => {
        ds.part = pick(PARTS4);
        ds.k = pick(['tone', 'sustain', 'drive', 'reverb', 'delay']);
        return n(101);
      },
      sndhear: () => pick(PARTS4),
      sndreset: () => pick(PARTS4),
      sndname: text,
      sndsave: () => pick(PARTS4),
      sndload: () => n(3),
      snddel: () => n(3),
      gsnd: () => pick(SOUNDS.drums)[0],
      gtempo: () => pick(['70', '140']),
      gswing: () => n(70),
      gkit: () => pick(['all', 'kit', 'perc']),
      gsteps: () => pick(['12', '16']),
      gpreset: () => n(GROOVES.length),
      step: () => `${pick(TRACKS)[0]}|${n(12)}`,
      audition: () => pick(TRACKS)[0],
      gname: text,
      gload: () => (r() < 0.1 ? '9' : n(Math.max(1, (d.SGROOVES as unknown[]).length))),
      gdel: () => n(3)
    };
    return { v: G[name] ? G[name]() : '', ds };
  }

  /** the actions that choose a panel section: tabs now, on/off switches in the old code */
  const SECTIONED = ['ptab', 'dtab', 'nav', 'sadd', 'sopen', 'preset'];
  /** actions added since the old code: strum arrows, the drums as an instrument, a groove from the Library, the chord pop-up's tabs, the Repertoire and Rig pages, the Improvise page, written arpeggios */
  const NEWER = [
    'grdir',
    'krdir',
    'instgo',
    'libgroove',
    'vtab',
    'pvscale',
    'pvarp',
    'pvchord',
    'ref',
    'rep',
    'shtnew',
    'shttap',
    'shtundo',
    'shtclear',
    'shtsel',
    'shtroot',
    'shtfing',
    'shtdel',
    'shtname',
    'shtsave',
    'shtedit',
    'shtcancel',
    'shtdup',
    'shtask',
    'shtkeep',
    'shtdelete',
    'shtfit',
    'repsheet',
    'rigsel',
    'pageclose',
    'repprog',
    'repshape',
    'reparp',
    'repnew',
    'repedit',
    // the Song map (its own tests are above)
    'smplay',
    'smsend',
    'smjam',
    // the Improvise page (its own tests are above)
    'inotes',
    'ipos',
    'iahead',
    'ipass',
    'ilab',
    'idrill',
    'isheet',
    'iref',
    'ilick',
    'isel',
    // the Exercises page (its own tests are in exercises.test.ts)
    'exhand',
    'exinst',
    'expick',
    'exvar',
    'expos',
    'exstr',
    'exkey',
    'extempo',
    'exloop',
    'exup',
    'exby',
    'exevery',
    'extop',
    'explay',
    'exdone',
    // the Reading page and the session key's pop-over (their own tests are above)
    'rmode',
    'rtopic',
    'rshow',
    'rnames',
    'rpos',
    'rpat2',
    'rcount',
    'rnums',
    'rplay',
    'rksig',
    'rkuse',
    'rpick',
    'rtab',
    'rtap',
    'rdrill',
    'rclef',
    'rrange',
    'racc',
    'rans',
    'rnext',
    'rreset',
    'keypop',
    'kshow',
    'ckey',
    // the Write page (its own tests are in write.test.ts)
    'whalf',
    'widea',
    'wtarget',
    'wopt',
    'wsk',
    'wlib',
    'wchg',
    'whear',
    'wapply',
    'wundo',
    'wxf',
    'wlen',
    'wmotif',
    'wcell',
    'warc',
    'wgo',
    'jamform',
    'jamundo',
    'jamrole',
    'jamband',
    'jamunder',
    'jamcount',
    'jamend',
    // the Workshop's switch, the Jam page and the Songwriter's Notebook (their own tests are above)
    'shop',
    'jamgroove',
    'jamfeel',
    'jamroutine',
    'jamkeyin',
    'jamkey',
    'jamtlen',
    'jamfirst',
    'jamanswer',
    'jammember',
    'jamorder',
    'jamsec',
    'jamshapereset',
    'jamending',
    'jamchoruses',
    'jamgrp',
    'jambass',
    'jamchords',
    'jamarps',
    'jamshow',
    'jamreset',
    'jamname',
    'jamsave',
    'jamload',
    'jamdel',
    'nbtool',
    'nbword',
    'nblook',
    'nbkeep',
    'nbsong',
    'nbsongadd',
    'nbsongdel',
    'nbsongname',
    'nbtext',
    'nbtitletyped',
    'nbtitleadd',
    'nbtitleedit',
    'nbtitlenote',
    'nbtitlestar',
    'nbtitledel',
    'nbshape',
    'nbideas',
    'nbload'
  ];
  /** actions that do something else now (a chip and "+ chord" open the pop-up where you are): not driven against the old code */
  const CHANGED = ['sgo', 'sadd'];
  let steps = 0;
  const ran: Record<string, number> = {},
    clean: Record<string, number> = {};
  /** Drive the old handlers and the new ones through the same random actions; after each, everything must be the same. */
  function drive(seed: number, len: number) {
    const r = rng(seed),
      make = () => {
        const p = PRESETS[seed % PRESETS.length];
        const S = state(
          {
            view: VIEWS[seed % 5] as AppState['view'],
            inst: (['guitar', 'keys', 'bass'] as const)[seed % 3],
            drawer: seed % 4 ? 'open' : 'min'
          },
          { mode: p.mode, items: p.items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(p.mode, semi), q, b })), feel: seed % 2 === 0 }
        );
        if (seed % 5 === 3) delete S.dsel;
        return S;
      };
    const W1 = world(),
      W2 = world(),
      S1 = make(),
      S2 = make(),
      O = legacy(S1, lists(seed), W1),
      N = fresh(S2, lists(seed), W2),
      known = Object.keys(N.X.ACT)
        .filter(n => !NEWER.includes(n))
        .sort(),
      names = known.filter(n => !CHANGED.includes(n));
    expect(
      Object.keys(O.ACT)
        .filter(n => n !== 'ptog' && n !== 'dtog')
        .sort()
    ).toEqual(known);
    // which sections show, and the folded panel, changed on purpose (tabs): both sides are set alike before each step and those settings are left out
    const secs = (S: AppState) => ({ psel: S.prog.psel, ptab: S.prog.ptab, dsel: S.dsel, drawer: S.drawer });
    const less = (S: AppState) => {
      const c = plain(S) as AppState;
      delete c.dsel;
      delete c.drawer;
      c.prog.psel = [];
      c.prog.ptab = '';
      return c;
    };
    const level = () => {
      S2.prog.psel = S2.prog.psel.slice(0, 1);
      if (S2.dsel)
        Object.keys(S2.dsel).forEach(k => {
          S2.dsel![k] = S2.dsel![k].slice(0, 1);
        });
      if (S2.drawer === 'min') S2.drawer = 'open';
      Object.assign(S1.prog, plain({ psel: S2.prog.psel, ptab: S2.prog.ptab }));
      S1.dsel = plain(S2.dsel);
      S1.drawer = S2.drawer;
    };
    const quiet = (d: Record<string, unknown>) => {
      const c = { ...d };
      delete c.scrollToSec;
      return c;
    };
    for (let k = 0; k < len; k++) {
      vi.setSystemTime(1.6e12 + seed * 1e7 + k * 1000);
      level();
      // now and then something is playing
      if (r() < 0.15) {
        const playing = [null, 'prog', 'run', 'groove'][Math.floor(r() * 4)],
          idx = playing === 'prog' ? Math.floor(r() * Math.max(1, S1.prog.items.length)) : -1,
          run = playing === 'run' ? { kind: 'scale', seq: [], i: 0, once: true } : null;
        [W1, W2].forEach(W => Object.assign(W.now, { playing, idx, run: run && { ...run }, lead: playing ? { part: 'guitar' } : null }));
      }
      const name = names[Math.floor(r() * names.length)],
        a = ask(name, S1, O.dump(), r);
      if (name === 'nav' && (a.v === 'saved' || a.v === 'library')) a.v = 'progressions'; // Saved is the Repertoire now, and the Library a page in the middle
      const c1 = control({ ...a.ds }),
        c2 = control({ ...a.ds });
      const go = (f: () => unknown, W: World) => {
        let out: unknown;
        try {
          out = f();
        } catch {
          out = 'threw';
        }
        try {
          W.flush();
        } catch {
          W.queue.length = 0;
          out = [out, 'threw later'];
        }
        return out;
      };
      const r1 = go(() => O.ACT[name](a.v, c1.el, {}), W1),
        r2 = go(() => N.X.ACT[name](a.v, c2.el), W2),
        why = `seed ${seed}, step ${k}: ${name}(${a.v}) ${JSON.stringify(a.ds)}`;
      expect(r2, why).toEqual(r1);
      expect(less(S2), why).toEqual(less(S1));
      if (!SECTIONED.includes(name)) expect(secs(S2), why).toEqual(secs(S1));
      level();
      expect(plain(quiet(dumpNew(N.M))), why).toEqual(plain(quiet(O.dump())));
      expect(W2.log, why).toEqual(W1.log);
      expect([W2.location.hash, W2.nodes, c2.snap(), plain(W2.now)], why).toEqual([W1.location.hash, W1.nodes, c1.snap(), plain(W1.now)]);
      W1.log.length = 0;
      W2.log.length = 0;
      steps++;
      ran[name] = (ran[name] || 0) + 1;
      if (r1 !== 'threw') clean[name] = (clean[name] || 0) + 1;
      // the other ways in: the Enter key in the shape name box, dragging a chord card, the play button on the Chords page
      if (k % 23 === 7) {
        const kind = k % 2 ? 'scale' : 'arp';
        O.saveShape(kind);
        N.X.saveShape(kind);
        O.playVoicing();
        N.X.playVoicing();
        O.pushHist();
        N.X.pushHist();
        W1.flush();
        W2.flush();
        expect(W2.log, why + ' (extras)').toEqual(W1.log);
        expect(plain(quiet(dumpNew(N.M))), why + ' (extras)').toEqual(plain(quiet(O.dump())));
        expect(less(S2)).toEqual(less(S1));
        W1.log.length = 0;
        W2.log.length = 0;
      }
    }
  }
  const sweep = (from: number, to: number) => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.4321);
    for (let s = from; s < to; s++) drive(s, 120);
  };
  slow('random actions, seeds 0–14', () => sweep(0, 15));
  slow('random actions, seeds 15–29', () => sweep(15, 30));
  slow('random actions, seeds 30–44', () => sweep(30, 45));
  slow('every action was run, and each at least once without failing', () => {
    const names = Object.keys(fresh(state()).X.ACT).filter(n => !NEWER.includes(n) && !CHANGED.includes(n));
    expect(steps).toBe(45 * 120);
    expect(names.filter(n => !ran[n])).toEqual([]);
    expect(names.filter(n => !clean[n])).toEqual([]);
  });
});
