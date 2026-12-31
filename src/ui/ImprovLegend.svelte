<!-- Under the instrument on the Improvise page: what each marker means, and a line about the lick on show.
     On the Jam page with a written part on show, that part stands here instead. -->
<script lang="ts">
  import type { ImpLegendProps } from './types';
  import JamParts from './JamParts.svelte';
  let { active, items, colour, lick, lickName, lickOver, parts = null }: ImpLegendProps = $props();
</script>

{#if active && parts}
  <JamParts {...parts} />
{:else if active}
  {#if lick}<p class="lickline">{lick}<b>{lickName}</b>{lickOver}</p>{/if}
  <div class="legend" aria-label="What the markers mean">
    {#each items as it (it.kind)}
      <span>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          {#if it.kind === 'target'}<rect x="3" y="3" width="14" height="14" rx="3.5" fill="var(--c3)" stroke="#fff" stroke-width="2.5" />
          {:else if it.kind === 'chord'}<circle cx="10" cy="10" r="7.5" fill="var(--c1)" stroke="#fff" stroke-width="2.4" />
          {:else if it.kind === 'scale'}<circle cx="10" cy="10" r="6" fill="var(--c2)" opacity=".85" />
          {:else if it.kind === 'miss'}<rect
              x="3.5"
              y="3.5"
              width="13"
              height="13"
              rx="3.5"
              fill="#1a110b"
              stroke="#f6efe6"
              stroke-width="2"
            />
          {:else if it.kind === 'pass'}<circle
              cx="10"
              cy="10"
              r="6.5"
              fill="#1a110b"
              stroke="var(--c4)"
              stroke-width="2"
              stroke-dasharray="3 2"
            />
          {:else if it.kind === 'next'}<circle
              cx="10"
              cy="10"
              r="8"
              fill="none"
              stroke="#ff8a66"
              stroke-width="2"
              stroke-dasharray="2 3"
            /><circle cx="10" cy="10" r="3.5" fill="var(--c7)" />
          {:else if it.kind === 'lick'}<circle cx="10" cy="10" r="7" fill="#f6efe6" stroke="var(--accent)" stroke-width="2.5" />
          {:else}<circle cx="10" cy="10" r="5" fill="var(--c5)" opacity=".45" />{/if}
        </svg>{it.label}
      </span>
    {/each}
    <span>{colour}</span>
  </div>
{/if}
