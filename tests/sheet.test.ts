// Written arpeggios: writing one note by note, its root and intervals, the chord it spells, the order it plays in,
// moving it to another root, what stops it being shown, saved ones that are damaged, and how the page drives all that.
import { describe, it, expect } from 'vitest';
import * as SHT from '../src/sheet';
import * as ACTS from '../src/actions';
import * as CH from '../src/chrome';
import * as STG from '../src/stage';
import { T } from '../src/theory';
import { soundDefaults } from '../src/audio';
import { clone, DEF, cleanSaved, type AppState } from '../src/state';
import type { NowPlaying, Player } from '../src/play';

const GTR = T.TUNINGS.guitar[0],
  DROPD = T.TUNINGS.guitar[1],
  BASS = T.TUNINGS.bass[0];
const at = (inst: 'guitar' | 'bass' | 'keys', frets = 17, t = inst === 'bass' ? BASS : GTR): SHT.Place => ({
  inst,
  tun: inst === 'keys' ? null : t.id,
  open: inst === 'keys' ? null : t.midi,
  frets
});
/** A sheet written by tapping these places in turn. */
const write = (p: SHT.Place, keys: string[], over: Partial<SHT.Sheet> = {}): SHT.Sheet => {
  const sh = SHT.blank(p);
  keys.forEach(k => SHT.tap(sh, k));
  return Object.assign(sh, { id: 'w1', name: 'Mine' }, over);
};
// A minor seventh from the fifth fret of the low string, up and back down to where it began
const AM7 = ['0:5', '0:8', '1:7', '2:5', '2:7', '2:5', '1:7', '0:8', '0:5'];
const names = (sh: SHT.Sheet, p: SHT.Place, root: string) => SHT.notesOf(sh, p.open, root).map(n => n.name);
const ivs = (sh: SHT.Sheet, p: SHT.Place) => SHT.notesOf(sh, p.open, 'C').map(n => n.iv);

describe('writing a sheet', () => {
  it('a blank sheet is for the instrument set up now and has no notes or root', () => {
    const g = SHT.blank(at('guitar')),
      k = SHT.blank(at('keys'));
    expect([g.inst, g.tun, g.n, g.notes, g.root]).toEqual(['guitar', 'std', 6, [], 0]);
    expect([k.inst, k.tun, k.n]).toEqual(['keys', null, 0]);
    expect(SHT.rootPc(g, GTR.midi)).toBe(null);
    expect(SHT.notesOf(g, GTR.midi, 'C')).toEqual([]);
    expect(SHT.spells(g, GTR.midi)).toBe(null);
  });
  it('taps add notes in order; the same place may come again, but a tap on the last note takes it off', () => {
    const sh = SHT.blank(at('guitar'));
    expect(AM7.map(k => SHT.tap(sh, k))).toEqual(AM7.map(() => 'add'));
    expect(sh.notes).toEqual(AM7);
    expect(sh.fg).toEqual(AM7.map(() => 0));
    expect(SHT.tap(sh, '0:5')).toBe('del');
    expect(sh.notes).toEqual(AM7.slice(0, -1));
    expect(SHT.tap(sh, '0:5')).toBe('add');
    expect(sh.notes).toEqual(AM7);
  });
  it('holds no more notes than the most allowed', () => {
    const sh = SHT.blank(at('guitar'));
    for (let i = 0; i < SHT.SHEET_MAX.notes; i++) expect(SHT.tap(sh, i % 2 ? '0:3' : '0:5')).toBe('add');
    expect(SHT.tap(sh, '1:1')).toBe('full');
    expect(sh.notes.length).toBe(SHT.SHEET_MAX.notes);
  });
  it('undo takes the last note off, clear all of them, and any one can be removed', () => {
    const sh = write(at('guitar'), ['0:5', '1:7', '2:5', '2:7']);
    SHT.setFinger(sh, 1, 3);
    SHT.undo(sh);
    expect([sh.notes, sh.fg]).toEqual([
      ['0:5', '1:7', '2:5'],
      [0, 3, 0]
    ]);
    SHT.removeAt(sh, 0);
    expect([sh.notes, sh.fg]).toEqual([
      ['1:7', '2:5'],
      [3, 0]
    ]);
    SHT.removeAt(sh, 9);
    expect(sh.notes.length).toBe(2);
    SHT.clear(sh);
    expect([sh.notes, sh.fg, sh.root]).toEqual([[], [], 0]);
    SHT.undo(sh);
    expect(sh.notes).toEqual([]);
  });
  it('fingers are 1 to 4 on a neck and 1 to 5 on the keyboard, or none', () => {
    const g = write(at('guitar'), ['0:5', '1:7']),
      k = write(at('keys'), ['k:60', 'k:64']);
    SHT.setFinger(g, 0, 4);
    SHT.setFinger(g, 1, 5);
    SHT.setFinger(g, 7, 1);
    SHT.setFinger(k, 1, 5);
    expect([g.fg, k.fg]).toEqual([
      [4, 0],
      [0, 5]
    ]);
    SHT.setFinger(g, 0, 0);
    expect(g.fg).toEqual([0, 0]);
  });
});

describe('the root, the intervals and the chord', () => {
  it('the first note is the root; the notes are named and numbered from it (guitar)', () => {
    const p = at('guitar'),
      sh = write(p, AM7);
    expect(SHT.rootPc(sh, p.open)).toBe(9);
    expect(ivs(sh, p)).toEqual(['1', 'b3', '5', 'b7', '1', 'b7', '5', 'b3', '1']);
    expect(names(sh, p, 'A')).toEqual(['A', 'C', 'E', 'G', 'A', 'G', 'E', 'C', 'A']);
    expect((SHT.spells(sh, p.open) as { id: string }).id).toBe('m7');
    expect(SHT.ivsUsed(sh, p.open)).toEqual(['1', 'b3', '5', 'b7']);
    expect(SHT.notesOf(sh, p.open, 'A').map(n => n.root)).toEqual([true, false, false, false, false, false, false, false, false]);
    expect(SHT.notesOf(sh, p.open, 'A')[2]).toMatchObject({ key: '1:7', m: 52, s: 1, f: 7, semi: 7, k: T.kOf('5') });
  });
  it('another note can be made the root: the same notes are then something else', () => {
    const p = at('guitar'),
      sh = write(p, AM7);
    SHT.setRoot(sh, 1);
    expect(SHT.rootPc(sh, p.open)).toBe(0);
    expect((SHT.spells(sh, p.open) as { id: string }).id).toBe('6');
    expect(ivs(sh, p).slice(0, 4)).toEqual(['6', '1', '3', '5']);
    expect(names(sh, p, 'C').slice(0, 4)).toEqual(['A', 'C', 'E', 'G']);
    SHT.setRoot(sh, 40);
    expect(sh.root).toBe(1);
  });
  it('removing a note keeps the root on the note it was; removing the root gives it to the first note', () => {
    const sh = write(at('guitar'), ['0:5', '0:8', '1:7', '2:5']);
    SHT.setRoot(sh, 2);
    SHT.removeAt(sh, 0);
    expect([sh.root, sh.notes[sh.root]]).toEqual([1, '1:7']);
    SHT.removeAt(sh, 2);
    expect(sh.root).toBe(1);
    SHT.removeAt(sh, 1);
    expect([sh.root, sh.notes]).toEqual([0, ['0:8']]);
  });
  it('a bass arpeggio: a major triad over two octaves in standard tuning', () => {
    const p = at('bass'),
      sh = write(p, ['0:3', '1:2', '1:5', '2:5', '3:4', '3:7']);
    expect(SHT.rootPc(sh, p.open)).toBe(7);
    expect(names(sh, p, 'G')).toEqual(['G', 'B', 'D', 'G', 'B', 'D']);
    expect(SHT.notesOf(sh, p.open, 'G').map(n => n.m)).toEqual([31, 35, 38, 43, 47, 50]);
    expect((SHT.spells(sh, p.open) as { id: string }).id).toBe('maj');
  });
  it('on the keyboard: a diminished seventh is spelled with the chord’s own intervals', () => {
    const p = at('keys'),
      sh = write(p, ['k:60', 'k:63', 'k:66', 'k:69', 'k:72']);
    expect((SHT.spells(sh, null) as { id: string }).id).toBe('dim7');
    expect(ivs(sh, p)).toEqual(['1', 'b3', 'b5', 'bb7', '1']);
    expect(names(sh, p, 'C')).toEqual(['C', 'Eb', 'Gb', 'Bbb', 'C']);
    expect(SHT.notesOf(sh, null, 'C')[0].s).toBeUndefined();
  });
  it('notes that are no chord are "custom": no chord, plain interval names', () => {
    const p = at('keys'),
      sh = write(p, ['k:60', 'k:61', 'k:66']);
    expect(SHT.spells(sh, null)).toBe(null);
    expect(ivs(sh, p)).toEqual(['1', 'b2', 'b5']);
    expect(SHT.spells(write(p, ['k:60']), null)).toBe(null);
  });
  it('a flat root names its notes with flats, and the root keeps the spelling asked for when it is that pitch', () => {
    const p = at('guitar'),
      sh = write(p, ['0:6', '1:5', '1:8']);
    expect(SHT.rootName(10, 'Bb')).toBe('Bb');
    expect(SHT.rootName(10, 'A#')).toBe('A#');
    expect(SHT.rootName(10, 'C')).toBe(T.ROOTS[10][0]);
    expect(names(sh, p, 'Bb')).toEqual(['Bb', 'D', 'F']);
  });
  it('a place that is not on the instrument has no pitch', () => {
    expect(SHT.midiOf('6:3', GTR.midi)).toBe(null);
    expect(SHT.midiOf('k:60', GTR.midi)).toBe(null);
    expect(SHT.midiOf('1:3', null)).toBe(null);
    expect(SHT.midiOf('nonsense', null)).toBe(null);
    expect(SHT.midiOf('5:0', GTR.midi)).toBe(64);
    expect(SHT.midiOf('k:60', null)).toBe(60);
  });
});

describe('the order a run plays', () => {
  it('up is as written, down is backwards; a repeated pitch is played each time it was written', () => {
    expect(SHT.runOrder(5, 'up')).toEqual([0, 1, 2, 3, 4]);
    expect(SHT.runOrder(5, 'down')).toEqual([4, 3, 2, 1, 0]);
    const p = at('guitar'),
      o = SHT.openSheet(write(p, AM7));
    const run = SHT.runNotes(o, p, 'A', 'up');
    expect(run.map(n => n.key)).toEqual(AM7);
    expect(run.map(n => n.at)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(run.map(n => n.m)).toEqual([45, 48, 52, 55, 57, 55, 52, 48, 45]);
    expect(SHT.runNotes(o, p, 'A', 'down').map(n => n.at)).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });
  it('there and back turns round without playing the ends twice; once through, it ends where it began', () => {
    expect(SHT.runOrder(4, 'updown')).toEqual([0, 1, 2, 3, 2, 1]);
    expect(SHT.runOrder(4, 'updown', true)).toEqual([0, 1, 2, 3, 2, 1, 0]);
    expect(SHT.runOrder(4, 'downup')).toEqual([3, 2, 1, 0, 1, 2]);
    expect(SHT.runOrder(4, 'downup', true)).toEqual([3, 2, 1, 0, 1, 2, 3]);
  });
  it('the other patterns count along the written order', () => {
    expect(SHT.runOrder(4, 'thirds')).toEqual([0, 2, 1, 3]);
    expect(SHT.runOrder(4, 'pedal')).toEqual([0, 1, 0, 2, 0, 3]);
    expect(SHT.runOrder(1, 'updown', true)).toEqual([0]);
    expect(SHT.runOrder(0, 'up')).toEqual([]);
  });
  it('on the keyboard the run carries keys, not strings', () => {
    const p = at('keys'),
      run = SHT.runNotes(SHT.openSheet(write(p, ['k:60', 'k:64', 'k:67'])), p, 'C', 'up');
    expect(run).toEqual([
      { m: 60, key: 'k:60', at: 0 },
      { m: 64, key: 'k:64', at: 1 },
      { m: 67, key: 'k:67', at: 2 }
    ]);
  });
});

describe('moving it to another root', () => {
  it('moves every note the same number of frets along its string, the nearer way', () => {
    const sh = write(at('guitar'), AM7);
    const up = SHT.moveTo(sh, 0, 17) as { sheet: SHT.Sheet; by: number };
    expect(up.by).toBe(3);
    expect(up.sheet.notes.slice(0, 4)).toEqual(['0:8', '0:11', '1:10', '2:8']);
    expect(SHT.rootPc(up.sheet, GTR.midi)).toBe(0);
    expect(names(up.sheet, at('guitar'), 'C').slice(0, 4)).toEqual(['C', 'Eb', 'G', 'Bb']);
    const down = SHT.moveTo(sh, 7, 17) as { sheet: SHT.Sheet; by: number };
    expect(down.by).toBe(-2);
    expect(down.sheet.notes.slice(0, 3)).toEqual(['0:3', '0:6', '1:5']);
    expect(sh.notes).toEqual(AM7);
    expect(SHT.moveTo(sh, 9, 17)).toEqual({ sheet: sh, by: 0 });
  });
  it('goes the other way round when the nearer way would leave the neck', () => {
    // F is four frets below A, which would put the lowest note one fret below the nut: so it goes eight frets up
    const sh = write(at('guitar'), ['0:5', '1:3', '1:7']);
    expect((SHT.moveTo(sh, 5, 17) as { by: number }).by).toBe(8);
    // on a 12-fret neck E is five frets below A (too low) and seven above (a note would be past fret 12)
    expect(SHT.moveTo(write(at('guitar', 12), ['0:5', '1:3', '1:7']), 4, 12)).toBe(null);
  });
  it('every root it can move to keeps every note on the neck, and the chord it spells', () => {
    [
      write(at('guitar'), AM7),
      write(at('bass'), ['0:3', '1:2', '1:5', '2:5', '3:4', '3:7']),
      write(at('guitar', 17, DROPD), ['0:0', '1:2', '2:2'])
    ].forEach(sh => {
      const open = SHT.openOf(sh) as number[],
        was = SHT.spells(sh, open);
      for (let pc = 0; pc < 12; pc++) {
        const mv = SHT.moveTo(sh, pc, 17);
        if (!mv) continue;
        expect(SHT.rootPc(mv.sheet, open)).toBe(pc);
        mv.sheet.notes.forEach(k => {
          const c = SHT.parse(k) as { s: number; f: number };
          expect(c.f >= 0 && c.f <= 17 && c.s < sh.n).toBe(true);
        });
        expect(SHT.spells(mv.sheet, open)).toBe(was);
        expect(mv.sheet.fg).toEqual(sh.fg);
      }
    });
  });
  it('a shape with open strings moves up, and cannot move down', () => {
    const sh = write(at('guitar'), ['0:0', '1:2', '2:2']);
    expect((SHT.moveTo(sh, 5, 17) as { sheet: SHT.Sheet }).sheet.notes).toEqual(['0:1', '1:3', '2:3']);
    expect((SHT.moveTo(sh, 3, 17) as { by: number }).by).toBe(11);
    expect(SHT.shift(sh, -1, 17)).toBe(null);
    expect(SHT.shift(sh, 16, 17)).toBe(null);
  });
  it('on the keyboard it moves by keys, by an octave more when it must, and stays on the keyboard', () => {
    const lo = write(at('keys'), ['k:36', 'k:40', 'k:43']);
    expect((SHT.moveTo(lo, 11, 17) as { sheet: SHT.Sheet }).sheet.notes).toEqual(['k:47', 'k:51', 'k:54']);
    const wide = write(at('keys'), ['k:36', 'k:83']);
    expect(SHT.moveTo(wide, 1, 17)).toBe(null);
    expect(SHT.shift(lo, -1, 17)).toBe(null);
  });
  it('look: a saved sheet follows the root asked for; one being written stays put; one that cannot move says so', () => {
    const p = at('guitar', 12),
      sh = write(p, ['0:5', '1:3', '1:7']);
    const moved = SHT.look(SHT.openSheet(sh), p, 'Bb');
    expect([moved.root, moved.stuck, moved.sheet.notes]).toEqual(['Bb', null, ['0:6', '1:4', '1:8']]);
    expect(moved.notes.map(n => n.name)).toEqual(['Bb', 'Db', 'F']);
    const written = SHT.look(SHT.openSheet(sh, true), p, 'Bb');
    expect([written.root, written.sheet.notes]).toEqual(['A', ['0:5', '1:3', '1:7']]);
    const stuck = SHT.look(SHT.openSheet(sh), p, 'E');
    expect(stuck.sheet.notes).toEqual(sh.notes);
    expect(stuck.root).toBe('A');
    expect(stuck.stuck).toMatch(/Moved to E it would go off the neck/);
  });
});

describe('whether it can be shown', () => {
  it('only on the instrument, tuning and string count it was written for, with enough frets', () => {
    const sh = write(at('guitar'), ['0:5', '1:7', '2:14']);
    expect(SHT.problem(sh, at('guitar'))).toBe(null);
    expect(SHT.problem(sh, at('bass'))).toMatch(/written for the guitar, and the bass is on show/);
    expect(SHT.problem(sh, at('keys'))).toMatch(/keyboard is on show/);
    expect(SHT.problem(sh, at('guitar', 17, DROPD))).toMatch(/written in Standard tuning \(6 strings\)/);
    expect(SHT.problem(sh, at('guitar', 12))).toMatch(/up to fret 14, and this neck has 12 frets/);
    const b = write(at('bass'), ['0:3', '1:5']);
    expect(SHT.problem(b, at('bass', 17, T.TUNINGS.bass[2]))).toMatch(/Standard 4-string tuning \(4 strings\)/);
    expect(SHT.problem(write(at('keys'), ['k:60', 'k:64']), at('guitar'))).toMatch(/written for the keyboard/);
    expect(SHT.problem(SHT.blank(at('guitar')), at('keys'))).toBe(null);
  });
  it('a sheet that cannot be shown has no notes to draw or play, and says why in a few words in lists', () => {
    const sh = write(at('guitar'), AM7),
      o = SHT.openSheet(sh);
    const L = SHT.look(o, at('bass'), 'A');
    expect([L.notes, L.root, !!L.problem]).toEqual([[], null, true]);
    expect(SHT.runNotes(o, at('bass'), 'A', 'up')).toEqual([]);
    expect(SHT.misfit(sh, at('guitar'))).toBe('');
    expect(SHT.misfit(sh, at('bass'))).toBe('for guitar');
    expect(SHT.misfit(sh, at('guitar', 17, DROPD))).toBe('Standard tuning');
    expect(SHT.misfit(write(at('guitar'), ['0:15', '1:14']), at('guitar', 12))).toBe('needs more frets');
    expect(SHT.describe(sh)).toBe('Guitar, standard · 9 notes · frets 5–8');
    expect(SHT.describe(write(at('keys'), ['k:60']))).toBe('Keys · 1 note');
  });
});

describe('names and copies', () => {
  it('a name another sheet has gets a number; the sheet being renamed may keep its own', () => {
    const list = [write(at('guitar'), AM7, { id: 'a', name: 'Sweep' }), write(at('guitar'), AM7, { id: 'b', name: 'sweep 2' })];
    expect(SHT.freeName('Sweep', list)).toBe('Sweep 3');
    expect(SHT.freeName('Sweep', list, 'a')).toBe('Sweep');
    expect(SHT.freeName('  ', list)).toBe('My arpeggio');
    expect(SHT.freeName('x'.repeat(80), list).length).toBe(SHT.SHEET_MAX.name);
  });
  it('a copy has its own id and name and its own notes', () => {
    const a = write(at('guitar'), AM7, { id: 'a', name: 'Sweep' }),
      c = SHT.copyOf(a, [a], 'c', 5);
    expect([c.id, c.name, c.at, c.notes]).toEqual(['c', 'Sweep copy', 5, AM7]);
    c.notes.pop();
    expect(a.notes).toEqual(AM7);
    expect(SHT.copyOf(a, [a, c], 'd', 6).name).toBe('Sweep copy 2');
  });
  it('dots played more than once carry their numbers', () => {
    expect(SHT.orderLabel([1])).toBe('1');
    expect(SHT.orderLabel([1, 9])).toBe('1,9');
    expect(SHT.orderLabel([2, 6, 10])).toBe('2,6+');
  });
});

describe('saved sheets that are damaged are left out', () => {
  const good = { id: 'w1', name: 'Mine', inst: 'guitar', tun: 'std', n: 6, notes: AM7, fg: AM7.map(() => 0), root: 0, at: 5 };
  it('a whole one comes back as it was', () => {
    expect(SHT.cleanSheets([good])).toEqual([good]);
    expect(cleanSaved({ sheets: [good] }).sheets).toEqual([good]);
    expect(cleanSaved({}).sheets).toEqual([]);
  });
  it('anything that is not a sheet is dropped', () => {
    const bad: unknown[] = [
      null,
      7,
      'x',
      [],
      {},
      { ...good, id: '' },
      { ...good, id: 9 },
      { ...good, id: 'x'.repeat(41) },
      { ...good, name: '   ' },
      { ...good, name: null },
      { ...good, inst: 'banjo' },
      { ...good, tun: 'nope' },
      { ...good, tun: 'std5' },
      { ...good, notes: [] },
      { ...good, notes: 'none' },
      { ...good, notes: ['0:5', 5] },
      { ...good, notes: ['0:5', '6:2'] },
      { ...good, notes: ['0:5', '1:25'] },
      { ...good, notes: ['0:5', 'k:60'] },
      { ...good, notes: ['0:5', '-1:3'] },
      { ...good, notes: ['0:5', '1:3:2'] },
      { ...good, notes: Array.from({ length: SHT.SHEET_MAX.notes + 1 }, () => '0:5') },
      { ...good, inst: 'keys', tun: null, notes: ['k:60', 'k:20'] },
      { ...good, inst: 'keys', tun: null, notes: ['k:60', '1:2'] },
      { ...good, inst: 'bass', tun: 'std4', notes: ['0:3', '4:2'] }
    ];
    expect(SHT.cleanSheets(bad)).toEqual([]);
    expect(SHT.cleanSheets([bad[5], good, bad[12]])).toEqual([good]);
    expect(SHT.cleanSheets('nope')).toEqual([]);
    expect(SHT.cleanSheets({ 0: good })).toEqual([]);
  });
  it('small faults are mended: fingers, the root, the string count, a long name, the time', () => {
    const sh = SHT.cleanSheets([{ ...good, fg: [9, 'x', 2], root: 99, n: 40, name: 'n'.repeat(90), at: 'then', extra: { deep: 1 } }])[0];
    expect(sh.fg).toEqual([0, 0, 2, 0, 0, 0, 0, 0, 0]);
    expect([sh.root, sh.n, sh.name.length, sh.at]).toEqual([0, 6, SHT.SHEET_MAX.name, 0]);
    expect(Object.keys(sh).sort()).toEqual(['at', 'fg', 'id', 'inst', 'n', 'name', 'notes', 'root', 'tun']);
    const k = SHT.cleanSheets([{ id: 'k', name: 'Keys', inst: 'keys', tun: 'std', n: 6, notes: ['k:60', 'k:64'], fg: [1, 5] }])[0];
    expect([k.tun, k.n, k.fg, k.root]).toEqual([null, 0, [1, 5], 0]);
  });
  it('two with one id: the first is kept; and no more than the most allowed', () => {
    expect(SHT.cleanSheets([good, { ...good, name: 'Twin' }]).map(x => x.name)).toEqual(['Mine']);
    const many = Array.from({ length: SHT.SHEET_MAX.count + 20 }, (_, i) => ({ ...good, id: 'w' + i }));
    expect(SHT.cleanSheets(many).length).toBe(SHT.SHEET_MAX.count);
  });
});

/* ---------------- the page: actions, the dropdown, the instrument ---------------- */
const state = (over: Partial<AppState> = {}): AppState => Object.assign(clone(DEF), { view: 'arpeggios' }, over);
function page(S: AppState, sheets: SHT.Sheet[] = []) {
  const log: unknown[][] = [],
    kept: Record<string, unknown> = {};
  const now: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
  const M = ACTS.newSession(S, { shapes: [], arps: [], progs: [], grooves: [], sounds: [], sheets });
  const quiet = new Proxy({}, { get: () => () => undefined });
  const A = {
    init: () => true,
    now: () => 0,
    play: (ms: number[]) => {
      log.push(['play', ms]);
    },
    soundDefaults
  };
  const P = Object.assign(Object.create(quiet), {
    now,
    stopAll: () => {
      log.push(['stopAll']);
      now.playing = null;
      now.run = null;
    }
  }) as Player;
  let tick = 1000;
  const X = ACTS.createActions(M, Object.assign(Object.create(quiet), A), P, {
    ...(quiet as ACTS.ActHost),
    toast: m => {
      log.push(['toast', m]);
    },
    save: () => undefined,
    keep: (k, l) => {
      kept[k] = JSON.parse(JSON.stringify(l));
    },
    go: () => undefined,
    later: () => undefined,
    clock: () => tick++,
    rand: () => 'abcd',
    echo: quiet as ACTS.ActHost['echo']
  });
  const run = (name: string, v = '') => X.ACT[name](v, { dataset: {} });
  const toasts = () => log.filter(l => l[0] === 'toast').map(l => l[1]);
  const played = () => log.filter(l => l[0] === 'play').map(l => (l[1] as number[])[0]);
  return { M, S, X, run, log, kept, now, toasts, played };
}
const idle: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [] };
const arpSelect = (S: AppState, M: ACTS.Session) =>
  CH.roots(S, M).selects.find(s => s.id === 'rarp') as { value: string; options: unknown[] };
const group = (S: AppState, M: ACTS.Session, label: string) =>
  (
    (arpSelect(S, M).options.find(o => !Array.isArray(o) && (o as { label: string }).label === label) || { items: [] }) as {
      items: [string, string][];
    }
  ).items;

describe('writing one on the page', () => {
  it('with no written arpeggio the page is as it was, plus “New blank”', () => {
    const p = page(state());
    expect(p.M.sheet).toBe(null);
    expect(CH.roots(p.S, p.M).toggles).toEqual([{ action: 'shtnew', label: 'New blank', on: false }]);
    expect(CH.roots(p.S, p.M).roots.length).toBe(12);
    expect(CH.roots(p.S, p.M).selects.map(s => s.field)).toEqual(['Arpeggio', 'Position', 'Shape width']);
    expect(group(p.S, p.M, 'My arpeggios')).toEqual([]);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, null)).toEqual(STG.stage(p.S, idle));
    expect(CH.roots(state({ view: 'scales' }), p.M).toggles.some(t => t.action === 'shtnew')).toBe(false);
  });
  it('New blank: an empty neck, the dots numbering the order, no root buttons; taps write it and are heard', () => {
    const p = page(state({ lab: 'iv' }));
    p.run('shtnew');
    const o = p.M.sheet as SHT.SheetOpen;
    expect([o.edit, o.cur.notes, o.cur.inst, p.S.lab]).toEqual([true, [], 'guitar', 'seq']);
    let v = STG.stage(p.S, idle, -1, undefined, undefined, o);
    expect([v.inst, v.dots.size, v.head.title, v.head.sub]).toEqual(['neck', 0, 'New arpeggio', 'a blank sheet']);
    expect(CH.roots(p.S, p.M).roots).toEqual([]);
    expect(CH.roots(p.S, p.M).selects.map(s => s.field)).toEqual(['Arpeggio']);
    expect(arpSelect(p.S, p.M).value).toBe('w:');
    expect(group(p.S, p.M, 'My arpeggios')).toEqual([['w:', 'New arpeggio (not saved)']]);
    AM7.forEach(k => p.run('shttap', k));
    expect(o.cur.notes).toEqual(AM7);
    expect(p.played()).toEqual([45, 48, 52, 55, 57, 55, 52, 48, 45]);
    expect(p.S.root).toBe('A');
    v = STG.stage(p.S, idle, -1, undefined, undefined, o);
    expect(v.dots.size).toBe(5);
    expect(v.dots.get('0:5')).toMatchObject({ st: 'on', lab: '1,9', hi: true, cls: 'sm' });
    expect(v.dots.get('2:7')).toMatchObject({ st: 'on', lab: '5', hi: false });
    expect(v.dots.get('1:7')).toMatchObject({ lab: '3,7' });
    expect(v.head.sub).toBe('a new arpeggio, not saved yet · root A · spells Am7 · 9 notes');
    expect(v.head.pills.map(x => x.note + x.iv)).toEqual(['A1', 'C♭3', 'E5', 'G♭7']);
    expect(v.acts.map(a => (a as { action?: string }).action)).toEqual(['playarp', 'rpat', 'rspeed', 'rswing', 'rloop', undefined]);
    // the last note again takes it off, silently
    p.run('shttap', '0:5');
    expect([o.cur.notes.length, p.played().length]).toEqual([8, 9]);
    p.run('shtundo');
    expect(o.cur.notes.length).toBe(7);
    p.run('shtclear');
    expect(o.cur.notes).toEqual([]);
  });
  it('the dots show notes, intervals or fingers by the Dots choice', () => {
    const p = page(state());
    p.run('shtnew');
    ['0:5', '0:8', '1:7'].forEach(k => p.run('shttap', k));
    const o = p.M.sheet as SHT.SheetOpen,
      labs = () => {
        const d = STG.stage(p.S, idle, -1, undefined, undefined, o).dots;
        return ['0:5', '0:8', '1:7'].map(k => (d.get(k) as { lab: string }).lab);
      };
    p.run('lab', 'note');
    expect(labs()).toEqual(['A', 'C', 'E']);
    p.run('lab', 'iv');
    expect(labs()).toEqual(['1', '♭3', '5']);
    p.run('shtsel', '1');
    p.run('shtfing', '4');
    p.run('lab', 'fing');
    expect(labs()).toEqual(['1', '4', '5']);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, o).dots.get('0:8')).toMatchObject({ ring: true });
  });
  it('a note picked in the list can be made the root, given a finger, or removed', () => {
    const p = page(state());
    p.run('shtnew');
    ['0:5', '0:8', '1:7', '2:5'].forEach(k => p.run('shttap', k));
    const o = p.M.sheet as SHT.SheetOpen,
      bar = () => SHT.bar(o, STG.sheetPlace(p.S), p.S.root, false, -1);
    expect(bar().notes.map(n => [n.n, n.name, n.iv, n.root])).toEqual([
      ['1', 'A', '1', true],
      ['2', 'C', '♭3', false],
      ['3', 'E', '5', false],
      ['4', 'G', '♭7', false]
    ]);
    expect(bar().pick).toBe(null);
    p.run('shtsel', '1');
    expect((bar().pick as { label: string }).label).toBe('Note 2: C, string 6 fret 8');
    p.run('shtroot');
    expect([o.cur.root, p.S.root]).toEqual([1, 'C']);
    expect(bar().notes.map(n => n.iv)).toEqual(['6', '1', '3', '5']);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, o).head.sub).toMatch(/root C · spells C6/);
    p.run('shtfing', '2');
    expect(o.cur.fg).toEqual([0, 2, 0, 0]);
    expect(bar().notes[1].finger).toBe('2');
    p.run('shtdel');
    expect([o.cur.notes, o.cur.root, o.sel, p.S.root]).toEqual([['0:5', '1:7', '2:5'], 0, -1, 'A']);
    p.run('shtsel', '2');
    p.run('shtsel', '2');
    expect(o.sel).toBe(-1);
  });
  it('Save needs two notes; it names it, keeps it, lists it under My arpeggios and shows it', () => {
    const p = page(state());
    p.run('shtnew');
    p.run('shttap', '0:5');
    expect(SHT.bar(p.M.sheet as SHT.SheetOpen, STG.sheetPlace(p.S), p.S.root, false, -1).canSave).toBe(false);
    p.run('shtsave');
    expect(p.M.sheets).toEqual([]);
    AM7.slice(1).forEach(k => p.run('shttap', k));
    p.run('shtname', 'Sweep in A');
    p.run('shtsave');
    expect(p.M.sheets.length).toBe(1);
    const sh = p.M.sheets[0];
    expect([sh.name, sh.inst, sh.tun, sh.n, sh.notes, sh.root]).toEqual(['Sweep in A', 'guitar', 'std', 6, AM7, 0]);
    expect(p.kept.sheets).toEqual([sh]);
    expect(SHT.cleanSheets(p.kept.sheets)).toEqual([sh]);
    expect(p.toasts()).toEqual(['Saved “Sweep in A”']);
    const o = p.M.sheet as SHT.SheetOpen;
    expect([o.edit, o.cur.id]).toEqual([false, sh.id]);
    expect(group(p.S, p.M, 'My arpeggios')).toEqual([['w:' + sh.id, 'Sweep in A']]);
    expect(arpSelect(p.S, p.M).value).toBe('w:' + sh.id);
    expect(CH.roots(p.S, p.M).roots.length).toBe(12);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, o).head).toMatchObject({ title: 'Sweep in A', kind: 'arpeggio' });
  });
  it('with no name typed it is named for the chord it spells, and a name in use gets a number', () => {
    const p = page(state());
    [0, 1].forEach(() => {
      p.run('shtnew');
      AM7.forEach(k => p.run('shttap', k));
      p.run('shtsave');
    });
    expect(p.M.sheets.map(x => x.name)).toEqual(['Am7 arpeggio', 'Am7 arpeggio 2']);
    expect(new Set(p.M.sheets.map(x => x.id)).size).toBe(2);
  });
  it('a saved one follows the root along the neck, and says so when it cannot', () => {
    const sh = write(at('guitar'), AM7, { id: 'wa', name: 'Sweep' });
    const p = page(state({ root: 'E', frets: 12 }), [sh]);
    p.run('arp', 'w:wa');
    const o = p.M.sheet as SHT.SheetOpen;
    expect([p.S.root, o.edit]).toEqual(['A', false]);
    const dots = () => [...STG.stage(p.S, idle, -1, undefined, undefined, o).dots.keys()];
    expect(dots()).toEqual(['0:5', '0:8', '1:7', '2:5', '2:7']);
    p.run('root', '0');
    expect(dots()).toEqual(['0:8', '0:11', '1:10', '2:8', '2:10']);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, o).head.sub).toMatch(/root C · spells Cm7/);
    expect(p.M.sheets[0].notes).toEqual(AM7);
    // E♭: six frets up would pass fret 12, six down would pass the nut
    p.run('root', '3');
    expect(dots()).toEqual(['0:5', '0:8', '1:7', '2:5', '2:7']);
    expect(SHT.bar(o, STG.sheetPlace(p.S), p.S.root, true, -1).note).toMatch(/Moved to E♭ it would go off the neck.*in A\./);
    expect(SHT.runNotes(o, STG.sheetPlace(p.S), p.S.root, 'up').map(n => n.key)).toEqual(AM7);
  });
  it('edit, rename and save again replaces it; Cancel puts it back as saved', () => {
    const sh = write(at('guitar'), AM7, { id: 'wa', name: 'Sweep' });
    const p = page(state(), [sh]);
    p.run('arp', 'w:wa');
    p.run('root', '0');
    p.run('shtedit');
    let o = p.M.sheet as SHT.SheetOpen;
    expect([o.edit, p.S.root]).toEqual([true, 'A']);
    p.run('shttap', '3:5');
    p.run('shtcancel');
    o = p.M.sheet as SHT.SheetOpen;
    expect([o.edit, o.cur.notes, p.M.sheets[0].notes]).toEqual([false, AM7, AM7]);
    p.run('shtedit');
    p.run('shttap', '3:5');
    p.run('shtname', 'Sweep, longer');
    p.run('shtsave');
    expect(p.M.sheets.map(x => [x.id, x.name, x.notes.length])).toEqual([['wa', 'Sweep, longer', 10]]);
    expect(p.toasts().pop()).toBe('Updated “Sweep, longer”');
  });
  it('a new one that is cancelled is dropped; choosing a stock arpeggio leaves the sheet', () => {
    const p = page(state());
    p.run('shtnew');
    p.run('shttap', '0:5');
    p.run('shtcancel');
    expect([p.M.sheet, p.M.sheets]).toEqual([null, []]);
    p.run('shtnew');
    p.run('arp', 'maj7');
    expect([p.M.sheet, p.S.arp]).toEqual([null, 'maj7']);
  });
  it('Duplicate keeps a copy beside it; Delete asks first, and Keep leaves it', () => {
    const sh = write(at('guitar'), AM7, { id: 'wa', name: 'Sweep' });
    const p = page(state(), [sh]);
    p.run('arp', 'w:wa');
    p.run('shtdup');
    expect(p.M.sheets.map(x => x.name)).toEqual(['Sweep', 'Sweep copy']);
    const o = p.M.sheet as SHT.SheetOpen;
    expect(o.cur.id).toBe(p.M.sheets[1].id);
    p.run('shtdelete');
    expect(p.M.sheets.length).toBe(2);
    p.run('shtask');
    expect(SHT.bar(o, STG.sheetPlace(p.S), p.S.root, true, -1).ask).toBe(true);
    p.run('shtkeep');
    expect([o.ask, p.M.sheets.length]).toEqual([false, 2]);
    p.run('shtask');
    p.run('shtdelete');
    expect([p.M.sheet, p.M.sheets.map(x => x.name), (p.kept.sheets as unknown[]).length]).toEqual([null, ['Sweep'], 1]);
    expect(p.toasts().pop()).toBe('Deleted “Sweep copy”');
  });
  it('one written for another tuning or instrument is listed with the reason and not drawn; one tap sets the instrument up for it', () => {
    const sh = write(at('guitar', 17, DROPD), ['0:0', '1:2', '2:2', '2:19'], { id: 'wd', name: 'Low D' });
    const p = page(state(), [sh]);
    expect(group(p.S, p.M, 'My arpeggios')).toEqual([['w:wd', 'Low D (Drop D tuning)']]);
    p.run('arp', 'w:wd');
    const o = p.M.sheet as SHT.SheetOpen,
      v = STG.stage(p.S, idle, -1, undefined, undefined, o);
    expect([v.dots.size, v.acts.length]).toEqual([0, 1]);
    const b = SHT.bar(o, STG.sheetPlace(p.S), p.S.root, true, -1);
    expect(b.problem).toMatch(/written in Drop D tuning \(6 strings\)/);
    expect([b.fix, b.notes]).toEqual(['Set up the guitar for it', []]);
    expect(CH.roots(p.S, p.M).roots).toEqual([]);
    p.run('shtedit');
    expect(o.edit).toBe(false);
    p.run('shtfit');
    expect([p.S.tun.guitar, p.S.frets, p.S.root]).toEqual(['dropd', 22, 'D']);
    expect(STG.stage(p.S, idle, -1, undefined, undefined, o).dots.size).toBe(4);
    p.S.inst = 'keys';
    expect(group(p.S, p.M, 'My arpeggios')).toEqual([['w:wd', 'Low D (for guitar)']]);
    expect(SHT.bar(o, STG.sheetPlace(p.S), p.S.root, true, -1).problem).toMatch(/written for the guitar, and the keyboard is on show/);
    p.run('shtfit');
    expect(p.S.inst).toBe('guitar');
  });
  it('on bass and on the keyboard: written, saved and shown the same way', () => {
    const b = page(state({ inst: 'bass' }));
    b.run('shtnew');
    ['0:3', '1:2', '1:5', '2:5'].forEach(k => b.run('shttap', k));
    b.run('shtsave');
    expect([b.M.sheets[0].inst, b.M.sheets[0].tun, b.M.sheets[0].n, b.M.sheets[0].name]).toEqual(['bass', 'std4', 4, 'G arpeggio']);
    const k = page(state({ inst: 'keys' }));
    k.run('shtnew');
    ['k:60', 'k:64', 'k:67', 'k:72', 'k:67', 'k:64', 'k:60'].forEach(x => k.run('shttap', x));
    const o = k.M.sheet as SHT.SheetOpen,
      v = STG.stage(k.S, idle, -1, undefined, undefined, o);
    expect(v.inst).toBe('keys');
    expect([...v.dots.keys()]).toEqual([60, 64, 67, 72]);
    expect(v.dots.get(60)).toMatchObject({ lab: '1,7', hi: true });
    expect(k.played()).toEqual([60, 64, 67, 72, 67, 64, 60]);
    k.run('shtsave');
    expect([k.M.sheets[0].inst, k.M.sheets[0].tun, k.M.sheets[0].n, k.M.sheets[0].name]).toEqual(['keys', null, 0, 'C arpeggio']);
    k.run('root', '2');
    expect([...STG.stage(k.S, idle, -1, undefined, undefined, k.M.sheet).dots.keys()]).toEqual([62, 66, 69, 74]);
  });
  it('a blank sheet takes the instrument on show when its first note is written', () => {
    const p = page(state());
    p.run('shtnew');
    p.S.inst = 'bass';
    p.run('shttap', '0:3');
    const o = p.M.sheet as SHT.SheetOpen;
    expect([o.cur.inst, o.cur.tun, o.cur.n, o.cur.notes]).toEqual(['bass', 'std4', 4, ['0:3']]);
    // a place the instrument does not have is not written
    p.run('shttap', '5:3');
    p.run('shttap', 'k:60');
    expect(o.cur.notes).toEqual(['0:3']);
  });
  it('the note sounding is lit on the instrument and in the list', () => {
    const sh = write(at('guitar'), AM7, { id: 'wa', name: 'Sweep' });
    const p = page(state(), [sh]);
    p.run('arp', 'w:wa');
    const o = p.M.sheet as SHT.SheetOpen,
      seq = SHT.runNotes(o, STG.sheetPlace(p.S), p.S.root, 'up');
    const now: NowPlaying = { ...idle, playing: 'run', run: { kind: 'arp', seq, i: 3, once: true } };
    const v = STG.stage(p.S, now, -1, undefined, undefined, o);
    expect([...v.dots].filter(([, d]) => d.now).map(([k]) => k)).toEqual(['2:5']);
    expect(SHT.bar(o, STG.sheetPlace(p.S), p.S.root, true, seq[3].at).notes.map(n => n.now)).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false
    ]);
    expect((v.acts[0] as { label: string }).label).toBe('Stop');
  });
  it('the Repertoire lists the written ones, and opens one on the Arpeggios page', () => {
    const sh = write(at('guitar'), AM7, { id: 'wa', name: 'Sweep' });
    const p = page(state({ view: 'chords' }), [sh]);
    p.run('repsheet', 'nope');
    expect(p.M.sheet).toBe(null);
    p.run('repsheet', 'wa');
    expect([p.S.view, (p.M.sheet as SHT.SheetOpen).cur.id, p.M.page]).toEqual(['arpeggios', 'wa', '']);
  });
  it('no more are kept than the most allowed', () => {
    const many = Array.from({ length: SHT.SHEET_MAX.count }, (_, i) => write(at('guitar'), AM7, { id: 'w' + i, name: 'S' + i }));
    const p = page(state(), many);
    p.run('shtnew');
    AM7.forEach(k => p.run('shttap', k));
    p.run('shtsave');
    expect(p.M.sheets.length).toBe(SHT.SHEET_MAX.count);
    expect(p.toasts().pop()).toMatch(/the most Studio keeps/);
    p.run('arp', 'w:w3');
    p.run('shtdup');
    expect(p.M.sheets.length).toBe(SHT.SHEET_MAX.count);
  });
});
