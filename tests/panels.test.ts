// The lower panels' data: Chords, Scales, Arpeggios, Progression (timeline, mixer, ideas, build, library, saved), Drums,
// the voicing pop-up and the step grid — checked directly, and against the code as it was in the original app.
import { describe, it, expect } from 'vitest';
import { slow } from './slow';
import { readFileSync } from 'node:fs';
import * as PN from '../src/panels';
import * as PG from '../src/prog';
import * as SH from '../src/shapes';
import * as STG from '../src/stage';
import * as R from '../src/rhythm';
import * as DATA from '../src/data';
import { T } from '../src/theory';
import { SOUNDS } from '../src/audio';
import { diagram, miniKeys } from '../src/draw/geometry';
import { clone, DEF, type AppState } from '../src/state';
import type { VoicePopProps } from '../src/ui/types';

const { PRESETS, GROOVES, COMPS, BASSLINES, LPATS, KEYMODES, CATS } = DATA;
const state = (over: Partial<AppState> = {}, prog: Partial<AppState['prog']> = {}): AppState => {
  const S = Object.assign(clone(DEF), over);
  Object.assign(S.prog, prog);
  return S;
};
const ctx = (over: Partial<PN.PanelCtx> = {}): PN.PanelCtx => ({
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
  shapeName: '',
  ...over
});
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
const fromPreset = (i: number) => PRESETS[i].items.map(([semi, q, b]) => ({ semi, iv: PG.ivFor(PRESETS[i].mode, semi), q, b }));
// two arpeggios of the player's own, registered as the app does when it loads them
const OWN: PN.OwnArp[] = [
  { id: 'utest1', name: 'Quartal', iv: ['1', '4', 'b7'] },
  { id: 'utest2', name: 'Shell 9', iv: ['1', '3', 'b7', '9'] }
];
OWN.forEach(a => T.prepChord({ id: a.id, sym: ' ' + a.name, name: a.name, g: 'Your arpeggios', iv: a.iv, opt: [] }));

describe('Chords panel', () => {
  it('lists a diagram per voicing with the chosen one marked', () => {
    const S = state({ chord: 'maj7', root: 'C', vsel: 1 }),
      p = PN.chords(S);
    expect(p.fretted).toBe(true);
    expect(p.cards.length).toBe(STG.chordList(S).length);
    expect(p.cards.filter(c => c.on).map(c => c.value)).toEqual(['1']);
    expect(p.cards[0].html).toContain('<svg');
    expect(p.chordName).toBe(T.chordName('C', 'maj7'));
    expect(p.regions.find(r => r.on)!.value).toBe(S.reg);
  });
  it('names a slash chord by its bass note and writes high frets with dashes', () => {
    const S = state({ chord: 'maj', root: 'C', inv: true, reg: 'all' }),
      p = PN.chords(S),
      list = STG.chordList(S) as { frets: number[] }[];
    expect(p.cards.some(c => / \/[EG]$/.test(c.label))).toBe(true);
    const high = list.findIndex(v => v.frets.some(f => f > 9)),
      low = list.findIndex(v => v.frets.every(f => f <= 9));
    expect(p.cards[high].small).toBe(list[high].frets.map(f => (f < 0 ? 'x' : f)).join('-'));
    expect(p.cards[low].small).not.toContain('-');
  });
  it('shows keyboard voicings with note names on keys, and no fretboard filters', () => {
    const p = PN.chords(state({ inst: 'keys', chord: 'min', root: 'A' }));
    expect(p.fretted).toBe(false);
    expect(p.regions).toEqual([]);
    expect(p.sets).toEqual([]);
    expect(p.cards[0].small).toBe('A C E');
    expect(p.cards.filter(c => c.on).length).toBe(1);
  });
  it('groups chord types by family, with the current one on', () => {
    const g = PN.qualityGroups(state({ root: 'Bb' }), 'm7', null),
      on = g.flatMap(x => x.items).filter(i => i.on);
    expect(on.length).toBe(1);
    expect(on[0].label).toBe('B♭' + T.CH.m7.sym);
    expect(g.some(x => x.label === 'Your arpeggios')).toBe(false);
    expect(
      PN.qualityGroups(state(), 'utest1', OWN)
        .find(x => x.label === 'Your arpeggios')!
        .items.map(i => i.label)
    ).toEqual(['Quartal', 'Shell 9']);
  });
});

describe('Scales panel', () => {
  it('offers positions, a fret range and the systems on guitar', () => {
    const p = PN.scales(state({ scale: 'ionian', spos: 'range', rstart: 5, rwidth: 4 }), ctx());
    expect(p.positions[0].value).toBe('all');
    expect(p.positions.at(-1)!.value).toBe('range');
    expect(p.range).toEqual({ start: 5, width: 4, maxStart: DEF.frets - 3 });
    expect(p.systems.map(s => s.value)).toEqual(['nps', 'caged', 'segovia']);
    expect(p.positionKind).toBe('3 notes per string');
    expect(p.overlay).toBe(null);
  });
  it('turns CAGED off away from standard tuning and says why', () => {
    const p = PN.scales(state({ ssys: 'caged', tun: { guitar: 'dropd', bass: 'std' } }), ctx());
    expect(p.systems.find(s => s.value === 'caged')!.disabled).toBe(true);
    expect(p.systems.find(s => s.on)!.value).toBe('nps');
    expect(p.systemNote).toContain('CAGED needs standard tuning');
  });
  it('lists the relative modes, the chords in the scale and its step formula', () => {
    const p = PN.scales(state({ root: 'D', scale: 'dorian' }), ctx());
    expect(p.relatives.map(r => r.label)[0]).toBe('C Major');
    expect(p.relatives.find(r => r.on)!.value).toBe('D|dorian');
    expect(p.triads.map(t => t.name)[0]).toBe(T.chordName('D', 'min'));
    expect(p.sevenths.length).toBe(7);
    expect(p.formula.map(f => f.step).join(' ')).toBe('W H W W W H W');
  });
  it('has no positions on the keyboard', () => {
    const p = PN.scales(state({ inst: 'keys' }), ctx());
    expect(p.fretted).toBe(false);
    expect(p.positions).toEqual([]);
    expect(p.systems).toEqual([]);
  });
});

describe('Arpeggios panel', () => {
  it('lists positions and widths, and your own arpeggios', () => {
    const p = PN.arps(state({ arp: 'maj7', aw: 4, apos: 'all' }), ctx({ arps: OWN }));
    expect(p.positions[0]).toEqual({ value: 'all', label: 'Whole neck', on: true });
    expect(p.widths.find(w => w.on)!.label).toBe('5 frets');
    expect(p.own).toEqual([
      { id: 'utest1', name: 'Quartal', ivs: '1 4 ♭7' },
      { id: 'utest2', name: 'Shell 9', ivs: '1 3 ♭7 9' }
    ]);
    expect(p.builder).toBe(null);
  });
  it('describes the arpeggio being built and spots a known chord', () => {
    const p = PN.arps(state({ root: 'C' }), ctx({ builder: { name: 'x', iv: ['3', '5'], prevArp: 'maj' } }));
    expect(p.builder!.canSave).toBe(true);
    expect(p.builder!.note).toBe('Notes on C: C · E · G — same notes as ' + T.chordName('C', 'maj'));
    expect(p.builder!.ivs.filter(i => i.on).map(i => i.value)).toEqual(['3', '5']);
    const q = PN.arps(state(), ctx({ builder: { name: '', iv: [], prevArp: 'maj', editId: 'utest1' } }));
    expect(q.builder).toMatchObject({ editing: true, canSave: false, note: 'Choose at least two intervals.' });
  });
});

describe('Progression panel', () => {
  it('summarises the progression and gives each chord a card', () => {
    const S = state({}, { key: 'G', mode: 'major', items: fromPreset(0), from: PRESETS[0].name }),
      t = PN.timeline(S, ctx({ canUndo: true }));
    expect(t.cards.length).toBe(S.prog.items.length);
    expect(t.canUndo).toBe(true);
    expect(t.summary).toContain('in G major');
    expect(t.summary).toContain(`from “${PRESETS[0].name}”`);
    expect(t.cards[0].numeral).toBe(T.numeral(S.prog.items[0].iv, S.prog.items[0].q));
  });
  it('leaves the little diagram off a chord shorter than a bar', () => {
    const S = state(
        {},
        {
          items: [
            { semi: 0, iv: '1', q: 'maj', b: 2 },
            { semi: 7, iv: '5', q: '7', b: 4 }
          ]
        }
      ),
      t = PN.timeline(S, ctx());
    expect(t.cards[0].mini).toBe('');
    expect(t.cards[1].mini).toContain('<svg');
    expect(t.summary).toContain('1.5 bars');
  });
  it('marks a channel silent when muted or when another is soloed', () => {
    const S = state();
    S.prog.mix.bass.m = true;
    S.prog.mix.keys.s = true;
    const m = PN.mix(S, ctx()),
      by = Object.fromEntries(m.strips.map(s => [s.bus, s]));
    expect(by.bass.silent).toBe(true);
    expect(by.guitar.silent).toBe(true);
    expect(by.keys.silent).toBe(false);
    expect(by.master).toMatchObject({ master: true, silent: false, sub: 'all parts' });
  });
  it('shows what the chosen channel plays, and the rhythm grid for a custom rhythm', () => {
    const S = state({}, { mtab: 'guitar' });
    Object.assign(S.prog.parts.guitar, { role: 'chords', comp: 'custom' });
    const m = PN.mix(S, ctx());
    expect(m.body.kind).toBe('part');
    expect(m.rhythm!.blocks.length).toBe(S.prog.items.length);
    expect(m.rhythm!.blocks[0].pat.length).toBe(R.stepsFor(S.prog.items[0].b));
    expect(m.rhythm!.fills.some(f => f.value === 'custom')).toBe(false);
    expect(m.sound.part).toBe('guitar');
    S.prog.mtab = 'bass';
    expect(PN.mix(S, ctx()).body.kind).toBe('bass');
    expect(PN.mix(S, ctx()).rhythm).toBe(null);
  });
  it('names an edited groove on the drums channel, and a saved one', () => {
    const S = state({}, { mtab: 'drums' });
    S.groove.name = 'My beat';
    const b = PN.mix(S, ctx()).body as { kind: 'drums'; groove: string; grooves: [string, string][] };
    expect(b.groove).toBe('cur');
    expect(b.grooves[0]).toEqual(['cur', 'My beat (edited)']);
    const b2 = PN.mix(S, ctx({ grooves: [{ ...GROOVES[0], name: 'My beat' }] })).body as typeof b;
    expect(b2.groove).toBe('s0');
    expect(b2.grooves.at(-1)).toEqual(['s0', 'My beat (saved)']);
  });
  it('offers next chords and substitutes for the selected chord, and none when there is no chord', () => {
    const S = state({}, { sel: 0 }),
      i = PN.ideas(S)!;
    expect(i.next.every(n => n.action === 'pnext')).toBe(true);
    expect(i.subs.every(s => (s.action === 'pbefore' && s.verb === 'Insert before') || (s.action === 'psub' && s.verb === 'Replace'))).toBe(
      true
    );
    expect(PN.ideas(state({}, { items: [] }))).toBe(null);
  });
  it('builds from the key: its own chords, borrowed chords and secondary dominants', () => {
    const b = PN.build(state({}, { key: 'C', mode: 'major', sev: false }));
    expect(b.inKey.map(k => k.numeral).slice(0, 3)).toEqual(['I', 'ii', 'iii']);
    expect(b.borrowed.length).toBe(5);
    expect(b.secondary.every(k => k.title === 'Secondary dominant')).toBe(true);
    expect(PN.build(state({}, { mode: 'aeolian' })).borrowed.length).toBe(4);
  });
  it('searches the library by name, category, mode and numerals', () => {
    const P = state({}, { libcat: 'All' }).prog;
    expect(PN.libMatches(P, '').length).toBe(PRESETS.length);
    expect(PN.libMatches(P, PRESETS[3].name.toUpperCase()).some(m => m.i === 3)).toBe(true);
    expect(PN.libMatches(P, 'zzzz no such thing')).toEqual([]);
    const cat = CATS[1],
      inCat = PN.libMatches({ ...P, libcat: cat }, '');
    expect(inCat.length).toBe(PRESETS.filter(p => p.cat === cat).length);
    expect(inCat.every(m => m.p.cat === cat)).toBe(true);
  });
  it('names library progressions in the current key and counts each category', () => {
    const l = PN.library(state({}, { key: 'Eb', from: PRESETS[0].name, libcat: 'All' }), ctx());
    expect(l.keyName).toBe('E♭');
    expect(l.cards[0].on).toBe(true);
    expect(l.cats[0]).toMatchObject({ value: 'All', small: String(PRESETS.length), on: true });
    expect(l.cats.slice(1).reduce((a, c) => a + +c.small!, 0)).toBe(PRESETS.length);
  });
  it('lists saved progressions and puts the whole panel together', () => {
    const C = ctx({ progs: [{ name: 'Mine', key: 'F#', mode: 'dorian', items: fromPreset(1) }], progName: 'typed' }),
      S = state({}, { psel: ['p-lib', 'p-prog'] });
    expect(PN.savedProgs(C)).toEqual({
      name: 'typed',
      list: [{ i: '0', name: 'Mine', meta: `F♯ dorian · ${PRESETS[1].items.length} chords` }]
    });
    const p = PN.prog(S, C, 2);
    expect(p.shown).toEqual(['p-prog', 'p-lib']);
    expect(p.now).toBe(2);
    expect(p.active).toBe(true);
  });
});

describe('chord pop-up, Repertoire and Rig pages', () => {
  it('the pop-up has four tabs; the keyboard has no Voicing, and with no chords only Build shows', () => {
    const S = state({ view: 'progressions', inst: 'guitar' }, { key: 'C', sel: 1 }),
      p = PN.chordPop(S, ctx(), 'voicing');
    expect(p.tabs.map(t => [t.value, t.on])).toEqual([
      ['voicing', true],
      ['ideas', false],
      ['build', false],
      ['scales', false]
    ]);
    expect(p.voice!.cards.length).toBeGreaterThan(3);
    expect(p.ideas!.next.length).toBeGreaterThan(0);
    expect(p.build!.inKey.length).toBe(7);
    const it1 = S.prog.items[1],
      r = PG.chordRoot('C', it1);
    expect(p.chordName).toBe(T.chordName(r, it1.q));
    expect(p.where).toMatch(/^chord 2 of \d+ in C /);
    expect(p.fits.map(f => f.value)).toEqual(T.fitScales(it1.q).map(x => x.id));
    expect(p.fits[0].label.startsWith(T.pretty(r) + ' ')).toBe(true);
    expect(PN.chordPop(S, ctx(), 'scales').tab).toBe('scales');
    expect(PN.chordPop(S, ctx(), 'gone').tab).toBe('voicing');
    const k = PN.chordPop(state({ inst: 'keys' }, { sel: 0 }), ctx(), 'voicing');
    expect([k.tab, k.voice, k.tabs.map(t => t.value)]).toEqual(['ideas', null, ['ideas', 'build', 'scales']]);
    const e = PN.chordPop(state({}, { items: [] }), ctx(), 'ideas');
    expect([e.tab, e.chordName, e.where, e.ideas, e.fits, e.tabs.length]).toEqual(['build', '', 'no chords yet', null, [], 1]);
    expect(e.build!.inKey.length).toBe(7);
  });
  it('the Repertoire sorts what you saved by kind and says what each Save would keep', () => {
    const S = state({ view: 'scales', root: 'D', scale: 'dorian', arp: 'm7' });
    const sh = (id: string, kind: 'scale' | 'arp') => ({ ...SH.shapeNow(S, kind), name: id + ' name', at: 1, id });
    const C = ctx({
      shapes: [sh('s1', 'scale'), sh('a1', 'arp'), sh('s2', 'scale')] as never,
      arps: [{ id: 'uchr1', name: 'Quartal', iv: ['1', '4', 'b7'] }] as never,
      shapeName: 'typed',
      grooveName: 'beat',
      progs: [{ name: 'Mine', key: 'F#', mode: 'dorian', items: fromPreset(1) }],
      grooves: [{ ...S.groove, name: 'G1', steps: 12 }] as never
    });
    const r = PN.repertoire(S, C);
    expect(r.scale.list.map(x => x.id)).toEqual(['s1', 's2']);
    expect(r.arp.list.map(x => x.id)).toEqual(['a1']);
    expect([r.scale.kind, r.arp.kind, r.scale.name]).toEqual(['scale', 'arp', 'typed']);
    expect([r.scaleNow, r.arpNow]).toEqual(['D Dorian', 'D ' + T.CH.m7.name]);
    expect(r.own).toEqual([{ id: 'uchr1', name: 'Quartal', ivs: '1 4 ♭7' }]);
    expect(r.progs.list.map(x => x.name)).toEqual(['Mine']);
    expect(r.progNow).toMatch(/^\d+ chords in /);
    expect(r.grooves).toEqual({ name: 'beat', now: S.groove.name, list: [{ i: '0', name: 'G1', meta: '12 steps' }] });
    const e = PN.repertoire(state({}, { items: [] }), ctx());
    expect([e.progNow, e.scale.list, e.arp.list, e.own, e.grooves.list]).toEqual(['no chords yet', [], [], [], []]);
  });
  it('an instrument’s Rig page shows its own part of the band and its sound', () => {
    const g = state({ inst: 'guitar' }, { mtab: 'guitar' }),
      b = state({ inst: 'bass' }, { mtab: 'bass' }),
      k = state({ inst: 'keys' }, { mtab: 'keys' });
    expect([PN.rigPage(g, ctx()).label, PN.rigPage(g, ctx()).body.kind, PN.rigPage(g, ctx()).sound.part]).toEqual([
      'Guitar',
      'part',
      'guitar'
    ]);
    expect([PN.rigPage(b, ctx()).label, PN.rigPage(b, ctx()).body.kind, PN.rigPage(b, ctx()).sound.part]).toEqual(['Bass', 'bass', 'bass']);
    expect([PN.rigPage(k, ctx()).label, PN.rigPage(k, ctx()).body.kind, PN.rigPage(k, ctx()).sound.part]).toEqual(['Keys', 'part', 'keys']);
  });
});

describe('voicing pop-up', () => {
  it('is closed on the keyboard and with no chord selected', () => {
    expect(PN.voicePop(state({ inst: 'keys' }), ctx())).toEqual({ open: false });
    expect(PN.voicePop(state({}, { sel: 99 }), ctx())).toEqual({ open: false });
  });
  it('offers each shape once, marks the one in use and knows a hand-picked shape', () => {
    const S = state({ view: 'chords' }, { sel: 0 }),
      p = PN.voicePop(S, ctx()) as VoicePopProps;
    expect(new Set(p.cards.map(c => c.value)).size).toBe(p.cards.length);
    expect(p.cards.filter(c => c.on).length).toBeLessThanOrEqual(1);
    expect(p.own).toBe(false);
    expect(p.foot).toBe(true);
    S.prog.items[0].vo = { [PG.vKey(STG.progCtx(S))]: p.cards[2].value };
    const q = PN.voicePop(S, ctx({ pvReg: 'all' })) as typeof p;
    expect(q.own).toBe(true);
    expect(q.anyOwn).toBe(true);
    expect(q.cards.find(c => c.on)!.value).toBe(p.cards[2].value);
  });
});

describe('Drums panel', () => {
  it('groups the grooves by feel and lists the kits and saved grooves', () => {
    const S = state(),
      p = PN.drums(S, ctx({ grooves: [{ ...GROOVES[2], name: 'Kept' }], grooveName: 'n' }));
    expect(p.feels.flatMap(f => f.items).length).toBe(GROOVES.length);
    expect(
      p.feels
        .flatMap(f => f.items)
        .filter(i => i.on)
        .map(i => i.label)
    ).toEqual([S.groove.name]);
    expect(p.kits.length).toBe(SOUNDS.drums.length);
    expect(p.saved).toEqual([{ i: '0', name: 'Kept', meta: GROOVES[2].steps + ' steps' }]);
    expect(p.name).toBe('n');
  });
  it('gives the step grid only on the Drums page, by kit and percussion', () => {
    expect(PN.stepGrid(state({ view: 'chords' }))).toEqual({ active: false });
    const g = PN.stepGrid(state({ view: 'rhythm', gkit: 'kit' })) as {
      active: true;
      group: number;
      groups: { title: string; rows: unknown[] }[];
    };
    expect(g.groups.map(x => x.title)).toEqual(['Drum kit']);
    expect(g.groups[0].rows.length).toBe(DATA.KIT.length);
    expect((PN.stepGrid(state({ view: 'rhythm', gkit: 'all' })) as typeof g).groups.length).toBe(2);
  });
  it('labels the drum sound sliders their own way', () => {
    const d = PN.sound(state(), ctx(), 'drums'),
      k = PN.sound(
        state(),
        ctx({
          sounds: [
            { name: 'A', part: 'keys' },
            { name: 'B', part: 'bass' }
          ]
        }),
        'keys'
      );
    expect(d.ctls.map(c => c.label)).toEqual(['Tune', 'Decay', 'Drive', 'Reverb', 'Delay']);
    expect(k.ctls.find(c => c.k === 'attack')!.lo).toBe('Swell');
    expect(k.mine.map(m => m.name)).toEqual(['A']);
    expect(k.presets.filter(p => p.on).length).toBe(1);
  });
});

describe('the Library lists what you saved', () => {
  it('progressions, shapes and grooves together, narrowed by the search box', () => {
    const groove = { ...DATA.GROOVES[0], name: 'Shuffle mine' };
    const C = ctx({
      progs: [
        { name: 'Verse', key: 'F#', mode: 'dorian', items: fromPreset(1) },
        { name: 'Chorus', key: 'C', mode: 'major', items: fromPreset(2) }
      ],
      grooves: [groove]
    });
    const m = PN.mine(state(), C);
    expect([m.progs.map(p => p.name), m.grooves.map(g => g.name), m.total]).toEqual([
      ['Verse', 'Chorus'],
      ['Shuffle mine'],
      3 + m.shapes.length
    ]);
    const n = PN.mine(state(), { ...C, libQuery: ' vers ' });
    expect([n.progs.map(p => p.name), n.grooves, n.total]).toEqual([['Verse'], [], m.total]);
    expect(PN.mine(state(), { ...C, libQuery: 'dorian' }).progs.map(p => p.name)).toEqual(['Verse']);
    expect(PN.mine(state(), ctx()).total).toBe(0);
  });
});

describe('the Progression panel', () => {
  it('a section of the Progression panel shows for each of its ids', () => {
    DATA.PSECTIONS.forEach(([id]) => expect(PN.prog(state({ view: 'progressions' }, { psel: [id] }), ctx(), -1).shown).toEqual([id]));
  });
  it('its chord cards show the chord for the instrument on show only, whatever the instruments play in the band', () => {
    const mk = (inst: AppState['inst'], g: string, k: string) => {
      const S = state({ view: 'progressions', inst });
      S.prog.parts.guitar.role = g as never;
      S.prog.parts.keys.role = k as never;
      return PN.timeline(S, ctx());
    };
    const long = (t: ReturnType<typeof mk>) => t.cards.filter(c => c.beats >= 4);
    const g = mk('guitar', 'chords', 'chords');
    expect(g.inst).toBe('guitar');
    expect(long(g).length).toBeGreaterThan(0);
    long(g).forEach(c => {
      expect(c.mini).toContain('<svg');
      expect(c.where).toMatch(/^(Open|Fret \d+)$/);
      expect(c.frets).toMatch(/^[x\d-]+$/);
      expect(c).not.toHaveProperty('parts');
    });
    // the roles change nothing on the cards: one diagram, for the instrument on show
    expect(plain(mk('guitar', 'run', 'off').cards)).toEqual(plain(g.cards));
    expect(plain(mk('guitar', 'off', 'chords').cards)).toEqual(plain(g.cards));
    const k = mk('keys', 'chords', 'run');
    expect(k.inst).toBe('keys');
    long(k).forEach(c => {
      expect(c.mini).toContain('<svg');
      expect([c.where, c.frets]).toEqual(['', '']);
    });
    expect(plain(mk('keys', 'off', 'chords').cards)).toEqual(plain(k.cards));
    expect(long(k)[0].mini).not.toBe(long(g)[0].mini);
    const bs = mk('bass', 'chords', 'chords');
    expect(bs.inst).toBe('bass');
    long(bs).forEach(c => {
      expect(c.mini).toContain('<svg');
      expect(c.frets).toMatch(/^[x\d-]+$/);
      expect(c.mini).not.toBe(long(g)[0].mini);
    });
    const S = state({ view: 'progressions' });
    S.prog.items.forEach(it => {
      it.b = 2;
    });
    PN.timeline(S, ctx()).cards.forEach(c => expect([c.mini, c.where, c.frets]).toEqual(['', '', '']));
  });
  it('its chord cards carry the same diagram as a voicing card: string names, position and frets', () => {
    const S = state({ view: 'progressions', inst: 'guitar' }),
      cards = PN.timeline(S, ctx()).cards,
      long = cards.filter(c => c.beats >= 4);
    expect(long.length).toBeGreaterThan(0);
    long.forEach(c => {
      expect(c.mini).toContain('<svg');
      expect(c.where).toMatch(/^(Open|Fret \d+)$/);
      expect(c.frets).toMatch(/^[x\d-]+$/);
    });
    const S2 = state({ view: 'chords', inst: 'guitar' }),
      v = PN.chords(S2).cards[0];
    expect(v.html.slice(0, 40)).toBe(long[0].mini.slice(0, 40));
    PN.timeline(state({ view: 'progressions', inst: 'keys' }), ctx()).cards.forEach(c => expect([c.where, c.frets]).toEqual(['', '']));
  });
});

describe('helpers', () => {
  it('remembers the tab showing per page, reading older saves (a single tab, or several sections)', () => {
    const S = state();
    delete S.dsel;
    S.dtab = { scales: 'chords' };
    expect(PN.dSel(S, 'scales')).toEqual(['shape']);
    S.dtab = { arpeggios: 'create' };
    expect(PN.dSel(S, 'arpeggios')).toEqual(['create']);
    expect(PN.dSel(S, 'chords')).toEqual([DATA.DTABS.chords[0][0]]);
    S.dsel!.scales = ['saved'];
    expect(PN.dSel(S, 'scales')).toEqual(['shape']); // sections that are gone fall back to the page's one
    S.dsel!.arpeggios = ['arp', 'saved'];
    expect(PN.dSel(S, 'arpeggios')).toEqual(['create']);
    S.dsel!.rhythm = [];
    expect(PN.dSel(S, 'rhythm')).toEqual([DATA.DTABS.rhythm[0][0]]);
    expect(PN.dSel(S, 'chords')).toBe(S.dsel!.chords);
  });
  it('fits a chord’s custom rhythm to its length', () => {
    expect(PN.rhythmOf({ semi: 0, iv: '1', q: 'maj', b: 2, rh: { guitar: [2, 0, 1] } }, 'guitar')).toEqual([2, 0, 1, 0, 0, 0, 0, 0]);
    expect(PN.rhythmOf({ semi: 0, iv: '1', q: 'maj', b: 1 }, 'keys').length).toBe(4);
  });
  it('names a mode and spells a degree in it', () => {
    expect(PN.modeName('aeolian')).toBe('natural minor');
    expect(PN.modeName('nonsense')).toBe('major');
    expect(PN.ivForMode(3, 'aeolian')).toBe('b3');
    expect(PN.ivForMode(3, 'major')).toBe(T.DEFAULT_IV[3]);
  });
});

describe('matches the original app', () => {
  const src = readFileSync(new URL('./reference/panels.legacy.js', import.meta.url), 'utf8');
  /** The old code, run on its own copy of the settings. */
  function legacy(S: AppState, C: PanelCtx, now: number) {
    let steps: unknown = null;
    const L = new Function(
      'S',
      'T',
      'A',
      'D',
      'R',
      'PG',
      'SH',
      'STG',
      'UI',
      'document',
      'NOW',
      'ARPS',
      'PROGS',
      'SGROOVES',
      'USOUNDS',
      'SHAPES',
      'builder',
      'hist',
      'pvReg',
      'pvInv',
      'libQuery0',
      'progName',
      'grooveName',
      'soundName',
      'shapeName',
      'DATA',
      src +
        '; return { dSel, panelChords, panelScales, panelArps, voicePop, panelProg, renderSeq, panelRhythm, soundData, libMatches, rhythmGrid, modeName, ivForMode };'
    )(
      S,
      T,
      { SOUNDS },
      { diagram, miniKeys },
      R,
      PG,
      SH,
      STG,
      {
        setSteps: (p: unknown) => {
          steps = p;
        }
      },
      { querySelectorAll: () => [] },
      { idx: now, playing: null },
      C.arps,
      C.progs,
      C.grooves,
      C.sounds,
      C.shapes,
      C.builder,
      C.canUndo ? ['x'] : [],
      C.pvReg,
      C.pvInv,
      C.libQuery,
      C.progName,
      C.grooveName,
      C.soundName,
      C.shapeName,
      DATA
    );
    return {
      L,
      steps: () => {
        L.renderSeq();
        return steps;
      }
    };
  }
  type PanelCtx = PN.PanelCtx;
  let count = 0;
  /** Both run on their own copy; the result and the settings afterwards must be the same. */
  const compare = (make: () => AppState, C: PanelCtx = ctx(), now = -1) => {
    count++;
    const S1 = make(),
      S2 = make(),
      o = legacy(S1, C, now),
      v = S1.view;
    if (v === 'chords') expect(plain(PN.chords(S2))).toEqual(plain(o.L.panelChords()));
    if (v === 'scales') expect(plain(PN.scales(S2, C))).toEqual(plain(o.L.panelScales()));
    if (v === 'arpeggios') expect(plain(PN.arps(S2, C))).toEqual(plain(o.L.panelArps()));
    if (v === 'progressions') {
      const { mine: _m, ...rest } = PN.prog(S2, C, now),
        bare = (x: unknown) => {
          const c = plain(x) as { timeline: { inst?: string; cards: Record<string, unknown>[] }; mix: { body: Record<string, unknown> } };
          delete c.timeline.inst;
          // the bass page gained what its line is for and a cheat sheet (jambook.ts): tested in jambook.test.ts
          delete c.mix.body.job;
          delete c.mix.body.cheat;
          c.timeline.cards.forEach(k => {
            delete k.mini;
            delete k.where;
            delete k.parts;
            delete k.frets;
          });
          return c;
        };
      expect(bare(rest)).toEqual(bare(o.L.panelProg()));
    } // the chord cards' diagrams gained string names, a position and frets: tested above
    if (v === 'rhythm') expect(plain(PN.drums(S2, C))).toEqual(plain(o.L.panelRhythm()));
    // (the Drums page gained a cheat sheet under its grid too)
    expect(plain({ ...PN.stepGrid(S2), cheat: undefined })).toEqual(plain(o.steps()));
    expect(plain(PN.voicePop(S2, C))).toEqual(plain(o.L.voicePop()));
    expect(S2).toEqual(S1);
  };
  const GT = T.TUNINGS.guitar.map(t => t.id),
    BT = T.TUNINGS.bass.map(t => t.id);
  const ROOTS = ['C', 'F#', 'Bb', 'E'],
    INSTS = ['guitar', 'bass', 'keys'] as const;
  const SHAPES: SH.SavedShape[] = (() => {
    const a = state({ scale: 'dorian', root: 'D', spos: '1' }),
      b = state({ arp: 'm7', root: 'A', view: 'arpeggios' });
    return [
      { ...SH.shapeNow(a, 'scale'), name: 'Dorian box', at: 5, id: 's1' },
      { ...SH.shapeNow(b, 'arp'), name: 'Am7 run', at: 9, id: 's2' }
    ];
  })();

  slow('Chords: every type, filter and label, on each instrument and tuning', () => {
    const CH = T.CHORDS.map(c => c.id);
    INSTS.forEach(inst =>
      (inst === 'guitar' ? GT : inst === 'bass' ? BT.slice(0, 2) : ['std']).forEach((tun, ti) =>
        CH.forEach((chord, ci) => {
          if ((ci + ti) % (inst === 'guitar' ? 3 : 5)) return;
          const root = ROOTS[(ci + ti) % 4],
            lab = ['iv', 'note', 'fing'][ci % 3];
          compare(() =>
            state({
              view: 'chords',
              inst,
              tun: { guitar: inst === 'guitar' ? tun : 'std', bass: inst === 'bass' ? tun : 'std' },
              chord,
              root,
              lab,
              vsel: ci % 4,
              inv: ci % 2 === 0,
              open: ci % 3 !== 0,
              ghost: ci % 5 === 0,
              reg: STG.REG[ci % STG.REG.length][0],
              kv: ci % 2 ? 'inv1' : 'root'
            })
          );
        })
      )
    );
    ['all', '3:0', '4:2', '3:3'].forEach(sset => compare(() => state({ view: 'chords', sset, chord: 'm7', root: 'A' })));
  });

  slow('Scales: every scale in each system and position, with saved shapes', () => {
    T.SCALES.forEach((sc, si) =>
      INSTS.forEach((inst, ii) =>
        ['nps', 'caged', 'segovia'].forEach((ssys, yi) => {
          if (inst !== 'guitar' && yi) return;
          ['all', '0', '2', 'range'].forEach((spos, pi) => {
            if ((si + pi + yi) % 2) return;
            compare(
              () =>
                state({
                  view: 'scales',
                  inst,
                  scale: sc.id,
                  ssys,
                  spos,
                  root: ROOTS[(si + ii + pi) % 4],
                  sov: si % 2 === 0,
                  rstart: 3 + (si % 5),
                  rwidth: 4 + pi,
                  tun: { guitar: si % 7 === 3 ? 'dadgad' : 'std', bass: 'std' },
                  frets: si % 6 === 0 ? 12 : DEF.frets
                }),
              ctx({ shapes: si % 3 ? SHAPES : [], shapeName: si % 4 ? '' : 'typed' })
            );
          });
        })
      )
    );
  });

  it('Arpeggios: every type and position, your own arpeggios and the builder', () => {
    const builders: (PN.Builder | null)[] = [
      null,
      { name: '', iv: [], prevArp: 'maj' },
      { name: 'New', iv: ['b3', '5', 'b7'], prevArp: 'maj' },
      { name: 'Quartal', iv: ['4', 'b7'], prevArp: 'maj', editId: 'utest1' },
      { name: 'one', iv: ['#11'], prevArp: 'min' }
    ];
    T.CHORDS.map(c => c.id)
      .concat(OWN.map(a => a.id))
      .forEach((arp, ai) =>
        INSTS.forEach((inst, ii) => {
          if ((ai + ii) % 2) return;
          compare(
            () =>
              state({ view: 'arpeggios', inst, arp, apos: ['all', '0', '1', '3'][ai % 4], aw: 3 + (ai % 4), root: ROOTS[(ai + ii) % 4] }),
            ctx({ arps: ai % 3 ? OWN : [], shapes: ai % 2 ? SHAPES : [], builder: builders[ai % builders.length] })
          );
        })
      );
  });

  it('Progression: library progressions on each instrument, every mixer channel and part setting', () => {
    const tabs = ['guitar', 'keys', 'bass', 'drums'],
      roles = ['chords', 'run', 'off'],
      leads = ['arp', 'scale', 'key'];
    const saved: PN.SavedProg[] = [
      { name: 'Mine', key: 'A', mode: 'aeolian', items: fromPreset(4) },
      { name: 'Other', key: 'Db', mode: 'major', items: fromPreset(9) }
    ];
    const sounds: PN.UserSound[] = [
      { name: 'Glass', part: 'keys' },
      { name: 'Crunch', part: 'guitar' },
      { name: 'Sub', part: 'bass' }
    ];
    PRESETS.forEach((p, pi) =>
      INSTS.forEach((inst, ii) => {
        if ((pi + ii) % 3) return;
        const n = pi + ii;
        compare(
          () => {
            const S = state(
              {
                view: n % 5 === 4 ? 'chords' : 'progressions',
                inst,
                lab: ['iv', 'note', 'fing'][n % 3],
                tun: { guitar: n % 6 === 5 ? 'dropd' : 'std', bass: 'std' }
              },
              {
                key: ROOTS[n % 4],
                mode: p.mode,
                items: fromPreset(pi),
                from: n % 2 ? p.name : '',
                sel: n % (p.items.length + 1),
                sev: n % 2 === 0,
                mtab: tabs[n % 4],
                bass: BASSLINES[n % BASSLINES.length][0],
                libcat: n % 3 ? 'All' : p.cat,
                feel: n % 2 === 1,
                psel: n % 2 ? ['p-prog', 'p-mix', 'p-lib'] : ['p-ideas', 'p-build', 'p-saved', 'p-prog']
              }
            );
            Object.assign(S.prog.parts.guitar, {
              role: roles[n % 3],
              comp: COMPS[n % COMPS.length][0],
              lead: leads[n % 3],
              lpat: LPATS[n % LPATS.length][0],
              lcustom: n % 2 ? '1 3 5 8 5 3' : ''
            });
            Object.assign(S.prog.parts.keys, {
              role: roles[(n + 1) % 3],
              comp: COMPS[(n + 3) % COMPS.length][0],
              lead: leads[(n + 1) % 3],
              lpat: LPATS[(n + 2) % LPATS.length][0],
              lcustom: '9 x 2'
            });
            S.prog.mix.bass.m = n % 4 === 0;
            S.prog.mix.guitar.s = n % 5 === 0;
            S.prog.mix.master = 0.5 + (n % 5) / 10;
            if (n % 4 === 1) S.prog.items[0].rh = { guitar: [2, 0, 1, 0, 1], keys: [1, 1] };
            if (n % 7 === 2 && inst !== 'keys') {
              const c = STG.progCtx(S),
                v = PG.guitarVoicings(c, T.pc(PG.chordRoot(S.prog.key, S.prog.items[0])), S.prog.items[0].q, {
                  inv: false,
                  open: true,
                  mask: null
                })[1];
              if (v) S.prog.items[0].vo = { [PG.vKey(c)]: v.frets.join(',') };
            }
            if (n % 6 === 3) S.groove = clone(GROOVES[n % GROOVES.length]);
            if (n % 9 === 4) S.groove.name = 'Edited thing';
            return S;
          },
          ctx({
            progs: n % 2 ? saved : [],
            sounds: n % 3 ? sounds : [],
            grooves: n % 4 === 3 ? [GROOVES[1], { ...GROOVES[5], name: 'Kept' }] : [],
            canUndo: n % 2 === 0,
            pvReg: STG.REG[n % STG.REG.length][0],
            pvInv: n % 3 === 0,
            libQuery: ['', 'blues', 'ii', 'MINOR', p.name.slice(0, 4)][n % 5],
            progName: n % 2 ? 'a name' : '',
            soundName: n % 3 ? '' : 'snd'
          }),
          n % 4 === 0 ? n % p.items.length : -1
        );
      })
    );
    KEYMODES.forEach(k => [true, false].forEach(sev => compare(() => state({ view: 'progressions' }, { mode: k[0], sev, key: 'A' }))));
    compare(() => state({ view: 'progressions' }, { items: [], sel: 0 }));
  });

  it('Drums: every groove with each view of the kit, and saved grooves', () => {
    GROOVES.forEach((g, gi) =>
      ['all', 'kit', 'perc'].forEach((gkit, ki) =>
        compare(
          () => {
            const S = state({ view: 'rhythm', gkit });
            S.groove = clone(g);
            if (gi % 4 === 1) S.groove.tracks.kick[3] = 2;
            S.sound.drums.preset = SOUNDS.drums[(gi + ki) % SOUNDS.drums.length][0];
            return S;
          },
          ctx({ grooves: gi % 2 ? [GROOVES[3], { ...GROOVES[0], name: 'Mine' }] : [], grooveName: gi % 3 ? '' : 'typed' })
        )
      )
    );
  });

  it('sounds, library search, rhythm grids and older saves', () => {
    const parts = ['guitar', 'keys', 'bass', 'drums'] as const,
      C = ctx({
        sounds: [
          { name: 'Glass', part: 'keys' },
          { name: 'Thud', part: 'drums' }
        ],
        soundName: 'nm'
      });
    parts.forEach(part =>
      SOUNDS[part].forEach(([id], i) => {
        const mk = () => {
          const S = state();
          Object.assign(S.sound[part], { preset: id, tone: 10 + i * 7.4, sustain: 33.5, drive: i * 9 });
          return S;
        };
        expect(plain(PN.sound(mk(), C, part))).toEqual(plain(legacy(mk(), C, -1).L.soundData(part)));
        count++;
      })
    );
    ['', 'blues', 'I · IV', 'dorian', 'vi', '  Jazz ', 'xyzzy'].forEach(q =>
      ['All'].concat(CATS).forEach(libcat => {
        const S = state({}, { libcat }),
          C2 = ctx({ libQuery: q });
        expect(PN.libMatches(S.prog, q).map(m => m.i)).toEqual(
          legacy(state({}, { libcat }), C2, -1)
            .L.libMatches()
            .map((m: { i: number }) => m.i)
        );
        count++;
      })
    );
    (['guitar', 'keys'] as const).forEach(part =>
      PRESETS.slice(0, 12).forEach((_, pi) => {
        const mk = () => {
          const S = state({}, { items: fromPreset(pi), sel: pi % 3 });
          S.prog.items.forEach((it, i) => {
            if (i % 2) it.rh = { [part]: [1, 0, 2, 0, 0, 1, 1] };
          });
          return S;
        };
        expect(plain(PN.rhythmGrid(mk(), part))).toEqual(plain(legacy(mk(), ctx(), -1).L.rhythmGrid(part)));
        count++;
      })
    );
    // an older save: one tab per page, no list of sections
    (['chords', 'scales', 'arpeggios', 'rhythm'] as const).forEach(view =>
      [undefined, { [view]: DATA.DTABS[view][0][0] }].forEach(dtab =>
        compare(() => {
          const S = state({ view });
          delete S.dsel;
          if (dtab) S.dtab = dtab;
          else delete S.dtab;
          return S;
        })
      )
    );
    KEYMODES.forEach(k => {
      const L = legacy(state(), ctx(), -1).L;
      expect(PN.modeName(k[0])).toBe(L.modeName(k[0]));
      for (let s = 0; s < 12; s++) expect(PN.ivForMode(s, k[0])).toBe(L.ivForMode(s, k[0]));
    });
  });

  slow('covered a wide spread of setups', () => {
    expect(count).toBeGreaterThan(600);
  });
});
