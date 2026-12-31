<!-- The circle of fifths: major keys outside, their relative minors inside, sharps clockwise from C at the top, the
     number of sharps or flats round the edge. Drawn from slices worked out in reading.ts; a slice that can be tapped
     sends the circle's action with the key it names. Used by the Reading page and by the session key's pop-over. -->
<script lang="ts">
  import type { CircleProps, CircleSector } from './types';
  let { size, sectors, counts, centre, action, aria }: CircleProps = $props();
  const fs = $derived(size / 25);
  // where a slice's lines of text start, so that together they sit centred on its middle
  const startY = (lines: { size: number }[]): number => -lines.reduce((a, l) => a + l.size * 1.08, 0) / 2;
</script>

{#snippet slice(s: CircleSector)}
  {@const y0 = startY(s.lines)}
  <path d={s.d} />
  {#each s.lines as l, i}
    <text
      class={l.cls}
      x={s.x}
      y={(s.y + y0 + s.lines.slice(0, i + 1).reduce((a, x) => a + x.size * 1.08, 0) - l.size * 0.28).toFixed(1)}
      font-size={l.size.toFixed(1)}
    >
      {l.s}
    </text>
  {/each}
{/snippet}

<svg class="circle" viewBox="0 0 {size} {size}" role={action ? 'group' : 'img'} aria-label={aria}>
  {#each sectors as s (s.d)}
    {#if action}
      <g
        class={['ck tap', s.cls]}
        data-a={action}
        data-v={s.v}
        role="button"
        tabindex="0"
        aria-label={s.say}
        aria-pressed={s.cls.includes('cur')}
      >
        {@render slice(s)}
      </g>
    {:else}
      <g class={['ck', s.cls]}>{@render slice(s)}</g>
    {/if}
  {/each}
  {#each counts as c (c.s)}<text class={c.on ? 'cnt on' : 'cnt'} x={c.x} y={c.y} font-size={(fs * 0.82).toFixed(1)}>{c.s}</text>{/each}
  <text class="cmid" x={size / 2} y={size / 2 - fs * 0.2} font-size={(fs * 1.15).toFixed(1)}>{centre[0]}</text>
  <text class="cmid sm" x={size / 2} y={size / 2 + fs * 0.95} font-size={(fs * 0.8).toFixed(1)}>{centre[1]}</text>
</svg>
