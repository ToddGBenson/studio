<!-- The lyric sheet: every section as a block with its name, what it aims for, its job line, its note and its lines.
     It is the Page view, and the Draft and Polish steps of the Path write in the same sheet. hi: marks to lay on lines
     (the findings of a check), by line id. -->
<script lang="ts">
  import { songView, type Mark, type Show } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, dict, prefs, edit } from './ui.svelte';
  import LineEd from './LineEd.svelte';
  import SecMenu from './SecMenu.svelte';
  let { hi = new Map() }: { hi?: Map<string, Mark[]> } = $props();
  const show = $derived.by((): Show => {
    const s = prefs().show;
    return { counts: s.includes('counts'), stress: s.includes('stress'), chords: s.includes('chords'), map: s.includes('map') };
  });
  const secs = $derived.by(() => {
    const marks = new Map(hi),
      sel = ui.sel;
    if (sel && sel.to > sel.from) marks.set(sel.id, [...(marks.get(sel.id) || []), { from: sel.from, to: sel.to, cls: 'sel' }]);
    return songView(dict(), song(), show, marks);
  });
</script>

<div class={['lysheet', show.stress && 'st', show.chords && 'ch', show.map && 'map']}>
  {#each secs as s (s.id)}
    <section class="lysec" data-kind={s.kind} id={'ly-' + s.id}>
      <header class="lysh">
        <h2>{s.name}</h2>
        {#if s.meta}<small title="What this section aims for">aims for {s.meta}</small>{/if}
        {#if show.counts && s.counts && !s.rep}<small title="What it has now">{s.counts} · {s.scheme}</small>{/if}
        {#if s.off}<small class="lyoff">{s.off} off</small>{/if}
        <SecMenu {s} />
      </header>
      <input
        type="text"
        class="lyjob"
        maxlength={SG.SONG_MAX.job}
        placeholder="What does this section say?"
        aria-label={`What ${s.name} says`}
        value={s.job}
        oninput={e => edit(() => SG.setField(song(), s.si, 'job', e.currentTarget.value))}
      />
      {#if s.note || ui.noteOf === 'sec:' + s.id}
        <textarea
          class="lysnote"
          rows="2"
          maxlength={SG.SONG_MAX.note}
          placeholder={`A note on ${s.name}`}
          aria-label={`A note on ${s.name}`}
          value={s.note}
          oninput={e => edit(() => SG.setField(song(), s.si, 'note', e.currentTarget.value))}></textarea>
      {/if}
      {#if s.rep}
        <p class="nbnote">
          The same words as {s.repOf}: change them there.
          <button class="chip" onclick={() => edit(() => SG.unlinkSection(song(), s.si))}>Give it its own words</button>
        </p>
        <div class="lyrepl">
          {#each s.lines as l (l.id)}{#if l.t.trim()}<div>{l.t}</div>{/if}{/each}
        </div>
      {:else}
        {#each s.lines as l, li (l.id)}
          <LineEd si={s.si} {li} {l} counts={show.counts} />
        {/each}
      {/if}
    </section>
  {/each}
</div>
