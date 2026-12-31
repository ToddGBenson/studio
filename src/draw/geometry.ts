/* Studio — drawing maths and static pictures. Pure functions: where frets, strings and keys sit,
   how a note dot is styled, and the small chord-diagram and mini-keyboard pictures used on cards.
   The live fretboard and keyboard are the Svelte components next to this file. */
import type { Cell, Midi, Barre } from '../theory';

/* ---------------- Types ---------------- */
/** One note marker on the fretboard or keyboard. */
export interface Dot {
  /** on: part of the shape; ghost: the same note elsewhere, shown faintly */
  st: 'on' | 'ghost';
  /** interval colour family, "k1" … "k7" */
  k: string;
  lab: string;
  /** ringed (a characteristic note, or a chord tone inside a scale) */
  hi?: boolean;
  /** sounding right now */
  now?: boolean;
  /** switched out of the run by the player */
  ex?: boolean;
  /** drawn as a square (Improvise: a note to land on) */
  sq?: boolean;
  /** a dashed ring round it (Improvise: a target of the next chord) */
  ring?: boolean;
  /** more class names for its look (Improvise: a note to pass through, a lick's note …) */
  cls?: string;
}
/** Shapes drawn under the dots: a fret band (CAGED box), rings round a chord form, a route through a fingering. */
export interface OverlayItem {
  band?: [number, number];
  label?: string;
  cur?: boolean;
  halo?: Cell[];
  route?: Cell[];
}
/** The part of a voicing a chord diagram needs. */
export interface DiagramShape {
  frets: number[];
  barre?: Barre | null;
}

export const esc = (s: unknown): string =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** CSS classes for a note marker; a cell with no dot is "n off". */
export const dotClass = (d: Dot | undefined): string =>
  d ? 'n ' + d.st + ' ' + d.k + (d.hi ? ' hi' : '') + (d.now ? ' now' : '') + (d.ex ? ' ex' : '') + (d.cls ? ' ' + d.cls : '') : 'n off';

/* ---------------- Fretboard geometry ---------------- */
export interface NeckGeo {
  /** drawing size */
  W: number;
  H: number;
  /** x of the nut and of the last fret */
  L: number;
  R: number;
  /** string spacing, y of the top string, y of the bottom string, y of the middle of the neck */
  sp: number;
  top: number;
  yb: number;
  mid: number;
  /** strings, frets, dot radius */
  n: number;
  N: number;
  r: number;
  lefty: boolean;
  bass: boolean;
  /** mirror an x for a left-handed neck */
  X: (x: number) => number;
  /** x of fret wire f (0 = the nut) */
  xf: (f: number) => number;
  /** x of the middle of fret f, where a finger goes (0 = open string, left of the nut) */
  cx: (f: number) => number;
  /** y of string i (0 = lowest string, drawn at the bottom) */
  y: (i: number) => number;
}
/** Frets get closer together up the neck, like a real one (each is 2^(1/12) shorter than the last). */
export function neckGeo(n: number, N: number, lefty: boolean, bass: boolean): NeckGeo {
  const W = 1200,
    L = 64,
    R = 1184,
    sp = bass ? 40 : 31,
    top = 26;
  const X = (x: number) => (lefty ? W - x : x);
  const xf = (f: number) => (f === 0 ? L : L + ((R - L) * (1 - 2 ** (-f / 12))) / (1 - 2 ** (-N / 12)));
  const cx = (f: number) => (f === 0 ? L - 30 : (xf(f - 1) + xf(f)) / 2);
  const y = (i: number) => top + (n - 1 - i) * sp,
    yb = y(0);
  return { W, H: yb + 50, L, R, sp, top, yb, mid: (y(0) + y(n - 1)) / 2, n, N, r: bass ? 14.5 : 12.5, lefty, bass, X, xf, cx, y };
}
/** Frets with a single inlay dot, with a double one, and those whose number is printed bold. */
export const INLAY_SINGLE = [3, 5, 7, 9, 15, 17, 19, 21],
  INLAY_DOUBLE = [12, 24],
  FRET_MARKED = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24];
/** String thickness and whether it is a wound string. */
export const stringLook = (i: number, n: number, bass: boolean): { w: number; wound: boolean } => ({
  w: bass ? 2.2 + (n - 1 - i) * 0.55 : 0.9 + (n - 1 - i) * 0.42,
  wound: bass || i < 3
});

/* ---------------- Keyboard geometry ---------------- */
const BLK = [1, 3, 6, 8, 10];
export const isBlack = (m: Midi): boolean => BLK.includes(((m % 12) + 12) % 12);
export interface KeyLayout {
  W: number;
  H: number;
  ww: number;
  bw: number;
  bh: number;
  whites: { m: Midi; x: number }[];
  blacks: { m: Midi; x: number }[];
}
export function keyLayout(lo: Midi, hi: Midi): KeyLayout {
  const wm: Midi[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) wm.push(m);
  const W = 1200,
    ww = W / wm.length,
    H = 210,
    bw = ww * 0.6,
    bh = 128;
  const wx = new Map(wm.map((m, i) => [m, i * ww]));
  const blacks: { m: Midi; x: number }[] = [];
  for (let m = lo; m <= hi; m++) if (isBlack(m)) blacks.push({ m, x: (wx.get(m - 1) as number) + ww - bw / 2 });
  return { W, H, ww, bw, bh, whites: wm.map(m => ({ m, x: wx.get(m) as number })), blacks };
}

/* ---------------- Chord diagram (static SVG text) ---------------- */
/** A chord box. labs: the label in each string's dot; ks: each string's colour class; tun: string names under the box. */
export const diagram = (v: DiagramShape, labs: string[], ks: string[], tun?: string[] | null): string => {
  const n = v.frets.length,
    gx = n > 5 ? 17 : 21,
    left = 26,
    top = 24,
    rh = 21;
  const fx = v.frets.filter(f => f > 0),
    mx = fx.length ? Math.max(...fx) : 0;
  const base = mx <= 5 ? 1 : Math.min(...fx),
    rows = Math.max(4, mx - base + 1);
  const W = left + (n - 1) * gx + 18,
    H = top + rows * rh + 22;
  const x = (i: number) => left + i * gx;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="dia" aria-hidden="true">`;
  s +=
    base === 1
      ? `<rect x="${x(0) - 1}" y="${top - 4}" width="${(n - 1) * gx + 2}" height="4" class="nut"/>`
      : `<text x="${left - 9}" y="${top + rh * 0.68}" class="bf">${base}</text>`;
  for (let r = 0; r <= rows; r++) s += `<line x1="${x(0)}" x2="${x(n - 1)}" y1="${top + r * rh}" y2="${top + r * rh}" class="fr"/>`;
  for (let i = 0; i < n; i++) s += `<line x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${top + rows * rh}" class="st"/>`;
  if (v.barre) {
    const by = top + (v.barre.fret - base + 0.5) * rh;
    s += `<rect x="${x(v.barre.from) - 8}" y="${by - 8}" width="${x(v.barre.to) - x(v.barre.from) + 16}" height="16" rx="8" class="barre"/>`;
  }
  v.frets.forEach((f, i) => {
    if (f < 0) s += `<text x="${x(i)}" y="${top - 9}" class="xo">×</text>`;
    else if (f === 0) s += `<circle cx="${x(i)}" cy="${top - 13}" r="4.6" class="open ${ks[i]}"/>`;
    else {
      const cy = top + (f - base + 0.5) * rh;
      s += `<g class="${ks[i]}"><circle cx="${x(i)}" cy="${cy}" r="8.2"/><text x="${x(i)}" y="${cy}" dy=".35em">${esc(labs[i])}</text></g>`;
    }
  });
  if (tun)
    tun.forEach((nm, i) => {
      s += `<text x="${x(i)}" y="${H - 4}" class="sn">${esc(nm)}</text>`;
    });
  return s + '</svg>';
};

/* ---------------- Mini keyboard (static SVG text) ---------------- */
/** Two octaves or more of small keys with the given notes lit in their colours. */
export const miniKeys = (notes: { m: Midi; k: string }[]): string => {
  const ms = notes.map(n => n.m),
    lo0 = Math.min(...ms),
    hi0 = Math.max(...ms);
  const lo = lo0 - (lo0 % 12),
    hi = Math.max(lo + 23, hi0 + (11 - (hi0 % 12)));
  const whites: Midi[] = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
  const ww = 11,
    W = whites.length * ww,
    H = 50,
    wx: Record<number, number> = {};
  whites.forEach((m, i) => (wx[m] = i * ww));
  const on = new Map(notes.map(n => [n.m, n.k]));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="mk" aria-hidden="true">`;
  whites.forEach(m => {
    s += `<rect x="${wx[m] + 0.5}" y="0" width="${ww - 1}" height="${H}" rx="1.5" class="w${on.has(m) ? ' on ' + on.get(m) : ''}"/>`;
  });
  for (let m = lo; m <= hi; m++)
    if (isBlack(m))
      s += `<rect x="${wx[m - 1] + ww - 3.5}" y="0" width="7" height="30" rx="1" class="b${on.has(m) ? ' on ' + on.get(m) : ''}"/>`;
  return s + '</svg>';
};
