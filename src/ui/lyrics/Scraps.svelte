<!-- The Scraps tab: loose lines and images. A song has its own; the bin belongs to no song and is there for all of them.
     Use puts a scrap in the first empty line of the section the writer is in. -->
<script lang="ts">
  import * as SG from '../../songs';
  import { song, book, edit, hereSection, toast } from './ui.svelte';
  let typed = $state('');
  let tag = $state('line');
  let where = $state('song');
  const here = $derived(SG.sectionNames(song())[hereSection()]);
  const tagName = (t: string): string => (SG.SCRAP_TAGS.find(x => x[0] === t) || SG.SCRAP_TAGS[1])[1];
  function add(): void {
    if (!typed.trim()) return;
    const ok = where === 'bin' ? SG.addScrap(book().bin, typed, tag, SG.SONG_MAX.bin) : SG.addScrap(song().scraps, typed, tag);
    if (ok) {
      edit(() => true);
      typed = '';
    } else toast('That scrap is there already, or the list is full');
  }
</script>

{#snippet list(items: SG.Scrap[], bin: boolean)}
  <ul class="lyscraps">
    {#each items as x, i (i + x.t)}
      <li>
        <span>{x.t}</span>
        <div class="lysacts">
          <small class="lytag">{tagName(x.tag)}</small>
          <button
            class="chip"
            onclick={() => edit(() => SG.useScrap(song(), items, i, hereSection())) || toast(`${here} has no room for it`)}
          >
            Use in {here}
          </button>
          <button
            class="chip"
            onclick={() =>
              edit(() =>
                bin ? SG.moveScrap(items, i, song().scraps, SG.SONG_MAX.scraps) : SG.moveScrap(items, i, book().bin, SG.SONG_MAX.bin)
              ) || toast('It is there already, or that list is full')}
          >
            {bin ? 'To this song' : 'To the bin'}
          </button>
          <button class="nbx" aria-label={'Remove ' + x.t} onclick={() => edit(() => (items.splice(i, 1), true))}>×</button>
        </div>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="lyp">
  <div class="lyadd">
    <input
      type="text"
      maxlength={SG.SONG_MAX.scrap}
      placeholder="Add a scrap, then press Enter"
      aria-label="A new scrap"
      bind:value={typed}
      onkeydown={e => e.key === 'Enter' && add()}
    />
    <select bind:value={tag} aria-label="Kind of scrap">
      {#each SG.SCRAP_TAGS as t (t[0])}<option value={t[0]}>{t[1]}</option>{/each}
    </select>
    <select bind:value={where} aria-label="Where to keep it">
      <option value="song">This song</option>
      <option value="bin">The bin</option>
    </select>
  </div>
  <h3 class="lyh">This song</h3>
  {#if song().scraps.length}
    {@render list(song().scraps, false)}
  {:else}
    <p class="nbnote">No scraps for this song yet: lines and images that have no place in it so far.</p>
  {/if}
  <h3 class="lyh">The bin <small>for any song</small></h3>
  {#if book().bin.length}
    {@render list(book().bin, true)}
  {:else}
    <p class="nbnote">Empty. Overheard lines and stray images wait here until a song wants one.</p>
  {/if}
</div>
