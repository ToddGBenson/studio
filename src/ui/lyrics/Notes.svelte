<!-- The Notes tab: the song's notes pad, and the note of the section and of the line the writer is in. -->
<script lang="ts">
  import * as SG from '../../songs';
  import { song, edit, hereSection, selLine } from './ui.svelte';
  const si = $derived(hereSection());
  const name = $derived(SG.sectionNames(song())[si]);
  const line = $derived(selLine());
</script>

<div class="lyp">
  <label class="lylab" for="lynotes">Notes on this song</label>
  <textarea
    id="lynotes"
    class="lypad"
    rows="7"
    maxlength={SG.SONG_MAX.notes}
    placeholder="What the song is about, reminders, things to try"
    value={song().notes}
    oninput={e => edit(() => SG.setNotes(song(), e.currentTarget.value))}></textarea>
  <label class="lylab" for="lysecnote">Note on {name}</label>
  <textarea
    id="lysecnote"
    class="lypad"
    rows="3"
    maxlength={SG.SONG_MAX.note}
    placeholder={`A note on ${name}`}
    value={song().sections[si].note}
    oninput={e => edit(() => SG.setField(song(), si, 'note', e.currentTarget.value))}></textarea>
  {#if line}
    <label class="lylab" for="lylinenote">Note on line {line.li + 1}{line.t.trim() ? `: “${line.t.trim().slice(0, 40)}”` : ''}</label>
    <input
      id="lylinenote"
      type="text"
      maxlength={SG.SONG_MAX.note}
      placeholder="A note on this line"
      value={song().sections[line.si].lines[line.li].note}
      oninput={e => edit(() => SG.setLineNote(song(), line.si, line.li, e.currentTarget.value))}
    />
  {:else}
    <p class="nbnote">Put the caret in a line to write a note on that line.</p>
  {/if}
  <p class="nbnote">Notes are kept with the song and are the same in the Page, Board and Path views.</p>
</div>
