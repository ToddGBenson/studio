/* Studio — drawing: persistent fretboard & keyboard (dots animate between
   states), chord diagrams and mini keyboards for cards. */
(function () {
  'use strict';
  const D = {};
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  D.esc = esc;

  /* ---------------- Fretboard ---------------- */
  D.Neck = function (host, onNote) {
    this.host = host; this.sig = ''; this.cells = new Map();
    host.addEventListener('click', e => {
      const g = e.target.closest('.n'); if (g && onNote) onNote(+g.dataset.m, +g.dataset.s, +g.dataset.f);
    });
  };
  D.Neck.prototype.build = function (tun, N, lefty, bass) {
    const sig = tun.join(',') + '|' + N + '|' + lefty;
    if (sig === this.sig) return; this.sig = sig;
    const n = tun.length, W = 1200, L = 64, R = 1184, sp = bass ? 40 : 31, top = 26;
    const X = x => lefty ? W - x : x;
    const xf = f => f === 0 ? L : L + (R - L) * (1 - 2 ** (-f / 12)) / (1 - 2 ** (-N / 12));
    const cx = f => f === 0 ? L - 30 : (xf(f - 1) + xf(f)) / 2;
    const y = i => top + (n - 1 - i) * sp, yb = y(0), H = yb + 50;
    const r = bass ? 14.5 : 12.5;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="neck" role="img" aria-label="Fretboard, ${n} strings, ${N} frets">
<defs><linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--wood1)"/><stop offset="1" stop-color="var(--wood2)"/></linearGradient>
<linearGradient id="fretg" x1="0" x2="1"><stop offset="0" stop-color="#8d8a84"/><stop offset=".5" stop-color="#f1efe9"/><stop offset="1" stop-color="#9a978f"/></linearGradient></defs>
<rect x="${Math.min(X(L), X(R))}" y="${top - 15}" width="${R - L}" height="${(n - 1) * sp + 30}" rx="3" fill="url(#wood)"/>`;
    // grain
    for (let g = 0; g < 7; g++) { const gy = top - 10 + g * ((n - 1) * sp + 20) / 6; s += `<path d="M${X(L)} ${gy} C ${X(400)} ${gy + 5}, ${X(800)} ${gy - 5}, ${X(R)} ${gy + 2}" stroke="var(--grain)" stroke-width="1" fill="none"/>`; }
    const mid = (y(0) + y(n - 1)) / 2;
    [3, 5, 7, 9, 15, 17, 19, 21].forEach(f => { if (f <= N) s += `<circle cx="${X(cx(f))}" cy="${mid}" r="7" fill="var(--pearl)" opacity=".55"/>`; });
    [12, 24].forEach(f => { if (f <= N) { const d = (n - 1) * sp / 4; s += `<circle cx="${X(cx(f))}" cy="${mid - d}" r="7" fill="var(--pearl)" opacity=".55"/><circle cx="${X(cx(f))}" cy="${mid + d}" r="7" fill="var(--pearl)" opacity=".55"/>`; } });
    for (let f = 1; f <= N; f++) s += `<rect x="${X(xf(f)) - 1.7}" y="${top - 15}" width="3.4" height="${(n - 1) * sp + 30}" fill="url(#fretg)"/>`;
    s += `<rect x="${X(L) - (lefty ? 0 : 7)}" y="${top - 17}" width="7" height="${(n - 1) * sp + 34}" rx="1.5" fill="var(--bone)"/>`;
    for (let i = 0; i < n; i++) {
      const w = bass ? 2.2 + (n - 1 - i) * 0.55 : 0.9 + (n - 1 - i) * 0.42, wound = bass || i < 3;
      s += `<line x1="${X(L - 52)}" x2="${X(R)}" y1="${y(i)}" y2="${y(i)}" stroke="${wound ? 'var(--wound)' : 'var(--plain)'}" stroke-width="${w.toFixed(2)}"/>`;
    }
    for (let f = 1; f <= N; f++) {
      const mk = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f);
      s += `<text x="${X(cx(f))}" y="${yb + 40}" class="fno${mk ? ' mk' : ''}">${f}</text>`;
    }
    s += '<g class="ov" aria-hidden="true"></g>';   // shape overlays sit under the note dots
    for (let i = 0; i < n; i++) for (let f = 0; f <= N; f++) {
      s += `<g class="n off" data-s="${i}" data-f="${f}" data-m="${tun[i] + f}" transform="translate(${X(cx(f)).toFixed(1)} ${y(i)})"><g class="d"><circle r="${r}"/><text dy=".35em"></text></g></g>`;
    }
    s += '</svg>';
    this.host.innerHTML = s;
    this.cells.clear();
    this.host.querySelectorAll('.n').forEach(g => this.cells.set(g.dataset.s + ':' + g.dataset.f, g));
    this.ov = this.host.querySelector('g.ov'); this.ovSig = '';
    this.geo = { X, xf, cx, y, L, top, yb, n, r };
  };
  // map: 's:f' -> {st:'on'|'ghost', k:'k1'..'k7', lab}
  D.Neck.prototype.set = function (map, offLab) {
    this.cells.forEach((g, key) => {
      const d = map.get(key), t = g.querySelector('text');
      const cls = d ? 'n ' + d.st + ' ' + d.k + (d.hi ? ' hi' : '') + (d.now ? ' now' : '') + (d.ex ? ' ex' : '') : 'n off';
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      const lab = d ? d.lab : offLab(+g.dataset.m);
      if (t.textContent !== lab) t.textContent = lab;
    });
  };

  // overlays: [{band: [loFret, hiFret], label, cur}, {halo: [[s,f]...]}, {route: [[s,f]...]}]
  D.Neck.prototype.overlay = function (items) {
    const sig = JSON.stringify(items || []); if (!this.ov || sig === this.ovSig) return; this.ovSig = sig;
    const G = this.geo, P = ([s, f]) => [G.X(G.cx(f)), G.y(s)];
    let o = '';
    (items || []).forEach(it => {
      if (it.band) {
        const [lo, hi] = it.band, a = G.X(lo === 0 ? G.L - 52 : G.xf(lo - 1)), b = G.X(G.xf(hi)), x = Math.min(a, b), w = Math.abs(b - a);
        o += `<rect class="band${it.cur ? ' cur' : ''}" x="${x.toFixed(1)}" y="${G.top - 19}" width="${w.toFixed(1)}" height="${(G.yb - G.top + 38).toFixed(1)}" rx="10"/>`;
        if (it.label) o += `<text class="blab" x="${(x + w / 2).toFixed(1)}" y="${G.yb + 27}">${esc(it.label)}</text>`;
      }
      if (it.halo) it.halo.forEach(c => { const [x, y] = P(c); o += `<circle class="halo" cx="${x.toFixed(1)}" cy="${y}" r="${G.r + 7}"/>`; });
      if (it.route && it.route.length) {
        o += `<polyline class="route" points="${it.route.map(c => P(c).map(v => (+v).toFixed(1)).join(',')).join(' ')}"/>`;
        const [x, y] = P(it.route[0]); o += `<circle class="rstart" cx="${x.toFixed(1)}" cy="${y}" r="${G.r + 6}"/>`;
      }
    });
    this.ov.innerHTML = o;
  };

  /* ---------------- Keyboard ---------------- */
  const BLK = [1, 3, 6, 8, 10];
  D.Keys = function (host, onNote) {
    this.host = host; this.sig = ''; this.cells = new Map();
    host.addEventListener('click', e => { const g = e.target.closest('[data-m]'); if (g && onNote) onNote(+g.dataset.m); });
  };
  D.Keys.prototype.build = function (lo, hi) {
    const sig = lo + '-' + hi; if (sig === this.sig) return; this.sig = sig;
    const whites = []; for (let m = lo; m <= hi; m++) if (!BLK.includes(m % 12)) whites.push(m);
    const W = 1200, ww = W / whites.length, H = 210, bw = ww * 0.6, bh = 128;
    const wx = {}; whites.forEach((m, i) => wx[m] = i * ww);
    let s = `<svg viewBox="0 0 ${W} ${H + 4}" class="keys" role="img" aria-label="Keyboard">`, marks = '';
    whites.forEach(m => {
      s += `<rect class="wk" data-m="${m}" x="${wx[m] + 1}" y="0" width="${ww - 2}" height="${H}" rx="5"/>`;
      if (m % 12 === 0) s += `<text class="oct" x="${wx[m] + ww / 2}" y="${H - 10}">C${Math.floor(m / 12) - 1}</text>`;
      marks += `<g class="n off" data-m="${m}" transform="translate(${(wx[m] + ww / 2).toFixed(1)} ${H - 44})"><g class="d"><circle r="${Math.min(15, ww * 0.34)}"/><text dy=".35em"></text></g></g>`;
    });
    for (let m = lo; m <= hi; m++) if (BLK.includes(m % 12)) {
      const x = wx[m - 1] + ww - bw / 2;
      s += `<rect class="bk" data-m="${m}" x="${x}" y="0" width="${bw}" height="${bh}" rx="3"/>`;
      marks += `<g class="n off" data-m="${m}" transform="translate(${(x + bw / 2).toFixed(1)} ${bh - 26})"><g class="d"><circle r="${Math.min(13, bw * 0.42)}"/><text dy=".35em"></text></g></g>`;
    }
    s += marks + '</svg>';
    this.host.innerHTML = s;
    this.cells.clear(); this.keys = new Map();
    this.host.querySelectorAll('.n').forEach(g => this.cells.set(+g.dataset.m, g));
    this.host.querySelectorAll('rect[data-m]').forEach(r => this.keys.set(+r.dataset.m, r));
  };
  // map: midi -> {st,k,lab}
  D.Keys.prototype.set = function (map, offLab) {
    this.cells.forEach((g, m) => {
      const d = map.get(m), t = g.querySelector('text');
      const cls = d ? 'n ' + d.st + ' ' + d.k + (d.hi ? ' hi' : '') + (d.now ? ' now' : '') + (d.ex ? ' ex' : '') : 'n off';
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      const lab = d ? d.lab : offLab(m); if (t.textContent !== lab) t.textContent = lab;
      const r = this.keys.get(m), on = d && d.st === 'on';
      r.classList.toggle('lit', !!on);
    });
  };

  /* ---------------- Chord diagram (static SVG) ----------------
     v: voicing; labs: label per string; ks: colour class per string */
  D.diagram = (v, labs, ks, tun) => {
    const n = v.frets.length, gx = n > 5 ? 17 : 21, left = 26, top = 24, rh = 21;
    const fx = v.frets.filter(f => f > 0), mx = fx.length ? Math.max(...fx) : 0;
    const base = mx <= 5 ? 1 : Math.min(...fx), rows = Math.max(4, mx - base + 1);
    const W = left + (n - 1) * gx + 18, H = top + rows * rh + 22;
    const x = i => left + i * gx;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="dia" aria-hidden="true">`;
    s += base === 1 ? `<rect x="${x(0) - 1}" y="${top - 4}" width="${(n - 1) * gx + 2}" height="4" class="nut"/>` : `<text x="${left - 9}" y="${top + rh * 0.68}" class="bf">${base}</text>`;
    for (let r = 0; r <= rows; r++) s += `<line x1="${x(0)}" x2="${x(n - 1)}" y1="${top + r * rh}" y2="${top + r * rh}" class="fr"/>`;
    for (let i = 0; i < n; i++) s += `<line x1="${x(i)}" x2="${x(i)}" y1="${top}" y2="${top + rows * rh}" class="st"/>`;
    if (v.barre) {
      const by = top + (v.barre.fret - base + 0.5) * rh;
      s += `<rect x="${x(v.barre.from) - 8}" y="${by - 8}" width="${x(v.barre.to) - x(v.barre.from) + 16}" height="16" rx="8" class="barre"/>`;
    }
    v.frets.forEach((f, i) => {
      if (f < 0) s += `<text x="${x(i)}" y="${top - 9}" class="xo">×</text>`;
      else if (f === 0) s += `<circle cx="${x(i)}" cy="${top - 13}" r="4.6" class="open ${ks[i]}"/>`;
      else {
        const cy = top + (f - base + 0.5) * rh;
        s += `<g class="${ks[i]}"><circle cx="${x(i)}" cy="${cy}" r="8.2"/><text x="${x(i)}" y="${cy}" dy=".35em">${esc(labs[i])}</text></g>`;
      }
    });
    if (tun) tun.forEach((nm, i) => { s += `<text x="${x(i)}" y="${H - 4}" class="sn">${esc(nm)}</text>`; });
    return s + '</svg>';
  };

  /* ---------------- Mini keyboard (static) ---------------- */
  D.miniKeys = (notes) => { // notes: [{m,k}]
    const ms = notes.map(n => n.m), lo0 = Math.min(...ms), hi0 = Math.max(...ms);
    const lo = lo0 - (lo0 % 12), hi = Math.max(lo + 23, hi0 + (11 - hi0 % 12));
    const whites = []; for (let m = lo; m <= hi; m++) if (!BLK.includes(m % 12)) whites.push(m);
    const ww = 11, W = whites.length * ww, H = 50, wx = {};
    whites.forEach((m, i) => wx[m] = i * ww);
    const on = new Map(notes.map(n => [n.m, n.k]));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="mk" aria-hidden="true">`;
    whites.forEach(m => { s += `<rect x="${wx[m] + .5}" y="0" width="${ww - 1}" height="${H}" rx="1.5" class="w${on.has(m) ? ' on ' + on.get(m) : ''}"/>`; });
    for (let m = lo; m <= hi; m++) if (BLK.includes(m % 12)) s += `<rect x="${wx[m - 1] + ww - 3.5}" y="0" width="7" height="30" rx="1" class="b${on.has(m) ? ' on ' + on.get(m) : ''}"/>`;
    return s + '</svg>';
  };

  window.ST = window.ST || {};
  window.ST.D = D;
})();
