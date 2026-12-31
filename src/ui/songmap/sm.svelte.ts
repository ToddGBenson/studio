/* The Song map's three views (Timeline, Chart, List): what they share while the page is open. The song is the same plain
   data the Notebook's lyric views work on; the functions of songmap.ts change it. `ui.ver` goes up after every change and
   `ui.tick` whenever the band moves on, and everything drawn reads the song and the playhead through the accessors
   below, so it is drawn again. What is selected or open just now is kept here too; none of it is saved. */
import type { Book, Song } from '../../songs';
import { songAt } from '../../songs';
import type { MapState, ProgItem } from '../../state';
import type { SongNow } from '../../play';
import * as SM from '../../songmap';

/** What the Song map asks of the page. */
export interface SmHost {
  book(): Book;
  /** the song on show (the Notebook shows the same one), and a way to show another */
  cur(): number;
  setCur(i: number): void;
  /** the Song map's saved choices */
  prefs(): MapState;
  /** the session: its key, tempo and progression */
  sess(): SM.Sess;
  /** the instrument on show, the saved progressions and the names of the drum grooves there are */
  inst(): string;
  progs(): { name: string; items: ProgItem[] }[];
  grooves(): string[];
  /** what the player has asked of the song that is playing, and where the band is in it (null: no song is playing) */
  steer(): SM.Steer;
  now(): SongNow | null;
  /** the songs changed: keep them and draw again; the choices changed: the same */
  changed(): void;
  prefsChanged(): void;
  toast(msg: string): void;
  /** play the song on show from a section (from the loop or the top when left out; again: stop), and stop it */
  play(from?: number): void;
  stop(): void;
  /** one of the app's own actions, then a redraw: sending a section to Rehearsal, opening the Notebook… */
  act(name: string, v?: string): void;
}
let H: SmHost | null = null;
export const setHost = (h: SmHost): void => {
  H = h;
};
export const ui = $state({
  ver: 0,
  tick: 0,
  /** the section selected, the chord selected in its panel (−1 none) */
  sel: 0,
  chord: -1,
  /** what is waiting for a yes or no: 'remove', 'tpl:<id>' */
  confirm: '',
  /** the Chart: the performance view is on, and the section being edited in place (−1 none) */
  perf: false,
  edit: -1,
  /** the List on a phone: the scene is open as a second screen */
  scene: false,
  /** the practise drill: how many times */
  times: 1
});
/** Draw again (the page calls this whenever it draws the Song map), and move the playhead (whenever the band moves on). */
export const bump = (): void => {
  ui.ver++;
};
export const tick = (): void => {
  ui.tick++;
};
const host = (): SmHost => {
  void ui.ver;
  return H as SmHost;
};
export const ready = (): boolean => !!H;
export const book = (): Book => host().book();
export const cur = (): number => host().cur();
export const song = (): Song => songAt(host().book(), host().cur());
/** The song on show as it stands now, to draw from: a copy made afresh after every change, so that everything drawn
 *  from it is seen to have changed. (Changes are made to the song itself: song().) */
let snap: { ver: number; real: Song; copy: Song } | null = null;
export const view = (): Song => {
  const real = song();
  if (!snap || snap.ver !== ui.ver || snap.real !== real) snap = { ver: ui.ver, real, copy: JSON.parse(JSON.stringify(real)) as Song };
  return snap.copy;
};
export const prefs = (): MapState => host().prefs();
/** The session as it is, and as the song on show sees it (its own key and tempo over the session's). */
export const rawSess = (): SM.Sess => host().sess();
export const sess = (): SM.Sess => SM.sessOf(song(), host().sess());
export const inst = (): string => host().inst();
export const progs = (): { name: string; items: ProgItem[] }[] => host().progs();
export const grooves = (): string[] => host().grooves();
export const names = (): string[] => SM.names(song());
/** The section selected, kept inside the song. */
export const sel = (): number => Math.max(0, Math.min(song().sections.length - 1, ui.sel));
/** Where the band is in the song on show: null when no song plays, or another song does. */
export const here = (): SongNow | null => {
  void ui.tick;
  void ui.ver;
  const n = (H as SmHost).now();
  // (a copy: the band keeps writing in its own, and what is drawn has to see each beat as new)
  return n && n.song === songAt((H as SmHost).book(), (H as SmHost).cur()) ? { ...n } : null;
};
/** Some song is playing (this one or another). */
export const playing = (): boolean => {
  void ui.tick;
  void ui.ver;
  return !!(H as SmHost).now();
};
export const steer = (): SM.Steer => {
  void ui.tick;
  void ui.ver;
  // (a copy to read; it is changed through setSteer)
  return JSON.parse(JSON.stringify((H as SmHost).steer())) as SM.Steer;
};
/** Change the song, then keep it. A change that answers false (or −1, or null) did nothing. */
export function edit(fn: () => unknown): boolean {
  const r = fn();
  if (r === false || r === null || r === -1) return false;
  (H as SmHost).changed();
  return true;
}
/** Change a saved choice of the Song map, then keep it. */
export function setPref(fn: (p: MapState) => void): void {
  fn((H as SmHost).prefs());
  (H as SmHost).prefsChanged();
}
/** Change what the player asks of the song that is playing (the band reads it at the next bar line). */
export function setSteer(fn: (s: SM.Steer) => void): void {
  fn((H as SmHost).steer());
  ui.tick++;
}
export const toast = (msg: string): void => (H as SmHost).toast(msg);
export const play = (from?: number): void => (H as SmHost).play(from);
export const stop = (): void => (H as SmHost).stop();
export const act = (name: string, v = ''): void => (H as SmHost).act(name, v);
export const setCur = (i: number): void => (H as SmHost).setCur(i);
/** Select a section (and nothing of the one before stays open). */
export function select(si: number): void {
  if (ui.sel !== si) ui.chord = -1;
  ui.sel = si;
  ui.confirm = '';
}
/** Ask for a section next: at once when nothing plays (the song starts there), otherwise as the player set "go next". */
export function goNext(si: number): void {
  const s = song(),
    sec = s.sections[si];
  if (!sec) return;
  if (!here()) {
    play(si);
    return;
  }
  setSteer(st => {
    st.next = st.next && st.next.id === sec.id ? null : { id: sec.id, when: prefs().when };
  });
}
/** Where the band is, in words: "Chorus 2, bar 6 of 8", and what comes next. */
export function whereText(): { phase: string; name: string; bar: number; of: number; time: string; next: string } | null {
  const n = here();
  if (!n) return null;
  const s = song(),
    nm = SM.names(s),
    sec = s.sections[n.si],
    nx = SM.nextSection(s, n, steer());
  return {
    phase: n.phase,
    name: nm[n.si] || '',
    bar: n.bar + 1,
    of: sec ? sec.map.bars : 1,
    time: sec && sec.map.times > 1 ? `time ${n.rep + 1} of ${sec.map.times}` : n.pass > 0 ? `round ${n.pass + 1}` : '',
    next: nx < 0 ? 'the end' : nx === n.si ? nm[nx] + ' again' : nm[nx]
  };
}
/** Copy text to the clipboard (through a text box where the page may not use the clipboard directly). */
export async function copyText(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    document.execCommand('copy');
    t.remove();
  }
  toast(done);
}
