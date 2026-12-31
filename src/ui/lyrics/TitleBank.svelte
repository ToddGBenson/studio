<!-- The title bank, small: the titles kept (star, use as this song's title, remove), a box to add one, and phrases
     pulled from this song's own lines. The full bank, with its prompts, is under the Board's Tools. -->
<script lang="ts">
  import * as NB from '../../notebook';
  import * as SG from '../../songs';
  import { song, prefs, setPref, edit, addTitle } from './ui.svelte';
  let typed = $state('');
  const phrases = $derived(
    NB.titlePhrases(SG.wordsText(song()), 8).filter(t => !prefs().titles.some(x => x.t.toLowerCase() === t.toLowerCase()))
  );
</script>

<div class="lyp lytitles">
  <div class="lyadd">
    <input
      type="text"
      maxlength="120"
      placeholder="Add a title, then press Enter"
      aria-label="A new title"
      bind:value={typed}
      onkeydown={e => e.key === 'Enter' && addTitle(typed) && (typed = '')}
    />
  </div>
  {#if !prefs().titles.length}<p class="nbnote">No titles yet. A title is often the fastest way in.</p>{/if}
  <ul class="lyideas">
    {#each prefs().titles as t, i (i + t.t)}
      <li>
        <button
          class={t.star ? 'nbstar on' : 'nbstar'}
          aria-pressed={t.star}
          aria-label={t.star ? 'Starred' : 'Star this title'}
          onclick={() => setPref(p => (p.titles[i].star = !t.star))}
        >
          {t.star ? '★' : '☆'}
        </button>
        <button
          class="lyidea"
          title="Make it this song’s title"
          onclick={() => edit(() => ((song().name = t.t.slice(0, SG.SONG_MAX.name)), true))}
        >
          {t.t}{#if song().name === t.t}<small>this song</small>{/if}
        </button>
        <button class="nbx" aria-label={'Remove ' + t.t} onclick={() => setPref(p => p.titles.splice(i, 1))}>×</button>
      </li>
    {/each}
  </ul>
  {#if prefs().titles.length}<p class="nbnote">Tap a title to give it to this song.</p>{/if}
  {#if phrases.length}
    <div class="lygroup">
      <small>Pulled from your lyric</small>
      <div class="nbwords">
        {#each phrases as t (t)}<button class="chip" onclick={() => addTitle(t)}>{t}</button>{/each}
      </div>
    </div>
  {/if}
</div>
