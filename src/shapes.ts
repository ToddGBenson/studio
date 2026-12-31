/* Studio — scales and arpeggios on the instrument: the positions a scale or arpeggio can be played in, which of its notes
   are on show, the ones the player switched off or added, the order a run plays them in, and saved shapes.
   Pure functions over the settings: no DOM, no audio. Exposed to the rest of the app as window.ST.shapes (see expose.ts). */
import { segoviaRun, runCells, runFingers, type FingeredNote, type SegoviaRun } from './segovia';
import { T, type CagedShape, type Cell, type Interval, type Midi, type PitchClass, type SegoviaShape, type Tuning } from './theory';
import { SYSTEMS, RUN_PATS } from './data';
import { leadSeq } from './prog';
import type { AppState, Inst } from './state';

/* ---------------- Types ---------------- */
export type ShapeKind = 'scale' | 'arp';
/** The notes the player switched off in a stock shape, and the ones added to it. Each is "string:fret", or "k:midi" on the keyboard. */
export interface NoteEdits {
  off: string[];
  add: string[];
}
/** One position of a scale: its cells, and for CAGED and Segovia the name, fret band and what to draw over it. */
export type ScalePos = { cells: Cell[] } & Partial<Omit<CagedShape, 'cells'>> &
  Partial<Omit<SegoviaShape, 'cells'>> & {
    /** Segovia's own fingering: the whole scale both ways, the fingers for the direction shown, and which direction that is */
    run?: SegoviaRun;
    fingers?: Map<string, number>;
    dir?: 'up' | 'down' | 'both';
  };
export interface ScaleShown {
  cells: Cell[];
  all: boolean;
  ps?: Cell[][];
  pl?: ScalePos[];
  cur?: ScalePos;
}
export interface ArpShown {
  cells: Cell[];
  all: boolean;
  ws: Cell[][];
  label: string;
}
/** One note on show: where it is ("string:fret" or "k:midi") and its pitch. */
export interface SelNote {
  key: string;
  m: Midi;
  s?: number;
  f?: number;
}
export interface Selection {
  /** the key the player's choices for this shape are kept under */
  sig: string;
  pcs: Set<PitchClass>;
  /** the whole neck is showing, not one position */
  all: boolean;
  /** the stock shape */
  base: SelNote[];
  baseKeys: Set<string>;
  /** what plays: the stock shape less the notes switched off, plus the ones added */
  active: SelNote[];
  /** the notes switched off */
  ex: SelNote[];
  added: SelNote[];
  edited: boolean;
  /** how the shape sits on the neck (not on the keyboard) */
  pos: ScaleShown | ArpShown | null;
}
/** What to draw over the neck for a fingering system. */
export interface Overlay {
  band?: [number, number];
  label?: string;
  cur?: boolean;
  halo?: Cell[];
  route?: Cell[];
}
/** A scale or arpeggio exactly as it was set up. The fields after cells are added when it is saved. */
export interface Shape {
  kind: ShapeKind;
  inst: Inst;
  tun: string | null;
  frets: number;
  root: string;
  cells: string[];
  scale?: string;
  spos?: string;
  rstart?: number;
  rwidth?: number;
  ssys?: string;
  arp?: string;
  apos?: string;
  aw?: number;
  name?: string;
  rpat?: string;
  rspeed?: string;
  rswing?: number;
  at?: number;
  id?: string;
}
export interface SavedShape extends Shape {
  name: string;
  at: number;
  id: string;
}

/* ---------------- Basics ---------------- */
/** The tuning of the instrument on screen (standard guitar while the keyboard shows). */
export const tuningOf = (S: AppState): Tuning => {
  const k = S.inst === 'keys' ? 'guitar' : S.inst;
  return T.TUNINGS[k].find(t => t.id === (S.tun as Record<string, string>)[S.inst]) || T.TUNINGS[k][0];
};
const rootPc = (S: AppState): PitchClass => T.pc(S.root);
const edits = (S: AppState): Record<string, NoteEdits> => S.edits as Record<string, NoteEdits>;
/** The notes that give each scale its character, ringed on the instrument. */
export const CHAR: Record<string, Interval[]> = {
  dorian: ['6'],
  phrygian: ['b2'],
  lydian: ['#4'],
  mixolydian: ['b7'],
  aeolian: ['b6'],
  locrian: ['b5'],
  harmmin: ['7'],
  melmin: ['6', '7'],
  phrygdom: ['3', 'b2'],
  lyddom: ['#4', 'b7'],
  blues: ['b5'],
  majblues: ['b3'],
  altered: ['#2', 'b5']
};

/* ---------------- Positions ---------------- */
/** The fingering system in use for scale positions: the stock 3-notes-per-string / pentatonic boxes, CAGED or Segovia.
 *  CAGED and Segovia are for guitar; CAGED only in standard tuning. */
export const scaleSys = (S: AppState): string =>
  S.inst !== 'guitar' ? 'nps' : S.ssys === 'caged' && tuningOf(S).id !== 'std' ? 'nps' : S.ssys || 'nps';
/** The scales Segovia wrote fingerings for. His minor is melodic going up and natural coming down, so both of those get it. */
const SEGOVIA_KIND: Record<string, 'major' | 'minor'> = { ionian: 'major', melmin: 'minor', aeolian: 'minor' };
/** Segovia's own fingering for this scale, as one position per direction (one when it comes down as it went up).
 *  Null when he wrote none: another scale, another tuning, or a neck too short for it. */
export function segoviaOwn(S: AppState): ScalePos[] | null {
  const kind = SEGOVIA_KIND[S.scale];
  if (!kind || S.inst !== 'guitar' || tuningOf(S).id !== 'std') return null;
  const run = segoviaRun(rootPc(S), kind);
  if (Math.max(...run.up.map(n => n[1]), ...run.down.map(n => n[1])) > S.frets) return null;
  const mk = (r: FingeredNote[], dir: 'up' | 'down' | 'both', name: string, short: string): ScalePos => {
    const cells = runCells(r),
      fr = cells.map(c => c[1]);
    return {
      name,
      short,
      cells,
      route: cells.slice(),
      lo: Math.min(...fr),
      hi: Math.max(...fr),
      oct: run.oct,
      run,
      fingers: runFingers(r),
      dir
    };
  };
  if (run.same) return [mk(run.up, 'both', 'Up and down', 'Up & down')];
  const minor = kind === 'minor';
  return [
    mk(run.up, 'up', 'Going up' + (minor ? ' · melodic minor' : ''), 'Going up'),
    mk(run.down, 'down', 'Coming down' + (minor ? ' · natural minor' : ''), 'Coming down')
  ];
}
const posCache = new Map<string, ScalePos[]>();
/** Every position of the chosen scale in the chosen system (remembered, since some are slow to work out). */
export function scalePosList(S: AppState): ScalePos[] {
  const sc = T.SC[S.scale],
    t = tuningOf(S),
    r = rootPc(S),
    sys = scaleSys(S),
    key = [sys, S.inst, t.id, r, S.scale, S.frets].join('|');
  const hit = posCache.get(key);
  if (hit) return hit;
  const minor = sc.semis.includes(3) && !sc.semis.includes(4);
  const pl: ScalePos[] =
    sys === 'caged'
      ? T.cagedPositions(t.midi, r, sc.semis, minor, S.frets)
      : sys === 'segovia'
        ? segoviaOwn(S) || T.segoviaPositions(t.midi, r, sc.semis, S.frets)
        : T.scalePositions(t.midi, r, S.scale).map(cells => ({ cells }));
  if (posCache.size > 200) posCache.clear();
  posCache.set(key, pl);
  return pl;
}
/** What to draw over the neck for the chosen system: CAGED boxes (and the chord form inside one), or a Segovia fingering's path. */
export function scaleOverlay(S: AppState, p: ScaleShown): Overlay[] {
  const sys = scaleSys(S);
  if (!S.sov || sys === 'nps' || S.spos === 'range') return [];
  if (p.all) return sys === 'caged' ? (p.pl || []).map(x => ({ band: [x.lo, x.hi] as [number, number], label: x.short })) : [];
  const c = p.cur;
  if (!c) return [];
  const band = [c.lo, c.hi] as [number, number];
  return sys === 'caged' ? [{ band, label: c.name, cur: true }, { halo: c.chord }] : [{ route: c.route, label: c.name, band, cur: true }];
}
const neckCells = (t: Tuning, pcs: Set<PitchClass>, lo: number, hi: number): Cell[] => {
  const c: Cell[] = [];
  t.midi.forEach((m, s) => {
    for (let f = lo; f <= hi; f++) if (pcs.has((m + f) % 12)) c.push([s, f]);
  });
  return c;
};
/** The chosen scale on the neck: one position, a fret range, or the whole neck. */
export function scaleCells(S: AppState): ScaleShown {
  const sc = T.SC[S.scale],
    t = tuningOf(S),
    r = rootPc(S),
    pcs = new Set(sc.semis.map(x => (x + r) % 12));
  if (S.spos === 'range') {
    const lo = +S.rstart,
      hi = lo + +S.rwidth - 1,
      c: Cell[] = [];
    t.midi.forEach((m, s) => {
      for (let f = lo; f <= hi; f++) if (pcs.has((m + f) % 12)) c.push([s, f]);
      if (lo <= 1 && pcs.has(m % 12)) c.push([s, 0]);
    });
    return { cells: c, all: false };
  }
  const pl = scalePosList(S),
    ps = pl.map(p => p.cells);
  const i = +S.spos;
  if (S.spos === 'all' || !ps[i]) return { cells: neckCells(t, pcs, 0, S.frets), all: true, ps, pl };
  return { cells: ps[i], all: false, ps, pl, cur: pl[i] };
}
/** The chosen arpeggio on the neck: one position of the chosen width, or the whole neck. */
export function arpCells(S: AppState): ArpShown {
  const ch = T.CH[S.arp] || T.CH.m7,
    t = tuningOf(S),
    r = rootPc(S),
    pcs = new Set(ch.pcset.map(x => (x + r) % 12));
  const semis = [...new Set(ch.semis.map(s => s % 12))].sort((a, b) => a - b);
  const ws = T.windows(t.midi, r, semis, +S.aw),
    i = +S.apos;
  if (S.apos === 'all' || !ws[i]) return { cells: neckCells(t, pcs, 0, S.frets), all: true, ws, label: 'whole neck' };
  const fr = ws[i].map(c => c[1]);
  return { cells: ws[i], all: false, ws, label: `position ${i + 1} · frets ${Math.min(...fr)}–${Math.max(...fr)}` };
}

/* ---------------- The notes on show, and the player's changes to them ---------------- */
/** The key the player's choices are kept under: per scale or arpeggio, root, instrument, tuning and position. */
export function selSig(S: AppState, kind: ShapeKind): string {
  const sys = scaleSys(S);
  const where =
    S.inst === 'keys'
      ? 'keys'
      : [
          S.inst,
          tuningOf(S).id,
          S.frets,
          kind === 'scale'
            ? S.spos === 'range'
              ? 'r' + S.rstart + '-' + S.rwidth
              : (sys === 'nps' ? '' : sys + '-') + S.spos
            : S.apos + '-' + S.aw
        ].join(':');
  return [kind, rootPc(S), kind === 'scale' ? S.scale : S.arp, where].join('|');
}
/** The notes on show: base (the stock shape), active (what plays), ex (the ones switched off). */
export function noteSel(S: AppState, kind: ShapeKind): Selection {
  const sig = selSig(S, kind),
    ed = edits(S)[sig] || { off: [], add: [] },
    off = new Set(ed.off),
    r = rootPc(S);
  const sc = kind === 'scale' ? T.SC[S.scale] : null,
    ch = T.CH[S.arp] || T.CH.m7;
  const pcs = new Set((sc ? sc.semis : ch.pcset).map(x => (x + r) % 12));
  let base: SelNote[],
    all = false,
    pos: ScaleShown | ArpShown | null = null;
  const t = tuningOf(S);
  if (S.inst === 'keys') {
    const b = 48 + r;
    base = [...new Set((sc ? sc.semis : ch.semis).map(s => b + s).concat([b + 12]))].map(m => ({ key: 'k:' + m, m }));
  } else {
    const p = sc ? scaleCells(S) : arpCells(S);
    all = p.all;
    pos = p;
    base = p.cells.map(([s, f]) => ({ key: s + ':' + f, m: t.midi[s] + f, s, f }));
  }
  const baseKeys = new Set(base.map(x => x.key));
  const added = ed.add
    .map((k): SelNote | null => {
      if (baseKeys.has(k)) return null;
      if (k[0] === 'k') {
        const m = +k.slice(2);
        return S.inst === 'keys' && pcs.has(m % 12) && m >= 36 && m <= 83 ? { key: k, m } : null;
      }
      if (S.inst === 'keys') return null;
      const [s, f] = k.split(':').map(Number);
      return s < t.midi.length && f <= S.frets && pcs.has((t.midi[s] + f) % 12) ? { key: k, m: t.midi[s] + f, s, f } : null;
    })
    .filter((x): x is SelNote => !!x);
  const active = base.filter(x => !off.has(x.key)).concat(added),
    ex = base.filter(x => off.has(x.key));
  return { sig, pcs, all, base, baseKeys, active, ex, added, edited: ex.length + added.length > 0, pos };
}
/** Tap a note: switch it off, or back on; tap a note of the scale outside the shape to add it.
 *  Returns "on" or "off", or "outside" when the note is not in this scale or arpeggio (nothing changes). */
export function toggleNote(S: AppState, kind: ShapeKind, m: Midi, key: string): 'on' | 'off' | 'outside' {
  const N = noteSel(S, kind),
    E = edits(S),
    ed = E[N.sig] || { off: [], add: [] };
  const oi = ed.off.indexOf(key),
    ai = ed.add.indexOf(key);
  let on: boolean;
  if (N.baseKeys.has(key)) {
    if (oi >= 0) {
      ed.off.splice(oi, 1);
      on = true;
    } else {
      ed.off.push(key);
      on = false;
    }
  } else if (ai >= 0) {
    ed.add.splice(ai, 1);
    on = false;
  } else if (N.pcs.has(m % 12)) {
    ed.add.push(key);
    on = true;
  } else return 'outside';
  delete E[N.sig];
  if (ed.off.length || ed.add.length) E[N.sig] = ed;
  const ks = Object.keys(E);
  if (ks.length > 80) ks.slice(0, ks.length - 80).forEach(k => delete E[k]); // keep the 80 most recent
  return on ? 'on' : 'off';
}
/** Forget the player's changes to the shape on show. */
export const resetNotes = (S: AppState, kind: ShapeKind): void => {
  delete edits(S)[selSig(S, kind)];
};
/** The order the run plays: one spot per pitch (on the neck, the one nearest the last), in the chosen pattern.
 *  once: played through a single time, so an up-and-down pattern finishes where it began. */
export function runNotes(S: AppState, kind: ShapeKind, once?: boolean): SelNote[] {
  const N = noteSel(S, kind);
  if (!N.active.length) return [];
  // Segovia's own fingering is a path, not a set of notes: up one way and, often, down another
  const own = kind === 'scale' && !N.all && N.pos ? (N.pos as ScaleShown).cur : null;
  if (own && own.run && ['up', 'down', 'updown', 'downup'].includes(S.rpat)) {
    const t = tuningOf(S),
      off = new Set(N.ex.map(x => x.key)),
      note = ([s, f]: FingeredNote): SelNote => ({ key: s + ':' + f, m: t.midi[s] + f, s, f }),
      up = own.run.up.map(note),
      down = own.run.down.map(note);
    const seq =
      S.rpat === 'up'
        ? up
        : S.rpat === 'down'
          ? down
          : S.rpat === 'updown'
            ? up.concat(down.slice(1, once ? undefined : -1))
            : down.concat(up.slice(1, once ? undefined : -1));
    return seq.filter(x => !off.has(x.key));
  }
  const byM = new Map<Midi, SelNote[]>();
  N.active.forEach(x => {
    const l = byM.get(x.m);
    if (l) l.push(x);
    else byM.set(x.m, [x]);
  });
  let ms = [...byM.keys()].sort((a, b) => a - b);
  if (N.all) {
    // the whole neck: from the lowest root to the highest
    const rs = ms.filter(m => m % 12 === rootPc(S));
    if (rs.length >= 2) ms = ms.filter(m => m >= rs[0] && m <= rs[rs.length - 1]);
  }
  const pick = new Map<Midi, SelNote>();
  let pf: number | null = null;
  const F = (x: SelNote) => x.f as number,
    St = (x: SelNote) => x.s as number;
  ms.forEach(m => {
    const last = pf,
      c = (byM.get(m) as SelNote[])
        .slice()
        .sort((a, b) => (last == null ? F(a) - F(b) || St(a) - St(b) : Math.abs(F(a) - last) - Math.abs(F(b) - last) || St(a) - St(b)));
    pick.set(m, c[0]);
    if (c[0].f != null) pf = c[0].f;
  });
  let seq = leadSeq(ms, S.rpat);
  if (once && seq.length > 1 && (S.rpat === 'updown' || S.rpat === 'downup')) seq = seq.concat([seq[0]]);
  return seq.map(m => pick.get(m) as SelNote);
}

/* ---------------- Saved shapes ---------------- */
/** The scale or arpeggio on show, as a shape that can be saved. */
export function shapeNow(S: AppState, kind: ShapeKind): Shape {
  const N = noteSel(S, kind),
    o: Shape = {
      kind,
      inst: S.inst,
      tun: S.inst === 'keys' ? null : S.tun[S.inst],
      frets: S.frets,
      root: S.root,
      cells: N.active.map(x => x.key).sort()
    };
  if (kind === 'scale') Object.assign(o, { scale: S.scale, spos: S.spos, rstart: S.rstart, rwidth: S.rwidth, ssys: scaleSys(S) });
  else Object.assign(o, { arp: S.arp, apos: S.apos, aw: S.aw });
  return o;
}
/** The parts of a shape that make it the same shape (not its name, speed or pattern). */
export const shapeKey = (o: Shape): string =>
  JSON.stringify([
    o.kind,
    o.inst,
    o.tun,
    T.pc(o.root),
    o.kind === 'scale' ? [o.scale, o.spos, o.spos === 'range' ? [o.rstart, o.rwidth] : 0, o.ssys] : [o.arp, o.apos, o.aw],
    o.cells
  ]);
export const shapeTitle = (o: Shape): string => {
  if (o.kind === 'scale') return `${T.pretty(o.root)} ${(T.SC[o.scale as string] || { name: o.scale }).name}`;
  const ch = T.CH[o.arp as string];
  return `${T.pretty(o.root)}${ch ? (ch.g === 'Your arpeggios' ? ' ' + ch.name : ch.sym) : ' (deleted arpeggio)'} arpeggio`;
};
/** One line about a shape: instrument and tuning, system, where on the neck, how many notes. */
export function shapeDesc(o: Shape): string {
  const tunings: Tuning[] = (T.TUNINGS as Record<string, Tuning[]>)[o.inst] || [];
  const inst =
    o.inst === 'keys'
      ? 'Keys'
      : `${o.inst === 'bass' ? 'Bass' : 'Guitar'}, ${String((tunings.find(t => t.id === o.tun) || { name: o.tun }).name).toLowerCase()}`;
  const fr = o.inst === 'keys' ? [] : o.cells.map(k => +k.split(':')[1]);
  const where =
    o.inst === 'keys'
      ? ''
      : o.spos === 'all' || o.apos === 'all'
        ? 'whole neck'
        : fr.length
          ? `frets ${Math.min(...fr)}–${Math.max(...fr)}`
          : '';
  const sys = o.kind === 'scale' && o.ssys && o.ssys !== 'nps' ? (SYSTEMS.find(x => x[0] === o.ssys) || ['', ''])[1] : '';
  return [inst, sys, where, o.cells.length + ' notes'].filter(Boolean).join(' · ');
}
/** The name offered for the shape on show when none is typed. */
export function shapeDefaultName(S: AppState, kind: ShapeKind): string {
  const o = shapeNow(S, kind),
    N = noteSel(S, kind),
    cur = kind === 'scale' && N.pos && (N.pos as ScaleShown).cur && ((N.pos as ScaleShown).cur as ScalePos).name;
  return shapeTitle(o) + (cur ? ' · ' + cur : '') + (N.edited ? ' · my fingering' : '');
}
/** The saved-shapes section as data: the list (this page's kind first, newest first) and whether the shape on show is one of them. */
export function shapeList(S: AppState, kind: ShapeKind, shapes: SavedShape[], typed: string) {
  const mine = shapeKey(shapeNow(S, kind)),
    cur = shapes.find(x => shapeKey(x) === mine);
  const list = shapes.slice().sort((a, b) => (a.kind === kind ? 0 : 1) - (b.kind === kind ? 0 : 1) || b.at - a.at);
  return {
    kind,
    savedAs: cur ? cur.name : null,
    name: typed,
    placeholder: shapeDefaultName(S, kind),
    canSave: !(kind === 'arp' && S.arp === 'udraft'),
    list: list.map(o => ({
      id: o.id,
      name: o.name,
      kindLabel: o.kind === 'scale' ? 'Scale' : 'Arpeggio',
      title: shapeTitle(o),
      desc: shapeDesc(o),
      current: !!cur && cur.id === o.id
    }))
  };
}
/** Save the shape on show into the list, replacing one of the same name. Returns the name used and whether it replaced one;
 *  null when there is nothing to save (an arpeggio still being built). at and id are handed in so the result is repeatable. */
export function saveShape(
  S: AppState,
  kind: ShapeKind,
  shapes: SavedShape[],
  typed: string,
  at: number,
  id: string
): { name: string; updated: boolean } | null {
  if (kind === 'arp' && S.arp === 'udraft') return null;
  const name = (typed.trim() || shapeDefaultName(S, kind)).slice(0, 48);
  const o = Object.assign(shapeNow(S, kind), { name, rpat: S.rpat, rspeed: S.rspeed, rswing: S.rswing || 0, at, id }) as SavedShape;
  const same = shapes.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
  if (same >= 0) {
    o.id = shapes[same].id;
    shapes[same] = o;
  } else shapes.push(o);
  return { name, updated: same >= 0 };
}
/** Why a saved shape cannot be opened, or null if it can. */
export const shapeProblem = (o: Shape): string | null =>
  o.kind === 'arp' && !T.CH[o.arp as string] ? 'That arpeggio was deleted, so this shape can’t open' : null;
/** Put a saved shape back on the instrument: its settings, then the notes that were switched off or added. */
export function openShape(S: AppState, o: Shape): void {
  S.inst = o.inst;
  const tunings = (T.TUNINGS as Record<string, Tuning[]>)[o.inst];
  if (o.tun && tunings && tunings.some(t => t.id === o.tun)) (S.tun as Record<string, string>)[o.inst] = o.tun;
  S.frets = o.frets || S.frets;
  S.root = o.root;
  if (o.rpat && RUN_PATS.some(p => p[0] === o.rpat)) S.rpat = o.rpat;
  if (o.rspeed) S.rspeed = o.rspeed;
  if (typeof o.rswing === 'number') S.rswing = o.rswing;
  if (o.kind === 'scale') {
    Object.assign(S, { scale: o.scale, spos: o.spos, rstart: o.rstart, rwidth: o.rwidth });
    if (o.ssys) S.ssys = o.ssys;
  } else Object.assign(S, { arp: o.arp, apos: o.apos, aw: o.aw });
  // rebuild the note choices against the stock shape: anything not lit was switched off, anything extra was added
  const N = noteSel(S, o.kind),
    want = new Set(o.cells),
    sig = selSig(S, o.kind),
    E = edits(S);
  const off = N.base.filter(x => !want.has(x.key)).map(x => x.key),
    add = o.cells.filter(k => !N.baseKeys.has(k));
  delete E[sig];
  if (off.length || add.length) E[sig] = { off, add };
}
