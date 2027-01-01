/* Studio — the lower panels: everything the Chords, Scales, Arpeggios, Progression and Drums panels, the voicing
   pop-up and the drum step grid show, worked out as plain data from the settings, the saved items and what has been
   typed into the panel's boxes. The page hands each result to its component.
   No DOM, no audio. Exposed to the rest of the app as window.ST.panels (see expose.ts). */
import { T, type Interval, type KeyVoicing, type Voicing } from './theory';
import { SOUNDS, type Part } from './audio';
import { diagram, miniKeys } from './draw/geometry';
import {
  KIT,
  PERC,
  GROOVES,
  PRESETS,
  CATS,
  KEYMODES,
  MAJORLIKE,
  BASSLINES,
  LEADS,
  PLAYS,
  playsOf,
  LPATS,
  LRATES,
  COMPS,
  PSECTIONS,
  BUSES,
  DTABS,
  SYSTEMS,
  type Groove,
  type Preset
} from './data';
import type { AppState, Channel, ProgItem, ProgState } from './state';
import type {
  ArpsPanelProps,
  BuildProps,
  ChipItem,
  ChordsPanelProps,
  DrumsPanelProps,
  IdeasProps,
  KeyChord,
  LibraryProps,
  MixBody,
  MixProps,
  MixStrip,
  Opt,
  OptGroup,
  ProgPanelProps,
  MineProps,
  QualityGroup,
  RhythmGridProps,
  SavedProgsProps,
  ScalesPanelProps,
  SoundProps,
  StepGridProps,
  Suggestion,
  TimelineProps,
  VoicePopProps,
  VoicingCard,
  ChordPopProps,
  RepertoireProps,
  RigPageProps
} from './ui/types';
import * as R from './rhythm';
import * as JB from './jambook';
import * as PG from './prog';
import * as SH from './shapes';
import * as SHT from './sheet';
import * as STG from './stage';

/* ---------------- Types ---------------- */
/** An arpeggio the player made: its intervals include the root. */
export interface OwnArp {
  id: string;
  name: string;
  iv: Interval[];
}
/** A saved progression. */
export interface SavedProg {
  name: string;
  key: string;
  mode: string;
  items: ProgItem[];
}
/** A saved sound for one part. */
export interface UserSound {
  name: string;
  part: string;
}
/** The arpeggio being built or edited (its intervals leave out the root). */
export interface Builder {
  name: string;
  iv: Interval[];
  prevArp: string;
  editId?: string;
}
/** What the panels need beyond the settings: the saved items, and what is typed or chosen in the panels themselves. */
export interface PanelCtx {
  shapes: SH.SavedShape[];
  arps: OwnArp[];
  progs: SavedProg[];
  grooves: Groove[];
  sounds: UserSound[];
  builder: Builder | null;
  /** the written arpeggios */
  sheets?: SHT.Sheet[];
  /** whether a progression edit can be undone */
  canUndo: boolean;
  /** the voicing pop-up's own filters */
  pvReg: string;
  pvInv: boolean;
  /** the library search box, and the four name boxes */
  libQuery: string;
  progName: string;
  grooveName: string;
  soundName: string;
  shapeName: string;
}

/* ---------------- Shared helpers ---------------- */
/** The section showing on a page: a list holding one tab. Fills it in, and trims an older save that had several. */
export function dSel(S: AppState, view: string): string[] {
  S.dsel = S.dsel || {};
  if (!Array.isArray(S.dsel[view])) S.dsel[view] = S.dtab && S.dtab[view] ? [S.dtab[view]] : [(DTABS[view] || [[null]])[0][0] as string]; // older saves: one tab
  const a = S.dsel[view],
    tabs = DTABS[view] || [];
  const ok = a.find(id => tabs.some(t => t[0] === id)); // older saves: several sections, none, or a tab that has gone
  if (a.length !== 1 || a[0] !== ok) a.splice(0, a.length, ok || ((tabs[0] || [null])[0] as string));
  return a;
}
/** How a degree is spelled in a key mode ("b3"). */
export const ivForMode = (semi: number, mode: string): Interval => PG.ivFor(mode, semi);
/** "major", "natural minor" … */
export const modeName = (m: string): string => (KEYMODES.find(k => k[0] === m) || KEYMODES[0])[1].toLowerCase();
/** A chord's custom rhythm for a part, fitted to the chord's length. */
export const rhythmOf = (it: ProgItem, part: string): R.StepValue[] => R.fitPattern(it.rh && it.rh[part], it.b);
const first = (l: string): string => l.split(' · ')[0];
const openStrings = (S: AppState): string[] => SH.tuningOf(S).notes.map(n => T.pretty(n.replace(/-?\d/, '')));
const fretText = (v: Voicing): string => v.frets.map(f => (f < 0 ? 'x' : f)).join(v.frets.some(f => f > 9) ? '-' : '');
/** The labels and colours of a chord diagram's dots, by the label choice. */
function diagramMarks(S: AppState, v: Voicing, ctx: STG.NoteCtx): { labs: string[]; ks: string[] } {
  const t = SH.tuningOf(S),
    at = (s: number, f: number) => ctx.get((t.midi[s] + f) % 12) as STG.NoteInfo;
  return {
    labs: v.frets.map((f, s) =>
      f < 0 ? '' : S.lab === 'note' ? T.pretty(at(s, f).n) : S.lab === 'fing' ? String(v.fingers[s] || '') : T.prettyIv(at(s, f).iv)
    ),
    ks: v.frets.map((f, s) => (f < 0 ? '' : at(s, f).k))
  };
}
const keysMini = (v: KeyVoicing): string => miniKeys(v.notes.map(n => ({ m: n.m, k: T.kOf(n.iv) })));

/** Chord / arpeggio types grouped by family, as chip data. */
export function qualityGroups(S: AppState, cur: string, own: OwnArp[] | null): QualityGroup[] {
  const groups: Record<string, typeof T.CHORDS> = {};
  T.CHORDS.forEach(c => (groups[c.g] = groups[c.g] || []).push(c));
  if (own) own.forEach(x => (groups['Your arpeggios'] = groups['Your arpeggios'] || []).push(T.CH[x.id]));
  return Object.entries(groups).map(([label, cs]) => ({
    label,
    items: cs.map(c => ({
      value: c.id,
      label: c.g === 'Your arpeggios' ? c.name : T.pretty(S.root) + c.sym,
      on: cur === c.id,
      title: c.name
    }))
  }));
}

/* ---------------- Chords ---------------- */
/** Everything the Chords page's panel shows. */
export function chords(S: AppState): ChordsPanelProps {
  const list = STG.chordList(S),
    ch = T.CH[S.chord],
    ctx = STG.ctxMap(S.root, ch.iv),
    t = SH.tuningOf(S),
    fretted = S.inst !== 'keys';
  const o: ChordsPanelProps = {
    active: true,
    shown: dSel(S, 'chords').slice(),
    groups: qualityGroups(S, S.chord, null),
    fretted,
    regions: [],
    sets: [],
    inv: !!S.inv,
    open: !!S.open,
    ghost: !!S.ghost,
    tuningName: t.name,
    cards: [],
    chordName: T.chordName(S.root, S.chord),
    fits: T.fitScales(S.chord).map(x => ({ value: x.id, label: T.pretty(S.root) + ' ' + x.name, on: false }))
  };
  if (fretted) {
    o.regions = STG.REG.map(([v, l]) => ({ value: v, label: l, on: S.reg === v }));
    o.sets = [{ value: 'all', label: 'Any', on: S.sset === 'all' }].concat(
      STG.stringSets(S).map(x => ({ value: x.id, label: x.lab, on: S.sset === x.id }))
    );
    const names = openStrings(S);
    o.cards = (list as Voicing[]).map((v, i) => {
      const { labs, ks } = diagramMarks(S, v, ctx);
      const slash = v.bass !== T.pc(S.root) ? ' /' + T.pretty((ctx.get(v.bass) as STG.NoteInfo).n) : '';
      return {
        value: String(i),
        on: i === S.vsel,
        aria: 'Voicing ' + (i + 1),
        html: diagram(v, labs, ks, names),
        label: (v.pos === 0 ? 'Open' : 'Fret ' + v.pos) + slash,
        small: fretText(v)
      };
    });
  } else {
    const kl = list as KeyVoicing[],
      cur = (kl.find(x => x.id === S.kv) || kl[0] || ({} as Partial<KeyVoicing>)).id;
    o.cards = kl.map(v => ({
      value: v.id,
      on: v.id === cur,
      html: keysMini(v),
      label: v.name,
      small: v.notes.map(n => T.pretty(T.spell(S.root, n.iv))).join(' ')
    }));
  }
  return o;
}

/* ---------------- Scales ---------------- */
/** Everything the Scales page's panel shows. */
export function scales(S: AppState, C: PanelCtx): ScalesPanelProps {
  const sc = T.SC[S.scale],
    groups: Record<string, Opt[]> = {},
    fretted = S.inst !== 'keys',
    guitar = S.inst === 'guitar';
  T.SCALES.forEach(x => (groups[x.g] = groups[x.g] || []).push([x.id, x.name]));
  const o: ScalesPanelProps = {
    active: true,
    shown: dSel(S, 'scales').slice(),
    rootName: T.pretty(S.root),
    scaleName: sc.name,
    scale: S.scale,
    fretted,
    guitar,
    scaleGroups: Object.entries(groups).map(([label, items]): OptGroup => ({ label, items })),
    modes: T.MODES.map(m => ({
      value: m.id,
      label: m.name
        .replace(/ \(.*\)/, '')
        .replace('Natural minor', 'Aeolian')
        .replace('Major', 'Ionian'),
      on: S.scale === m.id
    })),
    systems: [],
    overlay: null,
    systemNote: '',
    positionKind: '',
    positions: [],
    range: null,
    saved: SH.shapeList(S, 'scale', C.shapes, C.shapeName),
    relatives: [],
    triads: [],
    sevenths: [],
    formula: []
  };
  if (fretted) {
    const pl = SH.scaleCells(S).pl || SH.scalePosList(S),
      ps = pl.map(p => p.cells),
      sys = SH.scaleSys(S),
      std = SH.tuningOf(S).id === 'std';
    o.positionKind =
      sys === 'caged'
        ? 'CAGED shapes' + (sc.semis.includes(3) && !sc.semis.includes(4) ? ' (minor forms)' : '')
        : sys === 'segovia'
          ? 'Segovia fingerings'
          : sc.parent
            ? 'pentatonic box'
            : sc.iv.length >= 6
              ? '3 notes per string'
              : '2 notes per string';
    o.systems = SYSTEMS.map(([v, l, d]) => ({ value: v, label: l, title: d, on: sys === v, disabled: v === 'caged' && !std }));
    o.overlay = sys !== 'nps' ? !!S.sov : null;
    o.systemNote =
      (SYSTEMS.find(x => x[0] === sys) || SYSTEMS[0])[2] +
      '.' +
      (sys === 'caged'
        ? ' Pick Whole neck to see all five boxes laid over the scale; pick a shape to see its chord form glow inside it.'
        : sys === 'segovia'
          ? ' The line shows the path up the strings, where to shift.' +
            (ps.length ? '' : ' None fits this root on ' + S.frets + ' frets — try more frets.')
          : '') +
      (!std ? ' CAGED needs standard tuning.' : '');
    o.positions = ([{ value: 'all', label: 'Whole neck', on: S.spos === 'all' }] as ChipItem[]).concat(
      ps.map((c, i) => {
        const fr = c.map(x => x[1]);
        return {
          value: String(i),
          label: pl[i].short ? (pl[i].short as string) : String(i + 1),
          small: `fr ${Math.min(...fr)}–${Math.max(...fr)}`,
          on: S.spos === String(i),
          title: pl[i].name || undefined
        };
      }),
      [{ value: 'range', label: 'Fret range', on: S.spos === 'range' }]
    );
    if (S.spos === 'range') o.range = { start: S.rstart, width: S.rwidth, maxStart: S.frets - 3 };
  }
  // the modes that share these notes
  if (sc.mode !== undefined) {
    const mp = T.modeParent(S.root, S.scale),
      parent = mp ? mp.parent : S.root;
    o.relatives = T.MODES.map(m => {
      const r = T.spell(parent, T.SC.ionian.iv[m.mode as number]);
      return { value: r + '|' + m.id, label: T.pretty(r) + ' ' + m.name.replace(/ \(.*\)/, ''), on: m.id === S.scale };
    });
  }
  const dchips = (ds: { iv: Interval; q: string }[]) =>
    ds.map(d => {
      const r = T.spell(S.root, d.iv);
      return { value: r + '|' + d.q, numeral: T.numeral(d.iv, d.q), name: T.chordName(r, d.q) };
    });
  o.triads = dchips(T.diatonic(S.scale, false));
  o.sevenths = dchips(T.diatonic(S.scale, true));
  const steps = sc.semis
    .map((x, i) => (sc.semis[(i + 1) % sc.semis.length] - x + 12) % 12 || 12)
    .map(x => (x === 1 ? 'H' : x === 2 ? 'W' : x === 3 ? 'W+H' : x + 'st'));
  o.formula = sc.iv.map((iv, i) => ({ k: T.kOf(iv), iv: T.prettyIv(iv), step: i < steps.length ? steps[i] : '' }));
  return o;
}

/** A scale's formula: each degree with the step up to the next (W, H, W+H). */
export function scaleFormula(S: AppState): { k: string; iv: string; step: string }[] {
  const sc = T.SC[S.scale];
  const steps = sc.semis
    .map((x, i) => (sc.semis[(i + 1) % sc.semis.length] - x + 12) % 12 || 12)
    .map(x => (x === 1 ? 'H' : x === 2 ? 'W' : x === 3 ? 'W+H' : x + 'st'));
  return sc.iv.map((iv, i) => ({ k: T.kOf(iv), iv: T.prettyIv(iv), step: i < steps.length ? steps[i] : '' }));
}

/* ---------------- Arpeggios ---------------- */
/** The intervals offered when building an arpeggio. */
export const IVS: Interval[] = [
  'b2',
  '2',
  'b3',
  '3',
  '4',
  '#4',
  'b5',
  '5',
  '#5',
  '6',
  'bb7',
  'b7',
  '7',
  'b9',
  '9',
  '#9',
  '11',
  '#11',
  'b13',
  '13'
];
/** Everything the Arpeggios page's panel shows. */
export function arps(S: AppState, C: PanelCtx): ArpsPanelProps {
  const fretted = S.inst !== 'keys',
    b = C.builder;
  const o: ArpsPanelProps = {
    active: true,
    shown: dSel(S, 'arpeggios').slice(),
    groups: qualityGroups(S, S.arp, C.arps),
    fretted,
    positions: [],
    widths: [],
    builder: null,
    own: C.arps.map(a => ({ id: a.id, name: a.name, ivs: a.iv.map(T.prettyIv).join(' ') })),
    saved: SH.shapeList(S, 'arp', C.shapes, C.shapeName)
  };
  if (fretted) {
    o.positions = ([{ value: 'all', label: 'Whole neck', on: S.apos === 'all' }] as ChipItem[]).concat(
      SH.arpCells(S).ws.map((c, i) => {
        const fr = c.map(x => x[1]);
        return { value: String(i), label: String(i + 1), small: `fr ${Math.min(...fr)}–${Math.max(...fr)}`, on: S.apos === String(i) };
      })
    );
    o.widths = [3, 4, 5, 6].map(w => ({ value: String(w), label: w + 1 + ' frets', on: +S.aw === w }));
  }
  if (b) {
    const same = b.iv.length > 1 ? T.identify(['1'].concat(b.iv).map(T.semi)) : null;
    o.builder = {
      editing: !!b.editId,
      name: b.name,
      canSave: b.iv.length >= 2,
      ivs: IVS.map(iv => ({ value: iv, label: T.prettyIv(iv), on: b.iv.includes(iv) })),
      note: b.iv.length
        ? `Notes on ${T.pretty(S.root)}: ${['1']
            .concat(b.iv)
            .map(iv => T.pretty(T.spell(S.root, iv)))
            .join(' · ')}${same ? ` — same notes as ${T.chordName(S.root, same.id)}` : ''}`
        : 'Choose at least two intervals.'
    };
  }
  return o;
}

/* ---------------- The voicing pop-up ---------------- */
/** The pop-up that swaps the selected chord's shape; closed on the keyboard or with no chord selected. */
export function voicePop(S: AppState, C: PanelCtx): VoicePopProps | { open: false } {
  const P = S.prog,
    i = P.sel,
    it = P.items[i];
  if (!it || S.inst === 'keys') return { open: false };
  const c = STG.progCtx(S),
    r = PG.chordRoot(P.key, it),
    pc = T.pc(r),
    ctx = STG.ctxMap(r, T.CH[it.q].iv),
    t = c.tuning,
    vk = PG.vKey(c);
  const cur = PG.progVoicings(c)[i] as Voicing | null | undefined,
    own = !!(it.vo && it.vo[vk]);
  const list = PG.guitarVoicings(c, pc, it.q, { inv: C.pvInv, open: true, mask: null }).filter(v => STG.inReg(v, C.pvReg));
  const curF = cur ? cur.frets.join(',') : '',
    names = openStrings(S);
  const card = (v: Voicing): VoicingCard => {
    const { labs, ks } = diagramMarks(S, v, ctx),
      fs = v.frets.join(',');
    const slash = v.bass !== pc ? ' /' + T.pretty((ctx.get(v.bass) as STG.NoteInfo).n) : '',
      where = v.pos === 0 ? 'Open' : 'Fret ' + v.pos;
    return {
      value: fs,
      on: fs === curF,
      aria: where + ' voicing',
      html: diagram(v, labs, ks, names),
      label: where + slash,
      small: fretText(v)
    };
  };
  const seen = new Set<string>();
  return {
    open: true,
    chordName: T.chordName(r, it.q),
    where: `chord ${i + 1} of ${P.items.length} · ${t.name} ${S.inst}`,
    own,
    anyOwn: P.items.some(x => !!(x.vo && x.vo[vk])),
    canUndo: C.canUndo,
    regions: STG.REG.map(([v, l]) => ({ value: v, label: l, on: C.pvReg === v })),
    inv: !!C.pvInv,
    cards: list.map(card).filter(x => !seen.has(x.value) && !!seen.add(x.value)),
    foot: S.view !== 'progressions'
  };
}

/* ---------------- Progression ---------------- */
/** "Your progression": a card per chord with its little diagram. */
export function timeline(S: AppState, C: PanelCtx): TimelineProps {
  const P = S.prog;
  // each card has one diagram: the chord as the instrument on show plays it
  const c = STG.progCtx(S),
    pv = PG.progVoicings(c),
    bars = P.items.reduce((a, b) => a + b.b, 0) / 4,
    vk = PG.vKey(c);
  const names = S.inst === 'keys' ? undefined : openStrings(S);
  return {
    sel: P.sel,
    canUndo: C.canUndo,
    inst: S.inst,
    summary: `${P.items.length} chord${P.items.length === 1 ? '' : 's'} · ${bars} bar${bars === 1 ? '' : 's'} in ${T.pretty(P.key)} ${modeName(P.mode)}${P.from ? ` · from “${P.from}”` : ''}`,
    cards: P.items.map((it, i) => {
      const r = PG.chordRoot(P.key, it),
        v = pv[i];
      let mini = '',
        where = '',
        frets = '';
      if (v && it.b >= 4) {
        if (S.inst === 'keys') mini = keysMini(v as KeyVoicing);
        else {
          // the same diagram as a voicing card: string names, position and fret numbers
          const fv = v as Voicing,
            { labs, ks } = diagramMarks(S, fv, STG.ctxMap(r, T.CH[it.q].iv));
          mini = diagram(fv, labs, ks, names);
          where = fv.pos === 0 ? 'Open' : 'Fret ' + fv.pos;
          frets = fretText(fv);
        }
      }
      return {
        name: T.chordName(r, it.q),
        numeral: T.numeral(it.iv, it.q),
        beats: it.b,
        own: !!(it.vo && it.vo[vk]) && S.inst !== 'keys',
        mini,
        where,
        frets
      };
    })
  };
}

/** The custom chord rhythm: one box per 16th note, a block per chord, for the whole progression. */
export function rhythmGrid(S: AppState, part: string): RhythmGridProps {
  const P = S.prog;
  return {
    x: part[0],
    title: part === 'keys' ? 'Keys' : 'Guitar',
    grid: R.GRID,
    blocks: P.items.map((it, ci) => ({
      numeral: T.numeral(it.iv, it.q),
      name: T.chordName(PG.chordRoot(P.key, it), it.q),
      on: ci === P.sel,
      pat: rhythmOf(it, part).slice()
    })),
    fills: COMPS.filter(c => c[0] !== 'custom').map(([v, l]) => ({
      value: v,
      label: first(l),
      on: false,
      title: `Write out ${l} on the grid, to edit`
    }))
  };
}

const SND_CTL: Record<string, [string, string, string]> = {
  tone: ['Tone', 'Dark', 'Bright'],
  sustain: ['Sustain', 'Short', 'Long'],
  attack: ['Attack', 'Soft', 'Hard'],
  drive: ['Drive', 'Clean', 'Dirty'],
  chorus: ['Chorus', 'Dry', 'Wide'],
  reverb: ['Reverb', 'Dry', 'Big room'],
  delay: ['Delay', 'None', 'Echoes']
};
/** A part's sound: its presets, the player's saved sounds for it, and the shaping sliders. */
export function sound(S: AppState, C: PanelCtx, part: Part): SoundProps {
  const s = S.sound[part],
    drums = part === 'drums';
  const ks = drums ? ['tone', 'sustain', 'drive', 'reverb', 'delay'] : ['tone', 'sustain', 'attack', 'drive', 'chorus', 'reverb', 'delay'];
  const lab = (k: string): [string, string, string] =>
    drums && k === 'tone'
      ? ['Tune', 'Low', 'High']
      : drums && k === 'sustain'
        ? ['Decay', 'Tight', 'Ringing']
        : part === 'keys' && k === 'attack'
          ? ['Attack', 'Swell', 'Fast']
          : SND_CTL[k];
  const cur = SOUNDS[part].find(p => p[0] === s.preset) || SOUNDS[part][0];
  return {
    part,
    name: C.soundName,
    presets: SOUNDS[part].map(([id, l, d]) => ({ value: part + '|' + id, label: l, on: s.preset === id, title: d })),
    mine: C.sounds.map((u, i) => ({ i: String(i), name: u.name, part: u.part })).filter(x => x.part === part),
    note: `${cur[2]}. Shape it below; the sound is used everywhere in Studio.`,
    ctls: ks.map(k => {
      const [l, lo, hi] = lab(k);
      return { k, label: l, lo, hi, value: Math.round((s as unknown as Record<string, number>)[k]) };
    })
  };
}

/** The mixer: a strip per part, what the chosen part plays, and its sound. */
export function mix(S: AppState, C: PanelCtx): MixProps {
  const P = S.prog,
    M = P.mix,
    tab = P.mtab;
  const chan = (b: string) => (M as unknown as Record<string, Channel>)[b],
    anySolo = BUSES.some(([b]) => chan(b).s);
  const partSub = (k: 'guitar' | 'keys') => {
    const c = P.parts[k];
    return c.role === 'off'
      ? 'sitting out'
      : c.role === 'run'
        ? (LEADS.find(l => l[0] === c.lead) || LEADS[0])[1]
        : first((COMPS.find(x => x[0] === c.comp) || COMPS[0])[1]);
  };
  const bassLine = (BASSLINES.find(b => b[0] === P.bass) || ['', 'Off'])[1];
  const subs: Record<string, string> = { guitar: partSub('guitar'), keys: partSub('keys'), bass: first(bassLine), drums: S.groove.name };
  const strip = (b: string, l: string): MixStrip => {
    const ch = b === 'master' ? null : chan(b),
      v = ch ? ch.v : M.master;
    return {
      bus: b,
      label: l,
      value: Math.round(v * 100),
      master: !ch,
      silent: !!(ch && (ch.m || (anySolo && !ch.s))),
      sel: b === tab,
      mute: !!(ch && ch.m),
      solo: !!(ch && ch.s),
      sub: ch ? subs[b] || '' : 'all parts'
    };
  };
  let body: MixBody;
  if (tab === 'guitar' || tab === 'keys') {
    const c = P.parts[tab],
      nm = tab === 'keys' ? 'keys' : 'guitar',
      lead = (LEADS.find(l => l[0] === c.lead) || LEADS[0])[1];
    body = {
      kind: 'part',
      x: tab[0],
      role: c.role,
      plays: PLAYS.map(([v, l]) => ({ value: v, label: l, on: playsOf(c) === v })),
      comps: COMPS.map(([v, l]) => ({ value: v, label: first(l), on: c.comp === v, title: l })),
      compNote: `${tab === 'keys' ? 'Keys comp the changes in a mid-register voicing' : 'Guitar strums the changes'}${S.inst === tab ? ', using the voice-led shapes shown on the ' + (tab === 'keys' ? 'keyboard' : 'neck') : ''}. ${c.comp === 'custom' ? 'Draw the rhythm on the grid below.' : 'Pick a rhythm to set the feel, or Custom to draw your own.'}`,
      leads:
        c.lead !== 'arp'
          ? [
              { value: 'scale', label: 'Each chord’s own scale', on: c.lead === 'scale' },
              { value: 'key', label: 'The key’s scale', on: c.lead === 'key' }
            ]
          : null,
      pats: LPATS.map(([v, l, ex]) => ({ value: v, label: l, small: ex, on: c.lpat === v, title: l + ' · ' + ex })),
      custom: c.lpat === 'custom' ? { value: c.lcustom || '', note: PG.customNote(c) } : null,
      rate: String(c.lrate),
      rates: LRATES as Opt[],
      runNote: [
        `${({ arp: 'Each chord’s arpeggio', scale: 'Each chord’s own scale (its mode in the key, or the best fit if it’s borrowed)', key: 'The key’s scale' } as Record<string, string>)[c.lead]} runs over every chord. Choose `,
        `Follow → ${lead}`,
        ` above the ${S.inst === 'keys' ? 'keyboard' : 'neck'} to watch it light up, or mute the ${nm} to play it yourself.`
      ],
      offNote: `The ${nm} is silent. Give it chords or a lead run to bring it back in.`
    };
  } else if (tab === 'bass') {
    body = {
      kind: 'bass',
      lines: BASSLINES.map(([v, l]) => ({ value: v, label: first(l), on: P.bass === v, title: l })),
      note: `${bassLine}. Every line follows the chord roots, so it changes with your progression and key.`,
      job: JB.lineJob(P.bass),
      cheat: JB.bassCheat()
    };
  } else {
    const gopts: Opt[] = GROOVES.map((g, i): Opt => ['g' + i, g.name]).concat(C.grooves.map((g, i): Opt => ['s' + i, g.name + ' (saved)']));
    const gcur = (gopts.find(o => o[1] === S.groove.name || o[1] === S.groove.name + ' (saved)') || ['cur'])[0];
    if (gcur === 'cur') gopts.unshift(['cur', S.groove.name + ' (edited)']);
    body = {
      kind: 'drums',
      groove: gcur,
      grooves: gopts,
      note: `${S.groove.steps === 12 ? 'A triplet-feel groove' : 'A ' + S.groove.steps + '-step groove'}; its tempo follows the progression. Build your own under Drums & percussion.`
    };
  }
  return {
    strips: BUSES.map(([b, l]) => strip(b, l)).concat([strip('master', 'Master')]),
    tabs: BUSES.map(([b, l]) => ({ bus: b, label: l, sub: subs[b], on: b === tab })),
    body,
    sound: sound(S, C, tab as Part),
    rhythm:
      (tab === 'guitar' || tab === 'keys') && P.parts[tab].role === 'chords' && P.parts[tab].comp === 'custom' ? rhythmGrid(S, tab) : null
  };
}

/** Ideas for the selected chord: what could come next, and what could stand in for it. Null when there is no chord. */
export function ideas(S: AppState): IdeasProps | null {
  const P = S.prog,
    cur = P.items[P.sel];
  if (!cur) return null;
  const sc = (
    o: { semi: number; iv: Interval; q: string; why: string; tag?: string; act?: string },
    action: string,
    verb?: string
  ): Suggestion => ({
    cls: o.tag || o.act || '',
    action,
    value: o.semi + '|' + o.q,
    numeral: T.numeral(o.iv, o.q),
    name: T.chordName(T.spell(P.key, o.iv), o.q),
    why: o.why,
    verb
  });
  return {
    name: T.chordName(PG.chordRoot(P.key, cur), cur.q),
    next: PG.suggestNext(P, cur).map(o => sc(o, 'pnext')),
    subs: PG.substitutes(P, cur).map(o => sc(o, o.act === 'before' ? 'pbefore' : 'psub', o.act === 'before' ? 'Insert before' : 'Replace'))
  };
}

/** "Build from the key": the key's own chords, borrowed chords and secondary dominants. */
export function build(S: AppState): BuildProps {
  const P = S.prog,
    d3 = PG.dia(P),
    maj = MAJORLIKE.includes(P.mode);
  const kd = (semi: number, q: string, why?: string): KeyChord => {
    const iv = PG.ivFor(P.mode, semi);
    return { value: semi + '|' + q, numeral: T.numeral(iv, q), name: T.chordName(T.spell(P.key, iv), q), title: why || T.CH[q].name };
  };
  const borrowed: [number, string][] = maj
    ? [
        [3, P.sev ? 'maj7' : 'maj'],
        [5, P.sev ? 'm7' : 'min'],
        [8, P.sev ? 'maj7' : 'maj'],
        [10, P.sev ? '7' : 'maj'],
        [0, P.sev ? 'm7' : 'min']
      ]
    : [
        [7, '7'],
        [5, P.sev ? '7' : 'maj'],
        [0, P.sev ? 'maj7' : 'maj'],
        [1, P.sev ? 'maj7' : 'maj']
      ];
  const secd = PG.tri(P)
    .filter((x, i) => i > 0 && x.q !== 'dim')
    .map((x): [number, string] => [(x.semi + 7) % 12, '7']);
  return {
    mode: P.mode,
    modes: KEYMODES.map((k): Opt => [k[0], k[1]]),
    sev: !!P.sev,
    inKey: d3.map(x => kd(x.semi, x.q)),
    borrowed: borrowed.map(([s, q]) => kd(s, q, 'Borrowed from the parallel key')),
    secondary: secd.map(([s, q]) => kd(s, q, 'Secondary dominant'))
  };
}

/** A library progression as roman numerals. */
export const libNumerals = (p: Preset): string[] => p.items.map(([s, q]) => T.numeral(ivForMode(s, p.mode), q));
/** The library progressions in the chosen category that match the search (by name, category, mode or numerals), with their place in the library. */
export function libMatches(P: ProgState, query: string): { p: Preset; i: number }[] {
  const q = query.trim().toLowerCase();
  return PRESETS.map((p, i) => ({ p, i })).filter(
    ({ p }) =>
      (P.libcat === 'All' || p.cat === P.libcat) &&
      (!q || (p.name + ' ' + p.cat + ' ' + modeName(p.mode) + ' ' + libNumerals(p).join(' ')).toLowerCase().includes(q))
  );
}
/** The progression library: categories with counts and the matching progressions, named in the current key. */
export function library(S: AppState, C: PanelCtx): LibraryProps {
  const P = S.prog,
    counts: Record<string, number> = {};
  PRESETS.forEach(p => (counts[p.cat] = (counts[p.cat] || 0) + 1));
  const seq = (arr: string[]) => arr.slice(0, 8).join(' · ') + (arr.length > 8 ? ' …' : '');
  return {
    count: PRESETS.length,
    keyName: T.pretty(P.key),
    query: C.libQuery,
    feel: !!P.feel,
    cats: ['All']
      .concat(CATS)
      .map(c => ({ value: c, label: c, small: String(c === 'All' ? PRESETS.length : counts[c] || 0), on: P.libcat === c })),
    cards: libMatches(P, C.libQuery).map(({ p, i }) => ({
      i: String(i),
      name: p.name,
      on: P.from === p.name,
      meta: `${p.cat} · ${modeName(p.mode)} · ${p.items.reduce((a, x) => a + x[2], 0) / 4} bars${p.feel.g ? ' · ' + p.feel.g.toLowerCase() : ''}`,
      nums: seq(libNumerals(p)),
      names: seq(p.items.map(([s, q]) => T.chordName(T.spell(P.key, ivForMode(s, p.mode)), q)))
    }))
  };
}

/** Everything the player has saved, for the Library: progressions, scale and arpeggio shapes, and grooves, narrowed by the search box. */
export function mine(S: AppState, C: PanelCtx): MineProps {
  const q = C.libQuery.trim().toLowerCase(),
    hit = (...t: string[]): boolean => !q || t.some(x => x.toLowerCase().includes(q));
  const shapes = SH.shapeList(S, 'scale', C.shapes, '').list;
  return {
    progs: savedProgs(C).list.filter(p => hit(p.name, p.meta)),
    shapes: shapes
      .filter(x => hit(x.name, x.title, x.kindLabel))
      .map(x => ({ id: x.id, name: x.name, meta: x.kindLabel + ' · ' + x.title })),
    grooves: C.grooves.map((g, i) => ({ i: String(i), name: g.name, meta: g.steps + ' steps' })).filter(g => hit(g.name)),
    total: C.progs.length + shapes.length + C.grooves.length
  };
}
/** The player's saved progressions. */
export const savedProgs = (C: PanelCtx): SavedProgsProps => ({
  name: C.progName,
  list: C.progs.map((p, i) => ({ i: String(i), name: p.name, meta: `${T.pretty(p.key)} ${modeName(p.mode)} · ${p.items.length} chords` }))
});

/** Everything the Progression page's panel shows. now: the chord sounding, or -1. */
export function prog(S: AppState, C: PanelCtx, now: number): ProgPanelProps {
  const P = S.prog;
  return {
    active: true,
    shown: PSECTIONS.map(x => x[0]).filter(id => P.psel.includes(id)),
    now,
    timeline: timeline(S, C),
    mix: mix(S, C),
    ideas: ideas(S),
    build: build(S),
    library: library(S, C),
    mine: mine(S, C),
    saved: savedProgs(C)
  };
}

/* ---------------- The chord pop-up, the Repertoire and the Rig pages ---------------- */
/** The pop-up under a chord of the session strip: its voicings, ideas for it, building from the key, and where to take it.
 *  tab: the one asked for; the one shown is the nearest that exists (no voicings on the keyboard; only Build with no chords). */
export function chordPop(S: AppState, C: PanelCtx, tab: string): ChordPopProps {
  const P = S.prog,
    it = P.items[P.sel],
    v = it ? voicePop(S, C) : { open: false },
    voice = v.open ? (v as VoicePopProps) : null;
  const all: Opt[] = [
    ['voicing', 'Voicing'],
    ['ideas', 'Ideas'],
    ['build', 'Build from the key'],
    ['scales', 'Scales & next steps']
  ];
  const ok = all.filter(([id]) => id === 'build' || (!!it && (id !== 'voicing' || !!voice)));
  const cur = ok.some(([id]) => id === tab) ? tab : ok[0][0],
    r = it ? PG.chordRoot(P.key, it) : '';
  return {
    open: true,
    tab: cur,
    tabs: ok.map(([id, l]) => ({ value: id, label: l, on: id === cur })),
    chordName: it ? T.chordName(r, it.q) : '',
    where: it ? `chord ${P.sel + 1} of ${P.items.length} in ${T.pretty(P.key)} ${modeName(P.mode)}` : 'no chords yet',
    canUndo: C.canUndo,
    voice,
    ideas: it ? ideas(S) : null,
    build: build(S),
    fits: it ? T.fitScales(it.q).map(x => ({ value: x.id, label: T.pretty(r) + ' ' + x.name, on: false })) : []
  };
}
/** Everything you have saved, and the name boxes for saving what you are on: progressions, scales, arpeggios, drum patterns. */
export function repertoire(S: AppState, C: PanelCtx): RepertoireProps {
  const sc = SH.shapeList(S, 'scale', C.shapes, C.shapeName),
    ar = SH.shapeList(S, 'arp', C.shapes, C.shapeName),
    kinds = new Map(C.shapes.map(x => [x.id, x.kind]));
  const pi = P_now(S);
  return {
    progs: savedProgs(C),
    progNow: pi,
    scale: { ...sc, list: sc.list.filter(x => kinds.get(x.id) !== 'arp') },
    arp: { ...ar, list: ar.list.filter(x => kinds.get(x.id) === 'arp') },
    scaleNow: T.pretty(S.root) + ' ' + T.SC[S.scale].name,
    arpNow: T.pretty(S.root) + ' ' + (T.CH[S.arp] || T.CH.m7).name,
    own: C.arps.map(a => ({ id: a.id, name: a.name, ivs: a.iv.map(T.prettyIv).join(' ') })),
    sheets: (C.sheets || []).map(x => ({ id: x.id, name: x.name, desc: SHT.describe(x) })),
    grooves: {
      name: C.grooveName,
      now: S.groove.name,
      list: C.grooves.map((x, i) => ({ i: String(i), name: x.name, meta: x.steps + ' steps' }))
    }
  };
}
const P_now = (S: AppState): string => {
  const P = S.prog;
  return P.items.length ? `${P.items.length} chords in ${T.pretty(P.key)} ${modeName(P.mode)}` : 'no chords yet';
};
/** One instrument's page: what it plays in the band, and its sound. (Its set-up comes from the rail's facts.) */
export function rigPage(S: AppState, C: PanelCtx): RigPageProps {
  const m = mix(S, C);
  return {
    label: ({ guitar: 'Guitar', bass: 'Bass', keys: 'Keys' } as Record<string, string>)[S.inst],
    body: m.body,
    sound: m.sound,
    rhythm: m.rhythm
  };
}

/* ---------------- Drums ---------------- */
/** The drum step grid above the panel; inactive away from the Drums page. */
export function stepGrid(S: AppState): StepGridProps | { active: false } {
  if (S.view !== 'rhythm') return { active: false };
  const g = S.groove,
    grp = (title: string, list: string[][]) => ({ title, rows: list.map(([id, l]) => ({ id, label: l, steps: g.tracks[id].slice() })) });
  return {
    active: true,
    group: g.steps === 12 ? 3 : 4,
    groups: [S.gkit !== 'perc' ? grp('Drum kit', KIT) : null, S.gkit !== 'kit' ? grp('Percussion', PERC) : null].filter(
      x => !!x
    ) as StepGridProps['groups'],
    cheat: JB.drumCheat()
  };
}
/** Everything the Drums page's panel shows. */
export function drums(S: AppState, C: PanelCtx): DrumsPanelProps {
  const g = S.groove,
    feels: QualityGroup[] = [];
  GROOVES.forEach((x, i) => {
    let f = feels.find(y => y.label === x.feel);
    if (!f) feels.push((f = { label: x.feel, items: [] }));
    f.items.push({ value: String(i), label: x.name, on: g.name === x.name });
  });
  return {
    active: true,
    shown: dSel(S, 'rhythm').slice(),
    feels,
    name: C.grooveName,
    show: [
      ['all', 'Kit + percussion'],
      ['kit', 'Drum kit'],
      ['perc', 'Percussion']
    ].map(([v, l]) => ({ value: v, label: l, on: S.gkit === v })),
    grid: [
      ['16', '16 steps · 4/4'],
      ['12', '12 steps · 12/8']
    ].map(([v, l]) => ({ value: v, label: l, on: String(g.steps) === v })),
    kits: SOUNDS.drums.map(([id, l, d]) => ({ value: id, label: l, on: S.sound.drums.preset === id, title: d })),
    saved: C.grooves.map((x, i) => ({ i: String(i), name: x.name, meta: x.steps + ' steps' }))
  };
}
