// The Exercises page: every exercise writes itself out on every instrument and tuning it is for, in several positions and
// keys; the notes are on the instrument; the fingering follows the rule it claims; the keyboard's scale fingerings are the
// standard ones; the stickings alternate where they say they do; the speed-up schedule; saved data that is damaged; and
// that the instrument, the notation, the labels and what is played all agree.
import { describe, it, expect } from 'vitest';
import * as EX from '../src/exercises';
import * as EXV from '../src/exview';
import * as N from '../src/notation';
import * as ACTS from '../src/actions';
import * as CH from '../src/chrome';
import * as STG from '../src/stage';
import { T } from '../src/theory';
import { TRACKS } from '../src/data';
import { soundDefaults, type TransportConfig } from '../src/audio';
import { clone, DEF, loadState, VIEWS, type AppState } from '../src/state';
import { createPlayer, type AudioLike, type ExPlay, type Host, type NowPlaying, type Player } from '../src/play';

/* ---------------- instruments ---------------- */
const env = (inst: EX.ExInst, tun = 0, frets = 17, lefty = false): EX.ExEnv => {
  const neck = inst === 'guitar' || inst === 'bass',
    t = neck ? T.TUNINGS[inst][tun] : null;
  return { inst, open: t ? t.midi : [], frets, lefty: neck && lefty, std: inst === 'guitar' && tun === 0 };
};
const ROLES: Record<EX.ExInst, EX.Role[]> = {
  guitar: ['fret', 'pick', 'both'],
  bass: ['fret', 'pick', 'both'],
  keys: ['L', 'R', 'LR'],
  drums: ['lead', 'limbs']
};
/** Every combination of an exercise's variations on an instrument. */
const combos = (def: EX.ExDef, e: EX.ExEnv): Record<string, string>[] =>
  EX.varsOf(def, e).reduce<Record<string, string>[]>((acc, v) => acc.flatMap(a => v.items.map(([val]) => ({ ...a, [v.id]: val }))), [{}]);
const mk = (id: string, e: EX.ExEnv, role: EX.Role, opt: Partial<EX.ExOpt> = {}, hand: EX.ExHand = 'r') => {
  const def = EX.defOf(id) as EX.ExDef,
    c = EX.ctxFor(def, e, role, hand, { v: {}, ...opt });
  return { def, c, b: EX.build(def, c) };
};
const notesOf = (b: EX.ExBuilt): EX.ExNote[] => b.events.flatMap(ev => ev.n);
const BLACK = [1, 3, 6, 8, 10];
const DRUMS = TRACKS.map(t => t[0]);

/** What must be true of any exercise written out. (The faults are gathered and checked once: the sweeps call this many
 *  thousands of times.) */
function sound(b: EX.ExBuilt, c: EX.ExCtx): void {
  const bad: string[] = [],
    need = (ok: boolean, what: string, x?: unknown): void => {
      if (!ok) bad.push(what + (x === undefined ? '' : ' ' + JSON.stringify(x)));
    };
  need(b.events.length > 0, 'no events');
  need(b.len % (b.spb * 4) === 0, 'not whole bars', b.len);
  need([2, 3, 4].includes(b.spb), 'steps to a beat', b.spb);
  let last = -1;
  b.events.forEach(ev => {
    need(Number.isInteger(ev.t) && ev.t > last, 'out of order', ev.t);
    need(ev.d >= 1 && ev.t + ev.d <= b.len, 'runs past the end', ev);
    need(ev.n.length > 0, 'an event with no notes', ev.t);
    last = ev.t;
  });
  const n = c.open.length;
  notesOf(b)
    .concat(b.holds as EX.ExNote[])
    .forEach(x => {
      if (c.inst === 'drums') {
        need(x.m === null && DRUMS.includes(x.drum as string) && ['R', 'L', 'F'].includes(x.hand as string), 'not a drum stroke', x);
      } else if (c.inst === 'keys') {
        need((x.m as number) >= 36 && (x.m as number) <= 83, 'off the keyboard', x);
        need((x.fg as number) >= 1 && (x.fg as number) <= 5, 'no finger', x);
        need(x.hand === 'R' || x.hand === 'L', 'no hand', x);
      } else {
        const s = x.s as number,
          f = x.f as number;
        need(Number.isInteger(s) && s >= 0 && s < n, 'off the strings', x);
        need(Number.isInteger(f) && f >= 0 && f <= c.frets, 'off the neck', x);
        need(x.m === c.open[s] + f, 'wrong pitch', x);
        // an open string has no finger; a fretted note has one of the four
        need(f === 0 ? x.fg === 0 : (x.fg as number) >= 1 && (x.fg as number) <= 4, 'wrong finger', x);
      }
    });
  expect(bad.slice(0, 5)).toEqual([]);
}

describe('the library', () => {
  it('has an exercise for every instrument and every setting of the hand switch', () => {
    (Object.keys(ROLES) as EX.ExInst[]).forEach(inst => ROLES[inst].forEach(r => expect(EX.listFor(inst, r).length).toBeGreaterThan(0)));
  });
  it('names each exercise once, in a form that can be saved', () => {
    const ids = EX.LIBRARY.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    EX.LIBRARY.forEach(d => {
      expect(d.id).toMatch(/^[a-z0-9]{1,12}$/);
      expect(d.how.length >= 2 && d.how.length <= 4).toBe(true);
      expect(d.trains.length).toBeGreaterThan(20);
      d.insts.forEach(inst =>
        EX.varsOf(d, env(inst)).forEach(v => {
          expect(v.id).toMatch(/^[a-z]{1,8}$/);
          expect(v.items.length).toBeGreaterThan(1);
          v.items.forEach(([val, label]) => {
            expect(val).toMatch(/^[a-z0-9]{1,10}$/);
            expect(label.length).toBeGreaterThan(0);
          });
        })
      );
    });
  });
  it('covers what each hand needs', () => {
    const has = (inst: EX.ExInst, role: EX.Role) => EX.listFor(inst, role).map(d => d.id);
    expect(has('guitar', 'fret')).toEqual(['chrom', 'perm', 'spider', 'fixed', 'slur', 'trill', 'stretch', 'barre', 'shift']);
    expect(has('guitar', 'pick')).toEqual(['arp', 'six16', 'restim', 'trem', 'thumb', 'altpick', 'cross', 'skip', 'sweep']);
    expect(has('guitar', 'both')).toEqual(['burst', 'frag']);
    expect(has('bass', 'fret')).toEqual(['chrom', 'b124', 'perm', 'spider', 'fixed', 'slur', 'trill', 'stretch', 'shift']);
    expect(has('bass', 'pick')).toEqual(['im', 'rake', 'bcross', 'mute', 'oct', 'ghost']);
    expect(has('bass', 'both')).toEqual(['burst', 'bfrag']);
    expect(has('keys', 'R')).toEqual(['five', 'indep', 'held', 'ktrill', 'kthumb', 'scale', 'broken', 'span']);
    expect(has('keys', 'L')).toEqual(['five', 'indep', 'held', 'ktrill', 'kthumb', 'scale', 'broken', 'span', 'lbass']);
    expect(has('keys', 'LR')).toEqual(['five', 'indep', 'scale', 'contra', 'broken']);
    expect(has('drums', 'lead')).toEqual(['singles', 'doubles', 'ones', 'para', 'dpara', 'accent', 'flam', 'drag', 'roll5', 'conga']);
    expect(has('drums', 'limbs')).toEqual(['feet', 'ostinato', 'switch']);
  });
  it('says which way of playing each picking-hand exercise is for', () => {
    EX.listFor('guitar', 'pick').forEach(d => expect(['fingerstyle', 'pick']).toContain(d.style));
    EX.listFor('bass', 'pick').forEach(d => expect(d.style).toMatch(/^fingers/));
    // the ones a pick suits as well say so
    expect(['im', 'bcross', 'oct', 'ghost'].every(id => /pick/.test((EX.defOf(id) as EX.ExDef).style || ''))).toBe(true);
  });
  it('gives a plain word of care where a hand could be strained, with no promise about health', () => {
    ['stretch', 'barre', 'fixed', 'slur', 'trill', 'held', 'span', 'indep', 'ktrill', 'b124', 'conga'].forEach(id => {
      const care = (EX.defOf(id) as EX.ExDef).care || '';
      expect(care).toMatch(/[Ss]top/);
    });
    EX.LIBRARY.forEach(d =>
      expect((d.care || '') + d.how.join(' ') + d.trains).not.toMatch(/cure|heal|prevent|injur|therap|medical|tendon/i)
    );
  });
});

describe('every exercise writes itself out', () => {
  (['guitar', 'bass'] as const).forEach(inst =>
    it(`on the ${inst}: every tuning, three neck lengths, every variation, low and high positions and strings, every key`, () => {
      let count = 0;
      T.TUNINGS[inst].forEach((_t, ti) =>
        [12, 17, 24].forEach(frets => {
          const e = env(inst, ti, frets);
          ROLES[inst].forEach(role =>
            EX.listFor(inst, role).forEach(def =>
              combos(def, e).forEach(v => {
                const c0 = EX.ctxFor(def, e, role, 'l', { v }),
                  ctl = EX.ctlOf(def, c0),
                  [plo, phi] = EX.posRangeOf(def, c0),
                  [slo, shi] = EX.strRangeOf(def, c0);
                const poss = ctl.includes('pos') ? [...new Set([plo, Math.floor((plo + phi) / 2), phi, 99, -3])] : [undefined],
                  strs = ctl.includes('str') ? [...new Set([slo, shi, 99])] : [undefined],
                  keys = ctl.includes('key') ? Array.from({ length: 12 }, (_, i) => i) : [undefined];
                poss.forEach(pos =>
                  strs.forEach(str =>
                    keys.forEach(key => {
                      const c = EX.ctxFor(def, e, role, 'l', {
                        v,
                        ...(pos === undefined ? {} : { pos }),
                        ...(str === undefined ? {} : { str }),
                        ...(key === undefined ? {} : { key })
                      });
                      // a start position or string outside what is offered is brought inside
                      if (!(c.pos >= plo && c.pos <= phi && c.str >= slo && c.str <= Math.max(slo, shi)))
                        expect([def.id, c.pos, c.str]).toEqual('inside its range');
                      sound(EX.build(def, c), c);
                      count++;
                    })
                  )
                );
              })
            )
          );
        })
      );
      expect(count).toBeGreaterThan(1000);
    })
  );
  it('on the keys: each hand and both, every variation, every key offered', () => {
    const e = env('keys');
    let count = 0;
    ROLES.keys.forEach(role =>
      EX.listFor('keys', role).forEach(def =>
        combos(def, e).forEach(v => {
          const c0 = EX.ctxFor(def, e, role, 'l', { v });
          EX.keysOf(def, c0).forEach(key => {
            const c = EX.ctxFor(def, e, role, 'l', { v, key });
            expect(c.key).toBe(key);
            const b = EX.build(def, c);
            sound(b, c);
            // each hand plays only what it is asked for
            const hs = new Set(notesOf(b).map(n => n.hand));
            expect([...hs].sort()).toEqual(role === 'LR' ? ['L', 'R'] : [role]);
            count++;
          });
          // a key that is not offered falls back to one that is
          expect(EX.keysOf(def, c0)).toContain(EX.ctxFor(def, e, role, 'l', { v, key: 1 }).key);
        })
      )
    );
    expect(count).toBeGreaterThan(400);
  });
  it('on the drums: either hand leading, and hands with feet', () => {
    const e = env('drums');
    (['l', 'r', 'b'] as const).forEach(hand => {
      const role = EX.roleOf('drums', hand, false);
      EX.listFor('drums', role).forEach(def =>
        combos(def, e).forEach(v => {
          const c = EX.ctxFor(def, e, role, hand, { v });
          sound(EX.build(def, c), c);
        })
      );
    });
  });
  it('moves with the start position, the string and the key', () => {
    const g = env('guitar'),
      a = mk('chrom', g, 'fret', { pos: 3 }).b,
      b = mk('chrom', g, 'fret', { pos: 8 }).b;
    expect(notesOf(b).map(n => n.f)).toEqual(notesOf(a).map(n => (n.f as number) + 5));
    expect(notesOf(b).map(n => n.fg)).toEqual(notesOf(a).map(n => n.fg));
    expect(new Set(notesOf(mk('trill', g, 'fret', { str: 4 }).b).map(n => n.s))).toEqual(new Set([4]));
    const c = mk('scale', env('keys'), 'R', { key: 0 }).b,
      d = mk('scale', env('keys'), 'R', { key: 2 }).b;
    expect(notesOf(d).map(n => n.m)).toEqual(notesOf(c).map(n => (n.m as number) + 2));
  });
});

describe('the fretting hand', () => {
  const NECKS: [EX.ExInst, number][] = [
    ['guitar', 0],
    ['guitar', 3],
    ['bass', 0],
    ['bass', 2]
  ];
  it('keeps one finger to a fret wherever it says so', () => {
    NECKS.forEach(([inst, tun]) => {
      const e = env(inst, tun, 22);
      ['chrom', 'perm', 'spider', 'fixed', 'slur', 'trill', 'burst'].forEach(id =>
        combos(EX.defOf(id) as EX.ExDef, e).forEach(v =>
          [1, 5, 12].forEach(pos => {
            const { c, b } = mk(id, e, id === 'burst' ? 'both' : 'fret', { v, pos });
            notesOf(b)
              .concat(b.holds as EX.ExNote[])
              .forEach(n => {
                const base = c.pos + (id === 'chrom' && c.v.route === 'climb' ? (n.s as number) : 0);
                expect((n.f as number) - (n.fg as number) + 1).toBe(base);
              });
          })
        )
      );
    });
  });
  it('walks 1-2-3-4 up every string and 4-3-2-1 back down', () => {
    const { b } = mk('chrom', env('guitar'), 'fret', { pos: 5 });
    expect(b.events.length).toBe(48);
    expect(
      notesOf(b)
        .slice(0, 8)
        .map(n => [n.s, n.f, n.fg])
    ).toEqual([
      [0, 5, 1],
      [0, 6, 2],
      [0, 7, 3],
      [0, 8, 4],
      [1, 5, 1],
      [1, 6, 2],
      [1, 7, 3],
      [1, 8, 4]
    ]);
    expect(
      notesOf(b)
        .slice(-4)
        .map(n => [n.s, n.f, n.fg])
    ).toEqual([
      [0, 8, 4],
      [0, 7, 3],
      [0, 6, 2],
      [0, 5, 1]
    ]);
    expect(mk('chrom', env('bass'), 'fret').b.events.length).toBe(32);
  });
  it('has all 24 orders of the four fingers, each one different, and plays the one chosen', () => {
    expect(EX.PERMS.length).toBe(24);
    expect(new Set(EX.PERMS).size).toBe(24);
    EX.PERMS.forEach(p => expect(p.split('').sort().join('')).toBe('1234'));
    const items = EX.varsOf(EX.defOf('perm') as EX.ExDef, env('guitar'))[0].items;
    expect(items.map(i => i[0])).toEqual(EX.PERMS);
    const seen = new Set<string>();
    EX.PERMS.forEach(p => {
      const { b } = mk('perm', env('guitar'), 'fret', { v: { perm: p }, pos: 5 }),
        fs = notesOf(b).map(n => n.fg);
      for (let i = 0; i < fs.length; i += 4) expect(fs.slice(i, i + 4).join('')).toBe(p);
      seen.add(JSON.stringify(notesOf(b).map(n => [n.s, n.f])));
    });
    expect(seen.size).toBe(24);
  });
  it('the spider puts fingers 1 and 3 on one string and 2 and 4 on another', () => {
    (['1', '2'] as const).forEach(gap => {
      const { b } = mk('spider', env('guitar'), 'fret', { v: { gap } });
      for (let i = 0; i < b.events.length; i += 4) {
        const g = b.events.slice(i, i + 4).map(ev => ev.n[0]);
        expect(g.map(n => n.fg)).toEqual([1, 2, 3, 4]);
        expect(g[0].s).toBe(g[2].s);
        expect(g[1].s).toBe(g[3].s);
        expect(Math.abs((g[0].s as number) - (g[1].s as number))).toBe(+gap);
      }
    });
  });
  it('slurs every pair of fingers: the hammered note is the higher, the pulled-off note the lower', () => {
    ['12', '13', '14', '23', '24', '34'].forEach(pair =>
      ['h', 'p', 'hp'].forEach(kind => {
        const { b } = mk('slur', env('guitar'), 'fret', { v: { pair, kind } }),
          ns = notesOf(b);
        expect(new Set(ns.map(n => n.fg))).toEqual(new Set(pair.split('').map(Number)));
        ns.forEach((n, i) => {
          if (n.tech === 'H') expect(n.f).toBeGreaterThan(ns[i - 1].f as number);
          if (n.tech === 'P') expect(n.f).toBeLessThan(ns[i - 1].f as number);
          if (n.tech) expect(n.s).toBe(ns[i - 1].s);
        });
        expect(ns.some(n => n.tech === 'H')).toBe(kind !== 'p');
        expect(ns.some(n => n.tech === 'P')).toBe(kind !== 'h');
      })
    );
    // a trill: one picked note, then hammer-ons and pull-offs in turn, and half a bar of rest
    const t = mk('trill', env('guitar'), 'fret', { v: { pair: '13' } }).b;
    expect(
      notesOf(t)
        .map(n => n.tech || '-')
        .join('')
    ).toBe('-HPHPHPH');
    expect(t.len).toBe(16);
  });
  it('fixed fingers: two held on one string, the other two on the strings either side', () => {
    ['12', '13', '14', '23', '24', '34'].forEach(hold => {
      const { b } = mk('fixed', env('guitar'), 'fret', { v: { hold } });
      expect(b.holds.map(h => h.fg)).toEqual(hold.split('').map(Number));
      expect(new Set(b.holds.map(h => h.s)).size).toBe(1);
      const moving = new Set(notesOf(b).map(n => n.fg));
      expect([...moving].sort()).toEqual([1, 2, 3, 4].filter(f => !hold.includes(String(f))));
      notesOf(b).forEach(n => expect(Math.abs((n.s as number) - (b.holds[0].s as number))).toBe(1));
    });
  });
  it('the stretch moves down a fret at a time and never goes below the first fret', () => {
    const { b, def } = mk('stretch', env('guitar'), 'fret', { pos: 9 });
    expect(notesOf(b).map(n => n.f)).toEqual([9, 10, 11, 12, 8, 9, 10, 11, 7, 8, 9, 10, 6, 7, 8, 9, 5, 6, 7, 8]);
    notesOf(b).forEach((n, i) => expect(n.fg).toBe((i % 4) + 1));
    expect(def.care).toMatch(/^Stop if it hurts/);
    const low = mk('stretch', env('guitar', 0, 12), 'fret', { pos: 2 }).b;
    expect(Math.min(...notesOf(low).map(n => n.f as number))).toBeGreaterThanOrEqual(1);
  });
  it('shifts keep one finger to a fret in each position along one string', () => {
    (['4', '2'] as const).forEach(by => {
      const { b, c } = mk('shift', env('guitar'), 'fret', { v: { by }, pos: 1, str: 2 }),
        ns = notesOf(b);
      expect(new Set(ns.map(n => n.s))).toEqual(new Set([2]));
      const starts = new Set(ns.map(n => (n.f as number) - (n.fg as number) + 1));
      expect([...starts].sort((x, y) => x - y)).toEqual([c.pos, c.pos + +by, c.pos + 2 * +by]);
    });
  });
  it('the barre is the first finger across the strings; the chord adds the other three', () => {
    const full = notesOf(mk('barre', env('guitar'), 'fret', { pos: 5 }).b);
    expect(full.map(n => [n.s, n.f, n.fg])).toEqual([0, 1, 2, 3, 4, 5].map(s => [s, 5, 1]));
    expect(notesOf(mk('barre', env('guitar'), 'fret', { v: { kind: 'half' }, pos: 5 }).b).map(n => n.s)).toEqual([3, 4, 5]);
    const ch = notesOf(mk('barre', env('guitar'), 'fret', { v: { kind: 'chord' }, pos: 3 }).b);
    expect(ch.map(n => n.f)).toEqual([3, 5, 5, 4, 3, 3]);
    expect(ch.map(n => n.fg)).toEqual([1, 3, 4, 2, 1, 1]);
    // G major
    expect(new Set(ch.map(n => (n.m as number) % 12))).toEqual(new Set([7, 11, 2]));
    // the chord shape is offered in standard tuning only
    expect(EX.varsOf(EX.defOf('barre') as EX.ExDef, env('guitar', 1))[0].items.map(i => i[0])).toEqual(['full', 'half']);
  });
  it('bass: the 1-2-4 system covers three frets with three fingers, in low positions only', () => {
    [1, 3, 5, 9].forEach(pos => {
      const { b, c } = mk('b124', env('bass'), 'fret', { pos });
      expect(c.pos).toBeLessThanOrEqual(5);
      notesOf(b).forEach(n => expect([n.fg, (n.f as number) - c.pos]).toEqual({ 1: [1, 0], 2: [2, 1], 4: [4, 2] }[n.fg as 1 | 2 | 4]));
      expect(new Set(notesOf(b).map(n => n.fg))).toEqual(new Set([1, 2, 4]));
    });
  });
});

describe('the picking hand', () => {
  const g = env('guitar');
  const rh = (b: EX.ExBuilt) => notesOf(b).map(n => n.rh);
  it('fingerstyle: the thumb takes a bass string and i, m, a the top three, in the order of the pattern', () => {
    EX.varsOf(EX.defOf('arp') as EX.ExDef, g)[0].items.forEach(([pat]) => {
      const { b } = mk('arp', g, 'pick', { v: { pat } }),
        ns = notesOf(b);
      expect(
        ns
          .slice(0, pat.length)
          .map(n => n.rh)
          .join('')
      ).toBe(pat);
      ns.forEach(n => {
        if (n.rh === 'p') expect(n.s).toBeLessThan(3);
        else expect(n.s).toBe(3 + 'ima'.indexOf(n.rh as string));
      });
      expect(b.spb).toBe(pat.length % 3 === 0 ? 3 : 4);
    });
    expect(EX.varsOf(EX.defOf('arp') as EX.ExDef, g)[0].items.map(i => i[0])).toEqual(
      expect.arrayContaining(['pim', 'pima', 'pimami', 'pami', 'pimiaimi'])
    );
  });
  it('fingerstyle over a held chord: the chord is right, its fingers are held, and the plucked notes belong to it', () => {
    const want: Record<string, number[]> = { am: [9, 0, 4], c: [0, 4, 7], e: [4, 8, 11] };
    Object.keys(want).forEach(over =>
      ['arp', 'trem', 'thumb'].forEach(id => {
        const { b } = mk(id, g, 'pick', { v: { over } });
        notesOf(b).forEach(n => expect(want[over]).toContain((n.m as number) % 12));
        b.holds.forEach(h => {
          expect(want[over]).toContain(h.m % 12);
          expect(h.fg >= 1 && h.fg <= 3).toBe(true);
        });
        expect(b.holds.length).toBeGreaterThanOrEqual(3);
        // the thumb's first note is the root
        expect((notesOf(b).find(n => n.rh === 'p') as EX.ExNote).m! % 12).toBe(want[over][0]);
      })
    );
    // in another tuning only open strings are offered, and asking for a chord still gives open strings
    const dropd = env('guitar', 1);
    expect(EX.varsOf(EX.defOf('arp') as EX.ExDef, dropd)[1].items.map(i => i[0])).toEqual(['open']);
    expect(notesOf(mk('arp', dropd, 'pick', { v: { over: 'am' } }).b).every(n => n.f === 0)).toBe(true);
  });
  it('tremolo is p, a, m, i with the three fingers on the top string', () => {
    const ns = notesOf(mk('trem', g, 'pick').b);
    expect(ns.map(n => n.rh).join('')).toBe('pamipamipamipami');
    ns.forEach(n => expect(n.rh === 'p' ? (n.s as number) < 3 : n.s === 5).toBe(true));
  });
  it('the thumb plays every beat under the fingers', () => {
    ['between', 'pinch', 'syn'].forEach(pat => {
      const { b } = mk('thumb', g, 'pick', { v: { pat } });
      for (let t = 0; t < 16; t += 2) {
        const ev = b.events.find(x => x.t === t) as EX.ExEvent;
        expect(ev.n.filter(n => n.rh === 'p').length).toBe(1);
      }
      expect(notesOf(b).filter(n => n.rh !== 'p').length).toBe(8);
    });
  });
  it('i and m alternate strictly on one string and across strings, whichever leads', () => {
    (
      [
        ['guitar', 'restim'],
        ['bass', 'im']
      ] as const
    ).forEach(([inst, id]) =>
      ['one', 'two', 'three'].forEach(route =>
        ['i', 'm'].forEach(lead => {
          const { b } = mk(id, env(inst), 'pick', { v: { route, lead } }),
            ns = notesOf(b);
          expect(ns[0].rh).toBe(lead);
          ns.forEach((n, i) => {
            if (i) expect(n.rh).not.toBe(ns[i - 1].rh);
            expect(n.f).toBe(0);
          });
          if (route === 'one') expect(new Set(ns.map(n => n.s)).size).toBe(1);
          else {
            // every string is played two or three times before the next
            const per = route === 'two' ? 2 : 3;
            for (let i = 0; i + per <= ns.length; i += per) expect(new Set(ns.slice(i, i + per).map(n => n.s)).size).toBe(1);
            expect(new Set(ns.map(n => n.s)).size).toBeGreaterThan(2);
          }
          // three to a string: the finger that starts a string changes at every crossing
          if (route === 'three') for (let i = 3; i < ns.length; i += 3) expect(ns[i].rh).not.toBe(ns[i - 3].rh);
        })
      )
    );
  });
  it('alternate picking is strictly down, up', () => {
    const strict = (b: EX.ExBuilt) => rh(b).forEach((x, i) => expect(x).toBe(i % 2 ? EX.UP : EX.DOWN));
    strict(mk('altpick', g, 'pick').b);
    strict(mk('altpick', g, 'pick', { v: { on: 'four' } }).b);
    strict(mk('skip', g, 'pick').b);
    strict(mk('cross', g, 'pick', { v: { way: 'three' } }).b);
    strict(mk('frag', g, 'both').b);
    strict(mk('frag', g, 'both', { v: { shape: 'threes' } }).b);
    strict(mk('burst', g, 'both').b);
    const four = notesOf(mk('altpick', g, 'pick', { v: { on: 'four' }, pos: 7 }).b);
    expect(four.slice(0, 4).map(n => [n.f, n.fg])).toEqual([
      [7, 1],
      [8, 2],
      [9, 3],
      [10, 4]
    ]);
  });
  it('outside picking is down on the lower string, inside picking down on the higher', () => {
    const out = notesOf(mk('cross', g, 'pick', { v: { way: 'out' }, str: 3 }).b),
      ins = notesOf(mk('cross', g, 'pick', { v: { way: 'in' }, str: 3 }).b);
    out.forEach(n => expect(n.rh).toBe(n.s === 3 ? EX.DOWN : EX.UP));
    ins.forEach(n => expect(n.rh).toBe(n.s === 4 ? EX.DOWN : EX.UP));
    expect(new Set(out.map(n => n.s))).toEqual(new Set([3, 4]));
    // skipping: each pair of notes leaves a string out
    const sk = notesOf(mk('skip', g, 'pick').b);
    for (let i = 0; i < sk.length; i += 2) expect(Math.abs((sk[i].s as number) - (sk[i + 1].s as number))).toBe(2);
  });
  it('a sweep is one stroke through three strings each way; economy picking carries the stroke across', () => {
    const sw = notesOf(mk('sweep', g, 'pick', { str: 3 }).b);
    expect(sw.slice(0, 6).map(n => [n.s, n.rh])).toEqual([
      [3, EX.DOWN],
      [4, EX.DOWN],
      [5, EX.DOWN],
      [5, EX.UP],
      [4, EX.UP],
      [3, EX.UP]
    ]);
    const eco = notesOf(mk('sweep', g, 'pick', { v: { kind: 'eco' }, str: 2, pos: 5 }).b);
    expect(eco.map(n => n.rh).join('')).toBe('↓↑↓↓↑↓↑↓↑↑↓↑');
    expect(eco.map(n => n.s)).toEqual([2, 2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 2]);
    eco.forEach(n => expect([n.fg, (n.f as number) - 5]).toEqual({ 1: [1, 0], 3: [3, 2], 4: [4, 3] }[n.fg as 1 | 3 | 4]));
  });
  it('bass: a rake repeats the finger going to a lower string and alternates everywhere else', () => {
    ['i', 'm'].forEach(lead => {
      const ns = notesOf(mk('rake', env('bass'), 'pick', { v: { lead } }).b);
      expect(ns[0].rh).toBe(lead);
      let rakes = 0;
      ns.forEach((n, i) => {
        if (!i) return;
        const lower = (n.s as number) < (ns[i - 1].s as number);
        expect(n.tech === 'rake').toBe(lower);
        expect(n.rh === ns[i - 1].rh).toBe(lower);
        if (lower) rakes++;
      });
      expect(rakes).toBe(3);
    });
  });
  it('bass: octaves are an octave apart in every tuning, i below and m above', () => {
    T.TUNINGS.bass.forEach((_t, ti) => {
      const e = env('bass', ti);
      [0, 1].forEach(str =>
        [1, 5, 9].forEach(pos => {
          const ns = notesOf(mk('oct', e, 'pick', { str, pos }).b),
            lo = ns.find(n => n.rh === 'i') as EX.ExNote,
            hi = ns.find(n => n.rh === 'm') as EX.ExNote;
          expect((hi.m as number) - (lo.m as number)).toBe(12);
          expect(lo.fg).toBe(1);
        })
      );
    });
  });
  it('bass: dead notes keep the fingers alternating, and the muting drill leaves a gap after every note', () => {
    ['a', 'b', 'c'].forEach(pat => {
      const ns = notesOf(mk('ghost', env('bass'), 'pick', { v: { pat } }).b);
      expect(ns.length).toBe(16);
      ns.forEach((n, i) => expect(n.rh).toBe(i % 2 ? 'm' : 'i'));
      expect(ns.some(n => n.tech === 'x') && ns.some(n => !n.tech)).toBe(true);
    });
    const m = mk('mute', env('bass'), 'pick').b;
    m.events.forEach(ev => expect([ev.t % 2, ev.d]).toEqual([0, 1]));
  });
});

describe('both hands on a neck', () => {
  const MAJ = [0, 2, 4, 5, 7, 9, 11];
  it('the scale fragment is the major scale of its key, in one position with one finger to a fret, in standard tuning', () => {
    (
      [
        ['guitar', 'frag'],
        ['bass', 'bfrag']
      ] as const
    ).forEach(([inst, id]) =>
      [12, 17, 24].forEach(frets =>
        Array.from({ length: 12 }, (_, key) => {
          const { b } = mk(id, env(inst, 0, frets), 'both', { key }),
            ns = notesOf(b),
            up = ns.slice(0, 8);
          expect(ns.length).toBe(15);
          expect((up[0].m as number) % 12).toBe(key);
          expect(up.map(n => (n.m as number) - (up[0].m as number))).toEqual(MAJ.concat(12));
          // up and back
          expect(ns.map(n => n.m)).toEqual(
            up
              .map(n => n.m)
              .concat(
                up
                  .slice(0, 7)
                  .reverse()
                  .map(n => n.m)
              )
          );
          // one position: the second finger on the key note, every note on the fret its finger owns
          const pos = new Set(ns.map(n => (n.f as number) - (n.fg as number)));
          expect(pos.size).toBe(1);
          expect(up[0].fg).toBe(2);
          ns.forEach(n => expect((n.f as number) > 0 && (n.fg as number) >= 1 && (n.fg as number) <= 4).toBe(true));
        })
      )
    );
  });
  it('the scale fragment is still the major scale in every other tuning', () => {
    (['guitar', 'bass'] as const).forEach(inst =>
      T.TUNINGS[inst].forEach((_t, ti) =>
        Array.from({ length: 12 }, (_, key) => {
          const up = notesOf(mk(inst === 'guitar' ? 'frag' : 'bfrag', env(inst, ti), 'both', { key }).b).slice(0, 8);
          expect(up.map(n => (n.m as number) - (up[0].m as number))).toEqual(MAJ.concat(12));
          expect((up[0].m as number) % 12).toBe(key);
        })
      )
    );
  });
  it('bass arpeggios are the chord, root to octave and back, in one position', () => {
    (
      [
        ['maj', [0, 4, 7, 12], 2],
        ['min', [0, 3, 7, 12], 1]
      ] as const
    ).forEach(([shape, semis, first]) =>
      Array.from({ length: 12 }, (_, key) => {
        const ns = notesOf(mk('bfrag', env('bass'), 'both', { v: { shape }, key }).b);
        expect(ns.slice(0, 4).map(n => (n.m as number) - (ns[0].m as number))).toEqual(semis);
        expect((ns[0].m as number) % 12).toBe(key);
        expect(ns[0].fg).toBe(first);
        expect(new Set(ns.map(n => (n.f as number) - (n.fg as number))).size).toBe(1);
        ns.forEach((n, i) => expect(n.rh).toBe(i % 2 ? 'm' : 'i'));
      })
    );
  });
  it('a run that no position holds falls back to one string, and a position search can fail', () => {
    // two strings a tritone apart and a short neck: nothing fits in one position
    const odd: EX.ExEnv = { inst: 'guitar', open: [40, 46], frets: 12, lefty: false, std: false };
    expect(EX.posRun({ ...odd, open: [40] }, 0, MAJ.concat(12), [-1, 0])).toBe(null);
    const { b, c } = mk('frag', { ...odd, open: [40] }, 'both', { key: 0 });
    sound(b, c);
  });
  it('a burst is a short group, a landing note and a rest', () => {
    (['4', '8'] as const).forEach(size => {
      const { b } = mk('burst', env('guitar'), 'both', { v: { size } });
      expect(b.events.length).toBe(+size + 1);
      expect(b.events[+size].d).toBe(4);
      expect(b.len).toBe(16);
      expect(b.events[+size].t + 4).toBeLessThan(16);
    });
    notesOf(mk('burst', env('bass'), 'both').b).forEach((n, i) => expect(n.rh).toBe(i % 2 ? 'm' : 'i'));
  });
});

describe('the keyboard', () => {
  const K = env('keys');
  const fingers = (pc: number, minor: boolean, hand: 'R' | 'L', o = 1) => EX.scaleFingers(pc, minor, hand, o).join('');
  it('uses the standard fingering for the usual major scales, each hand', () => {
    // C, G, D, A, E
    [0, 7, 2, 9, 4].forEach(pc => {
      expect(fingers(pc, false, 'R')).toBe('12312345');
      expect(fingers(pc, false, 'L')).toBe('54321321');
    });
    // B
    expect([fingers(11, false, 'R'), fingers(11, false, 'L')]).toEqual(['12312345', '43214321']);
    // F
    expect([fingers(5, false, 'R'), fingers(5, false, 'L')]).toEqual(['12341234', '54321321']);
    // B flat
    expect([fingers(10, false, 'R'), fingers(10, false, 'L')]).toEqual(['21231234', '32143213']);
    // E flat
    expect([fingers(3, false, 'R'), fingers(3, false, 'L')]).toEqual(['21234123', '32143213']);
    // A flat, D flat, F sharp
    expect([fingers(8, false, 'R'), fingers(8, false, 'L')]).toEqual(['34123123', '32143213']);
    expect([fingers(1, false, 'R'), fingers(1, false, 'L')]).toEqual(['23123412', '32143213']);
    expect([fingers(6, false, 'R'), fingers(6, false, 'L')]).toEqual(['23412312', '43213214']);
  });
  it('uses the standard fingering for the harmonic minors, each hand', () => {
    // A, E, D, G, C
    [9, 4, 2, 7, 0].forEach(pc => {
      expect(fingers(pc, true, 'R')).toBe('12312345');
      expect(fingers(pc, true, 'L')).toBe('54321321');
    });
    expect([fingers(11, true, 'R'), fingers(11, true, 'L')]).toEqual(['12312345', '43214321']);
    expect([fingers(5, true, 'R'), fingers(5, true, 'L')]).toEqual(['12341234', '54321321']);
    expect([fingers(6, true, 'R'), fingers(6, true, 'L')]).toEqual(['34123123', '43213214']);
    expect([fingers(1, true, 'R'), fingers(1, true, 'L')]).toEqual(['34123123', '32143213']);
    expect([fingers(10, true, 'R'), fingers(10, true, 'L')]).toEqual(['21231234', '21321432']);
    expect([fingers(3, true, 'R'), fingers(3, true, 'L')]).toEqual(['21234123', '21432132']);
  });
  it('carries the fingering through two octaves', () => {
    expect(fingers(0, false, 'R', 2)).toBe('123123412312345');
    expect(fingers(0, false, 'L', 2)).toBe('543213214321321');
    expect(fingers(5, false, 'R', 2)).toBe('123412312341234');
    expect(fingers(10, false, 'R', 2)).toBe('212312341231234');
    expect(fingers(11, false, 'L', 2)).toBe('432143213214321');
    expect(fingers(6, false, 'L', 2)).toBe('432132143213214');
  });
  it('in every key the thumb stays off the black keys and the fingers follow one another as a hand can', () => {
    [false, true].forEach(minor =>
      Array.from({ length: 12 }, (_, pc) =>
        (['R', 'L'] as const).forEach(hand => {
          const f = EX.scaleFingers(pc, minor, hand, 2),
            ms = EX.scaleNotes(48 + pc, minor, 2);
          expect(f.length).toBe(15);
          f.forEach((x, i) => {
            if (x === 1) expect(BLACK).not.toContain(ms[i] % 12);
            expect(x >= 1 && x <= 5).toBe(true);
            if (!i) return;
            const p = f[i - 1];
            // going up: the right hand takes the next finger, or passes the thumb under the third or fourth
            // (a scale begun on the second finger passes it at once); the left hand takes the next finger down,
            // or crosses the third or fourth over the thumb
            if (hand === 'R') expect(x === p + 1 || (x === 1 && (p === 3 || p === 4 || (i === 1 && p === 2)))).toBe(true);
            else expect(x === p - 1 || (p === 1 && (x === 3 || x === 4))).toBe(true);
          });
          // the fifth finger only ends a scale
          f.forEach((x, i) => {
            if (x === 5) expect(hand === 'R' ? i === f.length - 1 : i === 0).toBe(true);
          });
          // each octave uses the thumb twice
          expect(f.slice(1, 8).filter(x => x === 1).length + (f[0] === 1 && hand === 'R' ? 1 : 0)).toBeGreaterThanOrEqual(2);
        })
      )
    );
  });
  it('writes the scale exercise with those notes and fingers, up and back, in every key', () => {
    [false, true].forEach(minor =>
      Array.from({ length: 12 }, (_, key) =>
        (['1', '2'] as const).forEach(oct =>
          (['R', 'L', 'LR'] as const).forEach(role => {
            const { b } = mk('scale', K, role, { v: { mode: minor ? 'min' : 'maj', oct }, key });
            (role === 'LR' ? (['L', 'R'] as const) : [role]).forEach(hand => {
              const ns = notesOf(b).filter(n => n.hand === hand),
                n = 7 * +oct + 1,
                up = ns.slice(0, n);
              expect(ns.length).toBe(2 * n - 1);
              const semis = minor ? [0, 2, 3, 5, 7, 8, 11] : [0, 2, 4, 5, 7, 9, 11];
              expect((up[0].m as number) % 12).toBe(key);
              up.forEach((x, i) => expect((x.m as number) - (up[0].m as number)).toBe(12 * Math.floor(i / 7) + semis[i % 7]));
              expect(up.map(x => x.fg)).toEqual(EX.scaleFingers(key, minor, hand, +oct));
              // the same fingers coming down
              expect(ns.map(x => [x.m, x.fg])).toEqual(up.concat(up.slice(0, -1).reverse()).map(x => [x.m, x.fg]));
            });
            if (role === 'LR') b.events.forEach(ev => expect((ev.n[1].m as number) - (ev.n[0].m as number)).toBe(12));
          })
        )
      )
    );
  });
  it('five-finger patterns sit on five neighbouring notes of the key, thumb at the bottom in the right hand and the top in the left', () => {
    Array.from({ length: 12 }, (_, key) =>
      ['maj', 'min'].forEach(mode =>
        ['five', 'indep'].forEach(id =>
          combos(EX.defOf(id) as EX.ExDef, K)
            .filter(v => v.mode === mode)
            .forEach(v => {
              (['R', 'L'] as const).forEach(hand => {
                const ns = notesOf(mk(id, K, hand, { v, key }).b),
                  least = Math.min(...ns.map(n => n.m as number)),
                  // (a pattern need not touch the lowest of the five: the position starts on the key note at or below it)
                  lo = least - ((((least - key) % 12) + 12) % 12),
                  set = [0, 2, mode === 'min' ? 3 : 4, 5, 7];
                expect(least - lo).toBeLessThanOrEqual(4);
                ns.forEach(n => {
                  const i = set.indexOf((n.m as number) - lo);
                  expect(i).toBeGreaterThanOrEqual(0);
                  expect(n.fg).toBe(hand === 'R' ? i + 1 : 5 - i);
                });
                expect(ns.length).toBe(16);
                if (id === 'indep') expect(new Set(ns.map(n => n.fg)).size).toBeGreaterThanOrEqual(3);
              });
            })
        )
      )
    );
    // hands together play the same notes an octave apart
    mk('indep', K, 'LR').b.events.forEach(ev => expect((ev.n[1].m as number) - (ev.n[0].m as number)).toBe(12));
  });
  it('the independence patterns are five different ones, each using three fingers or more', () => {
    const pats = EX.varsOf(EX.defOf('indep') as EX.ExDef, K)[0].items.map(([pat]) =>
      notesOf(mk('indep', K, 'R', { v: { pat } }).b)
        .map(n => n.fg)
        .join('')
    );
    expect(new Set(pats).size).toBe(5);
    pats.forEach(p => expect(new Set(p.split('')).size).toBeGreaterThanOrEqual(3));
  });
  it('the thumb drill is built round a real crossing of the scale', () => {
    [false, true].forEach(minor =>
      Array.from({ length: 12 }, (_, key) =>
        (['R', 'L'] as const).forEach(hand =>
          (['1', '2'] as const).forEach(which => {
            const ns = notesOf(mk('kthumb', K, hand, { v: { mode: minor ? 'min' : 'maj', which }, key }).b),
              f = ns.slice(0, 4).map(n => n.fg as number);
            expect(ns.length).toBe(12);
            // four notes going up with the crossing between the second and third
            expect(ns.slice(0, 4).every((n, i) => !i || (n.m as number) > (ns[i - 1].m as number))).toBe(true);
            if (hand === 'R') expect(f[2] === 1 && f[1] >= 3).toBe(true);
            else expect(f[1] === 1 && f[2] >= 3).toBe(true);
            ns.forEach(n => {
              if (n.fg === 1) expect(BLACK).not.toContain((n.m as number) % 12);
            });
          })
        )
      )
    );
  });
  it('contrary motion: the right hand goes up the scale while the left goes down it, with the standard fingers', () => {
    const { b } = mk('contra', K, 'LR', { key: 0 }),
      L = notesOf(b).filter(n => n.hand === 'L'),
      R = notesOf(b).filter(n => n.hand === 'R');
    expect(R.slice(0, 8).map(n => n.m)).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    expect(L.slice(0, 8).map(n => n.m)).toEqual([48, 47, 45, 43, 41, 40, 38, 36]);
    // in C the two hands use the same finger on every note
    expect(L.map(n => n.fg)).toEqual(R.map(n => n.fg));
    expect(R.slice(0, 8).map(n => n.fg)).toEqual([1, 2, 3, 1, 2, 3, 4, 5]);
    expect(L[14].m).toBe(48);
    Array.from({ length: 12 }, (_, key) => sound(mk('contra', K, 'LR', { key, v: { mode: 'min' } }).b, mk('contra', K, 'LR', { key }).c));
  });
  it('broken chords use each inversion with its fingers; arpeggios pass the thumb, on white keys', () => {
    const bc = notesOf(mk('broken', K, 'R', { key: 0 }).b);
    expect(bc.map(n => n.m)).toEqual([48, 52, 55, 52, 52, 55, 60, 55, 55, 60, 64, 60, 60, 64, 67, 64]);
    expect(bc.map(n => n.fg).join('')).toBe('1353' + '1252' + '1353' + '1353');
    expect(
      notesOf(mk('broken', K, 'L', { key: 0 }).b)
        .map(n => n.fg)
        .join('')
    ).toBe('5313' + '5313' + '5212' + '5313');
    const arp = (key: number, qual: string, hand: 'R' | 'L') => notesOf(mk('broken', K, hand, { v: { shape: 'arp', qual }, key }).b);
    expect(
      arp(0, 'maj', 'R')
        .slice(0, 7)
        .map(n => n.m)
    ).toEqual([48, 52, 55, 60, 64, 67, 72]);
    expect(
      arp(0, 'maj', 'R')
        .slice(0, 7)
        .map(n => n.fg)
        .join('')
    ).toBe('1231235');
    const lh = (key: number, qual: string) =>
      arp(key, qual, 'L')
        .slice(0, 7)
        .map(n => n.fg)
        .join('');
    // C, F and G major and every minor take the fourth finger; D, A, E and B major the third
    [0, 5, 7].forEach(k => expect(lh(k, 'maj')).toBe('5421421'));
    [2, 9, 4, 11].forEach(k => expect(lh(k, 'maj')).toBe('5321321'));
    [0, 2, 4, 5, 7, 9, 11].forEach(k => expect(lh(k, 'min')).toBe('5421421'));
    // arpeggios are offered on white keys only, and their thumbs stay on white keys
    const c = mk('broken', K, 'R', { v: { shape: 'arp' }, key: 1 });
    expect(EX.keysOf(c.def, c.c)).toEqual([0, 2, 4, 5, 7, 9, 11]);
    [0, 2, 4, 5, 7, 9, 11].forEach(k =>
      ['maj', 'min'].forEach(q =>
        (['R', 'L'] as const).forEach(h =>
          arp(k, q, h).forEach(n => {
            if (n.fg === 1) expect(BLACK).not.toContain((n.m as number) % 12);
          })
        )
      )
    );
  });
  it('held notes: the held fingers are down, and only the others play', () => {
    ['15', '3', '12', '45'].forEach(hold =>
      (['R', 'L'] as const).forEach(hand => {
        const { b } = mk('held', K, hand, { v: { hold } });
        expect(b.holds.map(h => h.fg)).toEqual(hold.split('').map(Number));
        expect(b.holds.every(h => h.sound)).toBe(true);
        const free = new Set(notesOf(b).map(n => n.fg));
        hold.split('').forEach(f => expect(free.has(+f)).toBe(false));
        expect(free.size).toBe(5 - hold.length);
        // five fingers on five notes: no key has two fingers
        const all = notesOf(b)
          .map(n => [n.fg, n.m])
          .concat(b.holds.map(h => [h.fg, h.m]));
        expect(new Set(all.map(x => x[1])).size).toBe(5);
        all.forEach(([fg, m]) =>
          expect((m as number) - Math.min(...all.map(x => x[1] as number))).toBe(
            [0, 2, 4, 5, 7][hand === 'R' ? (fg as number) - 1 : 5 - (fg as number)]
          )
        );
      })
    );
  });
  it('trills use the two fingers of the pair, and the span drill reaches from the thumb to the fifth finger', () => {
    ['12', '23', '34', '45', '13', '24', '35'].forEach(pair =>
      (['R', 'L'] as const).forEach(hand => {
        const ns = notesOf(mk('ktrill', K, hand, { v: { pair } }).b);
        expect(ns.length).toBe(8);
        expect(new Set(ns.map(n => n.fg))).toEqual(new Set(pair.split('').map(Number)));
        ns.forEach((n, i) => i && expect(n.m).not.toBe(ns[i - 1].m));
        expect(ns[0].m as number).toBeLessThan(ns[1].m as number);
      })
    );
    const sp = notesOf(mk('span', K, 'R', { key: 0 }).b);
    expect([...new Set(sp.map(n => n.m))]).toEqual([60, 67, 69, 71, 72]);
    sp.forEach(n => expect(n.fg).toBe(n.m === 60 ? 1 : 5));
    expect(Math.max(...notesOf(mk('span', K, 'L', { v: { size: '6' }, key: 0 }).b).map(n => n.m as number))).toBe(57);
    expect((EX.defOf('span') as EX.ExDef).care).toMatch(/^Stop if it hurts/);
  });
  it('left-hand bass patterns go I, IV, V, I in the key', () => {
    const r5 = mk('lbass', K, 'L', { key: 0 }).b;
    expect(r5.events.map(ev => ev.n[0].m)).toEqual([36, 43, 48, 43, 41, 48, 53, 48, 43, 50, 55, 50, 36, 43, 48, 43]);
    expect(r5.events.map(ev => ev.n[0].fg).join('')).toBe('5212521252125212');
    const alb = mk('lbass', K, 'L', { v: { pat: 'alb' }, key: 0 }).b,
      pcs = (from: number) => new Set(alb.events.filter(ev => ev.t >= from && ev.t < from + 8).map(ev => (ev.n[0].m as number) % 12));
    expect([pcs(0), pcs(8), pcs(16), pcs(24)]).toEqual([new Set([0, 4, 7]), new Set([5, 9, 0]), new Set([7, 11, 2]), new Set([0, 4, 7])]);
    // the hand hardly moves between the chords
    const all = alb.events.map(ev => ev.n[0].m as number);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThanOrEqual(10);
    const st = mk('lbass', K, 'L', { v: { pat: 'stride' }, key: 0 }).b;
    expect(st.events.map(ev => ev.n.length)).toEqual([1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3, 1, 3]);
    expect(st.events[0].n[0].m).toBe(36);
    expect(st.events[1].n.map(n => n.m)).toEqual([48, 52, 55]);
    expect(st.events[1].n.map(n => n.fg)).toEqual([5, 3, 1]);
    // the leap is always down to the bass note and up to the chord
    st.events.forEach((ev, i) => {
      if (ev.n.length === 1) expect(ev.n[0].m as number).toBeLessThan(Math.min(...st.events[i + 1].n.map(n => n.m as number)));
    });
  });
});

describe('the drums', () => {
  const D = env('drums');
  const dr = (id: string, v: Record<string, string> = {}, hand: EX.ExHand = 'r') =>
    mk(id, D, EX.roleOf('drums', hand, false), { v }, hand).b;
  const hands = (b: EX.ExBuilt) =>
    b.events
      .map(ev => ev.n.filter(n => n.hand !== 'F'))
      .filter(n => n.length)
      .map(n => n[0].hand)
      .join('');
  it('writes the stickings as they are named', () => {
    expect(hands(dr('singles'))).toBe('RLRLRLRLRLRLRLRL');
    expect(hands(dr('singles', { grid: '3' }))).toBe('RLRLRLRLRLRL');
    expect(hands(dr('doubles'))).toBe('RRLLRRLLRRLLRRLL');
    expect(hands(dr('ones'))).toBe('RRRRRRRRLLLLLLLL');
    expect(hands(dr('para'))).toBe('RLRRLRLLRLRRLRLL');
    expect(hands(dr('para', { inv: '1' }))).toBe('RLLRLRRLRLLRLRRL');
    expect(hands(dr('para', { inv: '2' }))).toBe('RRLRLLRLRRLRLLRL');
    expect(hands(dr('para', { inv: '3' }))).toBe('RLRLLRLRRLRLLRLR');
    expect(hands(dr('dpara'))).toBe('RLRLRRLRLRLL');
    expect(hands(dr('dpara', { kind: 'pd' }))).toBe('RLRRLLRLRRLL');
    expect(hands(dr('roll5'))).toBe('RRLLRLLRRL');
    expect(hands(dr('switch', {}, 'b'))).toBe('RLRLRLRLRLRLRLRR' + 'LRLRLRLRLRLRLRLL');
  });
  it('fills whole bars, and single strokes alternate', () => {
    EX.LIBRARY.filter(d => d.insts.includes('drums')).forEach(def =>
      combos(def, D).forEach(v => {
        const b = dr(def.id, v, def.roles.includes('limbs') ? 'b' : 'r');
        expect(b.len % (b.spb * 4)).toBe(0);
        expect(b.events.every(ev => ev.t < b.len)).toBe(true);
      })
    );
    ['singles', 'accent', 'conga'].forEach(id =>
      combos(EX.defOf(id) as EX.ExDef, D).forEach(v => {
        const h = hands(dr(id, v));
        h.split('').forEach((x, i) => i && expect(x).not.toBe(h[i - 1]));
        expect(h.length).toBe(id === 'singles' && v.grid === '3' ? 12 : 16);
      })
    );
    // each paradiddle is eight notes, and its second half is the first with the hands changed over
    ['0', '1', '2', '3'].forEach(inv => {
      const h = hands(dr('para', { inv })).slice(0, 8),
        swap = (s: string) => s.replace(/[RL]/g, x => (x === 'R' ? 'L' : 'R'));
      expect(h.slice(4)).toBe(swap(h.slice(0, 4)));
      expect(h.match(/RR|LL/g)!.length).toBeGreaterThanOrEqual(1);
    });
    expect(new Set(['0', '1', '2', '3'].map(inv => hands(dr('para', { inv })))).size).toBe(4);
  });
  it('the left hand leads when Left is chosen: every stroke changes hand', () => {
    const swap = (s: string) => s.replace(/[RL]/g, x => (x === 'R' ? 'L' : 'R'));
    EX.listFor('drums', 'lead').forEach(def =>
      combos(def, D).forEach(v => {
        expect(hands(dr(def.id, v, 'l'))).toBe(swap(hands(dr(def.id, v, 'r'))));
        expect(hands(dr(def.id, v, 'l'))[0]).toBe('L');
      })
    );
  });
  it('moves the accent through the four sixteenths', () => {
    const acc = (on: string) =>
      dr('accent', { on })
        .events.filter(ev => ev.n[0].acc)
        .map(ev => ev.t);
    expect(acc('1')).toEqual([0, 4, 8, 12]);
    expect(acc('2')).toEqual([1, 5, 9, 13]);
    expect(acc('3')).toEqual([2, 6, 10, 14]);
    expect(acc('4')).toEqual([3, 7, 11, 15]);
    expect(acc('move')).toEqual([0, 5, 10, 15]);
    expect(
      dr('para')
        .events.filter(ev => ev.n[0].acc)
        .map(ev => ev.t)
    ).toEqual([0, 4, 8, 12]);
  });
  it('flams have one grace note and drags two, from the other hand', () => {
    const g = (id: string, kind: string) => dr(id, { kind }).events.map(ev => (ev.n[0].grace || 0) + (ev.n[0].hand as string));
    expect(g('flam', 'flam')).toEqual(['1R', '1L', '1R', '1L']);
    expect(g('flam', 'tap').slice(0, 4)).toEqual(['1R', '0R', '1L', '0L']);
    expect(g('flam', 'acc').slice(0, 6)).toEqual(['1R', '0L', '0R', '1L', '0R', '0L']);
    expect(g('drag', 'drag')).toEqual(['2R', '2L', '2R', '2L']);
    expect(g('drag', 'tap').slice(0, 4)).toEqual(['2R', '0L', '2L', '0R']);
    // the grid writes the grace notes as small letters for the other hand
    const S = state({ ex: { ...clone(EX.EX_DEF), drums: true, hand: 'r', pick: { 'drums:r': 'drag' } } });
    const cols = EXV.gridOf(EXV.shown(S), -1)[0].cols;
    expect([cols[0].grace, cols[0].hand, cols[2].grace, cols[2].hand]).toEqual(['ll', 'R', 'rr', 'L']);
  });
  it('keeps the feet steady under the hands', () => {
    const feet = (b: EX.ExBuilt, drum: string) => b.events.filter(ev => ev.n.some(n => n.hand === 'F' && n.drum === drum)).map(ev => ev.t);
    ['s', 'd', 'p'].forEach(h => {
      const a = dr('feet', { hands: h }, 'b');
      expect(feet(a, 'kick')).toEqual([0, 8]);
      expect(feet(a, 'chh')).toEqual([4, 12]);
      expect(hands(a).length).toBe(16);
      expect(feet(dr('feet', { hands: h, feet: 'k4' }, 'b'), 'kick')).toEqual([0, 4, 8, 12]);
    });
    expect(hands(dr('feet', { hands: 'p' }, 'b'))).toBe('RLRRLRLLRLRRLRLL');
    // the steady pattern: the leading hand on the hat every eighth, the other on the snare on 2 and 4, whatever the kick does
    ['a', 'b', 'c', 'd'].forEach(kick => {
      const o = dr('ostinato', { kick }, 'b');
      expect(o.events.map(ev => ev.n.filter(n => n.hand === 'R' && n.drum === 'chh').length)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
      expect(o.events.filter(ev => ev.n.some(n => n.hand === 'L' && n.drum === 'snare')).map(ev => ev.t)).toEqual([2, 6]);
      expect(feet(o, 'kick')[0]).toBe(0);
    });
    expect(new Set(['a', 'b', 'c', 'd'].map(kick => feet(dr('ostinato', { kick }, 'b'), 'kick').join())).size).toBe(4);
    expect(feet(dr('switch', {}, 'b'), 'kick')).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
  });
  it('congas use the two conga sounds', () => {
    expect(new Set(notesOf(dr('conga')).map(n => n.drum))).toEqual(new Set(['congah']));
    expect(new Set(notesOf(dr('conga', { kind: 'two' })).map(n => n.drum))).toEqual(new Set(['congah', 'congal']));
  });
});

describe('the hand switch', () => {
  it('means fretting and picking on a neck, and changes over on a left-handed one', () => {
    expect((['l', 'r', 'b'] as const).map(h => EX.roleOf('guitar', h, false))).toEqual(['fret', 'pick', 'both']);
    expect((['l', 'r', 'b'] as const).map(h => EX.roleOf('bass', h, true))).toEqual(['pick', 'fret', 'both']);
    expect(EX.handLabels('guitar', false)).toEqual({ l: 'Left (fretting)', r: 'Right (picking)', b: 'Both' });
    expect(EX.handLabels('bass', true)).toEqual({ l: 'Left (picking)', r: 'Right (fretting)', b: 'Both' });
  });
  it('means the hands themselves on the keys, and the leading hand on the drums', () => {
    expect((['l', 'r', 'b'] as const).map(h => EX.roleOf('keys', h, true))).toEqual(['L', 'R', 'LR']);
    expect((['l', 'r', 'b'] as const).map(h => EX.roleOf('drums', h, false))).toEqual(['lead', 'lead', 'limbs']);
    expect(EX.handLabels('keys', false).b).toBe('Both');
    expect(EX.handLabels('drums', false).l).toBe('Left leads');
  });
  it('an exercise that is not offered for the hand gives way to the first that is', () => {
    expect(EX.pickDef('guitar', 'pick', 'chrom').id).toBe('arp');
    expect(EX.pickDef('guitar', 'fret', 'slur').id).toBe('slur');
    expect(EX.pickDef('keys', 'LR', 'nope').id).toBe('five');
  });
});

describe('speeding up', () => {
  it('raises the tempo by the step after every so many times through, up to the ceiling', () => {
    const up = { by: 4, every: 2, top: 80 };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 40].map(r => EX.tempoAt(60, up, r))).toEqual([
      60, 60, 64, 64, 68, 68, 72, 72, 76, 76, 80, 80, 80
    ]);
    expect([0, 1, 2, 3].map(r => EX.tempoAt(100, { by: 10, every: 1, top: 125 }, r))).toEqual([100, 110, 120, 125]);
  });
  it('stays at the base without a speed-up, and when the base is already past the ceiling', () => {
    expect(EX.tempoAt(90, null, 12)).toBe(90);
    expect(EX.tempoAt(130, { by: 5, every: 1, top: 120 }, 6)).toBe(130);
    expect(EX.tempoAt(90, { by: 0, every: 1, top: 120 }, 6)).toBe(90);
    expect(EX.tempoAt(90, { by: 5, every: 0, top: 120 }, 6)).toBe(90);
    expect(EX.tempoAt(90, { by: 5, every: 2, top: 120 }, -3)).toBe(90);
  });
});

describe('what was saved', () => {
  const good: EX.ExState = {
    drums: true,
    hand: 'b',
    pick: { 'guitar:l': 'perm', 'keys:b': 'scale', 'drums:r': 'para' },
    opt: {
      'guitar:perm': { v: { perm: '2143' }, pos: 7, bpm: 84 },
      'keys:scale': { v: { mode: 'min', oct: '2' }, key: 9 },
      'bass:trill': { v: {}, str: 2 }
    },
    loop: false,
    up: true,
    by: 5,
    every: 4,
    top: 132,
    log: { 'guitar:perm': { best: 96, day: '2026-12-22' }, 'drums:para': { best: 0, day: '2026-12-01' } }
  };
  it('comes back whole when it is sound', () => {
    expect(EX.cleanEx(JSON.parse(JSON.stringify(good)))).toEqual(good);
    expect(loadState({ ex: JSON.parse(JSON.stringify(good)) }).ex).toEqual(good);
  });
  it('starts from the defaults when there is none, or it is not a set of choices at all', () => {
    [undefined, null, 7, 'x', [], [1, 2]].forEach(x => expect(EX.cleanEx(x)).toEqual(EX.EX_DEF));
    expect(loadState({}).ex).toEqual(EX.EX_DEF);
    expect(loadState({ ex: 'broken' }).ex).toEqual(EX.EX_DEF);
    expect(clone(DEF).ex).toEqual(EX.EX_DEF);
  });
  it('drops whatever is damaged and keeps the rest', () => {
    const c = EX.cleanEx({
      drums: 'yes',
      hand: 'x',
      loop: 1,
      up: 'true',
      by: 3,
      every: 0,
      top: 9999,
      pick: {
        'guitar:l': 'nope',
        'banjo:l': 'chrom',
        'guitar:q': 'chrom',
        'keys:l': 'chrom',
        'bass:r': 'im',
        __proto__: 'x',
        'drums:b': 7
      },
      opt: {
        'guitar:chrom': { v: { route: 'climb', 'bad key': 'x', perm: 'DROP TABLE', n: 5 }, pos: 3.5, str: -1, key: 40, bpm: 9000 },
        'guitar:perm': { v: 'x', pos: 12, bpm: 100 },
        'guitar:nope': { v: {}, pos: 3 },
        'keys:chrom': { v: {}, pos: 3 },
        'banjo:chrom': { v: {} },
        'guitar:chrom:x': { v: {} },
        'bass:im': null,
        'bass:oct': [1, 2]
      },
      log: {
        'guitar:chrom': { best: 88, day: '2026-12-22' },
        'guitar:perm': { best: 'fast', day: 'yesterday' },
        'guitar:slur': { best: 5000, day: '2026-01-02' },
        'guitar:trill': { best: 70, day: 20261222 },
        'bass:nope': { best: 80, day: '2026-12-22' },
        'keys:five': 'done'
      }
    });
    expect([c.drums, c.hand, c.loop, c.up, c.by, c.every, c.top]).toEqual([false, 'l', true, false, 4, 2, 120]);
    expect(c.pick).toEqual({ 'bass:r': 'im' });
    expect(c.opt).toEqual({ 'guitar:chrom': { v: { route: 'climb' } }, 'guitar:perm': { v: {}, pos: 12, bpm: 100 } });
    expect(c.log).toEqual({ 'guitar:chrom': { best: 88, day: '2026-12-22' }, 'guitar:trill': { best: 70, day: '' } });
  });
  it('a choice that no longer fits the instrument is settled when the exercise is written, not when it is loaded', () => {
    // a start position saved on a long neck, read on a short one
    const S = state({ frets: 12, ex: { ...clone(EX.EX_DEF), opt: { 'guitar:chrom': { v: { route: 'nope' }, pos: 21, str: 9, key: 4 } } } });
    const x = EXV.shown(S);
    expect([x.c.pos, x.c.v.route]).toEqual([9, 'box']);
    sound(x.built, x.c);
  });
  it('a day is kept as year, month and day', () => {
    expect(EX.dayOf(new Date(2026, 11, 22, 23, 59).getTime())).toBe('2026-12-22');
    expect(EX.dayOf(new Date(2027, 0, 3, 0, 1).getTime())).toBe('2027-01-03');
  });
  it('Exercises is a page with an address', () => {
    expect(VIEWS).toContain('exercises');
    expect(loadState({ view: 'exercises' }).view).toBe('exercises');
  });
});

/* ---------------- the page ---------------- */
function state(over: Partial<AppState> = {}): AppState {
  return Object.assign(clone(DEF), { view: 'exercises' }, over);
}
const idle: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
const at = (step: number, rep = 0, bpm = 60): NowPlaying => ({ ...idle, playing: 'ex', ex: { step, rep, bpm, count: 0 } });
/** Every exercise as the page would show it: each instrument, each setting of the hand switch, each exercise. */
function everyPage(f: (S: AppState, x: EXV.ExShown) => void): number {
  let n = 0;
  (['guitar', 'bass', 'keys', 'drums'] as const).forEach(inst =>
    (['l', 'r', 'b'] as const).forEach(hand => {
      const role = EX.roleOf(inst, hand, false);
      EX.listFor(inst, role).forEach(def => {
        const S = state({
          inst: inst === 'drums' ? 'guitar' : inst,
          ex: { ...clone(EX.EX_DEF), drums: inst === 'drums', hand, pick: { [inst + ':' + hand]: def.id } }
        });
        const x = EXV.shown(S);
        expect([x.env.inst, x.def.id]).toEqual([inst, def.id]);
        f(S, x);
        n++;
      });
    })
  );
  return n;
}

describe('the page shows the exercise chosen', () => {
  it('the instrument, the notation, the labels and what is played agree, note for note', () => {
    const n = everyPage((S, x) => {
      const b = x.built,
        inst = x.env.inst,
        play = EXV.playOf(S);
      expect([play.spb, play.len, play.part, play.bpm]).toEqual([b.spb, b.len, inst, x.def.bpm]);
      // what is played: every note of every event, on its step and nowhere else
      const wantSounds = b.events.map(ev => ev.n.map(q => (q.drum ? q.drum : q.m)).sort());
      expect(
        b.events.map(ev =>
          play.steps[ev.t]
            .filter(s => s.len !== b.len || !b.holds.length)
            .map(s => (s.drum ? s.drum : s.m))
            .sort()
        )
      ).toEqual(wantSounds);
      expect(play.steps.reduce((a, s) => a + s.length, 0)).toBe(notesOf(b).length + b.holds.filter(h => h.sound).length);
      b.events.forEach((ev, i) => {
        const now = at(ev.t),
          v = STG.stage(S, now);
        if (inst === 'drums') {
          expect(v.inst).toBe('none');
          // the sticking line: the hands and feet of this step, and it is the step lit
          const cols = EXV.gridOf(x, ev.t).flatMap(l => l.cols),
            col = cols[ev.t];
          expect(cols.length).toBe(b.len);
          expect(cols.filter(c => c.now).length).toBe(1);
          expect(col.now).toBe(true);
          expect(col.hand).toBe(
            ev.n
              .filter(q => q.hand !== 'F')
              .map(q => q.hand)
              .join('+')
          );
          expect(col.acc).toBe(!!ev.n.filter(q => q.hand !== 'F')[0]?.acc);
          expect(col.kick).toBe(ev.n.some(q => q.drum === 'kick'));
          return;
        }
        expect(v.inst).toBe(inst === 'keys' ? 'keys' : 'neck');
        // the instrument: the dots lit are exactly this event's places, each showing the finger in use
        const lit = [...v.dots.entries()].filter(([, d]) => d.now);
        expect(lit.map(([k]) => String(k)).sort()).toEqual(
          [...new Set(ev.n.map(q => (inst === 'keys' ? String(q.m) : q.s + ':' + q.f)))].sort()
        );
        ev.n.forEach(q => {
          const d = v.dots.get(inst === 'keys' ? (q.m as number) : q.s + ':' + q.f);
          expect(d && d.st).toBe('on');
          if (q.fg) expect((d as { lab: string }).lab.startsWith(String(q.fg))).toBe(true);
          else expect((d as { lab: string }).lab).toMatch(/^[pimao]/);
        });
        // the label under the note names the same finger and the same stroke
        const lab = EXV.labelOf(x, ev);
        if (ev.n.length === 1) {
          const q = ev.n[0];
          if (q.fg) expect(lab).toContain(String(q.fg));
          if (q.rh) expect(lab).toContain(q.rh);
          if (q.tech === 'H' || q.tech === 'P' || q.tech === 'x') expect(lab).toContain(q.tech);
        }
        if (i > 3 && i < b.events.length - 2) return;
        // the staff: one head for every note, at the pitch played (written an octave up on guitar and bass), this event lit
        const sc = EXV.scoreOf(x, i, 900) as N.Score;
        expect(sc.placed.length).toBe(notesOf(b).length);
        expect(sc.prims.some(p => 'c' in p && p.c === 'hl')).toBe(true);
      });
      if (inst !== 'drums') {
        const sc = EXV.scoreOf(x, -1, 900) as N.Score,
          K = EX.ctlOf(x.def, x.c).includes('key')
            ? N.keyOf(EX.keyNameOf(x.def, x.c), x.def.minor && x.def.minor(x.c) ? 'harmmin' : 'major')
            : N.keyOf('C', 'major');
        const heads = b.events.flatMap((ev, i) => ev.n.map(q => ({ i, m: q.m as number })));
        expect(sc.prims.some(p => 'c' in p && p.c === 'hl')).toBe(false);
        // (the drawing numbers its events through the rests too, so the heads are matched in order)
        const drawn = sc.placed.map(p => p.pos + ':' + p.clef).sort(),
          want = heads
            .map(h => {
              const p = N.spellIn(h.m + N.writtenShift(inst), K),
                clef = inst === 'guitar' ? 'treble' : inst === 'bass' ? 'bass' : N.grandClef(N.midiOf(p));
              return N.staffPos(p, clef) + ':' + clef;
            })
            .sort();
        expect(drawn).toEqual(want);
        // the tab: a number for every fretted or open note
        if (inst !== 'keys') {
          const frets = notesOf(b)
            .map(q => String(q.f))
            .sort();
          const texts = sc.prims.filter(p => p.t === 'text' && p.c === '' && /^\d+$/.test(p.s)).map(p => (p as N.TextPrim).s);
          frets.forEach(f => expect(texts).toContain(f));
          expect(texts.length).toBeGreaterThanOrEqual(frets.length);
        }
        // a narrow screen gets the same notes
        expect((EXV.scoreOf(x, -1, 372) as N.Score).placed.length).toBe(heads.length);
        expect((EXV.scoreOf(x, -1, 372) as N.Score).w).toBeLessThanOrEqual(372);
      }
    });
    expect(n).toBe(EX.LIBRARY.reduce((a, d) => a + d.insts.length * d.roles.length, 0) + EX.listFor('drums', 'lead').length);
  });
  it('titles it, says what it trains and how to practise it, and offers its variations', () => {
    everyPage((S, x) => {
      const v = STG.stage(S, idle),
        t = EXV.top(S, idle, 900, '2026-12-22'),
        r = CH.roots(S, ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [] }));
      expect([v.head.title, v.head.sub, v.head.kind]).toEqual([x.def.name, x.def.trains, x.def.style || '']);
      expect(t.how).toEqual(x.def.how);
      expect(t.care).toBe(x.def.care || '');
      expect(t.vars.map(q => q.id)).toEqual(EX.varsOf(x.def, x.env).map(q => q.id));
      t.vars.forEach(q => {
        expect(q.items.filter(i => i.on).length).toBe(1);
        expect(q.chips).toBe(q.items.length <= 7);
      });
      expect(!!t.grid).toBe(x.env.inst === 'drums');
      expect(!!t.score).toBe(x.env.inst !== 'drums');
      expect(t.legend.length).toBeGreaterThan(10);
      expect(t.rhythm).toMatch(/to a click\.$/);
      // the transport: Play, tempo, Loop, Speed up
      expect(v.acts.slice(0, 4).map(a => [a.t, 'action' in a ? a.action : ''])).toEqual([
        ['btn', 'explay'],
        ['range', 'extempo'],
        ['chip', 'exloop'],
        ['chip', 'exup']
      ]);
      // the row above: the hand, the instrument, the exercises for this hand grouped, and what it can move to
      expect(r.modes && r.modes.items.map(i => i.value)).toEqual(['l', 'r', 'b']);
      expect(r.modes && r.modes.items.filter(i => i.on).map(i => i.value)).toEqual([S.ex.hand]);
      expect(r.selects.slice(0, 2).map(s => [s.id, s.value])).toEqual([
        ['exinst', x.env.inst],
        ['expick', x.def.id]
      ]);
      const offered = (r.selects[1].options as { label: string; items: [string, string][] }[]).flatMap(g => g.items.map(i => i[0]));
      expect(offered).toEqual(EX.listFor(x.env.inst, x.role).map(d => d.id));
      expect(r.selects.slice(2).map(s => s.id)).toEqual(EX.ctlOf(x.def, x.c).map(c => ({ pos: 'expos', str: 'exstr', key: 'exkey' })[c]));
      r.selects.slice(2).forEach(s => expect((s.options as [string, string][]).map(o => o[0])).toContain(s.value));
    });
  });
  it('names the hands for the instrument, and for a left-handed neck', () => {
    const labels = (S: AppState) => (EXV.roots(S).modes as { items: { label: string }[] }).items.map(i => i.label);
    expect(labels(state())).toEqual(['Left (fretting)', 'Right (picking)', 'Both']);
    expect(labels(state({ lefty: true }))).toEqual(['Left (picking)', 'Right (fretting)', 'Both']);
    expect(labels(state({ inst: 'keys', lefty: true }))).toEqual(['Left', 'Right', 'Both']);
    // left-handed: Left shows the picking hand's exercises
    expect(EXV.shown(state({ lefty: true })).def.id).toBe('arp');
    expect(EXV.shown(state({ lefty: true, ex: { ...clone(EX.EX_DEF), hand: 'r' } })).def.id).toBe('chrom');
  });
  it('names strings, frets and keys in its dropdowns', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'trill' } } }),
      r = EXV.roots(S),
      str = r.selects.find(s => s.id === 'exstr') as { options: [string, string][] };
    expect(str.options.map(o => o[1])).toEqual(['1 · E', '2 · B', '3 · G', '4 · D', '5 · A', '6 · E']);
    expect((r.selects.find(s => s.id === 'expos') as { options: [string, string][] }).options[0]).toEqual(['1', 'Fret 1']);
    const K = state({
      inst: 'keys',
      ex: { ...clone(EX.EX_DEF), hand: 'r', pick: { 'keys:r': 'scale' }, opt: { 'keys:scale': { v: { mode: 'min' } } } }
    });
    const keys = (EXV.roots(K).selects.find(s => s.id === 'exkey') as { options: [string, string][] }).options.map(o => o[1]);
    expect(keys.slice(0, 4)).toEqual(['C minor', 'C♯ minor', 'D minor', 'E♭ minor']);
  });
  it('writes a scale in its own key, with the names the key gives its notes', () => {
    // E flat major on the keys: three flats, and no sign in front of any note
    const S = state({
      inst: 'keys',
      ex: { ...clone(EX.EX_DEF), hand: 'r', pick: { 'keys:r': 'scale' }, opt: { 'keys:scale': { v: {}, key: 3 } } }
    });
    const sc = EXV.scoreOf(EXV.shown(S), -1, 900) as N.Score;
    expect(sc.placed.every(p => p.acc === undefined)).toBe(true);
    // A harmonic minor: only the raised seventh carries a sign
    const M = state({
      inst: 'keys',
      ex: { ...clone(EX.EX_DEF), hand: 'r', pick: { 'keys:r': 'scale' }, opt: { 'keys:scale': { v: { mode: 'min' }, key: 9 } } }
    });
    const ms = EXV.scoreOf(EXV.shown(M), -1, 900) as N.Score;
    expect(ms.placed.filter(p => p.acc === 1).length).toBe(2);
    expect(ms.placed.filter(p => p.acc !== undefined && p.acc !== 1).length).toBe(0);
  });
  it('a place played by more than one finger shows the first, and the one in use while it sounds', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'stretch' }, opt: { 'guitar:stretch': { v: {}, pos: 9, str: 3 } } } });
    // fret 9 is the first finger's in the first position and the fourth's four positions lower
    expect((STG.stage(S, idle).dots.get('3:9') as { lab: string }).lab).toBe('1');
    const x = EXV.shown(S),
      i = x.built.events.findIndex(ev => ev.n[0].f === 9 && ev.n[0].fg === 4);
    expect((STG.stage(S, at(x.built.events[i].t)).dots.get('3:9') as { lab: string; now: boolean }).lab).toBe('4');
    expect((STG.stage(S, at(x.built.events[i].t)).dots.get('3:9') as { now: boolean }).now).toBe(true);
  });
  it('rings the fingers that are held, and shows the picking fingers on a fingerstyle pattern', () => {
    const F = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'fixed' } } }),
      fx = EXV.shown(F);
    fx.built.holds.forEach(h => expect((STG.stage(F, idle).dots.get(h.s + ':' + h.f) as { ring?: boolean; lab: string }).ring).toBe(true));
    const A = state({ ex: { ...clone(EX.EX_DEF), hand: 'r', opt: { 'guitar:arp': { v: { over: 'am' } } } } }),
      d = STG.stage(A, idle).dots;
    expect([d.get('1:0'), d.get('3:2'), d.get('4:1'), d.get('5:0')].map(q => (q as { lab: string }).lab)).toEqual(['p', '3i', '1m', 'a']);
    // the D string is held but not plucked: its finger is there, ringed
    expect([(d.get('2:2') as { lab: string }).lab, (d.get('2:2') as { ring?: boolean }).ring]).toEqual(['2', true]);
  });
  it('keeps a note about each exercise and says what is sounding', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), log: { 'guitar:chrom': { best: 92, day: '2026-12-20' } } } });
    expect(EXV.top(S, idle, 900, '2026-12-22').done).toEqual({ on: false, text: 'Best tempo marked: 92 bpm · last done 20 Dec 2026' });
    expect(EXV.top(S, idle, 900, '2026-12-20').done).toEqual({ on: true, text: 'Best tempo marked: 92 bpm · last done today' });
    expect(EXV.top(state(), idle, 900, '2026-12-22').done).toEqual({ on: false, text: '' });
    expect(EXV.top(S, { ...idle, playing: 'ex', ex: { step: -1, rep: 0, bpm: 60, count: 3 } }, 900, 'x').status).toBe('Count in: 3');
    expect(EXV.top(S, at(4, 2, 60), 900, 'x').status).toBe('60 bpm · time 3 through');
    const U = state({ ex: { ...clone(EX.EX_DEF), up: true, by: 5, every: 2, top: 70 } });
    expect(EXV.top(U, idle, 900, 'x').status).toBe('Starts at 60 bpm and adds 5 every 2 times through, up to 70.');
    expect(EXV.top(U, at(0, 4, 70), 900, 'x').status).toBe('70 bpm · time 5 through · at the ceiling');
    U.ex.top = 60;
    expect(EXV.top(U, idle, 900, 'x').status).toMatch(/will not speed up/);
    // the speed-up's three dropdowns stand in the transport while it is on
    expect(
      STG.stage(U, idle)
        .acts.slice(4)
        .map(a => ('action' in a ? a.action : ''))
    ).toEqual(['exby', 'exevery', 'extop']);
    expect(STG.stage(state(), idle).acts.length).toBe(4);
  });
});

/* ---------------- actions ---------------- */
function page(S: AppState) {
  const log: unknown[][] = [],
    now: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] },
    M = ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [] }),
    quiet = new Proxy({}, { get: () => () => undefined });
  const P = Object.assign(Object.create(quiet), {
    now,
    stopAll: () => {
      log.push(['stopAll']);
      now.playing = null;
      now.ex = null;
    },
    playEx: () => {
      log.push(['playEx']);
      now.playing = 'ex';
      now.ex = { step: 0, rep: 0, bpm: 60, count: 0 };
    }
  }) as Player;
  let clock = new Date(2026, 11, 22, 10).getTime();
  const X = ACTS.createActions(M, Object.assign(Object.create(quiet), { init: () => true, now: () => 0, soundDefaults }), P, {
    ...(quiet as ACTS.ActHost),
    toast: () => undefined,
    save: () => undefined,
    keep: () => undefined,
    go: v => {
      log.push(['go', v]);
    },
    later: () => undefined,
    clock: () => clock,
    rand: () => 'abcd',
    echo: quiet as ACTS.ActHost['echo']
  });
  return { M, S, now, log, run: (name: string, v = '') => X.ACT[name](v, { dataset: {} }), tomorrow: () => (clock += 24 * 3600 * 1000) };
}

describe('the controls', () => {
  it('the rail opens the page inside Reference', () => {
    const p = page(state({ view: 'chords' }));
    p.M.refOpen = false;
    p.run('nav', 'exercises');
    expect([p.S.view, p.M.refOpen]).toEqual(['exercises', true]);
    expect(p.log).toContainEqual(['go', 'exercises']);
    expect(CH.rig(p.S, p.M).lens).toBe('exercises');
  });
  it('the hand, the instrument and the exercise are chosen and kept apart for each instrument and hand', () => {
    const p = page(state());
    p.run('expick', 'slur');
    p.run('exhand', 'r');
    p.run('expick', 'sweep');
    p.run('exinst', 'keys');
    p.run('expick', 'scale');
    expect(p.S.inst).toBe('keys');
    expect(p.S.ex.pick).toEqual({ 'guitar:l': 'slur', 'guitar:r': 'sweep', 'keys:r': 'scale' });
    p.run('exinst', 'guitar');
    expect(EXV.shown(p.S).def.id).toBe('sweep');
    p.run('exhand', 'l');
    expect(EXV.shown(p.S).def.id).toBe('slur');
    // an exercise of another hand or instrument, or none at all, is not taken
    p.run('expick', 'sweep');
    p.run('expick', 'scale');
    p.run('expick', '');
    p.run('exhand', 'x');
    p.run('exinst', 'banjo');
    expect([EXV.shown(p.S).def.id, p.S.ex.hand, p.S.inst]).toEqual(['slur', 'l', 'guitar']);
  });
  it('follows the instrument chosen under Band, the drums included', () => {
    const p = page(state());
    p.run('rigsel', 'drums');
    expect([p.S.view, p.S.ex.drums]).toEqual(['rhythm', true]);
    p.run('nav', 'exercises');
    expect(EXV.shown(p.S).env.inst).toBe('drums');
    p.run('rigsel', 'bass');
    expect([p.S.ex.drums, EXV.shown(p.S).env.inst]).toEqual([false, 'bass']);
    p.run('exinst', 'drums');
    expect([p.S.ex.drums, p.S.inst, EXV.shown(p.S).env.inst]).toEqual([true, 'bass', 'drums']);
  });
  it('variations, the start position, the string and the key are kept for the exercise, and only when it offers them', () => {
    const p = page(state());
    p.run('expick', 'slur');
    p.run('exvar', 'pair|24');
    p.run('exvar', 'kind|hp');
    p.run('exvar', 'kind|nope');
    p.run('exvar', 'nope|h');
    p.run('exvar', '');
    p.run('expos', '7');
    p.run('expos', '99');
    p.run('expos', 'x');
    expect(p.S.ex.opt['guitar:slur']).toEqual({ v: { pair: '24', kind: 'hp' }, pos: 7 });
    expect(EXV.shown(p.S).c.pos).toBe(7);
    p.run('expick', 'trill');
    p.run('exstr', '4');
    p.run('exstr', '6');
    p.run('exstr', '');
    expect(p.S.ex.opt['guitar:trill']).toEqual({ v: {}, str: 4 });
    p.run('exinst', 'keys');
    p.run('expick', 'broken');
    p.run('exkey', '3');
    p.run('exkey', '12');
    p.run('exkey', '');
    expect(p.S.ex.opt['keys:broken']).toEqual({ v: {}, key: 3 });
    // an arpeggio is not offered in E flat
    p.run('exvar', 'shape|arp');
    p.run('exkey', '3');
    p.run('exkey', '4');
    expect([p.S.ex.opt['keys:broken'].key, EXV.shown(p.S).c.key]).toEqual([4, 4]);
  });
  it('the tempo is kept for the exercise; Loop and the speed-up go together', () => {
    const p = page(state());
    p.run('extempo', '96');
    expect(EXV.shown(p.S).bpm).toBe(96);
    p.run('extempo', '999');
    expect(EXV.shown(p.S).bpm).toBe(240);
    p.run('extempo', '3');
    expect(EXV.shown(p.S).bpm).toBe(30);
    p.run('extempo', 'x');
    expect(EXV.shown(p.S).bpm).toBe(30);
    p.run('expick', 'perm');
    expect(EXV.shown(p.S).bpm).toBe(60);
    p.run('exloop');
    expect(p.S.ex.loop).toBe(false);
    p.run('exup');
    expect([p.S.ex.up, p.S.ex.loop, EXV.playOf(p.S).loop]).toEqual([true, true, true]);
    p.run('exby', '10');
    p.run('exby', '7');
    p.run('exevery', '4');
    p.run('exevery', '3');
    p.run('extop', '150');
    p.run('extop', '9000');
    expect(EXV.playOf(p.S).up).toEqual({ by: 10, every: 4, top: 150 });
    p.run('exloop');
    expect([p.S.ex.up, p.S.ex.loop, EXV.playOf(p.S).up]).toEqual([false, false, null]);
  });
  it('Play starts it; choosing another exercise, hand or instrument, or leaving the page, stops it', () => {
    const p = page(state());
    ['expick|slur', 'exhand|r', 'exinst|bass'].forEach(a => {
      p.run('explay');
      expect(p.now.playing).toBe('ex');
      p.run(...(a.split('|') as [string, string]));
      expect(p.now.playing).toBe(null);
    });
    p.run('explay');
    p.run('exvar', 'route|two');
    p.run('extempo', '90');
    expect(p.now.playing).toBe('ex');
    p.run('nav', 'chords');
    expect(p.now.playing).toBe(null);
  });
  it('“done today” keeps the day and the best tempo, and a second tap takes the day off again', () => {
    const p = page(state());
    p.run('extempo', '80');
    p.run('exdone');
    expect(p.S.ex.log).toEqual({ 'guitar:chrom': { best: 80, day: '2026-12-22' } });
    p.run('exdone');
    expect(p.S.ex.log).toEqual({ 'guitar:chrom': { best: 80, day: '' } });
    p.tomorrow();
    p.run('extempo', '70');
    p.run('exdone');
    expect(p.S.ex.log).toEqual({ 'guitar:chrom': { best: 80, day: '2026-12-23' } });
    // marked while it plays with a speed-up: the tempo it has reached counts
    p.run('exdone');
    p.run('explay');
    (p.now.ex as { bpm: number }).bpm = 104;
    p.run('exdone');
    expect(p.S.ex.log['guitar:chrom']).toEqual({ best: 104, day: '2026-12-23' });
    expect(EX.cleanEx(JSON.parse(JSON.stringify(p.S.ex)))).toEqual(p.S.ex);
  });
});

/* ---------------- playback ---------------- */
// (the transport schedules a little ahead of the clock, which is what lets a grace note sound before its stroke)
const AHEAD = 0.1;
function player(S: AppState, ok = true) {
  const log: unknown[][] = [],
    heads: (number | string)[] = [];
  const A = {
    t: 10,
    cfg: null as TransportConfig | null,
    init: () => ok,
    now: () => A.t,
    stop: () => undefined,
    play: (ms: number[], part: string, o: { t: number; dur: number; vel: number }) => {
      log.push(['play', ms[0], part, Math.round(o.dur * 1000), o.vel]);
    },
    hit: (id: string, t: number, v: number) => {
      log.push(['hit', id, Math.round((t - A.t - AHEAD) * 1000), v]);
    },
    setTempo: () => undefined,
    start: (cfg: TransportConfig) => {
      A.cfg = cfg;
    }
  };
  const quiet = new Proxy({}, { get: () => () => undefined }) as Host;
  const toasts: string[] = [];
  const H: Host = Object.assign(Object.create(quiet), {
    state: () => S,
    toast: (m: string) => void toasts.push(m),
    exPlay: (): ExPlay | null => (S.view === 'exercises' ? EXV.playOf(S) : null),
    exHead: () => void heads.push(P.now.ex ? (P.now.ex.step < 0 ? 'c' + P.now.ex.count : P.now.ex.step) : 'x')
  });
  const P = createPlayer(A as unknown as AudioLike, H);
  /** Run n steps by hand, as the transport would: the tempo is read, the step scheduled, then shown. Answers the tempo of each step. */
  const drive = (n: number, from = 0): number[] => {
    const cfg = A.cfg as TransportConfig,
      tempos: number[] = [];
    for (let i = from; i < from + n; i++) {
      if (cfg.length && i >= cfg.length()) break;
      tempos.push(cfg.tempo());
      cfg.onStep(i, A.t + AHEAD);
      if (cfg.onVisual) cfg.onVisual(i);
    }
    return tempos;
  };
  return { A, P, log, heads, drive, toasts };
}

describe('playing an exercise', () => {
  it('counts a bar in, then sounds every note in order with a click on each beat', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), loop: false } }),
      p = player(S),
      x = EXV.shown(S);
    p.P.playEx();
    expect([p.P.now.playing, p.P.now.ex]).toEqual(['ex', { step: -1, rep: 0, bpm: 60, count: 0 }]);
    const tempos = p.drive(200);
    // a bar of sixteen steps counted in, then the 48 notes, and it ends by itself
    expect(tempos.length).toBe(16 + 48);
    expect(new Set(tempos)).toEqual(new Set([60]));
    expect(p.heads.slice(0, 16)).toEqual(['c1', 'c1', 'c1', 'c1', 'c2', 'c2', 'c2', 'c2', 'c3', 'c3', 'c3', 'c3', 'c4', 'c4', 'c4', 'c4']);
    expect(p.heads.slice(16)).toEqual(Array.from({ length: 48 }, (_, i) => i));
    const plays = p.log.filter(l => l[0] === 'play');
    expect(plays.map(l => l[1])).toEqual(notesOf(x.built).map(n => n.m));
    expect(new Set(plays.map(l => l[2]))).toEqual(new Set(['guitar']));
    // the click: sixteen beats in all, the first of each bar the clave
    const clicks = p.log.filter(l => l[0] === 'hit').map(l => l[1]);
    expect(clicks.length).toBe(16);
    clicks.forEach((c, i) => expect(c).toBe(i % 4 ? 'rim' : 'clave'));
    // nothing but the click during the count-in
    expect(p.log.slice(0, 4).map(l => l[0])).toEqual(['hit', 'hit', 'hit', 'hit']);
    (p.A.cfg as TransportConfig).onEnd!();
    expect([p.P.now.playing, p.P.now.ex]).toEqual([null, null]);
  });
  it('Play again stops it, and it does not start without sound or off its page', () => {
    const S = state(),
      p = player(S);
    p.P.playEx();
    p.P.playEx();
    expect([p.P.now.playing, p.P.now.ex]).toEqual([null, null]);
    const q = player(S, false);
    q.P.playEx();
    expect([q.P.now.playing, q.toasts.length]).toEqual([null, 1]);
    const r = player(state({ view: 'chords' }));
    r.P.playEx();
    expect([r.P.now.playing, r.A.cfg]).toEqual([null, null]);
  });
  it('goes round while Loop is on, and lets the time through that is sounding finish when Loop is switched off', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'trill' } } }),
      p = player(S);
    p.P.playEx();
    expect(p.drive(16 + 16 * 3 + 5).length).toBe(69);
    expect(p.P.now.ex).toEqual({ step: 4, rep: 3, bpm: 60, count: 0 });
    S.ex.loop = false;
    expect(p.drive(100, 69).length).toBe(11);
    expect((p.P.now.ex as { step: number }).step).toBe(15);
  });
  it('speeds up as it is set to, time through by time through, and stops rising at the ceiling', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'trill' }, up: true, by: 10, every: 2, top: 85 } }),
      p = player(S);
    p.P.playEx();
    const tempos = p.drive(16 + 16 * 8);
    // the count-in is at the starting tempo; then two times through at each tempo
    expect(tempos.slice(0, 16).every(t => t === 60)).toBe(true);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(r => tempos[16 + 16 * r])).toEqual([60, 60, 70, 70, 80, 80, 85, 85]);
    // the tempo changes on the first step of a time through, never inside one
    for (let r = 0; r < 8; r++) expect(new Set(tempos.slice(16 + 16 * r, 32 + 16 * r)).size).toBe(1);
    expect(p.P.now.ex).toEqual({ step: 15, rep: 7, bpm: 85, count: 0 });
    // a note lasts its share of the faster beat
    const durs = p.log.filter(l => l[0] === 'play').map(l => l[3] as number);
    expect(durs[0]).toBeGreaterThan(durs[durs.length - 1]);
  });
  it('takes a change of tempo or variation while it plays', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), pick: { 'guitar:l': 'trill' } } }),
      p = player(S);
    p.P.playEx();
    p.drive(20);
    S.ex.opt['guitar:trill'] = { v: { pair: '34' }, bpm: 90 };
    expect(p.drive(4, 20)).toEqual([90, 90, 90, 90]);
    const last = p.log.filter(l => l[0] === 'play').slice(-1)[0];
    expect(EXV.shown(S).built.events.map(ev => ev.n[0].m)).toContain(last[1]);
    expect(new Set(EXV.shown(S).built.events.map(ev => ev.n[0].fg))).toEqual(new Set([3, 4]));
  });
  it('plays the drums on the kit: accents louder, grace notes just before the stroke, the feet with the hands', () => {
    const S = state({ ex: { ...clone(EX.EX_DEF), drums: true, hand: 'r', loop: false, pick: { 'drums:r': 'flam', 'drums:b': 'feet' } } }),
      p = player(S);
    p.P.playEx();
    p.drive(8 + 8);
    const hits = p.log.filter(l => l[0] === 'hit' && l[1] === 'snare');
    // four flams: a soft stroke a little early, then the stroke itself on the step
    expect(hits.length).toBe(8);
    expect(hits.map(l => (l[2] as number) < 0)).toEqual([true, false, true, false, true, false, true, false]);
    expect(hits.filter((_, i) => i % 2 === 0).every(l => (l[3] as number) < 0.4)).toBe(true);
    const A = state({ ex: { ...clone(EX.EX_DEF), drums: true, hand: 'r', loop: false, pick: { 'drums:r': 'accent' } } }),
      a = player(A);
    a.P.playEx();
    a.drive(32);
    const v = a.log.filter(l => l[0] === 'hit' && l[1] === 'snare').map(l => l[3]);
    expect(v.slice(0, 4)).toEqual([1, 0.42, 0.42, 0.42]);
    S.ex.hand = 'b';
    const f = player(S);
    f.P.playEx();
    f.drive(32);
    expect(f.log.filter(l => l[0] === 'hit' && l[1] === 'kick').length).toBe(2);
    expect(f.log.filter(l => l[0] === 'hit' && l[1] === 'chh').length).toBe(2);
    expect(f.log.filter(l => l[0] === 'hit' && l[1] === 'snare').length).toBe(16);
  });
  it('sounds a dead note short and soft, a slur softer than a picked note, and the held keys under the rest', () => {
    const G = state({ inst: 'bass', ex: { ...clone(EX.EX_DEF), hand: 'r', loop: false, pick: { 'bass:r': 'ghost' } } }),
      g = player(G);
    g.P.playEx();
    g.drive(32);
    const pl = g.log.filter(l => l[0] === 'play');
    expect(pl.map(l => (l[3] === 50 ? 'x' : 'N')).join('')).toBe('NxxNxxNxNxxNxxNx');
    expect(new Set(pl.filter(l => l[3] === 50).map(l => l[4]))).toEqual(new Set([0.4]));
    expect(new Set(pl.map(l => l[2]))).toEqual(new Set(['bass']));
    const K = state({ inst: 'keys', ex: { ...clone(EX.EX_DEF), hand: 'r', loop: false, pick: { 'keys:r': 'held' } } }),
      k = player(K);
    k.P.playEx();
    k.drive(8 + 16);
    const first = k.log.filter(l => l[0] === 'play').slice(0, 3);
    // the two held keys (long and soft) and the first moving note
    expect(first.map(l => l[1]).sort()).toEqual([60, 62, 67]);
    expect(first.filter(l => l[4] === 0.45).map(l => l[1])).toEqual([60, 67]);
  });
});

describe('the sixteen-note sweep across six strings', () => {
  it('plays the six strings in its set order with p, i, m and a, over each chord', () => {
    const g = env('guitar');
    EX.varsOf(EX.defOf('six16') as EX.ExDef, g)[0].items.forEach(([over]) => {
      const { b } = mk('six16', g, 'pick', { v: { over } }),
        notes = notesOf(b);
      expect(notes.map(n => 6 - (n.s as number))).toEqual([6, 4, 5, 3, 4, 2, 3, 1, 2, 1, 3, 2, 4, 3, 5, 4]);
      expect(notes.map(n => n.rh).join('')).toBe('pipipmiamaimpipi');
      // the thumb only ever plays the three bass strings, and no fret is off the neck
      notes.forEach(n => {
        if (n.rh === 'p') expect(n.s).toBeLessThan(3);
        expect(n.f).toBeGreaterThanOrEqual(0);
      });
    });
  });
});
