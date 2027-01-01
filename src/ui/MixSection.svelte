<!-- The band's mixer (the four players' faders, on the Mix page), and one player's part on its Rig page (what it plays,
     its sound, and the custom rhythm grid).
     The app moves the level meters and the number beside a fader itself while you drag. -->
<script lang="ts">
  import type { MixProps } from './types';
  import Chips from './Chips.svelte';
  import Cheat from './Cheat.svelte';
  import Select from './Select.svelte';
  import SoundBox from './SoundBox.svelte';
  import RhythmGrid from './RhythmGrid.svelte';
  /** part: 'mix' draws the faders; 'one' what the chosen player plays and how it sounds */
  let {
    strips,
    body,
    sound,
    rhythm,
    part
  }: Pick<MixProps, 'body' | 'sound' | 'rhythm'> & { strips?: MixProps['strips']; part: 'mix' | 'one' } = $props();
</script>

{#if part === 'mix'}
  <section class="band psec" id="p-mix">
    <div class="wrap">
      <h2>Mix</h2>
      <p class="sub">
        Four players: set each one’s level, mute it to play that part yourself, or solo it. A name opens that player’s page.
      </p>
      <div class="mixgrid solo">
        <div class="mixer">
          {#each strips || [] as s (s.bus)}
            <div class={'strip' + (s.silent ? ' silent' : '') + (s.master ? ' master' : '') + (s.sel ? ' sel' : '')}>
              {#if s.master}<span class="snm">Master</span>{:else}<button
                  class="snm"
                  data-a="rigsel"
                  data-v={s.bus}
                  title={'Open the ' + s.label.toLowerCase() + ' page'}
                >
                  {s.label}
                </button>{/if}
              <div class="fadwrap">
                <div class="meter" data-bus={s.bus}><i></i></div>
                <input
                  class="fader"
                  type="range"
                  min="0"
                  max="100"
                  value={s.value}
                  data-a="mixv"
                  data-bus={s.bus}
                  aria-label={s.label + ' volume'}
                />
              </div>
              <b class="mv">{s.value}</b>
              {#if s.master}
                <div class="ms"><button class="mbtn wide" data-a="mixreset" title="Reset every fader">Reset</button></div>
              {:else}
                <div class="ms">
                  <button class={s.mute ? 'mbtn on' : 'mbtn'} data-a="mixm" data-v={s.bus} aria-pressed={s.mute} title={'Mute ' + s.label}>
                    M
                  </button><button
                    class={s.solo ? 'mbtn solo on' : 'mbtn solo'}
                    data-a="mixs"
                    data-v={s.bus}
                    aria-pressed={s.solo}
                    title={'Solo ' + s.label}
                  >
                    S
                  </button>
                </div>
              {/if}
              <small>{s.sub}</small>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </section>
{:else}
  <div class="tabbody onepart">
    {#if body.kind === 'part'}
      {@const x = body.x}
      <div class="ctl">
        <span class="cl">Plays</span>
        <div class="chips"><Chips action={x + 'plays'} items={body.plays} /></div>
      </div>
      {#if body.role === 'chords'}
        <div class="ctl">
          <span class="cl">Rhythm</span>
          <div class="chips"><Chips action={x + 'comp'} items={body.comps} /></div>
        </div>
        <p class="note">{body.compNote}</p>
      {:else if body.role === 'run'}
        {#if body.leads}<div class="ctl">
            <span class="cl">Scale</span>
            <div class="chips"><Chips action={x + 'lead'} items={body.leads} /></div>
          </div>{/if}
        <div class="ctl">
          <span class="cl">Pattern</span>
          <div class="chips pats"><Chips action={x + 'lpat'} items={body.pats} /></div>
        </div>
        {#if body.custom}
          <div class="ctl">
            <label for={x + 'lcustom'}>Your pattern</label>
            <div class="row">
              <input
                id={x + 'lcustom'}
                class="pin"
                type="text"
                maxlength="80"
                value={body.custom.value}
                data-a={x + 'lcustom'}
                placeholder="e.g. 1 3 5 8 5 3"
                autocomplete="off"
                spellcheck="false"
              />
            </div>
          </div>
          <p class="note" id={x + 'lcnote'}>{body.custom.note}</p>
        {/if}
        <div class="ctl">
          <label for={x + 'lrate'}>Note length</label>
          <div class="row"><Select id={x + 'lrate'} action={x + 'lrate'} label="Note length" value={body.rate} options={body.rates} /></div>
        </div>
        <p class="note">{body.runNote[0]}<b>{body.runNote[1]}</b>{body.runNote[2]}</p>
      {:else}
        <p class="note">{body.offNote}</p>
      {/if}
    {:else if body.kind === 'bass'}
      <div class="ctl">
        <span class="cl">Bass line</span>
        <div class="chips"><Chips action="pbass" items={body.lines} /></div>
      </div>
      <p class="note">
        {#if body.job}<b>{body.job}</b>{' '}{/if}{body.note}
      </p>
      <Cheat {...body.cheat} />
    {:else}
      <div class="ctl">
        <label for="pgroove">Groove</label>
        <div class="row">
          <Select id="pgroove" action="pgroove" label="Groove" value={body.groove} options={body.grooves} /><button
            class="btn"
            data-a="goedit"
            data-v=""
          >
            Edit groove
          </button>
        </div>
      </div>
      <p class="note">{body.note}</p>
    {/if}
    <SoundBox {...sound} />
  </div>
  {#if rhythm}<RhythmGrid {...rhythm} />{/if}
{/if}
