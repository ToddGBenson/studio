<!-- Under the neck on the Scales page: nothing, except the two sliders when the position is "Fret range".
     (Scale, fingering, position, the overlay switch and the formula are all above the neck.) -->
<script lang="ts">
  import type { ScalesPanelProps } from './types';
  let p: ScalesPanelProps = $props();
</script>

{#if p.active && p.range}
  <section class="band alt" data-tab="shape">
    <div class="wrap">
      <div class="rng">
        <label class="fld">
          From fret <input id="rstart" type="range" min="0" max={p.range.maxStart} value={p.range.start} data-a="rstart" /><b>
            {p.range.start}
          </b>
        </label>
        <label class="fld">
          Width <input id="rwidth" type="range" min="3" max="7" value={p.range.width} data-a="rwidth" /><b>{p.range.width} frets</b>
        </label>
      </div>
    </div>
  </section>
{/if}
