<!-- Where the band is in the song: "You are here: Chorus 2, bar 6 of 8 · next: Bridge". -->
<script lang="ts">
  import { whereText, playing, here } from './sm.svelte';
  const w = $derived(whereText());
</script>

<p class="smwhere" aria-live="off">
  {#if w && w.phase === 'count'}
    Counting in: <b>{w.name}</b> next
  {:else if w && w.phase === 'end'}
    The last chord
  {:else if w}
    You are here: <b>{w.name}</b>, bar <b>{w.bar}</b> of {w.of}{w.time ? ' · ' + w.time : ''} · next: <b>{w.next}</b>
  {:else if playing() && !here()}
    Another song is playing: Play starts this one.
  {:else}
    Stopped. Play starts the song; a section’s “Play from here” starts there.
  {/if}
</p>
