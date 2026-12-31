<!-- The Words tab: for the word tapped in the lyric (or typed here), its rhymes by syllable count, its near rhymes, the
     sensory lists and the words kept with the song. A word tapped in a list can be put in the line in place of the
     selected word (the line as it was is kept as a version), kept with the song, or looked up in its turn. -->
<script lang="ts">
  import { wordLists, SENSES } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, dict, edit, selLine, toast } from './ui.svelte';
  const TABS = [
    ['rhymes', 'Rhymes'],
    ['near', 'Near'],
    ['sensory', 'Sensory'],
    ['kept', 'Kept']
  ];
  const lists = $derived(ui.word.trim() ? wordLists(dict(), ui.word) : null);
  const kept = $derived(new Set(song().rhymes));
  const groups = $derived(
    ui.wordTab === 'kept'
      ? [{ label: '', words: song().rhymes.slice() }]
      : ui.wordTab === 'sensory'
        ? [{ label: '', words: (SENSES.find(x => x[0] === ui.sense) || SENSES[0])[2] }]
        : lists
          ? ui.wordTab === 'near'
            ? lists.near
            : lists.rhymes
          : []
  );
  const target = $derived.by(() => {
    const l = selLine(),
      s = ui.sel;
    return l && s && s.to > s.from && s.to <= l.t.length ? l.t.slice(s.from, s.to) : '';
  });
  function put(): void {
    const s = ui.sel,
      w = ui.pick;
    if (!s || !target) return;
    if (edit(() => SG.swapWord(song(), s.si, s.li, s.from, s.to, w))) {
      ui.sel = { ...s, to: s.from + w.length, caret: s.from + w.length };
      ui.pick = '';
    }
  }
  function keep(): void {
    const r = SG.keepWord(song(), ui.pick);
    if (r === null) toast('That cannot be kept: it is not one word, or the song keeps as many as it can');
    else edit(() => true);
  }
</script>

<div class="lyp">
  <label class="lyfor">
    Words for
    <input
      type="text"
      maxlength="40"
      placeholder="tap a word, or type one"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      value={ui.word}
      oninput={e => ((ui.word = e.currentTarget.value), (ui.pick = ''))}
    />
  </label>
  <div class="seg lytabs" role="group" aria-label="Word list">
    {#each TABS as t (t[0])}
      <button class={ui.wordTab === t[0] ? 'chip on' : 'chip'} aria-pressed={ui.wordTab === t[0]} onclick={() => (ui.wordTab = t[0])}>
        {t[1]}
      </button>
    {/each}
  </div>
  {#if ui.wordTab === 'sensory'}
    <div class="seg" role="group" aria-label="Sense">
      {#each SENSES as s (s[0])}
        <button class={ui.sense === s[0] ? 'chip on' : 'chip'} aria-pressed={ui.sense === s[0]} onclick={() => (ui.sense = s[0])}>
          {s[1]}
        </button>
      {/each}
    </div>
  {:else if ui.wordTab !== 'kept'}
    {#if !dict()}
      <p class="nbnote">Loading the dictionary…</p>
    {:else if !ui.word.trim()}
      <p class="nbnote">Tap a word in the lyric, or type one above.</p>
    {:else if lists && !lists.known}
      <p class="nbnote warn">“{ui.word}” is not in the dictionary. Try a word that sounds like it.</p>
    {:else if !groups.length}
      <p class="nbnote">{ui.wordTab === 'near' ? 'No near rhymes' : 'No perfect rhymes'} in the dictionary for this one.</p>
    {/if}
  {:else if !song().rhymes.length}
    <p class="nbnote">No words kept with this song yet. Tap a word in a list, then Keep.</p>
  {/if}
  {#each groups as g (g.label)}
    <div class="lygroup">
      {#if g.label}<small>{g.label}</small>{/if}
      <div class="nbwords">
        {#each g.words as w (w)}
          <button
            class={['chip', kept.has(w) && 'kept', ui.pick === w && 'on']}
            aria-pressed={ui.pick === w}
            onclick={() => (ui.pick = ui.pick === w ? '' : w)}
          >
            {w}
          </button>
        {/each}
      </div>
    </div>
  {/each}
  {#if ui.pick}
    <div class="lypick">
      <b>{ui.pick}</b>
      <button class="btn" disabled={!target} onclick={put} title={target ? '' : 'Tap the word to replace in the lyric first'}>
        {target ? `Put it in place of “${target}”` : 'Put it in the line'}
      </button>
      <button class="chip" onclick={keep}>{kept.has(ui.pick) ? 'Let it go' : 'Keep with the song'}</button>
      <button class="chip" onclick={() => ((ui.word = ui.pick), (ui.pick = ''), (ui.wordTab = 'rhymes'))}>Its rhymes</button>
    </div>
  {:else}
    <p class="nbnote">Tap a word in a list to put it in the line or keep it with the song. Kept words are ringed.</p>
  {/if}
</div>
