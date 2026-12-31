// The MIDI and zip code as it was in app.js before it moved to src/midi.ts. Kept only so the tests can compare.
  const PPQ = 480;
  const GM_DRUMS = { kick: 36, snare: 38, chh: 42, ohh: 46, ride: 51, tom1: 48, tom2: 41, clap: 39, rim: 37, congah: 62, congal: 64, bongo: 60, shaker: 70, cowbell: 56, clave: 75, tamb: 54 };
  const vlq = n => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
  const txt = s => [...new TextEncoder().encode(s)];
  // one track: events {t: ticks, o: order at the same tick (offs first), b: bytes}
  function midiTrack(evs, endT = 0) {
    const out = []; let last = 0;
    evs.slice().sort((a, b) => a.t - b.t || a.o - b.o).forEach(e => { out.push(...vlq(Math.max(0, e.t - last)), ...e.b); last = Math.max(last, e.t); });
    out.push(...vlq(Math.max(0, endT - last)), 0xff, 0x2f, 0);   // every track ends on the bar line, so clips loop cleanly
    return [0x4d, 0x54, 0x72, 0x6b, (out.length >>> 24) & 255, (out.length >>> 16) & 255, (out.length >>> 8) & 255, out.length & 255, ...out];
  }
  function midiFile(tracks, endT) {
    const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, PPQ >> 8, PPQ & 255];
    return new Uint8Array(head.concat(...tracks.map(t => midiTrack(t, endT))));
  }
  const meta = (t, type, bytes) => ({ t, o: -1, b: [0xff, type, ...vlq(bytes.length), ...bytes] });
  const note = (evs, ch, m, t0, t1, vel) => {
    if (m < 0 || m > 127 || t1 <= t0) return;
    evs.push({ t: t0, o: 1, b: [0x90 | ch, m, Math.max(1, Math.min(127, Math.round(vel)))] }, { t: t1, o: 0, b: [0x80 | ch, m, 0] });
  };
  // every part of the progression as it plays now: one pass, at the progression's tempo
  function progMidi() {
    const P = S.prog, g = S.groove, spb = g.steps === 12 ? 3 : 4, n = P.items.length, pv = progVoicings(), M = P.mix;
    const anySolo = BUSES.some(([b]) => M[b].s), on = b => !M[b].m && (!anySolo || M[b].s);
    buildPlan();
    const tk = beats => Math.round(beats * PPQ), bps = P.tempo / 60;
    const starts = []; let acc = 0; P.items.forEach(it => { starts.push(acc); acc += it.b; });
    const total = acc, end = tk(total);
    const conductor = [meta(0, 0x03, txt(P.from || 'Studio progression')), meta(0, 0x51, (u => [(u >> 16) & 255, (u >> 8) & 255, u & 255])(Math.round(60e6 / P.tempo))), meta(0, 0x58, [4, 2, 24, 8])];
    P.items.forEach((it, ci) => conductor.push(meta(tk(starts[ci]), 0x06, txt(T.chordName(chordRoot(it), it.q)))));
    const parts = [];
    const named = (name, ch, prog) => { const e = [meta(0, 0x03, txt(name))]; if (prog != null) e.push({ t: 0, o: -0.5, b: [0xc0 | ch, prog] }); return e; };
    // the chords themselves, held, as a reference track
    const chords = named('Chords', 3, 0);
    P.items.forEach((it, ci) => partChord('keys', ci, pv).forEach(m => note(chords, 3, m, tk(starts[ci]), tk(starts[ci] + it.b) - 1, 80)));
    parts.push(['chords', 'Chords', chords]);
    PARTS.forEach(([part, label], k) => {
      if (P.parts[part].role === 'off' || !on(part)) return;
      const ch = k, evs = named(label, ch, part === 'keys' ? 4 : 27);
      PLAN.forEach((pl, ci) => pl.notes.forEach(e => {
        if (e.part !== part) return;
        const strum = e.strum != null ? e.strum : part === 'guitar' ? (e.len < 0.5 ? 0.012 : 0.024) : 0;
        e.ms.slice().sort((a, b) => a - b).forEach((m, i) => { const at = starts[ci] + e.at + i * strum * bps; note(evs, ch, m, tk(at), Math.min(end, tk(starts[ci] + e.at + e.len * 0.96)), e.vel * 165); });
      }));
      parts.push([part, label, evs]);
    });
    if (P.bass !== 'off' && on('bass')) {
      const evs = named('Bass', 2, 33);
      PLAN.forEach((pl, ci) => pl.bass.forEach(e => note(evs, 2, e.m, tk(starts[ci] + e.at), tk(starts[ci] + e.at + e.len * 0.95), 100)));
      parts.push(['bass', 'Bass', evs]);
    }
    if (on('drums')) {
      const evs = named('Drums', 9, null), sw = g.swing || 0;
      for (let i = 0; i < total * spb; i++) {
        const at = i / spb + (spb === 4 && i % 2 === 1 ? sw * 0.66 / spb : 0), gi = i % g.steps;
        TRACKS.forEach(([id]) => { const v = g.tracks[id] && g.tracks[id][gi]; if (v && GM_DRUMS[id]) note(evs, 9, GM_DRUMS[id], tk(at), tk(at + 0.5 / spb), v === 2 ? 112 : 78); });
      }
      parts.push(['drums', 'Drums', evs]);
    }
    return { conductor, parts, end: tk(Math.ceil(total / 4) * 4) };
  }
  // a plain (stored, uncompressed) zip
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zipFiles(files) {
    const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const out = [], cen = []; let off = 0, cenLen = 0;
    files.forEach(f => {
      const nm = new TextEncoder().encode(f.name), c = crc32(f.data), L = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, c, 4], [18, L, 4], [22, L, 4], [26, nm.length, 2], [28, 0, 2]].forEach(([o, v, z]) => z === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      const ce = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, c, 4], [20, L, 4], [24, L, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, z]) => z === 4 ? ce.setUint32(o, v, true) : ce.setUint16(o, v, true));
      out.push(new Uint8Array(h.buffer), nm, f.data); cen.push(new Uint8Array(ce.buffer), nm);
      off += 30 + nm.length + L; cenLen += 46 + nm.length;
    });
    const e = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, cenLen, 4], [16, off, 4], [20, 0, 2]].forEach(([o, v, z]) => z === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true));
    return new Blob([...out, ...cen, new Uint8Array(e.buffer)]);
  }
