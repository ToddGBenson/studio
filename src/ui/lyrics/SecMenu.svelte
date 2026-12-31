<!-- A section's menu: what it aims for, a new section under it, its kind, its place in the song, a repeat or a copy of it,
     its note, and taking it out of the song (asked once more, in the page). -->
<script lang="ts">
  import type { SecView } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, edit, toast } from './ui.svelte';
  let { s, label = 'Section' }: { s: SecView; label?: string } = $props();
  const open = $derived(ui.menu === s.id);
  const full = (): void => toast('The song has as many sections as it can hold');
  const shut = (): void => {
    ui.menu = '';
  };
</script>

<div class="lymenuwrap">
  <button class={open ? 'chip on' : 'chip'} aria-expanded={open} onclick={() => ((ui.menu = open ? '' : s.id), (ui.confirm = ''))}>
    {label}
  </button>
  {#if open}
    <div class="lymenu" role="group" aria-label={`${s.name}: section menu`}>
      {#if !s.rep}
        <div class="lymrow">
          <label>
            Rhyme
            <input
              type="text"
              maxlength="24"
              placeholder="ABAB"
              value={s.wantScheme}
              aria-label="The rhyme scheme this section aims for"
              oninput={e => edit(() => SG.setTarget(song(), s.si, 'scheme', e.currentTarget.value))}
            />
          </label>
          <label>
            Syllables
            <input
              type="text"
              maxlength="60"
              placeholder="8-6-8-6"
              value={s.wantSyl}
              aria-label="The syllable count each line aims for"
              onchange={e => edit(() => SG.setTarget(song(), s.si, 'syl', e.currentTarget.value))}
            />
          </label>
        </div>
      {/if}
      <small>Add below</small>
      <div class="nbwords">
        {#each SG.KINDS as k (k[0])}
          <button
            class="chip"
            onclick={() => {
              const i = SG.addSection(song(), k[0], s.si);
              if (i < 0) return full();
              edit(() => ({ id: song().sections[i].lines[0].id, at: 0 }));
              ui.card = i;
              shut();
            }}
          >
            {k[1]}
          </button>
        {/each}
      </div>
      <div class="lymrow">
        <label>
          Kind
          <select
            value={s.kind}
            aria-label="The kind of section"
            onchange={e => edit(() => SG.setKind(song(), s.si, e.currentTarget.value))}
          >
            {#each SG.KINDS as k (k[0])}<option value={k[0]} selected={k[0] === s.kind}>{k[1]}</option>{/each}
          </select>
        </label>
        {#if s.kind === 'other'}
          <label>
            Called
            <input
              type="text"
              maxlength={SG.SONG_MAX.label}
              placeholder="Tag"
              value={s.label}
              aria-label="This section’s name"
              oninput={e => edit(() => SG.setField(song(), s.si, 'label', e.currentTarget.value))}
            />
          </label>
        {/if}
      </div>
      <div class="lymacts">
        <button class="chip" disabled={s.si === 0} onclick={() => edit(() => (ui.card = SG.moveSection(song(), s.si, -1)))}>Move up</button>
        <button
          class="chip"
          disabled={s.si >= song().sections.length - 1}
          onclick={() => edit(() => (ui.card = SG.moveSection(song(), s.si, 1)))}
        >
          Move down
        </button>
        <button
          class="chip"
          title="The same words again: it follows every change"
          onclick={() => (SG.repeatSection(song(), s.si) < 0 ? full() : (edit(() => true), shut()))}
        >
          Repeat below
        </button>
        <button
          class="chip"
          title="A copy with words of its own"
          onclick={() => (SG.dupSection(song(), s.si) < 0 ? full() : (edit(() => true), shut()))}
        >
          Duplicate below
        </button>
        <button class="chip" onclick={() => ((ui.noteOf = 'sec:' + s.id), shut())}>Note</button>
      </div>
      {#if ui.confirm === 'sec:' + s.id}
        <p class="lyask">
          Remove {s.name}{s.written && !s.rep ? ` and its ${s.written} ${s.written === 1 ? 'line' : 'lines'}` : ''} from the song?
          <button
            class="chip"
            onclick={() => {
              edit(() => SG.removeSection(song(), s.si));
              ui.confirm = '';
              ui.sel = null;
              ui.card = Math.max(0, Math.min(ui.card, song().sections.length - 1));
              shut();
            }}
          >
            Remove
          </button>
          <button class="chip" onclick={() => (ui.confirm = '')}>Keep</button>
        </p>
      {:else}
        <button class="chip lyrm" onclick={() => (ui.confirm = 'sec:' + s.id)}>Remove from the song…</button>
      {/if}
    </div>
  {/if}
</div>
