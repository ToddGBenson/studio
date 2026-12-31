<!-- Under the chord diagram on the Chords page: every voicing of the chord, and the scales that fit it.
     (Chord type, neck region, strings and options are above, beside the roots.) The little diagrams are drawn by draw/geometry. -->
<script lang="ts">
  import type { ChordsPanelProps } from './types';
  import Chips from './Chips.svelte';
  let p: ChordsPanelProps = $props();
  const off = (tab: string) => !p.shown.includes(tab);
</script>

{#if p.active}
  <section class="band alt" data-tab="voicings" hidden={off('voicings')}>
    <div class="wrap">
      {#if p.fretted}
        <h2>
          {p.cards.length} voicing{p.cards.length === 1 ? '' : 's'}
          <small>{p.tuningName} tuning · tap one to hear it and show it above</small>
        </h2>
        {#if !p.cards.length}<p class="empty">
            No playable voicing with these choices — try another neck region or string set above, or turn on inversions.
          </p>{/if}
        <div class="vgrid">
          {#each p.cards as v (v.value)}
            <button class={v.on ? 'vcard on' : 'vcard'} data-a="vsel" data-v={v.value} aria-label={v.aria}>
              {@html v.html}<span>{v.label}</span><small>{v.small}</small>
            </button>
          {/each}
        </div>
      {:else}
        <h2>Keyboard voicings</h2>
        <div class="vgrid keysv">
          {#each p.cards as v (v.value)}
            <button class={v.on ? 'vcard on' : 'vcard'} data-a="kv" data-v={v.value}>
              {@html v.html}<span>{v.label}</span><small>{v.small}</small>
            </button>
          {/each}
        </div>
      {/if}
      <div class="fitrow">
        <span class="ql">Scales that fit {p.chordName}</span>
        <div class="chips">
          {#if p.fits.length}<Chips action="toscale" items={p.fits} />{:else}<p class="empty">
              No stock scale contains every note of this chord.
            </p>{/if}
        </div>
      </div>
    </div>
  </section>
{/if}
