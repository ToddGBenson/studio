<!-- Under the instrument on the Jam page: the written part on show (worked out in jamparts.ts). A bass line as staff and
     tab; chords as a card for each chord (a chord box or a small keyboard) with the rhythm, a box to a sixteenth;
     arpeggios as each chord's notes. The chord sounding, and the note or hit sounding, are lit. -->
<script lang="ts">
  import type { JamPartsProps } from './types';
  import Staff from '../draw/Staff.svelte';
  let p: JamPartsProps = $props();
</script>

<div class="jp" aria-label={p.title}>
  <p class="jph">
    <b>{p.title}</b>
    {#if p.name}<span>{p.name}</span>{/if}
    {#if p.tag}<i class={p.tag === 'preset' ? 'jptag' : 'jptag gen'}>{p.tag}</i>{/if}
    {#if p.where}<small>{p.where}</small>{/if}
  </p>
  {#if p.score}<div class="scorebox scroll"><Staff score={p.score} /></div>{/if}
  {#if p.cards.length}
    <div class="jpcards">
      {#each p.cards as c (c.sel)}
        <button class={c.on ? 'jpcard on' : 'jpcard'} data-a="isel" data-v={c.sel} aria-pressed={c.on}>
          <b>{c.name}</b>
          <span class="jpsvg">{@html c.svg}</span>
          <small>{c.sub}</small>
        </button>
      {/each}
    </div>
  {/if}
  {#if p.rhythm}
    <div class="jprh" role="img" aria-label="{p.rhythm.label}, a box to a sixteenth">
      {#each p.rhythm.bars as bar, bi (bi)}
        <div class="jpbar">
          <span class="jprl">{p.rhythm.label}</span>
          {#each bar.cols as c}<i class={['jpc hit', c.beat && 'beat', c.now && 'now', c.acc && 'acc', c.mark && 'on']}>{c.mark}</i>{/each}
          <span class="jprl">Count</span>
          {#each bar.cols as c}<i class={['jpc cnt', c.beat && 'beat', c.now && 'now']}>{c.count}</i>{/each}
        </div>
      {/each}
    </div>
  {/if}
  {#if p.tones.length}
    <div class="jptones">
      {#each p.tones as t (t.sel)}
        <button class={t.on ? 'jptone on' : 'jptone'} data-a="isel" data-v={t.sel} aria-pressed={t.on}>
          <b>{t.name}</b><span>{t.notes}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if p.note}<p class="jpnote">{p.note}</p>{/if}
</div>
