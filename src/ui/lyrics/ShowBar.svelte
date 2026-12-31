<!-- What the lyric shows besides its words (each switch on or off), the structure templates, and where the chords over
     the words are picked from. With the rhyme map on, its legend. -->
<script lang="ts">
  import { NB_SHOWS } from '../../data';
  import * as SG from '../../songs';
  import { song, prefs, setPref, edit, progNames, toast } from './ui.svelte';
  const on = (v: string): boolean => prefs().show.includes(v);
  const toggle = (v: string): void =>
    setPref(p => {
      p.show = NB_SHOWS.map(x => x[0]).filter(x => (x === v ? !p.show.includes(x) : p.show.includes(x)));
    });
</script>

<div class="lytoolbar">
  <div class="seg" role="group" aria-label="Show">
    <span class="lylbl">Show</span>
    {#each NB_SHOWS as s (s[0])}
      <button class={on(s[0]) ? 'chip on' : 'chip'} aria-pressed={on(s[0])} onclick={() => toggle(s[0])}>{s[1]}</button>
    {/each}
  </div>
  {#if on('chords')}
    <label class="fld">
      Chords from
      <select
        value={progNames().includes(song().prog) ? song().prog : ''}
        aria-label="Where the chords are picked from"
        onchange={e => edit(() => ((song().prog = e.currentTarget.value), true))}
      >
        <option value="">The session</option>
        {#each progNames() as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
  {/if}
  <label class="fld lytpl">
    Structure
    <select
      aria-label="Lay the song out as a template"
      onchange={e => {
        const id = e.currentTarget.value;
        e.currentTarget.value = '';
        if (id && edit(() => SG.applyTemplate(song(), id))) toast('Laid out. Nothing written was removed.');
      }}
    >
      <option value="">Template…</option>
      {#each SG.TEMPLATES as t (t[0])}<option value={t[0]}>{t[1]}</option>{/each}
    </select>
  </label>
</div>
{#if on('chords')}
  <p class="nbnote">To place a chord: put the caret in a word, then Chord under the line.</p>
{/if}
{#if on('map')}
  <p class="nbnote lylegend">
    Same colour: same sound. <span class="k e">solid</span> rhyme <span class="k v">dashed</span> same vowel inside the line
    <span class="k f">dotted</span> same first sound
  </p>
{/if}
