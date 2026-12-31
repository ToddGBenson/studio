<!-- The Notebook's song, and the three ways to work on it: Page (the lyric sheet is the page), Board (plan the sections,
     then fill them) and Path (five steps from a spark to a polished lyric). All three show the same song; switching
     changes nothing in it. Above them: the song being worked on, its title and status, and the ways to take it out
     (copy, download, print). -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { NotebookProps } from '../types';
  import { NB_LOOKS } from '../../data';
  import * as SG from '../../songs';
  import { ui, song, prefs, setPref, edit, toast, ready } from './ui.svelte';
  import Select from '../Select.svelte';
  import Sheet from './Sheet.svelte';
  import Side from './Side.svelte';
  import ShowBar from './ShowBar.svelte';
  import Board from './Board.svelte';
  import Path from './Path.svelte';
  import TitleBank from './TitleBank.svelte';
  let { p, tools }: { p: NotebookProps; tools: Snippet } = $props();
  const look = $derived(prefs().look);
  // another song: nothing of the last one stays selected
  let last = -1;
  $effect(() => {
    const cur = prefs().cur;
    if (cur !== last) {
      last = cur;
      Object.assign(ui, { sel: null, menu: '', confirm: '', alts: '', noteOf: '', chordOf: '', pop: '', card: 0, pick: '' });
    }
  });
  const withChords = (): boolean => prefs().show.includes('chords') && song().sections.some(x => x.lines.some(l => l.ch.length));
  async function copy(chords: boolean): Promise<void> {
    const text = SG.exportText(song(), chords);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // (a page that may not use the clipboard directly: copy through a text box)
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    toast(chords ? 'Chord sheet copied' : 'Lyric copied');
    ui.pop = '';
  }
  function download(chords: boolean): void {
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([SG.exportText(song(), chords)], { type: 'text/plain;charset=utf-8' }));
    a.href = url;
    a.download = SG.fileName(song(), chords);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    ui.pop = '';
  }
  /** Print only the lyric: it is put on a sheet of its own at the end of the page, and the print stylesheet hides the rest. */
  function print(): void {
    ui.pop = '';
    document.querySelectorAll('.lyprintout').forEach(x => x.remove());
    const out = document.createElement('pre');
    out.className = 'lyprintout';
    out.textContent = SG.exportText(song(), withChords());
    document.body.appendChild(out);
    document.body.classList.add('lyprinting');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('lyprinting');
        out.remove();
      },
      { once: true }
    );
    setTimeout(() => window.print(), 50);
  }
  /** A tap outside an open menu or pop-over shuts it. (The path is asked of the event: the control tapped may be gone from the page by now.) */
  function outside(e: MouseEvent): void {
    const inside = (cls: string): boolean => e.composedPath().some(n => n instanceof Element && n.classList.contains(cls));
    if (ui.menu && !inside('lymenuwrap')) ui.menu = '';
    if (ui.pop && !inside('lypopwrap')) ui.pop = '';
  }
</script>

<svelte:window onclick={outside} onkeydown={e => e.key === 'Escape' && ((ui.menu = ''), (ui.pop = ''), (ui.sheet = false))} />

{#if ready()}
  <div class={'nb ly look-' + look} role="group" aria-label="Songwriter’s Notebook">
    <div class="nbhead">
      <h1 class="nbname">Songwriter’s Notebook</h1>
      <div class="seg nbtools" role="group" aria-label="View">
        <span class="lylbl">View</span>
        {#each NB_LOOKS as v (v[0])}
          <button
            class={look === v[0] ? 'chip on' : 'chip'}
            aria-pressed={look === v[0]}
            onclick={() => (setPref(x => (x.look = v[0])), (ui.sheet = false))}
          >
            {v[1]}
          </button>
        {/each}
      </div>
    </div>
    <div class="nbrow nbsong">
      <label class="fld">
        Song <Select id="nbsong" action="nbsong" label="Song" value={p.songs.value} options={p.songs.options} />
      </label>
      <label class="fld lytitle">
        Title
        <input id="nbsongname" type="text" maxlength="60" value={p.songName} data-a="nbsongname" aria-label="The song’s title" />
      </label>
      <span class="lypopwrap">
        <button
          class={ui.pop === 'titles' ? 'chip on' : 'chip'}
          aria-expanded={ui.pop === 'titles'}
          onclick={() => (ui.pop = ui.pop === 'titles' ? '' : 'titles')}
        >
          Title ideas
        </button>
        {#if ui.pop === 'titles'}
          <div class="lypop" role="group" aria-label="Title bank"><TitleBank /></div>
        {/if}
      </span>
      <label class="fld">
        Status
        <select
          value={song().status}
          aria-label="How far along the song is"
          onchange={e => edit(() => ((song().status = e.currentTarget.value), true))}
        >
          {#each SG.STATUSES as s (s[0])}<option value={s[0]} selected={s[0] === song().status}>{s[1]}</option>{/each}
        </select>
      </label>
      <span class="lypopwrap">
        <button
          class={ui.pop === 'export' ? 'chip on' : 'chip'}
          aria-expanded={ui.pop === 'export'}
          onclick={() => (ui.pop = ui.pop === 'export' ? '' : 'export')}
        >
          Export
        </button>
        {#if ui.pop === 'export'}
          <div class="lypop lyexport" role="group" aria-label="Export">
            <button class="chip" onclick={() => copy(false)}>Copy the lyric</button>
            <button class="chip" onclick={() => copy(true)}>Copy as a chord sheet</button>
            <button class="chip" onclick={() => download(false)}>Download the lyric (.txt)</button>
            <button class="chip" onclick={() => download(true)}>Download the chord sheet (.txt)</button>
            <button class="chip" onclick={print}>Print</button>
            <p class="nbnote">
              A chord sheet has the chords on a line above the words; it aligns in a monospaced type. Print gives the chords when Chords is
              shown.
            </p>
          </div>
        {/if}
      </span>
      <button
        class="chip"
        data-a="nav"
        data-v="songmap"
        title="The same song as a map: its sections in bars, who plays, and the band playing it"
      >
        Song map
      </button>
      <button class="chip" data-a="nbsongadd">New song</button>
      {#if ui.confirm === 'song'}
        <span class="lyask">
          Delete “{p.songName || 'this song'}” and everything in it?
          <button class="chip" data-a="nbsongdel" onclick={() => (ui.confirm = '')}>Delete</button>
          <button class="chip" onclick={() => (ui.confirm = '')}>Keep</button>
        </span>
      {:else}
        <button
          class="chip"
          disabled={!p.canDelete}
          title="Delete this song: its lyric, notes and kept words"
          onclick={() => (ui.confirm = 'song')}
        >
          Delete
        </button>
      {/if}
    </div>
    {#if look === 'board'}
      <Board {tools} />
    {:else if look === 'path'}
      <Path />
    {:else}
      <ShowBar />
      <div class="lywrap">
        <div class="lymain"><Sheet /></div>
        <Side />
      </div>
    {/if}
    <p class="nbnote nbfoot">
      Rhymes, syllables and stress come from the CMU Pronouncing Dictionary, which ships with this site (<a
        href="./THIRD-PARTY-NOTICES.txt"
        target="_blank"
        rel="noopener"
      >
        its licence
      </a>). The word lists and prompts are the Notebook’s own. Everything you write here stays in this browser.
    </p>
  </div>
{/if}
