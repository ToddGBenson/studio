/* Mounts the interface components and lets the not-yet-converted app hand them their data.
   Each set…() redraws straight away, because the app measures the page right after drawing it.
   As pages are converted they will pass props to these components directly and this file shrinks. */
import { mount, flushSync } from 'svelte';
import type {
  PanelBarProps,
  SessionProps,
  RailProps,
  TransportProps,
  RootsProps,
  ScalesPanelProps,
  ArpsPanelProps,
  ChordsPanelProps,
  SavedShapesProps,
  ProgPanelProps,
  ChordPopProps,
  MidProps,
  HeadProps,
  StepGridProps,
  CheatProps,
  DrumsPanelProps,
  ImpTopProps,
  ShopTabsProps,
  ImpLegendProps,
  ImpRefProps,
  ReadTopProps,
  ReadUnderProps,
  KeyPopProps,
  WriteTopProps,
  NotebookProps,
  SheetBarProps,
  ExTopProps
} from './types';
import PanelBar from './PanelBar.svelte';
import Session from './Session.svelte';
import Rail from './Rail.svelte';
import Mid from './Mid.svelte';
import Transport from './Transport.svelte';
import Roots from './Roots.svelte';
import ScalesPanel from './ScalesPanel.svelte';
import ArpsPanel from './ArpsPanel.svelte';
import ChordsPanel from './ChordsPanel.svelte';
import ProgPanel from './ProgPanel.svelte';
import VoicePop from './VoicePop.svelte';
import Head from './Head.svelte';
import StepGrid from './StepGrid.svelte';
import DrumsPanel from './DrumsPanel.svelte';
import ImprovTop from './ImprovTop.svelte';
import ImprovLegend from './ImprovLegend.svelte';
import ImprovRef from './ImprovRef.svelte';
import ReadTop from './ReadTop.svelte';
import ReadUnder from './ReadUnder.svelte';
import KeyPop from './KeyPop.svelte';
import WriteTop from './WriteTop.svelte';
import ShopTabs from './ShopTabs.svelte';
import NotebookTop from './NotebookTop.svelte';
import SheetBar from './SheetBar.svelte';
import ExTop from './ExTop.svelte';
import SongMap from './songmap/SongMap.svelte';

const panel = $state<PanelBarProps>({ chips: [] });
const session = $state<SessionProps>({
  tool: '',
  chords: [],
  summary: '',
  scaleName: '',
  sel: 0,
  now: -1,
  playing: false,
  loop: true,
  page: false,
  follow: 'chords',
  followOpts: [],
  pop: -1,
  canVoice: true,
  keyOpen: false,
  keyName: ''
});
const rig = $state<RailProps>({
  lens: 'chords',
  saved: false,
  page: '',
  refOpen: true,
  repOpen: false,
  inst: 'guitar',
  open: false,
  tuningName: '',
  tuningId: '',
  tunings: [],
  frets: 17,
  lefty: false
});
const transport = $state<TransportProps>({ items: [] });
const roots = $state<RootsProps>({ show: false, label: 'Root', roots: [], selects: [], toggles: [], formula: [] });
const scales = $state<ScalesPanelProps>({
  active: false,
  shown: [],
  rootName: '',
  scaleName: '',
  scale: '',
  scaleGroups: [],
  modes: [],
  fretted: false,
  guitar: false,
  systems: [],
  overlay: null,
  systemNote: '',
  positionKind: '',
  positions: [],
  range: null,
  triads: [],
  sevenths: [],
  formula: [],
  relatives: [],
  saved: { kind: 'scale', savedAs: null, name: '', placeholder: '', canSave: true, list: [] }
});
const noSaved = (kind: 'scale' | 'arp'): SavedShapesProps => ({ kind, savedAs: null, name: '', placeholder: '', canSave: true, list: [] });
const arps = $state<ArpsPanelProps>({
  active: false,
  shown: [],
  groups: [],
  fretted: true,
  positions: [],
  widths: [],
  builder: null,
  own: [],
  saved: noSaved('arp')
});
const chords = $state<ChordsPanelProps>({
  active: false,
  shown: [],
  groups: [],
  fretted: true,
  regions: [],
  sets: [],
  inv: false,
  open: true,
  ghost: false,
  tuningName: '',
  cards: [],
  chordName: '',
  fits: []
});
const NO_CHEAT: CheatProps = { title: '', head: ['', '', ''], rows: [], habits: [], foot: '' };
const prog = $state<ProgPanelProps>({
  mine: { progs: [], shapes: [], grooves: [], total: 0 },
  active: false,
  shown: [],
  now: -1,
  timeline: { summary: '', canUndo: false, cards: [], sel: 0, inst: 'guitar' },
  mix: {
    strips: [],
    tabs: [],
    body: { kind: 'bass', lines: [], note: '', job: '', cheat: NO_CHEAT },
    sound: { part: 'bass', presets: [], mine: [], note: '', ctls: [], name: '' },
    rhythm: null
  },
  ideas: null,
  build: { mode: '', modes: [], sev: false, inKey: [], borrowed: [], secondary: [] },
  library: { count: 0, keyName: '', query: '', feel: false, cats: [], cards: [] },
  saved: { name: '', list: [] }
});
const vpop = $state<ChordPopProps>({
  open: false,
  tab: 'voicing',
  tabs: [],
  chordName: '',
  where: '',
  canUndo: false,
  voice: null,
  ideas: null,
  build: null,
  fits: []
});
const mid = $state<MidProps>({ page: '', rep: null, rig: null, setup: null, lib: null, mix: null, tempo: 100, back: '', helpAt: '' });
const head = $state<HeadProps>({ title: '', kind: '', sub: '', over: null, pills: [], minor: false });
const steps = $state<StepGridProps>({ active: false, group: 4, groups: [] });
const drums = $state<DrumsPanelProps>({
  active: false,
  shown: [],
  show: [],
  grid: [],
  kits: [],
  feels: [],
  name: '',
  saved: []
});
const impTop = $state<ImpTopProps>({
  active: false,
  keyName: '',
  bars: [],
  compact: false,
  cur: 0,
  playing: false,
  beat: -1,
  mark1: false,
  now: null,
  next: null,
  drill: { value: 'free', options: [], text: '', why: '' },
  jam: null
});
const shop = $state<ShopTabsProps>({ items: [] });
const impLegend = $state<ImpLegendProps>({ active: false, items: [], colour: '', lick: '', lickName: '', lickOver: '', parts: null });
const impRef = $state<ImpRefProps>({
  active: false,
  open: false,
  sheet: '',
  sheets: [],
  body: { title: '', intro: '', table: null, paras: [] }
});
const sheet = $state<{ p: SheetBarProps | null }>({ p: null });
const sheetUnder = $state<{ p: SheetBarProps | null; under: boolean }>({ p: null, under: true });
const readTop = $state<ReadTopProps>({ active: false, ctx: [], blocks: [], quiz: null });
const readUnder = $state<ReadUnderProps>({ active: false, lines: [] });
const keyPop = $state<KeyPopProps>({
  open: false,
  circle: null,
  name: '',
  text: '',
  note: '',
  show: 'chords',
  mode: 'major',
  modes: [],
  tempo: 100,
  sig: null
});
const writeTop = $state<WriteTopProps>({ active: false, pill: { kind: 'tip', text: '' }, ctx: [], blocks: [] });
const notebook = $state<NotebookProps>({
  active: false,
  tools: [],
  tool: 'rhyme',
  load: 'idle',
  songs: { value: '0', options: [] },
  songName: '',
  canDelete: false,
  rhyme: { word: '', known: false, asked: false, say: '', guess: '', lists: [], none: false, noPerfect: false, kept: [] },
  meter: { text: '', verses: [], unknown: [] },
  titles: { list: [], typed: '', shape: { value: '', options: [] }, shapeNote: '', ideas: [], phrases: [], rhymes: [] }
});
const noEx: ExTopProps = {
  active: false,
  how: [],
  care: '',
  vars: [],
  grid: null,
  rows: { drum: false, kick: false, hat: false },
  score: null,
  rhythm: '',
  legend: '',
  status: '',
  done: { on: false, text: '' }
};
const exTop = $state<{ p: ExTopProps }>({ p: noEx });
const exUnder = $state<{ p: ExTopProps; under: boolean }>({ p: noEx, under: true });
const songMap = $state({ active: false });
let mounted = false;

const need = (q: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(q);
  if (!el) throw new Error('Studio: missing page element ' + q);
  return el;
};

export const UI = {
  /** Put the components on the page. Called once by the app before its first draw. */
  mount(): void {
    if (mounted) return;
    mounted = true;
    mount(Rail, { target: need('#rail'), props: rig });
    mount(Mid, { target: need('#mid'), props: mid });
    mount(Session, { target: need('#session'), props: session });
    mount(PanelBar, { target: need('#drawer .drow'), props: panel });
    mount(Transport, { target: need('#transport'), props: transport });
    mount(Roots, { target: need('#roots'), props: roots });
    mount(ScalesPanel, { target: need('#under'), props: scales });
    mount(ArpsPanel, { target: need('#panel-sv'), props: arps });
    mount(ChordsPanel, { target: need('#under'), props: chords });
    mount(ProgPanel, { target: need('#under'), props: prog });
    mount(VoicePop, { target: need('#vpop'), props: vpop });
    mount(Head, { target: need('#head'), props: head });
    mount(StepGrid, { target: need('#seq'), props: steps });
    mount(DrumsPanel, { target: need('#panel-sv'), props: drums });
    mount(ShopTabs, { target: need('#shoptop'), props: shop });
    mount(ImprovTop, { target: need('#imptop'), props: impTop });
    mount(ImprovLegend, { target: need('#implegend'), props: impLegend });
    mount(ImprovRef, { target: need('#impref'), props: impRef });
    mount(ReadTop, { target: need('#readtop'), props: readTop });
    mount(ReadUnder, { target: need('#readunder'), props: readUnder });
    mount(KeyPop, { target: need('#kpop'), props: keyPop });
    mount(WriteTop, { target: need('#writetop'), props: writeTop });
    mount(NotebookTop, { target: need('#nbtop'), props: notebook });
    mount(SongMap, { target: need('#smtop'), props: songMap });
    mount(SheetBar, { target: need('#sheetbar'), props: sheet });
    mount(SheetBar, { target: need('#sheetunder'), props: sheetUnder });
    mount(ExTop, { target: need('#extop'), props: exTop });
    mount(ExTop, { target: need('#exunder'), props: exUnder });
    flushSync();
  },
  setPanel(p: PanelBarProps): void {
    Object.assign(panel, p);
    flushSync();
  },
  setSession(p: SessionProps): void {
    // (the mini-map of a playing song is left out when none plays, and must then be cleared)
    Object.assign(session, { song: null }, p);
    flushSync();
  },
  setRig(p: RailProps): void {
    Object.assign(rig, p);
    flushSync();
  },
  setTransport(p: TransportProps): void {
    Object.assign(transport, p);
    flushSync();
  },
  setRoots(p: RootsProps): void {
    // An optional part a page leaves out must be cleared, or the last page that set it leaves it showing.
    Object.assign(roots, { modes: undefined }, p);
    flushSync();
  },
  /** The Scales page's panel; pass null on every other page. */
  setScales(p: ScalesPanelProps | null): void {
    if (p) Object.assign(scales, p);
    else scales.active = false;
    flushSync();
  },
  /** The Arpeggios and Chords pages' panels; pass null on every other page. */
  setArps(p: ArpsPanelProps | null): void {
    if (p) Object.assign(arps, p);
    else arps.active = false;
    flushSync();
  },
  setChords(p: ChordsPanelProps | null): void {
    if (p) Object.assign(chords, p);
    else chords.active = false;
    flushSync();
  },
  /** The Progression page's chord cards, in the middle in place of the instrument; null when they are not shown.
   *  A part of it (say, just the library) can be passed on its own. */
  setProg(p: Partial<ProgPanelProps> | null): void {
    if (p) Object.assign(prog, p);
    else prog.active = false;
    flushSync();
  },
  /** The Drums page's panel (null on every other page) and its step grid. */
  setDrums(p: DrumsPanelProps | null): void {
    if (p) Object.assign(drums, p);
    else drums.active = false;
    flushSync();
  },
  setSteps(p: Partial<StepGridProps>): void {
    Object.assign(steps, p);
    flushSync();
  },
  /** The title above the instrument. */
  setHead(p: HeadProps): void {
    Object.assign(head, p);
    flushSync();
  },
  /** The voicing pop-up; { open: false } closes it. */
  setVpop(p: Partial<ChordPopProps>): void {
    Object.assign(vpop, p);
    flushSync();
  },
  /** The Repertoire or a Rig page in the middle; page '' puts the instrument back. */
  setMid(p: Partial<MidProps>): void {
    Object.assign(mid, { rep: null, rig: null, setup: null, lib: null, mix: null }, p);
    flushSync();
  },
  /** The Workshop's switch between its parts (null: not on show). */
  setShop(items: ShopTabsProps['items'] | null): void {
    shop.items = items || [];
  },
  /** The Improvise page: its lane and cards, the legend under the instrument and the reference panel; null on every other page. */
  setImp(p: { top: ImpTopProps; legend: ImpLegendProps; ref: ImpRefProps } | null): void {
    if (p) {
      Object.assign(impTop, p.top);
      Object.assign(impLegend, p.legend);
      Object.assign(impRef, p.ref);
    } else impTop.active = impLegend.active = impRef.active = false;
    flushSync();
  },
  /** A written arpeggio on show: its bar above the instrument and its notes under it; null otherwise. */
  setSheet(p: SheetBarProps | null): void {
    sheet.p = sheetUnder.p = p;
    flushSync();
  },
  /** The Exercises page: what stands above the instrument and under it; null on every other page. */
  setEx(p: ExTopProps | null): void {
    exTop.p = exUnder.p = p || noEx;
    flushSync();
  },
  /** The Reading page: what stands above the instrument and the line under it; null on every other page. */
  setRead(p: { top: ReadTopProps; under: ReadUnderProps } | null): void {
    if (p) {
      Object.assign(readTop, p.top);
      Object.assign(readUnder, p.under);
    } else readTop.active = readUnder.active = false;
    flushSync();
  },
  /** The Write page above the instrument; null on every other page. */
  setWrite(p: WriteTopProps | null): void {
    if (p) Object.assign(writeTop, p);
    else writeTop.active = false;
    flushSync();
  },
  /** The Songwriter's Notebook in the middle; null on every other page. */
  setNotebook(p: NotebookProps | null): void {
    if (p) Object.assign(notebook, p);
    else notebook.active = false;
    flushSync();
  },
  /** The Song map in the middle (it reads the song itself, through ui/songmap/sm.svelte.ts): on show or not. */
  setSongMap(on: boolean): void {
    songMap.active = on;
    flushSync();
  },
  /** The session key's pop-over; { open: false } closes it. */
  setKeyPop(p: Partial<KeyPopProps>): void {
    Object.assign(keyPop, p);
    flushSync();
  },
  /** The beat the band is on, for the lane's marker and the two cards, without a full redraw. */
  setImpBeat(ci: number, beat: number): void {
    if (!impTop.active || (impTop.cur === ci && impTop.beat === beat && impTop.playing)) return;
    impTop.cur = ci;
    impTop.beat = beat;
    impTop.playing = true;
    flushSync();
  },
  /** The chord sounding now (during playback), without a full redraw. */
  setNow(i: number): void {
    session.now = i;
    prog.now = i;
    flushSync();
  }
};
export type Ui = typeof UI;
