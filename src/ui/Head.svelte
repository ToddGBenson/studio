<!-- The title above the instrument: what is showing, a line about it, and its notes as coloured pills. -->
<script lang="ts">
  import type { HeadProps } from './types';
  let { title, kind, sub, over, pills, minor }: HeadProps = $props();
</script>

<div class="ttl">
  <svelte:element this={minor ? 'h2' : 'h1'}>
    {title}{#if kind}{' '}<span class="kind">{kind}</span>{/if}
  </svelte:element>
  <p>{sub}</p>
  {#if over}<p class={over.sel ? 'over sel' : 'over'}>
      {over.pre}{#if over.bold}<b>{over.bold}</b>{/if}{over.post}
    </p>{/if}
</div>
{#if pills.length}
  <div class="pills">
    {#each pills as p}<span class={'pill ' + p.k}><i></i>{p.note}<small>{p.iv}</small></span>{/each}
  </div>
{/if}
