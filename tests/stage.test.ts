// The stage: the dots on the instrument, the title and the transport controls for each page —
// checked directly, and against the code as it was in the original app.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import * as STG from '../src/stage';
import * as PG from '../src/prog';
import * as SH from '../src/shapes';
import { T } from '../src/theory';
import { clone, DEF, type AppState } from '../src/state';
import { RUN_PATS, SPEEDS, SWINGS, LEADS, KEYMODES, PRESETS, GROOVES, SYSTEMS, BASSLINES } from '../src/data';
import type { NowPlaying } from '../src/play';
import type { Dot } from '../src/draw/geometry';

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
// dots as a sorted list with only the properties that are set, so two pictures can be compared
const dotList = (m: Map<string | number, Dot>) =>
  [...m]
    .map(([k, d]) => [String(k), Object.fromEntries(Object.entries(d).filter(([, v]) => v))])
    .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
const lit = (v: STG.Shown) => [...v.dots].filter(([, d]) => d.st === 'on');

describe('naming notes', () => {
  it('names and colours each note of a chord from its root', () => {
    const c = STG.ctxMap('Eb', ['1', 'b3', '5', 'b7']);
    expect(c.get(3)).toEqual({ iv: '1', n: 'Eb', k: 'k1' });
    expect(c.get(6)!.n).toBe('Gb');
    expect(c.get(1)!.iv).toBe('b7');
    expect(c.size).toBe(4);
  });
  it('labels a dot by the chosen label, falling back to intervals', () => {
    const info = { iv: 'b3', n: 'Eb', k: 'k3' },
      all = ['note', 'iv', 'fing', 'seq'];
    expect(STG.labFor(state({ lab: 'note' }), info, 2, 5, all)).toBe('E♭');
    expect(STG.labFor(state({ lab: 'iv' }), info, 2, 5, all)).toBe('♭3');
    expect(STG.labFor(state({ lab: 'fing' }), info, 2, 5, all)).toBe('2');
    expect(STG.labFor(state({ lab: 'fing' }), info, 0, 5, all)).toBe('o');
    expect(STG.labFor(state({ lab: 'fing' }), info, null, 5, all)).toBe('♭3');
    expect(STG.labFor(state({ lab: 'seq' }), info, 2, 5, all)).toBe('5');
    expect(STG.labFor(state({ lab: 'seq' }), info, 2, 5, ['note', 'iv'])).toBe('♭3');
  });
  it('names unlit notes with flats in a flat key', () => {
    expect(STG.offLab(state({ root: 'F' }))(61)).toBe('D♭');
    expect(STG.offLab(state({ root: 'E' }))(61)).toBe('C♯');
    expect(STG.offLab(state({ view: 'progressions', root: 'E' }, { key: 'Bb' }))(61)).toBe('D♭');
  });
});

describe('the Chords page', () => {
  it('lights the chosen voicing with finger numbers and ghosts the chord elsewhere', () => {
    const S = state({ lab: 'fing' }),
      v = STG.stage(S, idle()),
      sh = STG.chordShown(S) as { frets: number[]; fingers: (number | null)[] };
    expect(v.inst).toBe('neck');
    expect(v.head.title).toBe('Cmaj7');
    expect(lit(v).length).toBe(sh.frets.filter(f => f >= 0).length);
    expect([...v.dots.values()].some(d => d.st === 'ghost')).toBe(true);
    S.ghost = false;
    expect([...STG.stage(S, idle()).dots.values()].every(d => d.st === 'on')).toBe(true);
  });
  it('filters by region and string set, and puts the choice back in range', () => {
    const S = state({ reg: 'high', vsel: 999 }),
      list = STG.chordList(S) as { pos: number }[];
    expect(list.length).toBeGreaterThan(0);
    expect(list.every(x => x.pos >= 9 && x.pos <= 12)).toBe(true);
    STG.stage(S, idle());
    expect(S.vsel).toBe(0);
    const sets = STG.stringSets(S);
    expect(sets.map(x => x.id)).toContain('4:2');
    expect(sets[0].mask.filter(Boolean).length).toBe(3);
    S.reg = 'all';
    S.sset = sets[0].id;
    expect((STG.chordList(S) as { frets: number[] }[]).every(x => x.frets.every((f, i) => (sets[0].mask[i] ? f >= 0 : f < 0)))).toBe(true);
  });
  it('says so when nothing matches, and names a slash chord by its bass', () => {
    const S = state({ reg: 'top', frets: 12 });
    expect(STG.stage(S, idle()).head.sub).toMatch(/no voicing matches/);
    const S2 = state({ inv: true, chord: 'maj' }),
      list = STG.chordList(S2) as { bass: number }[];
    S2.vsel = list.findIndex(x => x.bass === 4);
    expect(STG.stage(S2, idle()).head.title).toBe('C/E');
  });
});

describe('scales and arpeggios', () => {
  it('rings the characteristic notes and keeps switched-off notes as hollow rings', () => {
    const S = state({ view: 'scales', scale: 'dorian', spos: '0', root: 'D' }),
      a = SH.noteSel(S, 'scale').base[0];
    SH.toggleNote(S, 'scale', a.m, a.key);
    const v = STG.stage(S, idle());
    expect(v.dots.get(a.key)).toMatchObject({ st: 'ghost', ex: true });
    expect(
      lit(v)
        .filter(([, d]) => d.hi)
        .every(([, d]) => d.k === 'k6')
    ).toBe(true);
    expect(v.head.over!.pre).toMatch(/^1 switched off · /);
    expect(v.acts.some(c => c.t === 'btn' && c.action === 'nreset')).toBe(true);
  });
  it('lights the note sounding now and shows Stop while it plays', () => {
    const S = state({ view: 'scales', spos: '0' }),
      seq = SH.runNotes(S, 'scale');
    const v = STG.stage(S, idle({ playing: 'run', run: { kind: 'scale', seq, i: 3, once: false } }));
    expect([...v.dots].filter(([, d]) => d.now).map(([k]) => k)).toEqual([seq[3].key]);
    expect(v.acts[0]).toMatchObject({ action: 'playscale', label: 'Stop', icon: 'stop' });
  });
  it('numbers the notes in order, and shows fingers for one position only', () => {
    const S = state({ view: 'arpeggios', arp: 'maj7', apos: '0', lab: 'seq' }),
      labs = lit(STG.stage(S, idle()))
        .map(([, d]) => +d.lab)
        .sort((a, b) => a - b);
    expect(labs[0]).toBe(1);
    expect(labs[labs.length - 1]).toBe(new Set(labs).size);
    const F = state({ view: 'scales', spos: '1', lab: 'fing' });
    expect(lit(STG.stage(F, idle())).every(([, d]) => /^[o1-4]$/.test(d.lab))).toBe(true);
    F.spos = 'all';
    expect(STG.stage(F, idle()).head.over!.pre).toMatch(/^Fingers show for one position/);
  });
  it('draws the CAGED overlay only on the neck', () => {
    const S = state({ view: 'scales', ssys: 'caged', spos: '1', scale: 'ionian' });
    expect(STG.stage(S, idle()).overlay.length).toBe(2);
    S.inst = 'keys';
    const k = STG.stage(S, idle());
    expect(k.overlay).toEqual([]);
    expect(k.inst).toBe('keys');
  });
});

describe('the Progression page', () => {
  it('shows the selected chord, or the one playing', () => {
    const S = state({ view: 'progressions' }, { sel: 1 });
    expect(STG.stage(S, idle()).head.sub).toMatch(/chord 2 of 4 in C major/);
    const v = STG.stage(S, idle({ playing: 'prog', idx: 3 }));
    expect(v.head.sub).toMatch(/chord 4 of 4/);
    expect(v.head.kind).toBe(T.numeral(S.prog.items[3].iv, S.prog.items[3].q));
  });
  it('lights ringing chord notes; following the bass numbers the line and rings the root', () => {
    const S = state({ view: 'progressions' }),
      ms = PG.vMidis(PG.progVoicings(STG.progCtx(S))[0]);
    const v = STG.progShown(S, idle({ playing: 'prog', idx: 0, chord: { ci: 0, ms: new Set(ms), pcs: false } }), 0);
    expect(lit(v).every(([, d]) => d.now)).toBe(true);
    expect(lit(STG.progShown(S, idle({ chord: { ci: 2, ms: new Set(ms), pcs: false } }), 0)).some(([, d]) => d.now)).toBe(false);
    S.prog.follow = 'bass';
    S.lab = 'seq';
    const b = STG.stage(S, idle());
    expect(b.head.over!.pre).toBe('Bass line: ');
    expect(
      lit(b)
        .map(([, d]) => d.lab)
        .sort()
    ).toEqual(['1', '2']);
    expect(lit(b).find(([, d]) => d.lab === '1')![1].hi).toBe(true);
  });
  it('with no chords, shows an empty instrument and how to start', () => {
    const v = STG.stage(state({ view: 'progressions' }, { items: [] }), idle());
    expect(v.dots.size).toBe(0);
    expect(v.head.title).toBe('Build a progression');
    expect(v.acts.map(c => (c.t === 'range' ? c.id : c.t))).toEqual(['sel', 'ptempo', 'seg']);
  });
  it('a 12/8 groove replaces the Swing choice with a note that it already swings', () => {
    const g = GROOVES.find(x => x.steps === 12)!,
      v = STG.stage(state({ view: 'progressions', groove: clone(g) }), idle());
    expect(v.acts.find(c => c.t === 'sel' && c.label === 'Swing')).toMatchObject({ disabled: true });
  });
});

describe('the Improvise page', () => {
  const imp = (over: Partial<AppState> = {}, i: Partial<AppState['imp']> = {}): AppState => {
    const S = state({ view: 'improvise', ...over });
    Object.assign(S.imp, i);
    return S;
  };
  it('shows the instrument in hand with Play with the band, tempo and the two switches; no label buttons of its own', () => {
    const v = STG.stage(imp(), idle());
    expect(v.inst).toBe('neck');
    expect(v.head.title).toBe('Improvise');
    expect(v.acts[0]).toMatchObject({ action: 'pplay', label: 'Play with the band', icon: 'play' });
    expect(v.acts.filter(c => c.t === 'chip').map(c => [c.action, c.on])).toEqual([
      ['iahead', true],
      ['ipass', true]
    ]);
    expect(v.acts.some(c => c.t === 'range' && c.action === 'ptempo')).toBe(true);
    expect(v.acts.some(c => c.t === 'seg')).toBe(false);
    expect(STG.labSeg(imp())).toBeNull();
    expect(STG.stage(imp({ inst: 'keys' }), idle()).inst).toBe('keys');
    expect(STG.stage(imp({ inst: 'bass' }), idle()).inst).toBe('neck');
    expect(STG.stage(imp(), idle({ playing: 'prog', idx: 1 })).acts[0]).toMatchObject({ action: 'pplay', icon: 'stop' });
  });
  it('draws the chord selected, and the chord sounding while the band plays', () => {
    const S = imp();
    S.prog.sel = 3; // G7 in the first progression: its targets are B and F
    const t = SH.tuningOf(S),
      pc = (k: string | number): number => (t.midi[+String(k).split(':')[0]] + +String(k).split(':')[1]) % 12,
      sq = (v: STG.Shown) => [...new Set([...v.dots].filter(([, d]) => d.sq).map(([k]) => pc(k)))].sort((a, b) => a - b);
    expect(sq(STG.stage(S, idle()))).toEqual([5, 11]);
    expect(sq(STG.stage(S, idle({ playing: 'prog', idx: 0 })))).toEqual([4, 11]); // Cmaj7: E and B
  });
  it('draws a lick only when asked, as numbered dots with a route', () => {
    const S = imp();
    expect(STG.stage(S, idle()).overlay.some(o => o.route)).toBe(false);
    const v = STG.stage(S, idle(), 0);
    expect(v.overlay.some(o => o.route)).toBe(true);
    expect([...v.dots.values()].filter(d => d.cls === 'lk').length).toBeGreaterThan(2);
  });
  it('with no chords it still shows the key’s scale and says what to do', () => {
    const S = imp();
    S.prog.items = [];
    const v = STG.stage(S, idle());
    expect(v.dots.size).toBeGreaterThan(0);
    expect(v.head.sub).toMatch(/Add chords/);
  });
});

describe('the Drums page and the label choice', () => {
  it('shows no instrument, and Stop while the groove plays', () => {
    const v = STG.stage(state({ view: 'rhythm' }), idle({ playing: 'groove' }));
    expect(v.inst).toBe('none');
    expect(v.acts[0]).toMatchObject({ action: 'gplay', icon: 'stop' });
    expect(v.acts.some(c => c.t === 'seg')).toBe(false);
  });
  it('offers only the labels a page can show', () => {
    const vals = (S: AppState) => STG.labSeg(S)!.items.map(x => x.value);
    expect(vals(state())).toEqual(['note', 'iv', 'fing']);
    expect(vals(state({ inst: 'keys' }))).toEqual(['note', 'iv']);
    expect(vals(state({ view: 'scales' }))).toEqual(['note', 'iv', 'fing', 'seq']);
    expect(vals(state({ view: 'progressions' }, { follow: 'bass' }))).toEqual(['note', 'iv', 'seq']);
    expect(STG.labSeg(state({ inst: 'keys', lab: 'fing' }))!.items.find(x => x.on)!.value).toBe('iv');
    expect(STG.swingSel('x', 0.22).options.length).toBe(SWINGS.length + 1);
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/stage.legacy.js', import.meta.url), 'utf8');
  /** The old code drawing into stand-ins that record what they were given. */
  function legacy(S: AppState, NOW: NowPlaying) {
    const out = {
      inst: 'none',
      dots: new Map<string | number, Dot>(),
      overlay: [] as unknown,
      head: null as unknown,
      acts: null as unknown,
      off: null as null | ((m: number) => string)
    };
    const el = { hidden: false };
    const neck = {
      build: () => {
        out.inst = 'neck';
      },
      set: (m: Map<string, Dot>, f: (m: number) => string) => {
        out.dots = m;
        out.off = f;
      },
      overlay: (o: unknown) => {
        out.overlay = o;
      }
    };
    const keys = {
      build: () => {
        out.inst = 'keys';
      },
      set: (m: Map<number, Dot>, f: (m: number) => string) => {
        out.dots = m;
        out.off = f;
      }
    };
    const L = new Function(
      'S',
      'T',
      'PG',
      'SH',
      'NOW',
      'UI',
      '$',
      'neck',
      'keys',
      'fitNeck',
      'renderSeq',
      'RUN_PATS',
      'SPEEDS',
      'SWINGS',
      'LEADS',
      'KEYMODES',
      src + '; return { renderStage, paintProg, chordList, stringSets, labSeg };'
    )(
      S,
      T,
      PG,
      SH,
      NOW,
      {
        setHead: (h: unknown) => {
          out.head = h;
        },
        setTransport: (t: { items: unknown }) => {
          out.acts = t.items;
        }
      },
      () => el,
      neck,
      keys,
      () => {},
      () => {},
      RUN_PATS,
      SPEEDS,
      SWINGS,
      LEADS,
      KEYMODES
    );
    return {
      L,
      out,
      reset: () => {
        out.inst = 'none';
        out.dots = new Map();
      }
    };
  }
  let count = 0;
  const compare = (make: () => AppState, now: (S: AppState) => NowPlaying = () => idle()) => {
    count++;
    const S1 = make(),
      S2 = make(),
      N1 = now(S1),
      N2 = now(S2),
      o = legacy(S1, N1);
    o.L.renderStage();
    const v = STG.stage(S2, N2);
    expect(v.inst).toBe(o.out.inst);
    expect(dotList(v.dots)).toEqual(dotList(o.out.dots));
    expect(plain(v.overlay)).toEqual(plain(o.out.overlay));
    // fingerings worked out in Segovia's manner are now labelled as that; the original app called them his
    // (newer than the old code: "minor", the smaller title under the Workshop's name; it is off on every page the old code had)
    const { minor, ...head } = v.head;
    expect(minor).toBe(false);
    expect(plain({ ...head, sub: head.sub.replace(' · in Segovia’s style', ' · Segovia fingering') })).toEqual(plain(o.out.head));
    expect(plain(v.acts)).toEqual(plain(o.out.acts));
    if (o.out.off) expect([...Array(12).keys()].map(STG.offLab(S2))).toEqual([...Array(12).keys()].map(o.out.off));
    expect(S2).toEqual(S1);
    if (S1.view === 'progressions')
      for (let i = 0; i <= S1.prog.items.length; i++) {
        o.reset();
        o.L.paintProg(i);
        const p = STG.progShown(S2, N2, i);
        expect(p.inst).toBe(o.out.inst);
        expect(dotList(p.dots)).toEqual(dotList(o.out.dots));
      }
  };
  const insts: Partial<AppState>[] = [
    { inst: 'guitar' },
    { inst: 'guitar', tun: { guitar: 'dadgad', bass: 'std4' }, frets: 12, lefty: true },
    { inst: 'bass' },
    { inst: 'keys' }
  ];
  const labs = ['note', 'iv', 'fing', 'seq'];

  it('the Chords page: chords, filters and labels', () => {
    let k = 0;
    for (const ch of T.CHORDS)
      for (const over of insts) {
        k++;
        compare(() => {
          const S = state({
            ...over,
            view: 'chords',
            chord: ch.id,
            root: ['C', 'F#', 'Bb', 'E', 'Ab'][k % 5],
            lab: labs[k % 4],
            reg: STG.REG[k % STG.REG.length][0],
            inv: k % 3 === 0,
            open: k % 2 === 0,
            ghost: k % 4 !== 1,
            vsel: k % 7,
            kv: ['inv0', 'inv1', 'nope'][k % 3]
          });
          const sets = STG.stringSets(S);
          S.sset = k % 5 === 0 ? sets[k % sets.length].id : 'all';
          return S;
        });
      }
  }, 240000);
  slow(
    'scales and arpeggios: positions, systems, labels, changed notes and a run in progress',
    () => {
      let k = 0;
      for (const sc of T.SCALES)
        for (const over of insts)
          for (const ssys of SYSTEMS.map(x => x[0]))
            for (const spos of ['all', '1', 'range']) {
              k++;
              const kk = k;
              const mk = () => {
                const S = state({
                  ...over,
                  view: 'scales',
                  scale: sc.id,
                  ssys,
                  spos,
                  root: ['A', 'Eb', 'G', 'C#'][kk % 4],
                  lab: labs[kk % 4],
                  sov: kk % 3 !== 0,
                  rloop: kk % 2 === 0,
                  rswing: [0, 0.15, 0.22][kk % 3],
                  rpat: RUN_PATS[kk % RUN_PATS.length][0]
                });
                if (kk % 2) {
                  const N = SH.noteSel(S, 'scale');
                  [N.base[1], N.base[N.base.length - 1]].forEach(x => x && SH.toggleNote(S, 'scale', x.m, x.key));
                }
                return S;
              };
              // Segovia's own fingerings replaced the original app's made-up ones; tests/segovia.test.ts covers them
              if (ssys === 'segovia' && SH.segoviaOwn(mk())) continue;
              compare(mk, S => {
                if (kk % 3) return idle();
                const seq = SH.runNotes(S, 'scale');
                return idle({ playing: 'run', run: { kind: kk % 6 ? 'scale' : 'arp', seq, i: (kk % (seq.length + 2)) - 1, once: false } });
              });
            }
      T.prepChord({ id: 'umine', sym: ' Mine', name: 'Mine', g: 'Your arpeggios', iv: ['1', '3', '5', 'b7'], opt: [] });
      T.prepChord({ id: 'udraft', sym: ' draft', name: 'draft', g: 'Your arpeggios', iv: ['1', 'b3', '5'], opt: [] });
      for (const id of T.CHORDS.map(c => c.id).concat(['umine', 'udraft', 'gone']))
        for (const over of insts)
          for (const apos of ['all', '0', '2']) {
            k++;
            const kk = k;
            const mk = () => {
              const S = state({
                ...over,
                view: 'arpeggios',
                arp: id,
                apos,
                aw: 3 + (kk % 4),
                root: ['D', 'Bb', 'F#'][kk % 3],
                lab: labs[kk % 4]
              });
              if (kk % 2) {
                const N = SH.noteSel(S, 'arp');
                if (N.base[0]) SH.toggleNote(S, 'arp', N.base[0].m, N.base[0].key);
              }
              return S;
            };
            compare(mk, S => {
              if (kk % 2) return idle();
              const seq = SH.runNotes(S, 'arp');
              return idle({ playing: 'run', run: { kind: 'arp', seq, i: kk % (seq.length + 1), once: true } });
            });
          }
    },
    240000
  );
  slow(
    'the Progression page: what is followed, what is sounding, on each instrument',
    () => {
      let k = 0;
      for (const over of insts)
        for (const follow of ['chords', 'run', 'bass'])
          for (const roles of [
            ['chords', 'chords'],
            ['run', 'chords'],
            ['chords', 'run'],
            ['off', 'off']
          ])
            for (const sound of ['idle', 'chord', 'pcs', 'lead', 'basslead']) {
              k++;
              const kk = k,
                p = PRESETS[(kk * 5) % PRESETS.length];
              const mk = () => {
                const S = state(
                  { ...over, view: 'progressions', lab: labs[kk % 4], groove: clone(GROOVES[kk % GROOVES.length]) },
                  {
                    follow,
                    mode: p.mode,
                    key: ['C', 'Eb', 'A', 'F#'][kk % 4],
                    bass: BASSLINES[kk % BASSLINES.length][0],
                    sel: kk % 3,
                    items: p.items.slice(0, 4).map(([semi, q, b]) => ({ semi, iv: PG.ivFor(p.mode, semi), q, b }))
                  }
                );
                S.prog.parts.guitar.role = roles[0];
                S.prog.parts.keys.role = roles[1];
                S.prog.parts.guitar.lead = LEADS[kk % LEADS.length][0];
                S.prog.parts.keys.lead = LEADS[(kk + 1) % LEADS.length][0];
                return S;
              };
              compare(mk, S => {
                if (sound === 'idle') return idle();
                const c = STG.progCtx(S),
                  ci = kk % S.prog.items.length,
                  ms = PG.partChord(c, S.inst === 'keys' ? 'keys' : 'guitar', ci),
                  bs = PG.bassEvents(S.prog, S.prog.items[ci], S.prog.items[(ci + 1) % S.prog.items.length], S.prog.items[ci].b);
                const rp = PG.runPart(c),
                  run = rp ? PG.runSeqFor(c, ci, rp) : ms;
                return idle({
                  playing: 'prog',
                  idx: kk % 5 ? ci : (ci + 1) % S.prog.items.length,
                  chord:
                    sound === 'chord'
                      ? { ci, ms: new Set(ms), pcs: false }
                      : sound === 'pcs'
                        ? { ci, ms: new Set((bs.length ? [bs[bs.length - 1].m] : ms).map(m => m % 12)), pcs: true }
                        : null,
                  lead:
                    sound === 'lead'
                      ? { ci, m: run[kk % Math.max(1, run.length)] ?? 60 }
                      : sound === 'basslead' && bs.length
                        ? { ci, m: bs[kk % bs.length].m, bass: true }
                        : null
                });
              });
            }
      compare(() => state({ view: 'progressions' }, { items: [] }));
      compare(() => state({ view: 'progressions', inst: 'keys' }, { items: [], sel: 3 }));
    },
    240000
  );
  it('the Drums page', () => {
    GROOVES.forEach((g, i) =>
      compare(
        () => state({ view: 'rhythm', groove: clone(g), gtempo: 80 + i }),
        () => idle({ playing: i % 2 ? 'groove' : null })
      )
    );
  });
  slow('ran a worthwhile number of comparisons', () => {
    expect(count).toBeGreaterThan(1500);
  });
});

describe('the newer pages’ stage', () => {
  const at = (view: AppState['view']) => STG.stage(Object.assign(clone(DEF), { view }), idle());
  it('the Notebook has no instrument and no transport; the Jam page has the instrument and a heading of its own', () => {
    const n = at('notebook');
    expect([n.inst, n.acts.length, n.head.title]).toEqual(['none', 0, 'Songwriter’s Notebook']);
    const j = at('jam');
    expect(j.inst).not.toBe('none');
    expect(j.head.title).toBe('Jam');
  });
  it('only the Write half of the Workshop has a smaller title: the Workshop’s name stands above it', () => {
    expect(at('write').head.minor).toBe(true);
    (['chords', 'scales', 'progressions', 'improvise', 'jam', 'notebook', 'reading'] as const).forEach(v =>
      expect(at(v).head.minor, v).toBe(false)
    );
  });
});
