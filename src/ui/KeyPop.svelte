<!-- The pop-over under the session strip's key, on every page: the circle of fifths to choose the session key from
     (major keys outside, relative minors inside), the key in words, and the mode and tempo that go with it. -->
<script lang="ts">
  import type { KeyPopProps } from './types';
  import Circle from './Circle.svelte';
  import Select from './Select.svelte';
  import Staff from '../draw/Staff.svelte';
  let { open, circle, name, text, note, show, mode, modes, tempo, sig }: KeyPopProps = $props();
</script>

{#if open && circle}
  <div class="kcirc"><Circle {...circle} /></div>
  <div class="kside">
    <span class="tag">Session key</span>
    <h2>{name}</h2>
    <p>{text}</p>
    {#if note}<p class="why">{note}</p>{/if}
    {#if sig}<div class="scorebox ksig"><Staff score={sig} /></div>{/if}
    <div class="seg" role="group" aria-label="What the circle shows">
      <button class={show === 'chords' ? 'chip on' : 'chip'} data-a="kshow" data-v="chords" aria-pressed={show === 'chords'}>
        Chords in key
      </button>
      <button class={show === 'sig' ? 'chip on' : 'chip'} data-a="kshow" data-v="sig" aria-pressed={show === 'sig'}>Signature</button>
    </div>
    <label class="fld">Mode <Select id="kpmode" action="pmode" label="Mode" value={mode} options={modes} /></label>
    <label class="fld">
      Tempo <input id="kptempo" type="range" min="50" max="200" value={tempo} data-a="ptempo" aria-label="Tempo" /><b class="ptv">
        {tempo}
      </b>
    </label>
    <p class="why">Tap a key to set it: a major key outside, its relative minor inside. The chords in the strip move with it.</p>
    <button class="btn" data-a="keypop" data-v="">Done</button>
  </div>
{/if}
