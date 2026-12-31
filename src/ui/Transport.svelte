<!-- The transport bar: Play / Stop and everything about how the current page plays (pattern, speed, swing,
     tempo, loop), then what the dots show. Each page gives it a list of controls. -->
<script lang="ts">
  import type { TransportProps, Control } from './types';
  import Icon from './Icon.svelte';
  import Select from './Select.svelte';
  let { items }: TransportProps = $props();
  // a stable identity for each control, so a slider being dragged or an open dropdown survives a redraw
  const key = (c: Control): string => {
    switch (c.t) {
      case 'btn':
      case 'chip':
        return c.t + ':' + c.action + ':' + (c.value ?? '');
      case 'sel':
        return 'sel:' + (c.id ?? c.label) + (c.disabled ? ':off' : '');
      case 'range':
        return 'range:' + c.id;
      case 'seg':
        return 'seg:' + c.label;
    }
  };
</script>

{#if items.length}
  <div class="acts">
    {#each items as c (key(c))}
      {#if c.t === 'btn'}
        <button class="btn {c.cls ?? ''}" data-a={c.action} data-v={c.value ?? ''}>
          {#if c.icon}<Icon name={c.icon} />{/if}{c.label}
        </button>
      {:else if c.t === 'chip'}
        <button class={c.on ? 'chip on' : 'chip'} data-a={c.action} data-v={c.value ?? ''} aria-pressed={c.pressed ? c.on : undefined}>
          {c.label}
        </button>
      {:else if c.t === 'sel'}
        <Select id={c.id} action={c.action} label={c.label} title={c.title} value={c.value} options={c.options} disabled={c.disabled} />
      {:else if c.t === 'range'}
        <label class="fld {c.cls ?? ''}">
          {c.label} <input id={c.id} type="range" min={c.min} max={c.max} value={c.value} data-a={c.action} /><b id={c.outId}>{c.out}</b>
        </label>
      {:else}
        <div class="seg follow {c.cls ?? ''}" role="group" aria-label={c.aria}>
          <span>{c.label}</span>
          {#each c.items as x (x.value)}<button class={x.on ? 'chip on' : 'chip'} data-a={x.action} data-v={x.value}>
              {x.label}
            </button>{/each}
        </div>
      {/if}
    {/each}
  </div>
{/if}
