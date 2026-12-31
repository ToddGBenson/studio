<!-- What stands in the middle in place of the instrument: the Repertoire (everything you saved, and saving what you are
     on), the Library, the Mix, or one instrument's Rig page (its set-up, and what it plays in the band with its sound). -->
<script lang="ts">
  import type { MidProps } from './types';
  import MixSection from './MixSection.svelte';
  import ProgPanel from './ProgPanel.svelte';
  import Help from './Help.svelte';
  let p: MidProps = $props();
  const FRETS = [12, 15, 17, 22, 24];
</script>

{#if p.page === 'repertoire' && p.rep}
  {@const r = p.rep}
  <div class="midh">
    <div>
      <h1>Repertoire</h1>
      <p class="sub">Everything you have saved, kept in this browser. Tap a name to open it; each column also saves what you are on now.</p>
    </div>
    <button class="btn" data-a="pageclose" data-v="">Back to {p.back}</button>
  </div>
  <div class="repgrid">
    <section class="rep" id="rep-scales" aria-label="Scales">
      <h2>Scales <small>{r.scale.list.length}</small></h2>
      <div class="saverow">
        <input
          id="shname"
          type="text"
          maxlength="48"
          value={r.scale.kind === 'scale' ? r.scale.name : ''}
          placeholder={r.scale.placeholder}
          data-a="shname"
          autocomplete="off"
          aria-label="Name for this scale"
        /><button class="btn" data-a="shsave" data-v="scale">Save {r.scaleNow}</button>
      </div>
      {#if r.scale.savedAs}<p class="note">This one is saved as <b>{r.scale.savedAs}</b>.</p>{/if}
      {#if r.scale.list.length}
        <ul class="saved shapes">
          {#each r.scale.list as o (o.id)}
            <li class={o.current ? 'cur' : ''}>
              <button class="link" data-a="repshape" data-v={o.id}>{o.name}</button><small>{o.title} · {o.desc}</small><span>
                <button class="mini-b" data-a="shdel" data-v={o.id}>Delete</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}<p class="empty">No scales yet. A saved scale keeps its root, position, fingering and exactly which notes are on.</p>{/if}
    </section>
    <section class="rep" id="rep-arps" aria-label="Arpeggios">
      <h2>Arpeggios <small>{r.arp.list.length + r.own.length + r.sheets.length}</small></h2>
      <div class="saverow">
        <input
          id="shname2"
          type="text"
          maxlength="48"
          value={r.arp.name}
          placeholder={r.arp.placeholder}
          data-a="shname"
          autocomplete="off"
          aria-label="Name for this arpeggio"
        /><button class="btn" data-a="shsave" data-v="arp" disabled={!r.arp.canSave}>Save {r.arpNow}</button>
      </div>
      {#if r.arp.savedAs}<p class="note">This one is saved as <b>{r.arp.savedAs}</b>.</p>{/if}
      {#if r.arp.list.length}
        <ul class="saved shapes">
          {#each r.arp.list as o (o.id)}
            <li class={o.current ? 'cur' : ''}>
              <button class="link" data-a="repshape" data-v={o.id}>{o.name}</button><small>{o.title} · {o.desc}</small><span>
                <button class="mini-b" data-a="shdel" data-v={o.id}>Delete</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}<p class="empty">No arpeggio shapes yet.</p>{/if}
      <h3>Arpeggios you built</h3>
      {#if r.own.length}
        <ul class="saved">
          {#each r.own as a (a.id)}
            <li>
              <button class="link" data-a="reparp" data-v={a.id}>{a.name}</button><small>{a.ivs}</small><span>
                <button class="mini-b" data-a="repedit" data-v={a.id}>Edit</button><button class="mini-b" data-a="bdel" data-v={a.id}>
                  Delete
                </button>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="chips"><button class="chip" data-a="repnew" data-v="">+ Build an arpeggio</button></div>
      <h3>Arpeggios you wrote</h3>
      {#if r.sheets.length}
        <ul class="saved">
          {#each r.sheets as a (a.id)}
            <li><button class="link" data-a="repsheet" data-v={a.id}>{a.name}</button><small>{a.desc}</small></li>
          {/each}
        </ul>
      {:else}<p class="empty">None yet. On Arpeggios, “New blank” gives an empty sheet to write one on, note by note.</p>{/if}
    </section>
    <section class="rep" id="rep-progs" aria-label="Progressions">
      <h2>Progressions <small>{r.progs.list.length}</small></h2>
      <div class="saverow">
        <input
          id="pname"
          type="text"
          maxlength="40"
          placeholder="Name this progression"
          value={r.progs.name}
          data-a="pname"
          autocomplete="off"
          aria-label="Name for this progression"
        /><button class="btn" data-a="psave" data-v="">Save current</button>
      </div>
      <p class="note">Now: {r.progNow}. Saves the chords, key, mode and tempo.</p>
      {#if r.progs.list.length}
        <ul class="saved">
          {#each r.progs.list as s (s.i)}
            <li>
              <button class="link" data-a="repprog" data-v={s.i}>{s.name}</button><small>{s.meta}</small><span>
                <button class="mini-b" data-a="pdelsaved" data-v={s.i}>Delete</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}<p class="empty">No progressions yet.</p>{/if}
    </section>
    <section class="rep" id="rep-drums" aria-label="Drum patterns">
      <h2>Drum patterns <small>{r.grooves.list.length}</small></h2>
      <div class="saverow">
        <input
          id="gname"
          type="text"
          maxlength="40"
          placeholder="Name this pattern"
          value={r.grooves.name}
          data-a="gname"
          autocomplete="off"
          aria-label="Name for this drum pattern"
        /><button class="btn" data-a="gsave" data-v="">Save current</button>
      </div>
      <p class="note">Now: {r.grooves.now}.</p>
      {#if r.grooves.list.length}
        <ul class="saved">
          {#each r.grooves.list as x (x.i)}
            <li>
              <button class="link" data-a="libgroove" data-v={x.i}>{x.name}</button><small>{x.meta}</small><span>
                <button class="mini-b" data-a="gdel" data-v={x.i}>Delete</button>
              </span>
            </li>
          {/each}
        </ul>
      {:else}<p class="empty">No drum patterns yet. Make one on the Drums page, under Band.</p>{/if}
    </section>
  </div>
{:else if p.page === 'help'}
  <Help at={p.helpAt} back={p.back} />
{:else if p.page === 'library' && p.lib}
  <div class="midh slim"><span></span><button class="btn" data-a="pageclose" data-v="">Back to {p.back}</button></div>
  <ProgPanel {...p.lib} />
{:else if p.page === 'mix' && p.mix}
  <div class="midh slim"><span></span><button class="btn" data-a="pageclose" data-v="">Back to {p.back}</button></div>
  <MixSection {...p.mix} part="mix" />
  <div class="mixtempo">
    <label class="fld">
      Tempo <input id="mixtempo" type="range" min="50" max="200" value={p.tempo} data-a="ptempo" aria-label="Tempo of the progression" /><b
        class="ptv"
      >
        {p.tempo}
      </b> bpm
    </label>
    <p class="note">The whole band follows this tempo; it is the same one as on the Rehearsal page.</p>
  </div>
{:else if p.page === 'rig' && p.rig && p.setup}
  {@const g = p.rig}
  {@const s = p.setup}
  <div class="midh">
    <div>
      <h1>{g.label}</h1>
      <p class="sub">Now the instrument on show on every page.</p>
    </div>
    <div class="chips">
      <button class="btn" data-a="nav" data-v="mix">Mix</button><button class="btn" data-a="pageclose" data-v="">Back to {p.back}</button>
    </div>
  </div>
  <div class="riggrid">
    <section class="rep" id="rig-setup" aria-label="Instrument details">
      <h2>Instrument</h2>
      {#if s.inst === 'keys'}
        <p class="note">A five-octave keyboard, C2 to B6. It has no tuning to set.</p>
      {:else}
        <label class="fld">
          Tuning
          <select id="tuning" data-a="tuning" value={s.tuningId}>
            {#each s.tunings as [id, label] (id)}<option value={id}>{label}</option>{/each}
          </select>
        </label>
        <label class="fld">
          Frets
          <select id="frets" data-a="frets" value={String(s.frets)}>
            {#each FRETS as n}<option value={String(n)}>{n}</option>{/each}
          </select>
        </label>
        <div class="chips">
          <button class={s.lefty ? 'chip on' : 'chip'} data-a="lefty" data-v="" aria-pressed={s.lefty}>Left-handed</button>
        </div>
        <p class="note">Set once, kept in this browser.</p>
      {/if}
    </section>
    <section class="rep" id="rig-back" aria-label="Backing">
      <h2>Backing <small>its part over your progression, and its sound</small></h2>
      <MixSection body={g.body} sound={g.sound} rhythm={g.rhythm} part="one" />
    </section>
  </div>
{/if}
