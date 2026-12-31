<!-- The Songwriter's Notebook, in the middle in place of the instrument: the song being worked on in one of its three views
     (lyrics/Lyrics.svelte). The three tools the Notebook started with are drawn here and shown under the Board's Tools:
     the rhyme bank, the meter check (its text box holds the whole lyric, a heading in square brackets over each section)
     and the title bank. -->
<script lang="ts">
  import type { NotebookProps } from './types';
  import Select from './Select.svelte';
  import Chips from './Chips.svelte';
  import Lyrics from './lyrics/Lyrics.svelte';
  let p: NotebookProps = $props();
</script>

{#snippet waiting()}
  {#if p.load === 'failed'}
    <p class="nbnote warn">The dictionary did not load. <button class="chip" data-a="nbload">Try again</button></p>
  {:else if p.load !== 'ready'}
    <p class="nbnote">Loading the dictionary…</p>
  {/if}
{/snippet}

{#snippet tools()}
  <div class="lyp lyoldtools">
    <div class="seg nbtools" role="group" aria-label="Tool"><Chips action="nbtool" items={p.tools} /></div>
    {#if p.tool === 'rhyme'}
      <div class="nbrow">
        <label class="fld nbword">
          Rhymes for
          <input
            id="nbword"
            type="text"
            maxlength="40"
            value={p.rhyme.word}
            data-a="nbword"
            placeholder="a word"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
        </label>
        {#if p.rhyme.say}<span class="nbsay">{p.rhyme.say}</span>{/if}
      </div>
      {@render waiting()}
      {#if p.load === 'ready'}
        {#if !p.rhyme.asked}
          <p class="nbnote">Type a word. Tap a rhyme to keep it with this song; tap it again to let it go.</p>
        {:else if p.rhyme.guess}
          <p class="nbnote warn">{p.rhyme.guess} Try the word it ends with, or a word that sounds like it.</p>
        {:else if p.rhyme.none}
          <p class="nbnote">Nothing in the dictionary rhymes with this one. It happens: put it inside the line, not at the end.</p>
        {:else if p.rhyme.noPerfect}
          <p class="nbnote warn">No perfect rhyme in the dictionary for this one. What follows is the nearest it has.</p>
        {/if}
        {#each p.rhyme.lists as l (l.title)}
          <section class="nblist">
            <h2>{l.title}</h2>
            <p class="nbnote">{l.note}</p>
            {#each l.groups as g (g.label)}
              <div class="nbgroup">
                <small>{g.label}</small>
                <div class="nbwords">
                  {#each g.words as w (w.w)}
                    <button class={w.kept ? 'chip on' : 'chip'} data-a="nbkeep" data-v={w.w} aria-pressed={w.kept}>{w.w}</button>
                  {/each}
                  {#if g.more}<span class="nbmore">and {g.more} more</span>{/if}
                </div>
              </div>
            {/each}
          </section>
        {/each}
      {/if}
      <section class="nblist">
        <h2>My rhymes for this song</h2>
        {#if p.rhyme.kept.length}
          <div class="nbwords">
            {#each p.rhyme.kept as w (w)}
              <span class="nbkept">
                <button class="chip" data-a="nblook" data-v={w} title="Look up its rhymes">{w}</button><button
                  class="nbx"
                  data-a="nbkeep"
                  data-v={w}
                  aria-label={'Remove ' + w}
                >
                  ×
                </button>
              </span>
            {/each}
          </div>
        {:else}
          <p class="nbnote">None kept yet.</p>
        {/if}
      </section>
    {:else if p.tool === 'meter'}
      <div class="nbmeter">
        <div class="nbpad">
          <label for="nbtext">The whole lyric: one line to a line, a heading in [square brackets] over each section</label>
          <textarea id="nbtext" data-a="nbtext" rows="12" maxlength="20000" spellcheck="true" value={p.meter.text}></textarea>
          <p class="nbnote">Saved in this browser as you type. Nothing is sent anywhere.</p>
        </div>
        <div class="nbscan">
          {@render waiting()}
          {#if p.load === 'ready'}
            {#if !p.meter.verses.length}
              <p class="nbnote">
                Write a few lines. Each gets its syllable count, a mark over every syllable ( / strong, · weak ), the meter it fits and the
                letter of its end rhyme. A line that differs from the rest of its verse is flagged.
              </p>
            {/if}
            {#each p.meter.verses as v, vi (vi)}
              <section class="nbverse">
                <h2>
                  {v.title}
                  <small>rhyme scheme {v.scheme}{v.name ? ' · ' + v.name : ''}</small>
                </h2>
                {#each v.lines as l, li (li)}
                  <div class={l.oddCount || l.oddStress ? 'nbline odd' : 'nbline'}>
                    <div class="nbl">
                      {#each l.words as w, wi (wi)}
                        <span class={w.known ? 'nbw' : 'nbw unk'} title={w.known ? undefined : 'Not in the dictionary: an estimate'}>
                          <i>{w.marks}</i>{w.text}
                        </span>{' '}
                      {/each}
                    </div>
                    <div class="nbinfo">
                      <b
                        class={l.oddCount ? 'nbn odd' : 'nbn'}
                        title={l.oddCount ? 'A different count from the rest of the verse' : undefined}
                      >
                        {l.est ? '≈' : ''}{l.syl}
                      </b>
                      <button class="nbletter" data-a="nblook" data-v={l.end} title={'Rhymes for “' + l.end + '”'}>{l.letter}</button>
                      <small>
                        {l.meter || 'no regular meter'}{l.oddCount ? ' · count differs' : ''}{l.oddStress ? ' · stress differs' : ''}
                      </small>
                    </div>
                  </div>
                {/each}
              </section>
            {/each}
            {#if p.meter.unknown.length}
              <p class="nbnote warn">
                Not in the dictionary, so counted by spelling (≈) and left out of the stress check: {p.meter.unknown.join(', ')}.
              </p>
            {/if}
            {#if p.meter.verses.length}
              <p class="nbnote">
                The marks follow the dictionary’s stress for words of two syllables or more; a one-syllable word takes the stress the line
                gives it. Sung, any syllable can be leaned on: read the marks as how the line speaks, not how it must be sung.
              </p>
            {/if}
          {/if}
        </div>
      </div>
    {:else}
      <div class="nbrow">
        <input
          id="nbtitle"
          type="text"
          maxlength="120"
          value={p.titles.typed}
          data-a="nbtitletyped"
          placeholder="A title"
          aria-label="A new title"
        />
        <button class="btn" data-a="nbtitleadd">Add</button>
      </div>
      {#if p.titles.list.length}
        <ul class="nbtitles">
          {#each p.titles.list as t (t.i)}
            <li>
              <button
                class={t.star ? 'nbstar on' : 'nbstar'}
                data-a="nbtitlestar"
                data-v={t.i}
                aria-pressed={t.star}
                aria-label={t.star ? 'Starred' : 'Star this title'}
              >
                {t.star ? '★' : '☆'}
              </button>
              <input type="text" class="nbt" maxlength="120" value={t.t} data-a="nbtitleedit" data-i={t.i} aria-label="Title" />
              <input
                type="text"
                class="nbtn"
                maxlength="300"
                value={t.note}
                data-a="nbtitlenote"
                data-i={t.i}
                placeholder="A note"
                aria-label="Note"
              />
              <button class="nbx" data-a="nbtitledel" data-v={t.i} aria-label={'Delete ' + t.t}>×</button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="nbnote">No titles yet. Type one, or tap a prompt below to keep it.</p>
      {/if}
      <section class="nblist">
        <h2>Prompts</h2>
        <div class="nbrow">
          <label class="fld">
            Shape <Select id="nbshape" action="nbshape" label="Title shape" value={p.titles.shape.value} options={p.titles.shape.options} />
          </label>
          <button class="chip" data-a="nbideas">More</button>
        </div>
        <p class="nbnote">
          {p.titles.shapeNote} These are put together from the Notebook’s own word lists: tap one to keep it, then make it yours.
        </p>
        <div class="nbwords">
          {#each p.titles.ideas as t (t)}
            <button class="chip" data-a="nbtitleadd" data-v={t}>{t}</button>
          {/each}
        </div>
      </section>
      <section class="nblist">
        <h2>From this song’s lyrics</h2>
        {#if p.titles.phrases.length}
          <p class="nbnote">Lines that come back, short lines, and the ends of lines: your own words.</p>
          <div class="nbwords">
            {#each p.titles.phrases as t (t)}
              <button class="chip" data-a="nbtitleadd" data-v={t}>{t}</button>
            {/each}
          </div>
        {:else}
          <p class="nbnote">Nothing yet: write a few lines first.</p>
        {/if}
      </section>
      <section class="nblist">
        <h2>From this song’s rhymes</h2>
        {#if p.titles.rhymes.length}
          <div class="nbwords">
            {#each p.titles.rhymes as t (t)}
              <button class="chip" data-a="nbtitleadd" data-v={t}>{t}</button>
            {/each}
          </div>
        {:else}
          <p class="nbnote">Nothing yet: keep some words in the Rhyme bank.</p>
        {/if}
      </section>
    {/if}
  </div>
{/snippet}

{#if p.active}
  <Lyrics {p} {tools} />
{/if}
