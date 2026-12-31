// Saved settings and the fixed data tables: defaults are sound, and old or damaged saves load into a usable state.
import { describe, it, expect } from 'vitest';
import { T } from '../src/theory';
import { SOUNDS } from '../src/audio';
import { DEF, loadState, clone } from '../src/state';
import {
  GROOVES,
  PRESETS,
  FEELS,
  CATS,
  TRACKS,
  parseProg,
  PSECTIONS,
  DTABS,
  SYSTEMS,
  RUN_PATS,
  LPATS,
  BASSLINES,
  COMPS,
  SWINGS,
  SPEEDS,
  KEYMODES
} from '../src/data';

describe('data tables', () => {
  it('reads Roman-numeral progressions', () => {
    expect(parseProg('I V vi IV')).toEqual([
      [0, 'maj', 4],
      [7, 'maj', 4],
      [9, 'min', 4],
      [5, 'maj', 4]
    ]);
    expect(parseProg('ii7 V7:2 bVII #iv°7')).toEqual([
      [2, 'm7', 4],
      [7, '7', 2],
      [10, 'maj', 4],
      [6, 'dim7', 4]
    ]);
    expect(() => parseProg('I Vxyz')).toThrow();
    expect(() => parseProg('H')).toThrow();
  });
  it('every library progression uses known chord types, modes and a known style', () => {
    expect(PRESETS.length).toBeGreaterThan(40);
    expect(new Set(PRESETS.map(p => p.name)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      expect(CATS, p.name).toContain(p.cat);
      expect(
        KEYMODES.some(k => k[0] === p.mode),
        p.name + ' mode ' + p.mode
      ).toBe(true);
      for (const [semi, q, b] of p.items) {
        expect(T.CH[q], p.name + ' ' + q).toBeDefined();
        expect(semi).toBeGreaterThanOrEqual(0);
        expect(semi).toBeLessThan(12);
        expect(b).toBeGreaterThan(0);
      }
    }
  });
  it('every style names a real groove, bass line and strumming style', () => {
    for (const [cat, f] of Object.entries(FEELS)) {
      if (f.g !== null)
        expect(
          GROOVES.some(g => g.name === f.g),
          cat + ' groove ' + f.g
        ).toBe(true);
      expect(
        BASSLINES.some(b => b[0] === f.bass),
        cat
      ).toBe(true);
      expect(
        COMPS.some(c => c[0] === f.gc),
        cat
      ).toBe(true);
      expect(
        COMPS.some(c => c[0] === f.kc),
        cat
      ).toBe(true);
    }
    for (const p of PRESETS)
      if (p.feel.g !== null)
        expect(
          GROOVES.some(g => g.name === p.feel.g),
          p.name
        ).toBe(true);
  });
  it('grooves have a full row for every drum voice', () => {
    expect(new Set(GROOVES.map(g => g.name)).size).toBe(GROOVES.length);
    for (const g of GROOVES) {
      expect([12, 16]).toContain(g.steps);
      for (const [id] of TRACKS) {
        expect(g.tracks[id], g.name + ' ' + id).toHaveLength(g.steps);
        for (const v of g.tracks[id]) expect([0, 1, 2]).toContain(v);
      }
      expect(
        Object.values(g.tracks).some(t => t.some(v => v > 0)),
        g.name
      ).toBe(true);
      expect(g.swing).toBeGreaterThanOrEqual(0);
      expect(g.swing).toBeLessThanOrEqual(0.6);
    }
  });
  it('run patterns for Scales and Arpeggios leave out the custom one', () => {
    expect(RUN_PATS).toHaveLength(LPATS.length - 1);
    expect(RUN_PATS.some(p => p[0] === 'custom')).toBe(false);
    expect(SWINGS[0]).toEqual([0, 'Straight']);
    expect(SWINGS.at(-1)![0]).toBe(0.5);
    expect(SPEEDS.map(s => s[0])).toEqual(['slow', 'med', 'fast']);
  });
});

describe('default settings', () => {
  it('point at things that exist', () => {
    expect(T.CH[DEF.chord]).toBeDefined();
    expect(T.SC[DEF.scale]).toBeDefined();
    expect(T.CH[DEF.arp]).toBeDefined();
    expect(T.TUNINGS.guitar.some(t => t.id === DEF.tun.guitar)).toBe(true);
    expect(T.TUNINGS.bass.some(t => t.id === DEF.tun.bass)).toBe(true);
    expect(DEF.prog.items.map(i => i.q)).toEqual(['maj7', 'm7', 'm7', '7']); // I–vi–ii–V
    expect(DEF.prog.items.map(i => i.semi)).toEqual([0, 9, 2, 7]);
    for (const p of ['guitar', 'bass', 'keys', 'drums'] as const) expect(SOUNDS[p].some(s => s[0] === DEF.sound[p].preset)).toBe(true);
    expect(PSECTIONS.some(s => s[0] === DEF.prog.ptab)).toBe(true);
    expect(SYSTEMS.some(s => s[0] === DEF.ssys)).toBe(true);
    expect(Object.keys(DTABS)).toEqual(['chords', 'scales', 'arpeggios', 'rhythm']);
  });
});

describe('loading a save', () => {
  it('nothing saved gives the defaults, as a separate copy', () => {
    const s = loadState(null);
    expect(s).toEqual(DEF);
    expect(s).not.toBe(DEF);
    expect(s.prog.items).not.toBe(DEF.prog.items);
    expect(loadState(undefined)).toEqual(DEF);
  });
  it('keeps what was saved and fills in what is missing', () => {
    const s = loadState({ root: 'F#', frets: 22, lefty: true, rswing: 0.3, prog: { key: 'G', tempo: 140 }, tun: { guitar: 'dadgad' } });
    expect(s.root).toBe('F#');
    expect(s.frets).toBe(22);
    expect(s.lefty).toBe(true);
    expect(s.rswing).toBe(0.3);
    expect(s.prog.key).toBe('G');
    expect(s.prog.tempo).toBe(140);
    expect(s.prog.bass).toBe(DEF.prog.bass);
    expect(s.prog.items).toEqual(DEF.prog.items);
    expect(s.tun).toEqual({ guitar: 'dadgad', bass: 'std4' });
  });
  it('round-trips a full state', () => {
    const a = loadState({
      root: 'Bb',
      scale: 'lydian',
      prog: { psel: ['p-mix'], ptab: 'p-mix', mix: { master: 0.5, bass: { v: 0.2, m: true } } },
      dsel: { scales: ['saved'] },
      drawer: 'open',
      dh: 0.5
    });
    expect(loadState(clone(a))).toEqual(a);
    expect(a.prog.mix.master).toBe(0.5);
    expect(a.prog.mix.bass).toEqual({ v: 0.2, m: true, s: false });
    expect(a.prog.mix.guitar).toEqual(DEF.prog.mix.guitar);
    expect(a.dsel).toEqual({ scales: ['saved'] });
    expect(a.drawer).toBe('open');
  });
  it('one section shows at a time: older saves with several, or none, keep one', () => {
    expect(loadState({ prog: { ptab: 'p-lib' } }).prog.psel).toEqual(['p-lib']);
    expect(loadState({ prog: { ptab: 'gone' } }).prog.psel).toEqual(['p-prog']);
    expect(loadState({ prog: { psel: ['p-lib', 'gone'] } }).prog.psel).toEqual(['p-lib']);
    expect(loadState({ prog: { psel: ['p-prog', 'p-lib'], ptab: 'p-lib' } }).prog.psel).toEqual(['p-lib']);
    // sections that moved (mix and backing to the Rig pages, ideas and build to the pop-up, saved to the Repertoire) fall back to the progression
    expect(loadState({ prog: { psel: ['p-mix', 'p-saved'], ptab: 'p-saved' } }).prog.psel).toEqual(['p-prog']);
    expect(loadState({ prog: { psel: [] } }).prog.psel).toEqual(['p-prog']);
    expect(loadState({ drawer: 'min' }).drawer).toBe('open'); // the panel no longer folds away
  });
  it('repairs settings that no longer exist', () => {
    const s = loadState({
      ssys: 'nope',
      rpat: 'custom',
      edits: [1, 2],
      prog: { mtab: 'tuba' },
      groove: { name: 'broken' },
      sound: { guitar: { preset: 'banjo', tone: 90 }, keys: { preset: 'organ', tone: 80 } }
    });
    expect(s.ssys).toBe('nps');
    expect(s.rpat).toBe('updown');
    expect(s.edits).toEqual({});
    expect(s.prog.mtab).toBe('guitar');
    expect(s.groove).toEqual(GROOVES[0]);
    expect(s.sound.guitar).toEqual(DEF.sound.guitar); // unknown preset: back to the default sound
    expect(s.sound.keys.preset).toBe('organ');
    expect(s.sound.keys.tone).toBe(80);
    expect(s.sound.keys.chorus).toBe(45);
  });
  it('gives a saved groove any drum voices added since', () => {
    const g = clone(GROOVES[0]);
    delete g.tracks.tamb;
    delete g.tracks.clave;
    const s = loadState({ groove: g });
    expect(s.groove.tracks.tamb).toEqual(Array(g.steps).fill(0));
    expect(s.groove.tracks.kick).toEqual(GROOVES[0].tracks.kick);
  });
  it('a preset part that was saved half-filled gets the rest', () => {
    const s = loadState({ prog: { parts: { guitar: { role: 'run' } } } });
    expect(s.prog.parts.guitar).toEqual({ ...DEF.prog.parts.guitar, role: 'run' });
    expect(s.prog.parts.keys).toEqual(DEF.prog.parts.keys);
  });
});

describe('the Song map’s settings', () => {
  it('start as the timeline at full speed, and a save from before the Song map loads with them', () => {
    expect(loadState(null).sm).toEqual({ look: 'timeline', speed: 1, when: 'bar', mine: false, lcount: false });
    expect(loadState({ view: 'jam', nb: { cur: 0 } }).sm).toEqual(DEF.sm);
    expect(loadState({ view: 'songmap' }).view).toBe('songmap');
  });
  it('what was saved is kept when it is one of the choices, and put right when it is not', () => {
    expect(loadState({ sm: { look: 'list', speed: 0.7, when: 'end', mine: true, lcount: true } }).sm).toEqual({
      look: 'list',
      speed: 0.7,
      when: 'end',
      mine: true,
      lcount: true
    });
    expect(loadState({ sm: { look: 'grid', speed: 0.3, when: 7, mine: 'yes', lcount: null, extra: 1 } }).sm).toEqual(DEF.sm);
    expect(loadState({ sm: 'timeline' }).sm).toEqual(DEF.sm);
    expect(loadState({ sm: [] }).sm).toEqual(DEF.sm);
  });
});
