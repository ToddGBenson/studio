<!-- An arpeggio of your own writing, on show on the Arpeggios page. It is drawn in two parts, so that the instrument
     stays where it is while notes are added. Above the instrument: being written, its name, Save, Undo last, Clear and
     Cancel; saved and on show, Edit, Duplicate and Delete (which asks first); and when it was written for another
     instrument or tuning it says so, with a button that sets the instrument up for it. Under the instrument (under):
     the notes in the order they are played (tap one to make it the root, give it a finger or remove it) and a line of help. -->
<script lang="ts">
  import type { SheetBarProps } from './types';
  let { p, under = false }: { p: SheetBarProps | null; under?: boolean } = $props();
</script>

{#if p && !under}
  <div class="sheet" aria-label="Your arpeggio">
    {#if p.problem}<p class="shwarn" role="status">This arpeggio cannot be shown here. {p.problem}</p>{/if}
    <div class="shrow">
      {#if p.fix}<button class="btn" data-a="shtfit" data-v="">{p.fix}</button>{/if}
      {#if p.edit}
        <label class="fld">
          Name <input
            id="shtname"
            type="text"
            maxlength="48"
            value={p.name}
            placeholder={p.placeholder}
            data-a="shtname"
            autocomplete="off"
          />
        </label>
        <button
          class="btn pri"
          data-a="shtsave"
          data-v=""
          disabled={!p.canSave}
          title={p.canSave ? undefined : 'Write at least two notes first'}
        >
          Save
        </button>
        <button class="chip" data-a="shtundo" data-v="" disabled={!p.canUndo}>Undo last</button>
        <button class="chip" data-a="shtclear" data-v="" disabled={!p.canUndo}>Clear</button>
        <button class="chip" data-a="shtcancel" data-v="">{p.saved ? 'Cancel' : 'Discard'}</button>
      {:else if p.ask}
        <span class="shask" role="alert">Delete “{p.name}”? It cannot be brought back.</span>
        <button class="btn" data-a="shtdelete" data-v="">Delete</button>
        <button class="chip" data-a="shtkeep" data-v="">Keep</button>
      {:else}
        <button class="chip" data-a="shtedit" data-v="" disabled={!!p.problem}>Edit or rename</button>
        <button class="chip" data-a="shtdup" data-v="">Duplicate</button>
        <button class="chip" data-a="shtask" data-v="">Delete</button>
      {/if}
    </div>
  </div>
{:else if p && (p.notes.length || p.note)}
  <div class="sheet shunder" aria-label="The notes of your arpeggio">
    {#if p.notes.length}
      <div class="shnotes" role="group" aria-label="The notes in the order they are played">
        {#each p.notes as n (n.i)}
          <svelte:element
            this={p.edit ? 'button' : 'span'}
            class={['shn', n.k, n.on && 'on', n.now && 'now', n.root && 'root']}
            data-a={p.edit ? 'shtsel' : undefined}
            data-v={p.edit ? n.i : undefined}
            aria-pressed={p.edit ? n.on : undefined}
            title={p.edit ? 'Note ' + n.n + ': make it the root, give it a finger or remove it' : undefined}
          >
            <b>{n.n}</b><span>{n.name}</span><small>{n.root ? 'root' : n.iv}</small>{#if n.finger}<i title="finger">{n.finger}</i>{/if}
          </svelte:element>
        {/each}
      </div>
    {/if}
    {#if p.pick}
      <div class="shrow shpick">
        <span class="shlab">{p.pick.label}</span>
        <button class="chip" data-a="shtroot" data-v="" disabled={p.pick.root}>
          {p.pick.root ? 'It is the root' : 'Make it the root'}
        </button>
        <div class="seg shfing" role="group" aria-label="Finger">
          <span>Finger</span>
          {#each p.pick.fingers as f (f.value)}<button
              class={f.on ? 'chip on' : 'chip'}
              data-a="shtfing"
              data-v={f.value}
              aria-pressed={f.on}
            >
              {f.label}
            </button>{/each}
        </div>
        <button class="chip" data-a="shtdel" data-v="">Remove</button>
      </div>
    {/if}
    {#if p.note}<p class="note">{p.note}</p>{/if}
  </div>
{/if}
