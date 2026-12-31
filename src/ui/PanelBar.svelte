<!-- The row of tabs at the top of the lower panel. One tab is on, and its section is what the panel shows. -->
<script lang="ts">
  import type { PanelBarProps } from './types';
  let { chips }: PanelBarProps = $props();
</script>

<div class="dtabs scroll" id="dtabs" role="group" aria-label="Panel sections">
  {#each chips as c (c.action + ':' + c.id)}
    <button class={c.on ? 'plink on' : 'plink'} aria-current={c.on ? 'true' : undefined} data-a={c.action} data-v={c.id}>{c.label}</button>
  {/each}
</div>
