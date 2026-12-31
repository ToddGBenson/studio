<!-- The performance view: the section sounding, large enough to read from across a room, with its bars counting down,
     the chords of the line being played, the lyric cue and the player's own part; beside it the next section and what
     changes for the band when it comes. When nothing plays it shows the section selected. -->
<script lang="ts">
  import * as SM from '../../songmap';
  import { names, sel, here, steer, sess, rawSess, view } from './sm.svelte';
  const s = $derived(view());
  const nm = $derived(names());
  const n = $derived(here());
  const si = $derived(n ? n.si : sel());
  const sec = $derived(s.sections[si]);
  const bar = $derived(n && n.phase !== 'count' ? Math.min(sec.map.bars - 1, n.bar) : -1);
  const key = $derived(sess().key);
  const chords = $derived(SM.chartBars(SM.itemsOf(s, sec, rawSess()), sec.map.bars, key));
  // the line of four bars the band is in
  const from = $derived(Math.floor(Math.max(0, bar) / 4) * 4);
  const nx = $derived(n ? SM.nextSection(s, n, steer()) : si + 1 < s.sections.length ? si + 1 : -1);
  const next = $derived(nx >= 0 ? s.sections[nx] : null);
  const left = $derived(bar < 0 ? sec.map.bars : sec.map.bars - bar + (n ? (sec.map.times - 1 - n.rep) * sec.map.bars : 0));
  const cue = $derived(SM.cueOf(s, sec).text);
  /** The chord a repeat sign stands for. */
  const named = (list: string[], b: number): string => {
    for (let i = b; i >= 0; i--) if (list[i] !== '%') return list[i];
    return '';
  };
</script>

<div class="smperf">
  <section class={['smnow', 'k-' + sec.kind]} aria-label="Now">
    <p class="smeyebrow">
      {n ? (n.phase === 'count' ? 'Counting in' : n.phase === 'end' ? 'Last chord' : 'Now') : 'Ready'} · {SM.letter(si)} · section {si + 1} of
      {s.sections.length}
    </p>
    <h2>{nm[si]}</h2>
    <div class="smpips" aria-hidden="true">
      {#each Array(sec.map.bars) as _x, b (b)}<i class={b < bar ? 'done' : b === bar ? 'now' : ''}></i>{/each}
    </div>
    <p class="smcount">
      {#if bar >= 0}
        <b>Bar {bar + 1} of {sec.map.bars}</b>
        {#if sec.map.times > 1 && n}· time {n.rep + 1} of {sec.map.times}{/if}
        · {left} bar{left === 1 ? '' : 's'} to the change
      {:else}
        <b>{sec.map.bars} bars</b>{sec.map.times > 1 ? ' ×' + sec.map.times : ''} · intensity {sec.map.level}
      {/if}
    </p>
    <div class="smline">
      {#each chords.slice(from, from + 4) as c, k (k)}
        <div class={from + k === bar ? 'on' : ''}>
          <small>bar {from + k + 1}</small><b>{c === '%' ? named(chords, from + k) : c || '–'}</b>
        </div>
      {/each}
    </div>
    {#if cue}<p class="smbigcue">“{cue}”</p>{/if}
    <p class="smyours">
      Your part: <b>{SM.LEVELS[sec.map.mix.you]}</b>{sec.map.notes.you ? ' · ' + sec.map.notes.you : ''}{sec.map.notes.all
        ? ' · ' + sec.map.notes.all
        : ''}
    </p>
  </section>
  <section class="smnext" aria-label="Next">
    {#if next}
      <p class="smeyebrow">Next{bar >= 0 ? ` · in ${left} bar${left === 1 ? '' : 's'}` : ''}</p>
      <h2>{nm[nx]}{nx === si ? ' again' : ''}</h2>
      <p class="nbnote">{next.map.bars} bars{next.map.times > 1 ? ' ×' + next.map.times : ''} · intensity {next.map.level}</p>
      <div class="smline small">
        {#each SM.chartBars(SM.itemsOf(s, next, rawSess()), Math.min(4, next.map.bars), key) as c, k (k)}
          <div><small>bar {k + 1}</small><b>{c === '%' ? '%' : c || '–'}</b></div>
        {/each}
      </div>
      {#if SM.cueOf(s, next).text}<p class="smcuetext">“{SM.cueOf(s, next).text}”</p>{/if}
      <p class="nbnote">What changes: <b>{SM.changes(sec, next) || 'nothing: the same band'}</b></p>
    {:else}
      <p class="smeyebrow">Next</p>
      <h2>The end</h2>
      <p class="nbnote">{(SM.ringOf(s).bars > 1 ? 'The last chord is held' : 'One last chord') + ', and the band stops.'}</p>
    {/if}
  </section>
</div>
