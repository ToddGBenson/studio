// The written parts of a jam: every form's bass lines, chord voicings with their rhythm, and arpeggios, in all twelve
// keys; that they stay on the instrument and can be played; what the band plays when one is chosen; and that the
// choices survive saving. The rules checked here are the ones a player would check: notes that fit their chord,
// voicings that spell what they are called, arpeggios that hold the chord's notes and no others.
import { describe, it, expect } from 'vitest';
import * as JP from '../src/jamparts';
import * as JM from '../src/jam';
import * as PG from '../src/prog';
import * as STG from '../src/stage';
import { T } from '../src/theory';
import { clone, DEF, cleanJam, cleanJams, loadState, type AppState } from '../src/state';
import { JAM_PART_BASS, JAM_PART_CHORDS, JAM_PART_ARPS, PRESETS } from '../src/data';

const KEYS = T.ROOTS.map(n => n[0]);
const mod = (x: number): number => ((x % 12) + 12) % 12;
/** The settings with a form loaded the way the page loads it, its standard parts chosen and on show. */
function st(id: string, key?: string, parts: Partial<AppState['jam']['parts']> = {}, over: Partial<AppState> = {}): AppState {
  const f = JM.formById(id)!,
    S = Object.assign(clone(DEF), { view: 'jam' }, over);
  Object.assign(S.prog, { key: key || f.key, mode: f.mode, sel: 0, items: JM.formItems(f), tempo: f.tempo, bass: f.bass });
  S.jam.form = id;
  S.jam.parts = { ...JP.formDefaults(f), show: 'part', ...parts };
  return S;
}
/** A library progression in the session, as "Jam on" loads it. */
function lib(i: number, over: Partial<AppState> = {}): AppState {
  const p = PRESETS[i],
    S = Object.assign(clone(DEF), { view: 'jam' }, over);
  S.prog.mode = p.mode;
  S.prog.items = p.items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(p.mode, semi), q, b }));
  S.jam.parts = { ...JP.formDefaults(null), show: 'part' };
  return S;
}
/** The chord of the form each bar is in: [semitones above the key, chord type]. */
const barChord = (S: AppState): [number, string][] => {
  const out: [number, string][] = [];
  S.prog.items.forEach(it => {
    for (let b = 0; b < it.b / 4; b++) out.push([it.semi, it.q]);
  });
  return out;
};
/** The notes that fit a chord: its own, and over a chord with a major 3rd the 6th (the 13th) as well. */
const fits = (q: string): number[] => {
  const p = T.CH[q].pcset;
  return p.includes(4) ? p.concat(9) : p;
};
const FORMS = JM.FORMS.map(f => f.id);

describe('the written parts: what there is', () => {
  it('every form has two or three bass lines, three sets of chords and two sets of arpeggios, under ids a save may carry', () => {
    expect(Object.keys(JP.PARTS)).toEqual(FORMS);
    FORMS.forEach(id => {
      const F = JP.PARTS[id];
      expect(F.bass.map(b => b.id)).toEqual(['simple', 'std', 'busy']);
      expect(F.chords.map(c => c.id)).toEqual(['basic', 'shell', 'colour']);
      expect(F.arps.length).toBe(2);
      F.bass.forEach(b => expect(JAM_PART_BASS).toContain(b.id));
      F.chords.forEach(c => expect(JAM_PART_CHORDS).toContain(c.id));
      F.arps.forEach(a => expect(JAM_PART_ARPS).toContain(a.id));
      [...F.bass, ...F.chords, ...F.arps].forEach(x => {
        expect(x.name.length).toBeGreaterThan(5);
        expect(x.note.length).toBeGreaterThan(10);
      });
    });
  });
  it('every written bar is sixteen sixteenths long, and a line’s bars fill the form a whole number of times', () => {
    FORMS.forEach(id => {
      const bars = JM.barsOf(st(id).prog.items);
      JP.PARTS[id].bass.forEach(b => {
        b.bars.forEach(bar => expect([id, b.id, bar, JP.barLength(bar)]).toEqual([id, b.id, bar, 16]));
        expect(bars % b.bars.length).toBe(0);
      });
    });
    expect(JP.parseBar('1/2 r/2 b7/4 r/8')).toEqual([
      { t: 0, d: 2, n: '1' },
      { t: 4, d: 4, n: 'b7' }
    ]);
  });
  it('a comping rhythm is one or two bars of sixteenths with at least one hit; strokes alternate', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].chords.forEach(c =>
        [c.gc, c.kc].forEach(p => {
          expect([16, 32]).toContain(p.length);
          expect(/^[Xx.]+$/.test(p)).toBe(true);
          expect(/[Xx]/.test(p)).toBe(true);
        })
      )
    );
    // eighths: down on the beat, up off it; sixteenths: down, up, down, up; a power-chord chug: all down
    expect(
      JP.compOf('X...x.x...x.x.x.')
        .ups.map((u, i) => (u ? i : -1))
        .filter(i => i >= 0)
    ).toEqual([6, 10, 14]);
    expect(
      JP.compOf('X..x..x...x.x...')
        .ups.map((u, i) => (u ? i : -1))
        .filter(i => i >= 0)
    ).toEqual([3]);
    expect(JP.compOf('X.x.x.x.X.x.x.x.', true).ups.some(Boolean)).toBe(false);
  });
  it('swing puts the off-beat eighth two thirds of the way through the beat', () => {
    expect(JP.swung(1.5, false)).toBe(1.5);
    expect(JP.swung(1.5, true)).toBeCloseTo(1 + 2 / 3, 9);
    expect(JP.swung(2, true)).toBe(2);
    expect(JP.swung(0.25, true)).toBeCloseTo(1 / 3, 9);
  });
});

describe('bass lines: every form, every preset, all twelve keys', () => {
  it('the notes fit their chord, or pass by step to one that does on a weak beat, or come a beat early', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].bass.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { bass: pre.id }),
            kpc = T.pc(key),
            ch = barChord(S),
            line = JP.presetLine(S.prog, JM.formById(id)!, pre);
          expect(line.length).toBeGreaterThan(3);
          line.forEach((x, i) => {
            const [semi, q] = ch[x.bar],
              rel = mod(x.m - kpc - semi),
              ok = fits(q).includes(rel);
            if (ok) return;
            const nx = line[(i + 1) % line.length],
              [ns, nq] = ch[nx.bar],
              nextFits = fits(nq).includes(mod(nx.m - kpc - ns)),
              step = Math.abs(nx.m - x.m) <= 2 || (i === line.length - 1 && Math.abs(mod(nx.m - x.m + 6) - 6) <= 2),
              [as, aq] = ch[(x.bar + 1) % ch.length],
              early = x.t >= 12 && T.CH[aq].pcset.includes(mod(x.m - kpc - as));
            // never on beat 1 or 3
            expect([id, pre.id, key, x.bar, x.t, x.t % 8 !== 0]).toEqual([id, pre.id, key, x.bar, x.t, true]);
            expect([id, pre.id, key, x.bar, x.t, (nextFits && step) || early]).toEqual([id, pre.id, key, x.bar, x.t, true]);
          });
        })
      )
    );
  });
  it('the root is on beat 1 where a chord begins, and the line sits where a four-string bass can play it', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].bass.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { bass: pre.id }),
            kpc = T.pc(key),
            line = JP.presetLine(S.prog, JM.formById(id)!, pre),
            ms = line.map(x => x.m);
          expect(Math.min(...ms)).toBeGreaterThanOrEqual(JP.BAND_LOW);
          expect(Math.min(...ms)).toBeLessThan(JP.BAND_LOW + 12);
          expect(Math.max(...ms)).toBeLessThanOrEqual(43 + 17);
          S.prog.items.forEach((it, ci) => {
            const first = line.find(x => x.ci === ci)!,
              was = S.prog.items[(ci + S.prog.items.length - 1) % S.prog.items.length];
            expect(first.at).toBe(0);
            // (a chord that carries on from the bar before may be half-way through its figure)
            if (!ci || was.semi !== it.semi || was.q !== it.q)
              expect([id, pre.id, key, ci, mod(first.m - kpc - it.semi)]).toEqual([id, pre.id, key, ci, 0]);
          });
          // in time order, inside its chord, and no two notes at once
          line.forEach((x, i) => {
            expect(x.at).toBeGreaterThanOrEqual(0);
            expect(x.at + x.len).toBeLessThanOrEqual(S.prog.items[x.ci].b + 1e-6);
            if (i && line[i - 1].ci === x.ci) expect(x.at).toBeGreaterThanOrEqual(line[i - 1].at + line[i - 1].len - 1e-6);
          });
        })
      )
    );
  });
  it('on the bass neck every note has a string, a fret and a finger, and the hand seldom has to move inside a bar', () => {
    let all = 0,
      wide = 0;
    FORMS.forEach(id =>
      JP.PARTS[id].bass.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { bass: pre.id }, { inst: 'bass' }),
            L = JP.bassLaid(S)!,
            tun = [28, 33, 38, 43];
          expect([id, pre.id, key, !!L && !L.misfit && !L.generated]).toEqual([id, pre.id, key, true]);
          expect(L.cells.length).toBe(L.line.length);
          L.cells.forEach((c, i) => {
            expect(tun[c.s] + c.f).toBe(L.line[i].m + L.up);
            expect(c.f).toBeGreaterThanOrEqual(0);
            expect(c.f).toBeLessThanOrEqual(17);
            // one finger to a fret: the first finger is never asked to be below the first fret
            expect(c.f === 0 ? c.fg === 0 : c.fg >= 1 && c.fg <= 4 && c.f - c.fg + 1 >= 1).toBe(true);
            // the same note twice running is played in the same place
            if (i && L.line[i - 1].m === L.line[i].m) expect([L.cells[i - 1].s, L.cells[i - 1].f]).toEqual([c.s, c.f]);
          });
          const bars = Math.max(...L.line.map(x => x.bar)) + 1;
          for (let b = 0; b < bars; b++) {
            const fr = L.cells.filter((c, i) => L.line[i].bar === b && c.f > 0).map(c => c.f);
            all++;
            if (fr.length && Math.max(...fr) - Math.min(...fr) > 4) wide++;
            // and when it does move, not far
            if (fr.length) expect([id, pre.id, key, b, Math.max(...fr) - Math.min(...fr) <= 6]).toEqual([id, pre.id, key, b, true]);
          }
        })
      )
    );
    // a bar that reaches past five frets (a shift of the hand) is rare: under one in a hundred
    expect(all).toBeGreaterThan(2000);
    expect(wide / all).toBeLessThan(0.01);
  });
  it('the same line on a guitar or the keys is moved up whole octaves until it fits', () => {
    FORMS.forEach(id =>
      KEYS.forEach(key => {
        const G = JP.bassLaid(st(id, key, {}, { inst: 'guitar' }))!,
          K = JP.bassLaid(st(id, key, {}, { inst: 'keys' }))!;
        expect(G.misfit).toBe(false);
        expect(G.up % 12).toBe(0);
        G.cells.forEach((c, i) => expect([40, 45, 50, 55, 59, 64][c.s] + c.f).toBe(G.line[i].m + G.up));
        expect(K.cells).toEqual([]);
        K.line.forEach(x => {
          expect(x.m + K.up).toBeGreaterThanOrEqual(JP.KEYS_LO);
          expect(x.m + K.up).toBeLessThanOrEqual(JP.KEYS_HI);
        });
      })
    );
  });
  it('every bass tuning and neck length: the written line, or when it does not fit the generated one, and never a note off the neck', () => {
    T.TUNINGS.bass.forEach(tu =>
      [12, 24].forEach(frets =>
        FORMS.forEach(id =>
          ['E', 'D#'].forEach(key =>
            JP.PARTS[id].bass.forEach(pre => {
              const S = st(id, key, { bass: pre.id }, { inst: 'bass', frets });
              S.tun.bass = tu.id;
              S.jam.role = 'bass';
              const L = JP.bassLaid(S)!;
              expect([tu.id, frets, id, key, !!L]).toEqual([tu.id, frets, id, key, true]);
              expect(L.generated).toBe(L.misfit);
              L.cells.forEach((c, i) => {
                expect(c.f >= 0 && c.f <= frets).toBe(true);
                expect(tu.midi[c.s] + c.f).toBe(L.line[i].m + L.up);
              });
              // (the box under the neck says which it is; drawn for one line of the three)
              if (pre.id !== 'std') return;
              const v = JP.view(S, { playing: false, idx: -1 }, 900)!;
              expect(v.tag).toBe(L.misfit ? 'generated' : 'preset');
              if (L.misfit) expect(v.note).toContain('does not fit');
            })
          )
        )
      )
    );
  });
  it('a line worked out from a bass style is the band’s own notes, written on the sixteenth grid', () => {
    const S = lib(0, { inst: 'bass' });
    S.prog.bass = 'walking';
    const L = JP.bassLaid(S)!,
      own = S.prog.items.flatMap((it, ci) => PG.bassEvents(S.prog, it, S.prog.items[(ci + 1) % S.prog.items.length], it.b).map(e => e.m));
    expect(L.generated).toBe(true);
    expect(L.line.map(x => x.m)).toEqual(own);
    L.line.forEach(x => {
      expect(x.t >= 0 && x.t < 16 && [1, 2, 3, 4, 6, 8, 12, 16].includes(x.d) && x.t + x.d <= 16).toBe(true);
    });
    // with the band's bass off there is still a line to read: root and fifth
    S.prog.bass = 'off';
    expect(JP.bassChoice(S).name).toContain('Root & fifth');
  });
});

describe('chords: every form, every preset, all twelve keys', () => {
  const third = (q: string): number | undefined => T.CH[q].pcset.find(x => x === 3 || x === 4),
    sev = (q: string): number | undefined => T.CH[q].pcset.find(x => x === 10 || x === 11);
  /** A voicing spells the chord it is called, and that chord is the form's chord or the same chord with more on top. */
  const check = (tag: unknown[], v: JP.Voiced, kpc: number, semi: number, q: string): void => {
    const rel = [...new Set(v.midi.map(m => mod(m - v.root)))];
    expect([...tag, v.root]).toEqual([...tag, mod(kpc + semi)]);
    rel.forEach(x => expect([...tag, v.q, x, T.CH[v.q].pcset.includes(x)]).toEqual([...tag, v.q, x, true]));
    if (v.q === '5') expect(rel.sort()).toEqual([0, 7]);
    else {
      expect([...tag, third(v.q)]).toEqual([...tag, third(q)]);
      expect([...tag, 'has 3rd', rel.includes(third(v.q)!)]).toEqual([...tag, 'has 3rd', true]);
      if (sev(v.q) != null) expect([...tag, 'has 7th', rel.includes(sev(v.q)!)]).toEqual([...tag, 'has 7th', true]);
      if (sev(q) != null && sev(v.q) != null) expect(sev(v.q)).toBe(sev(q));
      // a triad voicing holds the whole triad
      if (T.CH[v.q].pcset.length === 3) expect(rel.sort((a, b) => a - b)).toEqual(T.CH[v.q].pcset.slice().sort((a, b) => a - b));
    }
  };
  it('guitar: each voicing spells its chord, with its 3rd and 7th, inside a four-fret reach, and the set is on the neck', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].chords.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { chords: pre.id }),
            C = JP.chordChoice(S, JP.boardOf(S), true)!,
            tag = [id, pre.id, key];
          expect([...tag, C.generated, C.misfit]).toEqual([...tag, false, false]);
          JP.chordList(S.prog).forEach(c => {
            const v = C.voiced.get(c.key)!,
              fretted = v.frets.filter(f => f > 0),
              played = v.frets.map((f, s) => (f >= 0 ? s : -1)).filter(s => s >= 0);
            check(tag, v, T.pc(key), c.semi, c.q);
            expect(v.frets.length).toBe(6);
            v.frets.forEach(f => expect(f >= -1 && f <= 17).toBe(true));
            expect([...tag, c.key, Math.max(...fretted) - Math.min(...fretted) <= 3]).toEqual([...tag, c.key, true]);
            // no string skipped inside the shape, except the one a shell leaves out
            const gaps = played[played.length - 1] - played[0] + 1 - played.length;
            expect(gaps).toBeLessThanOrEqual(1);
            expect(played.length).toBeGreaterThanOrEqual(3);
            v.frets.forEach((f, s) => {
              const fg = v.fingers[s];
              expect(f < 0 ? fg === null : f === 0 ? fg === 0 : fg != null && fg >= 1 && fg <= 4).toBe(true);
            });
            // fingers go up the neck in order: a higher finger is never behind a lower one
            v.frets.forEach((f, s) =>
              v.frets.forEach((g2, s2) => {
                if (f > 0 && g2 > 0 && (v.fingers[s] as number) < (v.fingers[s2] as number)) expect(f).toBeLessThanOrEqual(g2);
              })
            );
            expect(v.midi).toEqual(v.frets.map((f, s) => (f < 0 ? -1 : [40, 45, 50, 55, 59, 64][s] + f)).filter(m => m >= 0));
          });
        })
      )
    );
  });
  it('guitar, in the usual key: the shapes are the ones written', () => {
    const fr = (id: string, pre: string): string[] => {
      const S = st(id, undefined, { chords: pre }),
        C = JP.chordChoice(S, JP.boardOf(S), true)!;
      return JP.chordList(S.prog).map(c =>
        C.voiced
          .get(c.key)!
          .frets.map(f => (f < 0 ? 'x' : f))
          .join(' ')
      );
    };
    expect(fr('funk', 'basic')).toEqual(['x 7 6 7 7 7']);
    expect(fr('funk', 'colour')).toEqual(['x 7 6 7 7 9']);
    expect(fr('dorian', 'colour')).toEqual(['x x 5 5 5 x', 'x x 4 5 5 x']);
    expect(fr('blues', 'shell')).toEqual(['5 x 5 6 x x', 'x 5 4 5 x x', 'x 7 6 7 x x']);
    expect(fr('blues', 'colour')).toEqual(['5 x 5 6 7 x', 'x 5 4 5 5 x', 'x 7 6 7 7 x']);
    expect(fr('mixo', 'basic')).toEqual(['x 5 7 7 7 5', 'x 3 5 5 5 3', '3 5 5 4 3 3']);
    expect(fr('desc', 'basic')).toEqual(['5 7 7 5 5 5', '3 5 5 4 3 3', '1 3 3 2 1 1', '0 2 2 1 0 0']);
    expect(fr('modal', 'colour')).toEqual(['x 5 5 5 6 5', 'x 6 6 6 7 6']);
    // a key lower: the set goes to the other written place rather than off the nut
    const S = st('desc', 'G#', { chords: 'basic' }),
      C = JP.chordChoice(S, JP.boardOf(S), true)!;
    JP.chordList(S.prog).forEach(c => C.voiced.get(c.key)!.frets.forEach(f => expect(f >= -1).toBe(true)));
  });
  it('keys: each voicing spells its chord, each hand inside an octave, on the keyboard', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].chords.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { chords: pre.id }, { inst: 'keys' }),
            C = JP.chordChoice(S, JP.boardOf(S), true)!,
            tag = [id, pre.id, key, 'keys'];
          expect(C.generated).toBe(false);
          JP.chordList(S.prog).forEach(c => {
            const v = C.voiced.get(c.key)!;
            check(tag, v, T.pc(key), c.semi, c.q);
            [v.lh, v.rh].forEach(h => {
              expect(h.length).toBeLessThanOrEqual(5);
              if (h.length) expect(Math.max(...h) - Math.min(...h)).toBeLessThanOrEqual(12);
            });
            if (v.lh.length && v.rh.length) expect(Math.max(...v.lh)).toBeLessThan(Math.min(...v.rh));
            expect(v.midi.length).toBeGreaterThanOrEqual(2);
            v.midi.forEach(m => expect(m >= JP.KEYS_LO && m <= JP.KEYS_HI).toBe(true));
          });
        })
      )
    );
  });
  it('other tunings, a short neck and a bass: shapes are still shown, marked generated when the written ones do not fit', () => {
    T.TUNINGS.guitar.forEach(tu =>
      [12, 24].forEach(frets =>
        ['blues', 'desc', 'modal'].forEach((id, n) =>
          [['A', 'D#'][(n + frets) % 2]].forEach(key => {
            const S = st(id, key, { chords: 'colour' }, { frets });
            S.tun.guitar = tu.id;
            S.jam.role = 'rhythm';
            const C = JP.chordChoice(S, JP.boardOf(S), true),
              v = JP.view(S, { playing: false, idx: -1 }, 900)!;
            expect([tu.id, frets, id, key, !!C]).toEqual([tu.id, frets, id, key, true]);
            if (JP.stdOffset(tu.midi) == null) expect(C!.generated && C!.misfit).toBe(true);
            expect(v.tag).toBe(C!.generated ? 'generated' : 'preset');
            if (C!.misfit) expect(v.note).toContain('do not fit');
            C!.voiced.forEach(x => x.frets.forEach(f => expect(f >= -1 && f <= frets).toBe(true)));
            expect(v.cards.length).toBe(JP.chordList(S.prog).length);
          })
        )
      )
    );
    const B = st('blues', 'A', {}, { inst: 'bass' }),
      C = JP.chordChoice(B, JP.boardOf(B), true)!;
    expect(C.generated).toBe(true);
    C.voiced.forEach(x => expect(x.frets.length).toBe(4));
    // half a step down is standard a fret lower: the written shapes still fit, one fret higher
    const H = st('funk', 'E', { chords: 'basic' });
    H.tun.guitar = 'halfdown';
    expect(JP.chordChoice(H, JP.boardOf(H), true)!.voiced.get('0|9')!.frets).toEqual([-1, 8, 7, 8, 8, 8]);
  });
  it('generated shells for any library progression: root, 3rd and 7th of every chord, playable', () => {
    PRESETS.forEach((p, i) => {
      ['C', 'F#'].forEach(key => {
        const S = lib(i);
        S.prog.key = key;
        const G = JP.shellGuitar(S.prog, [40, 45, 50, 55, 59, 64], 17)!,
          K = JP.shellKeys(S.prog);
        expect([p.name, key, !!G]).toEqual([p.name, key, true]);
        JP.chordList(S.prog).forEach(c => {
          const pcs = T.CH[c.q].pcset,
            t3 = [4, 3, 5, 2].find(x => pcs.includes(x)),
            t7 = [10, 11, 9].find(x => pcs.includes(x));
          [G.get(c.key)!, K.get(c.key)!].forEach(v => {
            const rel = v.midi.map(m => mod(m - v.root));
            expect(rel.includes(0)).toBe(true);
            if (t3 != null) expect([p.name, c.key, '3rd', rel.includes(t3)]).toEqual([p.name, c.key, '3rd', true]);
            if (t3 != null && t7 != null) expect([p.name, c.key, '7th', rel.includes(t7)]).toEqual([p.name, c.key, '7th', true]);
            rel.forEach(x => expect(pcs.includes(x)).toBe(true));
          });
          const fr = G.get(c.key)!.frets.filter(f => f > 0);
          expect(Math.max(...fr) - Math.min(...fr)).toBeLessThanOrEqual(3);
          expect(T.finger(G.get(c.key)!.frets)).not.toBeNull();
        });
      });
    });
  });
});

describe('arpeggios: every form, every preset, all twelve keys', () => {
  const boards = (S: AppState): [string, () => void][] => [
    ['guitar', () => (S.inst = 'guitar')],
    ['bass', () => (S.inst = 'bass')],
    ['keys', () => (S.inst = 'keys')]
  ];
  it('an arpeggio holds exactly its chord’s notes, inside five frets, with a finger on every note', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].arps.forEach(pre =>
        KEYS.forEach(key => {
          const S = st(id, key, { arps: pre.id });
          boards(S).forEach(([name, set]) => {
            set();
            const B = JP.boardOf(S),
              A = JP.arpChoice(S, B)!;
            expect(A.generated).toBe(false);
            expect(A.one).toBe(!pre.move);
            JP.chordList(S.prog).forEach(c => {
              const a = A.per.get(c.key)!,
                ms = name === 'keys' ? a.keys.map(x => x.m) : a.cells.map(x => B.tun[x.s] + x.f),
                want = T.CH[a.q].pcset.map(x => mod(T.pc(key) + c.semi + x)).sort((x, y) => x - y);
              expect([id, pre.id, key, name, c.key, [...new Set(ms.map(mod))].sort((x, y) => x - y)]).toEqual([
                id,
                pre.id,
                key,
                name,
                c.key,
                want
              ]);
              // it is the form's chord without what is above the 7th, or its triad
              expect(T.CH[a.q].pcset.every(x => T.CH[c.q].pcset.includes(x))).toBe(true);
              expect(T.CH[a.q].pcset.length).toBe(pre.kind === 'triad' ? 3 : Math.min(4, T.CH[c.q].pcset.length));
              expect(new Set(ms).size).toBe(ms.length);
              if (name === 'keys') a.keys.forEach(x => expect(x.fg >= 1 && x.fg <= 5).toBe(true));
              else {
                a.cells.forEach(x => {
                  expect(x.f >= a.lo && x.f <= a.lo + 4 && x.f <= B.frets).toBe(true);
                  expect(x.f === 0 ? x.fg === 0 : x.fg >= 1 && x.fg <= 4).toBe(true);
                });
                expect(a.lo).toBeGreaterThanOrEqual(0);
              }
            });
            // one position: every arpeggio of the form in the same five frets
            if (!pre.move && name !== 'keys') expect(new Set([...A.per.values()].map(a => a.lo)).size).toBe(1);
          });
        })
      )
    );
  });
  it('in the usual key the position is the one written; in a key that would leave the neck it comes down an octave', () => {
    const lo = (S: AppState): number => [...JP.arpChoice(S)!.per.values()][0].lo;
    expect(lo(st('blues'))).toBe(4);
    expect(lo(st('funk'))).toBe(6);
    expect(lo(st('blues', 'G'))).toBe(2);
    expect(lo(st('blues', 'E'))).toBe(11);
    expect(lo(st('blues', 'E', {}, { frets: 12 }))).toBe(0);
    // moving: each chord at its own root on the lowest string
    const M = st('mixo', 'D', { arps: 'move' }),
      A = JP.arpChoice(M)!;
    expect(JP.chordList(M.prog).map(c => A.per.get(c.key)!.lo)).toEqual([9, 7, 2]);
  });
  it('every tuning and neck length: still exactly the chord’s notes, on the neck', () => {
    [...T.TUNINGS.guitar.map(t => ['guitar', t.id]), ...T.TUNINGS.bass.map(t => ['bass', t.id])].forEach(([inst, tid]) =>
      [12, 17, 24].forEach(frets =>
        FORMS.forEach(id =>
          ['E', 'A#'].forEach(key => {
            const S = st(id, key, { arps: JP.PARTS[id].arps[1].id }, { inst: inst as AppState['inst'], frets });
            S.tun[inst as 'guitar' | 'bass'] = tid;
            const B = JP.boardOf(S),
              A = JP.arpChoice(S, B)!;
            JP.chordList(S.prog).forEach(c => {
              const a = A.per.get(c.key)!;
              a.cells.forEach(x => expect(x.f >= 0 && x.f <= frets).toBe(true));
              expect([...new Set(a.cells.map(x => mod(B.tun[x.s] + x.f)))].sort((x, y) => x - y)).toEqual(
                T.CH[a.q].pcset.map(x => mod(a.root + x)).sort((x, y) => x - y)
              );
            });
          })
        )
      )
    );
  });
  it('generated, for a library progression: each chord’s seventh chord or triad in one position', () => {
    const S = lib(0),
      A = JP.arpChoice(S)!;
    expect(A.generated).toBe(true);
    expect(new Set([...A.per.values()].map(a => a.lo)).size).toBe(1);
    JP.chordList(S.prog).forEach(c => {
      const a = A.per.get(c.key)!;
      expect(T.CH[a.q].pcset.length).toBe(Math.min(4, T.CH[c.q].pcset.length));
    });
    expect(JP.arpQ('9', 'seventh')).toBe('7');
    expect(JP.arpQ('13', 'triad')).toBe('maj');
    expect(JP.arpQ('m9', 'seventh')).toBe('m7');
    expect(JP.arpQ('min', 'seventh')).toBe('min');
    expect(JP.arpQ('m7b5', 'triad')).toBe('dim');
  });
});

describe('what the player is shown', () => {
  it('the part follows the role; “notes” brings the page’s own picture back; off the Jam page there is none', () => {
    const S = st('blues');
    expect(JP.mode(S)).toBe('arps');
    expect(JP.mode({ ...S, jam: { ...S.jam, role: 'bass' } })).toBe('bass');
    expect(JP.mode({ ...S, jam: { ...S.jam, role: 'rhythm' } })).toBe('chords');
    expect(JP.mode({ ...S, jam: { ...S.jam, role: 'keys' } })).toBe('chords');
    expect(JP.mode({ ...S, jam: { ...S.jam, role: 'keys', parts: { ...S.jam.parts, show: 'arps' } } })).toBe('arps');
    expect(JP.mode({ ...S, jam: { ...S.jam, parts: { ...S.jam.parts, show: 'notes' } } })).toBeNull();
    expect(JP.mode({ ...S, view: 'improvise' })).toBeNull();
    // the settings a browser starts with show the page as it was before there were parts
    const D = Object.assign(clone(DEF), { view: 'jam' as const });
    expect(JP.mode(D)).toBeNull();
    expect(JP.shown(D, 0)).toBeNull();
    expect(JP.view(D, { playing: false, idx: -1 }, 800)).toBeNull();
    expect(JP.guide(D)).toBeNull();
  });
  it('bass: the bar’s notes on the neck under their fingers, the sounding one lit, and the line as staff and tab', () => {
    const S = st('blues', 'A', { bass: 'std' }, { inst: 'bass' });
    S.jam.role = 'bass';
    const stopped = JP.shown(S, 0)!;
    expect(stopped.inst).toBe('neck');
    // bar 1 of the walking line in A: A C♯ E F♯, the root under the little finger
    expect([...stopped.dots.keys()].sort()).toEqual(['0:5', '1:4', '2:2', '2:4']);
    expect(stopped.dots.get('0:5')).toMatchObject({ st: 'on', lab: '4', hi: true });
    expect(stopped.overlay[0].route).toEqual([
      [0, 5],
      [1, 4],
      [2, 2],
      [2, 4]
    ]);
    const g = JP.guide(S)!;
    expect(g.length).toBe(12);
    expect(g.map(x => x.length)).toEqual(Array(12).fill(4));
    expect(g[0].map(e => e.at)).toEqual([0, 1, 2, 3]);
    // while it plays: the bar sounding only, and the note sounding marked on the neck and in the staff
    const note = { ci: 4, k: g[4][2].k, bar: 4 },
      live = JP.shown(S, 4, note)!,
      lit = [...live.dots.entries()].filter(([, d]) => d.now);
    expect(lit.length).toBe(1);
    expect(live.dots.size).toBe(4);
    const v = JP.view(S, { playing: true, idx: 4, note }, 1200)!;
    expect(v).toMatchObject({ kind: 'bass', tag: 'preset', where: 'Bars 5–8 of 12' });
    expect(v.note).toContain('Swing');
    expect(v.score!.prims.filter(p => 'c' in p && p.c === 'hl').length).toBeGreaterThan(0);
    expect(JP.view(S, { playing: false, idx: -1 }, 1200)!.score!.prims.some(p => 'c' in p && p.c === 'hl')).toBe(false);
    // a narrow screen gets two bars at a time
    expect(JP.view(S, { playing: false, idx: -1 }, 400)!.where).toBe('Bars 1–2 of 12');
    // on the keys there is no tab, and the notes are keys
    S.inst = 'keys';
    expect(JP.shown(S, 0)!.inst).toBe('keys');
    expect([...JP.shown(S, 0)!.dots.keys()].every(x => typeof x === 'number')).toBe(true);
  });
  it('chords: a card for each chord in order, the one sounding lit, and the rhythm with its hit lit', () => {
    const S = st('blues', 'A', { chords: 'shell' });
    S.jam.role = 'rhythm';
    const v = JP.view(S, { playing: false, idx: -1 }, 1200)!;
    expect(v.cards.map(c => c.name)).toEqual(['A7', 'D7', 'E7']);
    expect(v.cards.map(c => c.on)).toEqual([true, false, false]);
    expect(v.cards.map(c => c.sel)).toEqual([0, 4, 8]);
    v.cards.forEach(c => expect(c.svg.startsWith('<svg')).toBe(true));
    expect(v.rhythm!.bars.length).toBe(1);
    expect(v.rhythm!.bars[0].cols.map(c => c.mark).join('|')).toBe('↓||||||↑|||||||||');
    expect(v.rhythm!.bars[0].cols.filter(c => c.now).length).toBe(0);
    const d = JP.shown(S, 4)!.dots;
    expect([...d.keys()].sort()).toEqual(['1:5', '2:4', '3:5']);
    expect(d.get('1:5')).toMatchObject({ lab: '2', hi: true });
    const g = JP.guide(S)!,
      hit = g[4][1],
      w = JP.view(S, { playing: true, idx: 4, note: { ci: 4, k: hit.k, bar: hit.bar } }, 1200)!;
    expect(g[4].map(e => e.k)).toEqual([0, 6]);
    expect(g[4][1].at).toBeCloseTo(1 + 2 / 3, 9);
    expect(w.cards.map(c => c.on)).toEqual([false, true, false]);
    expect(w.rhythm!.bars[0].cols.map((c, i) => (c.now ? i : -1)).filter(i => i >= 0)).toEqual([6]);
    // the keys: small keyboards, and dots as keys
    S.inst = 'keys';
    S.jam.role = 'keys';
    const k = JP.view(S, { playing: false, idx: -1 }, 1200)!;
    expect(k.cards.every(c => c.svg.includes('class="mk"'))).toBe(true);
    expect(k.rhythm!.label).toBe('Rhythm');
    expect([...JP.shown(S, 0)!.dots.keys()]).toEqual([55, 61]);
    // a two-bar rhythm: the hit is lit in its own bar only
    const M = st('modal', 'D', { chords: 'colour' });
    M.jam.role = 'rhythm';
    const m0 = JP.view(M, { playing: true, idx: 0, note: { ci: 0, k: 6, bar: 2 } }, 1200)!;
    expect(m0.rhythm!.bars.map(b => b.cols.filter(c => c.now).length)).toEqual([1, 0]);
    // chords are named the way the progression spells them
    expect(m0.cards.map(c => c.name)).toEqual(['Dm11', 'E♭m11']);
    M.jam.parts.show = 'arps';
    expect(JP.view(M, { playing: false, idx: -1 }, 1200)!.tones.map(t => t.name + ': ' + t.notes)).toEqual([
      'Dm7: D F A C',
      'E♭m7: E♭ G♭ B♭ D♭'
    ]);
  });
  it('arpeggios: the chord’s arpeggio lit with its fingers, the others faint, and each chord’s notes named', () => {
    const S = st('blues', 'A'),
      x = JP.shown(S, 4)!,
      on = [...x.dots.values()].filter(d => d.st === 'on'),
      v = JP.view(S, { playing: false, idx: -1 }, 1200)!;
    expect(on.length).toBeGreaterThan(7);
    on.forEach(d => expect(/^[1-4o]$/.test(d.lab)).toBe(true));
    expect([...x.dots.values()].some(d => d.st === 'ghost')).toBe(true);
    expect(x.overlay).toEqual([{ band: [4, 8], cur: true }]);
    expect(v.tones).toEqual([
      { name: 'A7', notes: 'A C♯ E G', on: true, sel: 0 },
      { name: 'D7', notes: 'D F♯ A C', on: false, sel: 4 },
      { name: 'E7', notes: 'E G♯ B D', on: false, sel: 8 }
    ]);
    expect(v.where).toBe('frets 4–8');
    expect(v.tag).toBe('preset');
  });
  it('the stage draws the part, and the Parts controls list the form’s presets before the generated ones', () => {
    const S = st('blues', 'A', {}, { inst: 'bass' });
    S.jam.role = 'bass';
    const now = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] },
      v = STG.stage(S, now as never, -1);
    expect(v.inst).toBe('neck');
    expect(v.dots.get('0:5')).toMatchObject({ st: 'on', lab: '4' });
    const c = JM.controls(S, { playing: false }).parts;
    expect(c.bass.value).toBe('p:std');
    expect((c.bass.options[0] as { label: string; items: string[][] }).label).toBe('Written for 12-bar blues');
    expect((c.bass.options[0] as { items: string[][] }).items.map(o => o[0])).toEqual(['p:simple', 'p:std', 'p:busy']);
    expect((c.bass.options[1] as { items: string[][] }).items.some(o => o[0] === 'walking')).toBe(true);
    expect(c.chords.value).toBe('basic');
    expect(c.arps.value).toBe('seventh');
    expect(c.show.map(x => [x.value, x.on])).toEqual([
      ['part', true],
      ['arps', false],
      ['notes', false]
    ]);
    expect(c.sum).toBe('Bass: standard · chords: basic · arpeggios: sevenths');
    // any other chords: generated parts only, and the bass dropdown shows the band's style
    const L = lib(0),
      g = JM.controls(L, { playing: false }).parts;
    expect(g.bass.options.length).toBe(1);
    expect(g.bass.value).toBe(L.prog.bass);
    expect(g.chords.value).toBe('gen');
    expect(g.arps.value).toBe('gen');
    expect(g.note).toContain('generated');
    expect(JP.view(L, { playing: false, idx: -1 }, 900)!.tag).toBe('generated');
    // a form whose chords were edited is no longer the form: its presets go
    const E = st('blues');
    E.prog.items[0].q = 'maj7';
    expect(JM.controls(E, { playing: false }).parts.bass.options.length).toBe(1);
    expect(JP.bassChoice(E).generated).toBe(true);
  });
});

describe('what the band plays', () => {
  const ctx = (S: AppState): PG.ProgCtx => JM.jamCtx(STG.progCtx(S), S.jam);
  it('with no part chosen the plan is the one the band has always played', () => {
    FORMS.forEach(id => {
      const S = st(id, undefined, { bass: '', chords: '', arps: '' }),
        plan = PG.buildPlan(ctx(S));
      expect(JP.applyParts(plan, ctx(S), S)).toBe(plan);
    });
    const D = lib(2);
    D.jam.parts = clone(DEF.jam.parts);
    const plan = PG.buildPlan(ctx(D));
    expect(JP.applyParts(plan, ctx(D), D)).toBe(plan);
  });
  it('a written bass line takes the place of the bass style, note for note', () => {
    FORMS.forEach(id =>
      JP.PARTS[id].bass.forEach(pre => {
        const S = st(id, 'F', { bass: pre.id, chords: '' }),
          plan = PG.buildPlan(ctx(S)),
          out = JP.applyParts(plan, ctx(S), S),
          line = JP.presetLine(S.prog, JM.formById(id)!, pre);
        expect(out.flatMap(p => p.bass.map(e => e.m))).toEqual(line.map(x => x.m));
        expect(out.map(p => p.notes)).toEqual(plan.map(p => p.notes));
        out.forEach((p, ci) => p.bass.forEach(e => expect(e.at >= 0 && e.at < S.prog.items[ci].b).toBe(true)));
      })
    );
    // a player in the bass chair, or the bass set Out: there is no bass to play it
    const B = st('blues', 'A', { chords: '' });
    B.jam.role = 'bass';
    expect(JP.applyParts(PG.buildPlan(ctx(B)), ctx(B), B).every(p => !p.bass.length)).toBe(true);
    const O = st('blues', 'A', { chords: '' });
    O.jam.members.bass = 'out';
    expect(JP.applyParts(PG.buildPlan(ctx(O)), ctx(O), O).every(p => !p.bass.length)).toBe(true);
  });
  it('the chord players use the chosen voicings in the chosen rhythm; a player’s own chair stays empty', () => {
    const S = st('blues', 'A', { bass: '', chords: 'shell' }),
      out = JP.applyParts(PG.buildPlan(ctx(S)), ctx(S), S),
      gtr = out[0].notes.filter(n => n.part === 'guitar'),
      keys = out[0].notes.filter(n => n.part === 'keys');
    // A7 as a shell on the guitar: A, G, C♯; on the keys the 3rd and 7th alone
    expect(gtr.map(n => n.ms)).toEqual([
      [45, 55, 61],
      [61, 55, 45]
    ]);
    expect(gtr.map(n => +n.at.toFixed(3))).toEqual([0, 1.667]);
    expect(keys.every(n => n.ms.join() === '55,61')).toBe(true);
    expect(keys.map(n => +n.at.toFixed(3))).toEqual([0.667, 1.667, 2.667, 3.667]);
    expect(out[4].notes.filter(n => n.part === 'keys')[0].ms).toEqual([54, 60]);
    const R = st('blues', 'A', { bass: '', chords: 'shell' });
    R.jam.role = 'rhythm';
    const r = JP.applyParts(PG.buildPlan(ctx(R)), ctx(R), R);
    expect(r.every(p => !p.notes.some(n => n.part === 'guitar'))).toBe(true);
    expect(r[0].notes.some(n => n.part === 'keys')).toBe(true);
    // a library progression with generated shells: the chord players play them in their own comping style
    const L = lib(0);
    L.prog.key = 'C';
    const base = PG.buildPlan(ctx(L)),
      g = JP.applyParts(base, ctx(L), L);
    expect(g).not.toBe(base);
    expect(g.map(p => p.bass)).toEqual(base.map(p => p.bass));
    g.forEach((p, ci) => {
      const it = L.prog.items[ci],
        pcs = T.CH[it.q].pcset.map(x => mod(it.semi + x));
      p.notes.forEach(n => n.ms.forEach(m => expect(pcs.includes(mod(m))).toBe(true)));
      expect(p.notes.length).toBeGreaterThan(0);
    });
  });
  it('a long chord carries the rhythm through all its bars, and swing is in the times', () => {
    const S = st('modal', 'D', { chords: 'basic', bass: 'busy' }),
      out = JP.applyParts(PG.buildPlan(ctx(S)), ctx(S), S);
    expect(out[0].bass.length).toBe(32);
    expect(out[0].notes.filter(n => n.part === 'guitar').length).toBe(32);
    const k = out[0].notes.filter(n => n.part === 'keys');
    expect(k.length).toBe(16);
    expect(+k[1].at.toFixed(3)).toBe(1.667);
  });
});

describe('the choices are kept', () => {
  it('a saved jam keeps its parts; an older save without them, and a damaged one, load with none chosen', () => {
    const S = st('blues', 'A', { bass: 'busy', chords: 'colour', arps: 'triad', show: 'arps' });
    expect(cleanJam(JSON.parse(JSON.stringify(S.jam))).parts).toEqual({ bass: 'busy', chords: 'colour', arps: 'triad', show: 'arps' });
    const old: Record<string, unknown> = JSON.parse(JSON.stringify(S.jam));
    delete old.parts;
    expect(cleanJam(old).parts).toEqual(DEF.jam.parts);
    expect(DEF.jam.parts).toEqual({ bass: '', chords: '', arps: '', show: 'notes' });
    [
      null,
      7,
      'x',
      [],
      { bass: 3, chords: null, arps: {}, show: [] },
      { bass: 'nope', chords: 'x', arps: '__proto__', show: 'all' }
    ].forEach(parts => expect(cleanJam({ ...S.jam, parts }).parts).toEqual(DEF.jam.parts));
    expect(cleanJam({ ...S.jam, parts: { bass: 'std', chords: 'zzz', arps: 'gen', show: 'part' } }).parts).toEqual({
      bass: 'std',
      chords: '',
      arps: 'gen',
      show: 'part'
    });
    // the Parts group can be left folded open
    expect(cleanJam({ open: ['parts', 'band', 'x'] }).open).toEqual(['parts', 'band']);
    const rec = {
      name: 'Friday',
      key: 'A',
      mode: 'mixolydian',
      items: S.prog.items,
      tempo: 92,
      bass: 'walking',
      gc: 'quarters',
      kc: 'charleston',
      from: '12-bar blues',
      groove: null,
      jam: JSON.parse(JSON.stringify(S.jam))
    };
    expect(cleanJams([rec])[0].jam.parts).toEqual(S.jam.parts);
    expect(cleanJams([{ ...rec, jam: { ...rec.jam, parts: 'x' } }])[0].jam.parts).toEqual(DEF.jam.parts);
    // the session itself
    const back = loadState({ ...JSON.parse(JSON.stringify(S)) });
    expect(back.jam.parts).toEqual(S.jam.parts);
    expect(loadState({ jam: { parts: { bass: 'x' } } }).jam.parts).toEqual(DEF.jam.parts);
    // a part a form does not have (a save from another form) falls back without failing
    const M = st('mixo', 'D', { arps: 'seventh', bass: 'std', chords: 'basic' });
    expect(JP.arpChoice(M)!.name).toBe(JP.PARTS.mixo.arps[0].name);
  });
});
