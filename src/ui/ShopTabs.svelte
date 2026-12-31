<!-- The Workshop's switch between its three parts: writing a progression, writing a solo, improvising. One is on. -->
<script lang="ts">
  import type { ShopTabsProps } from './types';
  import Chips from './Chips.svelte';
  import { SHOP_NAME } from '../data';
  let { items }: ShopTabsProps = $props();
</script>

{#if items.length}
  <div class="shophead">
    <h1 class="shopname">{SHOP_NAME}</h1>
    <div class="seg shoptabs" role="group" aria-label="What you are working on"><Chips action="shop" {items} /></div>
  </div>
{/if}
