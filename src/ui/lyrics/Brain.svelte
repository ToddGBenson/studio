<!-- The Brainstorm tab: quick entries (words, images, phrases, questions) added with Enter. Each can be tagged, starred,
     moved up or down, removed, and sent into the song: to its scraps, as a line of the section the writer is in, or to the title bank. -->
<script lang="ts">
  import * as SG from '../../songs';
  import { song, edit, hereSection, addTitle, toast } from './ui.svelte';
  let typed = $state('');
  let tag = $state('');
  let open = $state(-1);
  const here = $derived(SG.sectionNames(song())[hereSection()]);
  function add(): void {
    if (!typed.trim()) return;
    if (edit(() => SG.addIdea(song(), typed, tag))) typed = '';
    else toast('That is in the list already, or the list is full');
  }
</script>

<div class="lyp">
  <div class="lyadd">
    <input
      type="text"
      maxlength={SG.SONG_MAX.idea}
      placeholder="A word, an image, a question… then Enter"
      aria-label="A new brainstorm entry"
      bind:value={typed}
      onkeydown={e => e.key === 'Enter' && add()}
    />
    <select bind:value={tag} aria-label="Tag for the new entry">
      {#each SG.IDEA_TAGS as t (t[0])}<option value={t[0]}>{t[1]}</option>{/each}
    </select>
  </div>
  {#if !song().ideas.length}
    <p class="nbnote">Nothing yet. Empty your head here before you write: nothing in this list has to be good.</p>
  {/if}
  <ul class="lyideas">
    {#each song().ideas as x, i (i + x.t)}
      <li class={x.star ? 'star' : ''}>
        <button
          class={x.star ? 'nbstar on' : 'nbstar'}
          aria-pressed={x.star}
          aria-label={x.star ? 'Starred' : 'Star this'}
          onclick={() => edit(() => SG.starIdea(song(), i))}
        >
          {x.star ? '★' : '☆'}
        </button>
        <button class="lyidea" aria-expanded={open === i} onclick={() => (open = open === i ? -1 : i)}>
          {x.t}{#if x.tag}<small>{(SG.IDEA_TAGS.find(t => t[0] === x.tag) || ['', ''])[1]}</small>{/if}
        </button>
        <button class="nbx" aria-label={'Remove ' + x.t} onclick={() => (edit(() => SG.dropIdea(song(), i)), (open = -1))}>×</button>
        {#if open === i}
          <div class="lyiacts">
            <select value={x.tag} aria-label="Tag" onchange={e => edit(() => SG.tagIdea(song(), i, e.currentTarget.value))}>
              {#each SG.IDEA_TAGS as t (t[0])}<option value={t[0]} selected={t[0] === x.tag}>{t[1]}</option>{/each}
            </select>
            <button
              class="chip"
              disabled={i === 0}
              aria-label="Move up"
              onclick={() => (edit(() => SG.moveIdea(song(), i, -1)), (open = i - 1))}
            >
              ↑
            </button>
            <button
              class="chip"
              disabled={i === song().ideas.length - 1}
              aria-label="Move down"
              onclick={() => (edit(() => SG.moveIdea(song(), i, 1)), (open = i + 1))}
            >
              ↓
            </button>
            <button class="chip" onclick={() => edit(() => SG.ideaToScrap(song(), i)) || toast('That is among the scraps already')}>
              To scraps
            </button>
            <button class="chip" onclick={() => edit(() => SG.putLine(song(), hereSection(), x.t)) || toast(`${here} has no room for it`)}>
              As a line in {here}
            </button>
            <button class="chip" onclick={() => addTitle(x.t) && toast('Added to the title bank')}>As a title idea</button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  {#if song().ideas.length}<p class="nbnote">Tap an entry to tag it, move it or send it into the song.</p>{/if}
</div>
