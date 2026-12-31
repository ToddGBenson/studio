<!-- The Song map: the arrangement of a whole song, in three views of the same song. Timeline shows its shape left to
     right, Chart is a page to read and play from, List is scenes to steer while the band plays. Above them: the song (the
     same one the Notebook shows), its key, tempo, count-in and ending, and the forms it can be laid out as. Under them:
     the song's notes pad, the one the Notebook shows too. -->
<script lang="ts">
  import { T, type NoteName } from '../../theory';
  import { JAM_COUNTS, JAM_ENDINGS, KEYMODES } from '../../data';
  import * as SG from '../../songs';
  import * as SM from '../../songmap';
  import { ui, ready, song, book, cur, setCur, prefs, setPref, sess, rawSess, edit, toast, stop, here, view } from './sm.svelte';
  import Timeline from './Timeline.svelte';
  import Chart from './Chart.svelte';
  import ListView from './ListView.svelte';

  let { active }: { active: boolean } = $props();
  const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const s = $derived(view());
  const se = $derived(sess());
  const look = $derived(prefs().look);
  const total = $derived(SM.starts(s).total);
  const modeName = (m: string): string => (KEYMODES.find(k => k[0] === m) || KEYMODES[0])[1];
  // another song: nothing of the last one stays selected or open
  let last = -1;
  $effect(() => {
    const c = cur();
    if (c !== last) {
      last = c;
      Object.assign(ui, { sel: 0, chord: -1, confirm: '', edit: -1, scene: false });
    }
  });
  function applyForm(id: string): void {
    ui.confirm = '';
    if (here()) stop();
    edit(() => SM.applyForm(song(), id, rawSess()));
    Object.assign(ui, { sel: 0, chord: -1, edit: -1 });
    toast('Laid out as ' + (SM.FORMS.find(f => f[0] === id) || SM.FORMS[0])[1]);
  }
  function askForm(id: string): void {
    if (!id) return;
    // a song that is still one empty section is laid out at once; anything more is asked about first
    if (s.sections.length === 1 && SM.starts(s).total === 8) applyForm(id);
    else ui.confirm = 'tpl:' + id;
  }
  function newSong(): void {
    const b = book(),
      i = SG.addSong(b);
    if (i < 0) {
      toast('That is as many songs as the Notebook keeps: delete one first');
      return;
    }
    edit(() => true);
    setCur(i);
  }
  function dupSong(): void {
    const i = SM.dupSong(book(), cur());
    if (i < 0) {
      toast('That is as many songs as the Notebook keeps: delete one first');
      return;
    }
    edit(() => true);
    setCur(i);
    toast('Copied: this is the copy');
  }
</script>

{#if active && ready()}
  <div class={'nb sm look-' + look} role="group" aria-label="Song map">
    <div class="nbhead">
      <h1 class="nbname">Song map</h1>
      <span class="smsum">
        {s.sections.length} section{s.sections.length === 1 ? '' : 's'} · {total} bars · {SM.clock(SM.seconds(total, se.tempo))}
      </span>
      <div class="seg nbtools" role="group" aria-label="View">
        <span class="lylbl">View</span>
        {#each SM.MAP_LOOKS as v (v[0])}
          <button class={look === v[0] ? 'chip on' : 'chip'} aria-pressed={look === v[0]} onclick={() => setPref(x => (x.look = v[0]))}>
            {v[1]}
          </button>
        {/each}
      </div>
    </div>
    <div class="nbrow smsong">
      <label class="fld">
        Song
        <select id="smsong" value={String(cur())} aria-label="Song" onchange={e => setCur(+e.currentTarget.value)}>
          {#each book().songs as x, i (i)}<option value={String(i)} selected={i === cur()}>{x.name || 'Untitled'}</option>{/each}
        </select>
      </label>
      <label class="fld lytitle">
        Title
        <input
          id="smsongname"
          type="text"
          maxlength="60"
          value={s.name}
          aria-label="The song’s title"
          oninput={e => edit(() => ((song().name = e.currentTarget.value.slice(0, 60)), true))}
        />
      </label>
      <button class="chip" data-a="nav" data-v="notebook" title="The same song in the Notebook: its words">Lyrics</button>
      <button class="chip" onclick={newSong}>New song</button>
      <button class="chip" onclick={dupSong} title="A copy of this song, to try another arrangement">Duplicate song</button>
    </div>
    <div class="nbrow smsong">
      <label class="fld">
        Key
        <select
          id="smkey"
          value={s.map.key}
          aria-label="The song’s key"
          onchange={e => edit(() => SM.setKey(song(), e.currentTarget.value, s.map.mode || rawSess().mode))}
        >
          <option value="" selected={!s.map.key}>The session’s ({T.pretty(rawSess().key as NoteName)})</option>
          {#each KEYS as k (k)}<option value={k} selected={k === s.map.key}>{T.pretty(k as NoteName)}</option>{/each}
        </select>
      </label>
      {#if s.map.key}
        <label class="fld">
          Mode
          <select
            id="smmode"
            value={s.map.mode}
            aria-label="The song’s mode"
            onchange={e => edit(() => SM.setKey(song(), s.map.key, e.currentTarget.value))}
          >
            {#each KEYMODES as k (k[0])}<option value={k[0]} selected={k[0] === s.map.mode}>{k[1]}</option>{/each}
          </select>
        </label>
      {:else}
        <span class="nbnote">{modeName(se.mode)}</span>
      {/if}
      <label class="fld">
        Tempo
        <input
          id="smtempo"
          class="smnum"
          type="text"
          inputmode="numeric"
          maxlength="3"
          value={s.map.tempo ? String(s.map.tempo) : ''}
          placeholder={String(rawSess().tempo)}
          aria-label="The song’s tempo in beats a minute; empty for the session’s"
          onchange={e => {
            const v = Math.round(+e.currentTarget.value);
            edit(() => SM.setTempo(song(), v > 0 ? v : 0));
            e.currentTarget.value = s.map.tempo ? String(s.map.tempo) : '';
          }}
        />
      </label>
      <span class="nbnote" title="The band plays four beats to the bar">Time <b>4/4</b></span>
      <label class="fld">
        Count-in
        <select
          id="smcount"
          value={String(s.map.count)}
          aria-label="Bars counted in"
          onchange={e => edit(() => SM.setCount(song(), +e.currentTarget.value))}
        >
          {#each JAM_COUNTS as c (c[0])}<option value={c[0]} selected={+c[0] === s.map.count}>{c[1]}</option>{/each}
        </select>
      </label>
      <label class="fld">
        Ending
        <select
          id="smending"
          value={s.map.ending}
          aria-label="How the song ends"
          onchange={e => edit(() => SM.setEnding(song(), e.currentTarget.value))}
        >
          {#each JAM_ENDINGS as c (c[0])}<option value={c[0]} selected={c[0] === s.map.ending}>{c[1]}</option>{/each}
        </select>
      </label>
      <label class="fld">
        Lay out as
        <select
          id="smform"
          value=""
          aria-label="Lay the song out as a form"
          onchange={e => (askForm(e.currentTarget.value), (e.currentTarget.value = ''))}
        >
          <option value="">Template…</option>
          {#each SM.FORMS as f (f[0])}<option value={f[0]}>{f[1]}</option>{/each}
        </select>
      </label>
    </div>
    {#if ui.confirm.startsWith('tpl:')}
      <p class="lyask">
        Lay “{s.name || 'this song'}” out as {(SM.FORMS.find(f => f[0] === ui.confirm.slice(4)) || SM.FORMS[0])[1]}? Sections with words are
        kept; lengths, repeats and who plays are set by the form.
        <button class="chip" onclick={() => applyForm(ui.confirm.slice(4))}>Lay it out</button>
        <button class="chip" onclick={() => (ui.confirm = '')}>Keep it as it is</button>
      </p>
    {/if}
    {#if look === 'chart'}
      <Chart />
    {:else if look === 'list'}
      <ListView />
    {:else}
      <Timeline />
    {/if}
    <div class="smnotes">
      <h3>Song notes</h3>
      <textarea
        class="lypad"
        rows="3"
        maxlength={SG.SONG_MAX.notes}
        value={s.notes}
        placeholder="Anything about the whole song. The Notebook shows this same pad."
        aria-label="Song notes"
        oninput={e => edit(() => (SG.setNotes(song(), e.currentTarget.value), true))}></textarea>
    </div>
    <p class="nbnote nbfoot">
      The band plays the map with the session’s instruments and sounds, four beats to the bar. Everything here stays in this browser.
    </p>
  </div>
{/if}
