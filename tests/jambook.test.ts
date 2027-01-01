// The drum and bass playbook: its cheat sheets, the feels that set the band, the sheets of the Jam page's reference panel,
// and the clock of the twenty-minute routine.
import { describe, it, expect } from 'vitest';
import * as JB from '../src/jambook';
import * as JM from '../src/jam';
import * as IM from '../src/improv';
import * as PN from '../src/panels';
import { clone, DEF, cleanJam, type AppState } from '../src/state';
import { BASSLINES, GROOVES, JAM_SHEETS } from '../src/data';

const jam = (over: Partial<AppState['jam']> = {}): AppState => {
  const S = Object.assign(clone(DEF), { view: 'jam' });
  Object.assign(S.jam, over);
  return S;
};
const now: IM.ImpNow = { playing: false, idx: -1, beat: -1, lick: -1 };

describe('the cheat sheets', () => {
  it('six parts of the kit and ten notes of a bass line, each with a job, and ten habits for each player', () => {
    expect(JB.KIT_JOBS.map(r => r[0])).toEqual(['Kick', 'Snare', 'Hi-hat', 'Ride', 'Crash', 'Toms']);
    expect(JB.BASS_JOBS.map(r => r[1])).toEqual([
      'Foundation',
      'Stability',
      'Character',
      'Colour',
      'Energy',
      'Movement',
      'Tension',
      'Continuity',
      'Percussion',
      'Space'
    ]);
    expect([JB.DRUM_HABITS.length, JB.BASS_HABITS.length, JB.TOGETHER.length]).toEqual([10, 10, 10]);
    expect(JB.drumCheat().rows).toBe(JB.KIT_JOBS);
    expect(JB.bassCheat().habits).toBe(JB.BASS_HABITS);
  });
  it('every bass line of the band but Off says what it is for', () => {
    BASSLINES.forEach(([id]) => expect(!!JB.lineJob(id)).toBe(id !== 'off'));
    const S = jam();
    S.prog.mtab = 'bass';
    S.prog.bass = 'pedal';
    const body = PN.mix(S, { grooves: [], sounds: [], grooveName: '', soundName: '' } as unknown as Parameters<typeof PN.mix>[1]).body;
    expect(body).toMatchObject({ kind: 'bass', job: JB.lineJob('pedal') });
    // and the Drums page has the drummer's sheet under its grid
    S.view = 'rhythm';
    expect(PN.stepGrid(S)).toMatchObject({ active: true, cheat: { rows: JB.KIT_JOBS } });
  });
});

describe('feels', () => {
  it('ten feels, each a groove and a bass line the band has, no two the same pair', () => {
    expect(JB.FEELS.length).toBe(10);
    JB.FEELS.forEach(f => {
      expect(GROOVES.some(g => g.name === f.groove)).toBe(true);
      expect(BASSLINES.some(b => b[0] === f.line && b[0] !== 'off')).toBe(true);
      expect(JB.feelGroove(f)).toBe('g' + GROOVES.findIndex(g => g.name === f.groove));
    });
    expect(new Set(JB.FEELS.map(f => f.groove + '|' + f.line)).size).toBe(10);
    expect(JB.feelOpts().length).toBe(11);
  });
  it('the feel on show is the one whose groove and bass line the band has', () => {
    const S = jam();
    expect(JB.feelOf(S)).toBe('');
    S.groove = clone(GROOVES.find(g => g.name === 'Funk 16ths')!);
    S.prog.bass = 'funk';
    expect(JB.feelOf(S)).toBe('funky');
    // a bass line written for the form is not the feel's line
    S.jam.parts.bass = 'std';
    expect(JB.feelOf(S)).toBe('');
    expect(JB.feelById('nope')).toBeNull();
  });
});

describe('the sheets of the Jam page', () => {
  it('Jamming first, then the playbook; each sheet has something on it', () => {
    expect(JAM_SHEETS.map(s => s[0])).toEqual(['jam', 'drums', 'bass', 'both', 'feel', 'grow', 'rules', 'routine']);
    JAM_SHEETS.forEach(([id, name]) => {
      const r = IM.ref(jam({ sheet: id }), now, true);
      expect(r.sheet).toBe(id);
      expect(r.sheets.filter(c => c.on).map(c => c.label)).toEqual([name]);
      expect(r.body.title.length).toBeGreaterThan(0);
      expect((r.body.table ? r.body.table.rows.length : 0) + (r.body.tips || []).length).toBeGreaterThan(5);
      expect(new Set((r.body.tips || []).map(t => t.head)).size).toBe((r.body.tips || []).length);
    });
    expect(JB.sheet(jam(), 'jam')).toBeNull();
    expect(IM.ref(jam({ sheet: 'jam' }), now, true).body.title).toBe(JM.sheet(jam()).title);
    expect(cleanJam({ sheet: 'nope' }).sheet).toBe('jam');
    expect(cleanJam({ sheet: 'feel' }).sheet).toBe('feel');
  });
  it('the Feel sheet marks the feel the band is set to', () => {
    const S = jam();
    S.groove = clone(GROOVES.find(g => g.name === 'Rock')!);
    S.prog.bass = 'eighths';
    const tips = JB.sheet(S, 'feel')!.tips!;
    expect(tips.filter(t => t.on).map(t => t.head)).toEqual(['Aggressive']);
    tips.forEach(t => expect(t.action).toBe('jamfeel'));
  });
  it('the Jamming sheet has a line for the drummer on every form', () => {
    JM.FORMS.forEach(f => {
      expect(f.drums.length).toBe(3);
      f.drums.forEach(l => expect(JM.fill(l, 'Bb')).not.toMatch(/[{}]|undefined/));
    });
  });
});

describe('the routine', () => {
  it('eight stages, twenty minutes', () => {
    expect(JB.ROUTINE.map(s => s.min)).toEqual([2, 2, 2, 2, 2, 2, 2, 6]);
    expect(JB.ROUTINE_MIN).toBe(20);
  });
  it('the clock: the stage and the time left in it', () => {
    const t0 = 1_000_000;
    expect(JB.routineAt(t0, t0)).toEqual({ stage: 0, left: 120, done: false });
    expect(JB.routineAt(t0, t0 + 119_999)).toEqual({ stage: 0, left: 1, done: false });
    expect(JB.routineAt(t0, t0 + 120_000)).toEqual({ stage: 1, left: 120, done: false });
    expect(JB.routineAt(t0, t0 + 14 * 60_000)).toEqual({ stage: 7, left: 360, done: false });
    expect(JB.routineAt(t0, t0 + 20 * 60_000).done).toBe(true);
    expect(JB.routineAt(t0, t0 - 5000).stage).toBe(0);
    // from a stage: the clock is at its top
    JB.ROUTINE.forEach((s, i) => expect(JB.routineAt(JB.routineFrom(i, t0), t0)).toEqual({ stage: i, left: s.min * 60, done: false }));
    expect(JB.clockText(125)).toBe('2:05');
  });
  it('the Jam page shows the stage while the clock runs, and the sheet marks it', () => {
    const r = JB.routineAt(0, 130_000);
    expect(JB.routineLine(r)).toMatchObject({ n: 2, of: 8, name: 'Rhythm', left: '1:50' });
    expect(JB.routineLine(null)).toBeNull();
    expect(JB.routineLine({ stage: 7, left: 0, done: true })).toBeNull();
    const S = jam({ sheet: 'routine' });
    const off = JB.sheet(S, 'routine')!.tips!,
      on = JB.sheet(S, 'routine', r)!.tips!;
    expect([off[0].value, off[0].button]).toEqual(['start', 'Start the routine']);
    expect([on[0].value, on.filter(t => t.on).length]).toEqual(['stop', 2]);
    expect(on[2].button).toBe('Now');
    expect(JM.controls(S, { playing: false, routine: r }).routine!.name).toBe('Rhythm');
    expect(JM.controls(S, { playing: false }).routine).toBeNull();
  });
});
