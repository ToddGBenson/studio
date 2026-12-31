<!-- The Exercises page, in two parts so that the instrument stands between them. Above the instrument: the exercise's
     variations (chips, or a dropdown when there are many), how to practise it, a word of care, and for the drums the
     sticking line. Under the instrument (under): the exercise as staff and tab, what the marks mean, what is sounding,
     and the note kept about it ("done today", the best tempo marked). -->
<script lang="ts">
  import type { ExTopProps } from './types';
  import Staff from '../draw/Staff.svelte';
  import Select from './Select.svelte';
  let { p, under = false }: { p: ExTopProps; under?: boolean } = $props();
</script>

{#if p.active && !under}
  <div class="ex" aria-label="The exercise">
    {#if p.vars.length}
      <div class="exvars">
        {#each p.vars as v (v.id)}
          {#if v.chips}
            <div class="seg exvar" role="group" aria-label={v.label}>
              <span>{v.label}</span>
              {#each v.items as c (c.value)}
                <button class={c.on ? 'chip on' : 'chip'} data-a="exvar" data-v={c.value} aria-pressed={c.on}>{c.label}</button>
              {/each}
            </div>
          {:else}
            <label class="fld exvar">
              {v.label}
              <Select id={'exvar-' + v.id} action="exvar" label={v.label} value={v.value} options={v.options} />
            </label>
          {/if}
        {/each}
      </div>
    {/if}
    <ul class="exhow">
      {#each p.how as h}<li>{h}</li>{/each}
    </ul>
    {#if p.care}<p class="excare"><b>Take care.</b> {p.care}</p>{/if}
    {#if p.grid}
      <div class="exgrid scroll" role="img" aria-label="The sticking, step by step">
        {#each p.grid as line, li (li)}
          <div class="exline" style="--n:{line.n}">
            <span class="exrl">Accent</span>
            {#each line.cols as c}<i class={['exc acc', c.beat && 'beat', c.now && 'now']}>{c.acc ? '>' : ''}</i>{/each}
            <span class="exrl">Hands</span>
            {#each line.cols as c}<i class={['exc hand', c.beat && 'beat', c.now && 'now', c.acc && 'loud']}>
                {#if c.grace}<small>{c.grace}</small>{/if}{c.hand}
              </i>{/each}
            {#if p.rows.drum}
              <span class="exrl">Drum</span>
              {#each line.cols as c}<i class={['exc sub', c.beat && 'beat', c.now && 'now']}>{c.drum}</i>{/each}
            {/if}
            {#if p.rows.hat}
              <span class="exrl">Hat foot</span>
              {#each line.cols as c}<i class={['exc exft', c.beat && 'beat', c.now && 'now']}>{c.hat ? 'x' : ''}</i>{/each}
            {/if}
            {#if p.rows.kick}
              <span class="exrl">Kick</span>
              {#each line.cols as c}<i class={['exc exft', c.beat && 'beat', c.now && 'now']}>
                  {#if c.kick}<b class="exdot"></b>{/if}
                </i>{/each}
            {/if}
            <span class="exrl">Count</span>
            {#each line.cols as c}<i class={['exc cnt', c.beat && 'beat', c.now && 'now']}>{c.count}</i>{/each}
          </div>
        {/each}
      </div>
    {/if}
  </div>
{:else if p.active}
  <div class="ex exunder" aria-label="The exercise written out">
    {#if p.score}<div class="scorebox scroll"><Staff score={p.score} /></div>{/if}
    <p class="exleg">{p.rhythm} {p.legend}</p>
    <div class="exfoot">
      <button
        class={p.done.on ? 'chip on' : 'chip'}
        data-a="exdone"
        data-v=""
        aria-pressed={p.done.on}
        title="Mark it done for today, and keep this tempo if it is your best"
      >
        {p.done.on ? 'Done today ✓' : 'Mark done today'}
      </button>
      {#if p.done.text}<span class="exlog">{p.done.text}</span>{/if}
      <span class="exstat" role="status">{p.status}</span>
    </div>
  </div>
{/if}
