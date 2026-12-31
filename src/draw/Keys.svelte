<!-- The keyboard. Give it a note range and a map of dots (MIDI note → Dot); keys that are "on" light up.
     Styling lives in css/style.css under .keys. -->
<script lang="ts">
  import type { Midi } from '../theory';
  import { keyLayout, dotClass, type Dot } from './geometry';

  interface Props {
    lo: Midi;
    hi: Midi;
    dots: Map<number, Dot>;
    offLab: (m: Midi) => string;
  }
  let { lo, hi, dots, offLab }: Props = $props();

  const K = $derived(keyLayout(lo, hi));
  const lit = (m: Midi) => dots.get(m)?.st === 'on';
</script>

{#snippet dot(d: Dot | undefined, r: number, lab: string)}
  <g class="d">
    {#if d?.ring}<circle class="nxr" r={r + 4.5} />{/if}
    {#if d?.sq}<rect x={-r} y={-r} width={2 * r} height={2 * r} rx="4.5" />{:else}<circle {r} />{/if}
    <text dy=".35em">{lab}</text>
  </g>
{/snippet}

{#if hi > lo}
  <svg viewBox="0 0 {K.W} {K.H + 4}" class="keys" role="img" aria-label="Keyboard">
    {#each K.whites as w (w.m)}
      <rect class={lit(w.m) ? 'wk lit' : 'wk'} data-m={w.m} x={w.x + 1} y="0" width={K.ww - 2} height={K.H} rx="5" />
      {#if w.m % 12 === 0}<text class="oct" x={w.x + K.ww / 2} y={K.H - 10}>C{Math.floor(w.m / 12) - 1}</text>{/if}
    {/each}
    {#each K.blacks as b (b.m)}
      <rect class={lit(b.m) ? 'bk lit' : 'bk'} data-m={b.m} x={b.x} y="0" width={K.bw} height={K.bh} rx="3" />
    {/each}
    {#each K.whites as w (w.m)}
      {@const d = dots.get(w.m)}
      <g class={dotClass(d)} data-m={w.m} transform="translate({(w.x + K.ww / 2).toFixed(1)} {K.H - 44})">
        {@render dot(d, Math.min(15, K.ww * 0.34), d ? d.lab : offLab(w.m))}
      </g>
    {/each}
    {#each K.blacks as b (b.m)}
      {@const d = dots.get(b.m)}
      <g class={dotClass(d)} data-m={b.m} transform="translate({(b.x + K.bw / 2).toFixed(1)} {K.bh - 26})">
        {@render dot(d, Math.min(13, K.bw * 0.42), d ? d.lab : offLab(b.m))}
      </g>
    {/each}
  </svg>
{/if}
