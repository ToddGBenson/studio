<!-- The Path: five steps from a first idea to a finished lyric, any of them a tap away. Spark finds something to write
     about, Gather collects words, Shape plans the sections and the hook, Draft writes the lines (the same sheet as the
     Page) and Polish checks them. -->
<script lang="ts">
  import { NB_STEPS } from '../../data';
  import { prompt, objectIdea, harvest, clock, hookMap, PROMPTS, SENSES, songView } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, spark, song, dict, prefs, setPref, edit, toast, timerStart, timerStop, timerSet } from './ui.svelte';
  import Sheet from './Sheet.svelte';
  import Side from './Side.svelte';
  import ShowBar from './ShowBar.svelte';
  import TitleBank from './TitleBank.svelte';
  import Polish from './Polish.svelte';
  import Fams from './Fams.svelte';
  import Scraps from './Scraps.svelte';
  import Brain from './Brain.svelte';
  import SecMenu from './SecMenu.svelte';
  const step = $derived(prefs().step);
  const at = $derived(NB_STEPS.findIndex(x => x[0] === step));
  const go = (id: string): void => {
    setPref(p => (p.step = id));
    ui.sheet = false;
  };
  $effect(() => {
    if (!spark.prompt) spark.prompt = prompt(spark.kind, Math.random);
    if (!spark.object) spark.object = objectIdea(Math.random);
  });
  const phrases = $derived(harvest(spark.pad));
  const kept = $derived(new Set(song().rhymes));
  const secs = $derived(step === 'shape' ? songView(dict(), song(), { counts: false, stress: false, chords: false, map: false }) : []);
  const hm = $derived(hookMap(song()));
  function harvestNow(): void {
    let n = 0;
    spark.picked.filter(p => phrases.includes(p)).forEach(p => SG.addIdea(song(), p, 'phrase') && n++);
    edit(() => true);
    toast(n ? `${n} ${n === 1 ? 'phrase' : 'phrases'} added to Brainstorm` : 'Those are in Brainstorm already');
    spark.picked = [];
  }
</script>

<div class="lysteps" role="group" aria-label="Step">
  {#each NB_STEPS as s, i (s[0])}
    <button class={step === s[0] ? 'lystep on' : 'lystep'} aria-pressed={step === s[0]} onclick={() => go(s[0])}>
      <span class="lynum">{i + 1}</span>
      <span><b>{s[1]}</b><small>{s[2]}</small></span>
    </button>
  {/each}
</div>

{#if step !== 'draft'}
  <div class="lyfloat"><Side tabs={['notes', 'brain', 'scraps', 'words']} /></div>
{/if}
{#if step === 'spark'}
  <div class="lygrid three">
    <section class="lybox2">
      <h3 class="lyh">A prompt</h3>
      <div class="seg lytabs" role="group" aria-label="Kind of prompt">
        {#each PROMPTS as p (p[0])}
          <button
            class={spark.kind === p[0] ? 'chip on' : 'chip'}
            aria-pressed={spark.kind === p[0]}
            onclick={() => ((spark.kind = p[0]), (spark.prompt = prompt(p[0], Math.random)))}
          >
            {p[1]}
          </button>
        {/each}
      </div>
      <p class="nbnote">{(PROMPTS.find(p => p[0] === spark.kind) || PROMPTS[0])[2]}</p>
      <p class="lyprompt">{spark.prompt}</p>
      <div class="nbrow">
        <button class="btn" onclick={() => (spark.prompt = prompt(spark.kind, Math.random))}>Another</button>
        <button
          class="chip"
          onclick={() =>
            edit(() => SG.addScrap(song().scraps, spark.prompt, spark.kind === 'line' ? 'line' : 'idea'))
              ? toast('Kept among this song’s scraps')
              : toast('That one is among the scraps already')}
        >
          Keep as a scrap
        </button>
      </div>
      <p class="nbnote">The prompts are written for the Notebook and put together here, in your browser.</p>
    </section>
    <section class="lybox2">
      <h3 class="lyh">Object writing</h3>
      <p class="nbnote">
        Write about one object through the senses, without stopping and without rhyme. Then harvest the phrases worth keeping.
      </p>
      <div class="nbrow">
        <label class="fld">
          Object
          <input type="text" maxlength="60" class="lyobj" bind:value={spark.object} />
        </label>
        <button class="chip" onclick={() => (spark.object = objectIdea(Math.random))}>Another</button>
      </div>
      <div class="nbrow">
        <div class="seg lytabs" role="group" aria-label="How long">
          {#each [5, 10] as m (m)}
            <button class={spark.mins === m ? 'chip on' : 'chip'} aria-pressed={spark.mins === m} onclick={() => timerSet(m)}>
              {m} min
            </button>
          {/each}
        </div>
        <span class="lyclock" role="timer">{clock(spark.left)}</span>
        {#if spark.running}
          <button class="btn" onclick={timerStop}>Pause</button>
        {:else}
          <button class="btn" onclick={timerStart}>{spark.left < spark.mins * 60 && spark.left > 0 ? 'Go on' : 'Start'}</button>
        {/if}
        <button class="chip" onclick={() => timerSet(spark.mins)}>Reset</button>
      </div>
      <textarea
        class="lypad"
        rows="7"
        maxlength="6000"
        placeholder="What it looks like, sounds like, feels like in the hand…"
        aria-label="Object-writing pad"
        bind:value={spark.pad}></textarea>
      <p class="nbnote">The pad is a scratch pad: it is not saved. What you harvest is.</p>
      {#if phrases.length}
        <div class="lygroup">
          <small>Harvest: tap the phrases to keep</small>
          <div class="nbwords">
            {#each phrases as p (p)}
              <button
                class={spark.picked.includes(p) ? 'chip on' : 'chip'}
                aria-pressed={spark.picked.includes(p)}
                onclick={() => (spark.picked = spark.picked.includes(p) ? spark.picked.filter(x => x !== p) : [...spark.picked, p])}
              >
                {p}
              </button>
            {/each}
          </div>
        </div>
        <div class="nbrow">
          <button class="btn" disabled={!spark.picked.some(p => phrases.includes(p))} onclick={harvestNow}>
            Harvest {spark.picked.filter(p => phrases.includes(p)).length || ''} into Brainstorm
          </button>
        </div>
      {/if}
    </section>
    <section class="lybox2">
      <h3 class="lyh">Title bank</h3>
      <TitleBank />
    </section>
  </div>
{:else if step === 'gather'}
  <p class="nbnote">
    Collect before you need them. {song().rhymes.length}
    {song().rhymes.length === 1 ? 'word' : 'words'} kept, {song().scraps.length} scraps,
    {song().ideas.length} brainstorm entries for this song.
  </p>
  <div class="lygrid two">
    <section class="lybox2">
      <h3 class="lyh">Rhyme families</h3>
      <Fams />
    </section>
    <section class="lybox2">
      <h3 class="lyh">Sensory words</h3>
      <div class="lyp">
        <div class="seg lytabs" role="group" aria-label="Sense">
          {#each SENSES as s (s[0])}
            <button class={ui.sense === s[0] ? 'chip on' : 'chip'} aria-pressed={ui.sense === s[0]} onclick={() => (ui.sense = s[0])}>
              {s[1]}
            </button>
          {/each}
        </div>
        <div class="nbwords">
          {#each (SENSES.find(x => x[0] === ui.sense) || SENSES[0])[2] as w (w)}
            <button
              class={kept.has(w) ? 'chip kept' : 'chip'}
              aria-pressed={kept.has(w)}
              onclick={() => (SG.keepWord(song(), w) === null ? toast('The song keeps as many words as it can') : edit(() => true))}
            >
              {w}
            </button>
          {/each}
        </div>
        <p class="nbnote">Tap a word to keep it with the song. The lists are the Notebook’s own.</p>
      </div>
    </section>
    <section class="lybox2">
      <h3 class="lyh">Scraps</h3>
      <Scraps />
    </section>
    <section class="lybox2">
      <h3 class="lyh">Brainstorm</h3>
      <Brain />
    </section>
  </div>
{:else if step === 'shape'}
  <div class="lygrid two">
    <section class="lybox2">
      <h3 class="lyh">Structure</h3>
      <div class="nbwords">
        {#each SG.TEMPLATES as t (t[0])}
          <button
            class="chip"
            title={t[3]}
            onclick={() => edit(() => SG.applyTemplate(song(), t[0])) && toast('Laid out. Nothing written was removed.')}
          >
            {t[1]}
          </button>
        {/each}
      </div>
      <div class="lystruct">
        {#each secs as s (s.id)}
          <div class="lysrow" data-kind={s.kind}>
            <b>{s.name}</b>
            {#if s.rep}
              <i>same words as {s.repOf}</i>
            {:else}
              <input
                type="text"
                maxlength={SG.SONG_MAX.job}
                placeholder="What does it say?"
                aria-label={`What ${s.name} says`}
                value={s.job}
                oninput={e => edit(() => SG.setField(song(), s.si, 'job', e.currentTarget.value))}
              />
            {/if}
            <span class="lysacts">
              <button
                class="chip"
                aria-label={`Move ${s.name} up`}
                disabled={s.si === 0}
                onclick={() => edit(() => SG.moveSection(song(), s.si, -1))}
              >
                ↑
              </button>
              <button
                class="chip"
                aria-label={`Move ${s.name} down`}
                disabled={s.si === secs.length - 1}
                onclick={() => edit(() => SG.moveSection(song(), s.si, 1))}
              >
                ↓
              </button>
              <SecMenu {s} label="…" />
            </span>
          </div>
        {/each}
      </div>
      <div class="nbwords">
        <span class="lylbl">Add</span>
        {#each SG.KINDS as k (k[0])}
          <button
            class="chip"
            onclick={() => (SG.addSection(song(), k[0]) < 0 ? toast('The song has as many sections as it can hold') : edit(() => true))}
          >
            {k[1]}
          </button>
        {/each}
      </div>
    </section>
    <section class="lybox2">
      <h3 class="lyh">Where the hook goes</h3>
      <label class="lyfield wide">
        Title
        <input
          type="text"
          maxlength={SG.SONG_MAX.name}
          value={song().name}
          aria-label="The song’s title"
          oninput={e => edit(() => ((song().name = e.currentTarget.value.slice(0, SG.SONG_MAX.name)), true))}
        />
      </label>
      <div class="nbrow">
        <span class="lylbl">In the {hm.planned}</span>
        <div class="seg lytabs" role="group" aria-label="Where the title is sung">
          {#each SG.HOOKS as h (h[0])}
            <button
              class={song().hook === h[0] ? 'chip on' : 'chip'}
              aria-pressed={song().hook === h[0]}
              onclick={() => edit(() => ((song().hook = h[0]), true))}
            >
              {h[1]}
            </button>
          {/each}
        </div>
      </div>
      <div class="lyhook">
        {#each hm.rows as r, i (i)}
          <div class="lyhrow">
            <span>{r.name}</span>
            <div>
              {#each r.lines as l, k (k)}
                <i
                  class={[l.has && 'has', l.want && 'want', l.blank && 'blank']}
                  title={l.has ? 'The title is in this line' : l.want ? 'The plan puts the title here' : ''}
                ></i>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      <p class="nbnote">
        {#if !hm.title}
          Give the song a title to see where it is sung.
        {:else}
          The title is sung <b>{hm.sung} {hm.sung === 1 ? 'time' : 'times'}</b>, counting repeats. A filled bar is a line with the title in
          it; an outlined one is where the plan wants it.
        {/if}
      </p>
      <h3 class="lyh">The story in one line each</h3>
      <ul class="lystory">
        {#each secs.filter(s => !s.rep) as s (s.id)}
          <li><b>{s.name}:</b> {s.job || '—'}</li>
        {/each}
      </ul>
    </section>
  </div>
{:else if step === 'draft'}
  <ShowBar />
  <div class="lywrap">
    <div class="lymain"><Sheet /></div>
    <Side />
  </div>
{:else}
  <Polish />
{/if}
<div class="lynav">
  {#if at > 0}<button class="chip" onclick={() => go(NB_STEPS[at - 1][0])}>Back: {NB_STEPS[at - 1][1]}</button>{/if}
  <span></span>
  {#if at < NB_STEPS.length - 1}<button class="btn" onclick={() => go(NB_STEPS[at + 1][0])}>Next: {NB_STEPS[at + 1][1]}</button>{/if}
</div>
