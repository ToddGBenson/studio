<!-- The session strip: your progression across the top of every page, with its own Play, Loop, Follow and MIDI export.
     Its key (top left) opens the circle of fifths, with the mode and tempo, in #kpop.
     Each chord is a chip; a chip opens the pop-up for that chord (voicing, ideas, build from the key, scales and next
     steps; drawn by the app in #vpop).
     On Scales each chord is marked as fitting the scale (✓) or not. -->
<script lang="ts">
  import type { SessionProps } from './types';
  import Icon from './Icon.svelte';
  let {
    chords,
    summary,
    scaleName,
    sel,
    now,
    playing,
    loop,
    page,
    follow,
    followOpts,
    pop,
    canVoice,
    keyOpen,
    keyName,
    song
  }: SessionProps = $props();

  const title = (c: { fits: boolean | null }, i: number) =>
    (c.fits === null ? '' : c.fits ? `All its notes are in ${scaleName}. ` : `Has notes outside ${scaleName}. `) +
    `Chord ${i + 1}: ${canVoice ? 'its voicing, ' : ''}ideas, building from the key, scales and next steps`;
</script>

<div class="sin">
  <button
    class={keyOpen ? 'skey open' : 'skey'}
    data-a="keypop"
    data-v=""
    aria-expanded={!!keyOpen}
    aria-controls="kpop"
    title="The session key: opens the circle of fifths, the mode and the tempo"
  >
    <b>Session</b><small><span class="sfull">{summary}</span><span class="sshort">{keyName}</span><Icon name="down" /></small>
  </button>
  <div class="schips scroll">
    {#if song}
      <!-- a song is playing: these are the chords of its section, to read -->
      {#each chords as c, i}
        <span class={['sc', 'ro', i === now && 'now']}><b>{c.name}</b><small>{c.numeral}</small></span>
      {/each}
      {#if !chords.length}<span class="sc ro"><small>no chords</small></span>{/if}
    {:else}{#each chords as c, i}
        <button
          class={['sc', i === sel && 'on', i === now && 'now', c.fits === false && 'out', pop === i && 'open']}
          data-i={i}
          data-a="sgo"
          data-v={i}
          aria-expanded={pop === i}
          aria-controls="vpop"
          title={title(c, i)}
        >
          <b>{c.name}</b><small>
            {c.numeral}{c.own ? ' · your shape' : ''}{#if c.fits === true}<i aria-label="fits"> ✓</i>{/if}
          </small>
        </button>
      {/each}
      <button class="sc add" data-a="sadd" data-v="" aria-controls="vpop" title="Add chords: opens Build from the key">+ chord</button>
    {/if}
  </div>
  <div class="sacts">
    <button class={playing ? 'btn pri' : 'btn pri idle'} data-a="pplay" data-v="" disabled={!chords.length}>
      <Icon name={playing ? 'stop' : 'play'} />{playing ? 'Stop' : 'Play'}
    </button>
    {#if !song}<button class={loop ? 'chip on' : 'chip'} data-a="ploop" data-v="" aria-pressed={loop}>Loop</button>{/if}
    {#if page}
      <select class="sfollow" aria-label="What the instrument follows" data-a="pfollow" value={follow}>
        {#each followOpts as [v, l] (v)}<option value={v}>Follow {l}</option>{/each}
      </select>
    {/if}
    {#if !song}
      <button class="chip sexp" data-a="pexport" data-v="" disabled={!chords.length} title="Save the progression as MIDI files for Ableton">
        Export MIDI
      </button>
    {/if}
  </div>
</div>
{#if song}
  <!-- the mini-map: the song that is playing, its sections by length and kind, and where the band is -->
  <div class="smini" role="group" aria-label="The song that is playing">
    <a class="sminame" href="#songmap" data-a="nav" data-v="songmap" title="Open the Song map">
      <b>{song.name || 'Song'}</b><span>{song.here}</span>
    </a>
    <div class="sminibar" aria-hidden="true">
      {#each song.secs as x}
        <i class={['k-' + x.kind, x.on && 'on']} style:flex-grow={x.w} title={x.name}></i>
      {/each}
      <u style:left={(song.pos * 100).toFixed(2) + '%'}></u>
    </div>
    <span class="sminin">{song.bar}</span>
    <button class="chip" data-a="smplay" data-v="" title="Stop the song">Stop the song</button>
  </div>
{/if}
