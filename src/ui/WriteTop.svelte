<!-- The Write page, above the instrument: whether the idea on show is a tool or a tip, a line that says why it works,
     then its pieces: rows of chord cards (before and after), choices, buttons to hear and apply, tip cards, a table,
     the motif's grid and the arc of a solo. -->
<script lang="ts">
  import type { WriteTopProps, WriteBlock, WriteCard, Rich } from './types';
  import Select from './Select.svelte';
  import Chips from './Chips.svelte';
  let { active, pill, ctx, blocks }: WriteTopProps = $props();
  // the motif's grid: two bars of sixteen sixteenths, one row per scale step
  const RL = 34,
    RT = 24,
    RH = 20,
    RW = 760,
    SW = (RW - RL - 4) / 32;
  // the arc: four choruses across, five levels up
  const AW = 640,
    AH = 150,
    AP = 56;
  const ax = (i: number): number => AP + (i * (AW - 2 * AP)) / 3,
    ay = (l: number): number => AH - 30 - (l - 1) * 24;
</script>

{#snippet rich(r: Rich)}{#each r as x}{#if typeof x === 'string'}{x}{:else}<b>{x.b}</b>{/if}{/each}{/snippet}

{#snippet card(c: WriteCard, action: string)}
  {#if c.pick && action}
    <button
      class={['wcard', 'pick', c.on && 'on', c.now && 'now']}
      data-a={action}
      data-v={c.value}
      aria-pressed={c.on}
      style="--b:{Math.max(1, Math.min(4, c.beats))}"
    >
      <b>{c.name}</b><small>{c.numeral}{c.beats !== 4 ? ` · ${c.beats} beats` : ''}</small><em class={c.fn}>{c.fn}</em>
    </button>
  {:else}
    <div class={['wcard', c.chg && 'chg', c.on && 'on', c.now && 'now']} style="--b:{Math.max(1, Math.min(4, c.beats))}">
      <b>{c.name}</b><small>{c.numeral}{c.beats !== 4 ? ` · ${c.beats} beats` : ''}</small><em class={c.fn}>{c.fn}</em>
    </div>
  {/if}
{/snippet}

{#snippet block(k: WriteBlock)}
  {#if k.t === 'text'}
    <p class={k.muted ? 'wsub' : 'wtext'}>{@render rich(k.text)}</p>
  {:else if k.t === 'cards'}
    <div class="wrow" role="group" aria-label={k.label}>
      <span class="wlbl">{k.label}</span>
      <div class="wcards">
        {#each k.cards as c (c.value)}{@render card(c, k.action || '')}{/each}
      </div>
    </div>
  {:else if k.t === 'chips'}
    <div class="wrow" role="group" aria-label={k.label}>
      <span class="wlbl">{k.label}</span>
      <div class="wchips"><Chips action={k.action} items={k.items} /></div>
    </div>
  {:else if k.t === 'slots'}
    {#each k.slots as s (s.label)}
      <div class="wrow" role="group" aria-label={s.label}>
        <span class="wlbl">{s.label}</span>
        <div class="wchips"><Chips action={s.action} items={s.items} /></div>
      </div>
    {/each}
  {:else if k.t === 'select'}
    <label class="fld wfld">{k.label} <Select id={k.id} action={k.action} label={k.label} value={k.value} options={k.options} /></label>
  {:else if k.t === 'acts'}
    <div class="wacts">
      {#each k.selects || [] as s (s.id)}
        <label class="fld wfld">{s.label} <Select id={s.id} action={s.action} label={s.label} value={s.value} options={s.options} /></label>
      {/each}
      {#each k.items as a (a.action + a.value)}
        <button class={a.pri ? 'btn pri' : 'btn'} data-a={a.action} data-v={a.value} aria-pressed={a.action === 'whear' ? a.on : undefined}>
          {a.label}
        </button>
      {/each}
      {#if k.note}<span class="wsub" role="status">{k.note}</span>{/if}
    </div>
  {:else if k.t === 'tips'}
    <div class="wtips">
      {#each k.items as t (t.head)}
        <div class={t.on ? 'wtip on' : 'wtip'}>
          <b>{t.head}</b><span>{t.text}</span>
          {#if t.action}
            <button class={t.on ? 'chip on' : 'chip'} data-a={t.action} data-v={t.value}>{t.button}</button>
          {/if}
        </div>
      {/each}
    </div>
  {:else if k.t === 'table'}
    <div class="wtable scroll">
      <table>
        <thead>
          <tr>
            {#each k.head as h}<th scope="col">{h}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each k.rows as r}
            <tr>
              {#each r as cell}<td>{@render rich(cell)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if k.t === 'roll'}
    {@const H = RT + k.rows.length * RH + 4}
    <div class="scorebox scroll">
      <svg class="roll" viewBox="0 0 {RW} {H}" role="group" aria-label="Two bars: the motif, then what was made of it">
        {#each k.rows as r, i}
          <rect x={RL} y={RT + i * RH} width={RW - RL - 4} height={RH - 1} class={r.strong ? 'rr strong' : 'rr'} />
          <text x={RL - 6} y={RT + i * RH + 14} class="rn">{r.name}</text>
        {/each}
        {#if k.beat >= 0}<rect class="rbeat" x={RL + k.beat * 4 * SW} y={RT} width={4 * SW} height={H - 4 - RT} />{/if}
        {#each { length: 9 } as _, j}
          <line x1={RL + j * 4 * SW} y1={RT} x2={RL + j * 4 * SW} y2={H - 4} class={j % 4 === 0 ? 'rl bar' : 'rl'} />
        {/each}
        <text x={RL + 4} y="16" class="rt">{k.titleA}</text>
        <text x={RL + 16 * SW + 4} y="16" class="rt b">{k.titleB}</text>
        <!-- bar 1 is the motif: every cell can be tapped -->
        {#each k.rows as r, i}
          {#each { length: 16 } as _, s}
            <rect
              class="rc"
              data-a="wcell"
              data-v={s + '|' + r.d}
              x={RL + s * SW}
              y={RT + i * RH}
              width={SW}
              height={RH - 1}
              role="button"
              aria-label="{r.name}, sixteenth {s + 1}"
            />
          {/each}
        {/each}
        {#each k.a as n}
          {@const i = k.rows.findIndex(r => r.d === n.d)}
          <g class="rnote a">
            <rect x={RL + n.s * SW + 1} y={RT + i * RH + 1} width={Math.max(6, n.l * SW - 2)} height={RH - 3} rx="4" />
            <text x={RL + n.s * SW + 6} y={RT + i * RH + 14}>{n.name}</text>
          </g>
        {/each}
        {#each k.b as n}
          {@const i = k.rows.findIndex(r => r.d === n.d)}
          <g class="rnote b">
            <rect x={RL + (16 + n.s) * SW + 1} y={RT + i * RH + 1} width={Math.max(6, n.l * SW - 2)} height={RH - 3} rx="4" />
            <text x={RL + (16 + n.s) * SW + 6} y={RT + i * RH + 14}>{n.name}</text>
          </g>
        {/each}
      </svg>
    </div>
  {:else if k.t === 'arc'}
    <div class="scorebox">
      <svg class="arc" viewBox="0 0 {AW} {AH}" role="img" aria-label="How busy each chorus is: {k.levels.join(', ')} out of 5">
        {#each [1, 2, 3, 4, 5] as l}<line x1={AP - 20} y1={ay(l)} x2={AW - AP + 20} y2={ay(l)} class="ag" />{/each}
        <path class="af" d="M{ax(0)},{AH - 18} {k.levels.map((l, i) => `L${ax(i)},${ay(l)}`).join(' ')} L{ax(3)},{AH - 18} Z" />
        <path class="al" d={k.levels.map((l, i) => `${i ? 'L' : 'M'}${ax(i)},${ay(l)}`).join(' ')} />
        {#each k.levels as l, i}
          <circle cx={ax(i)} cy={ay(l)} r={i === k.cur ? 9 : 6} class={i === k.cur ? 'ad cur' : 'ad'} />
          <text x={ax(i)} y={AH - 3} class={i === k.cur ? 'at cur' : 'at'}>Chorus {i + 1}</text>
        {/each}
        <text x="4" y={ay(5) + 4} class="aq">busy</text><text x="4" y={ay(1) + 4} class="aq">calm</text>
      </svg>
    </div>
  {:else if k.t === 'plan'}
    <div class="wplan">
      {#each k.cards as c (c.tag)}
        <div class={c.on ? 'card now' : 'card'}>
          <span class="tag">{c.tag}</span>
          <h3>{c.title}</h3>
          <p>{c.text}</p>
          <button class="chip" data-a="wgo" data-v={'drill:' + c.drill} title="Open the Improvise page with this drill switched on">
            Improvise drill: {c.drillName}
          </button>
        </div>
      {/each}
    </div>
  {/if}
{/snippet}

{#if active}
  <p class="wctx">
    <span class={pill.kind === 'tool' ? 'wpill tool' : 'wpill'}>{pill.kind === 'tool' ? 'Tool' : 'Tip'}</span>
    <span class="wsub">{pill.text}</span>
  </p>
  {#if ctx.length}<p class="wtext wwhy">{@render rich(ctx)}</p>{/if}
  {#each blocks as k}{@render block(k)}{/each}
{/if}
