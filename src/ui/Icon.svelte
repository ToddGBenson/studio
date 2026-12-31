<!-- The play and stop glyphs used on buttons, and the small arrow of a button that opens something. -->
<script lang="ts">
  let { name }: { name: 'play' | 'stop' | 'down' } = $props();
</script>

<svg viewBox="0 0 16 16" aria-hidden="true">
  {#if name === 'play'}<path d="M4 2.5v11l9-5.5z" fill="currentColor" />{:else if name === 'down'}<path
      d="M3 6l5 5 5-5"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    />{:else}<rect x="3.5" y="3.5" width="9" height="9" rx="1" fill="currentColor" />{/if}
</svg>
