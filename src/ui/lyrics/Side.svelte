<!-- The side panel of every lyric view: Words, Notes, Brainstorm and Scraps (the Board adds Rhyme families and the
     Notebook's older tools). Beside the lyric on a wide screen; on a phone a sheet that opens over it and closes with ×. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ui } from './ui.svelte';
  import Words from './Words.svelte';
  import Notes from './Notes.svelte';
  import Brain from './Brain.svelte';
  import Scraps from './Scraps.svelte';
  import Fams from './Fams.svelte';
  let { tabs = ['words', 'notes', 'brain', 'scraps'], tools }: { tabs?: string[]; tools?: Snippet } = $props();
  const NAMES: Record<string, string> = {
    words: 'Words',
    notes: 'Notes',
    brain: 'Brainstorm',
    scraps: 'Scraps',
    fams: 'Rhyme families',
    tools: 'Tools'
  };
  const tab = $derived(tabs.includes(ui.side) ? ui.side : tabs[0]);
</script>

<div class="lybar seg" role="group" aria-label="Open a panel">
  {#each tabs as t (t)}
    <button class="chip" onclick={() => ((ui.side = t), (ui.sheet = true))}>{NAMES[t]}</button>
  {/each}
</div>
<aside class={ui.sheet ? 'lyside open' : 'lyside'} aria-label="Words, notes and brainstorm">
  <div class="lysidehead">
    <div class="seg lytabs" role="group" aria-label="Panel">
      {#each tabs as t (t)}
        <button class={tab === t ? 'chip on' : 'chip'} aria-pressed={tab === t} onclick={() => (ui.side = t)}>{NAMES[t]}</button>
      {/each}
    </div>
    <button class="nbx lyclose" aria-label="Close the panel" onclick={() => (ui.sheet = false)}>×</button>
  </div>
  {#if tab === 'words'}
    <Words />
  {:else if tab === 'notes'}
    <Notes />
  {:else if tab === 'brain'}
    <Brain />
  {:else if tab === 'scraps'}
    <Scraps />
  {:else if tab === 'fams'}
    <Fams />
  {:else if tab === 'tools' && tools}
    {@render tools()}
  {/if}
</aside>
