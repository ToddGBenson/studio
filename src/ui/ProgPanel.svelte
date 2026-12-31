<!-- The Progression page's panel: your progression, or the library (from the rail). It stands in the middle, in place of
     the instrument, when the one on show plays chords. On a Rig page it shows the band's
     mixer instead. (Ideas and Build from the key are in the chord pop-up; saving is in the Repertoire.) -->
<script lang="ts">
  import type { ProgPanelProps, MineProps } from './types';
  import Chips from './Chips.svelte';
  import Icon from './Icon.svelte';
  import MixSection from './MixSection.svelte';
  let p: ProgPanelProps = $props();
  const on = (id: string) => p.shown.includes(id);
  const BEATS = [1, 2, 3, 4, 6, 8];
  // what you saved, as the Library's three lists; each row opens its item
  const mineCols = (m: MineProps) => [
    { title: 'Progressions', action: 'pload', list: m.progs.map(o => ({ v: o.i, name: o.name, meta: o.meta })) },
    { title: 'Scales & arpeggios', action: 'shload', list: m.shapes.map(o => ({ v: o.id, name: o.name, meta: o.meta })) },
    { title: 'Grooves', action: 'libgroove', list: m.grooves.map(o => ({ v: o.i, name: o.name, meta: o.meta })) }
  ];
</script>

{#if p.active}
  {#if on('p-prog')}
    {@const t = p.timeline}
    <section class="band psec" id="p-prog">
      <div class="wrap">
        <div class="tbar">
          <div>
            <h2>Your progression</h2>
            <p class="sub">{t.summary} · each chord is shown as the {t.inst === 'keys' ? 'keys play' : t.inst + ' plays'} it</p>
          </div>
          <div class="acts">
            <button class={t.canUndo ? 'btn' : 'btn dim'} data-a="pundo" data-v="">Undo</button>
            <button class="btn" data-a="pclear" data-v="">Clear</button>
            <button
              class={t.cards.length ? 'btn' : 'btn dim'}
              data-a="pexport"
              data-v=""
              title="Download a .zip of MIDI files (all parts, plus one per part) to drag into Ableton Live or any DAW"
            >
              Export MIDI
            </button>
            <button class="btn" data-a="nav" data-v="library">Browse chord progressions</button>
          </div>
        </div>
        {#if !t.cards.length}<p class="empty big">
            Empty — pick one from the Library on the left, or press “+ chord” at the top to build from the key.
          </p>{/if}
        <div class="tl">
          {#each t.cards as c, i}
            <div
              class={'pc' + (i === t.sel ? ' on' : '') + (i === p.now ? ' now' : '')}
              draggable="true"
              data-i={i}
              style={`--b16:${Math.min(c.beats, 16)};--b8:${Math.min(c.beats, 8)};--b4:${Math.min(c.beats, 4)}`}
              data-a="psel"
              data-v={i}
              tabindex="0"
              role="button"
              aria-label={`${c.name}, ${c.beats} beats`}
            >
              <b class="num">{c.numeral}</b><span class="cn">{c.name}</span>{#if c.own}<small class="own" title="You picked this shape">
                  your shape
                </small>{/if}{#if c.mini}<div class="pvp">
                  <div class="mini">{@html c.mini}</div>
                  {#if c.where}<span class="vw">{c.where}</span><small class="vf">{c.frets}</small>{/if}
                </div>{/if}
              <div class="pcc">
                <select data-a="pbeats" data-i={i} aria-label="Beats" value={String(c.beats)}>
                  {#each BEATS as b}<option value={String(b)} selected={b === c.beats}>{b}</option>{/each}
                </select><button class="mini-b" data-a="pmove" data-v={i + '|-1'} aria-label="Move left">←</button><button
                  class="mini-b"
                  data-a="pmove"
                  data-v={i + '|1'}
                  aria-label="Move right"
                >
                  →
                </button><button class="mini-b" data-a="pdel" data-v={i} aria-label="Remove">×</button>
              </div>
            </div>
          {/each}
        </div>
        <p class="note">Drag cards to reorder · beats per chord in each card · Space plays and stops.</p>
      </div>
    </section>
  {/if}

  {#if on('p-mix')}<MixSection {...p.mix} part="mix" />{/if}

  {#if on('p-lib')}
    {@const l = p.library}
    {@const m = p.mine}
    <section class="band alt psec" id="p-lib">
      <div class="wrap">
        <div class="tbar">
          <div>
            <h2>Progressions</h2>
            <p class="sub">
              Everything in one place: what you have saved, then {l.count} progressions, shown in {l.keyName} — change the key at the top and
              they follow.
            </p>
          </div>
          <div class="acts">
            <input
              id="libq"
              type="text"
              placeholder="Search — e.g. blues, ii7, Dorian, or a name you saved"
              value={l.query}
              data-a="libq"
              autocomplete="off"
              aria-label="Search chord progressions"
            />
            <button
              class={l.feel ? 'chip on' : 'chip'}
              data-a="pfeel"
              data-v=""
              aria-pressed={l.feel}
              title="Also set the groove, bass line and tempo that suit it"
            >
              Load with its feel
            </button>
          </div>
        </div>
        <div class="mine" id="libmine">
          <h3>
            Yours <small>
              {m.total
                ? 'saved in this browser'
                : 'nothing saved yet — the Repertoire on the left saves the progression, scale, arpeggio or drum pattern you are on'}
            </small>
          </h3>
          {#if m.total}
            <div class="minecols">
              {#each mineCols(m) as { title, action, list } (title)}
                <div>
                  <span class="ql">{title}</span>
                  {#if list.length}
                    <ul class="saved">
                      {#each list as o (o.v)}<li>
                          <button class="link" data-a={action} data-v={o.v}>{o.name}</button><small>{o.meta}</small>
                        </li>{/each}
                    </ul>
                  {:else}<p class="empty">None{l.query ? ' match' : ' yet'}.</p>{/if}
                </div>
              {/each}
            </div>
          {/if}
        </div>
        <h3 class="libh">Progressions to start from</h3>
        <div class="chips cats"><Chips action="libcat" items={l.cats} /></div>
        <div class="libgrid" id="libgrid">
          {#each l.cards as c (c.i)}
            <article class={c.on ? 'lib on' : 'lib'}>
              <div class="lt"><b>{c.name}</b><small>{c.meta}</small></div>
              <span class="lnum">{c.nums}</span><span class="lnames">{c.names}</span>
              <div class="la">
                <button class="mini-b" data-a="libhear" data-v={c.i} aria-label={'Listen to ' + c.name}><Icon name="play" /></button><button
                  class="lbtn pri"
                  data-a="preset"
                  data-v={c.i}
                >
                  Load
                </button><button class="lbtn" data-a="libappend" data-v={c.i}>Append</button>
              </div>
            </article>
          {:else}
            <p class="empty" style="grid-column: 1 / -1">No progression matches. Try another word or style.</p>
          {/each}
        </div>
      </div>
    </section>
  {/if}
{/if}
