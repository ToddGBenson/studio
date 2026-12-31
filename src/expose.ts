// Puts the typed modules on window.ST, for looking around from the browser console while developing. The app itself imports them directly.
// (T = theory, A = sound, D = drawing, data = fixed tables, state = saved settings, midi = MIDI export, prog = progression model, play = playback,
//  shapes = scales and arpeggios on the instrument, stage = what the instrument and title show, panels = what the lower panels show,
//  actions = what each control does, chrome = the rail, session strip and layout, UI = interface components.)
import { T, type Theory } from './theory';
import { A, type Audio } from './audio';
import { D, type Draw } from './draw';
import * as data from './data';
import * as state from './state';
import * as rhythm from './rhythm';
import * as midi from './midi';
import * as prog from './prog';
import * as play from './play';
import * as shapes from './shapes';
import * as stage from './stage';
import * as panels from './panels';
import * as actions from './actions';
import * as chrome from './chrome';
import { UI, type Ui } from './ui/bridge.svelte';

declare global {
  interface Window {
    ST: {
      T?: Theory;
      A?: Audio;
      D?: Draw;
      data?: typeof data;
      state?: typeof state;
      rhythm?: typeof rhythm;
      midi?: typeof midi;
      prog?: typeof prog;
      play?: typeof play;
      shapes?: typeof shapes;
      stage?: typeof stage;
      panels?: typeof panels;
      actions?: typeof actions;
      chrome?: typeof chrome;
      UI?: Ui;
    };
  }
}
// Only while developing (npm run dev): the public site does not need its insides on show.
if (import.meta.env.DEV)
  window.ST = Object.assign(window.ST || {}, {
    T,
    A,
    D,
    data,
    state,
    rhythm,
    midi,
    prog,
    play,
    shapes,
    stage,
    panels,
    actions,
    chrome,
    UI
  });
