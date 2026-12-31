<!-- The pop-up under a chord of the session strip. Tabs: the chord's voicing, ideas for it (what comes next, substitutes),
     building from the key, and scales that fit plus where to take the chord. The app places it under the chord's chip. -->
<script lang="ts">
  import type { ChordPopProps, Suggestion, KeyChord } from './types';
  import Chips from './Chips.svelte';
  import Select from './Select.svelte';
  import Icon from './Icon.svelte';
  let p: ChordPopProps = $props();
</script>

{#snippet sug(o: Suggestion)}
  <div class={'sug ' + o.cls}>
    <button class="sb" data-a={o.action} data-v={o.value}><b>{o.numeral}</b><span>{o.name}</span></button>
    <p>
      {#if o.verb}<em>{o.verb}</em>{' · '}{/if}{o.why}
    </p>
    <button class="mini-b" data-a="hear" data-v={o.value} aria-label={'Hear ' + o.name}><Icon name="play" /></button>
  </div>
{/snippet}
{#snippet keyChords(list: KeyChord[])}
  {#each list as c}<button class="chip dc" data-a="padd" data-v={c.value} title={c.title}><b>{c.numeral}</b>{c.name}</button>{/each}
{/snippet}

{#if p.open}
  <div class="vhead">
    <div><b>{p.chordName || 'Add chords'}</b> <small>{p.where}</small></div>
    <div class="acts">
      {#if p.chordName}
        <button class="btn" data-a="pvstep" data-v="-1" aria-label="Previous chord" title="Previous chord">←</button>
        <button class="btn" data-a="pvstep" data-v="1" aria-label="Next chord" title="Next chord">→</button>
      {/if}
      <button class={p.canUndo ? 'btn' : 'btn dim'} data-a="pundo" data-v="">Undo</button>
      <button class="btn pri" data-a="pvclose" data-v="">Done</button>
    </div>
  </div>
  {#if p.tabs.length > 1}
    <div class="vtabs" role="tablist">
      {#each p.tabs as t (t.value)}<button role="tab" class={t.on ? 'vtab on' : 'vtab'} aria-selected={t.on} data-a="vtab" data-v={t.value}>
          {t.label}
        </button>{/each}
    </div>
  {/if}

  {#if p.tab === 'voicing' && p.voice}
    {@const v = p.voice}
    <p class="sub">
      {v.own
        ? 'Using your shape. Pick another, or go back to the automatic one.'
        : 'Now: the automatic voice-led shape. Pick any shape to use it for this chord.'}
    </p>
    <div class="filters">
      <div class="chips"><Chips action="pvreg" items={v.regions} /></div>
      <div class="chips">
        <button class={v.inv ? 'chip on' : 'chip'} data-a="pvinv" data-v="" aria-pressed={v.inv}>Inversions</button>
        <button class={v.own ? 'chip' : 'chip on'} data-a="pvauto" data-v="" aria-pressed={!v.own} title="The automatic voice-led shape">
          Automatic
        </button>
        {#if v.anyOwn}<button class="chip" data-a="pvautoall" data-v="" title="Every chord back to its automatic shape">
            All automatic
          </button>{/if}
      </div>
    </div>
    <div class="vscroll">
      {#if v.cards.length}
        <div class="vgrid">
          {#each v.cards as c (c.value)}
            <button class={c.on ? 'vcard on' : 'vcard'} data-a="pvset" data-v={c.value} aria-label={c.aria}>
              {@html c.html}<span>{c.label}</span><small>{c.small}</small>
            </button>
          {/each}
        </div>
      {:else}
        <p class="empty">No shape in this region — try another region or turn on inversions.</p>
      {/if}
    </div>
  {:else if p.tab === 'ideas' && p.ideas}
    <div class="vscroll vcols">
      <div>
        <h3>What comes next</h3>
        <div class="sugs">
          {#each p.ideas.next as o}{@render sug(o)}{/each}
        </div>
        <p class="note">Tap to insert after {p.ideas.name}.</p>
      </div>
      <div>
        <h3>Substitutes</h3>
        <div class="sugs">
          {#each p.ideas.subs as o}{@render sug(o)}{/each}
        </div>
      </div>
    </div>
  {:else if p.tab === 'build' && p.build}
    {@const b = p.build}
    <div class="vscroll">
      <p class="sub">
        Tapping a chord adds it{p.chordName ? ' after ' + p.chordName : ''}. The key is set with the Key buttons on the Rehearsal page.
      </p>
      <div class="filters">
        <div><span class="ql">Mode</span><Select id="pmode" action="pmode" label="Mode" value={b.mode} options={b.modes} /></div>
        <div>
          <span class="ql">Chords</span>
          <div class="chips">
            <button class={b.sev ? 'chip' : 'chip on'} data-a="psev" data-v="0">Triads</button><button
              class={b.sev ? 'chip on' : 'chip'}
              data-a="psev"
              data-v="1"
            >
              Sevenths
            </button>
          </div>
        </div>
        <div>
          <span class="ql">Transpose</span>
          <div class="chips">
            <button class="chip" data-a="ptrans" data-v="-1">− ½ step</button><button class="chip" data-a="ptrans" data-v="1">
              + ½ step
            </button>
          </div>
        </div>
      </div>
      <div class="qrow">
        <span class="ql">In the key</span>
        <div class="chips">{@render keyChords(b.inKey)}</div>
      </div>
      <div class="qrow">
        <span class="ql">Borrowed</span>
        <div class="chips">{@render keyChords(b.borrowed)}</div>
      </div>
      <div class="qrow">
        <span class="ql">Secondary dominants</span>
        <div class="chips">{@render keyChords(b.secondary)}</div>
      </div>
    </div>
  {:else if p.tab === 'scales'}
    <div class="vscroll">
      <h3>Scales that fit {p.chordName}</h3>
      <div class="chips">
        {#if p.fits.length}<Chips action="pvscale" items={p.fits} />{:else}<p class="empty">
            No stock scale contains every note of this chord.
          </p>{/if}
      </div>
      <p class="note">Tap a scale to open it on the Scales page.</p>
      <h3>Next steps</h3>
      <div class="chips">
        <button class="chip" data-a="pchord" data-v="">Hear the chord</button>
        <button class="chip" data-a="pvarp" data-v="">See the arpeggio</button>
        <button class="chip" data-a="pvchord" data-v="">Open in Chords</button>
        <button class="chip" data-a="sopen" data-v="">Edit the progression</button>
      </div>
    </div>
  {/if}
{/if}
