/* The Notebook's lyric views (Page, Board, Path): what they share while the page is open. The song is plain data that
   the functions of songs.ts change; `ui.ver` goes up after every change, and everything drawn reads the song through
   the accessors below, so it is drawn again. What is open or selected just now is kept here too; none of it is saved. */
import type { Book, Song, Spot } from '../../songs';
import { songAt } from '../../songs';
import type { Dict } from '../../notebook';
import type { Sig } from '../../lyrics';
import type { NotebookState } from '../../state';

/** What the lyric views ask of the page. */
export interface LyHost {
  book(): Book;
  dict(): Dict | null;
  /** the Notebook's saved settings: the song on show, the view, what the lyric shows, the title bank */
  prefs(): NotebookState;
  /** the session's time signature, the names of its chords, and the saved progressions with theirs */
  sig(): Sig;
  chords(): string[];
  progs(): { name: string; chords: string[] }[];
  /** the songs changed: keep them and draw again */
  changed(): void;
  /** the settings changed: keep them and draw again */
  prefsChanged(): void;
  toast(msg: string): void;
}
let H: LyHost | null = null;
export const setHost = (h: LyHost): void => {
  H = h;
};
/** The word selected in the lyric: its line and where it stands. */
export interface Sel {
  id: string;
  si: number;
  li: number;
  from: number;
  to: number;
  caret: number;
}
export const ui = $state({
  ver: 0,
  /** the tab of the side panel, and whether it is open as a sheet on a phone */
  side: 'words',
  sheet: false,
  /** the word being looked at in the Words tab, its list, and the word tapped in a list */
  word: '',
  wordTab: 'rhymes',
  sense: 'sight',
  pick: '',
  sel: null as Sel | null,
  /** the line the caret should go to once it is drawn */
  focus: null as Spot | null,
  /** what is open: a section's menu, a section waiting to be removed, a line's versions, note or chord picker, the pop-overs */
  menu: '',
  confirm: '',
  alts: '',
  noteOf: '',
  chordOf: '',
  pop: '',
  /** the Board: the card opened and what it is compared with; the Polish step: the check on show */
  card: 0,
  compare: 'target',
  check: 'match'
});
/** Draw again (the page calls this whenever it draws the Notebook). */
export const bump = (): void => {
  ui.ver++;
};
const host = (): LyHost => {
  void ui.ver;
  return H as LyHost;
};
export const ready = (): boolean => !!H;
export const book = (): Book => host().book();
export const prefs = (): NotebookState => host().prefs();
export const song = (): Song => songAt(host().book(), host().prefs().cur);
export const dict = (): Dict | null => host().dict();
export const sig = (): Sig => host().sig();
/** The chords a line's chord can be picked from: those of the progression chosen for the song, or the session's. */
export const chordChoices = (): string[] => {
  const h = host(),
    p = h.progs().find(x => x.name === song().prog);
  return [...new Set(p ? p.chords : h.chords())];
};
export const progNames = (): string[] =>
  host()
    .progs()
    .map(p => p.name);
/** Change the song, then keep it. The change answers false (or null) when it did nothing; a caret place is gone to. */
export function edit(fn: () => unknown): boolean {
  const r = fn();
  if (r === false || r === null) return false;
  (H as LyHost).changed();
  // (the caret is placed once the changed lines are drawn)
  if (r && typeof r === 'object' && 'id' in r && 'at' in r) ui.focus = r as Spot;
  return true;
}
/** Change a saved setting of the Notebook, then keep it. */
export function setPref(fn: (p: NotebookState) => void): void {
  fn((H as LyHost).prefs());
  (H as LyHost).prefsChanged();
}
export const toast = (msg: string): void => (H as LyHost).toast(msg);
/** Open the side panel on a tab (as a sheet on a phone). */
export function openSide(tab: string): void {
  ui.side = tab;
  ui.sheet = true;
}
/** The section the writer is in: that of the selected line, or the Board's open card. */
export const hereSection = (): number => {
  const s = song(),
    i = ui.sel ? ui.sel.si : prefs().look === 'board' ? ui.card : 0;
  return Math.max(0, Math.min(s.sections.length - 1, i));
};
/** The line the selection is in, when it is still where it was. */
export const selLine = (): { si: number; li: number; t: string } | null => {
  const s = ui.sel,
    l = s ? song().sections[s.si]?.lines[s.li] : undefined;
  return s && l && l.id === s.id && !song().sections[s.si].rep ? { si: s.si, li: s.li, t: l.t } : null;
};
/** Add a title to the title bank (the newest first). */
export function addTitle(text: string): boolean {
  const t = text.trim().slice(0, 120),
    ts = prefs().titles;
  if (!t) return false;
  if (ts.some(x => x.t.toLowerCase() === t.toLowerCase())) {
    toast('That title is in the bank already');
    return false;
  }
  if (ts.length >= 300) {
    toast('The title bank is full: delete one first');
    return false;
  }
  setPref(p => p.titles.unshift({ t, star: false, note: '' }));
  return true;
}

/* ---- the object-writing timer of the Spark step: it keeps running while another step or view is on show ---- */
export const spark = $state({
  kind: 'place',
  prompt: '',
  object: '',
  mins: 10,
  left: 600,
  running: false,
  pad: '',
  picked: [] as string[]
});
let tick = 0;
export function timerStop(): void {
  clearInterval(tick);
  spark.running = false;
}
export function timerStart(): void {
  if (spark.left <= 0) spark.left = spark.mins * 60;
  timerStop();
  spark.running = true;
  tick = window.setInterval(() => {
    spark.left = Math.max(0, spark.left - 1);
    if (!spark.left) {
      timerStop();
      toast('Time: now harvest the phrases worth keeping');
    }
  }, 1000);
}
export function timerSet(mins: number): void {
  timerStop();
  spark.mins = mins;
  spark.left = mins * 60;
}
