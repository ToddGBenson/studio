<!-- Rhyme families: pick the key words of the song and collect the rhymes of each before they are needed. A word tapped
     is kept with the song (or let go). -->
<script lang="ts">
  import { family, tokens } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, dict, edit, toast } from './ui.svelte';
  let typed = $state('');
  const fams = $derived(song().fams.map(w => family(dict(), w)));
  const kept = $derived(new Set(song().rhymes));
  /** the last words of the lines written so far: the likeliest key words */
  const ends = $derived.by(() => {
    const out: string[] = [];
    song().sections.forEach(x =>
      x.lines.forEach(l => {
        const ts = tokens(l.t),
          w = ts.length ? ts[ts.length - 1].t.toLowerCase() : '';
        if (w && !out.includes(w) && !song().fams.includes(w)) out.push(w);
      })
    );
    return out.slice(0, 12);
  });
  function add(w: string): void {
    if (!w.trim()) return;
    if (edit(() => SG.famWord(song(), w))) typed = '';
    else toast('One word at a time, and no more than a dozen families');
  }
</script>

<div class="lyp">
  <div class="lyadd">
    <input
      type="text"
      maxlength="40"
      placeholder="A key word, then Enter"
      aria-label="A key word to collect rhymes for"
      autocapitalize="off"
      bind:value={typed}
      onkeydown={e => e.key === 'Enter' && add(typed)}
    />
  </div>
  {#if ends.length}
    <div class="lygroup">
      <small>From your line endings</small>
      <div class="nbwords">
        {#each ends as w (w)}<button class="chip" onclick={() => add(w)}>+ {w}</button>{/each}
      </div>
    </div>
  {/if}
  {#if !fams.length}
    <p class="nbnote">Pick the words the song turns on. Each gets its family of rhymes; tap the ones worth keeping.</p>
  {/if}
  {#each fams as f (f.word)}
    <div class="lyfam">
      <div class="lyfamh">
        <b>{f.word}</b>
        <button class="chip" onclick={() => ((ui.word = f.word), (ui.wordTab = 'rhymes'), (ui.side = 'words'))}>All its rhymes</button>
        <button class="nbx" aria-label={'Remove the family of ' + f.word} onclick={() => edit(() => SG.famWord(song(), f.word))}>×</button>
      </div>
      {#if !dict()}
        <p class="nbnote">Loading the dictionary…</p>
      {:else if !f.known}
        <p class="nbnote warn">Not in the dictionary.</p>
      {:else if !f.words.length}
        <p class="nbnote">No perfect rhymes: keep it inside the line.</p>
      {/if}
      <div class="nbwords">
        {#each f.words as w (w)}
          <button
            class={kept.has(w) ? 'chip kept' : 'chip'}
            aria-pressed={kept.has(w)}
            onclick={() => (SG.keepWord(song(), w) === null ? toast('The song keeps as many words as it can') : edit(() => true))}
          >
            {w}
          </button>
        {/each}
      </div>
    </div>
  {/each}
  <p class="nbnote">{song().rhymes.length} {song().rhymes.length === 1 ? 'word' : 'words'} kept with this song.</p>
</div>
