<!-- Chord or arpeggio types as rows of chips, one row per family (Triads, Sevenths, …). -->
<script lang="ts">
  import type { QualityGroup } from './types';
  import Chips from './Chips.svelte';
  let { action, groups }: { action: string; groups: QualityGroup[] } = $props();
</script>

{#each groups as g (g.label)}
  <div class="qrow">
    <span class="ql">{g.label}</span>
    <div class="chips"><Chips {action} items={g.items} /></div>
  </div>
{/each}
