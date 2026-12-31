/* Studio — written arpeggios: an arpeggio the player writes on a blank neck or keyboard, note by note, in the order it
   is played. This holds what one is, how notes are added and taken off, which note is the root and what the others are
   from it, the chord the notes spell, the order a run plays them in, moving the whole thing to another root, why one
   cannot be shown on the instrument set up now, and checking the saved ones.
   Pure functions: no DOM, no audio. */
import { T, type Chord, type Interval, type Midi, type NoteName, type PitchClass } from './theory';
import { leadSeq } from './prog';
import type { Inst } from './state';
import type { SheetBarProps } from './ui/types';

/* ---------------- Types ---------------- */
/** A written arpeggio. Its notes are places on the instrument it was written for, in the order they are played:
 *  "string:fret" on a neck (string 0 is the lowest), "k:midi" on the keyboard. The same place may come more than once. */
export interface Sheet {
  id: string;
  name: string;
  inst: Inst;
  /** the tuning it was written in (null on the keyboard), and how many strings that has (0 on the keyboard) */
  tun: string | null;
  n: number;
  notes: string[];
  /** the finger for each note: 1 to 4 (5 on the keyboard), 0 for none */
  fg: number[];
  /** which note is the root (its place in notes) */
  root: number;
  /** when it was saved, in ms */
  at: number;
}
/** The instrument as it is set up now: the open strings (null on the keyboard), the tuning's id, the number of frets. */
export interface Place {
  inst: Inst;
  tun: string | null;
  open: Midi[] | null;
  frets: number;
}
/** One written note worked out: its pitch, what it is from the root, its name and colour. */
export interface SheetNote {
  key: string;
  m: Midi;
  s?: number;
  f?: number;
  semi: number;
  iv: Interval;
  name: NoteName;
  k: string;
  finger: number;
  root: boolean;
}
/** The most written arpeggios kept, the most notes in one, and the longest name. */
export const SHEET_MAX = { count: 60, notes: 64, name: 48 };
/** The keyboard's range, as the page draws it. */
export const KEY_LO = 36,
  KEY_HI = 83;

/* ---------------- Places and pitches ---------------- */
/** A place read back: a string and fret, or a key. Null when it is neither. */
export const parse = (key: string): { s: number; f: number } | { m: Midi } | null => {
  const k = /^k:(\d{1,3})$/.exec(key);
  if (k) return { m: +k[1] };
  const c = /^(\d{1,2}):(\d{1,2})$/.exec(key);
  return c ? { s: +c[1], f: +c[2] } : null;
};
/** The pitch of a place: on the open strings given, or of a key. Null when the place is not on this instrument. */
export const midiOf = (key: string, open: Midi[] | null): Midi | null => {
  const p = parse(key);
  if (!p) return null;
  if ('m' in p) return open ? null : p.m;
  return open && p.s < open.length ? open[p.s] + p.f : null;
};
/** A blank sheet for the instrument as it is set up now. */
export const blank = (at: Place): Sheet => ({
  id: '',
  name: '',
  inst: at.inst,
  tun: at.open ? at.tun : null,
  n: at.open ? at.open.length : 0,
  notes: [],
  fg: [],
  root: 0,
  at: 0
});
/** The open strings a sheet was written on (null for the keyboard, and when its tuning is not known). */
export const openOf = (sh: Sheet): Midi[] | null => {
  if (sh.inst === 'keys') return null;
  const t = T.TUNINGS[sh.inst].find(x => x.id === sh.tun);
  return t ? t.midi : null;
};

/* ---------------- Writing ---------------- */
/** Tap a place: it is added after the last note; a tap on the last note takes it off again.
 *  Answers what happened: 'add', 'del', or 'full' when the sheet holds as many notes as it can. */
export function tap(sh: Sheet, key: string): 'add' | 'del' | 'full' {
  const last = sh.notes.length - 1;
  if (last >= 0 && sh.notes[last] === key) {
    removeAt(sh, last);
    return 'del';
  }
  if (sh.notes.length >= SHEET_MAX.notes) return 'full';
  sh.notes.push(key);
  sh.fg.push(0);
  return 'add';
}
/** Take note i off. The root stays the note it was; when the root itself goes, the first note is the root. */
export function removeAt(sh: Sheet, i: number): void {
  if (i < 0 || i >= sh.notes.length) return;
  sh.notes.splice(i, 1);
  sh.fg.splice(i, 1);
  if (i < sh.root) sh.root--;
  else if (i === sh.root) sh.root = 0;
}
/** Take the last note off. */
export const undo = (sh: Sheet): void => removeAt(sh, sh.notes.length - 1);
export const clear = (sh: Sheet): void => {
  sh.notes = [];
  sh.fg = [];
  sh.root = 0;
};
export const setRoot = (sh: Sheet, i: number): void => {
  if (i >= 0 && i < sh.notes.length) sh.root = i;
};
/** Set the finger of note i (0: none). */
export const setFinger = (sh: Sheet, i: number, finger: number): void => {
  if (i >= 0 && i < sh.notes.length && Number.isInteger(finger) && finger >= 0 && finger <= (sh.inst === 'keys' ? 5 : 4)) sh.fg[i] = finger;
};

/* ---------------- The root, the intervals, the chord ---------------- */
/** The pitch class of the root, or null on a blank sheet (open: the strings it is read on). */
export const rootPc = (sh: Sheet, open: Midi[] | null): PitchClass | null => {
  const m = sh.notes.length ? midiOf(sh.notes[sh.root] || sh.notes[0], open) : null;
  return m == null ? null : m % 12;
};
/** The built-in chord the notes spell from the root (every pitch class of it, and no other), or null: a custom set of notes. */
export function spells(sh: Sheet, open: Midi[] | null): Chord | null {
  const r = rootPc(sh, open);
  if (r == null) return null;
  const semis = new Set<number>();
  sh.notes.forEach(k => {
    const m = midiOf(k, open);
    if (m != null) semis.add((((m - r) % 12) + 12) % 12);
  });
  return semis.size >= 2 ? T.identify([...semis]) : null;
}
/** What each pitch class is from the root: the chord's own intervals when the notes spell one (a diminished seventh's
 *  sixth is its ♭♭7), the plain ones otherwise. */
export function ivMap(sh: Sheet, open: Midi[] | null): Interval[] {
  const ch = spells(sh, open),
    out = T.DEFAULT_IV.slice();
  if (ch) ch.iv.forEach(iv => (out[T.semi(iv) % 12] = iv));
  return out;
}
/** Every note worked out, in the order written. rootName: how the root is spelled (its pitch class must be the root's). */
export function notesOf(sh: Sheet, open: Midi[] | null, rootName: NoteName): SheetNote[] {
  const r = rootPc(sh, open);
  if (r == null) return [];
  const ivs = ivMap(sh, open),
    out: SheetNote[] = [];
  sh.notes.forEach((key, i) => {
    const m = midiOf(key, open),
      p = parse(key);
    if (m == null || !p) return;
    const semi = (((m - r) % 12) + 12) % 12,
      iv = ivs[semi];
    out.push({
      key,
      m,
      ...('m' in p ? {} : { s: p.s, f: p.f }),
      semi,
      iv,
      name: T.spell(rootName, iv),
      k: T.kOf(iv),
      finger: sh.fg[i] || 0,
      root: i === sh.root
    });
  });
  return out;
}
/** The intervals in use, low to high from the root, each once (for the pills beside the title). */
export const ivsUsed = (sh: Sheet, open: Midi[] | null): Interval[] => {
  const ivs = ivMap(sh, open),
    semis = [...new Set(notesOf(sh, open, 'C').map(n => n.semi))].sort((a, b) => a - b);
  return semis.map(s => ivs[s]);
};
/** How the root is spelled: the name asked for when it is that pitch, else the usual name of the pitch. */
export const rootName = (pc: PitchClass, want?: NoteName): NoteName => (want && T.pc(want) === pc ? want : T.ROOTS[pc][0]);

/* ---------------- The order it plays in ---------------- */
/** The order a run plays the notes in, as places in the written list. "Up" is as written, "down" is backwards;
 *  the other patterns count along the written order. once: played through a single time, so there-and-back ends where it began. */
export function runOrder(n: number, pat: string, once?: boolean): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  let seq = leadSeq(idx, pat);
  if (once && seq.length > 1 && (pat === 'updown' || pat === 'downup')) seq = seq.concat([seq[0]]);
  return seq;
}

/* ---------------- Moving it to another root ---------------- */
/** The sheet with every note moved by d semitones (frets along the same strings, or keys). Null when a note would
 *  leave the neck (below the nut, or past the last fret) or the keyboard. */
export function shift(sh: Sheet, d: number, frets: number): Sheet | null {
  const notes: string[] = [];
  for (const key of sh.notes) {
    const p = parse(key);
    if (!p) return null;
    if ('m' in p) {
      if (p.m + d < KEY_LO || p.m + d > KEY_HI) return null;
      notes.push('k:' + (p.m + d));
    } else {
      if (p.f + d < 0 || p.f + d > frets) return null;
      notes.push(p.s + ':' + (p.f + d));
    }
  }
  return { ...sh, notes, fg: sh.fg.slice() };
}
/** The sheet moved so that its root is the pitch class pc: the nearest way that stays on the instrument (up first
 *  when both are as near). by: how far it moved. Null when neither way fits. */
export function moveTo(sh: Sheet, pc: PitchClass, frets: number): { sheet: Sheet; by: number } | null {
  const r = rootPc(sh, openOf(sh));
  if (r == null) return { sheet: sh, by: 0 };
  const up = (((pc - r) % 12) + 12) % 12;
  if (!up) return { sheet: sh, by: 0 };
  const ways = (up <= 6 ? [up, up - 12] : [up - 12, up]).concat(sh.inst === 'keys' ? [up + 12, up - 24] : []);
  for (const d of ways) {
    const x = shift(sh, d, frets);
    if (x) return { sheet: x, by: d };
  }
  return null;
}

/* ---------------- Whether it can be shown ---------------- */
const INST_NAME: Record<string, string> = { guitar: 'guitar', bass: 'bass', keys: 'keyboard' };
/** The name of a sheet's tuning, in small letters ("standard", "drop d"). */
export const tuningName = (sh: Sheet): string => {
  if (sh.inst === 'keys') return '';
  const t = T.TUNINGS[sh.inst].find(x => x.id === sh.tun);
  return t ? t.name : String(sh.tun);
};
/** Why a sheet cannot be shown on the instrument as it is set up, or null when it can. A blank sheet fits anything. */
export function problem(sh: Sheet, at: Place): string | null {
  if (!sh.notes.length) return null;
  if (sh.inst !== at.inst) return `It was written for the ${INST_NAME[sh.inst]}, and the ${INST_NAME[at.inst]} is on show.`;
  if (sh.inst === 'keys') return null;
  const open = at.open || [];
  if (sh.tun !== at.tun || sh.n !== open.length)
    return `It was written in ${tuningName(sh)} tuning (${sh.n} strings), and the ${INST_NAME[at.inst]} is set up differently.`;
  const top = Math.max(...sh.notes.map(k => (parse(k) as { f: number }).f));
  if (top > at.frets) return `It goes up to fret ${top}, and this neck has ${at.frets} frets.`;
  return null;
}
/** One line about a sheet, for lists: its instrument and tuning, how many notes, where on the neck. */
export function describe(sh: Sheet): string {
  const inst = sh.inst === 'keys' ? 'Keys' : `${sh.inst === 'bass' ? 'Bass' : 'Guitar'}, ${tuningName(sh).toLowerCase()}`;
  const fr = sh.inst === 'keys' ? [] : sh.notes.map(k => (parse(k) as { f: number }).f);
  return [
    inst,
    sh.notes.length + (sh.notes.length === 1 ? ' note' : ' notes'),
    fr.length ? `frets ${Math.min(...fr)}–${Math.max(...fr)}` : ''
  ]
    .filter(Boolean)
    .join(' · ');
}

/* ---------------- Naming and copying ---------------- */
/** A name no other sheet has: the name itself, or with "2", "3"… after it. skip: the sheet being renamed. */
export function freeName(want: string, sheets: Sheet[], skip?: string): string {
  const base = want.trim().slice(0, SHEET_MAX.name) || 'My arpeggio',
    taken = new Set(sheets.filter(x => x.id !== skip).map(x => x.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const tail = ' ' + i,
      nm = base.slice(0, SHEET_MAX.name - tail.length) + tail;
    if (!taken.has(nm.toLowerCase())) return nm;
  }
}
/** A copy of a sheet to keep beside it, under a name of its own. */
export const copyOf = (sh: Sheet, sheets: Sheet[], id: string, at: number): Sheet => ({
  ...sh,
  notes: sh.notes.slice(),
  fg: sh.fg.slice(),
  id,
  at,
  name: freeName(sh.name.slice(0, SHEET_MAX.name - 5) + ' copy', sheets)
});

/* ---------------- Checking what was saved ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** One sheet from a save, whole, or null when it is not one: an instrument and tuning the app has, every note a place
 *  on that instrument, at least one note and no more than the most allowed. */
export function cleanSheet(x: unknown): Sheet | null {
  if (!isObj(x)) return null;
  if (typeof x.id !== 'string' || !x.id || x.id.length > 40 || typeof x.name !== 'string' || !x.name.trim()) return null;
  if (x.inst !== 'guitar' && x.inst !== 'bass' && x.inst !== 'keys') return null;
  const inst: Inst = x.inst;
  if (!Array.isArray(x.notes) || !x.notes.length || x.notes.length > SHEET_MAX.notes) return null;
  if (!x.notes.every((k: unknown) => typeof k === 'string')) return null;
  const notes: string[] = x.notes;
  let tun: string | null = null,
    n = 0;
  if (inst === 'keys') {
    if (
      !notes.every(k => {
        const p = parse(k);
        return !!p && 'm' in p && p.m >= KEY_LO && p.m <= KEY_HI;
      })
    )
      return null;
  } else {
    const t = T.TUNINGS[inst].find(y => y.id === x.tun);
    if (!t) return null;
    tun = t.id;
    n = t.midi.length;
    if (
      !notes.every(k => {
        const p = parse(k);
        return !!p && 's' in p && p.s < n && p.f <= 24;
      })
    )
      return null;
  }
  const top = inst === 'keys' ? 5 : 4,
    fgIn: unknown[] = Array.isArray(x.fg) ? x.fg : [];
  return {
    id: x.id,
    name: x.name.trim().slice(0, SHEET_MAX.name),
    inst,
    tun,
    n,
    notes: notes.slice(),
    fg: notes.map((_, i) => {
      const v = fgIn[i];
      return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= top ? v : 0;
    }),
    root: Number.isInteger(x.root) && x.root >= 0 && x.root < notes.length ? x.root : 0,
    at: typeof x.at === 'number' && isFinite(x.at) ? x.at : 0
  };
}
/** The saved sheets with anything that is not a whole one left out: no two with one id, and no more than the most kept. */
export function cleanSheets(x: unknown): Sheet[] {
  if (!Array.isArray(x)) return [];
  const out: Sheet[] = [],
    seen = new Set<string>();
  for (const o of x) {
    const sh = cleanSheet(o);
    if (!sh || seen.has(sh.id)) continue;
    seen.add(sh.id);
    out.push(sh);
    if (out.length >= SHEET_MAX.count) break;
  }
  return out;
}

/* ---------------- A sheet on show ---------------- */
/** The written arpeggio on show on the Arpeggios page: a working copy of it, whether it is being written (or only
 *  shown), the note picked in the list above the instrument (−1: none), and whether "Delete?" is being asked. */
export interface SheetOpen {
  cur: Sheet;
  edit: boolean;
  sel: number;
  ask: boolean;
}
/** A saved sheet opened for showing (a copy, so that changes wait for Save). */
export const openSheet = (sh: Sheet, edit = false): SheetOpen => ({
  cur: { ...sh, notes: sh.notes.slice(), fg: sh.fg.slice() },
  edit,
  sel: -1,
  ask: false
});
/** What the page shows of it: the sheet as it stands on the instrument (moved to the root asked for, when it is only
 *  being shown and can move there), its notes worked out, and what is in the way. */
export interface SheetLook {
  sheet: Sheet;
  notes: SheetNote[];
  /** why it cannot be shown on this instrument at all (then there are no notes) */
  problem: string | null;
  /** why it stayed where it was written when another root was asked for */
  stuck: string | null;
  /** the root as it is spelled, or null on a blank sheet */
  root: NoteName | null;
  chord: Chord | null;
}
/** want: the root the page is set to. A sheet being written stays where it is written; a saved one follows the root. */
export function look(o: SheetOpen, at: Place, want: NoteName): SheetLook {
  const cur = o.cur,
    bad = problem(cur, at);
  if (bad) return { sheet: cur, notes: [], problem: bad, stuck: null, root: null, chord: null };
  const open = at.open,
    wr = rootPc(cur, open);
  if (wr == null) return { sheet: cur, notes: [], problem: null, stuck: null, root: null, chord: null };
  let sheet = cur,
    stuck: string | null = null,
    root = rootName(wr, want);
  if (!o.edit && T.pc(want) !== wr) {
    const mv = moveTo(cur, T.pc(want), at.frets);
    if (mv) {
      sheet = mv.sheet;
      root = want;
    } else
      stuck = `Moved to ${T.pretty(want)} it would go off the ${cur.inst === 'keys' ? 'keyboard' : 'neck'}, so it is shown where it was written, in ${T.pretty(root)}.`;
  }
  return { sheet, notes: notesOf(sheet, open, root), problem: null, stuck, root, chord: spells(sheet, open) };
}
/** One note of a run over a sheet: its pitch, its place on the instrument, and its place in the written order. */
export interface SheetRunNote {
  m: Midi;
  key: string;
  s?: number;
  f?: number;
  at: number;
}
/** The notes a run plays, in order, for the pattern chosen. Nothing when the sheet cannot be shown. */
export function runNotes(o: SheetOpen, at: Place, want: NoteName, pat: string, once?: boolean): SheetRunNote[] {
  const ns = look(o, at, want).notes;
  return runOrder(ns.length, pat, once).map(i => {
    const n = ns[i],
      out: SheetRunNote = { m: n.m, key: n.key, at: i };
    if (n.s != null && n.f != null) {
      out.s = n.s;
      out.f = n.f;
    }
    return out;
  });
}
/** The name offered when none is typed: the chord the notes spell, or a plain one. */
export const defaultName = (L: SheetLook): string => (L.chord && L.root ? T.chordName(L.root, L.chord.id) + ' arpeggio' : 'My arpeggio');
/** A few words on why a sheet in a list is not for the instrument set up now ('' when it is). */
export function misfit(sh: Sheet, at: Place): string {
  if (sh.inst !== at.inst) return 'for ' + INST_NAME[sh.inst];
  if (sh.inst === 'keys') return '';
  if (sh.tun !== at.tun) return tuningName(sh) + ' tuning';
  return problem(sh, at) ? 'needs more frets' : '';
}
/** The numbers on a dot that is played more than once: the first two, and a plus when there are more. */
export const orderLabel = (nums: number[]): string => (nums.length > 2 ? nums.slice(0, 2).join(',') + '+' : nums.join(','));
/** What stands above and under the instrument while a written arpeggio is on show: its name and what can be done
 *  with it, the notes in order, and the note picked. saved: it is one of the saved ones. playing: the place in the written order sounding now (−1: none). */
export function bar(o: SheetOpen, at: Place, want: NoteName, saved: boolean, playing: number): SheetBarProps {
  const L = look(o, at, want),
    cur = o.cur,
    keys = cur.inst === 'keys',
    sel = o.edit && o.sel >= 0 && o.sel < L.notes.length ? o.sel : -1,
    pick = sel >= 0 ? L.notes[sel] : null;
  const where = keys ? 'keyboard' : 'neck';
  return {
    edit: o.edit,
    saved,
    name: cur.name,
    placeholder: defaultName(L),
    canSave: cur.notes.length >= 2 && !L.problem,
    canUndo: cur.notes.length > 0 && !L.problem,
    ask: o.ask,
    problem: L.problem || '',
    fix: L.problem && cur.inst !== 'keys' ? `Set up the ${INST_NAME[cur.inst]} for it` : L.problem ? 'Show the keyboard' : '',
    note: L.problem
      ? ''
      : o.edit
        ? cur.notes.length
          ? `Tap the ${where} to add the next note; tap the last note again to take it off. Tap a note in this list to make it the root, give it a finger or remove it.`
          : `A blank sheet: tap the ${where} to write the notes in the order they are played. The first note is the root until you choose another.`
        : L.stuck || `It moves with the root: choose another root and the whole shape moves along the ${where}.`,
    notes: L.notes.map((n, i) => ({
      i: String(i),
      n: String(i + 1),
      name: T.pretty(n.name),
      iv: T.prettyIv(n.iv),
      k: n.k,
      root: n.root,
      finger: n.finger ? String(n.finger) : '',
      on: i === sel,
      now: i === playing
    })),
    pick: pick
      ? {
          label: `Note ${sel + 1}: ${T.pretty(pick.name)}${keys ? '' : `, string ${cur.n - (pick.s as number)} fret ${pick.f}`}`,
          root: pick.root,
          fingers: [0, 1, 2, 3, 4]
            .concat(keys ? [5] : [])
            .map(f => ({ value: String(f), label: f ? String(f) : 'None', on: pick.finger === f }))
        }
      : null
  };
}
