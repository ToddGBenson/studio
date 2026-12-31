<!-- The reference panel of the Improvise page: one cheat sheet at a time, chosen by the chips. It stands beside the
     instrument on a wide window and under it otherwise, and folds away to a slim tab. -->
<script lang="ts">
  import type { ImpRefProps, Rich } from './types';
  import Chips from './Chips.svelte';
  let { active, open, sheets, body }: ImpRefProps = $props();
</script>

{#snippet rich(r: Rich)}{#each r as x}{#if typeof x === 'string'}{x}{:else}<b>{x.b}</b>{/if}{/each}{/snippet}

{#if active}
  {#if open}
    <aside class="board" id="impboard" aria-label="Reference">
      <div class="bhd">
        <b>Reference</b>
        <button class="chip" data-a="iref" data-v="shut" aria-expanded="true" aria-controls="impboard" title="Fold the reference away">
          Hide<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
      <div class="sheets" role="group" aria-label="Cheat sheet"><Chips action="isheet" items={sheets} /></div>
      <div class="sheet">
        <h2>{body.title}</h2>
        {#if body.intro}<p class="note">{body.intro}</p>{/if}
        {#if body.table}
          <table>
            <thead>
              <tr>
                {#each body.table.head as h}<th scope="col">{h}</th>{/each}
              </tr>
            </thead>
            <tbody>
              {#each body.table.rows as r}
                <tr
                  class={[r.sel >= 0 && 'pick', r.cur && 'cur']}
                  data-a={r.sel >= 0 ? 'isel' : undefined}
                  data-v={r.sel >= 0 ? r.sel : undefined}
                >
                  {#each r.cells as cell, k}
                    <td>
                      {#if k === 0 && r.sel >= 0}
                        <button class="rowb" data-a="isel" data-v={r.sel} aria-pressed={r.cur}>{@render rich(cell[0])}</button>
                      {:else}
                        {#each cell as line, n}{#if n}<br />{/if}{@render rich(line)}{/each}
                      {/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
        {#if body.licks}
          <div class="licks">
            {#each body.licks as l (l.i)}
              <div class={l.on ? 'lick on' : 'lick'}>
                <div class="lh">
                  <b>{l.name}</b>
                  <button class={l.on ? 'chip on' : 'chip'} data-a="ilick" data-v={l.i} aria-pressed={l.on}>{l.button}</button>
                </div>
                <code>{l.code}</code>
                <p class="note">{l.text}</p>
              </div>
            {/each}
          </div>
        {/if}
        {#if body.tips}
          <ul class="tips">
            {#each body.tips as t (t.head)}
              <li class={t.on ? 'on' : ''}>
                <b>{t.head}</b><span>{t.text}</span>
                {#if t.action}
                  <button class={t.on ? 'chip on' : 'chip'} data-a={t.action} data-v={t.value} aria-pressed={!!t.on}>{t.button}</button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        {#each body.paras as p}<p class={p.muted ? 'note' : ''}>{@render rich(p.text)}</p>{/each}
      </div>
    </aside>
  {:else}
    <button
      class="reftab"
      data-a="iref"
      data-v="open"
      aria-expanded="false"
      title="Open the reference: scales, targets, tips and lick ideas"
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg><span>Reference</span>
    </button>
  {/if}
{/if}
