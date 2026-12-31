<!-- The fretboard. Give it a tuning, a fret count and a map of dots ("string:fret" → Dot); it draws the neck once
     and only restyles the dots that change, so they glide between shapes and light up during playback.
     Styling lives in css/style.css under .neck (the same class names the app has always used). -->
<script lang="ts">
  import type { Midi } from '../theory';
  import { neckGeo, dotClass, stringLook, INLAY_SINGLE, INLAY_DOUBLE, FRET_MARKED, type Dot, type OverlayItem } from './geometry';

  interface Props {
    /** open-string MIDI notes, lowest string first */
    tun: Midi[];
    frets: number;
    lefty?: boolean;
    /** wider string spacing and bigger dots */
    bass?: boolean;
    dots: Map<string, Dot>;
    /** the label an unlit cell carries (shown when hovered) */
    offLab: (m: Midi) => string;
    overlay?: OverlayItem[];
  }
  let { tun, frets, lefty = false, bass = false, dots, offLab, overlay = [] }: Props = $props();

  const G = $derived(neckGeo(tun.length, frets, lefty, bass));
  const fretNos = $derived(Array.from({ length: frets }, (_, i) => i + 1));
  const strings = $derived(tun.map((_, i) => i));
  const cells = $derived(tun.flatMap((m, s) => Array.from({ length: frets + 1 }, (_, f) => ({ s, f, m: m + f, key: s + ':' + f }))));
  const boardH = $derived((G.n - 1) * G.sp + 30);
  const grain = $derived(Array.from({ length: 7 }, (_, g) => G.top - 10 + (g * ((G.n - 1) * G.sp + 20)) / 6));
  const px = (_s: number, f: number) => G.X(G.cx(f));
  const bandBox = (lo: number, hi: number) => {
    const a = G.X(lo === 0 ? G.L - 52 : G.xf(lo - 1)),
      b = G.X(G.xf(hi));
    return { x: Math.min(a, b), w: Math.abs(b - a) };
  };
</script>

{#if tun.length}
  <svg viewBox="0 0 {G.W} {G.H}" class="neck" role="img" aria-label="Fretboard, {G.n} strings, {frets} frets">
    <defs>
      <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--wood1)" /><stop offset="1" stop-color="var(--wood2)" />
      </linearGradient>
      <linearGradient id="fretg" x1="0" x2="1">
        <stop offset="0" stop-color="#8d8a84" /><stop offset=".5" stop-color="#f1efe9" /><stop offset="1" stop-color="#9a978f" />
      </linearGradient>
    </defs>
    <rect x={Math.min(G.X(G.L), G.X(G.R))} y={G.top - 15} width={G.R - G.L} height={boardH} rx="3" fill="url(#wood)" />
    {#each grain as gy}
      <path
        d="M{G.X(G.L)} {gy} C {G.X(400)} {gy + 5}, {G.X(800)} {gy - 5}, {G.X(G.R)} {gy + 2}"
        stroke="var(--grain)"
        stroke-width="1"
        fill="none"
      />
    {/each}
    {#each INLAY_SINGLE as f}{#if f <= frets}<circle cx={G.X(G.cx(f))} cy={G.mid} r="7" fill="var(--pearl)" opacity=".55" />{/if}{/each}
    {#each INLAY_DOUBLE as f}{#if f <= frets}
        <circle cx={G.X(G.cx(f))} cy={G.mid - ((G.n - 1) * G.sp) / 4} r="7" fill="var(--pearl)" opacity=".55" />
        <circle cx={G.X(G.cx(f))} cy={G.mid + ((G.n - 1) * G.sp) / 4} r="7" fill="var(--pearl)" opacity=".55" />
      {/if}{/each}
    {#each fretNos as f}<rect x={G.X(G.xf(f)) - 1.7} y={G.top - 15} width="3.4" height={boardH} fill="url(#fretg)" />{/each}
    <rect x={G.X(G.L) - (lefty ? 0 : 7)} y={G.top - 17} width="7" height={boardH + 4} rx="1.5" fill="var(--bone)" />
    {#each strings as i}
      {@const look = stringLook(i, G.n, bass)}
      <line
        x1={G.X(G.L - 52)}
        x2={G.X(G.R)}
        y1={G.y(i)}
        y2={G.y(i)}
        stroke={look.wound ? 'var(--wound)' : 'var(--plain)'}
        stroke-width={look.w.toFixed(2)}
      />
    {/each}
    {#each fretNos as f}<text x={G.X(G.cx(f))} y={G.yb + 40} class={FRET_MARKED.includes(f) ? 'fno mk' : 'fno'}>{f}</text>{/each}

    <!-- shape overlays sit under the note dots -->
    <g class="ov" aria-hidden="true">
      {#each overlay as it}
        {#if it.band}
          {@const b = bandBox(it.band[0], it.band[1])}
          <rect
            class={it.cur ? 'band cur' : 'band'}
            x={b.x.toFixed(1)}
            y={G.top - 19}
            width={b.w.toFixed(1)}
            height={(G.yb - G.top + 38).toFixed(1)}
            rx="10"
          />
          {#if it.label}<text class="blab" x={(b.x + b.w / 2).toFixed(1)} y={G.yb + 27}>{it.label}</text>{/if}
        {/if}
        {#if it.halo}{#each it.halo as [s, f]}<circle class="halo" cx={px(s, f).toFixed(1)} cy={G.y(s)} r={G.r + 7} />{/each}{/if}
        {#if it.route && it.route.length}
          <polyline class="route" points={it.route.map(([s, f]) => px(s, f).toFixed(1) + ',' + G.y(s).toFixed(1)).join(' ')} />
          <circle class="rstart" cx={px(it.route[0][0], it.route[0][1]).toFixed(1)} cy={G.y(it.route[0][0])} r={G.r + 6} />
        {/if}
      {/each}
    </g>

    {#each cells as c (c.key)}
      {@const d = dots.get(c.key)}
      <g class={dotClass(d)} data-s={c.s} data-f={c.f} data-m={c.m} transform="translate({px(c.s, c.f).toFixed(1)} {G.y(c.s)})">
        <g class="d">
          {#if d?.ring}<circle class="nxr" r={G.r + 5.5} />{/if}
          {#if d?.sq}<rect x={-G.r} y={-G.r} width={2 * G.r} height={2 * G.r} rx="4.5" />{:else}<circle r={G.r} />{/if}
          <text dy=".35em">{d ? d.lab : offLab(c.m)}</text>
        </g>
      </g>
    {/each}
  </svg>
{/if}
