<!-- A dropdown. The app hears changes through data-a (the action name); the value is the option chosen. -->
<script lang="ts">
  import type { SelectProps } from './types';
  let { id, action, label, title, value, options, disabled = false }: SelectProps = $props();
</script>

<select {id} data-a={action} aria-label={label} title={title ?? label} {disabled} {value}>
  {#each options as o}
    {#if Array.isArray(o)}
      <option value={o[0]} selected={o[0] === value}>{o[1]}</option>
    {:else}
      <optgroup label={o.label}>
        {#each o.items as x}<option value={x[0]} selected={x[0] === value}>{x[1]}</option>{/each}
      </optgroup>
    {/if}
  {/each}
</select>
