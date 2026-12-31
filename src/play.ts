/* Studio — playback: playing a progression with its backing, a drum groove on its own, and a scale or arpeggio run.
   A whole song from the Song map is played here too: the sequencer in songmap.ts says which bar comes next, and each
   bar is played with its section's chords, band and intensity.
   Decides which notes sound at which step and tells the page what is sounding, so it can light it up.
   Knows nothing about the page itself: the sound engine and the page are both handed in (see createPlayer).
   Exposed to the rest of the app as window.ST.play (see expose.ts). */
import { T, type Midi } from './theory';
import type { Audio, Part, PlayOptions } from './audio';
import { BUSES, TRACKS, PRESETS, SPEEDS, GROOVES, type Groove } from './data';
import { GRID } from './rhythm';
import type { AppState, ProgItem, ProgState } from './state';
import * as PG from './prog';
import * as JM from './jam';
import * as JP from './jamparts';
import { tempoAt } from './exercises';
import * as SM from './songmap';
import type { Song } from './songs';

/* ---------------- Types ---------------- */
export type Playing = 'prog' | 'groove' | 'run' | 'read' | 'alt' | 'ex' | 'song' | null;
/** A song from the Song map being played: the song, and where the band is in it. phase: counting in ('count'), in the
 *  form, or on its last chord ('end'). si, id: the section sounding; rep and bar: which time through it and which bar
 *  (from 0); n: the bar's place in the whole form; pass: how many times in a row the section had been played before;
 *  beat: the beat of the bar (from 0); ci: the chord of the section's progression sounding (−1 none); items, key, mode
 *  and tempo: that progression, and the key and tempo the song is played in. */
export interface SongNow {
  song: Song;
  phase: 'count' | 'form' | 'end';
  si: number;
  id: string;
  rep: number;
  bar: number;
  n: number;
  pass: number;
  tag: boolean;
  beat: number;
  ci: number;
  items: ProgItem[];
  key: string;
  mode: string;
  tempo: number;
}
/** One sound of an exercise: a pitch on the instrument or a drum, how loud, and how many steps long.
 *  grace: soft strokes just before it (a flam has one, a drag two); dead: a click with no ring. */
export interface ExSound {
  m?: Midi;
  drum?: string;
  vel: number;
  len: number;
  grace?: number;
  dead?: boolean;
}
/** An exercise to sound (the Exercises page): steps to a beat, its length in steps, the sounds that start on each
 *  step, the instrument, the tempo it starts at, whether it goes round, and the speed-up (null: none). */
export interface ExPlay {
  spb: number;
  len: number;
  steps: ExSound[][];
  part: Part;
  bpm: number;
  loop: boolean;
  up: { by: number; every: number; top: number } | null;
}
/** A line of notes to sound once (the Write page's motif): its length, and each note's start and length in beats. */
export interface AltLine {
  beats: number;
  notes: { at: number; len: number; ms: Midi[]; part: Part; vel: number }[];
}
/** A written rhythm example to sound: sixteenths in a bar; for each sixteenth 1 where a note starts (0 silence, 2 still sounding);
 *  the length in sixteenths of the note starting there; and the pitch to play it on. */
export interface ReadPattern {
  per: number;
  steps: number[];
  lens: number[];
  note: Midi;
}
/** One note of a scale or arpeggio run: its pitch and where it sits on the instrument ("string:fret" or "k:midi"). */
export interface RunNote {
  m: Midi;
  key: string;
  s?: number;
  f?: number;
}
/** A scale or arpeggio being played. i is the note sounding now; once: play through and stop. */
export interface Run {
  kind: string;
  seq: RunNote[];
  i: number;
  once: boolean;
}
/** What is sounding now, for the page to read while it draws. */
export interface NowPlaying {
  playing: Playing;
  /** the chord of the progression being played, -1 when none */
  idx: number;
  /** the step of the drum groove being played */
  step: number;
  /** the note of a run or bass line that the instrument on screen is following */
  lead: { ci: number; m: Midi; bass?: boolean } | null;
  /** the chord notes ringing on the instrument on screen: pitches, or pitch classes when pcs is true */
  chord: { ci: number; ms: Set<number>; pcs: boolean } | null;
  run: Run | null;
  /** every note of the progression's backing, chord by chord */
  plan: PG.ProgPlan[];
  /** something other than the session being heard once through (the Write page): which, and the chord (or beat) it is on */
  alt?: { tag: string; idx: number } | null | undefined;
  /** a jam on the Jam page: counting in ('count'), in the form, repeating its last bars ('tag') or on its last chord ('end');
   *  the bar of the form sounding (from 0, counted from the first time through); "last time" has been called */
  jam?: { phase: JamPhase; bar: number; armed: boolean } | null | undefined;
  /** an exercise being played: the step sounding (−1 during the count-in, when count is the beat counted), the time
   *  through (from 0) and the tempo it is at now */
  ex?: { step: number; rep: number; bpm: number; count: number } | null | undefined;
  /** the Jam page: the note or hit of the written part on show that is sounding */
  jamNote?: JP.NoteNow | null | undefined;
  /** a song from the Song map being played, and where the band is in it */
  song?: SongNow | null | undefined;
}
type JamPhase = 'count' | 'form' | 'tag' | 'end';
/** The part of the sound engine playback uses. */
export type AudioLike = Pick<
  Audio,
  'init' | 'now' | 'play' | 'pluck' | 'hit' | 'withBus' | 'warm' | 'setTempo' | 'setLevel' | 'setSound' | 'start' | 'stop'
>;
/** What playback asks of the page. */
export interface Host {
  /** the current settings (read each time: they change while playing) */
  state(): AppState;
  ctx(): PG.ProgCtx;
  /** the notes of the scale or arpeggio on show, in playing order */
  runNotes(kind: string, once: boolean): RunNote[];
  /** which kind of run the page on screen can show */
  runKind(): string | null;
  render(): void;
  /** redraw only the instrument */
  renderStage(): void;
  /** redraw the instrument for chord ci of the progression */
  paintProg(ci: number): void;
  toast(msg: string): void;
  /** mark chord ci as the one playing */
  setNow(ci: number): void;
  /** switch the page's "something is playing" look on or off */
  live(on: boolean): void;
  /** start the mixer's level meters */
  meters(): void;
  /** move the playhead on the custom-rhythm grid: chord ci, 16th-note n within it */
  rhythmHead(ci: number, n: number): void;
  /** move the playhead on the drum grid */
  grooveHead(step: number): void;
  /** the beat the progression is on: chord ci, beat within it (from 0). For the Improvise page's beat marker. */
  beat(ci: number, beat: number): void;
  /** the rhythm example on show on the Reading page (null when there is none), and its playhead */
  readPat?(): ReadPattern | null;
  readHead?(step: number): void;
  /** what is heard once through on the Write page moved on to its next chord or beat */
  altHead?(): void;
  /** the exercise on show on the Exercises page (null when there is none), and its playhead */
  exPlay?(): ExPlay | null;
  exHead?(): void;
  /** the Jam page: the written part on show moved on to its next note */
  jamHead?(): void;
  /** the song on show on the Song map (null when there is none), the drum grooves the player saved (a section can name
   *  one as its feel), and the song being played moved on: a new bar, a new chord, or a beat of the count-in */
  song?(): Song | null;
  grooves?(): Groove[];
  songHead?(): void;
}
export type Player = ReturnType<typeof createPlayer>;

const NO_AUDIO = 'Audio is not available in this browser';
const inWin = (at: number, a: number, w: number): boolean => at >= a - 1e-6 && at < a + w - 1e-6;
/** The step each chord starts on, and the total length in steps. */
export function chordStarts(beats: number[], stepsPerBeat: number): { starts: number[]; total: number } {
  const starts: number[] = [];
  let acc = 0;
  beats.forEach(b => {
    starts.push(acc);
    acc += b * stepsPerBeat;
  });
  return { starts, total: acc };
}
/** Which chord step i falls in (-1 before the first). */
export const chordAt = (starts: number[], i: number): number => {
  let ci = -1;
  for (let j = 0; j < starts.length; j++) if (i >= starts[j]) ci = j;
  return ci;
};

export function createPlayer(A: AudioLike, H: Host) {
  const now: NowPlaying = { playing: null, idx: -1, step: -1, lead: null, chord: null, run: null, plan: [], alt: null };
  const later = (f: () => void, at: number) => setTimeout(f, Math.max(0, (at - A.now()) * 1000));
  const onProg = () => H.state().view === 'progressions';
  // the Improvise and Jam pages follow the chord sounding too, but draw their own picture of it
  const onJam = () => H.state().view === 'jam';
  const onImp = () => H.state().view === 'improvise' || onJam();
  // the Reading page's chart lights the chord sounding
  const onRead = () => H.state().view === 'reading';

  // the notes of the written part on show on the Jam page, chord by chord, for the page to light as they come
  let guide: JP.GuideEv[][] | null = null;
  function stopAll(): void {
    A.stop();
    now.playing = null;
    now.idx = -1;
    now.step = -1;
    now.lead = null;
    now.chord = null;
    now.run = null;
    now.alt = null;
    now.jam = null;
    now.jamNote = null;
    guide = null;
    if (now.ex) now.ex = null;
    if (now.song) now.song = null;
    H.live(false);
  }

  /* ----- mixer and sounds ----- */
  /** Mixer → the sound engine's channels (mute, solo, level). */
  function applyMix(): void {
    const M = H.state().prog.mix,
      solo = BUSES.some(([b]) => M[b].s);
    BUSES.forEach(([b]) => A.setLevel(b, M[b].m || (solo && !M[b].s) ? 0 : M[b].v));
    A.setLevel('master', M.master);
  }
  const applySound = (): void => BUSES.forEach(([b]) => A.setSound(b, H.state().sound[b]));
  /** A short phrase in a part's sound, so a change can be heard at once. */
  function hearSound(part: Part): void {
    if (now.playing === 'prog' || !A.init()) return;
    const t = A.now() + 0.05;
    if (part === 'guitar') {
      A.play([48, 52, 55, 60, 64], 'guitar', { t, dur: 1.1 });
      A.play([60, 64, 67], 'guitar', { t: t + 0.75, dur: 0.9, strum: 0.012 });
      [64, 67, 72].forEach((m, i) => A.play([m], 'guitar', { t: t + 1.25 + i * 0.22, dur: 0.6 }));
    } else if (part === 'keys') {
      A.play([48, 55, 64, 71], 'keys', { t, dur: 1.2 });
      [72, 76, 79].forEach((m, i) => A.play([m], 'keys', { t: t + 1.0 + i * 0.25, dur: 0.5 }));
    } else if (part === 'bass')
      [
        [36, 0, 0.5],
        [36, 0.6, 0.25],
        [43, 0.9, 0.5],
        [46, 1.5, 0.25],
        [48, 1.8, 0.8]
      ].forEach(([m, at, d]) => A.play([m], 'bass', { t: t + at, dur: d, vel: 0.85 }));
    else {
      const sp = 0.15;
      ['kick', 'chh', 'snare', 'chh', 'kick', 'kick', 'snare', 'ohh'].forEach((id, i) => {
        A.hit(id, t + i * sp * 2, 0.9);
        if (id !== 'ohh' && id !== 'chh') A.hit('chh', t + i * sp * 2, 0.5);
      });
    }
  }
  /** A quick listen to a library progression in the current key (its first 8 chords). */
  function audition(i: number): void {
    if (now.playing) {
      stopAll();
      H.render();
    }
    if (!A.init()) return;
    const S = H.state(),
      p = PRESETS[i];
    let t = A.now() + 0.05;
    p.items.slice(0, 8).forEach(([s, q, b]) => {
      const pc = (T.pc(S.prog.key) + s) % 12,
        d = Math.max(0.45, (b / 4) * 1.15);
      const v =
        S.inst === 'guitar' ? PG.guitarVoicings(H.ctx(), pc, q, { inv: false, open: true, mask: null })[0] : T.keyVoicings(pc, q)[0];
      if (v) A.play(PG.vMidis(v), S.inst === 'guitar' ? 'guitar' : 'keys', { t, dur: d * 0.95 });
      A.pluck(PG.bassRoot(pc), t, 0.7, true, d * 0.95);
      t += d;
    });
    H.toast(`Listening to “${p.name}” in ${T.pretty(S.prog.key)}`);
  }

  /* ----- the progression ----- */
  /** Work out every note of the backing from the current settings. */
  function buildPlan(): void {
    // on the Improvise page the player is the soloist: the lead run of the instrument on show sits out, and the band's lead
    // lines use the scales that page shows. On the Jam page the band makes room for the player's role, and each member is
    // in or out as the jam sets it. Everywhere else the band plays as it is set up.
    const c = H.ctx();
    if (onJam()) {
      // the written parts chosen for the jam take the place of the bass style and of the chord players' own shapes
      const S = H.state(),
        jc = JM.jamCtx(c, S.jam);
      now.plan = JP.applyParts(PG.buildPlan(jc), jc, S);
      guide = JP.guide(S);
      return;
    }
    guide = null;
    now.plan = PG.buildPlan(onImp() ? { ...JM.roleCtx(c, 'lead'), minorV: true } : c);
  }
  /** Prepare every string sound the plan uses up front, so the first time round doesn't stall. */
  function warmPlan(): void {
    const by: Record<string, Midi[]> = { bass: [], guitar: [], keys: [] };
    now.plan.forEach(pl => {
      if (!pl) return;
      pl.bass.forEach(e => by.bass.push(e.m));
      pl.notes.forEach(e => by[e.part] && by[e.part].push(...e.ms));
    });
    Object.keys(by).forEach(p => {
      if (by[p].length) A.warm(by[p], p as Part);
    });
  }
  /** Following Chords: light the shown chord's notes while the instrument on screen sounds them, for as long as they ring. */
  function flashChord(ci: number, ms: Midi[], pcs: boolean, tt: number, dur: number): void {
    const go = () => {
      if (now.playing !== 'prog') return;
      const me = { ci, ms: new Set(pcs ? ms.map(m => m % 12) : ms), pcs };
      now.chord = me;
      if (onProg()) H.paintProg(ci);
      setTimeout(
        () => {
          if (now.chord === me) {
            now.chord = null;
            if (onProg() && now.playing === 'prog') H.paintProg(ci);
          }
        },
        Math.max(60, dur * 1000)
      );
    };
    later(go, tt);
  }
  /** Play the progression with its backing, or stop it if it is playing. */
  function playProg(): void {
    const P = H.state().prog;
    if (!P.items.length) return;
    if (now.playing === 'prog') {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    const g = H.state().groove,
      spb = g.steps === 12 ? 3 : 4;
    const { starts, total } = chordStarts(
      P.items.map(it => it.b),
      spb
    );
    now.playing = 'prog';
    A.setTempo(H.state().prog.tempo);
    H.live(true); // note dots snap instead of animating: far less redraw while playing
    buildPlan();
    warmPlan();
    // A jam (the Jam page only): a count-in, then the form, with the band's parts switched bar by bar, and when "last time"
    // is called (or the jam has run its length) the ending on the next form boundary: a tag, when one is chosen, then the
    // home chord. With none of that switched on every step below does what it has always done.
    const bar = 4 * spb,
      formBars = JM.barsOf(P.items),
      jamOn = onJam;
    let countLeft = jamOn() ? H.state().jam.count : 0,
      phase = (countLeft > 0 ? 'count' : 'form') as JamPhase,
      pass = 0,
      prev = -1,
      tagLeft = 0,
      rit = 1;
    const jn = (now.jam = { phase, bar: 0, armed: false });
    // the page is told of each step a little after it is scheduled: it keeps its own place, and takes each new time through
    // from this list as it gets there
    const turns: { phase: JamPhase; pass: number }[] = [];
    let vphase = phase,
      vpass = 0,
      vprev = -1;
    const endAt = (): number => (jamOn() ? JM.endBar(H.state().jam, formBars) : Infinity),
      due = (): boolean => pass * formBars >= endAt(),
      ending = (): string => (jamOn() ? H.state().jam.ending : 'home'),
      // the steps of the form the tag repeats
      tagSteps = (): number => Math.min(total, JM.tagBars(ending(), formBars) * bar);
    // the band's solos (the answers when trading, a member's chorus): built when first needed, and again when the session changes
    const ans: Record<string, { sig: string; plan: PG.ProgPlan[] }> = {};
    const answers = (part: 'guitar' | 'keys'): PG.ProgPlan[] => {
      const J = H.state().jam,
        c = JM.answerCtx(JM.jamCtx(H.ctx(), J), J.role, part),
        sig = JSON.stringify([c.prog.items, c.prog.key, c.prog.mode, c.prog.parts, c.prog.bass, c.inst]);
      if (!ans[part] || ans[part].sig !== sig) ans[part] = { sig, plan: PG.buildPlan(c) };
      return ans[part].plan;
    };
    // the chord the tune ends on: its home chord, or its first chord when it has none
    const home = Math.max(
      0,
      P.items.findIndex(it => it.semi === 0)
    );
    const kit = (i: number, t: number, level: number): void => {
      const gi = i % g.steps;
      TRACKS.forEach(([id]) => {
        const v = g.tracks[id][gi];
        if (v) A.hit(id, t, (v === 2 ? 1 : 0.6) * level, 'drums');
      });
    };
    /** One hit from every part that is playing: the chord's first voicing and bass note, held for so many beats. */
    const stab = (ci: number, t: number, beats: number, sec: number, comp: Part[], bass: boolean): void => {
      const pl = now.plan[ci];
      if (!pl) return;
      if (bass && pl.bass[0]) A.withBus('bass', () => A.pluck(pl.bass[0].m, t, 0.9, true, beats * sec));
      comp.forEach(p => {
        const e = pl.notes.find(x => !x.run && x.part === p);
        if (!e) return;
        const o: PlayOptions = { t, dur: beats * sec, vel: 0.85, bus: p };
        if (p === 'guitar') o.strum = 0.018;
        A.play(e.ms, p, o);
      });
    };
    A.start({
      tempo: () => H.state().prog.tempo * rit,
      stepsPerBeat: () => spb,
      swing: () => g.swing || 0,
      length: () => (phase === 'form' ? total : phase === 'tag' ? tagSteps() : phase === 'end' ? JM.endRing(ending()).bars * bar : bar),
      loop: () => (phase === 'form' ? H.state().prog.loop || jn.armed || endAt() < Infinity : phase === 'count' || phase === 'tag'),
      onStep: (i, t) => {
        // a step that is not after the last one is the start of a new time through
        if (i <= prev) {
          if (phase === 'count') {
            if (--countLeft <= 0) phase = 'form';
          } else if (phase === 'form') {
            pass++;
            if (jn.armed || due()) {
              tagLeft = tagSteps() ? JM.TAG_REPEATS : 0;
              phase = tagLeft ? 'tag' : 'end';
            }
          } else if (phase === 'tag' && --tagLeft <= 0) phase = 'end';
          turns.push({ phase, pass });
        }
        prev = i;
        const S = H.state(),
          sec = 60 / (S.prog.tempo * rit);
        if (phase === 'count') {
          if (i % spb === 0) A.hit(i % bar === 0 ? 'clave' : 'rim', t, i % bar === 0 ? 1 : 0.7);
          return;
        }
        if (phase === 'end') {
          // the last chord: everybody who is in lands on beat 1 and lets it ring
          if (i === 0) {
            const c = jamOn() ? JM.tagCue(S.jam) : JM.FULL,
              ring = JM.endRing(ending()).beats;
            stab(
              home,
              t,
              ring,
              sec,
              (['guitar', 'keys'] as Part[]).filter(p => c[p as 'guitar' | 'keys'] === 'on'),
              c.bass === 'on'
            );
            if (c.drums === 'on') {
              A.hit('kick', t, 1, 'drums');
              A.hit('ohh', t, 0.8, 'drums');
            }
          }
          return;
        }
        // in the tag the last bars of the form come round again
        const tagging = phase === 'tag',
          fi = tagging ? total - tagSteps() + i : i;
        const ci = chordAt(starts, fi),
          it = P.items[ci];
        if (!it) return;
        const beat = (fi - starts[ci]) / spb,
          w = 1 / spb;
        // whose bar this is, and what each part of the band does in it (null: the band plays as written)
        const abs = pass * total + i,
          nbar = Math.floor(abs / bar),
          inBar = (tagging ? i : abs) % bar,
          J = jamOn() ? S.jam : null,
          live = J && !JM.plain(J) ? J : null,
          cue = live ? (tagging ? JM.tagCue(live) : JM.cueAt(live, nbar, formBars)) : null,
          nxt = cue && live ? (tagging ? cue : JM.cueAt(live, nbar + 1, formBars)) : null,
          left = (bar - inBar) / spb;
        // slowing down: through the last two bars of the last time through the form (or of the tag)
        const last = tagging ? tagLeft <= 1 : (jn.armed || (pass + 1) * formBars >= endAt()) && !tagSteps();
        rit = J && last ? JM.ritFactor(J.ending, (tagging ? tagSteps() : total) - i, bar) : 1;
        /** How long a note that starts `off` beats into this step may ring: to the bar line when its part is silent in the next bar. */
        const room = (len: number, off: number, on: boolean): number => (cue && !on ? Math.min(len, Math.max(0.1, left - off)) : len);
        // every part's events that fall inside this step: bass line, guitar and keys (chords or runs)
        const pl = now.plan[ci];
        // the written part on show: each of its notes is lit as it comes, whether or not the band plays it
        if (guide && guide[ci] && onJam())
          guide[ci].forEach(e => {
            if (inWin(e.at, beat, w))
              later(
                () => {
                  if (now.playing !== 'prog') return;
                  now.jamNote = { ci, k: e.k, bar: e.bar };
                  if (H.jamHead) H.jamHead();
                },
                t + (e.at - beat) * sec
              );
          });
        if (cue && inBar === 0 && (cue.guitar === 'hit' || cue.keys === 'hit' || cue.bass === 'hit'))
          stab(
            ci,
            t,
            0.5,
            sec,
            (['guitar', 'keys'] as Part[]).filter(p => cue[p as 'guitar' | 'keys'] === 'hit'),
            cue.bass === 'hit'
          );
        if (pl) {
          const bassOn = !cue || cue.bass === 'on',
            compOn = (p: string): boolean => !cue || cue[p as 'guitar' | 'keys'] === 'on',
            leadOn = !cue || cue.lead,
            lv = cue ? cue.level : 1;
          if (bassOn)
            pl.bass.forEach(e => {
              if (inWin(e.at, beat, w))
                A.withBus('bass', () =>
                  A.pluck(e.m, t + (e.at - beat) * sec, 0.85 * lv, true, room(e.len, e.at - beat, !nxt || nxt.bass === 'on') * sec * 0.95)
                );
            });
          const rp = PG.runPart(H.ctx()),
            shown = P.follow === 'run' ? rp : null;
          const own = S.inst,
            chordsOn = P.follow === 'chords' || (P.follow === 'run' && !rp);
          if (chordsOn && own === 'bass' && bassOn)
            pl.bass.forEach(e => {
              if (inWin(e.at, beat, w)) flashChord(ci, [e.m], true, t + (e.at - beat) * sec, e.len * sec * 0.9);
            });
          if (P.follow === 'bass' && bassOn)
            pl.bass.forEach(e => {
              if (inWin(e.at, beat, w))
                later(
                  () => {
                    if (now.playing !== 'prog') return;
                    now.lead = { ci, m: e.m, bass: true };
                    if (onProg()) H.paintProg(ci);
                  },
                  t + (e.at - beat) * sec
                );
            });
          pl.notes.forEach(e => {
            if (!inWin(e.at, beat, w)) return;
            if (e.run ? !leadOn : !compOn(e.part)) return;
            const tt = t + (e.at - beat) * sec,
              len = room(e.len, e.at - beat, !nxt || (e.run ? nxt.lead : nxt[e.part as 'guitar' | 'keys'] === 'on')),
              o: PlayOptions = { t: tt, dur: len * sec * 0.96, vel: e.vel * lv, bus: e.part };
            if (e.strum != null) o.strum = e.strum;
            else if (e.part === 'guitar') o.strum = e.len < 0.5 ? 0.012 : 0.024;
            A.play(e.ms, e.part as Part, o);
            if (chordsOn && e.part === own) flashChord(ci, e.ms, !!e.run, tt, e.len * sec * (e.run ? 0.9 : 0.8));
            if (e.run && e.part === shown)
              later(() => {
                if (now.playing !== 'prog') return;
                now.lead = { ci, m: e.ms[0] };
                if (onProg()) H.paintProg(ci);
              }, tt);
          });
          // a member of the band has the lead in this bar (an answer when trading, its chorus, or a lead line set In):
          // the keys or the guitar plays a lead line; the bass plays that line, brought down to where it sits
          if (cue && J && (cue.solo === 'auto' || cue.solo === 'keys' || cue.solo === 'guitar' || cue.solo === 'bass')) {
            const from = JM.linePart(H.ctx(), J.role, cue.solo),
              apl = answers(from)[ci],
              stays = !!nxt && nxt.solo === cue.solo;
            if (apl)
              apl.notes.forEach(e => {
                if (!e.run || e.part !== from || !inWin(e.at, beat, w)) return;
                const tt = t + (e.at - beat) * sec,
                  dur = room(e.len, e.at - beat, stays) * sec * 0.96;
                if (cue.solo === 'bass') A.withBus('bass', () => A.pluck(JM.bassSoloNote(e.ms[0]), tt, 0.95, true, dur));
                else A.play(e.ms, from, { t: tt, dur, vel: e.vel, bus: from });
              });
          }
        }
        if (!cue) {
          const gi = i % g.steps;
          TRACKS.forEach(([id]) => {
            const v = g.tracks[id][gi];
            if (v) A.hit(id, t, v === 2 ? 1 : 0.6, 'drums');
          });
        } else if (cue.solo === 'drums' && cue.drums === 'on')
          JM.breakHits(inBar, bar, nbar).forEach(([id, v]) => A.hit(id, t, v, 'drums'));
        else if (cue.drums === 'on') kit(fi, t, cue.level);
        else if (cue.drums === 'hit' && inBar === 0) {
          A.hit('kick', t, 1, 'drums');
          A.hit('chh', t, 0.7, 'drums');
        }
      },
      onVisual: i => {
        if (i <= vprev) {
          const turn = turns.shift();
          if (turn) {
            vphase = turn.phase;
            vpass = turn.pass;
          }
        }
        vprev = i;
        if (vphase === 'count' || vphase === 'end') {
          // counting in: the page shows the count; the last chord: the home chord is on show
          if (jn.phase !== vphase) {
            jn.phase = vphase;
            if (vphase === 'end') {
              now.idx = home;
              H.setNow(home);
            }
            if (onImp()) H.renderStage();
          }
          H.beat(vphase === 'end' ? home : 0, vphase === 'end' ? 0 : Math.floor((i % bar) / spb));
          return;
        }
        const fi = vphase === 'tag' ? total - tagSteps() + i : i,
          ci = Math.max(0, chordAt(starts, fi)),
          nbar = Math.floor((vpass * total + i) / bar),
          moved = jn.phase !== vphase || nbar !== jn.bar;
        jn.phase = vphase;
        jn.bar = nbar;
        H.beat(ci, Math.floor((fi - starts[ci]) / spb));
        if (ci !== now.idx) {
          now.idx = ci;
          if (onProg() || onImp() || onRead()) H.renderStage();
          H.setNow(ci);
        } else if (moved && onJam() && !JM.plain(H.state().jam)) H.renderStage();
        H.rhythmHead(ci, Math.floor(((fi - starts[ci]) / spb) * GRID));
      },
      onEnd: () => {
        now.playing = null;
        now.idx = -1;
        now.jam = null;
        H.live(false);
        H.render();
      }
    });
    H.render();
    H.meters();
  }
  /** "Last time": the band plays to the end of the form and stops on the home chord. Again: it plays on. */
  function lastTime(): void {
    if (now.playing === 'prog' && now.jam && now.jam.phase !== 'end') now.jam.armed = !now.jam.armed;
  }

  /* ----- a drum groove on its own ----- */
  function playGroove(): void {
    if (now.playing === 'groove') {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    now.playing = 'groove';
    A.setTempo(H.state().gtempo);
    A.start({
      tempo: () => H.state().gtempo,
      stepsPerBeat: () => (H.state().groove.steps === 12 ? 3 : 4),
      swing: () => H.state().groove.swing || 0,
      onStep: (i, t) => {
        const g = H.state().groove,
          gi = i % g.steps;
        TRACKS.forEach(([id]) => {
          const v = g.tracks[id][gi];
          if (v) A.hit(id, t, v === 2 ? 1 : 0.6);
        });
      },
      onVisual: i => {
        now.step = i % H.state().groove.steps;
        H.grooveHead(now.step);
      }
    });
    H.render();
  }

  /* ----- a scale or arpeggio ----- */
  /** Play the scale or arpeggio on show, or stop it. restart: start again even if one is playing; preview: once through, quietly failing. */
  function playRun(kind: string, restart?: boolean, preview?: boolean): void {
    if (now.playing === 'run' && !restart) {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    const once = !!preview || !H.state().rloop,
      seq = H.runNotes(kind, once);
    if (!seq.length) {
      if (!preview) H.toast('Every note is switched off. Tap a faint dot to bring it back.');
      H.render();
      return;
    }
    const gap = () => (SPEEDS.find(x => x[0] === H.state().rspeed) || SPEEDS[1])[2];
    now.run = { kind, seq, i: -1, once };
    now.playing = 'run';
    H.live(true);
    A.start({
      tempo: () => 60 / gap(),
      stepsPerBeat: () => 1,
      swing: () => H.state().rswing || 0,
      swingPairs: true,
      length: () => (now.run ? now.run.seq.length : 1),
      loop: () => !!now.run && !now.run.once && H.state().rloop,
      onStep: (i, t) => {
        const n = now.run && now.run.seq[i];
        if (n) A.play([n.m], H.state().inst, { t, dur: gap() * 1.6, vel: 0.7 });
      },
      onVisual: i => {
        if (!now.run) return;
        now.run.i = i;
        if (H.runKind() === now.run.kind) H.renderStage();
      },
      onEnd: () => {
        now.playing = null;
        now.run = null;
        H.live(false);
        H.render();
      }
    });
    H.render();
  }

  /* ----- a written rhythm example (the Reading page): its notes on the instrument on show, a click on every beat ----- */
  function playRead(): void {
    if (now.playing === 'read') {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    const pat = (): ReadPattern | null => (H.readPat ? H.readPat() : null);
    if (!pat()) return;
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    now.playing = 'read';
    A.setTempo(H.state().prog.tempo);
    A.start({
      tempo: () => H.state().prog.tempo,
      stepsPerBeat: () => 4,
      onStep: (i, t) => {
        const p = pat();
        if (!p) return;
        const k = i % p.steps.length,
          sec = 60 / H.state().prog.tempo / 4;
        // the click: every beat, the first of the bar louder
        if (k % 4 === 0) A.hit(k % p.per === 0 ? 'clave' : 'rim', t, k % p.per === 0 ? 1 : 0.6);
        if (p.steps[k] === 1) A.play([p.note], H.state().inst, { t, dur: Math.max(0.12, (p.lens[k] || 1) * sec * 0.92), vel: 0.8 });
      },
      onVisual: i => {
        const p = pat();
        now.step = p ? i % p.steps.length : -1;
        if (H.readHead) H.readHead(now.step);
      }
    });
    H.render();
  }

  /* ----- an exercise (the Exercises page): a bar counted in, then its notes with a click on every beat ----- */
  /** Play the exercise on show, or stop it. It goes round while Loop is on; with a speed-up each time through may be
   *  faster than the last (see tempoAt in exercises.ts). Turning Loop off lets the time through that is sounding finish. */
  function playEx(): void {
    if (now.playing === 'ex') {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    const get = (): ExPlay | null => (H.exPlay ? H.exPlay() : null),
      first = get();
    if (!first) return;
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    // the step about to be scheduled: the tempo and the end are worked out from it
    let next = 0;
    const pre = (x: ExPlay): number => x.spb * 4,
      repOf = (x: ExPlay, i: number): number => Math.max(0, Math.floor((i - pre(x)) / x.len)),
      bpmAt = (x: ExPlay, i: number): number => tempoAt(x.bpm, x.up, repOf(x, i));
    now.playing = 'ex';
    now.ex = { step: -1, rep: 0, bpm: first.bpm, count: 0 };
    H.live(true);
    A.setTempo(first.bpm);
    A.start({
      tempo: () => {
        const x = get();
        return x ? bpmAt(x, next) : first.bpm;
      },
      stepsPerBeat: () => (get() || first).spb,
      length: () => {
        const x = get() || first;
        return x.loop ? Infinity : pre(x) + (repOf(x, Math.max(0, next - 1)) + 1) * x.len;
      },
      loop: () => false,
      onStep: (i, t) => {
        next = i + 1;
        const x = get();
        if (!x) return;
        const k = i < pre(x) ? i : (i - pre(x)) % x.len,
          sec = 60 / bpmAt(x, i) / x.spb;
        // the click: every beat, the first of the bar louder
        if (k % x.spb === 0) {
          const one = (k / x.spb) % 4 === 0;
          A.hit(one ? 'clave' : 'rim', t, one ? 0.9 : 0.5);
        }
        if (i < pre(x)) return;
        (x.steps[k] || []).forEach(s => {
          if (s.drum) {
            for (let g = s.grace || 0; g > 0; g--) A.hit(s.drum, Math.max(A.now(), t - 0.032 * g), 0.28);
            A.hit(s.drum, t, s.vel);
          } else if (s.m != null) A.play([s.m], x.part, { t, dur: s.dead ? 0.05 : Math.max(0.1, s.len * sec * 0.95), vel: s.vel });
        });
      },
      onVisual: i => {
        const x = get();
        if (!x || now.playing !== 'ex') return;
        const p = pre(x);
        now.ex =
          i < p
            ? { step: -1, rep: 0, bpm: x.bpm, count: Math.floor(i / x.spb) + 1 }
            : { step: (i - p) % x.len, rep: repOf(x, i), bpm: bpmAt(x, i), count: 0 };
        if (H.exHead) H.exHead();
      },
      onEnd: () => {
        now.playing = null;
        now.ex = null;
        H.live(false);
        H.render();
      }
    });
    H.render();
  }

  /* ----- heard once through, the session left as it is (the Write page) ----- */
  /** Start (or, when it is the one sounding, stop) something heard once through. Answers false when it only stopped, or cannot play. */
  function altStart(tag: string): boolean {
    const same = now.playing === 'alt' && !!now.alt && now.alt.tag === tag;
    stopAll();
    if (same) {
      H.render();
      return false;
    }
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return false;
    }
    now.playing = 'alt';
    now.alt = { tag, idx: -1 };
    return true;
  }
  const altEnd = (): void => {
    now.playing = null;
    now.alt = null;
    H.render();
  };
  const altAt = (idx: number): void => {
    if (!now.alt || now.alt.idx === idx) return;
    now.alt.idx = idx;
    if (H.altHead) H.altHead();
  };
  /** Play a progression other than the session's once through with the band as it is set up: bass, guitar, keys and drums.
   *  tag says which one it is ("before", "after" …); the same tag again stops it. */
  function playAlt(tag: string, prog: ProgState): void {
    if (!prog.items.length || !altStart(tag)) return;
    const g = H.state().groove,
      spb = g.steps === 12 ? 3 : 4,
      plan = PG.buildPlan({ ...H.ctx(), prog });
    const { starts, total } = chordStarts(
      prog.items.map(it => it.b),
      spb
    );
    A.setTempo(prog.tempo);
    A.start({
      tempo: () => prog.tempo,
      stepsPerBeat: () => spb,
      swing: () => g.swing || 0,
      length: () => total,
      loop: () => false,
      onStep: (i, t) => {
        const ci = chordAt(starts, i),
          pl = plan[ci];
        if (!pl) return;
        const sec = 60 / prog.tempo,
          beat = (i - starts[ci]) / spb,
          w = 1 / spb;
        pl.bass.forEach(e => {
          if (inWin(e.at, beat, w)) A.withBus('bass', () => A.pluck(e.m, t + (e.at - beat) * sec, 0.85, true, e.len * sec * 0.95));
        });
        pl.notes.forEach(e => {
          if (!inWin(e.at, beat, w)) return;
          const o: PlayOptions = { t: t + (e.at - beat) * sec, dur: e.len * sec * 0.96, vel: e.vel, bus: e.part };
          if (e.strum != null) o.strum = e.strum;
          else if (e.part === 'guitar') o.strum = e.len < 0.5 ? 0.012 : 0.024;
          A.play(e.ms, e.part as Part, o);
        });
        const gi = i % g.steps;
        TRACKS.forEach(([id]) => {
          const v = g.tracks[id][gi];
          if (v) A.hit(id, t, v === 2 ? 1 : 0.6, 'drums');
        });
      },
      onVisual: i => altAt(Math.max(0, chordAt(starts, i))),
      onEnd: altEnd
    });
    H.render();
  }
  /** Play a line of notes once through at the session's tempo, with a click on every beat. The same tag again stops it. */
  function playLine(tag: string, line: AltLine): void {
    if (!line.notes.length || !altStart(tag)) return;
    const tempo = H.state().prog.tempo,
      sec = 60 / tempo;
    A.setTempo(tempo);
    A.start({
      tempo: () => tempo,
      stepsPerBeat: () => 4,
      length: () => Math.ceil(line.beats * 4),
      loop: () => false,
      onStep: (i, t) => {
        const beat = i / 4;
        if (i % 4 === 0) A.hit(i % 16 === 0 ? 'clave' : 'rim', t, i % 16 === 0 ? 0.8 : 0.45);
        line.notes.forEach(e => {
          if (inWin(e.at, beat, 0.25))
            A.play(e.ms, e.part, { t: t + (e.at - beat) * sec, dur: Math.max(0.12, e.len * sec), vel: e.vel, bus: e.part });
        });
      },
      onVisual: i => altAt(Math.floor(i / 4)),
      onEnd: altEnd
    });
    H.render();
  }

  /* ----- a whole song from the Song map ----- */
  // what the player asks for while a song plays: a loop, "stay", "go next", a section so many times (see songmap.ts)
  const steer = SM.newSteer();
  /** Play the song on show on the Song map, or stop it. from: the section to start on (the first of the loop, or the top,
   *  when left out); with a section given the song starts again from there even when it is playing.
   *  Each bar comes from the sequencer in songmap.ts as its turn comes, so the loop, "stay" and "go next" can change
   *  while the band plays. A bar is played from its section's own plan: the session's band over the section's chords,
   *  each member as loud and as busy as the section and its intensity say. */
  function playSong(from?: number): void {
    const song = H.song ? H.song() : null;
    if (!song) return;
    if (now.playing === 'song' && from == null) {
      stopAll();
      H.render();
      return;
    }
    stopAll();
    if (!A.init()) {
      H.toast(NO_AUDIO);
      return;
    }
    const sess = (): SM.Sess => {
        const P = H.state().prog;
        return { key: P.key, mode: P.mode, tempo: P.tempo, items: P.items };
      },
      // the groove a section is played with: the one it names, or the session's
      grooveOf = (si: number): Groove => {
        const f = song.sections[si] ? song.sections[si].map.feel : '',
          g = f ? (H.grooves ? H.grooves() : []).find(x => x.name === f) || GROOVES.find(x => x.name === f) : null;
        return g || H.state().groove;
      },
      mine = (): string => (H.state().sm.mine ? SM.mineOf(H.state().inst) : '');
    // the band's plan for each progression of the song, made when first needed and again when anything it rests on changes
    const plans = new Map<string, { plan: PG.ProgPlan[]; lead: PG.ProgPlan[]; from: 'guitar' | 'keys' }>();
    const planOf = (
      items: ProgItem[],
      key: string,
      mode: string,
      g: Groove
    ): { plan: PG.ProgPlan[]; lead: PG.ProgPlan[]; from: 'guitar' | 'keys' } => {
      const base = H.ctx(),
        P = base.prog,
        // the bass line that doubles the bass drum is the only thing in a plan that rests on the groove
        kick = P.bass === 'kick' ? [g.steps, g.tracks.kick] : null,
        sig = JSON.stringify([items, key, mode, P.parts, P.bass, base.inst, base.tuning.id, base.guitarTuning, base.frets, kick]);
      let hit = plans.get(sig);
      if (hit) return hit;
      // on the map the grid says who plays: guitar and keys play chords and the bass plays, whatever the Band pages have them doing
      const c: PG.ProgCtx = {
          ...base,
          groove: g,
          prog: {
            ...P,
            key,
            mode,
            items,
            sel: 0,
            bass: P.bass === 'off' ? 'rootfifth' : P.bass,
            parts: { guitar: { ...P.parts.guitar, role: 'chords' }, keys: { ...P.parts.keys, role: 'chords' } }
          }
        },
        part = JM.answerPart(c, 'lead');
      hit = { plan: PG.buildPlan(c), lead: PG.buildPlan(JM.answerCtx(c, 'lead', part)), from: part };
      if (plans.size > 40) plans.clear();
      plans.set(sig, hit);
      const by: Record<string, Midi[]> = { bass: [], guitar: [], keys: [] };
      hit.plan.forEach(pl => {
        pl.bass.forEach(e => by.bass.push(e.m));
        pl.notes.forEach(e => by[e.part] && by[e.part].push(...e.ms));
      });
      hit.lead.forEach(pl => pl.notes.forEach(e => e.run && e.part === part && by[part].push(...e.ms)));
      Object.keys(by).forEach(p => {
        if (by[p].length) A.warm(by[p], p as Part);
      });
      return hit;
    };
    /** Everything one bar needs: its section's chords and plan, the slices of the chords in the bar, and what each
     *  member plays over each of those chords. */
    interface BarData {
      b: SM.SeqBar;
      items: ProgItem[];
      key: string;
      mode: string;
      slices: SM.Slice[];
      mix: SM.BarMix;
      g: Groove;
      from: 'guitar' | 'keys';
      ev: Map<number, { bass: PG.ProgPlan['bass']; notes: PG.ProgNote[]; lead: PG.ProgNote[] }>;
      /** the last bar of its section: a chord cut short by the end of the section stops there */
      last: boolean;
    }
    const enter = (b: SM.SeqBar): BarData => {
      const sec = song.sections[b.si],
        se = sess(),
        { key, mode } = SM.keyOf(song, se),
        items = SM.itemsOf(song, sec, se),
        mix = SM.mixOf(sec, mine()),
        slices = b.type === 'count' ? [] : SM.barSlices(items, b.bar),
        ev: BarData['ev'] = new Map(),
        g = grooveOf(b.si),
        pl = items.length ? planOf(items, key, mode, g) : null;
      if (pl)
        (b.type === 'end' ? [SM.homeOf(items)] : slices.map(x => x.ci)).forEach(ci => {
          const p = pl.plan[ci],
            l = pl.lead[ci];
          if (!p || ev.has(ci)) return;
          ev.set(ci, {
            bass: SM.thinBass(p.bass, mix.bass.dens),
            notes: (['guitar', 'keys'] as const).flatMap(part =>
              mix[part].on
                ? SM.thinNotes(
                    p.notes.filter(e => e.part === part),
                    mix[part].dens,
                    items[ci].b
                  )
                : []
            ),
            lead: l
              ? SM.thinNotes(
                  l.notes.filter(e => e.run && e.part === pl.from),
                  mix.lead.dens,
                  items[ci].b
                )
              : []
          });
        });
      return { b, items, key, mode, slices, mix, g, from: pl ? pl.from : 'keys', ev, last: b.bar === sec.map.bars - 1 };
    };
    const st = SM.seqStart(song, from != null ? from : (SM.loopRange(song, steer) || [0])[0]);
    steer.next = null;
    let cur = SM.seqNext(song, st, steer);
    if (!cur) return;
    // the groove the clock runs on (that of the bar coming, from the last step of the bar before it), the bar sounding,
    // its length in steps, and whether another bar follows it
    let gT = grooveOf(cur.si),
      D: BarData | null = null,
      lenNow = gT.steps,
      more = true,
      rit = 1;
    const tempo = (): number => SM.tempoOf(song, sess()) * (SM.MAP_SPEEDS.includes(H.state().sm.speed) ? H.state().sm.speed : 1);
    // the page is told of each bar when it is heard, a little after it was scheduled
    const shown: BarData[] = [];
    let V: BarData | null = null;
    now.playing = 'song';
    now.song = {
      song,
      phase: cur.type === 'count' ? 'count' : 'form',
      si: cur.si,
      id: cur.id,
      rep: 0,
      bar: 0,
      n: cur.n,
      pass: 0,
      tag: false,
      beat: -1,
      ci: -1,
      items: SM.itemsOf(song, song.sections[cur.si], sess()),
      ...SM.keyOf(song, sess()),
      tempo: tempo()
    };
    A.setTempo(tempo());
    H.live(true);
    // every section's sounds are made ready up front, so the first time through does not stall
    song.sections.forEach((sec, si) => {
      const se = sess(),
        items = SM.itemsOf(song, sec, se),
        k = SM.keyOf(song, se);
      if (items.length) planOf(items, k.key, k.mode, grooveOf(si));
    });
    A.start({
      tempo: () => tempo() * rit,
      stepsPerBeat: () => (gT.steps === 12 ? 3 : 4),
      swing: () => gT.swing || 0,
      length: () => lenNow,
      loop: () => more,
      onStep: (i, t) => {
        if (i === 0 || !D) {
          D = enter(cur as SM.SeqBar);
          lenNow = D.g.steps * (D.b.type === 'end' ? SM.ringOf(song).bars : 1);
          shown.push(D);
        }
        const d = D,
          b = d.b,
          spb = d.g.steps === 12 ? 3 : 4,
          bar = 4 * spb,
          sec = 60 / (tempo() * rit),
          beat = i / spb,
          w = 1 / spb,
          mix = d.mix;
        if (b.type === 'count') {
          if (i % spb === 0) A.hit(i === 0 ? 'clave' : 'rim', t, i === 0 ? 1 : 0.7);
        } else if (b.type === 'end') {
          // the last chord: everybody who is in lands on beat 1 and lets it ring
          const e = d.ev.get(SM.homeOf(d.items)),
            ring = SM.ringOf(song).beats;
          if (i === 0) {
            if (e) {
              if (mix.bass.on && e.bass[0])
                A.withBus('bass', () => A.pluck(e.bass[0].m, t, 0.9 * Math.min(1.2, mix.bass.vel), true, ring * sec));
              (['guitar', 'keys'] as const).forEach(p => {
                const x = e.notes.find(n => !n.run && n.part === p);
                if (!x) return;
                const o: PlayOptions = { t, dur: ring * sec, vel: 0.85 * Math.min(1.2, mix[p].vel), bus: p };
                if (p === 'guitar') o.strum = 0.018;
                A.play(x.ms, p, o);
              });
            }
            if (mix.drums.on) {
              A.hit('kick', t, 1, 'drums');
              A.hit('ohh', t, 0.8, 'drums');
            }
          }
        } else {
          // slowing down: through the last two bars of the song, when the ending asks for it
          rit = !b.tag && b.left <= JM.RIT_BARS ? JM.ritFactor(song.map.ending, (b.left - 1) * bar + (bar - i), bar) : 1;
          const sl = d.slices.find(x => beat >= x.from - 1e-6 && beat < x.to - 1e-6),
            e = sl ? d.ev.get(sl.ci) : undefined;
          if (sl && e) {
            const at = sl.at + (beat - sl.from),
              // a chord the end of the section cuts short stops there; anything else rings as written
              cut = d.last && sl.to >= 4 - 1e-6 && sl.at + (sl.to - sl.from) < d.items[sl.ci].b - 1e-6,
              room = (len: number, off: number): number => (cut ? Math.min(len, Math.max(0.1, 4 - beat - off)) : len);
            if (mix.bass.on)
              e.bass.forEach(x => {
                if (inWin(x.at, at, w))
                  A.withBus('bass', () =>
                    A.pluck(x.m, t + (x.at - at) * sec, Math.min(1.1, 0.85 * mix.bass.vel), true, room(x.len, x.at - at) * sec * 0.95)
                  );
              });
            e.notes.forEach(x => {
              if (!inWin(x.at, at, w)) return;
              const tt = t + (x.at - at) * sec,
                o: PlayOptions = {
                  t: tt,
                  dur: room(x.len, x.at - at) * sec * 0.96,
                  vel: Math.min(1.1, x.vel * mix[x.part as 'guitar' | 'keys'].vel),
                  bus: x.part
                };
              if (x.strum != null) o.strum = x.strum;
              else if (x.part === 'guitar') o.strum = x.len < 0.5 ? 0.012 : 0.024;
              A.play(x.ms, x.part as Part, o);
            });
            if (mix.lead.on)
              e.lead.forEach(x => {
                if (!inWin(x.at, at, w)) return;
                A.play(x.ms, d.from, {
                  t: t + (x.at - at) * sec,
                  dur: room(x.len, x.at - at) * sec * 0.96,
                  vel: Math.min(1.1, x.vel * mix.lead.vel),
                  bus: d.from
                });
              });
          }
          if (mix.drums.on)
            SM.kitHits(d.g, i, mix.drums.dens, b.bar === 0 && b.rep === 0 && !b.tag).forEach(([id, v]) =>
              A.hit(id, t, Math.min(1.2, v * mix.drums.vel), 'drums')
            );
        }
        // the last step of the bar: what comes next is asked for now, so the clock already runs on its groove
        if (i >= lenNow - 1) {
          const nx = b.type === 'end' ? null : SM.seqNext(song, st, steer);
          if (nx) {
            cur = nx;
            gT = grooveOf(nx.si);
          } else more = false;
        }
      },
      onVisual: i => {
        const sn = now.song;
        if (!sn) return;
        if (i === 0 || !V) V = shown.shift() || V;
        if (!V) return;
        const v = V,
          b = v.b,
          spb = v.g.steps === 12 ? 3 : 4,
          beat = Math.floor(i / spb),
          sl = b.type === 'bar' ? v.slices.find(x => i / spb >= x.from - 1e-6 && i / spb < x.to - 1e-6) : undefined,
          ci = b.type === 'end' ? SM.homeOf(v.items) : sl ? sl.ci : -1,
          phase = b.type === 'bar' ? 'form' : b.type,
          // the page hears of every beat, so the playhead on the map and in the strip moves with the band
          moved = i === 0 || ci !== sn.ci || beat !== sn.beat;
        Object.assign(sn, { phase, si: b.si, id: b.id, rep: b.rep, bar: b.bar, n: b.n, pass: b.pass, tag: b.tag, beat, ci });
        Object.assign(sn, { items: v.items, key: v.key, mode: v.mode, tempo: tempo() });
        // (the chord sounding is kept with the song, not in idx: that one counts the session's own chords)
        if (moved && H.songHead) H.songHead();
      },
      onEnd: () => {
        now.playing = null;
        now.idx = -1;
        now.song = null;
        H.live(false);
        H.render();
      }
    });
    H.render();
    H.meters();
  }

  return {
    now,
    steer,
    playSong,
    stopAll,
    applyMix,
    applySound,
    hearSound,
    audition,
    buildPlan,
    warmPlan,
    playProg,
    playGroove,
    playRun,
    playRead,
    playEx,
    playAlt,
    playLine,
    lastTime
  };
}
