<!-- The Timeline: the song left to right. Section blocks as wide as their bars (with repeats), a bar ruler, the intensity
     curve over the same columns (drag across it to draw), and the grid of who plays in each section (tap a cell to go
     round Out, Light, In, Full). A playhead runs through all of it; a loop is a bracket under the blocks. The section
     selected opens in the panel below. On a phone the timeline scrolls inside its own box. -->
<script lang="ts">
  import * as SM from '../../songmap';
  import { song, names, sel, select, edit, here, steer, setSteer, prefs, setPref, view } from './sm.svelte';
  import Icon from '../Icon.svelte';
  import Where from './Where.svelte';
  import SecPanel from './SecPanel.svelte';
  import AddSec from './AddSec.svelte';

  const s = $derived(view());
  const nm = $derived(names());
  const st = $derived(SM.starts(s));
  const n = $derived(here());
  const pos = $derived.by(() => {
    if (!n) return -1;
    const sec = s.sections[n.si],
      bar =
        (st.at[n.si] || 0) +
        (n.phase === 'count' ? 0 : n.rep * (sec ? sec.map.bars : 0) + n.bar + (n.phase === 'end' ? 1 : Math.max(0, n.beat) / 4));
    return Math.min(1, bar / Math.max(1, st.total));
  });
  const loop = $derived(SM.loopRange(s, steer()));
  const pct = (bars: number): string => ((bars / Math.max(1, st.total)) * 100).toFixed(3) + '%';
  /** The loop: on from the section selected to itself, or off. Its ends are chosen in the two dropdowns. */
  function toggleLoop(): void {
    setSteer(x => {
      x.loop = x.loop ? null : { from: s.sections[sel()].id, to: s.sections[sel()].id, count: prefs().lcount };
    });
  }
  function setLoop(end: 'from' | 'to', i: number): void {
    setSteer(x => {
      if (x.loop && s.sections[i]) x.loop[end] = s.sections[i].id;
    });
  }
  // the points of the curve: the middle of each section, at its intensity
  const curve = $derived(s.sections.map((x, i) => `${st.at[i] + SM.spanOf(x) / 2},${5.5 - x.map.level}`).join(' '));
  let drawing = false;
  /** Draw the intensity: the section under the pointer takes the level at the pointer's height. */
  function draw(e: PointerEvent): void {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(),
      bar = ((e.clientX - r.left) / Math.max(1, r.width)) * st.total,
      level = Math.max(1, Math.min(5, 5 - Math.floor(((e.clientY - r.top) / Math.max(1, r.height)) * 5)));
    let si = st.at.findIndex((a, i) => bar >= a && bar < a + SM.spanOf(s.sections[i]));
    if (si < 0) si = bar < 0 ? 0 : s.sections.length - 1;
    if (s.sections[si].map.level !== level) edit(() => SM.setLevel(song(), si, level));
  }
</script>

<div class="smbar">
  <button class={n ? 'btn pri' : 'btn pri idle'} data-a="pplay" data-v=""><Icon name={n ? 'stop' : 'play'} />{n ? 'Stop' : 'Play'}</button>
  <button class="chip" data-a="smplay" data-v="0">From the top</button>
  <button class={loop ? 'chip on' : 'chip'} aria-pressed={!!loop} onclick={toggleLoop} title="Go round a range of sections">Loop</button>
  {#if loop}
    <label class="fld">
      from
      <select value={String(loop[0])} aria-label="The loop’s first section" onchange={e => setLoop('from', +e.currentTarget.value)}>
        {#each nm as x, i (i)}<option value={String(i)} selected={i === loop[0]}>{x}</option>{/each}
      </select>
    </label>
    <label class="fld">
      to
      <select value={String(loop[1])} aria-label="The loop’s last section" onchange={e => setLoop('to', +e.currentTarget.value)}>
        {#each nm as x, i (i)}<option value={String(i)} selected={i === loop[1]}>{x}</option>{/each}
      </select>
    </label>
    <button
      class={prefs().lcount ? 'chip on' : 'chip'}
      aria-pressed={prefs().lcount}
      onclick={() => {
        setPref(p => (p.lcount = !p.lcount));
        setSteer(x => x.loop && (x.loop.count = prefs().lcount));
      }}
    >
      Count-in each time round
    </button>
  {/if}
  <Where />
</div>

<div class="smtl scroll" style:--bars={st.total}>
  <div class="smtlin">
    <div class="smrow smruler" aria-hidden="true">
      <span class="smlab">Bar</span>
      <div class="smtrack">
        {#each s.sections as x, i (x.id)}<i style:flex-grow={SM.spanOf(x)}>{st.at[i] + 1}</i>{/each}
      </div>
    </div>
    <div class="smrow">
      <span class="smlab">Sections</span>
      <div class="smtrack" role="group" aria-label="Sections">
        {#each s.sections as x, i (x.id)}
          <button
            class={['smblock', 'k-' + x.kind, sel() === i && 'on', n && n.si === i && 'now']}
            style:flex-grow={SM.spanOf(x)}
            aria-pressed={sel() === i}
            title={`${nm[i]}: ${x.map.bars} bars${x.map.times > 1 ? ' ×' + x.map.times : ''}`}
            onclick={() => select(i)}
            ondblclick={() => (document.querySelector('.smpanel') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' })}
          >
            <b>{nm[i]}</b><small>{x.map.bars} bars{x.map.times > 1 ? ' ×' + x.map.times : ''}</small>
          </button>
        {/each}
      </div>
    </div>
    <div class="smrow smlooprow" aria-hidden="true">
      <span class="smlab"></span>
      <div class="smtrack">
        {#if loop}
          <span
            class="smloop"
            style:left={pct(st.at[loop[0]])}
            style:width={pct(st.at[loop[1]] + SM.spanOf(s.sections[loop[1]]) - st.at[loop[0]])}
          >
            Loop
          </span>
        {/if}
      </div>
    </div>
    <div class="smrow smint">
      <span class="smlab">Intensity<small>drag to draw</small></span>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="smtrack smcurve"
        title="Drag across to draw the intensity of each section, 1 to 5 (the panel below has buttons for it)"
        onpointerdown={e => {
          drawing = true;
          // (no selecting or dragging of what is under the pointer: that would take the drawing away)
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          draw(e);
        }}
        onpointermove={e => drawing && draw(e)}
        onpointerup={() => (drawing = false)}
        onpointercancel={() => (drawing = false)}
      >
        {#each s.sections as x, i (x.id)}
          <span class={sel() === i ? 'on' : ''} style:flex-grow={SM.spanOf(x)}>
            <i style:height={x.map.level * 20 + '%'}></i><b style:bottom={`calc(${x.map.level * 20 - 10}% - 9px)`}>{x.map.level}</b>
          </span>
        {/each}
        <svg viewBox={`0 0 ${st.total} 5`} preserveAspectRatio="none" aria-hidden="true"><polyline points={curve} /></svg>
      </div>
    </div>
    {#each SM.MEMBERS as [id, name] (id)}
      <div class="smrow">
        <span class="smlab">
          {name}{#if id === 'you'}<small>your part</small>{/if}
        </span>
        <div class="smtrack" role="group" aria-label={name + ' in each section'}>
          {#each s.sections as x, i (x.id)}
            <button
              class={['smcell', 'lv' + x.map.mix[id], sel() === i && 'on']}
              style:flex-grow={SM.spanOf(x)}
              aria-label={`${name} in ${nm[i]}: ${SM.LEVELS[x.map.mix[id]]}. Tap to change.`}
              title={`${name} in ${nm[i]}: ${SM.LEVELS[x.map.mix[id]]}`}
              onclick={() => edit(() => SM.setMix(song(), i, id))}
            >
              <span class="full">{SM.LEVELS[x.map.mix[id]]}</span><span class="abbr">{SM.LEVELS[x.map.mix[id]][0]}</span>
            </button>
          {/each}
        </div>
      </div>
    {/each}
    {#if pos >= 0}<span class="smhead" style:--pos={pos}></span>{/if}
  </div>
</div>
<div class="smbar smlegend">
  <span class="nbnote">
    Tap a cell to change it:
    <span class="smkey lv0">Out</span><span class="smkey lv1">Light</span><span class="smkey lv2">In</span><span class="smkey lv3">
      Full
    </span>
  </span>
  <span class="smgrow"></span>
  <AddSec />
</div>
<SecPanel si={sel()} />
