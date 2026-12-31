<!-- The Arpeggios page has no panel: the arpeggio, its position and its width are the dropdowns above the instrument.
     This shows only while you build an arpeggio of your own (started from the Repertoire). -->
<script lang="ts">
  import type { ArpsPanelProps } from './types';
  let p: ArpsPanelProps = $props();
</script>

{#if p.active && p.builder}
  <section class="band" data-tab="create">
    <div class="wrap">
      <h2>{p.builder.editing ? 'Edit arpeggio' : 'Create an arpeggio'}</h2>
      <label class="fld wide">
        Name <input
          id="bname"
          type="text"
          maxlength="32"
          value={p.builder.name}
          placeholder="e.g. Lydian sparkle"
          data-a="bname"
          autocomplete="off"
        />
      </label>
      <div class="ivgrid">
        <span class="chip on k1 fixed">1</span>
        {#each p.builder.ivs as c (c.value)}<button class={c.on ? 'chip on' : 'chip'} data-a="btog" data-v={c.value} aria-pressed={c.on}>
            {c.label}
          </button>{/each}
      </div>
      <p class="note">{p.builder.note}</p>
      <div class="chips">
        <button class="chip" data-a="bsave" data-v="" disabled={!p.builder.canSave}>Save arpeggio</button>
        <button class="chip" data-a="bcancel" data-v="">Cancel</button>
      </div>
    </div>
  </section>
{/if}
