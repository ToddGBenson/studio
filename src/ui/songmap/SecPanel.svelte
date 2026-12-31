<!-- One section of the Song map, opened: its kind, length and repeats; its place in the order; its progression as chord
     cards, with where it comes from and whether it is shared; its intensity and feel; each member's level (when the view
     has no grid for that); its lyric cue; a note for each role; and the ways to take it elsewhere.
     band: show each member's level here. vertical: the view lists sections top to bottom ("Move up"). -->
<script lang="ts">
  import { T, type NoteName } from '../../theory';
  import { KINDS } from '../../songs';
  import * as SM from '../../songmap';
  import { keyScale } from '../../prog';
  import { ui, song, sess, rawSess, names, edit, progs, grooves, here, playing, select, toast, view } from './sm.svelte';
  let { si, band = false, vertical = false }: { si: number; band?: boolean; vertical?: boolean } = $props();

  const s = $derived(view());
  const sec = $derived(s.sections[si]);
  const m = $derived(sec.map);
  const nm = $derived(names());
  const se = $derived(sess());
  const items = $derived(SM.itemsOf(s, sec, rawSess()));
  const shared = $derived(SM.sharedWith(s, si));
  const cue = $derived(SM.cueOf(s, sec));
  const ci = $derived(ui.chord >= 0 && ui.chord < items.length ? ui.chord : -1);
  const total = $derived(SM.spanOf(sec));
  // the chords of the song's key, for the picker; and every root and type, for any other chord
  const inKey = $derived(T.diatonic(keyScale(se.mode), false));
  const ROOTS = $derived(
    Array.from({ length: 12 }, (_x, semi) => ({ semi, name: T.pretty(T.spell(se.key as NoteName, T.DEFAULT_IV[semi])) }))
  );
  const TYPES = (() => {
    const g: Record<string, [string, string][]> = {};
    T.CHORDS.forEach(c => (g[c.g] = g[c.g] || []).push([c.id, c.sym ? c.sym + ' · ' + c.name : c.name]));
    return Object.entries(g);
  })();
  const BEATS = [1, 2, 3, 4, 6, 8, 12, 16];
  const goes = $derived.by(() => {
    const pb = SM.progBars(items),
      r = m.bars / pb,
      bars = `${+pb.toFixed(2)} bar${pb === 1 ? '' : 's'} long`;
    if (!items.length) return 'No chords: the band plays the drums alone here.';
    return Math.abs(r - 1) < 1e-6
      ? `${bars}: once through fills the section.`
      : r > 1
        ? `${bars}: it goes round ${Number.isInteger(r) ? r : r.toFixed(1)} times in ${m.bars} bars.`
        : `${bars}: the section plays its first ${m.bars} bar${m.bars === 1 ? '' : 's'}.`;
  });
  let fromSel = $state('');
  function startFrom(v: string): void {
    fromSel = '';
    if (!v) return;
    const src = v === 'session' ? rawSess().items : (progs()[+v.slice(1)] || { items: [] }).items;
    if (!src.length) {
      toast('That progression has no chords');
      return;
    }
    edit(() => SM.startFrom(song(), si, src));
    ui.chord = -1;
  }
  function move(by: number): void {
    const to = si + by;
    if (to < 0 || to >= s.sections.length) return;
    edit(() => SM.moveSec(song(), si, by));
    ui.sel = to;
    if (ui.edit === si) ui.edit = to;
  }
  function remove(): void {
    edit(() => SM.removeSec(song(), si));
    ui.confirm = '';
    ui.chord = -1;
    ui.edit = -1;
    ui.sel = Math.max(0, Math.min(song().sections.length - 1, si));
  }
  function dup(): void {
    if (edit(() => SM.dupSec(song(), si))) select(si + 1);
    else toast('That is as many sections as a song keeps');
  }
  let noteFor = $state('');
  const noted = $derived(SM.ROLES.filter(r => m.notes[r[0]] != null || noteFor === r[0]));
  const unnoted = $derived(SM.ROLES.filter(r => m.notes[r[0]] == null && noteFor !== r[0]));
</script>

<section class="smpanel" aria-label={nm[si]}>
  <div class="smprow smphead">
    <h2>{nm[si]}</h2>
    <label class="fld">
      Kind
      <select value={sec.kind} aria-label="The kind of section" onchange={e => edit(() => SM.setKind(song(), si, e.currentTarget.value))}>
        {#each KINDS as k (k[0])}<option value={k[0]} selected={k[0] === sec.kind}>{k[1]}</option>{/each}
      </select>
    </label>
    {#if sec.kind === 'other'}
      <label class="fld">
        Name
        <input
          class="smname"
          type="text"
          maxlength="30"
          value={sec.label}
          placeholder="Solo, Interlude…"
          aria-label="The section’s name"
          oninput={e => edit(() => SM.setLabel(song(), si, e.currentTarget.value))}
        />
      </label>
    {/if}
    <span class="smgrow"></span>
    <button class="chip" disabled={si === 0} onclick={() => move(-1)}>{vertical ? 'Move up' : 'Move left'}</button>
    <button class="chip" disabled={si >= s.sections.length - 1} onclick={() => move(1)}>{vertical ? 'Move down' : 'Move right'}</button>
    <button class="chip" onclick={dup}>Duplicate</button>
    {#if ui.confirm === 'remove'}
      <span class="lyask">
        Remove {nm[si]}{sec.lines.some(l => l.t.trim()) ? ' and its words' : ''}?
        <button class="chip" onclick={remove}>Remove</button>
        <button class="chip" onclick={() => (ui.confirm = '')}>Keep</button>
      </span>
    {:else}
      <button class="chip" disabled={s.sections.length < 2} onclick={() => (ui.confirm = 'remove')}>Remove</button>
    {/if}
  </div>

  <div class="smpcols">
    <div class="smpcol">
      <div class="smprow">
        <span class="smstep" role="group" aria-label="Bars">
          <span class="lylbl">Bars</span>
          <button
            class="chip sq"
            aria-label="One bar fewer"
            disabled={m.bars <= 1}
            onclick={() => edit(() => SM.setBars(song(), si, m.bars - 1))}
          >
            −
          </button>
          <b>{m.bars}</b>
          <button
            class="chip sq"
            aria-label="One bar more"
            disabled={m.bars >= SM.MAP_MAX.bars}
            onclick={() => edit(() => SM.setBars(song(), si, m.bars + 1))}
          >
            +
          </button>
        </span>
        <span class="seg" role="group" aria-label="Play it this many times">
          <span class="lylbl">Play it</span>
          {#each [1, 2, 3, 4] as t (t)}
            <button
              class={m.times === t ? 'chip on' : 'chip'}
              aria-pressed={m.times === t}
              onclick={() => edit(() => SM.setTimes(song(), si, t))}
            >
              ×{t}
            </button>
          {/each}
        </span>
        <span class="nbnote">{total} bar{total === 1 ? '' : 's'}, about {SM.clock(SM.seconds(total, se.tempo))}</span>
      </div>

      <div class="smprow">
        <h3>Progression</h3>
        <label class="fld">
          From
          <select
            value={m.src}
            aria-label="Where this section’s progression comes from"
            onchange={e => {
              const v = e.currentTarget.value;
              edit(() => (v === 'own' ? SM.unlink(song(), si, rawSess()) : SM.link(song(), si, v)));
              ui.chord = -1;
            }}
          >
            {#each SM.linkChoices(s, si) as k (k[0])}<option value={k[0]} selected={k[0] === m.src}>{k[1]}</option>{/each}
            <option value="own" selected={m.src === 'own'}>Its own chords</option>
          </select>
        </label>
        <label class="fld">
          Start it from
          <select value={fromSel} aria-label="Start this progression from another one" onchange={e => startFrom(e.currentTarget.value)}>
            <option value="">Choose…</option>
            <option value="session">The session’s progression</option>
            {#if progs().length}
              <optgroup label="Saved in Repertoire">
                {#each progs() as p, i (i)}<option value={'p' + i}>{p.name}</option>{/each}
              </optgroup>
            {/if}
          </select>
        </label>
      </div>
      <div class="smcards" role="group" aria-label="The chords of this section">
        {#each items as it, i (i)}
          <button class={['smcard', ci === i && 'on']} aria-pressed={ci === i} onclick={() => (ui.chord = ci === i ? -1 : i)}>
            <b>{SM.chordName(se.key, it)}</b><small>{SM.chordNumeral(it)} · {it.b} beat{it.b === 1 ? '' : 's'}</small>
          </button>
        {/each}
        <button
          class="chip sq"
          aria-label="Add a chord"
          title="Add a chord after the one selected"
          disabled={items.length >= SM.MAP_MAX.chords}
          onclick={() => {
            const at = ci >= 0 ? ci : items.length - 1;
            if (edit(() => SM.addChord(song(), si, at, rawSess()))) ui.chord = at + 1;
          }}
        >
          +
        </button>
        <button
          class="chip sq"
          aria-label="Remove the chord selected"
          title="Remove the chord selected (the last one when none is)"
          disabled={!items.length}
          onclick={() => {
            edit(() => SM.dropChord(song(), si, ci >= 0 ? ci : items.length - 1, rawSess()));
            ui.chord = -1;
          }}
        >
          −
        </button>
      </div>
      {#if ci >= 0}
        <div class="smprow smpick" role="group" aria-label="Change the chord selected">
          <span class="lylbl">Chord {ci + 1}: change to</span>
          {#each inKey as d (d.semi + d.q)}
            <button
              class={items[ci].semi === d.semi && items[ci].q === d.q ? 'chip on' : 'chip'}
              aria-pressed={items[ci].semi === d.semi && items[ci].q === d.q}
              onclick={() => edit(() => SM.setChord(song(), si, ci, d.semi, d.q, rawSess()))}
            >
              {T.chordName(T.spell(se.key as NoteName, d.iv), d.q)}
            </button>
          {/each}
        </div>
        <div class="smprow smpick">
          <label class="fld">
            Root
            <select
              value={String(items[ci].semi)}
              aria-label="The chord’s root"
              onchange={e => edit(() => SM.setChord(song(), si, ci, +e.currentTarget.value, items[ci].q, rawSess()))}
            >
              {#each ROOTS as r (r.semi)}<option value={String(r.semi)} selected={r.semi === items[ci].semi}>{r.name}</option>{/each}
            </select>
          </label>
          <label class="fld">
            Type
            <select
              value={items[ci].q}
              aria-label="The chord’s type"
              onchange={e => edit(() => SM.setChord(song(), si, ci, items[ci].semi, e.currentTarget.value, rawSess()))}
            >
              {#each TYPES as [g, list] (g)}
                <optgroup label={g}>
                  {#each list as c (c[0])}<option value={c[0]} selected={c[0] === items[ci].q}>{c[1]}</option>{/each}
                </optgroup>
              {/each}
            </select>
          </label>
          <label class="fld">
            Beats
            <select
              value={String(items[ci].b)}
              aria-label="How many beats the chord lasts"
              onchange={e => edit(() => SM.setBeats(song(), si, ci, +e.currentTarget.value, rawSess()))}
            >
              {#each [...new Set([...BEATS, items[ci].b])].sort((a, b) => a - b) as b (b)}
                <option value={String(b)} selected={b === items[ci].b}>{b}</option>
              {/each}
            </select>
          </label>
        </div>
      {/if}
      <p class="nbnote">
        {goes}
        {#if m.src === 'own'}
          Used by this section only.
        {:else if shared.length}
          <b>
            Shared by {[si, ...shared]
              .sort((a, b) => a - b)
              .map(i => nm[i])
              .join(', ')}.
          </b> Change it once and they all change.
        {:else}
          {SM.srcText(s, sec)}.
        {/if}
      </p>
      {#if m.src !== 'own'}
        <div class="smprow">
          <button
            class="chip"
            onclick={() => {
              edit(() => SM.unlink(song(), si, rawSess()));
              ui.chord = -1;
            }}
          >
            Unlink {nm[si]}
          </button>
          <span class="nbnote">gives it a copy of its own</span>
        </div>
      {/if}
    </div>

    <div class="smpcol">
      <div class="smprow">
        <span class="seg" role="group" aria-label="Intensity">
          <span class="lylbl">Intensity</span>
          {#each [1, 2, 3, 4, 5] as l (l)}
            <button
              class={m.level === l ? 'chip on sq' : 'chip sq'}
              aria-pressed={m.level === l}
              onclick={() => edit(() => SM.setLevel(song(), si, l))}
            >
              {l}
            </button>
          {/each}
        </span>
        <label class="fld">
          Feel
          <select
            value={m.feel}
            aria-label="The drum groove this section is played with"
            onchange={e => edit(() => SM.setFeel(song(), si, e.currentTarget.value))}
          >
            <option value="" selected={!m.feel}>The session’s groove</option>
            {#each grooves() as g (g)}<option value={g} selected={g === m.feel}>{g}</option>{/each}
            {#if m.feel && !grooves().includes(m.feel)}<option value={m.feel} selected>{m.feel} (gone: the session’s plays)</option>{/if}
          </select>
        </label>
      </div>
      {#if band}
        <h3>The band in this section</h3>
        <div class="smband">
          {#each SM.MEMBERS as [id, name] (id)}
            <div class="smbrow" role="group" aria-label={name}>
              <span class="smbname">
                {name}{#if id === 'you'}<small>your part</small>{/if}
              </span>
              <span class="seg">
                {#each SM.LEVELS as l, k (l)}
                  <button
                    class={m.mix[id] === k ? 'chip on' : 'chip'}
                    aria-pressed={m.mix[id] === k}
                    onclick={() => edit(() => SM.setMix(song(), si, id, k))}
                  >
                    {l}
                  </button>
                {/each}
              </span>
            </div>
          {/each}
        </div>
      {/if}
      <h3>Notes for this section</h3>
      {#each noted as [id, name] (id)}
        <label class="fld smnote">
          <span>{name}</span>
          <input
            type="text"
            maxlength={SM.MAP_MAX.note}
            value={m.notes[id] || ''}
            aria-label={'Note for ' + name.toLowerCase()}
            oninput={e => {
              // (a note being emptied keeps its box until the box is left)
              noteFor = id;
              edit(() => SM.setNote(song(), si, id, e.currentTarget.value));
            }}
            onblur={() => noteFor === id && (noteFor = '')}
          />
        </label>
      {/each}
      {#if unnoted.length}
        <div class="smprow">
          <span class="lylbl">Add a note for</span>
          {#each unnoted as [id, name] (id)}
            <button
              class="chip"
              onclick={e => {
                noteFor = id;
                const row = e.currentTarget.closest('.smpcol');
                setTimeout(
                  () => (row?.querySelector(`input[aria-label="Note for ${name.toLowerCase()}"]`) as HTMLInputElement | null)?.focus(),
                  30
                );
              }}
            >
              {name}
            </button>
          {/each}
        </div>
      {/if}
      <div class="smprow smcue">
        {#if cue.lyric}
          <span class="nbnote">Lyric cue from the Notebook: <i>“{cue.text}”</i></span>
        {:else}
          <label class="fld smnote">
            <span>Lyric cue</span>
            <input
              type="text"
              maxlength={SM.MAP_MAX.cue}
              value={m.cue}
              placeholder="No words in the Notebook for this section: write a cue, or “instrumental”"
              aria-label="Lyric cue"
              oninput={e => edit(() => SM.setCue(song(), si, e.currentTarget.value))}
            />
          </label>
        {/if}
      </div>
    </div>
  </div>
  <div class="smprow">
    <button class="chip" data-a="smplay" data-v={si} title="Play the song from this section">Play from here</button>
    <button
      class="chip"
      data-a="smsend"
      data-v={si}
      disabled={!items.length}
      title="Load this section’s progression into the session and open Rehearsal"
    >
      Send to Rehearsal
    </button>
    <button
      class="chip"
      data-a="smjam"
      data-v={si}
      disabled={!items.length}
      title="Load this section’s progression into the session and open Jam"
    >
      Open in Jam
    </button>
    {#if playing() && !here()}<span class="nbnote">Another song is playing.</span>{/if}
  </div>
</section>
