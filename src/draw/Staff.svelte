<!-- Bars of music drawn from a list of plain shapes (worked out in notation.ts): staff lines, clefs, signs, noteheads,
     stems, beams, rests, tab numbers. A note that can be tapped carries the action and its value.
     Styling lives in css/style.css under .score. -->
<script lang="ts">
  import type { Score } from '../notation';
  let { score }: { score: Score } = $props();
</script>

<svg class="score" viewBox="0 0 {score.w} {score.h}" width={score.w} height={score.h} role="img" aria-label={score.aria}>
  {#each score.prims as p}
    {#if p.t === 'line'}
      <line class={p.c} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke-width={p.w} />
    {:else if p.t === 'path'}
      <path class={[p.c, p.fill ? 'fl' : 'st']} d={p.d} transform={p.tr} stroke-width={p.w} />
    {:else if p.t === 'ell'}
      <ellipse
        class={[p.c, p.open ? 'st' : 'fl']}
        cx={p.cx}
        cy={p.cy}
        rx={p.rx}
        ry={p.ry}
        stroke-width={p.open ? p.w : undefined}
        transform={p.rx === p.ry ? undefined : `rotate(-22 ${p.cx} ${p.cy})`}
      />
    {:else if p.t === 'rect'}
      <rect class={[p.c, 'fl']} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} />
    {:else if p.t === 'poly'}
      <polygon class={[p.c, 'fl']} points={p.pts} />
    {:else if p.t === 'text'}
      <text class={[p.c, p.face]} x={p.x} y={p.y} text-anchor={p.anchor} font-size={p.size} font-weight={p.weight}>
        {p.s}{#if p.sup}<tspan font-size={p.size * 0.63} dy={-p.size * 0.2}>{p.sup}</tspan>{/if}
      </text>
    {/if}
  {/each}
  {#each score.prims as p}
    {#if p.t === 'hit'}
      <rect
        class="ev"
        x={p.x}
        y={p.y}
        width={p.w}
        height={p.h}
        data-a={score.action}
        data-v={p.v}
        role="button"
        tabindex="0"
        aria-label={p.say}
      />
    {/if}
  {/each}
</svg>
