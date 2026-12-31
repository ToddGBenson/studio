<!-- "Save this scale / arpeggio" and the list of saved shapes. Shared by the Scales and Arpeggios pages:
     a saved shape keeps the root, instrument, tuning, position and exactly which notes are on. -->
<script lang="ts">
  import type { SavedShapesProps } from './types';
  let { kind, savedAs, name, placeholder, canSave, list, hidden = false }: SavedShapesProps & { hidden?: boolean } = $props();
</script>

<section class="band" data-tab="saved" {hidden}>
  <div class="wrap cols">
    <div>
      <h2>Save this {kind === 'scale' ? 'scale' : 'arpeggio'}</h2>
      <p class="note">
        Keeps the root, instrument, tuning, position{kind === 'scale' ? ', fingering system' : ''} and exactly which notes are on, so your own
        fingering comes back as you left it. Saved shapes are listed on both the Scales and Arpeggios pages.
      </p>
      {#if savedAs}<p class="note">This is saved as <b>{savedAs}</b>.</p>{/if}
      <label class="fld wide">
        Name <input id="shname" type="text" maxlength="48" value={name} {placeholder} data-a="shname" autocomplete="off" />
      </label>
      <div class="chips">
        <button
          class="chip"
          data-a="shsave"
          data-v={kind}
          disabled={!canSave}
          title={canSave ? undefined : 'Save the arpeggio you are building first'}
        >
          Save
        </button>
      </div>
    </div>
    <div>
      <h2>Your saved scales &amp; arpeggios</h2>
      {#if list.length}
        <ul class="saved shapes">
          {#each list as o (o.id)}
            <li class={o.current ? 'cur' : ''}>
              <button class="link" data-a="shload" data-v={o.id} title="Open it">{o.name}</button>
              <small><b class="kb">{o.kindLabel}</b> {o.title} · {o.desc}</small>
              <span><button class="mini-b" data-a="shdel" data-v={o.id}>Delete</button></span>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">
          Nothing saved yet. Set up a scale or arpeggio — a position, a fingering system, notes switched off — then save it here. Saved
          shapes are kept in this browser.
        </p>
      {/if}
    </div>
  </div>
</section>
