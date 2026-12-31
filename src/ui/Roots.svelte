<!-- The row above the neck: the twelve roots (or the key, on Progressions), then the dropdowns that choose
     what is on the neck. Clicking the lit root again switches its spelling (C♯ / D♭).
     The Reading page starts the row with its Learn / Practise switch. -->
<script lang="ts">
  import type { RootsProps } from './types';
  import Select from './Select.svelte';
  let { show, label, roots, selects, toggles, formula, modes }: RootsProps = $props();
</script>

{#if show}
  {#if modes}
    <div class="seg rmodes" role="group" aria-label={modes.label}>
      {#each modes.items as m (m.value)}
        <button class={m.on ? 'chip on' : 'chip'} data-a={m.action} data-v={m.value} aria-pressed={m.on}>{m.label}</button>
      {/each}
    </div>
  {/if}
  {#if roots.length}
    <div class="rbtns scroll">
      <span class="rl">{label}</span>
      {#each roots as r (r.pc)}
        <button class={['root', r.on && 'on', r.alt && 'alt']} data-a="root" data-v={r.pc} title={r.title}>{r.name}</button>
      {/each}
    </div>
  {/if}
  {#if formula.length}
    <div class="formula rformula" aria-label="Formula">
      {#each formula as f}<span class={f.k}>
          <b>{f.iv}</b>{#if f.step}<em>{f.step}</em>{/if}
        </span>{/each}
    </div>
  {/if}
  {#if selects.length}
    <div class="rsel">
      {#each selects as s (s.id)}
        <label class="fld">{s.field} <Select id={s.id} action={s.action} label={s.field} value={s.value} options={s.options} /></label>
      {/each}
      {#each toggles as t (t.action)}<button class={t.on ? 'chip on' : 'chip'} data-a={t.action} data-v="" aria-pressed={t.on}>
          {t.label}
        </button>{/each}
    </div>
  {/if}
{/if}
