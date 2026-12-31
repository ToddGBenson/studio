/* Bridges between the not-yet-converted app (which calls build / set / overlay) and the Svelte components.
   Each view owns its component's props; changing them redraws only what changed. When the app itself becomes
   Svelte, pages will use <Neck> and <Keys> directly and these two classes go away. */
import { mount, flushSync } from 'svelte';
import type { Midi } from '../theory';
import type { Dot, OverlayItem } from './geometry';
import Neck from './Neck.svelte';
import Keys from './Keys.svelte';

const noLab = (_m: Midi): string => '';

export class NeckView {
  private p = $state({
    tun: [] as Midi[],
    frets: 12,
    lefty: false,
    bass: false,
    dots: new Map<string, Dot>(),
    offLab: noLab,
    overlay: [] as OverlayItem[]
  });
  private ovSig = '[]';

  /** onNote is called with the MIDI note, string and fret of a tapped cell. */
  constructor(host: HTMLElement, onNote?: (m: Midi, s: number, f: number) => void) {
    host.addEventListener('click', e => {
      const g = (e.target as Element).closest<SVGGElement>('.n');
      if (g && onNote) onNote(+g.dataset.m!, +g.dataset.s!, +g.dataset.f!);
    });
    mount(Neck, { target: host, props: this.p });
  }
  /** Set the instrument: open-string notes (lowest first), number of frets, handedness. */
  build(tun: Midi[], frets: number, lefty: boolean, bass: boolean): void {
    const p = this.p;
    if (p.tun.join(',') === tun.join(',') && p.frets === frets && p.lefty === !!lefty && p.bass === !!bass) return;
    p.tun = tun.slice();
    p.frets = frets;
    p.lefty = !!lefty;
    p.bass = !!bass;
    flushSync();
  }
  /** Show these dots ("string:fret" → Dot); every other cell is off and carries offLab's label. */
  set(dots: Map<string, Dot>, offLab: (m: Midi) => string): void {
    this.p.dots = dots;
    this.p.offLab = offLab;
    flushSync(); // the app measures and reads the neck straight after drawing it
  }
  /** Shapes under the dots: fret bands, rings, a route. */
  overlay(items?: OverlayItem[] | null): void {
    const sig = JSON.stringify(items || []);
    if (sig === this.ovSig) return;
    this.ovSig = sig;
    this.p.overlay = items || [];
    flushSync();
  }
}

export class KeysView {
  private p = $state({ lo: 0, hi: 0, dots: new Map<number, Dot>(), offLab: noLab });

  constructor(host: HTMLElement, onNote?: (m: Midi) => void) {
    host.addEventListener('click', e => {
      const g = (e.target as Element).closest<SVGElement>('[data-m]');
      if (g && onNote) onNote(+g.dataset.m!);
    });
    mount(Keys, { target: host, props: this.p });
  }
  /** The range of keys to draw, as MIDI notes. */
  build(lo: Midi, hi: Midi): void {
    if (this.p.lo === lo && this.p.hi === hi) return;
    this.p.lo = lo;
    this.p.hi = hi;
    flushSync();
  }
  set(dots: Map<number, Dot>, offLab: (m: Midi) => string): void {
    this.p.dots = dots;
    this.p.offLab = offLab;
    flushSync();
  }
}
