<!-- The Jam page's controls, above the chords: a main row (what to jam on, your role, the tempo, Play), then three groups that
     fold open (the band, trading and solos, shape and ending) and the saved set-ups; under them where the jam is and what to do. -->
<script lang="ts">
  import type { JamTopProps } from './types';
  import Select from './Select.svelte';
  import Chips from './Chips.svelte';
  import Icon from './Icon.svelte';
  let p: JamTopProps = $props();
</script>

{#snippet group(id: string, title: string)}
  <button class={p.open[id] ? 'jgh on' : 'jgh'} data-a="jamgrp" data-v={id} aria-expanded={p.open[id]} aria-controls={'jg-' + id}>
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <b>{title}</b><small>{p.sums[id]}</small>
  </button>
{/snippet}

<div class="jam" role="group" aria-label="Jam">
  <div class="jrow jmainrow">
    <h1 class="jtitle">Jam <small>in {p.keyName}</small></h1>
    <label class="fld">
      Jam on <Select id="jform" action="jamform" label="Jam on" value={p.form.value} options={p.form.options} />
    </label>
    <label class="fld">
      Your role <Select id="jrole" action="jamrole" label="Your role" value={p.role.value} options={p.role.options} />
    </label>
    <label class="fld jtempo">
      Tempo <input id="ptempo" type="range" min="50" max="200" value={p.tempo} data-a="ptempo" /><b id="ptv">{p.tempo}</b>
    </label>
    <span class="jplay">
      <button class="btn pri" data-a="pplay" data-v="" disabled={!p.hasChords}>
        <Icon name={p.playing ? 'stop' : 'play'} />{p.playing ? 'Stop' : 'Play'}
      </button>
      {#if p.canEnd}
        <button
          class={p.armed ? 'chip on' : 'chip'}
          data-a="jamend"
          aria-pressed={p.armed}
          title="The band plays to the end of the form and then ends"
        >
          {p.armed ? 'Last time: ending…' : 'Last time'}
        </button>
      {/if}
      {#if p.undo}<button class="chip" data-a="jamundo" title="Put back the chords, key, tempo and feel from before">Undo</button>{/if}
    </span>
  </div>

  <div class="jgroups">
    <div class="jg">
      {@render group('parts', 'Parts')}
      {#if p.open.parts}
        <div class="jgb" id="jg-parts">
          <div class="jrow">
            <label class="fld">
              Bass line
              <Select id="jbass" action="jambass" label="Bass line" value={p.parts.bass.value} options={p.parts.bass.options} />
            </label>
            <label class="fld">
              Chords
              <Select id="jchords" action="jamchords" label="Chords" value={p.parts.chords.value} options={p.parts.chords.options} />
            </label>
            <label class="fld">
              Arpeggios
              <Select id="jarps" action="jamarps" label="Arpeggios" value={p.parts.arps.value} options={p.parts.arps.options} />
            </label>
          </div>
          <div class="jrow">
            <span class="jlab">The instrument shows</span>
            <span class="jchips" role="group" aria-label="The instrument shows"><Chips action="jamshow" items={p.parts.show} /></span>
          </div>
          <p class="jnote">{p.parts.note}</p>
        </div>
      {/if}
    </div>
    <div class="jg">
      {@render group('band', 'The band')}
      {#if p.open.band}
        <div class="jgb" id="jg-band">
          <div class="jrow">
            <label class="fld">
              Key <Select id="jkey" action="jamkey" label="Key" value={p.key.value} options={p.key.options} />
            </label>
            <span class="jchips" role="group" aria-label="Transpose">
              <button class="chip" data-a="jamkey" data-v="-1" title="Down a semitone" aria-label="Down a semitone">−</button>
              <button class="chip" data-a="jamkey" data-v="+1" title="Up a semitone" aria-label="Up a semitone">+</button>
            </span>
            <span class="jlab">A form loads in</span>
            <span class="jchips" role="group" aria-label="A form loads in"><Chips action="jamkeyin" items={p.keyIn} /></span>
          </div>
          {#if p.usual}<p class="jnote">{p.usual} Now: {p.keyName}.</p>{/if}
          <div class="jrow">
            <label class="fld">
              Groove <Select id="jgroove" action="jamgroove" label="Groove" value={p.groove.value} options={p.groove.options} />
            </label>
            <label class="fld" title="Sets the groove and the bass line that come nearest to a feeling">
              Feel <Select id="jfeel" action="jamfeel" label="Feel" value={p.feel.value} options={p.feel.options} />
            </label>
          </div>
          <div class="jmembers">
            {#each p.members as m (m.id)}
              <div class="jmem" role="group" aria-label={m.label}>
                <b>{m.label}</b>
                <span class="jchips"><Chips action="jammember" items={m.items} /></span>
                <small>{m.note}</small>
              </div>
            {/each}
          </div>
          <p class="jnote">
            In and Out hold for this page only: the Band pages keep their own settings.
            <button class="chip" data-a="jamreset" title="Every choice of the Jam page back to how it starts">
              Reset the jam settings
            </button>
          </p>
        </div>
      {/if}
    </div>

    <div class="jg">
      {@render group('trade', 'Trading and solos')}
      {#if p.open.trade}
        <div class="jgb" id="jg-trade">
          <div class="jrow">
            <label class="fld">
              The band <Select id="jband" action="jamband" label="The band" value={p.band.value} options={p.band.options} />
            </label>
          </div>
          {#if p.trading}
            <div class="jrow">
              <span class="jlab">Each side</span>
              <span class="jchips" role="group" aria-label="Each side"><Chips action="jamtlen" items={p.tlen} /></span>
            </div>
            <div class="jrow">
              <span class="jchips" role="group" aria-label="Who starts"><Chips action="jamfirst" items={p.first} /></span>
              <label class="fld">
                Who answers <Select id="janswer" action="jamanswer" label="Who answers" value={p.answer.value} options={p.answer.options} />
              </label>
            </div>
            <div class="jrow">
              <span class="jlab">Under your bars</span>
              <span class="jchips" role="group" aria-label="Under your bars"><Chips action="jamunder" items={p.under} /></span>
            </div>
          {:else if p.solos}
            <div class="jrow">
              <span class="jlab">A chorus each</span>
              <span class="jorder" role="group" aria-label="Solo order">
                {#each p.order as o, i}
                  <span class="jsolo">
                    <b>{i + 1}</b>{o}{#if p.order.length > 1}<button
                        data-a="jamorder"
                        data-v={'del|' + i}
                        aria-label={`Take ${o} out of the order`}
                        title="Take out"
                      >
                        ×
                      </button>{/if}
                  </span>
                {/each}
              </span>
            </div>
            <div class="jrow">
              <span class="jlab">Add</span>
              <span class="jchips" role="group" aria-label="Add a soloist">
                {#each p.soloists as [v, l] (v)}
                  <button class="chip" data-a="jamorder" data-v={'add|' + v} disabled={p.order.length >= 8}>{l}</button>
                {/each}
              </span>
            </div>
            <p class="jnote">The order goes round until the tune ends.</p>
          {:else}
            <p class="jnote">Choose “Trades with you” or “Solos in turn” to set who plays when.</p>
          {/if}
        </div>
      {/if}
    </div>

    <div class="jg">
      {@render group('shape', 'Shape and ending')}
      {#if p.open.shape}
        <div class="jgb" id="jg-shape">
          <div class="jrow">
            <span class="jchips" role="group" aria-label="Count-in"><Chips action="jamcount" items={p.count} /></span>
          </div>
          <div class="jrow">
            <label class="fld">
              Length
              <Select
                id="jchoruses"
                action="jamchoruses"
                label="Length"
                value={p.choruses.value}
                options={p.choruses.options}
                disabled={p.choruses.disabled}
              />
            </label>
            <label class="fld">
              Ending <Select id="jending" action="jamending" label="Ending" value={p.ending.value} options={p.ending.options} />
            </label>
          </div>
          {#if p.endText}<p class="jnote">{p.endText}</p>{/if}
          <div class="jrow">
            <span class="jlab">The long jam</span>
            <button class={p.shapeOn ? 'chip on' : 'chip'} data-a="jamband" data-v={p.shapeOn ? 'all' : 'shape'} aria-pressed={p.shapeOn}>
              {p.shapeOn ? 'On' : 'Off'}
            </button>
            <span class="jnote">{p.shapeBars}</span>
            <button class="chip" data-a="jamshapereset" title="The eight sections as they start">Reset the sections</button>
          </div>
          <div class="jsecs" role="group" aria-label="The sections of the long jam">
            {#each p.shape as s (s.i)}
              <div class={s.on ? 'jsec' : 'jsec out'}>
                <button
                  class={s.on ? 'chip on' : 'chip'}
                  data-a="jamsec"
                  data-v={s.i + '|on'}
                  aria-pressed={s.on}
                  title={s.on ? 'Leave this section out' : 'Put this section back'}
                >
                  {s.name}
                </button>
                <small>{s.who} · {s.bars}</small>
                <select data-a="jamsec" data-k="len" data-i={s.i} aria-label={s.name + ': length'} value={s.len} disabled={!s.on}>
                  {#each p.lens as [v, l] (v)}<option value={v} selected={v === s.len}>{l}</option>{/each}
                </select>
                <select data-a="jamsec" data-k="level" data-i={s.i} aria-label={s.name + ': how loud'} value={s.level} disabled={!s.on}>
                  {#each p.levels as [v, l] (v)}<option value={v} selected={v === s.level}>{l}</option>{/each}
                </select>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <div class="jg">
      {@render group('saved', 'Saved jams')}
      {#if p.open.saved}
        <div class="jgb" id="jg-saved">
          <div class="jrow">
            <input
              id="jname"
              type="text"
              data-a="jamname"
              maxlength="60"
              placeholder="Name this jam"
              aria-label="Name this jam"
              value={p.name}
            />
            <button class="chip" data-a="jamsave" disabled={!p.hasChords}>Save this set-up</button>
          </div>
          {#if p.saved.length}
            <ul class="jsaved">
              {#each p.saved as j (j.i + j.name)}
                <li>
                  <button class="chip" data-a="jamload" data-v={j.i} title="Load this tune and its jam settings">{j.name}</button>
                  <small>{j.meta}</small>
                  <button class="chip del" data-a="jamdel" data-v={j.i} aria-label={`Delete ${j.name}`} title="Delete">×</button>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="jnote">A saved jam keeps the tune (key, chords, tempo, groove) and every choice on this page.</p>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if p.routine}
    <div class="jroutine" role="status" aria-label="Practice routine">
      <span class="tag">Routine · {p.routine.n} of {p.routine.of}</span>
      <p><b>{p.routine.name}.</b> {p.routine.text} <small>{p.routine.hint}</small></p>
      <b class="jclock" aria-label="Time left in this stage">{p.routine.left}</b>
      <button class="chip" data-a="jamroutine" data-v="next">{p.routine.n < p.routine.of ? 'Next stage' : 'Finish'}</button>
      <button class="chip" data-a="jamroutine" data-v="stop">Stop the routine</button>
    </div>
  {/if}
  {#if p.phase || p.text || p.lane.length || p.lines.length}
    <div class={p.lines.length && (p.text || p.lane.length) ? 'jbody two' : 'jbody'}>
      {#if p.phase || p.text || p.lane.length}
        <div class="jmain">
          {#if p.phase === 'count'}
            <p class="jtext">
              <b>Counting in…</b>
              {p.countBars === 2 ? 'two bars' : 'one bar'}, then the top of the form.
            </p>
          {:else if p.phase === 'tag'}
            <p class="jtext"><b>The tag.</b> The last bars again, three times in all, then the home chord.</p>
          {:else if p.phase === 'end'}
            <p class="jtext"><b>The last chord.</b> Land on it with the band and let it ring.</p>
          {:else if p.text}
            <p class="jtext">{p.text}</p>
          {/if}
          {#if p.lane.length}
            <div class="jlane" style="--n:{Math.min(4, p.lane.length)}" aria-label="Whose bars these are">
              {#each p.lane as s}
                <span class={['jseg', s.you && 'you', s.on && 'on']}><b>{s.label}</b><small>{s.sub}</small></span>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      {#if p.lines.length}
        <div class="jdo">
          <span class="tag">{p.head}</span>
          <ul>
            {#each p.lines as l}<li>{l}</li>{/each}
          </ul>
        </div>
      {/if}
    </div>
  {/if}
</div>
