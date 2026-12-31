<!-- A row of choice chips that all send the same action; the value says which one was picked. -->
<script lang="ts">
  import type { ChipItem } from './types';
  let { action, items }: { action: string; items: ChipItem[] } = $props();
</script>

{#each items as c (c.value)}
  <button class={c.on ? 'chip on' : 'chip'} data-a={action} data-v={c.value} title={c.title} disabled={c.disabled}>
    {c.label}{#if c.small}{' '}<small>{c.small}</small>{/if}
  </button>
{/each}
