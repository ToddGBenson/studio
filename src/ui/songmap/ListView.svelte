<!-- The List: the sections as a list of scenes to steer while the band plays. Each scene has its intensity as marks and
     one button: Play when nothing plays; Go next while the band plays (it becomes Queued), and Again on the scene
     sounding. A scene is moved by dragging its handle, or with its up and down buttons. Above the list: the steer
     controls (stay on the scene; when "go next" jumps) and the practise controls (speed, a scene so many times, mute
     the band's part for the player's instrument). The scene selected opens beside the list; on a phone it opens as a
     second screen. -->
<script lang="ts">
  import * as SM from '../../songmap';
  import { ui, song, names, sel, select, edit, here, steer, setSteer, prefs, setPref, goNext, inst, view } from './sm.svelte';
  import Icon from '../Icon.svelte';
  import Where from './Where.svelte';
  import SecPanel from './SecPanel.svelte';
  import AddSec from './AddSec.svelte';

  const s = $derived(view());
  const nm = $derived(names());
  const n = $derived(here());
  const stx = $derived(steer());
  const queued = $derived(stx.next ? s.sections.findIndex(x => x.id === stx.next!.id) : -1);
  const drillAt = $derived(stx.drill ? s.sections.findIndex(x => x.id === stx.drill!.id) : -1);
  const times = $derived(drillAt >= 0 && stx.drill ? stx.drill.times : 1);
  const mine = $derived(SM.mineOf(inst()));
  /** The scene selected so many times, then on (once: no drill). */
  function setTimes(t: number): void {
    const k = Math.max(1, Math.min(SM.MAP_MAX.drill, t));
    setSteer(x => (x.drill = k > 1 ? { id: s.sections[drillAt >= 0 ? drillAt : sel()].id, times: k } : null));
  }
  function move(i: number, by: number): void {
    const to = i + by;
    if (to < 0 || to >= s.sections.length) return;
    edit(() => SM.moveSec(song(), i, by));
    if (sel() === i) ui.sel = to;
    else if (sel() === to) ui.sel = i;
  }
  // dragging a scene by its handle: the scene under the pointer is where it will stand
  let from = $state(-1),
    over = $state(-1),
    listEl: HTMLOListElement | null = $state(null);
  function dragMove(e: PointerEvent): void {
    if (from < 0 || !listEl) return;
    const rows = [...listEl.children] as HTMLElement[];
    let at = rows.findIndex(r => {
      const b = r.getBoundingClientRect();
      return e.clientY >= b.top && e.clientY < b.bottom;
    });
    if (at < 0) at = e.clientY < rows[0].getBoundingClientRect().top ? 0 : rows.length - 1;
    over = at;
  }
  function dragEnd(): void {
    if (from >= 0 && over >= 0 && over !== from) {
      const a = from,
        b = over,
        id = s.sections[sel()].id;
      edit(() => SM.placeSec(song(), a, b));
      ui.sel = song().sections.findIndex(x => x.id === id);
    }
    from = over = -1;
  }
</script>

<div class="smctl">
  <div class="smbar">
    <button class={n ? 'btn pri' : 'btn pri idle'} data-a="pplay" data-v="">
      <Icon name={n ? 'stop' : 'play'} />{n ? 'Stop' : 'Play'}
    </button>
    <button class="chip" data-a="smplay" data-v="0">From the top</button>
    <Where />
  </div>
  <div class="smbar">
    <h3>Steer</h3>
    <button class={stx.stay ? 'chip on' : 'chip'} aria-pressed={stx.stay} onclick={() => setSteer(x => (x.stay = !x.stay))}>
      Stay on this scene
    </button>
    <span class="seg" role="group" aria-label="When go next jumps">
      <span class="lylbl">Go next jumps</span>
      <button
        class={prefs().when === 'bar' ? 'chip on' : 'chip'}
        aria-pressed={prefs().when === 'bar'}
        onclick={() => (setPref(p => (p.when = 'bar')), setSteer(x => x.next && (x.next.when = 'bar')))}
      >
        on the next bar line
      </button>
      <button
        class={prefs().when === 'end' ? 'chip on' : 'chip'}
        aria-pressed={prefs().when === 'end'}
        onclick={() => (setPref(p => (p.when = 'end')), setSteer(x => x.next && (x.next.when = 'end')))}
      >
        at the end of the scene
      </button>
    </span>
    {#if queued >= 0}
      <span class="nbnote">
        Next: <b>{nm[queued]}</b>, {stx.next && stx.next.when === 'end' ? 'at the end of the scene' : 'on the next bar line'}.
      </span>
    {/if}
  </div>
  <div class="smbar">
    <h3>Practise</h3>
    <span class="seg" role="group" aria-label="Speed">
      <span class="lylbl">Speed</span>
      {#each SM.MAP_SPEEDS as v (v)}
        <button
          class={prefs().speed === v ? 'chip on' : 'chip'}
          aria-pressed={prefs().speed === v}
          onclick={() => setPref(p => (p.speed = v))}
        >
          {Math.round(v * 100)}%
        </button>
      {/each}
    </span>
    <span class="smstep" role="group" aria-label="Play a scene several times">
      <span class="lylbl">Play {nm[drillAt >= 0 ? drillAt : sel()]}</span>
      <button class="chip sq" aria-label="One time fewer" disabled={times <= 1} onclick={() => setTimes(times - 1)}>−</button>
      <b>{times}</b>
      <button class="chip sq" aria-label="One time more" disabled={times >= SM.MAP_MAX.drill} onclick={() => setTimes(times + 1)}>+</button>
      <span class="lylbl">time{times === 1 ? '' : 's'}, then move on</span>
    </span>
    <button class={prefs().mine ? 'chip on' : 'chip'} aria-pressed={prefs().mine} onclick={() => setPref(p => (p.mine = !p.mine))}>
      Mute the band’s {mine}: my part
    </button>
  </div>
</div>

<div class={['smlist', ui.scene && 'scene']}>
  <div class="smlistcol">
    <ol class="smscenes" bind:this={listEl}>
      {#each s.sections as x, i (x.id)}
        <li
          class={[
            'smscene',
            'k-' + x.kind,
            sel() === i && 'on',
            n && n.si === i && 'now',
            queued === i && 'queued',
            over === i && from >= 0 && from !== i && 'over',
            from === i && 'drag'
          ]}
        >
          <button
            class="smgrab"
            aria-label={`Drag ${nm[i]} to another place in the list`}
            title="Drag to reorder"
            onpointerdown={e => {
              from = over = i;
              e.currentTarget.setPointerCapture(e.pointerId);
              e.preventDefault();
            }}
            onpointermove={dragMove}
            onpointerup={dragEnd}
            onpointercancel={() => (from = over = -1)}
          >
            ⋮⋮
          </button>
          <button
            class="smsmain"
            aria-pressed={sel() === i}
            onclick={() => {
              select(i);
              ui.scene = true;
            }}
          >
            <b>{i + 1}. {nm[i]}</b>
            <small>
              {x.map.bars} bars{x.map.times > 1 ? ' ×' + x.map.times : ''}{n && n.si === i && n.phase === 'form'
                ? ` · bar ${n.bar + 1}`
                : ''}{drillAt === i ? ` · drill ×${times}` : ''}
            </small>
          </button>
          <span class="smpips5" title={'Intensity ' + x.map.level} aria-label={'Intensity ' + x.map.level}>
            {#each [1, 2, 3, 4, 5] as l (l)}<i class={l <= x.map.level ? 'on' : ''}></i>{/each}
          </span>
          <span class="smupdown">
            <button class="chip sq" aria-label={`Move ${nm[i]} up`} disabled={i === 0} onclick={() => move(i, -1)}>↑</button>
            <button class="chip sq" aria-label={`Move ${nm[i]} down`} disabled={i === s.sections.length - 1} onclick={() => move(i, 1)}>
              ↓
            </button>
          </span>
          <button class={['chip', 'smgo', queued === i && 'on']} onclick={() => goNext(i)}>
            {!n ? 'Play' : queued === i ? 'Queued' : n.si === i ? 'Again' : 'Go next'}
          </button>
          {#if n && n.si === i && n.phase === 'form'}
            <i class="smprog" style:width={(((n.bar + Math.max(0, n.beat) / 4) / x.map.bars) * 100).toFixed(1) + '%'}></i>
          {/if}
        </li>
      {/each}
    </ol>
    <AddSec />
  </div>
  <div class="smscenepanel">
    <button class="chip smback" onclick={() => (ui.scene = false)}>Back to the list</button>
    <SecPanel si={sel()} band vertical />
  </div>
</div>
