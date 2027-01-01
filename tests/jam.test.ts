// Jamming, on the Jam page: the forms (their chords, scales and bar counts), what each player is told and shown,
// who in the band plays in each bar (trading, stop time, a long jam), and the Jamming sheet.
// The expected chords and notes are written out by hand from the theory.
import { describe, it, expect } from 'vitest';
import * as JM from '../src/jam';
import * as IM from '../src/improv';
import * as PG from '../src/prog';
import * as SH from '../src/shapes';
import { T } from '../src/theory';
import { clone, DEF, loadState, cleanJams, cleanSaved, type AppState } from '../src/state';
import {
  BASSLINES,
  COMPS,
  GROOVES,
  IMP_DRILLS,
  IMP_SHEETS,
  JAM_BANDS,
  JAM_FORMS,
  JAM_ROLES,
  JAM_SHEETS,
  PRESETS,
  TRACKS
} from '../src/data';

/** The settings with a form loaded the way the page loads it; key: another key to play it in. */
function st(id: string, over: Partial<AppState> = {}, jam: Partial<AppState['jam']> = {}, key?: string): AppState {
  const f = JM.formById(id)!,
    S = Object.assign(clone(DEF), { view: 'jam' }, over);
  Object.assign(S.prog, { key: key || f.key, mode: f.mode, sel: 0, items: JM.formItems(f), tempo: f.tempo });
  Object.assign(S.jam, { form: id }, jam);
  return S;
}
const names = (S: AppState): string[] => S.prog.items.map(it => T.chordName(PG.chordRoot(S.prog.key, it), it.q));
const ROLES = ['lead', 'rhythm', 'bass', 'keys'] as const;
const text = (x: unknown): string => JSON.stringify(x);

describe('the forms', () => {
  it('six forms, each with its chords, in the key it is usually called in', () => {
    expect(JM.FORMS.map(f => f.id)).toEqual(JAM_FORMS.map(f => f[0]));
    expect(JM.FORMS.map(f => f.name)).toEqual(JAM_FORMS.map(f => f[1]));
    expect(names(st('funk'))).toEqual(['E9']);
    expect(names(st('dorian'))).toEqual(['Am7', 'D7', 'Am7', 'D7']);
    expect(names(st('mixo'))).toEqual(['D', 'C', 'G', 'D']);
    expect(names(st('blues'))).toEqual(['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7']);
    expect(names(st('desc'))).toEqual(['Am', 'G', 'F', 'E']);
    expect(names(st('modal'))).toEqual(['Dm7', 'Dm7', 'E♭m7', 'Dm7']);
  });
  it('bar counts: a one-chord vamp of four bars, three four-bar loops, twelve bars and thirty-two', () => {
    const bars = (id: string): number => JM.barsOf(st(id).prog.items);
    expect(JM.FORMS.map(f => bars(f.id))).toEqual([4, 4, 4, 12, 4, 32]);
    // the 32 bars are sixteen, eight and eight: the bridge is bars 17 to 24
    expect(st('modal').prog.items.map(it => it.b / 4)).toEqual([8, 8, 8, 8]);
    expect(JM.barsOf([{ b: 2 }])).toBe(1);
    expect(JM.barsOf([{ b: 4 }, { b: 2 }])).toBe(2);
  });
  it('the scale over each chord is the one the form is known for', () => {
    const scales = (id: string): string[] => {
      const S = st(id);
      return [...new Set(S.prog.items.map((_, i) => IM.chordInfo(S.prog, i)!.scale.name))];
    };
    expect(scales('funk')).toEqual(['E Mixolydian']);
    expect(scales('dorian')).toEqual(['A Dorian', 'D Mixolydian']);
    expect(scales('mixo')).toEqual(['D Mixolydian', 'C Lydian', 'G Major (Ionian)']);
    expect(scales('blues')).toEqual(['A Mixolydian', 'D Mixolydian', 'E Mixolydian']);
    expect(scales('modal')).toEqual(['D Dorian', 'E♭ Dorian']);
    // Am G F E: the natural minor's own modes, and over E (a major chord, with G♯) the fifth mode of A harmonic minor
    expect(scales('desc')).toEqual(['A Natural minor (Aeolian)', 'G Mixolydian', 'F Lydian', 'E Phrygian dominant']);
    const D = st('desc'),
      e = IM.chordInfo(D.prog, 3)!
        .scale.pcs.slice()
        .sort((a, b) => a - b);
    // E F G♯ A B C D: the notes of A harmonic minor
    expect(e).toEqual([0, 2, 4, 5, 8, 9, 11]);
    // in a major key a major chord on V is the key's own: Mixolydian, as before
    expect(PG.chordScale({ ...D.prog, mode: 'major' }, { semi: 7, iv: '5', q: 'maj', b: 4 }).id).toBe('mixolydian');
    expect(PG.chordScale({ ...D.prog, mode: 'dorian' }, { semi: 7, iv: '5', q: 'maj', b: 4 }, true).id).toBe('phrygdom');
    // off the Improvise page the band's lines over that chord are what they have always been
    expect(PG.chordScale(D.prog, D.prog.items[3]).id).toBe('ionian');
    expect(PG.chordScale(D.prog, D.prog.items[3], true).id).toBe('phrygdom');
    // every note of those scales that the key has is the key's: A Dorian and D Mixolydian are the same seven notes
    const S = st('dorian'),
      a = IM.chordInfo(S.prog, 0)!.scale.pcs.slice().sort(),
      d = IM.chordInfo(S.prog, 1)!.scale.pcs.slice().sort();
    expect(a).toEqual(d);
  });
  it('every form names a drum groove, a bass line and patterns the app has', () => {
    JM.FORMS.forEach(f => {
      expect(GROOVES.some(g => g.name === f.groove)).toBe(true);
      expect(BASSLINES.some(b => b[0] === f.bass)).toBe(true);
      expect(COMPS.some(c => c[0] === f.gc)).toBe(true);
      expect(COMPS.some(c => c[0] === f.kc)).toBe(true);
      expect(f.tempo).toBeGreaterThanOrEqual(60);
      f.items.forEach(([semi, q, b]) => {
        expect(T.CH[q]).toBeTruthy();
        expect(semi).toBeGreaterThanOrEqual(0);
        expect(b % 4).toBe(0);
      });
    });
  });
  it('the form in play is the one loaded while its chords stand, in any key', () => {
    const S = st('blues');
    expect(JM.formOf(S)!.id).toBe('blues');
    expect(JM.formOf({ ...S, prog: { ...S.prog, key: 'G' } })!.id).toBe('blues');
    expect(JM.formOf({ ...S, prog: { ...S.prog, items: S.prog.items.slice(1) } })).toBeNull();
    const changed = clone(S);
    changed.prog.items[3].q = '9';
    expect(JM.formOf(changed)).toBeNull();
    expect(JM.formOf({ ...S, jam: { ...S.jam, form: '' } })).toBeNull();
  });
});

describe('what each player is told', () => {
  it('the text names notes and chords by their place in the key, so it is right in any key', () => {
    expect(JM.fill('{3}+{b7} for {1|7}, {b3}+{6} for {4|7}, {4}+{7} for {5|7}', 'A')).toBe('C♯+G for A7, C+F♯ for D7, D+G♯ for E7');
    expect(JM.fill('{3}+{b7} for {1|7}, {b3}+{6} for {4|7}, {4}+{7} for {5|7}', 'G')).toBe('B+F for G7, B♭+E for C7, C+F♯ for D7');
    expect(JM.fill('{1|m7} | {b2|m7}', 'D')).toBe('Dm7 | E♭m7');
    JM.FORMS.forEach(f =>
      ['C', 'F#', 'Bb', f.key].forEach(key => {
        const all = [f.line, f.what, ...ROLES.flatMap(r => f.roles[r])].map(x => JM.fill(x, key));
        all.forEach(x => expect(x).not.toMatch(/[{}]|undefined/));
        ROLES.forEach(r => expect(f.roles[r].length).toBe(3));
      })
    );
  });
  it('the notes the advice names are the notes of the chords, form by form', () => {
    const line = (id: string, role: (typeof ROLES)[number], k: number): string => JM.roleLines(st(id, {}, { role }))[k];
    // E9 is E G♯ B D F♯: its 7th, 9th and 5th are the top three strings; its 3rd, 7th and 9th the right hand
    expect(line('funk', 'rhythm', 1)).toContain('E9: D, F♯ and B sit side by side on one fret');
    expect(line('funk', 'lead', 1)).toContain('from G into G♯');
    expect(line('funk', 'keys', 1)).toContain('G♯, D and F♯ in the right hand');
    expect(line('funk', 'bass', 2)).toContain('D up to E');
    // Am7 (A C E G) and D7 (D F♯ A C): C stays, G falls to F♯
    expect(JM.fill(JM.formById('dorian')!.what, 'A')).toContain('share A and C; the only thing that moves is G falling to F♯');
    expect(line('dorian', 'rhythm', 0)).toBe('Two small shapes a fret apart: C with G over Am7, C with F♯ over D7.');
    expect(line('dorian', 'lead', 0)).toContain('Land on C over Am7 and on F♯ over D7');
    expect(line('dorian', 'bass', 1)).toContain('C♯ into D, G♯ into A');
    expect(line('dorian', 'keys', 0)).toContain('C–E–G over Am7, then C–D–F♯ over D7');
    // D, C and G: E is the 3rd of C, B the 3rd of G; the key's 7th is C, not C♯
    expect(line('mixo', 'lead', 0)).toContain('D major pentatonic (D E F♯ A B)');
    expect(line('mixo', 'lead', 1)).toContain('Lean on E over the C chord and on B over the G chord');
    expect(line('mixo', 'lead', 2)).toBe('Do not rest on C♯. The 7th of this key is C.');
    expect(line('mixo', 'bass', 1)).toContain('End the G bar on A, then drop to D');
    expect(line('mixo', 'keys', 1)).toContain(
      'From C to G keep G and move the other two down a step (C to B, E to D). From G to D keep D.'
    );
    // the blues: 3rd and 7th of A7, D7 and E7; the walk up from E to A
    expect(line('blues', 'rhythm', 1)).toBe('Or play only 3rd and 7th: C♯+G for A7, C+F♯ for D7, D+G♯ for E7.');
    expect(line('blues', 'lead', 0)).toContain('Over A7 bend or slide C up to C♯. Over D7 leave C alone');
    expect(line('blues', 'bass', 1)).toBe('Bar 12, on E7: walk E, F♯, G, G♯ up into A for the next chorus.');
    // Am G F E: the 5ths of the chords step down E D C B; the parallel triads step down too
    expect(line('desc', 'lead', 1)).toContain('Over E change G to G♯');
    expect(line('desc', 'lead', 2)).toContain('aim at E, then D, then C, then B');
    expect(line('desc', 'keys', 0)).toContain('C–E–A, B–D–G, A–C–F, G♯–B–E');
    expect(line('desc', 'bass', 0)).toContain('A, G, F, E');
    // Dm7 for sixteen, E♭m7 for eight: the "So What" voicing E A D G B, down a step D G C F A, up a half step F B♭ E♭ A♭ C
    expect(line('modal', 'keys', 0)).toContain('left hand E–A–D, right hand G–B');
    expect(line('modal', 'keys', 0)).toContain('(D–G–C–F–A)');
    expect(line('modal', 'keys', 2)).toContain('F, B♭, E♭, A♭, C');
    expect(line('modal', 'lead', 1)).toContain('B is the colour');
    expect(line('modal', 'rhythm', 1)).toContain('G–C–F or A–D–G');
    expect(line('modal', 'bass', 2)).toContain('E♭ on beat 1');
    // in another key the same advice names that key's notes
    expect(JM.roleLines(st('blues', {}, { role: 'keys' }, 'E'))[0]).toBe('Left hand, no roots: G♯+D for E7, G+C♯ for A7, A+D♯ for B7.');
    // no form in play: nothing to say
    expect(JM.roleLines(st('blues', {}, { form: '' }))).toEqual([]);
  });
  it('every chord tone the advice gives for a chord belongs to that chord', () => {
    const has = (root: string, q: string, notes: string[]): boolean => {
      const pcs = new Set(T.CH[q].pcset.map(x => (x + T.pc(root)) % 12));
      return notes.every(n => pcs.has(T.pc(n.replace('♯', '#').replace('♭', 'b'))));
    };
    expect(has('E', '9', ['D', 'F#', 'B', 'G#'])).toBe(true);
    expect(has('A', 'm7', ['C', 'G', 'E'])).toBe(true);
    expect(has('D', '7', ['C', 'F#'])).toBe(true);
    expect(has('A', '7', ['C#', 'G'])).toBe(true);
    expect(has('E', '7', ['D', 'G#'])).toBe(true);
    expect(has('C', 'maj', ['E'])).toBe(true);
    expect(has('G', 'maj', ['B'])).toBe(true);
    expect(has('E', 'maj', ['G#', 'B', 'E'])).toBe(true);
    expect(has('F', 'maj', ['A', 'C', 'F'])).toBe(true);
  });
});

describe('the notes for a role', () => {
  const pcs = (r: JM.RoleNotes | null, f: (n: JM.RoleNotes['notes'][number]) => boolean = () => true): string[] =>
    r ? r.notes.filter(f).map(n => n.n) : [];
  it('rhythm guitar and keys: the chord’s notes, its 3rd and 7th marked', () => {
    const S = st('blues');
    (['rhythm', 'keys'] as const).forEach(role => {
      const a = JM.roleNotes(S.prog, 0, role);
      expect(pcs(a)).toEqual(['A', 'C♯', 'E', 'G']);
      expect(pcs(a, n => n.hot)).toEqual(['C♯', 'G']);
      expect(pcs(a, n => n.root)).toEqual(['A']);
      expect(pcs(JM.roleNotes(S.prog, 4, role), n => n.hot)).toEqual(['F♯', 'C']);
      expect(pcs(JM.roleNotes(S.prog, 8, role), n => n.hot)).toEqual(['G♯', 'D']);
    });
    expect(pcs(JM.roleNotes(st('funk').prog, 0, 'keys'), n => n.hot)).toEqual(['G♯', 'D']);
    // a triad has a 3rd and no 7th
    expect(pcs(JM.roleNotes(st('desc').prog, 3, 'rhythm'))).toEqual(['E', 'G♯', 'B']);
    expect(pcs(JM.roleNotes(st('desc').prog, 3, 'rhythm'), n => n.hot)).toEqual(['G♯']);
  });
  it('every form, every chord: the marked notes are the chord’s own 3rd and 7th', () => {
    JM.FORMS.forEach(f => {
      const S = st(f.id);
      S.prog.items.forEach((it, i) => {
        const r = JM.roleNotes(S.prog, i, 'rhythm')!,
          rpc = (T.pc(S.prog.key) + it.semi) % 12,
          chord = T.CH[it.q].pcset.map(x => (x + rpc) % 12);
        expect(r.notes.map(n => n.pc).sort()).toEqual(chord.slice().sort());
        r.notes.filter(n => n.hot).forEach(n => expect([3, 4, 10, 11, 9]).toContain((n.pc - rpc + 12) % 12));
        expect(r.notes.filter(n => n.root).map(n => n.pc)).toEqual([rpc]);
      });
    });
  });
  it('bass: the root and 5th, and the note a fret below the next root', () => {
    const S = st('blues');
    // bar 4 is A7 and bar 5 is D7: C♯ leads in
    const a = JM.roleNotes(S.prog, 3, 'bass')!;
    expect(pcs(a)).toEqual(['A', 'E', 'C♯']);
    expect(pcs(a, n => n.hot)).toEqual(['C♯']);
    // bar 12 is E7 and the top is A7: G♯ leads in (the last note of the walk-up)
    expect(pcs(JM.roleNotes(S.prog, 11, 'bass'), n => n.hot)).toEqual(['G♯']);
    // the same chord again: nothing to approach
    expect(pcs(JM.roleNotes(S.prog, 0, 'bass'))).toEqual(['A', 'E']);
    expect(pcs(JM.roleNotes(st('funk').prog, 0, 'bass'))).toEqual(['E', 'B']);
    // Am7 to D7: C♯; D7 back to Am7: G♯
    expect(pcs(JM.roleNotes(st('dorian').prog, 0, 'bass'), n => n.hot)).toEqual(['C♯']);
    expect(pcs(JM.roleNotes(st('dorian').prog, 1, 'bass'), n => n.hot)).toEqual(['G♯']);
    // F to E: the note a fret below E is E♭ (D♯)
    expect(
      JM.roleNotes(st('desc').prog, 2, 'bass')!
        .notes.filter(n => n.hot)
        .map(n => n.pc)
    ).toEqual([3]);
    // the modal bridge: D leads up to E♭; and D itself is the root, so it is marked and not added twice
    const m = JM.roleNotes(st('modal').prog, 1, 'bass')!;
    expect(m.notes.map(n => [n.n, n.hot])).toEqual([
      ['D', true],
      ['A', false]
    ]);
  });
  it('the lead has no notes of its own here: the Improvise page shows what it always has', () => {
    expect(JM.roleNotes(st('blues').prog, 0, 'lead')).toBeNull();
    expect(JM.roleNotes(st('blues').prog, 0, 'nope')).toBeNull();
    const S = st('blues'),
      lead = IM.shown(S, 0),
      same = IM.shown({ ...S, jam: { ...DEF.jam } }, 0);
    expect(text([...lead.dots])).toBe(text([...same.dots]));
  });
  it('on the instrument: only those notes, squares on the marked ones, on guitar, bass and keys', () => {
    (['guitar', 'bass', 'keys'] as const).forEach(inst => {
      const S = st('blues', { inst }, { role: 'rhythm' }),
        x = IM.shown(S, 4),
        t = SH.tuningOf(S),
        pc = (k: string | number): number => (typeof k === 'number' ? k : t.midi[+k.split(':')[0]] + +k.split(':')[1]) % 12;
      // D7: D F♯ A C; squares on F♯ and C
      expect([...new Set([...x.dots.keys()].map(pc))].sort((a, b) => a - b)).toEqual([0, 2, 6, 9]);
      x.dots.forEach((d, k) => expect(!!d.sq).toBe([0, 6].includes(pc(k))));
      expect(IM.legend(S, { playing: false, idx: 4, beat: -1, lick: -1 }).colour).toContain('D7: D, F♯, A, C');
    });
    const B = st('blues', { inst: 'bass' }, { role: 'bass' }),
      x = IM.shown(B, 3),
      t = SH.tuningOf(B);
    expect(
      [...new Set([...x.dots.keys()].map(k => (t.midi[+String(k).split(':')[0]] + +String(k).split(':')[1]) % 12))].sort((a, b) => a - b)
    ).toEqual([1, 4, 9]);
  });
});

describe('who sits out', () => {
  const c = (S: AppState): PG.ProgCtx => ({
    prog: S.prog,
    inst: S.inst,
    tuning: SH.tuningOf(S),
    guitarTuning: S.tun.guitar,
    frets: S.frets
  });
  it('each role takes that member of the band out, and the saved band is not touched', () => {
    const S = st('blues'),
      before = text(S.prog);
    expect(JM.roleCtx(c(S), 'rhythm').prog.parts.guitar.role).toBe('off');
    expect(JM.roleCtx(c(S), 'rhythm').prog.parts.keys).toEqual(S.prog.parts.keys);
    expect(JM.roleCtx(c(S), 'keys').prog.parts.keys.role).toBe('off');
    expect(JM.roleCtx(c(S), 'keys').prog.parts.guitar).toEqual(S.prog.parts.guitar);
    expect(JM.roleCtx(c(S), 'bass').prog.bass).toBe('off');
    expect(JM.roleCtx(c(S), 'bass').prog.parts).toEqual(S.prog.parts);
    expect(text(S.prog)).toBe(before);
  });
  it('the lead is what the page has always done: only the lead run of the instrument on show sits out', () => {
    const S = st('blues', { inst: 'guitar' });
    expect(JM.roleCtx(c(S), 'lead')).toEqual(IM.soloCtx(c(S)));
    S.prog.parts.guitar.role = 'run';
    expect(JM.roleCtx(c(S), 'lead').prog.parts.guitar.role).toBe('off');
    expect(JM.roleCtx(c(S), 'lead')).toEqual(IM.soloCtx(c(S)));
    expect(S.prog.parts.guitar.role).toBe('run');
    // with nothing to take out the band is the very same band
    const K = st('blues', { inst: 'bass' });
    expect(JM.roleCtx(c(K), 'lead').prog).toBe(K.prog);
  });
  it('the plan of the band has no notes for the member who sits out', () => {
    const S = st('blues');
    const parts = (role: string): { guitar: number; keys: number; bass: number } => {
      const plan = PG.buildPlan(JM.roleCtx(c(S), role));
      return {
        guitar: plan.reduce((n, p) => n + p.notes.filter(e => e.part === 'guitar').length, 0),
        keys: plan.reduce((n, p) => n + p.notes.filter(e => e.part === 'keys').length, 0),
        bass: plan.reduce((n, p) => n + p.bass.length, 0)
      };
    };
    const all = parts('lead');
    expect(all.guitar * all.keys * all.bass).toBeGreaterThan(0);
    expect(parts('rhythm')).toEqual({ ...all, guitar: 0 });
    expect(parts('keys')).toEqual({ ...all, keys: 0 });
    expect(parts('bass')).toEqual({ ...all, bass: 0 });
  });
  it('the keys answer when trading, unless the player is the keys; the answer is a lead line from that member', () => {
    const G = st('blues', { inst: 'guitar' }),
      K = st('blues', { inst: 'keys' });
    expect(JM.answerPart(c(G), 'lead')).toBe('keys');
    expect(JM.answerPart(c(G), 'rhythm')).toBe('keys');
    expect(JM.answerPart(c(G), 'bass')).toBe('keys');
    expect(JM.answerPart(c(K), 'lead')).toBe('guitar');
    expect(JM.answerPart(c(G), 'keys')).toBe('guitar');
    const plan = PG.buildPlan(JM.answerCtx(JM.roleCtx(c(G), 'lead'), 'lead')),
      runs = plan.flatMap(p => p.notes.filter(e => e.run));
    expect(runs.length).toBeGreaterThan(12);
    runs.forEach(e => expect(e.part).toBe('keys'));
    expect(G.prog.parts.keys.role).toBe(DEF.prog.parts.keys.role);
  });
  it('says who sits out', () => {
    expect(JM.sitsOut(st('blues', {}, { role: 'rhythm' }))).toContain('guitar sits out');
    expect(JM.sitsOut(st('blues', {}, { role: 'bass' }))).toContain('bass sits out');
    expect(JM.sitsOut(st('blues', {}, { role: 'keys' }))).toContain('keys sit out');
    expect(JM.sitsOut(st('blues', {}, { role: 'lead' }))).toBe('');
    const R = st('blues', { inst: 'guitar' }, { role: 'lead' });
    R.prog.parts.guitar.role = 'run';
    expect(JM.sitsOut(R)).toBe('The band’s guitar lead sits out: the solo is yours.');
  });
});

describe('who plays in each bar', () => {
  /** The jam's choices, with some of them changed. */
  const J = (over: Partial<AppState['jam']> = {}): AppState['jam'] => Object.assign(clone(DEF.jam), over);
  const trade = (tlen: string, under = 'band', over: Partial<AppState['jam']> = {}): AppState['jam'] =>
    J({ band: 'trade', tlen, under, ...over });
  const who = (j: AppState['jam'], bars: number, formBars = 12): string =>
    Array.from({ length: bars }, (_, b) => {
      const c = JM.cueAt(j, b, formBars);
      return c.you ? (c.comp === 'on' ? 'Y' : c.comp === 'hit' ? 'h' : 'y') : 'B';
    }).join('');
  it('nothing switched on: every bar is the whole band as written, and playback need not ask', () => {
    for (let b = 0; b < 40; b++) expect(JM.cueAt(J(), b, 12)).toEqual(JM.FULL);
    expect(JM.FULL).toEqual({
      you: true,
      lead: true,
      comp: 'on',
      guitar: 'on',
      keys: 'on',
      bass: 'on',
      drums: 'on',
      level: 1,
      label: '',
      solo: ''
    });
    expect(JM.plain(J())).toBe(true);
    expect(JM.plain(DEF.jam)).toBe(true);
    expect(JM.plain(J({ band: 'stop' }))).toBe(false);
    expect(JM.plain(J({ members: { ...DEF.jam.members, drums: 'out' } }))).toBe(false);
    expect(JM.lane(J(), 3, 12)).toEqual([]);
    expect(JM.bandText(J(), 3, 12)).toBe('');
    expect(JM.endBar(J(), 12)).toBe(Infinity);
  });
  it('trading 1s, 2s, 4s and 8s: the player first, then the band, for two full cycles', () => {
    expect(who(trade('1'), 4)).toBe('YBYB');
    expect(who(trade('2'), 8)).toBe('YYBBYYBB');
    expect(who(trade('4'), 16)).toBe('YYYYBBBBYYYYBBBB');
    expect(who(trade('8'), 32)).toBe('YYYYYYYYBBBBBBBBYYYYYYYYBBBBBBBB');
    // over the drums alone: chords and bass are out in the player's bars, and back for the band's
    expect(who(trade('4', 'drums'), 16)).toBe('yyyyBBBByyyyBBBB');
    [1, 2, 4, 8].forEach(n =>
      ['band', 'drums'].forEach(under => {
        for (let b = 0; b < 4 * n; b++) {
          const c = JM.cueAt(trade(String(n), under), b, 12),
            mine = Math.floor(b / n) % 2 === 0;
          expect(c.you).toBe(mine);
          // the band's lead answers in the band's bars and is silent in the player's: never both at once
          expect(c.lead).toBe(!mine);
          expect(c.solo).toBe(mine ? '' : 'auto');
          expect(c.drums).toBe('on');
          expect(c.bass).toBe(mine && under === 'drums' ? 'off' : 'on');
          expect(c.comp).toBe(mine && under === 'drums' ? 'off' : 'on');
          expect([c.guitar, c.keys]).toEqual([c.comp, c.comp]);
          expect(c.label).toBe(mine ? `Your ${n}` : `Band’s ${n}`);
          expect(c.level).toBe(1);
        }
      })
    );
    // the trade runs on across the form: fours over a twelve-bar blues change who starts each chorus
    expect(who(trade('4'), 24)).toBe('YYYYBBBBYYYYBBBBYYYYBBBB');
    expect(['1', '2', '4', '8'].map(t => JM.tradeLen(trade(t), 12))).toEqual([1, 2, 4, 8]);
    expect(JM.tradeLen(J({ band: 'all', tlen: '4' }), 12) + JM.tradeLen(J({ band: 'stop' }), 12)).toBe(0);
  });
  it('trading whole choruses: each side is the form once through, whatever its length', () => {
    expect(JM.tradeLen(trade('chorus'), 12)).toBe(12);
    expect(JM.tradeLen(trade('chorus'), 4)).toBe(4);
    expect(who(trade('chorus'), 48)).toBe('Y'.repeat(12) + 'B'.repeat(12) + 'Y'.repeat(12) + 'B'.repeat(12));
    expect(who(trade('chorus'), 16, 4)).toBe('YYYYBBBBYYYYBBBB');
    expect(JM.cueAt(trade('chorus'), 0, 12).label).toBe('Your chorus');
    expect(JM.cueAt(trade('chorus'), 12, 12).label).toBe('Band’s chorus');
  });
  it('who starts: the band can go first, and then the player answers', () => {
    expect(who(trade('4', 'band', { first: 'band' }), 16)).toBe('BBBBYYYYBBBBYYYY');
    expect(who(trade('2', 'band', { first: 'you' }), 8)).toBe('YYBBYYBB');
    expect(JM.bandText(trade('4', 'band', { first: 'band' }), 0, 12)).toContain('first, then you answer');
  });
  it('what is under the player’s bars: the band, bass and drums, drums alone, or nobody', () => {
    const mine = (under: string): string[] => {
      const c = JM.cueAt(trade('4', under), 1, 12);
      return [c.guitar, c.keys, c.bass, c.drums];
    };
    expect(mine('band')).toEqual(['on', 'on', 'on', 'on']);
    expect(mine('rhythm')).toEqual(['off', 'off', 'on', 'on']);
    expect(mine('drums')).toEqual(['off', 'off', 'off', 'on']);
    expect(mine('none')).toEqual(['off', 'off', 'off', 'off']);
    // the band's own bars are never thinned out by that choice
    ['band', 'rhythm', 'drums', 'none'].forEach(under => {
      const c = JM.cueAt(trade('4', under), 5, 12);
      expect([c.guitar, c.keys, c.bass, c.drums, c.you]).toEqual(['on', 'on', 'on', 'on', false]);
    });
  });
  it('who answers: keys or guitar with a lead line over the band, the bass in place of its line, the drums alone', () => {
    const at = (answer: string): JM.Cue => JM.cueAt(trade('4', 'band', { answer }), 4, 12);
    expect([at('keys').solo, at('keys').lead, at('keys').comp, at('keys').bass]).toEqual(['keys', true, 'on', 'on']);
    expect([at('guitar').solo, at('guitar').lead]).toEqual(['guitar', true]);
    // a bass solo: the chords stay under it, quieter, and the bass leaves its own line
    expect([at('bass').solo, at('bass').lead, at('bass').comp, at('bass').bass]).toEqual(['bass', false, 'on', 'off']);
    expect(at('bass').level).toBeLessThan(1);
    // a drums break: everyone else stops
    expect([at('drums').solo, at('drums').comp, at('drums').bass, at('drums').drums]).toEqual(['drums', 'off', 'off', 'on']);
    // the player's own bars are the same whoever answers
    ['auto', 'keys', 'guitar', 'bass', 'drums'].forEach(answer => expect(JM.cueAt(trade('4', 'band', { answer }), 0, 12).solo).toBe(''));
  });
  it('stop time: a hit on beat 1 of every bar, and the band back in for the last bar of the form', () => {
    expect(who(J({ band: 'stop' }), 24)).toBe('hhhhhhhhhhhYhhhhhhhhhhhY');
    expect(who(J({ band: 'stop' }), 8, 4)).toBe('hhhYhhhY');
    // a form shorter than four bars has no last bar to come back in for
    expect(who(J({ band: 'stop' }), 6, 2)).toBe('hhhhhh');
    const c = JM.cueAt(J({ band: 'stop' }), 0, 12);
    expect([c.comp, c.guitar, c.keys, c.bass, c.drums, c.lead, c.you]).toEqual(['hit', 'hit', 'hit', 'hit', 'hit', false, true]);
  });
  it('solos in turn: a chorus each in the order given, and round again', () => {
    const j = J({ band: 'solos', order: ['you', 'keys', 'bass', 'drums'] }),
      solo = (chorus: number, formBars = 12): string => {
        // every bar of a chorus belongs to the same soloist
        const all = new Set(Array.from({ length: formBars }, (_, b) => JM.cueAt(j, chorus * formBars + b, formBars).label));
        expect(all.size).toBe(1);
        return [...all][0];
      };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(c => solo(c))).toEqual([
      'Your solo',
      'Keys solo',
      'Bass solo',
      'Drums break',
      'Your solo',
      'Keys solo',
      'Bass solo',
      'Drums break',
      'Your solo'
    ]);
    expect([0, 1, 2, 3].map(c => solo(c, 4))).toEqual(['Your solo', 'Keys solo', 'Bass solo', 'Drums break']);
    expect([0, 1, 2, 3, 4, 5].map(c => JM.soloistAt(j, c))).toEqual(['you', 'keys', 'bass', 'drums', 'you', 'keys']);
    expect([0, 12, 24, 36].map(b => JM.cueAt(j, b, 12).you)).toEqual([true, false, false, false]);
    expect([0, 12, 24, 36].map(b => JM.cueAt(j, b, 12).solo)).toEqual(['', 'keys', 'bass', 'drums']);
    // the band comps under the player and under the keys; only the drummer plays in the break
    expect([0, 12, 24, 36].map(b => JM.cueAt(j, b, 12).comp)).toEqual(['on', 'on', 'on', 'off']);
    expect([0, 12, 24, 36].map(b => JM.cueAt(j, b, 12).bass)).toEqual(['on', 'on', 'off', 'off']);
    // one soloist, or the same one twice running, is allowed; an empty order is the player alone
    expect([0, 1, 2].map(c => JM.soloistAt(J({ order: ['guitar', 'guitar', 'you'] }), c))).toEqual(['guitar', 'guitar', 'you']);
    expect(JM.soloistAt(J({ order: [] }), 5)).toBe('you');
    const l = JM.lane(j, 13, 12);
    expect(l.map(s => s.label)).toEqual(['You', 'Keys', 'Bass', 'Drums break']);
    expect(l.map(s => s.on)).toEqual([false, true, false, false]);
    expect(JM.lane(j, 50, 12).map(s => s.on)).toEqual([true, false, false, false]);
    expect(JM.bandText(j, 13, 12)).toContain('Now: the keys solo');
  });
  it('each member In, Out or Auto for the jam', () => {
    const m = (over: Record<string, string>): Record<string, string> => ({ ...DEF.jam.members, ...over });
    // Out: silent in every bar, whatever the bar asks
    const out = JM.cueAt(J({ members: m({ drums: 'out', bass: 'out', keys: 'out', guitar: 'out' }) }), 3, 12);
    expect([out.drums, out.bass, out.keys, out.guitar]).toEqual(['off', 'off', 'off', 'off']);
    // In: playing in every bar, even where stop time or trading would thin it out
    const stop = JM.cueAt(J({ band: 'stop', members: m({ drums: 'in', keys: 'in' }) }), 0, 12);
    expect([stop.drums, stop.keys, stop.guitar, stop.bass]).toEqual(['on', 'on', 'hit', 'hit']);
    const tr = JM.cueAt(trade('4', 'none', { members: m({ bass: 'in' }) }), 0, 12);
    expect([tr.drums, tr.bass, tr.guitar, tr.keys]).toEqual(['off', 'on', 'off', 'off']);
    // one member only: the others do what the bar asks
    const one = JM.cueAt(J({ members: m({ guitar: 'out' }) }), 0, 12);
    expect([one.guitar, one.keys, one.bass, one.drums]).toEqual(['off', 'on', 'on', 'on']);
    // the lead line In: a member of the band solos in every bar; Out: none does, even when trading
    expect(JM.cueAt(J({ members: m({ lead: 'in' }) }), 7, 12).solo).toBe('auto');
    expect(JM.cueAt(trade('4', 'band', { members: m({ lead: 'out' }) }), 4, 12).solo).toBe('');
    expect(JM.cueAt(trade('4', 'band', { members: m({ lead: 'out' }) }), 4, 12).lead).toBe(false);
    // a bass set Out has no solo either
    expect(JM.cueAt(trade('4', 'band', { answer: 'bass', members: m({ bass: 'out' }) }), 4, 12).solo).toBe('');
  });
  it('the band for the jam: In and Out change the band that is planned, and the saved band is not touched', () => {
    const S = st('blues', {}, { role: 'rhythm' }),
      c = { prog: S.prog, inst: S.inst } as PG.ProgCtx,
      m = (over: Record<string, string>): { role: string; members: Record<string, string> } => ({
        role: S.jam.role,
        members: { ...DEF.jam.members, ...over }
      });
    const before = JSON.stringify(S.prog);
    // the role takes the guitar out; In puts it back; Out silences the keys and the bass
    expect(JM.jamCtx(c, m({})).prog.parts.guitar.role).toBe('off');
    expect(JM.jamCtx(c, m({ guitar: 'in' })).prog.parts.guitar.role).toBe('chords');
    expect(JM.jamCtx(c, m({ keys: 'out' })).prog.parts.keys.role).toBe('off');
    expect(JM.jamCtx(c, m({ bass: 'out' })).prog.bass).toBe('off');
    // a member that is off on its Band page plays when set In
    const off = clone(S);
    off.prog.parts.keys.role = 'off';
    off.prog.bass = 'off';
    const oc = { prog: off.prog, inst: off.inst } as PG.ProgCtx;
    expect(JM.jamCtx(oc, m({})).prog.parts.keys.role).toBe('off');
    expect(JM.jamCtx(oc, m({ keys: 'in', bass: 'in' })).prog.parts.keys.role).toBe('chords');
    expect(JM.jamCtx(oc, m({ keys: 'in', bass: 'in' })).prog.bass).toBe('rootfifth');
    // the lead line Out: a member that plays a lead run is silent
    const run = clone(S);
    run.prog.parts.keys.role = 'run';
    expect(JM.jamCtx({ prog: run.prog, inst: run.inst } as PG.ProgCtx, m({ lead: 'out' })).prog.parts.keys.role).toBe('off');
    expect(JM.jamCtx({ prog: run.prog, inst: run.inst } as PG.ProgCtx, m({})).prog.parts.keys.role).toBe('run');
    expect(JSON.stringify(S.prog)).toBe(before);
    // with everything on Auto it is the band the role alone gives
    ROLES.forEach(role => expect(JM.jamCtx(c, { role, members: DEF.jam.members }).prog).toEqual(JM.roleCtx(c, role).prog));
  });
  it('a long jam: eight sections, the chords out for the intro and the drop, the loudest at the peak, then it ends', () => {
    expect(JM.SECTIONS.map(s => s[0])).toEqual(['Intro', 'Groove', 'Solo starts', 'Build', 'Peak', 'Drop', 'Rebuild', 'Out']);
    // a section is whole forms adding up to eight bars or more; a 32-bar form is cut into its eights
    expect([1, 2, 4, 8, 12, 16, 20, 32].map(JM.sectionBars)).toEqual([8, 8, 8, 8, 12, 16, 20, 8]);
    const sh = J({ band: 'shape' }),
      at = (b: number): JM.Cue => JM.cueAt(sh, b, 4);
    expect([0, 7, 8, 16, 24, 32, 40, 48, 56, 63].map(b => at(b).label)).toEqual([
      'Intro',
      'Intro',
      'Groove',
      'Solo starts',
      'Build',
      'Peak',
      'Drop',
      'Rebuild',
      'Out',
      'Out'
    ]);
    expect([0, 8, 16, 24, 32, 40, 48, 56].map(b => at(b).comp)).toEqual(['off', 'on', 'on', 'on', 'on', 'off', 'on', 'on']);
    expect([0, 8, 16, 24, 32, 40, 48, 56].map(b => at(b).you)).toEqual([false, false, true, true, true, false, true, false]);
    const levels = [0, 8, 16, 24, 32, 40, 48, 56].map(b => at(b).level);
    expect(Math.max(...levels)).toBe(levels[4]);
    expect(Math.min(...levels)).toBe(levels[5]);
    levels.forEach(l => expect(l > 0.4 && l <= 1).toBe(true));
    for (let b = 0; b < 64; b++) expect([at(b).bass, at(b).drums, at(b).lead]).toEqual(['on', 'on', false]);
    // it ends on a form boundary: after eight sections
    expect(JM.endBar(sh, 4)).toBe(64);
    expect(JM.endBar(sh, 12)).toBe(96);
    expect(JM.endBar(sh, 32)).toBe(64);
    [4, 12, 32].forEach(n => expect(JM.endBar(sh, n) % n).toBe(0));
  });
  it('the long jam can be edited: sections left out, their lengths in bars or choruses, how loud each is', () => {
    const shape = clone(DEF.jam.shape);
    shape[0].on = false; // no intro
    shape[5].on = false; // no drop
    shape[1].len = '4'; // Groove: 4 bars
    shape[2].len = '2c'; // Solo starts: two choruses
    shape[4].level = 3; // a quieter peak
    const j = J({ band: 'shape', shape }),
      plan = JM.shapePlan(j, 12);
    expect(plan.map(s => s.name)).toEqual(['Groove', 'Solo starts', 'Build', 'Peak', 'Rebuild', 'Out']);
    expect(plan.map(s => s.bars).slice(0, 5)).toEqual([4, 24, 12, 12, 12]);
    expect(plan.map(s => s.start)).toEqual([0, 4, 28, 40, 52, 64]);
    // 4 + 24 + 12×4 = 76 bars is not a whole number of twelves: the last section runs on to the form boundary
    expect(plan[5].bars).toBe(12 + 8);
    expect(JM.endBar(j, 12)).toBe(84);
    expect(JM.endBar(j, 12) % 12).toBe(0);
    expect([0, 3, 4, 27, 28, 40, 52, 64, 83].map(b => JM.cueAt(j, b, 12).label)).toEqual([
      'Groove',
      'Groove',
      'Solo starts',
      'Solo starts',
      'Build',
      'Peak',
      'Rebuild',
      'Out',
      'Out'
    ]);
    // the peak is as loud as it was set to be: quieter than the build now
    expect(JM.cueAt(j, 40, 12).level).toBeLessThan(JM.cueAt(j, 28, 12).level);
    // every length and every form: the end is always on a form boundary
    [1, 3, 4, 7, 12, 32].forEach(formBars =>
      ['auto', '4', '8', '12', '16', '1c', '3c'].forEach(len => {
        const k = J({ band: 'shape', shape: DEF.jam.shape.map(s => ({ ...s, len })) }),
          end = JM.endBar(k, formBars),
          p = JM.shapePlan(k, formBars);
        expect(end % formBars).toBe(0);
        expect(p.reduce((a, s) => a + s.bars, 0)).toBe(end);
        p.forEach((s, i) => expect(s.start).toBe(p.slice(0, i).reduce((a, x) => a + x.bars, 0)));
      })
    );
    // with every section switched off the jam plays as it starts
    expect(JM.shapePlan({ shape: DEF.jam.shape.map(s => ({ ...s, on: false })) }, 4).length).toBe(8);
    // the default set-up is the long jam as it has always been
    expect(JM.shapePlan(DEF.jam, 4).map(s => [s.start, s.bars])).toEqual([0, 8, 16, 24, 32, 40, 48, 56].map(b => [b, 8]));
  });
  it('a number of choruses: the tune ends by itself after that many times through the form', () => {
    expect(JM.endBar(J({ choruses: 3 }), 12)).toBe(36);
    expect(JM.endBar(J({ choruses: 1 }), 4)).toBe(4);
    expect(JM.endBar(J({ choruses: 0 }), 4)).toBe(Infinity);
    expect(JM.endBar(trade('4', 'band', { choruses: 2 }), 12)).toBe(24);
    // the long jam has its own length
    expect(JM.endBar(J({ band: 'shape', choruses: 2 }), 4)).toBe(64);
    expect(JM.endText(J({ choruses: 3 }), 12)).toContain('After 3 times through the form');
    expect(JM.endText(J({ choruses: 0 }), 12)).toContain('Last time');
  });
  it('the endings: the home chord, held, slowed into, or after a tag of the last bars', () => {
    expect(['home', 'hold', 'rit', 'tag2', 'tag4'].map(e => JM.tagBars(e, 12))).toEqual([0, 0, 0, 2, 4]);
    // a form shorter than the tag is repeated whole
    expect([JM.tagBars('tag4', 2), JM.tagBars('tag2', 1), JM.tagBars('tag4', 4)]).toEqual([2, 1, 4]);
    // three times in all: once as the end of the form, twice more
    expect(JM.TAG_REPEATS).toBe(2);
    expect(JM.endRing('home')).toEqual({ beats: 3.5, bars: 1 });
    expect(JM.endRing('hold').bars).toBe(2);
    expect(JM.endRing('hold').beats).toBeGreaterThan(4);
    expect(JM.endText(J({ ending: 'tag2' }), 12)).toContain('last 2 bars twice more');
    expect(JM.endText(J({ ending: 'rit' }), 12)).toContain('slows down');
    // in the tag everyone who is in plays, and nobody solos
    const t = JM.tagCue(J({ members: { ...DEF.jam.members, keys: 'out' } }));
    expect([t.guitar, t.keys, t.bass, t.drums, t.lead, t.solo, t.label]).toEqual(['on', 'off', 'on', 'on', false, '', 'Tag']);
  });
  it('slowing down: full tempo until the last two bars, then evenly down to two thirds', () => {
    const f = (left: number): number => JM.ritFactor('rit', left, 16);
    expect(f(200)).toBe(1);
    expect(f(33)).toBe(1);
    expect(f(32)).toBe(1);
    expect(f(1)).toBeCloseTo(2 / 3, 6);
    for (let left = 32; left > 1; left--) expect(f(left - 1)).toBeLessThan(f(left));
    expect(f(16)).toBeGreaterThan(0.8);
    // no other ending changes the tempo
    ['home', 'hold', 'tag2', 'tag4'].forEach(e => [1, 8, 32].forEach(left => expect(JM.ritFactor(e, left, 16)).toBe(1)));
    // a triplet feel has twelve steps to the bar
    expect(JM.ritFactor('rit', 24, 12)).toBe(1);
    expect(JM.ritFactor('rit', 1, 12)).toBeCloseTo(2 / 3, 6);
  });
  it('a drums break: kick on every beat, snare and toms between, only sounds the kit has', () => {
    const kit = new Set(TRACKS.map(t => t[0]));
    [16, 12].forEach(steps => {
      for (let bar = 0; bar < 4; bar++) {
        let n = 0;
        for (let s = 0; s < steps; s++) {
          const hits = JM.breakHits(s, steps, bar);
          hits.forEach(([id, v]) => {
            expect(kit.has(id)).toBe(true);
            expect(v > 0 && v <= 1).toBe(true);
          });
          expect(hits.some(h => h[0] === 'kick')).toBe(s % (steps / 4) === 0);
          n += hits.filter(h => h[0] === 'snare' || h[0] === 'tom1' || h[0] === 'tom2').length;
        }
        // busier than a groove: more than half the steps of the bar have a snare or a tom
        expect(n).toBeGreaterThan(steps / 2);
      }
      // the two bars differ, and a crash marks every fourth bar
      expect(JSON.stringify(JM.breakHits(1, steps, 0))).not.toBe(JSON.stringify(JM.breakHits(1, steps, 1)));
      expect(JM.breakHits(0, steps, 0).some(h => h[0] === 'ohh')).toBe(true);
      expect(JM.breakHits(0, steps, 1).some(h => h[0] === 'ohh')).toBe(false);
    });
  });
  it('a bass solo sits in the bass: between its low E and the C two octaves up', () => {
    for (let m = 24; m <= 100; m++) {
      const b = JM.bassSoloNote(m);
      expect(b >= 40 && b <= 60).toBe(true);
      expect((b - m) % 12 === 0).toBe(true);
    }
    expect(JM.bassSoloNote(45)).toBe(45);
    expect(JM.bassSoloNote(69)).toBe(57);
  });
  it('the strip above the chords shows whose bars are coming and marks the ones sounding', () => {
    const l = JM.lane(trade('4'), 5, 12);
    expect(l.map(s => s.label)).toEqual(['You', 'Band', 'You', 'Band']);
    expect(l.map(s => s.on)).toEqual([false, true, false, false]);
    expect(JM.lane(trade('4'), 9, 12).map(s => s.on)).toEqual([true, false, false, false]);
    expect(JM.lane(trade('2', 'drums'), -1, 12).map(s => s.on)).toEqual([false, false, false, false]);
    expect(JM.lane(trade('2', 'drums'), -1, 12)[0].sub).toContain('over drums');
    expect(JM.lane(trade('4', 'band', { first: 'band', answer: 'bass' }), 0, 12).map(s => s.label)).toEqual(['Bass', 'You', 'Bass', 'You']);
    const s = JM.lane(J({ band: 'shape' }), 20, 4);
    expect(s.length).toBe(8);
    expect(s.findIndex(x => x.on)).toBe(2);
    JAM_BANDS.forEach(([band]) => expect(typeof JM.bandText(J({ band }), 2, 12)).toBe('string'));
    expect(JM.bandText(trade('4', 'drums'), 0, 12)).toContain('over the drums alone');
    expect(JM.bandText(J({ band: 'shape' }), 40, 4)).toContain('Now: Drop');
  });
});

describe('the page and the sheet', () => {
  const now: IM.ImpNow = { playing: false, idx: -1, beat: -1, lick: -1 };
  it('the Jam controls: the form in play, the role, what the band does, and the player’s three lines', () => {
    const S = st('blues', {}, { role: 'bass', band: 'trade', tlen: '4' }),
      j = IM.top(S, now).jam!;
    expect(j.form.value).toBe('blues');
    const groups = j.form.options.filter((o): o is { label: string; items: [string, string][] } => !Array.isArray(o));
    expect(groups.map(g => g.label)).toEqual(['Yours', 'Jam forms', 'Library progressions']);
    expect(groups[1].items.map(o => o[0])).toEqual(JAM_FORMS.map(f => f[0]));
    expect(groups[2].items.length).toBe(PRESETS.length);
    expect(j.role).toEqual({ value: 'bass', options: JAM_ROLES });
    expect(j.band.value).toBe('trade');
    expect(j.tlen.filter(c => c.on).map(c => c.value)).toEqual(['4']);
    expect(j.under.map(u => u.on)).toEqual([true, false, false, false]);
    expect(j.lane.map(s => s.label)).toEqual(['You', 'Band', 'You', 'Band']);
    expect(j.head).toBe('Bass on 12-bar blues');
    expect(j.lines.length).toBe(3);
    expect(j.text).toContain('bass sits out');
    expect([j.canEnd, j.undo, j.phase]).toEqual([false, false, '']);
    expect(j.key.value).toBe('A');
    expect(j.key.options.length).toBe(T.ROOTS.flat().length);
    expect(j.members.map(m => m.id)).toEqual(['drums', 'bass', 'keys', 'guitar', 'lead']);
    j.members.forEach(m => expect(m.items.filter(c => c.on).map(c => c.label)).toEqual(['Auto']));
    expect(j.shape.length).toBe(8);
    expect(Object.keys(j.sums).sort()).toEqual(['band', 'parts', 'saved', 'shape', 'trade']);
    Object.values(j.sums).forEach(s => expect(s.length).toBeGreaterThan(0));
    // while the band plays: the bar sounding is marked, the ending can be called, and Undo is offered when there is one
    const p = IM.top(S, { ...now, playing: true, idx: 5, beat: 1, jam: { phase: 'form', bar: 5, armed: false }, undo: true }).jam!;
    expect(p.lane.map(s => s.on)).toEqual([false, true, false, false]);
    expect([p.canEnd, p.undo, p.phase, p.armed]).toEqual([true, true, 'form', false]);
    expect(IM.top(S, { ...now, playing: true, jam: { phase: 'end', bar: 12, armed: true } }).jam!.canEnd).toBe(false);
    // nothing switched on, no form: the controls and one line
    const plain = IM.top(Object.assign(clone(DEF), { view: 'jam' as const }), now).jam!;
    expect([plain.trading, plain.lane.length, plain.lines.length]).toEqual([false, 0, 0]);
    // a library progression in the session is named in the dropdown; the saved set-ups are listed
    const L = Object.assign(clone(DEF), { view: 'jam' as const });
    expect(IM.top(L, now).jam!.form.value).toBe('lib:' + PRESETS.findIndex(x => x.name === L.prog.from));
    const mine = { name: 'Mine', key: 'A', mode: 'mixolydian', items: [], tempo: 92, bass: 'walking', gc: 'strum', kc: 'pad', from: '' };
    const saved = IM.top(S, { ...now, jams: [{ ...mine, groove: null, jam: clone(DEF.jam) }] }).jam!.saved;
    expect(saved.map(x => x.name)).toEqual(['Mine']);
  });
  it('the Jam controls are on the Jam page only: the Workshop’s Improvise part has none, and the player is the soloist there', () => {
    const S = st('blues', { view: 'improvise' }, { role: 'bass', band: 'trade' });
    expect(IM.top(S, now).jam).toBeNull();
    expect(IM.jamRole(S)).toBe('lead');
    expect(IM.jamRole(st('blues', {}, { role: 'bass' }))).toBe('bass');
    // the instrument there shows the soloist's notes whatever role was last chosen for a jam
    const lead = st('blues', { view: 'improvise' }, { role: 'lead' });
    expect([...IM.shown(S, 0).dots.keys()]).toEqual([...IM.shown(lead, 0).dots.keys()]);
    expect([...IM.shown(st('blues', {}, { role: 'bass' }), 0).dots.keys()]).not.toEqual([...IM.shown(lead, 0).dots.keys()]);
  });
  it('the drill "Call, space, answer, space" has given way to trading with the band', () => {
    expect(IMP_DRILLS.map(d => d[0])).toEqual(['free', 'beat1', 'three', 'string', 'rhythm']);
    expect(loadState({ imp: { drill: 'trade' } }).imp.drill).toBe('free');
    IM.top(st('blues'), now).bars.forEach(b => expect(b.tag).toBe(''));
  });
  it('the Jamming sheet: each player’s three lines for the form in play, and how a jam is run', () => {
    // it is the Jam page's first sheet, and not one of the Improvise sheets
    expect(IMP_SHEETS.map(s => s[0])).not.toContain('jam');
    expect(loadState({ imp: { sheet: 'jam' } }).imp.sheet).toBe(DEF.imp.sheet);
    const S = st('dorian', {}, { role: 'keys' });
    const r = IM.ref(S, now, true),
      b = r.body;
    expect([r.sheet, r.sheets.length]).toEqual(['jam', JAM_SHEETS.length]);
    expect(b.title).toBe('Jamming: Two-chord Dorian');
    expect(b.intro).toContain('Am7 | D7, a bar each');
    // a row for each chair the player can take, then the drummer's
    expect(b.table!.rows.map(r => text(r.cells[0]))).toEqual(
      JAM_ROLES.map(r => r[1])
        .concat('Drums')
        .map(n => text([[{ b: n }]]))
    );
    b.table!.rows.forEach(r => expect(r.cells[1].length).toBe(3));
    expect(b.table!.rows.map(r => r.cur)).toEqual([false, false, false, true, false]);
    const heads = b.tips!.map(t => t.head).join(' | ');
    [
      'Call the tune',
      'Start together',
      'End together',
      'Hand signals',
      'When you are lost',
      'While someone else solos, as keys',
      'Keys people call',
      'Good manners'
    ].forEach(h => expect(heads).toContain(h));
    expect(new Set(b.tips!.map(t => t.head)).size).toBe(b.tips!.length);
    expect(text(b.tips)).toContain('Comp in the gaps');
    // with no form in play the sheet still says how a jam is run
    const none = JM.sheet({ ...S, jam: { ...S.jam, form: '' } });
    expect(none.title).toBe('Jamming');
    expect(none.table).toBeNull();
    expect(none.tips!.length).toBe(b.tips!.length);
  });
  it('saved choices are checked on load', () => {
    expect(
      loadState({
        jam: {
          form: 'nope',
          role: 'drums',
          band: 't3',
          under: 'x',
          count: 'yes',
          tlen: '3',
          first: 'me',
          answer: 'sax',
          members: { drums: 'loud', kazoo: 'in' },
          order: ['sax', 7],
          shape: 'long',
          ending: 'fade',
          choruses: -4,
          keyIn: 'x',
          open: ['x']
        }
      }).jam
    ).toEqual(DEF.jam);
    expect(loadState({ jam: 'jam' }).jam).toEqual(DEF.jam);
    const good = {
      ...clone(DEF.jam),
      form: 'modal',
      role: 'keys',
      band: 'solos',
      under: 'rhythm',
      count: 2,
      tlen: 'chorus',
      first: 'band',
      answer: 'drums',
      members: { drums: 'in', bass: 'out', keys: 'auto', guitar: 'in', lead: 'out' },
      order: ['drums', 'you', 'bass'],
      ending: 'tag4',
      choruses: 8,
      keyIn: 'session',
      open: ['band', 'shape']
    };
    good.shape[3] = { on: false, len: '2c', level: 5 };
    expect(loadState({ jam: good }).jam).toEqual(good);
    // a save from before the Jam page: the trade length was part of the band's setting, and the count-in a switch
    const old = loadState({ jam: { form: 'modal', role: 'keys', band: 't8', under: 'drums', count: true } }).jam;
    expect([old.form, old.role, old.band, old.tlen, old.under, old.count]).toEqual(['modal', 'keys', 'trade', '8', 'drums', 1]);
    expect(loadState({ jam: { band: 't2', count: false } }).jam).toEqual({ ...DEF.jam, band: 'trade', tlen: '2' });
    expect(loadState({ jam: { band: 'shape' } }).jam.band).toBe('shape');
    // a long jam needs a section: with all of them off it is the default again; a damaged section is mended
    expect(loadState({ jam: { shape: DEF.jam.shape.map(s => ({ ...s, on: false })) } }).jam.shape).toEqual(DEF.jam.shape);
    expect(loadState({ jam: { shape: [{ on: true, len: '99', level: 40 }, null] } }).jam.shape[0]).toEqual({
      on: true,
      len: 'auto',
      level: 5
    });
  });
  it('saved jam set-ups are checked on load: a whole one is kept, anything else is left out', () => {
    const one = {
      name: 'Friday blues',
      key: 'A',
      mode: 'mixolydian',
      items: JM.formItems(JM.formById('blues')!),
      tempo: 96,
      bass: 'walking',
      gc: 'quarters',
      kc: 'charleston',
      from: '12-bar blues',
      groove: clone(GROOVES[0]),
      jam: { ...clone(DEF.jam), band: 'trade', tlen: '8' }
    };
    expect(cleanJams([one])).toEqual([one]);
    expect(cleanJams('x')).toEqual([]);
    expect(cleanJams([null, 3, {}, { ...one, name: '' }, { ...one, key: 'H' }, { ...one, mode: 'x' }, { ...one, items: [] }])).toEqual([]);
    // what can be mended is mended: an unknown bass line, a tempo out of range, a damaged jam, no groove
    const m = cleanJams([{ ...one, bass: 'x', tempo: 9999, jam: { band: 't4', count: true }, groove: 'x' }])[0];
    expect([m.bass, m.tempo, m.groove]).toEqual([DEF.prog.bass, 300, null]);
    expect([m.jam.band, m.jam.tlen, m.jam.count]).toEqual(['trade', '4', 1]);
    expect(cleanSaved({ jams: [one, { name: 'bad' }] }).jams.length).toBe(1);
    expect(cleanSaved({}).jams).toEqual([]);
  });
});
