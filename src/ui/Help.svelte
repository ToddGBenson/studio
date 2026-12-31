<!-- The Help page: the user guide, in the middle in place of the instrument. It opens at the section about the page you
     were on; the contents list and the search reach the rest. The guide's own text is docs/user-guide.html (see help.ts). -->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { GUIDE, sectionOf, searchGuide } from '../help';
  let { at, back }: { at: string; back: string } = $props();
  // where it opened is only the start: from then on the reader chooses
  let sel = $state(untrack(() => at));
  let q = $state('');
  let doc: HTMLElement | undefined = $state();
  // on a phone the contents list would push the text off the screen: it starts folded, and folds again once a section is picked
  const narrow = (): boolean => typeof matchMedia === 'function' && matchMedia('(max-width: 860px)').matches;
  let listOpen = $state(!narrow());
  const sec = $derived(GUIDE.sections.find(s => s.id === sel) || GUIDE.sections[0]);
  const hits = $derived(q.trim().length > 1 ? searchGuide(q) : null);
  const i = $derived(GUIDE.sections.indexOf(sec));
  const prev = $derived(GUIDE.sections[i - 1]);
  const next = $derived(GUIDE.sections[i + 1]);

  /** Show a section, at its top or at an anchor inside it. */
  async function open(id: string, anchor?: string): Promise<void> {
    sel = id;
    q = '';
    if (narrow()) listOpen = false;
    await tick();
    const el = anchor && anchor !== id ? doc?.querySelector('#help-' + CSS.escape(anchor)) : null;
    if (el) el.scrollIntoView({ block: 'start' });
    else doc?.scrollIntoView({ block: 'start' });
    doc?.focus({ preventScroll: true });
  }
  /** A link inside the guide to another part of it opens that part here (its addresses are also the app's page names). */
  function follow(e: MouseEvent): void {
    const a = (e.target as HTMLElement).closest('a'),
      h = a ? a.getAttribute('href') || '' : '';
    if (!a || !h.startsWith('#')) return;
    e.preventDefault();
    const id = sectionOf(h.slice(1));
    if (id) void open(id, h.slice(1));
  }
</script>

<div class="midh">
  <div>
    <h1>Help</h1>
    <p class="sub">The user guide. It opens at the page you were on; the list and the search reach everything else.</p>
  </div>
  <button class="btn" data-a="pageclose" data-v="">Back to {back}</button>
</div>
<div class="helpgrid">
  <nav class="helptoc" aria-label="Guide contents">
    <input type="search" bind:value={q} placeholder="Search the guide" aria-label="Search the guide" autocomplete="off" maxlength="60" />
    {#if hits}
      <p class="note" aria-live="polite">
        {hits.length ? `${hits.length} section${hits.length > 1 ? 's' : ''}` : 'Nothing found. Try one word.'}
      </p>
      <ul class="helphits">
        {#each hits as h (h.id)}
          <li><button class="link" onclick={() => open(h.id)}>{h.title}</button><small>{h.snip}</small></li>
        {/each}
      </ul>
    {:else}
      <details bind:open={listOpen}>
        <summary>Contents <small>{sec.title}</small></summary>
        {#each GUIDE.groups as g (g.name)}
          <h2>{g.name}</h2>
          <div class="chips">
            {#each g.items as [id, name] (id)}
              <button class={id === sec.id ? 'chip on' : 'chip'} aria-current={id === sec.id ? 'true' : undefined} onclick={() => open(id)}>
                {name}{#if id === at}{' '}<small>this page</small>{/if}
              </button>
            {/each}
          </div>
        {/each}
      </details>
    {/if}
  </nav>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <article class="helpdoc" bind:this={doc} tabindex="-1" onclick={follow} aria-label={sec.title}>
    <h2 class="helph">{sec.title}</h2>
    <!-- the guide is the app's own text, shipped with it -->
    {@html sec.html}
    <div class="helpnav">
      {#if prev}<button class="btn" onclick={() => open(prev.id)}>← {prev.title}</button>{:else}<span></span>{/if}
      {#if next}<button class="btn" onclick={() => open(next.id)}>{next.title} →</button>{/if}
    </div>
  </article>
</div>
