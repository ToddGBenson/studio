<!-- The drum step grid: a row per drum, a box per step. Click a box to cycle off → hit → accent.
     The app moves the playhead (the "now" class) while the groove plays. -->
<script lang="ts">
  import type { StepGridProps } from './types';
  import Cheat from './Cheat.svelte';
  let { active, group, groups, cheat }: StepGridProps = $props();
</script>

{#if active}
  <div class="seqwrap scroll">
    {#each groups as g (g.title)}
      <div class="sgrp">
        <h3>{g.title}</h3>
        {#each g.rows as r (r.id)}
          <div class="sr">
            <button class="sl" data-a="audition" data-v={r.id}>{r.label}</button>
            <div class="steps" style={'--n:' + r.steps.length}>
              {#each r.steps as v, i}
                <button
                  class={'stp' + (v ? ' v' + v : '') + (i % group === 0 ? ' beat' : '')}
                  data-a="step"
                  data-v={r.id + '|' + i}
                  aria-label={`${r.label} step ${i + 1}${v ? (v === 2 ? ', accent' : ', on') : ''}`}
                ></button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {/each}
  </div>
  {#if cheat}<Cheat {...cheat} />{/if}
{/if}
