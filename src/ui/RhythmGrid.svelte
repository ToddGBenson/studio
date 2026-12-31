<!-- The custom chord rhythm: one box per 16th note, a block per chord, across the whole progression.
     The app repaints a clicked box itself and moves the playhead (the "now" class) while playing. -->
<script lang="ts">
  import type { RhythmGridProps } from './types';
  import Chips from './Chips.svelte';
  let { x, title, grid, blocks, fills }: RhythmGridProps = $props();
  import { level, isUp } from '../rhythm';
  const word = (v: number) => (level(v) === 2 ? 'accent' : v ? 'hit' : 'rest');
  // the guitar strums: each hit has an arrow underneath, down or up, that a click flips
  const strum = $derived(x === 'g');
</script>

<div class="crbox" id={x + 'rbox'}>
  <h3>{title} rhythm <small>your own pattern, across the whole progression</small></h3>
  <div class="crg scroll" id={x + 'rgrid'}>
    {#each blocks as b, ci}
      <div class={b.on ? 'crc on' : 'crc'} data-i={ci}>
        <div class="crh"><b>{b.numeral}</b> {b.name}</div>
        <div class="crs" style={'--n:' + b.pat.length}>
          {#each b.pat as v, i}
            <button
              class={'stp' + (v ? ' v' + level(v) : '') + (i % grid === 0 ? ' beat' : '')}
              data-a={x + 'rstep'}
              data-v={ci + '|' + i}
              data-k={ci + '|' + i}
              aria-label={`${b.name}, beat ${Math.floor(i / grid) + 1}${i % grid ? ', 16th ' + ((i % grid) + 1) : ''}: ${word(v)}`}
            ></button>
          {/each}
        </div>
        {#if strum}
          <div class="crs crd" style={'--n:' + b.pat.length}>
            {#each b.pat as v, i}
              <button
                class="dir"
                data-a={x + 'rdir'}
                data-v={ci + '|' + i}
                disabled={!v}
                aria-label={`${b.name}, beat ${Math.floor(i / grid) + 1}${i % grid ? ', 16th ' + ((i % grid) + 1) : ''}: strum direction`}
                title="Strum direction: click to flip"
              >
                {v ? (isUp(v, i) ? '↑' : '↓') : ''}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {:else}
      <span class="snone">Add chords to the progression first.</span>
    {/each}
  </div>
  <div class="crfill">
    <span class="ql">Start from</span>
    <div class="chips"><Chips action={x + 'rfill'} items={fills} /><button class="chip" data-a={x + 'rclear'} data-v="">Clear</button></div>
  </div>
  <p class="note">
    Each box is a 16th note; the marked boxes are the beats. Click a box to cycle rest → hit → accent.{#if strum}
      The arrow under a hit is its strum, down or up: hits on the beat start as downstrokes and the ones between as upstrokes; click an
      arrow to flip it.{/if} A hit rings until the next hit or the chord change, so one hit holds a chord and an empty first box delays it. The
    pattern is kept with each chord, and Undo on the Rehearsal page steps back through your edits.
  </p>
</div>
