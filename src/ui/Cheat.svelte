<!-- A cheat sheet that folds open under a player's controls: what each part of the kit, or each note of a bass line, is for,
     and ten habits (the text is in jambook.ts). -->
<script lang="ts">
  import type { CheatProps } from './types';
  let p: CheatProps = $props();
</script>

<details class="cheat">
  <summary>{p.title}</summary>
  <div class="tw">
    <table>
      <thead>
        <tr>
          {#each p.head as h}<th scope="col">{h}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each p.rows as r (r[0])}
          <tr>
            <th scope="row">{r[0]}</th>
            <td>{r[1]}</td>
            <td>{r[2]}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <ol>
    {#each p.habits as h}<li>{h}</li>{/each}
  </ol>
  <p class="note">{p.foot} <a href="#jam" data-a="nav" data-v="jam">Open Jam</a></p>
</details>
