<!-- The Chart: the song top to bottom as a rehearsal chart. One block for each section: its letter and name, its bars
     four to a line with bar lines and chords (a bar that only goes on with the chord before shows a repeat-bar sign),
     repeat signs with the number of times, the lyric cue, a strip of who plays (tap a mark to change it) and the notes
     for each role. Edit opens the section in place; every section can be played from. The performance view swaps the
     page for the section sounding and the next one. The chart can be copied as text and printed. -->
<script lang="ts">
  import * as SM from '../../songmap';
  import { ui, song, names, sel, select, edit, here, sess, rawSess, setSteer, copyText, view } from './sm.svelte';
  import Icon from '../Icon.svelte';
  import Where from './Where.svelte';
  import SecPanel from './SecPanel.svelte';
  import AddSec from './AddSec.svelte';
  import Perf from './Perf.svelte';

  const SHORT: Record<string, string> = { drums: 'Dr', bass: 'Ba', keys: 'Ke', guitar: 'Gt', lead: 'Ld', you: 'You' };
  const s = $derived(view());
  const nm = $derived(names());
  const n = $derived(here());
  const se = $derived(sess());
  const rows = $derived(
    s.sections.map(sec => ({
      bars: SM.chartBars(SM.itemsOf(s, sec, rawSess()), sec.map.bars, se.key),
      cue: SM.cueOf(s, sec),
      notes: SM.ROLES.filter(r => sec.map.notes[r[0]]).map(r => [r[1], sec.map.notes[r[0]]])
    }))
  );
  /** Back a section, or on to the next: at the next bar line while the band plays; otherwise the selection moves. */
  function step(by: number): void {
    const to = Math.max(0, Math.min(s.sections.length - 1, (n ? n.si : sel()) + by));
    if (n) setSteer(x => (x.next = { id: s.sections[to].id, when: 'bar' }));
    else select(to);
  }
  /** Print only the chart: a copy of it is put on a sheet of its own at the end of the page, and the print stylesheet
   *  hides the rest and draws it dark on white. */
  function print(): void {
    document.querySelectorAll('.smprintout').forEach(x => x.remove());
    const src = document.querySelector('.smchart');
    if (!src) return;
    const out = document.createElement('div');
    out.className = 'smprintout';
    out.appendChild(src.cloneNode(true));
    document.body.appendChild(out);
    document.body.classList.add('smprinting');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('smprinting');
        out.remove();
      },
      { once: true }
    );
    setTimeout(() => window.print(), 50);
  }
</script>

<div class="smbar">
  <button class={n ? 'btn pri' : 'btn pri idle'} data-a="pplay" data-v=""><Icon name={n ? 'stop' : 'play'} />{n ? 'Stop' : 'Play'}</button>
  <button class="chip" data-a="smplay" data-v="0">From the top</button>
  <span class="seg" role="group" aria-label="What the page shows">
    <button class={ui.perf ? 'chip' : 'chip on'} aria-pressed={!ui.perf} onclick={() => (ui.perf = false)}>Chart</button>
    <button class={ui.perf ? 'chip on' : 'chip'} aria-pressed={ui.perf} onclick={() => (ui.perf = true)}>Performance view</button>
  </span>
  {#if ui.perf}
    <button class="chip" onclick={() => step(-1)}>Back a section</button>
    <button class="chip" onclick={() => step(1)}>Skip a section</button>
  {:else}
    <button class="chip" onclick={() => copyText(SM.chartText(s, rawSess()), 'Chart copied as text')}>Copy as text</button>
    <button class="chip" onclick={print}>Print</button>
  {/if}
  <Where />
</div>

{#if ui.perf}
  <Perf />
{:else}
  <div class="smchart">
    <div class="smchead">
      <b>{s.name || 'Song'}</b>
      <span>
        {SM.chartText(s, rawSess()).split('\n')[1]}
      </span>
    </div>
    {#each s.sections as sec, i (sec.id)}
      <div class={['smcrow', 'k-' + sec.kind, sel() === i && 'on', n && n.si === i && 'now']}>
        <div class="smcname">
          <span class="smletter">{SM.letter(i)}</span>
          <div>
            <button class="smcn" onclick={() => select(i)} aria-pressed={sel() === i}>{nm[i]}</button>
            <small>
              {sec.map.bars} bar{sec.map.bars === 1 ? '' : 's'}{sec.map.times > 1 ? ', ×' + sec.map.times : ''} · intensity {sec.map
                .level}{sec.map.feel ? ' · ' + sec.map.feel : ''}
            </small>
            {#if rows[i].cue.text}<i>“{rows[i].cue.text}”</i>{/if}
          </div>
        </div>
        <div class="smcbars" role="group" aria-label={'The bars of ' + nm[i]}>
          {#each rows[i].bars as c, b (b)}
            <span
              class={[
                'smcb',
                sec.map.times > 1 && b === 0 && 'rs',
                sec.map.times > 1 && b === rows[i].bars.length - 1 && 're',
                (b % 4 === 3 || b === rows[i].bars.length - 1) && 'last',
                n && n.si === i && n.phase === 'form' && n.bar === b && 'now'
              ]}
            >
              {#if c === '%'}<span class="pct" title="Repeat the bar before">%</span>{:else}{c || '–'}{/if}
              {#if sec.map.times > 1 && b === rows[i].bars.length - 1}<em>×{sec.map.times}</em>{/if}
            </span>
          {/each}
        </div>
        <div class="smcside">
          <div class="smwho" role="group" aria-label={'Who plays in ' + nm[i]}>
            {#each SM.MEMBERS as [id, name] (id)}
              <button
                class={'smw lv' + sec.map.mix[id]}
                aria-label={`${name}: ${SM.LEVELS[sec.map.mix[id]]}. Tap to change.`}
                title={`${name}: ${SM.LEVELS[sec.map.mix[id]]}`}
                onclick={() => edit(() => SM.setMix(song(), i, id))}
              >
                {SHORT[id]}
              </button>
            {/each}
          </div>
          {#each rows[i].notes as [who, text] (who)}<p class="smcnote"><b>{who === 'Everyone' ? 'All' : who}:</b> {text}</p>{/each}
          <div class="smcacts">
            <button
              class={ui.edit === i ? 'chip on' : 'chip'}
              aria-expanded={ui.edit === i}
              onclick={() => {
                select(i);
                ui.edit = ui.edit === i ? -1 : i;
              }}
            >
              {ui.edit === i ? 'Done' : 'Edit'}
            </button>
            <button class="chip" data-a="smplay" data-v={i}>Play from here</button>
          </div>
        </div>
      </div>
      {#if ui.edit === i}<SecPanel si={i} band vertical />{/if}
    {/each}
  </div>
  <div class="smbar smlegend">
    <AddSec />
    <span class="nbnote">
      The six marks on each row are drums, bass, keys, guitar, lead and you: fuller means louder, struck through means out. % repeats the
      bar before.
    </span>
  </div>
{/if}
