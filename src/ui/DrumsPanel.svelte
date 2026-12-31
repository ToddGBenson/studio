<!-- The drums' panel: which rows show, the grid size, the kit sound and the stock grooves. (Saving a pattern is in the
     Repertoire.) -->
<script lang="ts">
  import type { DrumsPanelProps } from './types';
  import Chips from './Chips.svelte';
  import QualityRows from './QualityRows.svelte';
  let p: DrumsPanelProps = $props();
</script>

{#if p.active}
  <section class="band" data-tab="grooves">
    <div class="wrap">
      <div class="filters">
        <div>
          <span class="ql">Show</span>
          <div class="chips"><Chips action="gkit" items={p.show} /></div>
        </div>
        <div>
          <span class="ql">Grid</span>
          <div class="chips"><Chips action="gsteps" items={p.grid} /></div>
        </div>
        <div>
          <span class="ql">Edit</span>
          <div class="chips"><button class="chip" data-a="gclear" data-v="">Clear all</button></div>
        </div>
        <div>
          <span class="ql">Kit sound</span>
          <div class="chips"><Chips action="gsnd" items={p.kits} /></div>
        </div>
      </div>
      <QualityRows action="gpreset" groups={p.feels} />
      <p class="note">
        This groove backs your progression at the progression’s tempo; its level is the Drums fader on the Mix page. Save a pattern you made
        in the Repertoire.
      </p>
    </div>
  </section>
{/if}
