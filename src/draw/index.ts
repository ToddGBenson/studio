// The drawing module as the not-yet-converted app knows it (window.ST.D).
import { esc, diagram, miniKeys } from './geometry';
import { NeckView, KeysView } from './views.svelte';

export const D = { esc, diagram, miniKeys, Neck: NeckView, Keys: KeysView };
export type Draw = typeof D;
