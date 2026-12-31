/* Studio — the stage: what the instrument (fretboard or keyboard), the title above it and the transport bar show
   for the page on screen. Works it all out as plain data from the settings and what is playing;
   the page then hands the dots to the instrument and the rest to the title and transport components.
   No DOM, no audio. Exposed to the rest of the app as window.ST.stage (see expose.ts). */
import { runFingers } from './segovia';
import { T, type Cell, type Interval, type KeyVoicing, type Midi, type NoteName, type PitchClass, type Voicing } from './theory';
import { RUN_PATS, SPEEDS, SWINGS, KEYMODES } from './data';
import type { AppState } from './state';
import type { Dot, OverlayItem } from './draw/geometry';
import type { ButtonCtl, ChipCtl, Control, HeadProps, Opt, Pill, RangeCtl, SegCtl, SelectCtl } from './ui/types';
import type { NowPlaying } from './play';
import * as PG from './prog';
import * as SH from './shapes';
import * as IM from './improv';
import * as JP from './jamparts';
import * as RD from './reading';
import * as WR from './write';
import * as SHT from './sheet';
import * as EXV from './exview';

/* ---------------- Types ---------------- */
/** How one pitch class is named and coloured in the chord or scale on show. */
export interface NoteInfo {
  iv: Interval;
  n: NoteName;
  k: string;
}
export type NoteCtx = Map<PitchClass, NoteInfo>;
/** Dots by place: "string:fret" on a neck, the MIDI note on the keyboard. */
export type Dots = Map<string | number, Dot>;
/** Which instrument shows, and its dots. */
export interface Shown {
  inst: 'neck' | 'keys' | 'none';
  dots: Dots;
}
/** Everything above the panel for the page on screen. */
export interface StageView extends Shown {
  /** shapes drawn under the dots on the neck (CAGED boxes, a Segovia route) */
  overlay: OverlayItem[];
  head: HeadProps;
  /** the transport bar's controls */
  acts: Control[];
  /** the line under the instrument (the Write page only) */
  cap?: string;
}
/** A note the neck painter is asked to light: string, fret and the finger that plays it. */
interface OnCell {
  s: number;
  f: number;
  finger?: number | null;
}
/** Notes switched off by the player (drawn as hollow rings) and the one sounding now. */
interface Extra {
  ex: string[];
  now: string | null;
}
export interface StringSet {
  id: string;
  lab: string;
  mask: boolean[];
}

/* ---------------- Naming and labelling notes ---------------- */
/** The settings the progression model needs. */
export const progCtx = (S: AppState): PG.ProgCtx => ({
  prog: S.prog,
  inst: S.inst,
  tuning: SH.tuningOf(S),
  guitarTuning: S.tun.guitar,
  frets: S.frets,
  groove: S.groove
});
/** Name and colour for each pitch class of a chord or scale built on root. */
export const ctxMap = (root: NoteName, ivs: Interval[]): NoteCtx => {
  const m: NoteCtx = new Map(),
    r = T.pc(root);
  ivs.forEach(iv => {
    const pc = (r + T.semi(iv)) % 12;
    if (!m.has(pc)) m.set(pc, { iv, n: T.spell(root, iv), k: T.kOf(iv) });
  });
  return m;
};
/** The text on a dot, by the label choice (notes, intervals, fingers, playing order). allow: the choices this picture supports. */
export const labFor = (
  S: AppState,
  info: NoteInfo,
  finger: number | null | undefined,
  seq: number | null | undefined,
  allow: string[]
): string => {
  const l = allow.includes(S.lab) ? S.lab : 'iv';
  if (l === 'note') return T.pretty(info.n);
  if (l === 'fing') return finger == null ? T.prettyIv(info.iv) : finger === 0 ? 'o' : String(finger);
  if (l === 'seq') return seq == null ? '' : String(seq);
  return T.prettyIv(info.iv);
};
/** The name of a note that is not lit (read out, and shown on hover): flats in a flat key. */
export const offLab =
  (S: AppState) =>
  (m: Midi): string =>
    T.pretty(
      T.pcName(
        m % 12,
        T.isFlatName(['progressions', 'improvise', 'jam', 'reading', 'write', 'notebook', 'songmap'].includes(S.view) ? S.prog.key : S.root)
      )
    );
/** The notes of a chord or scale beside the title. */
export const pills = (root: NoteName, ivs: Interval[]): Pill[] =>
  ivs.map(iv => ({ k: T.kOf(iv), note: T.pretty(T.spell(root, iv)), iv: T.prettyIv(iv) }));

/* ---------------- Chord voicings on the Chords page ---------------- */
/** Groups of neighbouring strings a voicing can be kept to. */
export function stringSets(S: AppState): StringSet[] {
  const t = SH.tuningOf(S),
    n = t.midi.length,
    out: StringSet[] = [];
  for (const size of S.inst === 'bass' ? [2, 3] : [3, 4])
    for (let a = n - size; a >= 0; a--) {
      out.push({
        id: size + ':' + a,
        lab:
          `${n - a - size + 1}–${n - a} · ` +
          t.notes
            .slice(a, a + size)
            .map(x => T.pretty(x.replace(/-?\d/, '')))
            .join(' '),
        mask: t.midi.map((_, i) => i >= a && i < a + size)
      });
    }
  return out;
}
/** Parts of the neck a voicing can be kept to. */
export const REG: Opt[] = [
  ['all', 'Whole neck'],
  ['open', 'Open'],
  ['low', 'Frets 1–4'],
  ['mid', '5–8'],
  ['high', '9–12'],
  ['top', '13+']
];
export const inReg = (v: Voicing, r: string): boolean =>
  r === 'all' ||
  (r === 'open'
    ? v.pos === 0
    : r === 'low'
      ? v.pos >= 1 && v.pos <= 4
      : r === 'mid'
        ? v.pos >= 5 && v.pos <= 8
        : r === 'high'
          ? v.pos >= 9 && v.pos <= 12
          : v.pos >= 13);
/** The voicings of the chosen chord that pass the filters. */
export function chordList(S: AppState): (Voicing | KeyVoicing)[] {
  const r = T.pc(S.root);
  if (S.inst === 'keys') return T.keyVoicings(r, S.chord);
  const set = stringSets(S).find(s => s.id === S.sset);
  return PG.guitarVoicings(progCtx(S), r, S.chord, { inv: S.inv, open: S.open, mask: set ? set.mask : null }).filter(v => inReg(v, S.reg));
}
/** The voicing on show on the Chords page. */
export function chordShown(S: AppState): Voicing | KeyVoicing | undefined {
  const list = chordList(S);
  return S.inst === 'keys' ? (list as KeyVoicing[]).find(x => x.id === S.kv) || list[0] : list[S.vsel];
}

/* ---------------- Dots ---------------- */
function markExtra(S: AppState, map: Dots, extra: Extra, midiOf: (k: string) => Midi, ctx: NoteCtx): void {
  const place = (k: string): string | number => (k[0] === 'k' ? +k.slice(2) : k);
  extra.ex.forEach(k => {
    const info = ctx.get(midiOf(k) % 12);
    if (info) map.set(place(k), { st: 'ghost', ex: true, k: info.k, lab: labFor(S, info, null, null, ['note', 'iv']) });
  });
  if (extra.now != null) {
    const d = map.get(place(extra.now));
    if (d) d.now = true;
  }
}
/** Dots for a neck. on: the lit cells; ghostPcs: pitch classes shown faintly everywhere else; seqLab: number the lit notes low to high. */
export function neckDots(
  S: AppState,
  on: OnCell[],
  ghostPcs: Set<PitchClass> | null,
  ctx: NoteCtx,
  seqLab: boolean,
  allow: string[],
  hiIvs?: Interval[] | null,
  extra?: Extra
): Dots {
  const map: Dots = new Map(),
    t = SH.tuningOf(S),
    N = S.frets;
  let order: Map<Midi, number> | null = null;
  if (seqLab) {
    const ms = [...new Set(on.map(c => t.midi[c.s] + c.f))].sort((a, b) => a - b);
    order = new Map(ms.map((m, i) => [m, i + 1]));
  }
  const quiet = allow.filter(x => x !== 'fing' && x !== 'seq');
  if (ghostPcs)
    t.midi.forEach((m, s) => {
      for (let f = 0; f <= N; f++) {
        const info = ctx.get((m + f) % 12);
        if (info && ghostPcs.has((m + f) % 12)) map.set(s + ':' + f, { st: 'ghost', k: info.k, lab: labFor(S, info, null, null, quiet) });
      }
    });
  on.forEach(c => {
    if (c.f > N) return;
    const m = t.midi[c.s] + c.f,
      info = ctx.get(m % 12);
    if (!info) return;
    map.set(c.s + ':' + c.f, {
      st: 'on',
      k: info.k,
      hi: !!(hiIvs && hiIvs.includes(info.iv)),
      lab: labFor(S, info, c.finger, order && order.get(m), allow)
    });
  });
  if (extra)
    markExtra(
      S,
      map,
      extra,
      k => {
        const [s, f] = k.split(':').map(Number);
        return t.midi[s] + f;
      },
      ctx
    );
  return map;
}
/** Dots for the keyboard (MIDI 36 to 83). */
export function keyDots(
  S: AppState,
  onMidis: Midi[],
  ghostPcs: Set<PitchClass> | null,
  ctx: NoteCtx,
  allow: string[],
  hiIvs?: Interval[] | null,
  extra?: Extra
): Dots {
  const map: Dots = new Map();
  let order: Map<Midi, number> | null = null;
  if (allow.includes('seq')) {
    const ms = [...new Set(onMidis)].sort((a, b) => a - b);
    order = new Map(ms.map((m, i) => [m, i + 1]));
  }
  if (ghostPcs)
    for (let m = 36; m <= 83; m++) {
      const info = ctx.get(m % 12);
      if (info && ghostPcs.has(m % 12)) map.set(m, { st: 'ghost', k: info.k, lab: labFor(S, info, null, null, ['note', 'iv']) });
    }
  onMidis.forEach(m => {
    const info = ctx.get(m % 12);
    if (info)
      map.set(m, {
        st: 'on',
        k: info.k,
        hi: !!(hiIvs && hiIvs.includes(info.iv)),
        lab: labFor(S, info, null, order && order.get(m), allow)
      });
  });
  if (extra) markExtra(S, map, extra, k => +k.slice(2), ctx);
  return map;
}
const shownInst = (S: AppState): 'neck' | 'keys' => (S.inst === 'keys' ? 'keys' : 'neck');

/** The instrument for progression chord i: its shape, the run over it, or the bass line under it — with whatever is sounding lit. */
export function progShown(S: AppState, now: NowPlaying, i: number): Shown {
  const P = S.prog,
    it = P.items[i],
    inst = shownInst(S),
    onKeys = inst === 'keys',
    map: Dots = new Map();
  if (!it) return { inst, dots: map };
  const c = progCtx(S),
    t = c.tuning,
    v = PG.progVoicings(c)[i],
    root = PG.chordRoot(P.key, it),
    ch = T.CH[it.q];
  const chordPcs = new Set(ch.pcset.map(x => (x + T.pc(root)) % 12));
  // every place on the instrument, as (where, pitch)
  const everywhere = (f: (key: string | number, m: Midi) => void) => {
    if (onKeys) for (let m = 36; m <= 83; m++) f(m, m);
    else
      t.midi.forEach((m, s) => {
        for (let fr = 0; fr <= S.frets; fr++) f(s + ':' + fr, m + fr);
      });
  };
  const B = P.follow === 'bass' ? PG.bassFor(c, i) : null;
  if (B) {
    // the bass line: its notes numbered in the order played, chord tones ghosted around them
    const ctx = ctxMap(root, ch.iv.concat(PG.CHROM)),
      nowM = now.lead && now.lead.ci === i && now.lead.bass ? now.lead.m + B.sh : null;
    const dot = (m: Midi): Dot | undefined => {
      const info = ctx.get(m % 12);
      return (
        info && {
          st: 'on',
          k: info.k,
          hi: m % 12 === T.pc(root),
          now: m === nowM,
          lab: labFor(S, info, null, B.order.get(m), ['note', 'iv', 'seq'])
        }
      );
    };
    everywhere((key, m) => {
      const info = ctx.get(m % 12);
      if (info && chordPcs.has(m % 12)) map.set(key, { st: 'ghost', k: info.k, lab: labFor(S, info, null, null, ['note', 'iv']) });
    });
    if (onKeys)
      B.midis.forEach(m => {
        const d = dot(m);
        if (d) map.set(m, d);
      });
    else
      B.cells.forEach(([s, f]) => {
        const d = dot(t.midi[s] + f);
        if (d) map.set(s + ':' + f, d);
      });
    return { inst, dots: map };
  }
  const L = PG.runPart(c) && P.follow === 'run' ? PG.leadFor(c, i) : null,
    ctx = L ? ctxMap(L.root, L.ivs) : ctxMap(root, ch.iv);
  const ghostPcs = L ? L.pcs : chordPcs,
    nowM = now.lead && now.lead.ci === i ? now.lead.m : null;
  const cn = !L && now.chord && now.chord.ci === i ? now.chord : null;
  const isNow = (m: Midi): boolean =>
    cn ? cn.ms.has(cn.pcs ? m % 12 : m) : nowM != null && (L && !L.exact ? m % 12 === nowM % 12 : m === nowM);
  const dot = (m: Midi, finger: number | null | undefined, allow: string[]): Dot | undefined => {
    const info = ctx.get(m % 12);
    return (
      info && {
        st: 'on',
        k: info.k,
        hi: !!(L && L.kind !== 'arp' && chordPcs.has(m % 12)),
        now: isNow(m),
        lab: labFor(S, info, finger, null, allow)
      }
    );
  };
  everywhere((key, m) => {
    const info = ctx.get(m % 12);
    if (info && ghostPcs.has(m % 12)) map.set(key, { st: 'ghost', k: info.k, lab: labFor(S, info, null, null, ['note', 'iv']) });
  });
  if (onKeys) {
    (L ? L.midis : PG.vMidis(v)).forEach(m => {
      const d = dot(m, null, ['note', 'iv']);
      if (d) map.set(m, d);
    });
    return { inst, dots: map };
  }
  const sh = v as Voicing | null | undefined;
  const on: OnCell[] = L
    ? L.cells.map(([s, f]) => ({ s, f }))
    : sh
      ? sh.frets.map((f, s) => ({ s, f, finger: sh.fingers[s] })).filter(x => x.f >= 0)
      : [];
  on.forEach(x => {
    if (x.f > S.frets) return;
    const d = dot(t.midi[x.s] + x.f, x.finger, L ? ['note', 'iv'] : ['note', 'iv', 'fing']);
    if (d) map.set(x.s + ':' + x.f, d);
  });
  // on bass the line can leave the chord shape (a fifth, an approach note): show where the sounding note is
  if (cn && S.inst === 'bass' && ![...map.values()].some(d => d.now)) {
    const B2 = PG.bassFor(c, i),
      cx = ctxMap(root, ch.iv.concat(PG.CHROM));
    const cell = B2 && B2.cells.find(([s, f]) => cn.ms.has((t.midi[s] + f) % 12));
    if (cell) {
      const info = cx.get((t.midi[cell[0]] + cell[1]) % 12) as NoteInfo;
      map.set(cell[0] + ':' + cell[1], { st: 'on', k: info.k, now: true, lab: labFor(S, info, null, null, ['note', 'iv']) });
    }
  }
  return { inst, dots: map };
}
/** The instrument for a scale or arpeggio: notes switched off stay as hollow rings; the note sounding now is lit. */
export function selShown(
  S: AppState,
  now: NowPlaying,
  kind: SH.ShapeKind,
  N: SH.Selection,
  ctx: NoteCtx,
  hiv: Interval[] | null
): Shown & { overlay: OverlayItem[] } {
  const r = now.run,
    cur = r && r.kind === kind && r.seq[r.i] ? r.seq[r.i].key : null;
  const extra: Extra = { ex: N.ex.map(x => x.key), now: cur };
  if (S.inst === 'keys')
    return {
      inst: 'keys',
      dots: keyDots(
        S,
        N.active.map(x => x.m),
        N.pcs,
        ctx,
        ['note', 'iv', 'seq'],
        hiv,
        extra
      ),
      overlay: []
    };
  // fingers for one position (the whole neck has no single hand position, so it keeps its intervals)
  const own = kind === 'scale' && N.pos ? (N.pos as SH.ScaleShown).cur : null;
  const fg =
    S.lab === 'fing' && !N.all && own && own.fingers
      ? own.fingers
      : S.lab === 'fing' && !N.all
        ? T.fingerCells(
            N.active.map((x): Cell => [x.s as number, x.f as number]),
            kind === 'scale' && SH.scaleSys(S) === 'segovia' && S.spos !== 'range' ? 'shift' : 'box'
          )
        : null;
  const dots = neckDots(
    S,
    N.active.map(x => ({ s: x.s as number, f: x.f as number, finger: fg ? fg.get(x.key) : null })),
    N.all ? null : N.pcs,
    ctx,
    S.lab === 'seq',
    ['note', 'iv', 'seq', 'fing'],
    hiv,
    extra
  );
  // Segovia's scale may come back by another route than the one drawn: light the sounding note where it is really played
  if (own && own.run && typeof cur === 'string' && (dots.get(cur) || { st: '' }).st !== 'on') {
    const [s, f] = cur.split(':').map(Number),
      info = ctx.get((SH.tuningOf(S).midi[s] + f) % 12),
      other = runFingers(own.dir === 'down' ? own.run.up : own.run.down);
    if (info) dots.set(cur, { st: 'on', now: true, k: info.k, lab: labFor(S, info, other.get(cur), null, ['note', 'iv', 'fing']) });
  }
  return { inst: 'neck', dots, overlay: kind === 'scale' && N.pos ? SH.scaleOverlay(S, N.pos as SH.ScaleShown) : [] };
}

/* ---------------- Transport controls ---------------- */
export const cBtn = (action: string, label: string, value = '', cls = '', icon?: 'play' | 'stop'): ButtonCtl => ({
  t: 'btn',
  action,
  value,
  label,
  cls,
  icon
});
export const cPlay = (action: string, on: boolean, label = 'Play', stop = 'Stop'): ButtonCtl =>
  cBtn(action, on ? stop : label, '', 'pri', on ? 'stop' : 'play');
export const cChip = (action: string, label: string, on: unknown): ChipCtl => ({
  t: 'chip',
  action,
  value: '',
  label,
  on: !!on,
  pressed: true
});
export const cSel = (id: string, label: string, options: Opt[], value: string, title?: string): SelectCtl => ({
  t: 'sel',
  id,
  action: id,
  label,
  title,
  value,
  options
});
export const cRange = (
  id: string,
  label: string,
  min: number,
  max: number,
  value: number,
  out: string | number,
  outId?: string,
  cls?: string
): RangeCtl => ({ t: 'range', id, action: id, label, min, max, value, out: String(out), outId, cls });
/** The Swing dropdown: the named amounts, plus the current one if it is none of them. */
export const swingSel = (id: string, v: number): SelectCtl => {
  const opts: Opt[] = SWINGS.map(([x, l]) => [String(x), l]),
    known = SWINGS.find(([x]) => Math.abs(x - v) < 0.005);
  if (!known) opts.push([String(v), `Swing ${Math.round(v * 100)}%`]);
  return cSel(id, 'Swing', opts, String(known ? known[0] : v), 'Swing: plays note pairs long–short');
};
/** The dot-label choice: which labels this page and instrument can show. */
export function labSeg(S: AppState): SegCtl | null {
  // (Improvise has its own Dots dropdown, beside its Notes and Position)
  if (['rhythm', 'improvise', 'jam', 'reading', 'write', 'notebook', 'songmap', 'exercises'].includes(S.view)) return null;
  const labs: Opt[] = [
    ['note', 'Notes'],
    ['iv', 'Intervals']
  ];
  const bassOn = S.view === 'progressions' && S.prog.follow === 'bass';
  if (S.inst !== 'keys' && !bassOn) labs.push(['fing', 'Fingers']);
  if (bassOn || S.view === 'scales' || S.view === 'arpeggios') labs.push(['seq', 'Order']);
  return {
    t: 'seg',
    label: 'Dots',
    aria: 'Dot labels',
    cls: 'labs',
    items: labs.map(([v, l]) => ({ action: 'lab', value: v, label: l, on: S.lab === v || (v === 'iv' && !labs.some(x => x[0] === S.lab)) }))
  };
}
/** The tip under a scale or arpeggio's title: finger numbers, what was switched off or added, and how to change it. */
const selHint = (S: AppState, N: SH.Selection): NonNullable<HeadProps['over']> => ({
  sel: true,
  bold: '',
  post: '',
  pre:
    S.lab === 'fing' && N.all && S.inst !== 'keys'
      ? 'Fingers show for one position at a time — pick a position below. 1 index · 2 middle · 3 ring · 4 pinky · o open string'
      : `${S.lab === 'fing' && S.inst !== 'keys' ? '1 index · 2 middle · 3 ring · 4 pinky · o open · ' : ''}${N.edited ? `${N.ex.length ? N.ex.length + ' switched off' : ''}${N.ex.length && N.added.length ? ' · ' : ''}${N.added.length ? N.added.length + ' added' : ''} · ` : ''}Tap a dot to leave it out of the run; tap it again, or any faint dot, to put it in`
});
/** Play / Stop, the pattern, speed, swing and loop for the Scales and Arpeggios pages. */
function runActs(S: AppState, now: NowPlaying, kind: SH.ShapeKind, N: SH.Selection): (Control | null)[] {
  const on = now.playing === 'run' && !!now.run && now.run.kind === kind;
  return [
    cPlay(kind === 'scale' ? 'playscale' : 'playarp', on),
    cSel(
      'rpat',
      'Pattern',
      RUN_PATS.map(([v, l]): Opt => [v, l]),
      S.rpat
    ),
    cSel(
      'rspeed',
      'Speed',
      SPEEDS.map(([v, l]): Opt => [v, l]),
      S.rspeed
    ),
    swingSel('rswing', S.rswing || 0),
    cChip('rloop', 'Loop', S.rloop),
    N.edited ? cBtn('nreset', 'All notes on') : null
  ];
}
const steppers = (S: AppState, action: string): Control[] =>
  S.inst !== 'keys' ? [cBtn(action, '←', '-1', 'sq'), cBtn(action, '→', '1', 'sq')] : [];

/* ---------------- A written arpeggio (the Arpeggios page) ---------------- */
/** The instrument as it is set up now, as a written arpeggio needs it. */
export const sheetPlace = (S: AppState): SHT.Place => {
  const t = SH.tuningOf(S),
    keys = S.inst === 'keys';
  return { inst: S.inst, tun: keys ? null : t.id, open: keys ? null : t.midi, frets: S.frets };
};
/** What a written arpeggio is called in the title: its name, or what it is while it has none. */
const sheetTitle = (o: SHT.SheetOpen): string => o.cur.name.trim() || (o.cur.id ? 'My arpeggio' : 'New arpeggio');
/** The pattern dropdown's choices for a written arpeggio: "up" is the order it was written in. */
const SHEET_PATS: Record<string, string> = {
  up: 'As written (up)',
  down: 'Backwards (down)',
  updown: 'There & back',
  downup: 'Back & there'
};
/** The stage for a written arpeggio: each note where it was written, numbered in the order played (or named, by the
 *  Dots choice), the root ringed, the sounding note lit; the title says what the notes spell. */
function sheetStage(
  S: AppState,
  now: NowPlaying,
  o: SHT.SheetOpen
): { shown: Shown; head: Partial<HeadProps> & { title: string }; acts: (Control | null)[] } {
  const L = SHT.look(o, sheetPlace(S), S.root),
    keys = S.inst === 'keys',
    r = now.run,
    cur = r && r.kind === 'arp' && r.seq[r.i] ? r.seq[r.i].key : null,
    sel = o.edit ? o.sel : -1;
  // a place played more than once has one dot, which carries every number
  const at = new Map<string, number[]>();
  L.notes.forEach((n, i) => {
    const l = at.get(n.key);
    if (l) l.push(i);
    else at.set(n.key, [i]);
  });
  const dots: Dots = new Map(),
    lab = ['note', 'iv', 'seq', 'fing'].includes(S.lab) ? S.lab : 'iv';
  at.forEach((idx, key) => {
    const n = L.notes[idx[0]],
      finger = idx.map(i => L.notes[i].finger).find(f => f > 0);
    const text =
      lab === 'seq'
        ? SHT.orderLabel(idx.map(i => i + 1))
        : lab === 'note'
          ? T.pretty(n.name)
          : lab === 'fing' && finger
            ? String(finger)
            : T.prettyIv(n.iv);
    const d: Dot = { st: 'on', k: n.k, lab: text, hi: idx.some(i => L.notes[i].root), now: key === cur };
    if (idx.includes(sel)) d.ring = true;
    if (text.length > 2) d.cls = text.length > 4 ? 'xs' : 'sm';
    dots.set(keys ? n.m : key, d);
  });
  const n = L.notes.length,
    on = now.playing === 'run' && !!r && r.kind === 'arp';
  return {
    shown: { inst: keys ? 'keys' : 'neck', dots },
    head: {
      title: sheetTitle(o),
      kind: /arpeggio$/i.test(sheetTitle(o)) ? '' : 'arpeggio',
      over: null,
      pills: L.root ? pills(L.root, SHT.ivsUsed(L.sheet, sheetPlace(S).open)) : [],
      sub: [
        o.edit ? (o.cur.id ? 'your arpeggio, being changed' : n ? 'a new arpeggio, not saved yet' : 'a blank sheet') : 'your arpeggio',
        L.root && n ? 'root ' + T.pretty(L.root) : '',
        L.chord && L.root ? 'spells ' + T.chordName(L.root, L.chord.id) : n >= 2 ? 'custom' : '',
        L.problem || !n ? '' : n + (n === 1 ? ' note' : ' notes'),
        L.problem ? SHT.describe(o.cur) : ''
      ]
        .filter(Boolean)
        .join(' · ')
    },
    acts: L.problem
      ? []
      : [
          cPlay('playarp', on),
          cSel(
            'rpat',
            'Pattern',
            RUN_PATS.map(([v, l]): Opt => [v, SHEET_PATS[v] || l]),
            S.rpat
          ),
          cSel(
            'rspeed',
            'Speed',
            SPEEDS.map(([v, l]): Opt => [v, l]),
            S.rspeed
          ),
          swingSel('rswing', S.rswing || 0),
          cChip('rloop', 'Loop', S.rloop)
        ]
  };
}

/* ---------------- The whole stage ---------------- */
/** Everything above the panel for the page on screen. (On the Chords page it also puts the chosen voicing back in range.)
 *  lick: the lick idea on show on the Improvise page (−1: none). read: what the Reading page holds for this visit.
 *  sheet: the written arpeggio on show on the Arpeggios page (null: a stock one). */
export function stage(
  S: AppState,
  now: NowPlaying,
  lick = -1,
  read?: RD.ReadSession,
  write?: WR.WriteSession,
  sheet?: SHT.SheetOpen | null
): StageView {
  let shown: Shown,
    overlay: OverlayItem[] = [],
    acts: (Control | null)[],
    cap: string | undefined;
  let h: Partial<HeadProps> & { title: string };
  if (S.view === 'chords') {
    const list = chordList(S),
      ch = T.CH[S.chord],
      ctx = ctxMap(S.root, ch.iv),
      rpc = T.pc(S.root);
    if (S.vsel >= list.length) S.vsel = 0;
    const v = chordShown(S),
      nv = v as Voicing | undefined,
      kv = v as KeyVoicing;
    let sub = ch.name;
    if (S.inst !== 'keys')
      sub += nv
        ? ` · voicing ${S.vsel + 1} of ${list.length} · ${nv.pos === 0 ? 'open position' : 'fret ' + nv.pos}`
        : ' · no voicing matches these filters';
    else sub += ' · ' + kv.name;
    const bassNote = nv && S.inst !== 'keys' && nv.bass !== rpc ? '/' + T.pretty((ctx.get(nv.bass) as NoteInfo).n) : '';
    h = { title: T.chordName(S.root, S.chord) + bassNote, sub, pills: pills(S.root, ch.iv) };
    acts = [cPlay('playv', false), ...steppers(S, 'vstep'), cBtn('toarp', 'Arpeggio'), cBtn('addprog', '+ Progression')];
    const pcs = new Set(ch.pcset.map(x => (x + rpc) % 12));
    shown =
      S.inst === 'keys'
        ? { inst: 'keys', dots: keyDots(S, PG.vMidis(v), S.ghost ? pcs : null, ctx, ['note', 'iv']) }
        : {
            inst: 'neck',
            dots: neckDots(
              S,
              nv ? nv.frets.map((f, s) => ({ s, f, finger: nv.fingers[s] })).filter(c => c.f >= 0) : [],
              S.ghost ? pcs : null,
              ctx,
              false,
              ['note', 'iv', 'fing']
            )
          };
  } else if (S.view === 'scales') {
    const sc = T.SC[S.scale],
      rel = T.modeParent(S.root, S.scale),
      hiv = SH.CHAR[S.scale] || [];
    const N = SH.noteSel(S, 'scale'),
      cur = N.pos && (N.pos as SH.ScaleShown).cur;
    // Segovia's minor goes up melodic and comes down natural, so its notes are named from both
    const ctx = ctxMap(S.root, cur && cur.run && sc.semis.includes(3) ? ['1', '2', 'b3', '4', '5', 'b6', '6', 'b7', '7'] : sc.iv);
    h = {
      title: `${T.pretty(S.root)} ${sc.name}`,
      over: selHint(S, N),
      pills: pills(S.root, sc.iv),
      sub: [
        rel && rel.text,
        cur && cur.name
          ? SH.scaleSys(S) === 'caged'
            ? cur.name + ' (CAGED)'
            : cur.run
              ? 'Segovia’s fingering · ' + cur.name.toLowerCase()
              : cur.name + ' · in Segovia’s style'
          : '',
        sc.iv.length + ' notes',
        hiv.length ? 'ringed: ' + hiv.map(T.prettyIv).join(', ') + ' — its signature sound' : ''
      ]
        .filter(Boolean)
        .join(' · ')
    };
    acts = [...runActs(S, now, 'scale', N), ...steppers(S, 'pstep')];
    const x = selShown(S, now, 'scale', N, ctx, hiv);
    shown = x;
    overlay = x.overlay;
  } else if (S.view === 'arpeggios' && sheet) {
    const x = sheetStage(S, now, sheet);
    h = x.head;
    acts = x.acts;
    shown = x.shown;
  } else if (S.view === 'arpeggios') {
    const ch = T.CH[S.arp] || T.CH.m7,
      ctx = ctxMap(S.root, ch.iv),
      N = SH.noteSel(S, 'arp'),
      label = N.pos ? (N.pos as SH.ArpShown).label : '';
    const mine = ch.g === 'Your arpeggios' || ch.id === 'udraft';
    const same = mine ? T.identify(ch.semis) : null;
    h = {
      title: mine ? `${T.pretty(S.root)} ${ch.name}` : T.chordName(S.root, ch.id),
      kind: 'arpeggio',
      over: selHint(S, N),
      pills: pills(S.root, ch.iv),
      sub: [ch.g === 'Your arpeggios' ? 'your arpeggio' : ch.name, same ? 'same notes as ' + T.chordName(S.root, same.id) : '', label]
        .filter(Boolean)
        .join(' · ')
    };
    acts = [...runActs(S, now, 'arp', N), ...steppers(S, 'astep'), !mine ? cBtn('tochord', 'Chord voicings') : null];
    shown = selShown(S, now, 'arp', N, ctx, null);
  } else if (S.view === 'progressions') {
    const P = S.prog,
      i = now.idx >= 0 ? now.idx : P.sel,
      it = P.items[i];
    acts = [];
    if (!it) h = { title: 'Build a progression', sub: 'Pick chords from the key palette below, or start from a preset.' };
    else {
      const c = progCtx(S),
        root = PG.chordRoot(P.key, it),
        ch = T.CH[it.q],
        rp = PG.runPart(c),
        L = rp ? PG.leadFor(c, i) : null,
        runOn = !!L && P.follow === 'run';
      const B = P.follow === 'bass' ? PG.bassFor(c, i) : null;
      const over = B
        ? { sel: false, pre: 'Bass line: ', bold: B.name, post: `${B.where ? ' · ' + B.where : ''} · numbers show the order, root ringed` }
        : L && runOn
          ? { sel: false, pre: 'Over it: ', bold: L.name, post: ` · ${L.where}${L.kind !== 'arp' ? ' · chord tones ringed' : ''}` }
          : null;
      h = {
        title: T.chordName(root, it.q),
        kind: T.numeral(it.iv, it.q),
        over,
        pills: L && runOn ? pills(L.root, L.ivs) : pills(root, ch.iv),
        sub: `${ch.name} · chord ${i + 1} of ${P.items.length} in ${T.pretty(P.key)} ${(KEYMODES.find(k => k[0] === P.mode) as string[])[1].toLowerCase()}`
      };
      acts = [
        cBtn('pchord', 'Hear chord'),
        B ? cBtn('pbhear', 'Hear the bass line') : L ? cBtn('plrun', 'Hear the run') : null,
        cBtn('openchord', 'Open in Chords')
      ];
    }
    shown = progShown(S, now, i);
  } else if (S.view === 'improvise') {
    // the instrument follows the chord sounding; the lane and the cards above it say the rest (see improv.ts)
    const P = S.prog,
      x = IM.shown(S, IM.curIndex(P, now.idx), lick);
    h = {
      title: 'Improvise',
      kind: 'in ' + IM.keyName(P),
      sub: P.items.length ? '' : 'Add chords to the session to improvise over them.'
    };
    acts = [cPlay('pplay', now.playing === 'prog', 'Play with the band')];
    shown = x;
    overlay = x.overlay;
  } else if (S.view === 'jam') {
    // the Jam page: its controls and the chords stand above the instrument (see jam.ts), which shows the notes of the player's role
    const P = S.prog,
      x = IM.shown(S, IM.curIndex(P, now.idx), -1, now.playing === 'prog' ? now.jamNote || null : null);
    h = {
      title: 'Jam',
      kind: 'in ' + IM.keyName(P),
      sub: P.items.length ? '' : 'Add chords to the session, or choose a form under “Jam on”.'
    };
    acts =
      S.jam.role === 'lead' && !JP.mode(S)
        ? [cChip('iahead', 'Look ahead', S.imp.ahead), cChip('ipass', 'Pass-through notes', S.imp.pass)]
        : [];
    shown = x;
    overlay = x.overlay;
  } else if (S.view === 'notebook') {
    // the Songwriter's Notebook stands in place of the instrument (see notebook.ts)
    h = { title: 'Songwriter’s Notebook', kind: '', sub: 'Rhymes, the meter of your lines, and titles. Everything stays in this browser.' };
    acts = [];
    shown = { inst: 'none', dots: new Map() };
  } else if (S.view === 'songmap') {
    // the Song map stands in place of the instrument (see songmap.ts)
    h = { title: 'Song map', kind: '', sub: 'The arrangement of a whole song: its sections, their chords and who plays.' };
    acts = [];
    shown = { inst: 'none', dots: new Map() };
  } else if (S.view === 'reading') {
    // the staff and the trainer stand above the instrument (see reading.ts); the instrument shows the note or key on show
    const x = RD.stage(S, read || RD.newRead(), now.playing === 'read');
    h = x.head;
    acts = x.acts;
    shown = x;
    overlay = x.overlay;
  } else if (S.view === 'exercises') {
    // the exercise chosen: its fingers on the instrument, its title and how it plays (see exview.ts)
    const x = EXV.stage(S, now);
    h = x.head;
    acts = x.acts;
    shown = x;
  } else if (S.view === 'write') {
    // the tools and tips stand above the instrument (see write.ts); the instrument shows the notes the tool on show speaks of
    const x = WR.shown(S, write || WR.newWrite(), (now.playing === 'alt' && now.alt) || null);
    h = WR.head(S);
    acts = [cRange('ptempo', 'Tempo', 50, 200, S.prog.tempo, S.prog.tempo, 'ptv', 'tempo')];
    shown = x;
    overlay = x.overlay;
    cap = x.cap;
  } else {
    const g = S.groove;
    h = {
      title: g.name,
      sub: `${g.steps === 12 ? '12/8 · triplet grid' : '4/4 · sixteenth grid'} · ${g.feel || 'Groove'} · click a step to cycle off → hit → accent`
    };
    acts = [
      cPlay('gplay', now.playing === 'groove', 'Play groove'),
      cRange('gtempo', 'Tempo', 50, 180, S.gtempo, S.gtempo, 'gtv'),
      cRange('gswing', 'Swing', 0, 60, Math.round(g.swing * 100), Math.round(g.swing * 100) + '%')
    ];
    shown = { inst: 'none', dots: new Map() };
  }
  const all = acts.filter((x): x is Control => !!x);
  if (S.view === 'improvise')
    all.push(
      cRange('ptempo', 'Tempo', 50, 200, S.prog.tempo, S.prog.tempo, 'ptv', 'tempo'),
      cChip('iahead', 'Look ahead', S.imp.ahead),
      cChip('ipass', 'Pass-through notes', S.imp.pass)
    );
  if (S.view === 'progressions')
    all.push(
      S.groove.steps === 12
        ? {
            t: 'sel',
            label: 'Swing',
            title: 'The groove is on a 12/8 triplet grid: it already swings',
            value: '',
            options: [['', 'Triplet feel (12/8)']],
            disabled: true
          }
        : swingSel('pswing', S.groove.swing || 0),
      cRange('ptempo', 'Tempo', 50, 200, S.prog.tempo, S.prog.tempo, 'ptv', 'tempo')
    );
  const lab = labSeg(S);
  if (lab) all.push(lab);
  const out: StageView = {
    inst: shown.inst,
    dots: shown.dots,
    overlay,
    head: Object.assign({ kind: '', sub: '', over: null, pills: [], minor: S.view === 'write' }, h),
    acts: all
  };
  if (cap !== undefined) out.cap = cap;
  return out;
}
