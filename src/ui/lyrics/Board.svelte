<!-- The Board: the song as a row of section cards (job, target, how full, how many lines are off); the card picked opens
     below with its fields and its lines, compared against its target or beside its twin; and a side column with scraps,
     rhyme families, the Notebook's tools, notes and brainstorm. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { songView } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, dict, prefs, edit, toast } from './ui.svelte';
  import LineEd from './LineEd.svelte';
  import SecMenu from './SecMenu.svelte';
  import Side from './Side.svelte';
  let { tools }: { tools: Snippet } = $props();
  const SCHEMES = ['AABB', 'ABAB', 'ABCB', 'ABBA', 'AAAA', 'AABA', 'AAB', 'XAXA'];
  const secs = $derived.by(() => {
    const marks = new Map(),
      sel = ui.sel;
    if (sel && sel.to > sel.from) marks.set(sel.id, [{ from: sel.from, to: sel.to, cls: 'sel' }]);
    return songView(dict(), song(), { counts: true, stress: false, chords: prefs().show.includes('chords'), map: false }, marks);
  });
  const ci = $derived(Math.max(0, Math.min(secs.length - 1, ui.card)));
  const s = $derived(secs[ci]);
  const twin = $derived(s.twin >= 0 ? secs[s.twin] : null);
  const beside = $derived(ui.compare === 'twin' && !!twin);
  const lines = $derived(secs.reduce((n, x) => n + (x.rep ? 0 : x.written), 0));
  const set = (f: 'job' | 'who' | 'whom' | 'when' | 'where' | 'note', v: string): boolean => edit(() => SG.setField(song(), ci, f, v));
  const FIELDS: ['who' | 'whom' | 'when' | 'where', string][] = [
    ['who', 'Who'],
    ['whom', 'To whom'],
    ['when', 'When'],
    ['where', 'Where']
  ];
</script>

<div class="lyplanhead">
  <b>The plan</b>
  <span>{secs.length} {secs.length === 1 ? 'section' : 'sections'} · {lines} {lines === 1 ? 'line' : 'lines'} written</span>
  <label class="fld">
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
  <label class="fld">
    Add
    <select
      aria-label="Add a section at the end"
      onchange={e => {
        const k = e.currentTarget.value;
        e.currentTarget.value = '';
        if (!k) return;
        const i = SG.addSection(song(), k);
        if (i < 0) return toast('The song has as many sections as it can hold');
        edit(() => true);
        ui.card = i;
      }}
    >
      <option value="">A section…</option>
      {#each SG.KINDS as k (k[0])}<option value={k[0]}>{k[1]}</option>{/each}
    </select>
  </label>
</div>
<div class="lycards" role="group" aria-label="Sections">
  {#each secs as c, i (c.id)}
    <button
      class={i === ci ? 'lycard on' : 'lycard'}
      data-kind={c.kind}
      aria-pressed={i === ci}
      onclick={() => ((ui.card = i), (ui.menu = ''))}
    >
      <b>{c.name}</b>
      <i>{c.rep ? `same words as ${c.repOf}` : c.job || 'No job yet: what does it say?'}</i>
      <small>{c.meta || (c.twinName ? `like ${c.twinName}` : 'no target')}</small>
      <span class="lyfill">
        <span class="lymeter"><span style={`width:${Math.min(100, c.want ? (c.written / c.want) * 100 : 0)}%`}></span></span>
        {c.written} of {c.want}
        {c.want === 1 ? 'line' : 'lines'}{#if c.off}<em>{c.off} off</em>{/if}
      </span>
    </button>
  {/each}
</div>
<div class="lywrap">
  <div class="lymain lyopen">
    <div class="lysh">
      <h2>{s.name}</h2>
      {#if !s.rep}
        <label class="fld">
          Rhyme
          <select
            value={s.wantScheme}
            aria-label="The rhyme scheme this section aims for"
            onchange={e => edit(() => SG.setTarget(song(), ci, 'scheme', e.currentTarget.value))}
          >
            <option value="">None</option>
            {#each SCHEMES.includes(s.wantScheme) || !s.wantScheme ? SCHEMES : [s.wantScheme, ...SCHEMES] as x (x)}
              <option value={x} selected={x === s.wantScheme}>{x}</option>
            {/each}
          </select>
        </label>
        <label class="fld">
          Syllables
          <input
            type="text"
            class="lysylin"
            maxlength="60"
            placeholder="8-6-8-6"
            value={s.wantSyl}
            aria-label="The syllable count each line aims for"
            onchange={e => edit(() => SG.setTarget(song(), ci, 'syl', e.currentTarget.value))}
          />
        </label>
      {/if}
      <SecMenu {s} label="Section" />
    </div>
    <label class="lyfield wide">
      Job
      <input
        type="text"
        maxlength={SG.SONG_MAX.job}
        placeholder="What does this section say?"
        value={s.job}
        oninput={e => set('job', e.currentTarget.value)}
      />
    </label>
    <div class="lyfields">
      {#each FIELDS as f (f[0])}
        <label class="lyfield">
          {f[1]}
          <input type="text" maxlength={SG.SONG_MAX.field} value={s[f[0]]} oninput={e => set(f[0], e.currentTarget.value)} />
        </label>
      {/each}
    </div>
    <label class="lyfield wide">
      Note
      <input
        type="text"
        maxlength={SG.SONG_MAX.note}
        placeholder={`A note on ${s.name}`}
        value={s.note}
        oninput={e => set('note', e.currentTarget.value)}
      />
    </label>
    {#if s.rep}
      <p class="nbnote">
        The same words as {s.repOf}: change them there.
        <button class="chip" onclick={() => edit(() => SG.unlinkSection(song(), ci))}>Give it its own words</button>
      </p>
      <div class="lyrepl">
        {#each s.lines as l (l.id)}{#if l.t.trim()}<div>{l.t}</div>{/if}{/each}
      </div>
    {:else}
      <div class="lycmp">
        <div class="seg lytabs" role="group" aria-label="Compare">
          <button class={!beside ? 'chip on' : 'chip'} aria-pressed={!beside} onclick={() => (ui.compare = 'target')}>
            Against the target
          </button>
          <button class={beside ? 'chip on' : 'chip'} aria-pressed={beside} disabled={!twin} onclick={() => (ui.compare = 'twin')}>
            Beside {twin ? twin.name : 'its twin'}
          </button>
        </div>
        <span class="nbnote">
          {#if beside}
            Line by line: syllables and stresses. Amber means the tune of {twin?.name} will not fit.
          {:else if s.meta || twin}
            Amber marks a line that misses {s.meta ? 'the target' : `what ${twin?.name} does`}.
          {:else}
            Set a rhyme scheme or syllable counts above to check the lines against them.
          {/if}
        </span>
      </div>
      <div class={beside ? 'lypairs two' : 'lypairs'}>
        {#each s.lines as l, li (l.id)}
          {#if beside && twin}
            {@const t = twin.lines[li]}
            <div class="lytwin">
              {#if t && t.t.trim()}
                <span class="lyn">{t.est ? '≈' : ''}{t.syl}</span>
                <div>
                  <div>{t.t}</div>
                  <div class="lypat">{t.stress}</div>
                </div>
              {:else}
                <span class="lyn"></span><i>{twin.name} has no line {li + 1}</i>
              {/if}
            </div>
          {/if}
          <LineEd si={ci} {li} {l} pattern />
        {/each}
      </div>
    {/if}
  </div>
  <Side tabs={['scraps', 'fams', 'tools', 'notes', 'brain', 'words']} {tools} />
</div>
