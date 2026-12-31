<!-- One line of a lyric: its syllable count and rhyme letter in the margin, and the line itself as a text box. The words
     are drawn a second time exactly under the box (which shows only the caret), so that stress marks, chords and the
     rhyme map's colours can sit on them. Enter makes a new line, Backspace at the start joins the line above, and a
     paste of several lines becomes several lines. Under the line the caret is in: its words, chords, versions and note. -->
<script lang="ts">
  import type { LineView } from '../../lyrics';
  import { wordAt } from '../../lyrics';
  import * as SG from '../../songs';
  import { ui, song, edit, setPref, prefs, chordChoices, openSide, toast } from './ui.svelte';
  let {
    si,
    li,
    l,
    counts = true,
    pattern = false
  }: { si: number; li: number; l: LineView; counts?: boolean; pattern?: boolean } = $props();
  let box: HTMLTextAreaElement | undefined = $state();
  let typed = $state('');
  let chord = $state('');
  const here = $derived(ui.sel !== null && ui.sel.id === l.id);

  /** Remember where the caret is; look: also show the word it is in in the Words tab. */
  function mark(look: boolean): void {
    if (!box) return;
    const a = box.selectionStart,
      z = box.selectionEnd,
      w = a === z ? wordAt(box.value, a) : null,
      from = w ? w.from : a,
      to = w ? w.to : z;
    ui.sel = { id: l.id, si, li, from, to, caret: a };
    if (look && to > from) {
      const word = box.value.slice(from, to).trim();
      if (word && word !== ui.word) {
        ui.word = word.slice(0, 40);
        ui.pick = '';
      }
    }
  }
  $effect(() => {
    const f = ui.focus;
    if (f && f.id === l.id && box) {
      box.focus();
      box.setSelectionRange(f.at, f.at);
      ui.focus = null;
      mark(false);
    }
  });
  /** The lines that can be typed in, in order: for the arrow keys. */
  const order = (): string[] => song().sections.flatMap(x => (x.rep ? [] : x.lines.map(y => y.id)));
  function key(e: KeyboardEvent): void {
    if (!box || e.isComposing) return;
    const a = box.selectionStart,
      z = box.selectionEnd,
      v = box.value;
    if (e.key === 'Enter') {
      e.preventDefault();
      const ok = edit(() => {
        if (a !== z) SG.setLine(song(), si, li, v.slice(0, a) + v.slice(z));
        return SG.splitLine(song(), si, li, a);
      });
      if (!ok) toast('This section has as many lines as it can hold');
    } else if (e.key === 'Backspace' && a === 0 && z === 0 && li > 0) {
      e.preventDefault();
      if (!edit(() => SG.joinLine(song(), si, li))) toast('The two lines together are too long for one');
    } else if (e.key === 'Delete' && a === v.length && z === a && li + 1 < song().sections[si].lines.length) {
      e.preventDefault();
      edit(() => (SG.joinLine(song(), si, li + 1) ? { id: l.id, at: a } : null));
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey) {
      // (inside a line that wraps, the arrows move between its rows as usual)
      const rows = Math.round(box.clientHeight / (parseFloat(getComputedStyle(box).lineHeight) || box.clientHeight));
      if (rows > 1 && !(e.key === 'ArrowUp' ? a === 0 : a === v.length)) return;
      const ids = order(),
        to = ids[ids.indexOf(l.id) + (e.key === 'ArrowUp' ? -1 : 1)];
      if (to) {
        e.preventDefault();
        ui.focus = { id: to, at: a };
      }
    }
  }
  function paste(e: ClipboardEvent): void {
    const t = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
    // (one line of text is left to the browser, with its own undo)
    if (!box || !/[\r\n]/.test(t)) return;
    e.preventDefault();
    const a = box.selectionStart,
      z = box.selectionEnd;
    if (!edit(() => SG.pasteText(song(), si, li, a, z, t))) toast('Nothing of that could be pasted here');
  }
  const spot = $derived(here && ui.sel ? SG.chordSpot(l.t, ui.sel.caret) : 0);
  const chordHere = $derived(l.chords.find(c => c.at === spot));
  function putChord(name: string): void {
    if (!edit(() => SG.setChord(song().sections[si].lines[li], spot, name))) {
      toast(name ? 'That is not a chord name, or the line has as many chords as it can hold' : 'No chord there');
      return;
    }
    chord = '';
    if (name && !prefs().show.includes('chords')) setPref(p => p.show.push('chords'));
  }
  const wordHere = $derived(here && ui.sel && ui.sel.to > ui.sel.from ? l.t.slice(ui.sel.from, ui.sel.to) : '');
</script>

<div class={['lyline', l.warn && 'warn', here && 'here']}>
  {#if counts}
    <div class="lymargin" title={l.warn || undefined}>
      <span class="lyn">{l.t.trim() ? (l.est ? '≈' : '') + l.syl : ''}</span><span class="lyl">{l.letter}</span>
    </div>
  {/if}
  <div class="lyrow">
    <div class="lybox">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <div class="lymir" aria-hidden="true">{@html l.html}</div>
      <textarea
        bind:this={box}
        rows="1"
        maxlength={SG.SONG_MAX.text}
        value={l.t}
        aria-label={`Line ${li + 1}`}
        autocomplete="off"
        autocapitalize="sentences"
        spellcheck="true"
        placeholder={li === 0 ? 'Write a line' : ''}
        oninput={() => box && edit(() => SG.setLine(song(), si, li, box!.value))}
        onkeydown={key}
        onkeyup={e => mark(/^(Arrow|Home|End)/.test(e.key))}
        onpaste={paste}
        onfocus={() => mark(false)}
        onclick={() => mark(true)}
        onselect={() => mark(true)}></textarea>
    </div>
    {#if pattern && l.t.trim()}<div class="lypat" aria-label="Stress pattern">{l.stress}</div>{/if}
    {#if counts && l.warn}<div class="lywarn">{l.warn}</div>{/if}
    {#if l.note && ui.noteOf !== l.id}
      <button class="lynote" onclick={() => (ui.noteOf = l.id)} title="Edit this line’s note">{l.note}</button>
    {/if}
    {#if l.alts.length && ui.alts !== l.id}
      <button class="lyaltn" onclick={() => (ui.alts = l.id)}>{l.alts.length} {l.alts.length === 1 ? 'version' : 'versions'} kept</button>
    {/if}
    {#if here}
      <div class="lytools">
        {#if wordHere}
          <button class="chip" onclick={() => openSide('words')}>Words for “{wordHere}”</button>
        {/if}
        <button
          class={ui.chordOf === l.id ? 'chip on' : 'chip'}
          aria-pressed={ui.chordOf === l.id}
          onclick={() => (ui.chordOf = ui.chordOf === l.id ? '' : l.id)}
        >
          Chord
        </button>
        <button
          class={ui.alts === l.id ? 'chip on' : 'chip'}
          aria-pressed={ui.alts === l.id}
          onclick={() => (ui.alts = ui.alts === l.id ? '' : l.id)}
        >
          Versions{l.alts.length ? ' ' + l.alts.length : ''}
        </button>
        <button
          class={ui.noteOf === l.id ? 'chip on' : 'chip'}
          aria-pressed={ui.noteOf === l.id}
          onclick={() => (ui.noteOf = ui.noteOf === l.id ? '' : l.id)}
        >
          Note
        </button>
        {#if ui.confirm === 'line:' + l.id}
          <span class="lyask">
            Remove this line{l.alts.length ? ' and its versions' : ''}?
            <button class="chip" onclick={() => ((ui.confirm = ''), edit(() => SG.removeLine(song(), si, li)))}>Remove</button>
            <button class="chip" onclick={() => (ui.confirm = '')}>Keep</button>
          </span>
        {:else}
          <button
            class="chip"
            title="Remove this line"
            onclick={() => (l.t.trim() || l.alts.length ? (ui.confirm = 'line:' + l.id) : edit(() => SG.removeLine(song(), si, li)))}
          >
            Remove line
          </button>
        {/if}
      </div>
    {/if}
    {#if ui.chordOf === l.id && here}
      <div class="lypanel">
        <small>
          A chord over {spot < l.t.length ? `“${l.t.slice(spot, spot + 12).split(/\s/)[0]}”` : 'the end of the line'}: put the caret in a
          word first.
        </small>
        <div class="nbwords">
          {#each chordChoices() as c (c)}
            <button class={chordHere && chordHere.c === c ? 'chip on' : 'chip'} onclick={() => putChord(c)}>{c}</button>
          {/each}
          <input
            type="text"
            class="lychin"
            maxlength={SG.SONG_MAX.chord}
            placeholder="or type one"
            aria-label="A chord name"
            bind:value={chord}
            onkeydown={e => e.key === 'Enter' && chord.trim() && putChord(chord)}
          />
          {#if chordHere}<button class="chip" onclick={() => putChord('')}>Take {chordHere.c} off</button>{/if}
        </div>
      </div>
    {/if}
    {#if ui.alts === l.id}
      <div class="lypanel">
        <small>Versions of this line. Nothing here is lost until you remove it.</small>
        {#each l.alts as a, ai (ai + a)}
          <div class="lyalt">
            <span>{a}</span>
            <button class="chip" onclick={() => edit(() => SG.useVersion(song(), si, li, ai))}>Use</button>
            <button class="nbx" aria-label="Remove this version" onclick={() => edit(() => SG.dropVersion(song(), si, li, ai))}>×</button>
          </div>
        {/each}
        <div class="lyalt">
          <input
            type="text"
            maxlength={SG.SONG_MAX.text}
            placeholder="Write another version, then press Enter"
            aria-label="Another version of this line"
            bind:value={typed}
            onkeydown={e => {
              if (e.key === 'Enter' && typed.trim()) {
                if (edit(() => SG.addVersion(song(), si, li, typed))) typed = '';
                else toast('That version is there already, or the line has as many as it can keep');
              }
            }}
          />
          <button
            class="chip"
            disabled={!l.t.trim() || l.alts.includes(l.t)}
            title="Keep the line as it stands, then rewrite it"
            onclick={() => edit(() => SG.keepVersion(song(), si, li)) || toast('The line has as many versions as it can keep')}
          >
            Keep the line as it is
          </button>
        </div>
      </div>
    {/if}
    {#if ui.noteOf === l.id}
      <div class="lypanel">
        <input
          type="text"
          maxlength={SG.SONG_MAX.note}
          placeholder="A note on this line"
          aria-label="A note on this line"
          value={l.note}
          oninput={e => edit(() => SG.setLineNote(song(), si, li, e.currentTarget.value))}
          onkeydown={e => e.key === 'Enter' && (ui.noteOf = '')}
        />
      </div>
    {/if}
  </div>
</div>
