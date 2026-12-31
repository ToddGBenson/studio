/* Studio — the Exercises page: what it shows for the exercise chosen. The hand switch and the dropdowns above the
   instrument, the title and the transport, the fingers on the neck or the keyboard with the sounding note lit, the
   exercise as staff and tab (or, for the drums, as a sticking line), and the notes the player sounds.
   The exercises themselves are written out in exercises.ts. No DOM, no audio. */
import { T } from './theory';
import * as N from './notation';
import * as EX from './exercises';
import * as SH from './shapes';
import type { AppState } from './state';
import type { ExPlay, ExSound, NowPlaying } from './play';
import type { Dot } from './draw/geometry';
import type { Control, ExGridLine, ExTopProps, HeadProps, Opt, OptGroup, RootsProps } from './ui/types';
import { cPlay, cRange, cChip, cSel, type Dots, type Shown } from './stage';

/* ---------------- The exercise on show ---------------- */
/** The instrument the page is for: the drum kit when it was the one chosen under Band, otherwise the instrument on show. */
export const instOf = (S: AppState): EX.ExInst => (S.ex.drums ? 'drums' : S.inst);
/** The instrument as it is set up now, as an exercise needs it. */
export function envOf(S: AppState): EX.ExEnv {
  const inst = instOf(S),
    neck = inst === 'guitar' || inst === 'bass',
    t = SH.tuningOf(S);
  return { inst, open: neck ? t.midi : [], frets: S.frets, lefty: neck && !!S.lefty, std: inst === 'guitar' && t.id === 'std' };
}
/** The exercise chosen, with its choices settled and its notes written out. key: where its choices and its note are kept. */
export interface ExShown {
  env: EX.ExEnv;
  role: EX.Role;
  def: EX.ExDef;
  c: EX.ExCtx;
  built: EX.ExBuilt;
  key: string;
  bpm: number;
}
let memo: { sig: string; x: ExShown } | null = null;
export function shown(S: AppState): ExShown {
  const env = envOf(S),
    E = S.ex,
    role = EX.roleOf(env.inst, E.hand, env.lefty),
    def = EX.pickDef(env.inst, role, E.pick[env.inst + ':' + E.hand]),
    key = env.inst + ':' + def.id,
    opt = E.opt[key],
    sig = JSON.stringify([env, E.hand, def.id, opt]);
  if (memo && memo.sig === sig) return memo.x;
  const c = EX.ctxFor(def, env, role, E.hand, opt),
    x: ExShown = { env, role, def, c, built: EX.build(def, c), key, bpm: (opt && opt.bpm) || def.bpm };
  memo = { sig, x };
  return x;
}
/** The speed-up as it is set, or null when it is off. */
export const upOf = (S: AppState): EX.ExUp | null => (S.ex.up ? { by: S.ex.by, every: S.ex.every, top: S.ex.top } : null);
/** The event sounding now (−1: none). */
const eventNow = (x: ExShown, now: NowPlaying): number =>
  now.playing === 'ex' && now.ex && now.ex.step >= 0 ? EX.eventAt(x.built, now.ex.step) : -1;

/* ---------------- The row above the instrument ---------------- */
const INST_OPTS: Opt[] = [
  ['guitar', 'Guitar'],
  ['bass', 'Bass'],
  ['keys', 'Keys'],
  ['drums', 'Drums']
];
type RowSelect = RootsProps['selects'][number];
const sel = (field: string, id: string, value: string, options: (Opt | OptGroup)[]): RowSelect => ({
  field,
  id,
  action: id,
  value,
  options,
  label: field
});
/** A string's name in a list: its number (1 is the highest) and its open note. */
const stringName = (env: EX.ExEnv, s: number): string => `${env.open.length - s} · ${T.pretty(T.pcName(env.open[s] % 12))}`;
/** The hand switch, then the instrument, the exercise (grouped by what it is for) and whatever of start position,
 *  string and key the exercise can move to. */
export function roots(S: AppState): RootsProps {
  const x = shown(S),
    { env, def, c } = x,
    labels = EX.handLabels(env.inst, env.lefty),
    groups: OptGroup[] = [];
  EX.listFor(env.inst, x.role).forEach(d => {
    const g = groups.find(q => q.label === d.group);
    if (g) g.items.push([d.id, d.name]);
    else groups.push({ label: d.group, items: [[d.id, d.name]] });
  });
  const selects: RowSelect[] = [sel('Instrument', 'exinst', env.inst, INST_OPTS), sel('Exercise', 'expick', def.id, groups)];
  EX.ctlOf(def, c).forEach(ctl => {
    if (ctl === 'pos') {
      const [lo, hi] = EX.posRangeOf(def, c),
        opts: Opt[] = [];
      for (let p = lo; p <= hi; p++) opts.push([String(p), 'Fret ' + p]);
      selects.push(sel('Start at', 'expos', String(c.pos), opts));
    } else if (ctl === 'str') {
      const [lo, hi] = EX.strRangeOf(def, c),
        opts: Opt[] = [];
      for (let s = hi; s >= lo; s--) opts.push([String(s), stringName(env, s)]);
      selects.push(sel('String', 'exstr', String(c.str), opts));
    } else {
      const minor = !!(def.minor && def.minor(c));
      selects.push(
        sel(
          'Key',
          'exkey',
          String(c.key),
          EX.keysOf(def, c).map((k): Opt => [
            String(k),
            T.pretty((minor ? EX.MINOR_KEYS : EX.MAJOR_KEYS)[k]) + (minor ? ' minor' : ' major')
          ])
        )
      );
    }
  });
  return {
    show: true,
    label: '',
    roots: [],
    formula: [],
    selects,
    toggles: [],
    modes: {
      label: 'Hand',
      items: (['l', 'r', 'b'] as const).map(h => ({ action: 'exhand', value: h, label: labels[h], on: S.ex.hand === h }))
    }
  };
}

/* ---------------- The instrument ---------------- */
const FINGER_K = ['k2', 'k1', 'k3', 'k5', 'k4', 'k6'];
/** The dots: every place the exercise uses, with the finger that plays it (and on an open string, or under a
 *  fingerstyle pattern, the picking finger). A place played by more than one finger shows the first, and the one in use
 *  while it sounds. Held fingers are ringed. The sounding notes are lit. */
export function dots(x: ExShown, evNow: number): Dots {
  const map: Dots = new Map(),
    keys = x.env.inst === 'keys',
    letters = new Map<string | number, string[]>(),
    pick = x.role === 'pick';
  const place = (n: { m: number | null; s?: number; f?: number }): string | number | null =>
    keys ? n.m : n.s != null && n.f != null ? n.s + ':' + n.f : null;
  const kOf = (n: EX.ExNote | EX.ExHold): string => (keys ? (n.hand === 'L' ? 'k3' : 'k1') : FINGER_K[n.fg || 0] || 'k7');
  x.built.events.forEach((e, i) =>
    e.n.forEach(n => {
      const at = place(n);
      if (at == null) return;
      const ls = letters.get(at) || [];
      if (pick && n.rh && /^[pima]$/.test(n.rh) && !ls.includes(n.rh)) ls.push(n.rh);
      letters.set(at, ls);
      const d = map.get(at);
      if (!d) map.set(at, { st: 'on', k: kOf(n), lab: n.fg ? String(n.fg) : '', now: i === evNow });
      else if (i === evNow) {
        d.now = true;
        d.k = kOf(n);
        d.lab = n.fg ? String(n.fg) : '';
      }
    })
  );
  map.forEach((d, at) => {
    const ls = letters.get(at) || [];
    d.lab = d.lab + (ls.length <= 2 ? ls.join('') : '') || (keys ? '' : 'o');
    if (d.lab.length > 2) d.cls = 'sm';
  });
  x.built.holds.forEach(h => {
    const at = place(h);
    if (at == null) return;
    const d: Dot = map.get(at) || { st: 'on', k: kOf(h), lab: String(h.fg) };
    d.ring = true;
    map.set(at, d);
  });
  return map;
}
/** The stage: the fingers on the neck or keyboard (nothing for the drums), the title, and the transport. */
export function stage(S: AppState, now: NowPlaying): Shown & { head: Partial<HeadProps> & { title: string }; acts: Control[] } {
  const x = shown(S),
    E = S.ex,
    on = now.playing === 'ex',
    inst = x.env.inst === 'drums' ? 'none' : x.env.inst === 'keys' ? 'keys' : 'neck';
  const acts: Control[] = [
    cPlay('explay', on),
    cRange('extempo', 'Tempo', EX.TEMPO_LO, EX.TEMPO_HI, x.bpm, x.bpm, 'exbpm', 'tempo'),
    cChip('exloop', 'Loop', E.loop || E.up),
    cChip('exup', 'Speed up', E.up)
  ];
  if (E.up) {
    const tops: Opt[] = [];
    for (let t = 60; t <= EX.TEMPO_HI; t += 10) tops.push([String(t), t + ' bpm']);
    if (!tops.some(o => o[0] === String(E.top))) tops.push([String(E.top), E.top + ' bpm']);
    acts.push(
      cSel(
        'exby',
        'Add',
        EX.UP_BY.map((n): Opt => [String(n), `+${n} bpm`]),
        String(E.by),
        'How much faster each step is'
      ),
      cSel(
        'exevery',
        'Every',
        EX.UP_EVERY.map((n): Opt => [String(n), n === 1 ? 'every time through' : `every ${n} times through`]),
        String(E.every),
        'How many times through before it gets faster'
      ),
      cSel('extop', 'Up to', tops, String(E.top), 'The tempo it stops rising at')
    );
  }
  return {
    inst,
    dots: inst === 'none' ? new Map() : dots(x, eventNow(x, now)),
    head: { title: x.def.name, kind: x.def.style || '', sub: x.def.trains },
    acts
  };
}

/* ---------------- The exercise written out ---------------- */
/** The key an exercise is written in: its own when it has one, C major (sharps for the notes between) when it has none. */
const keyOf = (x: ExShown): { K: N.Key; own: boolean } => {
  const own = EX.ctlOf(x.def, x.c).includes('key'),
    minor = !!(x.def.minor && x.def.minor(x.c));
  return { K: own ? N.keyOf(EX.keyNameOf(x.def, x.c), minor ? 'harmmin' : 'major') : N.keyOf('C', 'major'), own };
};
/** What is printed under a note: the fretting finger, how it is sounded (H, P, x; "r" after a finger that rakes),
 *  and the picking hand's finger or stroke. On the keyboard: the finger, the right hand's before the left's. */
export function labelOf(x: ExShown, e: EX.ExEvent): string {
  if (x.env.inst === 'keys') {
    const of = (h: string): string =>
      e.n
        .filter(n => n.hand === h)
        .sort((a, b) => (a.m as number) - (b.m as number))
        .map(n => n.fg || '')
        .join('');
    return [of('R'), of('L')].filter(Boolean).join('/');
  }
  const one = (n: EX.ExNote, fingers: boolean): string =>
    (fingers && n.fg ? String(n.fg) : '') +
    (n.tech === 'H' || n.tech === 'P' || n.tech === 'x' ? n.tech : '') +
    (n.rh || '') +
    (n.tech === 'rake' ? 'r' : '');
  return e.n.length > 1 ? e.n.map(n => one(n, false)).join('') : one(e.n[0], true);
}
/** A gap of silence as rests: the longest that start on their own beat division, so that the beats stay visible. */
const rests = (from: number, to: number): N.Ev[] => {
  const out: N.Ev[] = [];
  let t = from;
  while (t < to) {
    const d = [8, 4, 2, 1].find(v => t % v === 0 && t + v <= to) || 1;
    out.push({ d });
    t += d;
  }
  return out;
};
/** The exercise as staff notation, with a tab staff under it on a neck. w: the width to fill. A neck exercise counted
 *  in twos or fours is written with its rhythm; one in triplets, and everything on the keyboard's two staves, as
 *  noteheads spread evenly. A narrow screen gets half a bar to a line. */
export function scoreOf(x: ExShown, evNow: number, w: number): N.Score | null {
  const inst = x.env.inst;
  if (inst === 'drums') return null;
  const b = x.built,
    { K, own } = keyOf(x),
    shift = N.writtenShift(inst),
    stemmed = inst !== 'keys' && b.spb !== 3,
    narrow = w < 620,
    bar = b.spb * 4,
    chunk = narrow ? bar / 2 : bar,
    nbars = Math.ceil(b.len / chunk),
    bars: N.Ev[][] = Array.from({ length: nbars }, () => []);
  const evOf = (e: EX.ExEvent, i: number): N.Ev => {
    const out: N.Ev = {
      h: e.n.filter(n => n.m != null).map(n => ({ p: N.spellIn((n.m as number) + shift, K) })),
      lab: labelOf(x, e)
    };
    const tab = e.n.filter(n => n.s != null && n.f != null).map((n): [number, number] => [n.s as number, n.f as number]);
    if (tab.length) out.tab = tab;
    if (i === evNow) out.c = 'hl';
    return out;
  };
  if (stemmed) {
    // sixteenths to a step, and to a line
    const u = 4 / b.spb,
      per = chunk * u,
      at = bars.map(() => 0);
    b.events.forEach((e, i) => {
      const t = e.t * u,
        k = Math.min(nbars - 1, Math.floor(t / per)),
        t0 = t - k * per,
        d = Math.max(1, Math.min(e.d * u, per - t0));
      bars[k].push(...rests(at[k], t0), { ...evOf(e, i), d: [1, 2, 4, 8, 16].includes(d) ? d : 1 });
      at[k] = t0 + ([1, 2, 4, 8, 16].includes(d) ? d : 1);
    });
    bars.forEach((evs, k) => evs.push(...rests(at[k], per)));
    return N.score({
      w,
      sp: 10,
      staff: N.staffKind(inst),
      key: own ? K : null,
      time: narrow ? null : [4, 4],
      bars,
      perLine: narrow || w < 980 ? 1 : 2,
      len: per,
      tab: x.env.open.length,
      oct8: inst === 'guitar',
      aria: x.def.name + ', as staff and tab'
    });
  }
  b.events.forEach((e, i) => bars[Math.min(nbars - 1, Math.floor(e.t / chunk))].push(evOf(e, i)));
  const full = bars.filter(evs => evs.length),
    most = Math.max(1, ...full.map(evs => evs.length));
  return N.score({
    w,
    sp: 10,
    staff: N.staffKind(inst),
    key: own ? K : null,
    time: null,
    bars: full,
    perLine: narrow || w < 980 || most > 12 ? 1 : 2,
    len: most,
    stemless: true,
    ...(inst === 'keys' ? {} : { tab: x.env.open.length, oct8: inst === 'guitar' }),
    aria: x.def.name + (inst === 'keys' ? ', on the staff' : ', as staff and tab')
  });
}
/** How a step is counted aloud. */
const countOf = (spb: number, k: number): string =>
  k % spb === 0 ? String((Math.floor(k / spb) % 4) + 1) : spb === 4 ? ['', 'e', '&', 'a'][k % 4] : spb === 2 ? '&' : ['', '&', 'a'][k % 3];
/** The drums' exercise as a sticking line, a bar to a line: the accents, R and L (small letters before one are its
 *  grace notes), the drum when it is not the snare, the feet, and the counting. */
export function gridOf(x: ExShown, step: number): ExGridLine[] {
  const b = x.built,
    bar = b.spb * 4,
    lines: ExGridLine[] = [],
    DRUM: Record<string, string> = { congah: 'H', congal: 'L', chh: 'hat' };
  for (let t0 = 0; t0 < b.len; t0 += bar) {
    const cols: ExGridLine['cols'] = [];
    for (let k = 0; k < bar; k++) {
      const e = b.events.find(q => q.t === t0 + k),
        hands = e ? e.n.filter(n => n.hand === 'R' || n.hand === 'L') : [],
        main = hands[0];
      cols.push({
        count: countOf(b.spb, k),
        beat: k % b.spb === 0,
        acc: !!main && !!main.acc,
        hand: hands.map(n => n.hand).join('+'),
        grace: main && main.grace ? Array(main.grace + 1).join(main.hand === 'R' ? 'l' : 'r') : '',
        // (the snare is not named when it is alone; two hands on two drums name both)
        drum: hands
          .map(n => DRUM[n.drum || ''] || (hands.length > 1 ? 'snare' : ''))
          .filter(Boolean)
          .join('+'),
        kick: !!e && e.n.some(n => n.drum === 'kick'),
        hat: !!e && e.n.some(n => n.hand === 'F' && n.drum === 'chh'),
        now: step === t0 + k
      });
    }
    lines.push({ n: bar, cols });
  }
  return lines;
}
const LEGEND: Record<string, string> = {
  H: 'H: hammer-on.',
  P: 'P: pull-off.',
  x: 'x: a dead note.',
  rake: 'r after a finger: the same finger again, raked across from the string above.'
};
/** The few words that explain the marks under the notes of this exercise. */
export function legendOf(x: ExShown): string {
  const out: string[] = [],
    notes = x.built.events.flatMap(e => e.n),
    inst = x.env.inst;
  if (inst === 'drums') {
    out.push('R and L are the hands; > is an accent.');
    if (notes.some(n => n.grace)) out.push('Small letters are grace notes, played softly just before the stroke.');
    if (notes.some(n => n.hand === 'F')) out.push('The feet have rows of their own.');
    return out.join(' ');
  }
  if (inst === 'keys') {
    out.push('The numbers are fingers: 1 is the thumb, 5 the little finger.');
    if (x.role === 'LR') out.push('Written right hand / left hand.');
    if (x.built.holds.length) out.push('The ringed keys are held down throughout and are not written on the staff.');
    return out.join(' ');
  }
  if (notes.some(n => n.fg)) out.push('Numbers under the notes are fretting fingers: 1 index, 2 middle, 3 ring, 4 little finger.');
  if (notes.some(n => n.rh && /[pima]/.test(n.rh)))
    out.push(inst === 'bass' ? 'i index, m middle.' : 'p thumb, i index, m middle, a ring finger.');
  if (notes.some(n => n.rh === EX.DOWN || n.rh === EX.UP)) out.push('↓ down stroke, ↑ up stroke.');
  ['H', 'P', 'x', 'rake'].forEach(t => {
    if (notes.some(n => n.tech === t)) out.push(LEGEND[t]);
  });
  if (x.built.holds.length) out.push('Ringed dots are fingers that stay down.');
  return out.join(' ');
}
/** A day as it is said: "today", or "22 Dec 2026". */
const sayDay = (day: string, today: string): string => {
  if (day === today) return 'today';
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] || ''} ${y}`;
};
/** What stands above and under the instrument: how to practise it and its variations above; the exercise written out,
 *  what the marks mean, the note kept about it and what is sounding below. w: the width the notation has; today: the day now. */
export function top(S: AppState, now: NowPlaying, w: number, today: string): ExTopProps {
  const x = shown(S),
    ev = eventNow(x, now),
    log = S.ex.log[x.key],
    up = upOf(S),
    playing = now.playing === 'ex' && !!now.ex,
    drums = x.env.inst === 'drums';
  let status = '';
  if (playing && now.ex)
    status =
      now.ex.step < 0
        ? `Count in: ${now.ex.count || 1}`
        : `${now.ex.bpm} bpm` +
          (S.ex.loop || up ? ` · time ${now.ex.rep + 1} through` : '') +
          (up && now.ex.bpm >= up.top ? ' · at the ceiling' : '');
  else if (up && up.top <= x.bpm) status = `The ceiling (${up.top} bpm) is not above the tempo, so it will not speed up: raise “Up to”.`;
  else if (up)
    status = `Starts at ${x.bpm} bpm and adds ${up.by} every ${up.every === 1 ? 'time' : up.every + ' times'} through, up to ${up.top}.`;
  return {
    active: true,
    how: x.def.how,
    care: x.def.care || '',
    vars: EX.varsOf(x.def, x.env).map(v => ({
      id: v.id,
      label: v.label,
      chips: v.items.length <= 7,
      value: v.id + '|' + x.c.v[v.id],
      options: v.items.map(([val, lab]): Opt => [v.id + '|' + val, lab]),
      items: v.items.map(([val, lab]) => ({ value: v.id + '|' + val, label: lab, on: x.c.v[v.id] === val }))
    })),
    grid: drums ? gridOf(x, playing && now.ex ? now.ex.step : -1) : null,
    rows: drums
      ? {
          drum: x.built.events.some(e => e.n.some(n => (n.hand === 'R' || n.hand === 'L') && n.drum !== 'snare')),
          kick: x.built.events.some(e => e.n.some(n => n.drum === 'kick')),
          hat: x.built.events.some(e => e.n.some(n => n.hand === 'F' && n.drum === 'chh'))
        }
      : { drum: false, kick: false, hat: false },
    score: scoreOf(x, ev, Math.max(240, w - 18)),
    rhythm: EX.rhythmText(x.built),
    legend: legendOf(x),
    status,
    done: {
      on: !!log && log.day === today,
      text: log
        ? [log.best ? `Best tempo marked: ${log.best} bpm` : '', log.day ? `last done ${sayDay(log.day, today)}` : '']
            .filter(Boolean)
            .join(' · ')
        : ''
    }
  };
}

/* ---------------- What the player sounds ---------------- */
/** The exercise as the player needs it: for each step the notes that start on it, and how it is to be played now. */
export function playOf(S: AppState): ExPlay {
  const x = shown(S),
    b = x.built,
    steps: ExSound[][] = Array.from({ length: b.len }, () => []),
    soft = b.events.some(e => e.n.some(n => n.acc));
  b.events.forEach(e =>
    e.n.forEach(n => {
      if (e.t >= b.len) return;
      if (n.drum)
        steps[e.t].push({
          drum: n.drum,
          vel: n.hand === 'F' ? 0.85 : n.acc ? 1 : soft ? 0.42 : 0.7,
          len: e.d,
          ...(n.grace ? { grace: n.grace } : {})
        });
      else if (n.m != null)
        steps[e.t].push({
          m: n.m,
          vel: n.tech === 'x' ? 0.4 : n.tech === 'H' || n.tech === 'P' ? 0.6 : 0.78,
          len: e.d,
          ...(n.tech === 'x' ? { dead: true } : {})
        });
    })
  );
  b.holds.forEach(h => {
    if (h.sound) steps[0].push({ m: h.m, vel: 0.45, len: b.len });
  });
  return {
    spb: b.spb,
    len: b.len,
    steps,
    part: x.env.inst,
    bpm: x.bpm,
    loop: S.ex.loop || S.ex.up,
    up: upOf(S)
  };
}
