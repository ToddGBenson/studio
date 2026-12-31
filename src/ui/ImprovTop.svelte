<!-- The top of the Workshop's Improvise part: the progression as a lane of chords with a beat marker, then three cards:
     Now (what to land on over the chord sounding), Next (the smallest moves into the chord after it) and the Drill.
     The Jam page uses the same lane under its own controls, and leaves the cards out. -->
<script lang="ts">
  import type { ImpTopProps, Rich } from './types';
  import Select from './Select.svelte';
  import JamTop from './JamTop.svelte';
  let { active, keyName, bars, compact, cur, playing, beat, mark1, now, next, drill, jam }: ImpTopProps = $props();
  // the box of a chord's beat marker that the beat falls in
  const pip = (i: number): number =>
    i === cur && playing && beat >= 0 ? Math.min(bars[i].pips - 1, Math.floor((beat * bars[i].pips) / bars[i].beats)) : -1;
  const left = $derived(bars[cur] ? Math.max(1, Math.ceil(bars[cur].beats - Math.max(0, beat))) : 0);
</script>

{#snippet rich(r: Rich)}{#each r as x}{#if typeof x === 'string'}{x}{:else}<b>{x.b}</b>{/if}{/each}{/snippet}

{#if active}
  {#if jam}<JamTop {...jam} />{/if}
  {#if bars.length}
    <div
      class={compact ? 'lane compact' : 'lane'}
      style="--cols:{Math.min(4, bars.length)}"
      role="group"
      aria-label="The progression in {keyName}: choose a chord to put it on the instrument"
    >
      {#each bars as x, i}
        {@const p = pip(i)}
        <button class={['ibar', i === cur && 'on', i === cur && playing && 'now']} data-a="isel" data-v={i} aria-pressed={i === cur}>
          <span class="bh">
            <b>{x.name}</b><small>{x.numeral}<span class="bsc">{' · ' + x.scale}</span></small>
            {#if x.tag}<span class={x.rest ? 'role rest' : 'role'}>{x.tag}</span>{/if}
          </span>
          <span class="tg">
            <span class="lo">{'Land on '}</span>{#each x.land as n, k}{k ? ' · ' : ''}<b>{n}</b>{/each}
          </span>
          <span class="beats" style="--n:{x.pips}">
            {#each { length: x.pips } as _, j}<i class={[j <= p && 'hit', mark1 && j === 0 && 'mark']}></i>{/each}
          </span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="impnone">
      No chords yet. Add some with “+ chord” in the strip above, or pick a progression under Reference → Progressions{jam
        ? ', or a form under “Jam on”'
        : ''}.
    </p>
  {/if}
  {#if !jam}
    <div class="cards">
      <div class="card now" aria-live="off">
        <span class="tag">Now{playing && beat >= 0 ? ' · beat ' + (beat + 1) : ''}</span>
        {#if now}
          <h2>{now.name}<small>{now.scale}</small></h2>
          <ul>
            <li>
              Land on {#each now.land as t, k}{k ? (k === now.land.length - 1 ? ' or ' : ', ') : ''}<b>{t.note}</b>
                <small>{t.role}</small>{/each}
            </li>
            <li>{now.say}</li>
            <li class="why">{now.care}</li>
          </ul>
        {:else}
          <h2>{keyName}</h2>
          <p class="why">The instrument shows the key’s scale. With chords in the session, this card says what to land on over each one.</p>
        {/if}
      </div>
      <div class="card">
        <span class="tag">Next{playing && next && next.moves.length ? ` · in ${left} ${left === 1 ? 'beat' : 'beats'}` : ''}</span>
        {#if next}
          <h2>{next.name}<small>{next.numeral}</small></h2>
          {#if next.moves.length}
            <ul>
              {#each next.moves as m}<li>{@render rich(m)}</li>{/each}
            </ul>
          {/if}
          <p class="why">{next.note}</p>
        {:else}
          <p class="why">The smallest moves into the next chord show here.</p>
        {/if}
      </div>
      <div class="card">
        <span class="tag">Drill</span>
        <Select id="idrill" action="idrill" label="Drill" value={drill.value} options={drill.options} />
        <p>{drill.text}</p>
        <p class="why">{drill.why}</p>
      </div>
    </div>
  {/if}
{/if}
