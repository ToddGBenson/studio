<!-- The small drawings of the signs glossary on the Reading page: simple shapes, no music font.
     A sign with no drawing here is explained in words only. -->
<script lang="ts">
  let { id }: { id: string } = $props();
  const STAFF = [8, 14, 20, 26, 32];
</script>

{#snippet staff()}{#each STAFF as y}<path class="sl5" d="M2,{y}H52" />{/each}{/snippet}
{#snippet head(x: number, y: number)}
  <ellipse class="fl" cx={x} cy={y} rx="4" ry="2.9" transform="rotate(-22 {x} {y})" /><path d="M{x + 3.6},{y}V{y - 17}" />
{/snippet}

<svg class="signart" viewBox="0 0 54 40" aria-hidden="true">
  {#if id === 'repeat'}
    {@render staff()}
    <path d="M10,8V32" stroke-width="3.5" /><path d="M15,8V32" />
    <circle class="fl" cx="19" cy="17" r="1.4" /><circle class="fl" cx="19" cy="23" r="1.4" />
    <circle class="fl" cx="35" cy="17" r="1.4" /><circle class="fl" cx="35" cy="23" r="1.4" />
    <path d="M39,8V32" /><path d="M44,8V32" stroke-width="3.5" />
  {:else if id === 'endings'}
    <path d="M3,26V10H25M29,26V10H51" />
    <text x="7" y="22" font-size="10">1.</text><text x="33" y="22" font-size="10">2.</text>
  {:else if id === 'simile'}
    {@render staff()}
    <path d="M19,27L35,13" stroke-width="4" stroke-linecap="butt" />
    <circle class="fl" cx="20" cy="15" r="1.8" /><circle class="fl" cx="34" cy="25" r="1.8" />
  {:else if id === 'dc'}
    <text class="ser" x="27" y="26" font-size="17" text-anchor="middle">D.C.</text>
  {:else if id === 'ds'}
    <path d="M33,12C33,5 21,5 21,13C21,20 33,20 33,27C33,35 21,35 21,28" stroke-width="2.4" />
    <path d="M15,33L39,7" />
    <circle class="fl" cx="16" cy="19" r="1.7" /><circle class="fl" cx="38" cy="21" r="1.7" />
  {:else if id === 'coda'}
    <ellipse cx="27" cy="20" rx="8" ry="11" stroke-width="2" /><path d="M27,4V36M13,20H41" />
  {:else if id === 'slash'}
    {@render staff()}
    <path d="M12,26L20,14M30,26L38,14" stroke-width="4" stroke-linecap="butt" />
  {:else if id === 'symbol'}
    <text x="27" y="25" font-size="15" text-anchor="middle">Am7</text>
  {:else if id === 'dyn'}
    <text class="ser" x="27" y="26" font-size="17" text-anchor="middle">p mf f</text>
  {:else if id === 'hairpin'}
    <path d="M24,13L4,20L24,27M30,13L50,20L30,27" />
  {:else if id === 'tie'}
    {@render staff()}
    {@render head(14, 23)}{@render head(38, 23)}
    <path d="M16,29Q26,36 36,29" />
  {:else if id === 'stacc'}
    {@render staff()}
    {@render head(14, 23)}{@render head(38, 23)}
    <circle class="fl" cx="14" cy="30" r="1.5" /><path d="M33,36L43,33L33,30" />
  {:else if id === 'tenuto'}
    {@render staff()}
    {@render head(27, 23)}
    <path d="M21,30.5H33" stroke-width="1.8" />
  {:else if id === 'fermata'}
    <path d="M12,28A15,15 0 0 1 42,28" stroke-width="2" /><circle class="fl" cx="27" cy="25" r="2.2" />
  {:else if id === 'tabmarks'}
    <path class="sl5" d="M2,12H52M2,20H52M2,28H52" />
    <text x="6" y="23.5" font-size="10">5h7</text><text x="30" y="15.5" font-size="10">7/9</text>
  {/if}
</svg>
