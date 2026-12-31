<!-- The Reading page, under the instrument: what its dots mean. -->
<script lang="ts">
  import type { ReadUnderProps } from './types';
  let { active, lines }: ReadUnderProps = $props();
</script>

{#if active}
  {#each lines as l}
    <p class="rdsub">
      {#each l as x}{#if typeof x === 'string'}{x}{:else}<b>{x.b}</b>{/if}{/each}
    </p>
  {/each}
{/if}
