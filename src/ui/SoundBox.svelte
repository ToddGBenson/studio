<!-- A mixer channel's sound: presets, your saved sounds, and the tone and effect sliders. -->
<script lang="ts">
  import type { SoundProps } from './types';
  import Chips from './Chips.svelte';
  import Icon from './Icon.svelte';
  let { part, presets, mine, note, ctls, name }: SoundProps = $props();
</script>

<div class="sndbox">
  <div class="ctl">
    <span class="cl">Sound</span>
    <div class="chips"><Chips action="sndp" items={presets} /></div>
  </div>
  {#if mine.length}
    <div class="ctl">
      <span class="cl">Yours</span>
      <div class="chips">
        {#each mine as u (u.i)}
          <span class="usnd">
            <button class="chip" data-a="sndload" data-v={u.i}>{u.name}</button><button
              class="mini-b"
              data-a="snddel"
              data-v={u.i}
              aria-label={'Delete ' + u.name}
            >
              ×
            </button>
          </span>
        {/each}
      </div>
    </div>
  {/if}
  <p class="note">{note}</p>
  <div class="sndgrid">
    {#each ctls as c (c.k)}
      <label class="sndc">
        <span>{c.label}</span><small>{c.lo}</small><input
          type="range"
          min="0"
          max="100"
          value={c.value}
          data-a="sndv"
          data-part={part}
          data-k={c.k}
          aria-label={c.label}
        /><small>{c.hi}</small><b>{c.value}</b>
      </label>
    {/each}
  </div>
  <div class="row sndact">
    <button class="btn" data-a="sndhear" data-v={part}><Icon name="play" />Hear it</button>
    <button class="btn" data-a="sndreset" data-v={part}>Reset to preset</button>
    <input
      type="text"
      maxlength="30"
      placeholder="Name this sound"
      value={name}
      data-a="sndname"
      autocomplete="off"
      aria-label="Name for your sound"
    />
    <button class="btn" data-a="sndsave" data-v={part}>Save as mine</button>
  </div>
</div>
