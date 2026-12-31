<!-- The Reading page, above the instrument. Learn: a line about what is on show, then the staff and what goes with the
     topic (the circle of fifths beside it, the step grid and note values under it, the signs glossary).
     Practise: one question on a staff with its answers, and a card of slow spots. -->
<script lang="ts">
  import type { ReadTopProps, ReadBlock, Rich } from './types';
  import Staff from '../draw/Staff.svelte';
  import Circle from './Circle.svelte';
  import SignArt from './SignArt.svelte';
  let { active, ctx, blocks, quiz }: ReadTopProps = $props();
</script>

{#snippet rich(r: Rich)}{#each r as x}{#if typeof x === 'string'}{x}{:else}<b>{x.b}</b>{/if}{/each}{/snippet}

{#snippet block(b: ReadBlock)}
  {#if b.t === 'score'}
    <div class="scorebox scroll"><Staff score={b.score} /></div>
  {:else if b.t === 'sub'}
    <p class="rdsub">{@render rich(b.text)}</p>
  {:else if b.t === 'grid'}
    <div class="rdgrid" style="--n:{b.per}" aria-hidden="true">
      {#each b.cells as c}<i class={c}></i>{/each}
    </div>
  {:else if b.t === 'vals'}
    <div class="rdvals">
      {#each b.items as v (v.name)}
        <div class="rdval"><Staff score={v.score} /><b>{v.name}</b><small>{v.len}</small></div>
      {/each}
    </div>
  {:else if b.t === 'gloss'}
    <div class="rdgloss">
      {#each b.items as g (g.id)}
        <div class="rdgl">
          <SignArt id={g.id} />
          <div><b>{g.name}</b><span>{g.text}</span></div>
        </div>
      {/each}
    </div>
  {:else}
    <div class="rdtwo">
      <div class="rdcol">
        {#each b.left as x}{@render block(x)}{/each}
        <div class="rdacts">
          {#each b.acts as a (a.label)}
            <button class={a.on ? 'chip on' : 'chip'} data-a={a.action} data-v={a.value} aria-pressed={a.on}>{a.label}</button>
          {/each}
        </div>
      </div>
      <div class="rdcirc">
        <Circle {...b.circle} />
        <p class="rdsub">
          Tap a key to see its signature: major keys outside, their relative minors inside. The three slices at the bottom have two names:
          tap the one on show again for its other name.
        </p>
      </div>
    </div>
  {/if}
{/snippet}

{#if active}
  {#if quiz}
    <div class="rdquiz">
      <div class="card">
        <span class="tag rdtag">{quiz.tag}<span class="tally">{quiz.tally}</span></span>
        <h2>{quiz.title}</h2>
        {#if quiz.score}<div class="scorebox qscore"><Staff score={quiz.score} /></div>{/if}
        {#if quiz.answers.length}
          <div class="answers" role="group" aria-label="Answer">
            {#each quiz.answers as a (a.value)}
              <button
                class={['chip', a.state]}
                data-a={quiz.action}
                data-v={a.value}
                disabled={quiz.done}
                aria-label={a.state === 'ok' ? a.label + ', the right answer' : a.state === 'no' ? a.label + ', your answer' : a.label}
              >
                {a.label}
              </button>
            {/each}
          </div>
        {/if}
        <div aria-live="polite">
          {#if quiz.done}<p class="fb">{@render rich(quiz.fb)}</p>{/if}
        </div>
        {#if quiz.done}
          {#if quiz.circle}<div class="qcirc"><Circle {...quiz.circle} /></div>{/if}
          <button class="btn pri" data-a="rnext" data-v="">Next</button>
        {:else}
          <p class="why">{quiz.why}</p>
        {/if}
      </div>
      <div class="card">
        <span class="tag">Slow spots</span>
        {#if quiz.spots.length}
          {#each quiz.spots as s (s.label)}
            <div class="rdmeter">
              <span>{s.label}</span><i><u style="width:{s.pct}%"></u></i><small>{s.text}</small>
            </div>
          {/each}
        {:else}
          <p class="why">
            {quiz.hasSpots
              ? 'Nothing slow or missed so far on this instrument.'
              : 'Nothing yet. Notes you miss, or take more than a few seconds over, are listed here and kept between visits.'}
          </p>
        {/if}
        {#if quiz.hasSpots}<button class="chip" data-a="rreset" data-v="">Reset slow spots</button>{/if}
        <span class="tag uses">What the drill uses</span>
        <ul>
          {#each quiz.uses as u}<li>{u}</li>{/each}
        </ul>
      </div>
    </div>
  {:else}
    {#if ctx.length}<p class="rdctx">{@render rich(ctx)}</p>{/if}
    {#each blocks as b}{@render block(b)}{/each}
  {/if}
{/if}
