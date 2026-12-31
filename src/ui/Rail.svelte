<!-- The rail down the left edge. Reference folds open to Chords, Scales, Arpeggios, Progressions (the library of
     progressions to start from), Reading (reading music) and Exercises (technique for each hand); then Rehearsal (your progression and the band), the Workshop
     (tools and materials for writing a progression, writing a solo and improvising) and Repertoire, which folds open to
     Saved (everything you saved) and the Notebook (the songwriter's rhymes, meter and titles). At the bottom Band (called
     Rig in the code) folds open to the four instruments, each with its own page, the Mix, and Jam (playing with the band).
     On a phone it lies across the top instead: the five entries in one row, an open group's entries in a row under them. -->
<script lang="ts">
  import type { RailProps } from './types';
  import { SHOP_NAME } from '../data';
  let { lens, page, refOpen, repOpen, inst, open }: RailProps = $props();
  const REF = [
    ['chords', 'Chords'],
    ['scales', 'Scales'],
    ['arpeggios', 'Arpeggios']
  ] as const;
  const PROG = 'M3 7h4v10H3zM10 7h4v10h-4zM17 7h4v10h-4z';
  const WRITE = 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3';
  const REP = 'M7 4h10v16l-5-4-5 4z';
  const BOOK = 'M4 5a2 2 0 0 1 2-2h6v16H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-6v16h6a2 2 0 0 1 2 2zM7 8h2M7 12h2M15 8h2M15 12h2';
  const HELP = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.6v.1';
  const RIG = 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3';
  const INSTS = [
    ['guitar', 'Guitar'],
    ['bass', 'Bass'],
    ['keys', 'Keys'],
    ['drums', 'Drums']
  ] as const;
  const drums = $derived(lens === 'rhythm' && !page);
  // a page of the instrument (not the Repertoire or a Rig page) is showing, and it is this one
  const at = (v: string) => !page && lens === v;
  const refOn = $derived(REF.some(([v]) => at(v)) || at('reading') || at('exercises') || page === 'library');
  const repOn = $derived(page === 'repertoire' || at('notebook') || at('songmap'));
  const instOn = (v: string) => (v === 'drums' ? drums : page === 'rig' && inst === v);
  const bandOn = $derived(page === 'rig' || page === 'mix' || drums || at('jam'));
</script>

{#snippet ico(d: string)}
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path {d} />
  </svg>
{/snippet}

<a class="brand" href="#chords" data-a="nav" data-v="chords" aria-label="Studio home">Studio</a>
<div class="lenses scroll" id="nav">
  <button
    class={refOn ? 'lens grp on' : 'lens grp'}
    id="refbtn"
    data-a="ref"
    aria-expanded={refOpen}
    aria-controls="refgrp"
    title="Chords, scales, arpeggios, chord progressions, reading music and exercises"
  >
    {@render ico(BOOK)}<span>Reference</span>
  </button>
  {#if refOpen}
    <div class="inst sub" id="refgrp" role="group" aria-label="Reference">
      {#each REF as [v, l] (v)}<button class={at(v) ? 'chip on' : 'chip'} data-a="nav" data-v={v} aria-current={at(v) ? 'page' : undefined}>
          {l}
        </button>{/each}<button
        class={page === 'library' ? 'chip long on' : 'chip long'}
        data-a="nav"
        data-v="library"
        aria-pressed={page === 'library'}
        title="Chord progressions to start from"
      >
        Progressions
      </button><button
        class={at('reading') ? 'chip on' : 'chip'}
        data-a="nav"
        data-v="reading"
        aria-current={at('reading') ? 'page' : undefined}
        title="Written music: notes on the staff, key signatures, rhythm, tab and charts, with drills"
      >
        Notation
      </button><button
        class={at('exercises') ? 'chip on' : 'chip'}
        data-a="nav"
        data-v="exercises"
        aria-current={at('exercises') ? 'page' : undefined}
        title="Exercises for the left and right hands, for the instrument chosen under Band"
      >
        Exercises
      </button>
    </div>
  {/if}
  <a
    class={at('progressions') ? 'lens on' : 'lens'}
    href="#progressions"
    data-a="nav"
    data-v="progressions"
    aria-current={at('progressions') ? 'page' : undefined}
  >
    {@render ico(PROG)}<span>Rehearsal</span>
  </a>
  <a
    class={at('write') || at('improvise') ? 'lens on' : 'lens'}
    href="#workshop"
    data-a="nav"
    data-v="workshop"
    aria-current={at('write') || at('improvise') ? 'page' : undefined}
    title="Tools and materials for your part: write a progression, write a solo, improvise over the band"
  >
    {@render ico(WRITE)}<span>{SHOP_NAME}</span>
  </a>
  <button
    class={repOn ? 'lens grp on' : 'lens grp'}
    id="repbtn"
    data-a="rep"
    aria-expanded={repOpen}
    aria-controls="repgrp"
    title="Everything you saved, and the Songwriter’s Notebook"
  >
    {@render ico(REP)}<span>Repertoire</span>
  </button>
  {#if repOpen}
    <div class="inst sub" id="repgrp" role="group" aria-label="Repertoire">
      <button
        class={page === 'repertoire' ? 'chip on' : 'chip'}
        data-a="nav"
        data-v="repertoire"
        aria-pressed={page === 'repertoire'}
        title="Your saved scales, arpeggios, progressions and drum patterns"
      >
        Saved
      </button><button
        class={at('notebook') ? 'chip on' : 'chip'}
        data-a="nav"
        data-v="notebook"
        aria-current={at('notebook') ? 'page' : undefined}
        title="Songwriter’s Notebook: a rhyme bank, a meter check and a title bank"
      >
        Notebook
      </button><button
        class={at('songmap') ? 'chip on' : 'chip'}
        data-a="nav"
        data-v="songmap"
        aria-current={at('songmap') ? 'page' : undefined}
        title="Song map: the arrangement of a whole song as a timeline, a chart and a list, played by the band"
      >
        Song map
      </button>
    </div>
  {/if}
</div>
<span class="grow"></span>
<button
  class={bandOn ? 'lens rigb grp on' : 'lens rigb grp'}
  id="rigbtn"
  data-a="rig"
  aria-expanded={open}
  aria-controls="inst"
  title="The band: each instrument’s set-up, sound and part, the Mix, and Jam"
>
  {@render ico(RIG)}<span>Band</span>
</button>
{#if open}
  <div class="inst sub" id="inst" role="group" aria-label="Band">
    {#each INSTS as [v, l] (v)}<button
        class={instOn(v) ? 'chip on' : v === inst && !drums ? 'chip cur' : 'chip'}
        data-a="rigsel"
        data-v={v}
        aria-pressed={instOn(v)}
        title={v === inst ? l + ' is the instrument on show' : l}
      >
        {l}
      </button>{/each}<button
      class={page === 'mix' ? 'chip sep on' : 'chip sep'}
      data-a="nav"
      data-v="mix"
      aria-pressed={page === 'mix'}
      title="The four players’ levels, mute and solo"
    >
      Mix
    </button><a
      class={at('jam') ? 'chip on' : 'chip'}
      href="#jam"
      data-a="nav"
      data-v="jam"
      aria-current={at('jam') ? 'page' : undefined}
      title="Jam with the band: forms, your role, trading, solos in turn, a long jam, and an ending"
    >
      Jam
    </a>
  </div>
{/if}
<a
  class={page === 'help' ? 'lens on' : 'lens'}
  href="#help"
  data-a="nav"
  data-v="help"
  aria-current={page === 'help' ? 'page' : undefined}
  title="Help: the user guide, opened at the page you are on (press ? anywhere)"
>
  {@render ico(HELP)}<span>Help</span>
</a>
