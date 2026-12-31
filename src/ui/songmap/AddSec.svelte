<!-- Add a section after the one selected: any kind, or a solo (a named section played over the verse). -->
<script lang="ts">
  import { KINDS } from '../../songs';
  import * as SM from '../../songmap';
  import { song, sel, names, edit, select, toast } from './sm.svelte';
  function add(v: string): void {
    if (!v) return;
    const s = song(),
      at = sel();
    let i = -1;
    edit(() => {
      i = v === 'solo' ? SM.addSec(s, 'other', at, 'Solo') : SM.addSec(s, v, at);
      if (i >= 0 && v === 'solo' && s.sections.some(x => x.kind === 'verse')) SM.link(s, i, 'verse');
      return i;
    });
    if (i < 0) toast('That is as many sections as a song keeps');
    else select(i);
  }
</script>

<label class="fld smadd">
  Add after {names()[sel()]}
  <select
    value=""
    aria-label="Add a section after the one selected"
    onchange={e => (add(e.currentTarget.value), (e.currentTarget.value = ''))}
  >
    <option value="">Section…</option>
    {#each KINDS.filter(k => k[0] !== 'other') as k (k[0])}<option value={k[0]}>{k[1]}</option>{/each}
    <option value="solo">Solo</option>
    <option value="other">Another section (name it)</option>
  </select>
</label>
