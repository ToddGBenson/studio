// The Reading page's trainer (Practise): which notes it asks, how it chooses, what counts as right, the session's count,
// and the slow spots kept in the saved settings. Expected notes are written out by hand.
import { describe, it, expect } from 'vitest';
import * as RD from '../src/reading';
import * as N from '../src/notation';
import { clone, DEF, type AppState, type Inst } from '../src/state';
import { READ_CLEFS, READ_RANGES, READ_ACCS } from '../src/data';
import type { Rich } from '../src/ui/types';

const st = (over: Partial<AppState> = {}, read: Partial<AppState['read']> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = Object.assign(clone(DEF), { view: 'reading' }, over);
  Object.assign(S.read, { mode: 'quiz' }, read);
  Object.assign(S.prog, prog);
  return S;
};
const text = (r: Rich): string => r.map(x => (typeof x === 'string' ? x : x.b)).join('');
const env: RD.ReadEnv = { w: 900, step: -1, idx: -1 };
const INSTS: Inst[] = ['guitar', 'bass', 'keys'];
const names = (S: AppState) => RD.pool(S).map(p => `${N.nameOf(p.p)}${p.p.o}`);

describe('which notes it asks', () => {
  it('guitar, on the staff only, in C: the natural notes from the space under the staff to the space over it', () => {
    const S = st({ inst: 'guitar' }, { range: 'staff', acc: 'key' });
    expect(names(S)).toEqual(['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5']);
    RD.pool(S).forEach(p => expect(N.ledgerLines(p.pos)).toEqual([]));
  });
  it('with ledger lines: everything the neck has', () => {
    const n = names(st({ inst: 'guitar' }, { range: 'ledger', acc: 'key' }));
    expect([n[0], n[n.length - 1], n.length]).toEqual(['E3', 'A6', 25]);
  });
  it('sharps and flats: none, the key signature only, or all twelve', () => {
    const A = (acc: string) => names(st({ inst: 'bass' }, { range: 'staff', acc }, { key: 'A' }));
    expect(A('none')).toEqual(['F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3']);
    expect(A('key')).toEqual(['F#2', 'G#2', 'A2', 'B2', 'C#3', 'D3', 'E3', 'F#3', 'G#3', 'A3', 'B3']);
    // every semitone from F2 to B3
    expect(A('all').length).toBe(19);
    expect(A('all')).toContain('G3');
    expect(A('all')).toContain('A#2');
    // with none, the key is left out: the staff has no signature
    expect(RD.drillKey(st({}, { acc: 'none' }, { key: 'A' })).fifths).toBe(0);
    expect(RD.drillKey(st({}, { acc: 'key' }, { key: 'A' })).fifths).toBe(3);
  });
  it('the keyboard: both hands, or one clef at a time', () => {
    const K = (clef: string, range = 'staff') => RD.pool(st({ inst: 'keys' }, { clef, range, acc: 'none' }));
    const of = (ps: RD.PoolNote[], clef: string) => ps.filter(p => p.clef === clef).map(p => `${N.nameOf(p.p)}${p.p.o}`);
    const both = K('both');
    expect(of(both, 'bass')).toEqual(['F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3']);
    expect(of(both, 'treble')).toEqual(['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5']);
    expect(new Set(K('treble').map(p => p.clef))).toEqual(new Set(['treble']));
    expect(new Set(K('bass').map(p => p.clef))).toEqual(new Set(['bass']));
    // with ledger lines middle C is asked in either clef, and once (on the treble staff) with both hands
    expect(K('treble', 'ledger').some(p => p.m === 60 && p.pos === -2)).toBe(true);
    expect(K('bass', 'ledger').some(p => p.m === 60 && p.pos === 10)).toBe(true);
    expect(
      K('both', 'ledger')
        .filter(p => p.m === 60)
        .map(p => p.clef)
    ).toEqual(['treble']);
  });
  it('a guitar position asks only what the hand reaches there', () => {
    const S = st({ inst: 'guitar' }, { range: 'ledger', acc: 'key', pos: 'open' }),
      p = RD.pool(S);
    expect([p[0].m, p[p.length - 1].m]).toEqual([40, 67]);
    p.forEach(x => expect(N.places(x.m, RD.neckOf(S)!.tun, S.frets).some(c => c[1] <= 4)).toBe(true));
  });
  it('there is always something to ask, on every setting', () => {
    INSTS.forEach(inst =>
      READ_CLEFS.forEach(([clef]) =>
        READ_RANGES.forEach(([range]) =>
          READ_ACCS.forEach(([acc]) =>
            ['all', 'open', '9', '13'].forEach(pos =>
              ['C', 'F#', 'Db'].forEach(key => {
                const S = st({ inst }, { clef, range, acc, pos }, { key }),
                  p = RD.pool(S);
                expect(p.length).toBeGreaterThan(0);
                expect(new Set(p.map(x => x.id)).size).toBe(p.length);
                p.forEach(x => expect(N.midiOf(x.p)).toBe(x.m + N.writtenShift(inst)));
              })
            )
          )
        )
      )
    );
  });
});

describe('choosing the next question', () => {
  it('a spot never asked weighs 2, a known one 1, and misses and slow answers weigh more', () => {
    expect(RD.weightOf(undefined)).toBe(2);
    expect(RD.weightOf([4, 0, 4000])).toBe(1);
    expect(RD.weightOf([4, 4, 0])).toBe(5);
    expect(RD.weightOf([4, 2, 2000])).toBe(3);
    expect(RD.weightOf([2, 0, 10000])).toBe(2);
    expect(RD.weightOf([2, 0, 40000])).toBe(3);
    expect(RD.weightOf([4, 1, 3000])).toBeGreaterThan(RD.weightOf([4, 0, 3000]));
  });
  it('chooses by weight, and never the spot just asked', () => {
    const ids = ['a', 'b', 'c'];
    expect([0, 0.34, 0.67, 0.999].map(r => RD.chooseSpot(ids, {}, '', r))).toEqual([0, 1, 2, 2]);
    expect([0, 0.49, 0.5, 0.99].map(r => RD.chooseSpot(ids, {}, 'a', r))).toEqual([1, 1, 2, 2]);
    // b was missed every time: weight 5 against 1 and 1
    const spots = { a: [4, 0, 0], b: [4, 4, 0], c: [4, 0, 0] };
    expect([0, 0.14, 0.15, 0.85, 0.86].map(r => RD.chooseSpot(ids, spots, '', r))).toEqual([0, 0, 1, 1, 2]);
    expect(RD.chooseSpot(['a'], {}, 'a', 0.5)).toBe(0);
    let hits = 0;
    for (let i = 0; i < 700; i++) if (RD.chooseSpot(ids, spots, '', (i + 0.5) / 700) === 1) hits++;
    expect(hits).toBe(500);
  });
  it('a missed note comes up more often than the others', () => {
    const S = st({ inst: 'guitar' });
    RD.pool(S).forEach(p => (S.read.spots[p.id] = p.id === 'guitar|treble|B4' ? [3, 3, 0] : [3, 0, 3000]));
    const count: Record<string, number> = {};
    for (let i = 0; i < 1500; i++) {
      const R = RD.newRead();
      RD.ensure(S, R, (i + 0.5) / 1500, 0);
      count[R.q!.id] = (count[R.q!.id] || 0) + 1;
    }
    // weight 5 against ten notes of weight 1: a third of the questions
    expect(count['guitar|treble|B4']).toBe(500);
    expect(count['guitar|treble|D4']).toBe(100);
  });
  it('puts a question when there is none, keeps it while nothing changes, and a new one when a setting does', () => {
    const S = st({ inst: 'guitar' }),
      R = RD.newRead();
    expect(RD.ensure(S, R, 0, 1000)).toBe(true);
    const q = R.q!;
    expect(q).toMatchObject({ drill: 'name', m: 50, clef: 'treble', id: 'guitar|treble|D4' });
    expect(RD.ensure(S, R, 0.9, 2000)).toBe(false);
    expect(R.q).toBe(q);
    S.read.range = 'ledger';
    expect(RD.ensure(S, R, 0, 3000)).toBe(true);
    expect(R.q!.id).toBe('guitar|treble|E3');
    S.prog.key = 'A';
    expect(RD.ensure(S, R, 0.999, 3000)).toBe(true);
    expect(RD.ensure(S, R, 0.5, 3000, true)).toBe(true);
    S.inst = 'bass';
    expect(RD.ensure(S, R, 0, 3000)).toBe(true);
    expect(R.q!.clef).toBe('bass');
  });
});

describe('answering and keeping score', () => {
  it('name the note: the right name scores, the wrong one ends the streak and is written down', () => {
    const S = st({ inst: 'guitar' }),
      R = RD.newRead();
    RD.ensure(S, R, 0, 1000); // D4
    const before = RD.top(S, R, env).quiz!;
    expect(before.done).toBe(false);
    expect(before.answers.map(a => a.label)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(before.score!.placed.map(p => p.pos)).toEqual([-1]);
    RD.answerChip(S, R, 'D', 2500);
    expect(R).toMatchObject({ right: 1, total: 1, streak: 1 });
    expect(R.ans).toMatchObject({ ok: true, given: 'D' });
    expect(S.read.spots).toEqual({ 'guitar|treble|D4': [1, 0, 1500] });
    // a second press changes nothing
    RD.answerChip(S, R, 'E', 2600);
    expect(R.total).toBe(1);
    RD.ensure(S, R, 0, 5000, true);
    expect(R.ans).toBe(null);
    expect(R.q!.id).toBe('guitar|treble|E4'); // not D4 again
    RD.answerChip(S, R, 'F', 6000);
    expect(R).toMatchObject({ right: 1, total: 2, streak: 0 });
    expect(S.read.spots['guitar|treble|E4']).toEqual([1, 1, 0]);
    const top = RD.top(S, R, env).quiz!;
    expect(top.done).toBe(true);
    expect(top.answers.filter(a => a.state).map(a => [a.value, a.state])).toEqual([
      ['E', 'ok'],
      ['F', 'no']
    ]);
    expect(text(top.fb)).toContain('No: you said F. It is E, first line (the bottom line).');
    expect(top.tally).toBe('1 of 2 right · 0 in a row');
    // the answer is shown on the instrument too
    expect([...RD.stage(S, R, false).dots].filter(([, d]) => d.cls === 'rd-good').map(([k]) => k)).toEqual(['0:12', '1:7', '2:2']);
  });
  it('name the note in a key: the chips carry the sharps and flats of the notes asked', () => {
    const S = st({ inst: 'guitar' }, { acc: 'key' }, { key: 'A' }),
      R = RD.newRead();
    expect(RD.nameChips(S)).toEqual(['C#', 'D', 'E', 'F#', 'G#', 'A', 'B']);
    RD.ensure(S, R, 0, 0);
    expect(R.q!.id).toBe('guitar|treble|D4');
    R.q = { ...R.q!, m: 54, id: 'guitar|treble|F#4' };
    // the signature says the sharp: no sign beside the note
    expect(RD.top(S, R, env).quiz!.score!.placed.map(p => [p.pos, p.acc])).toEqual([[1, undefined]]);
    RD.answerChip(S, R, 'F', 100);
    expect(R.ans!.ok).toBe(false);
    RD.ensure(S, R, 0, 0, true);
    R.q = { ...R.q!, m: 54, id: 'guitar|treble|F#4' };
    RD.answerChip(S, R, 'F#', 100);
    expect(R.ans!.ok).toBe(true);
    S.read.acc = 'all';
    expect(RD.nameChips(S).length).toBe(12);
    S.read.acc = 'none';
    expect(RD.nameChips(S)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  });
  it('find it: any right place inside the position counts; the wrong pitch, or outside the position, does not', () => {
    const S = st({ inst: 'guitar' }, { drill: 'find', range: 'ledger' }),
      R = RD.newRead();
    const ask = () => {
      RD.ensure(S, R, 0, 0, true);
      R.q = { ...R.q!, m: 64, id: 'guitar|treble|E5' };
    };
    ask();
    RD.answerTap(S, R, '4:5', 900);
    expect(R.ans).toMatchObject({ ok: true, m: 64 });
    ask();
    RD.answerTap(S, R, '5:0', 900);
    expect(R.ans!.ok).toBe(true);
    ask();
    RD.answerTap(S, R, '5:1', 900);
    expect(R.ans).toMatchObject({ ok: false, m: 65 });
    // the same name an octave away is another note
    ask();
    RD.answerTap(S, R, '5:12', 900);
    expect(R.ans!.ok).toBe(false);
    S.read.pos = '5';
    ask();
    RD.answerTap(S, R, '5:0', 900);
    expect(R.ans!.ok).toBe(false);
    ask();
    RD.answerTap(S, R, '3:9', 900);
    expect(R.ans!.ok).toBe(true);
    // the answer is shown on the instrument: the right places green, the wrong tap red
    ask();
    RD.answerTap(S, R, '0:3', 900);
    const dots = [...RD.stage(S, R, false).dots].filter(([, d]) => /rd-(good|bad)/.test(d.cls || '')).map(([k, d]) => k + ' ' + d.cls);
    expect(dots.sort()).toEqual(['0:3 rd-bad', '3:9 rd-good', '4:5 rd-good'].sort());
    // before the answer the instrument gives nothing away
    ask();
    expect(RD.stage(S, R, false).dots.size).toBe(0);
    expect(R.total).toBe(7);
    // a chip does not answer this drill
    RD.answerChip(S, R, 'E', 900);
    expect(R.ans).toBe(null);
  });
  it('find it on the keyboard: only the key at that octave', () => {
    const S = st({ inst: 'keys' }, { drill: 'find' }),
      R = RD.newRead();
    RD.ensure(S, R, 0, 0);
    const m = R.q!.m;
    expect(RD.tapMidi(S, 'k:' + m)).toBe(m);
    RD.answerTap(S, R, 'k:' + (m + 12), 500);
    expect(R.ans!.ok).toBe(false);
    RD.ensure(S, R, 0, 0, true);
    RD.answerTap(S, R, 'k:' + R.q!.m, 500);
    expect(R.ans!.ok).toBe(true);
    expect([...RD.stage(S, R, false).dots].map(([k, d]) => k + ' ' + d.cls)).toEqual([R.q!.m + ' rd-good']);
  });
  it('name the key: all fifteen signatures, answered by their major key', () => {
    const S = st({ inst: 'bass' }, { drill: 'key' }),
      R = RD.newRead();
    expect(RD.SIGS.slice().sort((a, b) => a - b)).toEqual([-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7]);
    const seen = new Set<number>();
    for (let i = 0; i < 15; i++) {
      R.last = '';
      RD.ensure(S, R, (i + 0.5) / 15, 0, true);
      seen.add(R.q!.fifths);
    }
    expect(seen.size).toBe(15);
    R.q = { ...R.q!, fifths: -3, id: 'sig|-3' };
    R.ans = null;
    const q = RD.top(S, R, env).quiz!;
    expect(q.answers.map(a => a.label)).toEqual(['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'F', 'B♭', 'E♭', 'A♭', 'D♭', 'G♭', 'C♭']);
    expect(q.score!.placed.length).toBe(0);
    RD.answerChip(S, R, '3', 800);
    expect(R.ans!.ok).toBe(false);
    expect(S.read.spots['sig|-3']).toEqual([1, 1, 0]);
    const done = RD.top(S, R, env).quiz!;
    expect(text(done.fb)).toContain('No: you said A. E♭ major: 3 flats, B♭ E♭ A♭.');
    expect(text(done.fb)).toContain('Its relative minor is C minor.');
    expect(done.circle!.sectors.find(s => s.v === 'M:-3')!.cls).toContain('cur');
    RD.ensure(S, R, 0, 0, true);
    R.q = { ...R.q!, fifths: 4, id: 'sig|4' };
    RD.answerChip(S, R, '4', 800);
    expect(R.ans!.ok).toBe(true);
    expect(RD.stage(S, R, false).inst).toBe('none');
  });
  it('a slow right answer is remembered as slow; time away from the page is capped', () => {
    const S = st({ inst: 'guitar' }),
      R = RD.newRead();
    RD.ensure(S, R, 0, 0);
    RD.answerChip(S, R, 'D', 9000);
    expect(S.read.spots['guitar|treble|D4']).toEqual([1, 0, 9000]);
    RD.ensure(S, R, 0, 0, true);
    RD.answerChip(S, R, 'E', 3600000);
    expect(S.read.spots['guitar|treble|E4']).toEqual([1, 0, 20000]);
  });
  it('slow spots: what was missed or slow, worst first, for the instrument in hand', () => {
    const S = st({ inst: 'guitar' });
    S.read.spots = {
      'guitar|treble|D4': [5, 0, 5000], // quick and right: not listed
      'guitar|treble|B4': [4, 2, 3000],
      'guitar|treble|F#5': [2, 2, 0],
      'guitar|treble|E3': [2, 0, 12000], // right but slow
      'bass|bass|E2': [3, 3, 0],
      'sig|-3': [2, 1, 2000]
    };
    const sp = RD.slowSpots(S);
    expect(sp.map(s => s.label).slice(0, 1)).toEqual(['F♯ · fifth line (the top line)']);
    expect(sp.map(s => s.label).sort()).toEqual(
      [
        'F♯ · fifth line (the top line)',
        'B · third line (the middle line)',
        '3 flats · E♭ major',
        'E · under the third ledger line below the staff'
      ].sort()
    );
    const by = (l: string) => sp.find(s => s.label.startsWith(l))!;
    expect(by('F♯')).toMatchObject({ text: '2 of 2 missed', pct: 100 });
    expect(by('B')).toMatchObject({ text: '2 of 4 missed · 1.5 s', pct: 50 });
    expect(by('E ·')).toMatchObject({ text: '0 of 2 missed · 6.0 s', pct: 8 });
    expect(
      RD.slowSpots({ ...S, inst: 'bass' })
        .map(s => s.label)
        .sort()
    ).toEqual(['3 flats · E♭ major', 'E · first ledger line below the staff']);
    const R = RD.newRead();
    RD.ensure(S, R, 0, 0);
    expect(RD.top(S, R, env).quiz!.hasSpots).toBe(true);
    S.read.spots = {};
    expect(RD.slowSpots(S)).toEqual([]);
    expect(RD.top(S, R, env).quiz!.hasSpots).toBe(false);
  });
});
