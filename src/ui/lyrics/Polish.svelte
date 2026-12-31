<!-- The Polish step: the checks as a list with how much each found; the one opened shows its findings, lays them on the
     lyric below, and lets each be marked "on purpose" (remembered with the song). Words against the beat also shows the
     line on the eighth notes of its bar, with a start earlier or later. -->
<script lang="ts">
  import { polish, beatLine, type Mark, type Finding } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, dict, sig, edit, selLine } from './ui.svelte';
  import Sheet from './Sheet.svelte';
  const checks = $derived(polish(dict(), song(), sig()));
  const cur = $derived(checks.find(c => c.id === ui.check) || checks[0]);
  const total = $derived(checks.reduce((n, c) => n + c.found.length, 0));
  const hi = $derived.by(() => {
    const m = new Map<string, Mark[]>();
    cur.found.forEach(f =>
      f.at.forEach(p => {
        const l = song().sections[p.si]?.lines[p.li];
        if (l) m.set(l.id, [...(m.get(l.id) || []), { from: p.from, to: Math.max(p.to, p.from + 1), cls: 'hit' }]);
      })
    );
    return m;
  });
  /** the line the beat grid shows: the one the caret is in, or the first one found */
  const beatAt = $derived.by(() => {
    const l = selLine(),
      f = cur.found[0];
    if (l && l.t.trim()) return { si: l.si, li: l.li };
    return f && f.at[0] ? { si: f.at[0].si, li: f.at[0].li } : null;
  });
  const grid = $derived.by(() => {
    if (cur.id !== 'beat' || !beatAt) return null;
    const l = song().sections[beatAt.si]?.lines[beatAt.li];
    return l
      ? {
          ...beatLine(dict(), l.t, sig(), l.nudge),
          nudge: l.nudge,
          name: `${SG.sectionNames(song())[beatAt.si]}, line ${beatAt.li + 1}`,
          text: l.t
        }
      : null;
  });
  function go(f: Finding): void {
    const p = f.at[0],
      l = p ? song().sections[p.si]?.lines[p.li] : undefined;
    if (l) ui.focus = { id: l.id, at: p.from };
  }
</script>

<div class="lypolish">
  <div class="lychecks">
    <p class="nbnote">
      <b>{total} {total === 1 ? 'thing' : 'things'} to look at.</b> None of them is an error: each check points, you decide.
    </p>
    {#each checks as c (c.id)}
      <button class={c.id === cur.id ? 'lycheck on' : 'lycheck'} aria-pressed={c.id === cur.id} onclick={() => (ui.check = c.id)}>
        <span class={c.found.length ? 'lycount' : 'lycount clear'}>{c.found.length || 'Clear'}</span>
        <span><b>{c.name}</b><small>{c.sub}{c.rough ? ' · a rough check' : ''}</small></span>
      </button>
    {/each}
  </div>
  <div class="lyfound">
    <h2>
      {cur.name}{#if cur.rough}<small>a rough check</small>{/if}
    </h2>
    <p class="nbnote">{cur.about}</p>
    {#if grid}
      <div class="lybeat">
        <b>{grid.name}</b>
        <div class="lyslots">
          {#each grid.slots as sl, i (i)}
            <span class={['lyslot', sl.on && 'on', sl.main && 'main', sl.flag && 'flag', sl.pick && 'pick', sl.strong && 'strong']}>
              <small>{sl.pick && i === 0 ? 'pick-up ' : ''}{sl.label}</small>{sl.syl}
            </span>
          {/each}
        </div>
        <div class="nbrow">
          <button
            class="chip"
            disabled={grid.nudge <= -8}
            onclick={() => beatAt && edit(() => SG.nudgeLine(song(), beatAt.si, beatAt.li, -1))}
          >
            Start earlier
          </button>
          <button
            class="chip"
            disabled={grid.nudge >= 8}
            onclick={() => beatAt && edit(() => SG.nudgeLine(song(), beatAt.si, beatAt.li, 1))}
          >
            Start later
          </button>
          <span class="nbnote">
            <b>{grid.flagged} flagged</b>: a strong syllable between beats, or the weak syllable of a longer word on a strong beat. Stressed
            syllables are orange.
          </span>
        </div>
        <p class="nbnote">Put the caret in any line below to see it here. The melody decides; this grid only suggests.</p>
      </div>
    {/if}
    {#if !cur.found.length}
      <p class="lyclear">Nothing to look at here.</p>
    {/if}
    <ul class="lyfinds">
      {#each cur.found as f (f.key)}
        <li>
          <span>{f.msg}</span>
          <span class="lysacts">
            {#if f.at.length}<button class="chip" onclick={() => go(f)}>Show</button>{/if}
            <button class="chip" onclick={() => edit(() => (SG.okFinding(song(), f.key), true))}>On purpose</button>
          </span>
        </li>
      {/each}
    </ul>
    {#if cur.ok.length}
      <h3 class="lyh">On purpose <small>{cur.ok.length}</small></h3>
      <ul class="lyfinds ok">
        {#each cur.ok as f (f.key)}
          <li>
            <span>{f.msg}</span>
            <span class="lysacts">
              <button class="chip" onclick={() => edit(() => (SG.okFinding(song(), f.key), true))}>Check it again</button>
            </span>
          </li>
        {/each}
      </ul>
    {/if}
    <h3 class="lyh">In the lyric</h3>
    <Sheet {hi} />
  </div>
</div>
