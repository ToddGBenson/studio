/* Studio — music theory engine: notes, intervals, chords, scales, tunings,
   guitar/bass voicing search, scale & arpeggio positions, harmony helpers. */
(function () {
  'use strict';
  const T = {};
  const LET = 'CDEFGAB', LPC = [0, 2, 4, 5, 7, 9, 11];

  // Root choices per pitch class (first = default spelling, second = enharmonic)
  T.ROOTS = [['C'], ['C#', 'Db'], ['D'], ['Eb', 'D#'], ['E'], ['F'], ['F#', 'Gb'], ['G'], ['Ab', 'G#'], ['A'], ['Bb', 'A#'], ['B']];
  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  T.pc = n => {
    const li = LET.indexOf(n[0]); let a = 0;
    for (const c of n.slice(1)) a += c === '#' ? 1 : c === 'b' ? -1 : 0;
    return ((LPC[li] + a) % 12 + 12) % 12;
  };
  T.isFlatName = n => /b/.test(n.slice(1)) || n === 'F';
  T.pcName = (pc, flat) => (flat ? FLAT : SHARP)[((pc % 12) + 12) % 12];
  T.midiName = (m, flat) => T.pcName(m % 12, flat) + (Math.floor(m / 12) - 1);
  T.noteMidi = s => { const m = s.match(/^([A-G][#b]?)(-?\d)$/); return T.pc(m[1]) + (+m[2] + 1) * 12; };
  T.pretty = n => n ? n[0] + n.slice(1).replace(/#/g, '♯').replace(/b/g, '♭') : '';
  T.prettyIv = iv => iv.replace(/b/g, '♭').replace(/#/g, '♯');

  // interval name -> [semitones, scale degree number]
  T.IV = {
    '1': [0, 1], 'b2': [1, 2], '2': [2, 2], '#2': [3, 2], 'b3': [3, 3], '3': [4, 3], '4': [5, 4], '#4': [6, 4],
    'b5': [6, 5], '5': [7, 5], '#5': [8, 5], 'b6': [8, 6], '6': [9, 6], 'bb7': [9, 7], 'b7': [10, 7], '7': [11, 7],
    'b9': [1, 9], '9': [2, 9], '#9': [3, 9], '11': [5, 11], '#11': [6, 11], 'b13': [8, 13], '13': [9, 13]
  };
  T.DEFAULT_IV = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
  T.semi = iv => T.IV[iv][0];
  T.deg = iv => T.IV[iv][1];
  T.kOf = iv => 'k' + (((T.IV[iv][1] - 1) % 7) + 1);   // colour family 1..7

  // Correct letter spelling of root + interval
  T.spell = (root, iv) => {
    const li0 = LET.indexOf(root[0]), [s, d] = T.IV[iv];
    const li = (li0 + d - 1) % 7, target = (T.pc(root) + s) % 12;
    let acc = ((target - LPC[li]) % 12 + 12) % 12; if (acc > 6) acc -= 12;
    return LET[li] + (acc > 0 ? '#'.repeat(acc) : '') + (acc < 0 ? 'b'.repeat(-acc) : '');
  };

  /* ---------------- Chords ---------------- */
  const CH = (id, sym, name, g, iv, opt) => ({ id, sym, name, g, iv, opt: opt || [] });
  T.CHORDS = [
    CH('maj', '', 'major', 'Triads', ['1', '3', '5']),
    CH('min', 'm', 'minor', 'Triads', ['1', 'b3', '5']),
    CH('dim', 'dim', 'diminished', 'Triads', ['1', 'b3', 'b5']),
    CH('aug', 'aug', 'augmented', 'Triads', ['1', '3', '#5']),
    CH('sus2', 'sus2', 'suspended 2nd', 'Triads', ['1', '2', '5']),
    CH('sus4', 'sus4', 'suspended 4th', 'Triads', ['1', '4', '5']),
    CH('5', '5', 'power chord', 'Triads', ['1', '5']),
    CH('6', '6', 'major sixth', 'Sixths & adds', ['1', '3', '5', '6'], ['5']),
    CH('m6', 'm6', 'minor sixth', 'Sixths & adds', ['1', 'b3', '5', '6'], ['5']),
    CH('add9', 'add9', 'added ninth', 'Sixths & adds', ['1', '3', '5', '9']),
    CH('madd9', 'm(add9)', 'minor added ninth', 'Sixths & adds', ['1', 'b3', '5', '9']),
    CH('69', '6/9', 'six-nine', 'Sixths & adds', ['1', '3', '5', '6', '9'], ['5']),
    CH('maj7', 'maj7', 'major seventh', 'Sevenths', ['1', '3', '5', '7'], ['5']),
    CH('7', '7', 'dominant seventh', 'Sevenths', ['1', '3', '5', 'b7'], ['5']),
    CH('m7', 'm7', 'minor seventh', 'Sevenths', ['1', 'b3', '5', 'b7'], ['5']),
    CH('m7b5', 'm7♭5', 'half-diminished', 'Sevenths', ['1', 'b3', 'b5', 'b7']),
    CH('dim7', 'dim7', 'diminished seventh', 'Sevenths', ['1', 'b3', 'b5', 'bb7']),
    CH('mmaj7', 'm(maj7)', 'minor-major seventh', 'Sevenths', ['1', 'b3', '5', '7'], ['5']),
    CH('7sus4', '7sus4', 'dominant 7 suspended 4th', 'Sevenths', ['1', '4', '5', 'b7'], ['5']),
    CH('aug7', '7♯5', 'augmented seventh', 'Sevenths', ['1', '3', '#5', 'b7']),
    CH('maj7s5', 'maj7♯5', 'augmented major seventh', 'Sevenths', ['1', '3', '#5', '7']),
    CH('9', '9', 'dominant ninth', 'Extended & altered', ['1', '3', '5', 'b7', '9'], ['5']),
    CH('maj9', 'maj9', 'major ninth', 'Extended & altered', ['1', '3', '5', '7', '9'], ['5']),
    CH('m9', 'm9', 'minor ninth', 'Extended & altered', ['1', 'b3', '5', 'b7', '9'], ['5']),
    CH('7b9', '7♭9', 'dominant flat nine', 'Extended & altered', ['1', '3', '5', 'b7', 'b9'], ['5']),
    CH('7s9', '7♯9', 'dominant sharp nine', 'Extended & altered', ['1', '3', '5', 'b7', '#9'], ['5']),
    CH('11', '11', 'dominant eleventh', 'Extended & altered', ['1', '3', '5', 'b7', '9', '11'], ['3', '5', '9']),
    CH('m11', 'm11', 'minor eleventh', 'Extended & altered', ['1', 'b3', '5', 'b7', '9', '11'], ['5', '9']),
    CH('maj7s11', 'maj7♯11', 'lydian major seventh', 'Extended & altered', ['1', '3', '5', '7', '#11'], ['5']),
    CH('13', '13', 'dominant thirteenth', 'Extended & altered', ['1', '3', '5', 'b7', '9', '13'], ['5', '9'])
  ];
  T.CH = {};
  for (const c of T.CHORDS) prepChord(c);
  function prepChord(c) {
    c.semis = c.iv.map(T.semi);
    c.req = c.iv.filter(i => !c.opt.includes(i)).map(T.semi);
    c.pcset = [...new Set(c.semis.map(s => s % 12))].sort((a, b) => a - b);
    T.CH[c.id] = c; return c;
  }
  T.prepChord = prepChord;
  T.chordName = (root, q) => T.pretty(root) + T.CH[q].sym;
  T.chordNotes = (root, q) => T.CH[q].iv.map(iv => ({ iv, n: T.spell(root, iv), k: T.kOf(iv) }));
  T.identify = semis => {
    const set = [...new Set(semis.map(s => ((s % 12) + 12) % 12))].sort((a, b) => a - b).join(',');
    return T.CHORDS.find(c => c.pcset.join(',') === set) || null;
  };
  T.isDom = q => { const p = T.CH[q].pcset; return p.includes(4) && p.includes(10); };
  T.isMinor = q => { const p = T.CH[q].pcset; return p.includes(3) && !p.includes(4); };

  /* ---------------- Scales ---------------- */
  const SC = (id, name, g, iv, extra) => Object.assign({ id, name, g, iv }, extra || {});
  T.SCALES = [
    SC('ionian', 'Major (Ionian)', 'Modes of the major scale', ['1', '2', '3', '4', '5', '6', '7'], { mode: 0 }),
    SC('dorian', 'Dorian', 'Modes of the major scale', ['1', '2', 'b3', '4', '5', '6', 'b7'], { mode: 1 }),
    SC('phrygian', 'Phrygian', 'Modes of the major scale', ['1', 'b2', 'b3', '4', '5', 'b6', 'b7'], { mode: 2 }),
    SC('lydian', 'Lydian', 'Modes of the major scale', ['1', '2', '3', '#4', '5', '6', '7'], { mode: 3 }),
    SC('mixolydian', 'Mixolydian', 'Modes of the major scale', ['1', '2', '3', '4', '5', '6', 'b7'], { mode: 4 }),
    SC('aeolian', 'Natural minor (Aeolian)', 'Modes of the major scale', ['1', '2', 'b3', '4', '5', 'b6', 'b7'], { mode: 5 }),
    SC('locrian', 'Locrian', 'Modes of the major scale', ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7'], { mode: 6 }),
    SC('majpent', 'Major pentatonic', 'Pentatonic & blues', ['1', '2', '3', '5', '6']),
    SC('minpent', 'Minor pentatonic', 'Pentatonic & blues', ['1', 'b3', '4', '5', 'b7']),
    SC('blues', 'Blues (minor)', 'Pentatonic & blues', ['1', 'b3', '4', 'b5', '5', 'b7'], { parent: 'minpent' }),
    SC('majblues', 'Major blues', 'Pentatonic & blues', ['1', '2', 'b3', '3', '5', '6'], { parent: 'majpent' }),
    SC('harmmin', 'Harmonic minor', 'Minor family', ['1', '2', 'b3', '4', '5', 'b6', '7']),
    SC('melmin', 'Melodic minor (jazz)', 'Minor family', ['1', '2', 'b3', '4', '5', '6', '7']),
    SC('phrygdom', 'Phrygian dominant', 'Minor family', ['1', 'b2', '3', '4', '5', 'b6', 'b7']),
    SC('lyddom', 'Lydian dominant', 'Minor family', ['1', '2', '3', '#4', '5', '6', 'b7']),
    SC('altered', 'Altered (super-Locrian)', 'Minor family', ['1', 'b2', '#2', '3', 'b5', '#5', 'b7']),
    SC('hungmin', 'Hungarian minor', 'Exotic & symmetric', ['1', '2', 'b3', '#4', '5', 'b6', '7']),
    SC('dblharm', 'Double harmonic', 'Exotic & symmetric', ['1', 'b2', '3', '4', '5', 'b6', '7']),
    SC('hirajoshi', 'Hirajoshi', 'Exotic & symmetric', ['1', '2', 'b3', '5', 'b6']),
    SC('wholetone', 'Whole tone', 'Exotic & symmetric', ['1', '2', '3', '#4', '#5', 'b7']),
    SC('dimhw', 'Diminished (half–whole)', 'Exotic & symmetric', ['1', 'b2', '#2', '3', '#4', '5', '6', 'b7']),
    SC('dimwh', 'Diminished (whole–half)', 'Exotic & symmetric', ['1', '2', 'b3', '4', 'b5', '#5', '6', '7']),
    SC('bebopdom', 'Bebop dominant', 'Exotic & symmetric', ['1', '2', '3', '4', '5', '6', 'b7', '7'])
  ];
  T.SC = {};
  for (const s of T.SCALES) { s.semis = s.iv.map(T.semi); T.SC[s.id] = s; }
  T.MODES = T.SCALES.filter(s => s.mode !== undefined);
  T.ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];

  // Relationship text for modes, e.g. "2nd mode of C major"
  T.modeParent = (root, sid) => {
    const s = T.SC[sid]; if (s.mode === undefined || s.mode === 0) return null;
    const off = T.SC.ionian.iv[s.mode];       // degree of the major scale this mode starts on
    const pr = ((T.pc(root) - T.semi(off)) % 12 + 12) % 12;
    const parent = T.ROOTS[pr][0];
    return { parent, text: `${T.ORD[s.mode + 1]} mode of ${T.pretty(parent)} major` };
  };

  T.diatonic = (sid, sev) => {
    const sc = T.SC[sid]; if (sc.iv.length !== 7) return [];
    const s = sc.semis;
    return s.map((r, i) => {
      const tones = [0, 2, 4].concat(sev ? [6] : []).map(k => ((s[(i + k) % 7] - r) % 12 + 12) % 12);
      let ch = T.identify(tones);
      if (!ch && sev) ch = T.identify(tones.slice(0, 3));
      return { semi: r, iv: sc.iv[i], q: ch ? ch.id : 'maj' };
    });
  };

  T.fitScales = (q) => {
    const p = T.CH[q].pcset;
    return T.SCALES.filter(s => { const ss = new Set(s.semis); return p.every(x => ss.has(x)); });
  };

  /* ---------------- Roman numerals ---------------- */
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  T.numeral = (iv, q) => {
    const d = (T.deg(iv) - 1) % 7, acc = T.prettyIv(iv.replace(/\d+/g, ''));
    const c = T.CH[q], min = T.isMinor(q) || q === 'dim' || q === 'm7b5' || q === 'dim7';
    let r = ROM[d]; if (min) r = r.toLowerCase();
    const suf = { maj: '', min: '', dim: '°', m7b5: 'ø7', dim7: '°7', aug: '+', aug7: '+7' }[q];
    let s = suf !== undefined ? suf : (min && c.sym.startsWith('m') ? c.sym.slice(1) : c.sym);
    return acc + r + s;
  };

  /* ---------------- Tunings ---------------- */
  const TU = (id, name, notes) => ({ id, name, notes, midi: notes.map(T.noteMidi) });
  T.TUNINGS = {
    guitar: [
      TU('std', 'Standard', ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']),
      TU('dropd', 'Drop D', ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']),
      TU('opene', 'Open E', ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4']),
      TU('openg', 'Open G', ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']),
      TU('dadgad', 'DADGAD', ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']),
      TU('opend', 'Open D', ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4']),
      TU('halfdown', 'Half step down', ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4']),
      TU('dropc', 'Drop C', ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'])
    ],
    bass: [
      TU('std4', 'Standard 4-string', ['E1', 'A1', 'D2', 'G2']),
      TU('dropd4', 'Drop D', ['D1', 'A1', 'D2', 'G2']),
      TU('std5', '5-string (low B)', ['B0', 'E1', 'A1', 'D2', 'G2']),
      TU('std6', '6-string', ['B0', 'E1', 'A1', 'D2', 'G2', 'C3']),
      TU('half4', 'Half step down', ['Eb1', 'Ab1', 'Db2', 'Gb2'])
    ]
  };

  /* ---------------- Fingering ---------------- */
  T.finger = fr => {
    const n = fr.length, fingers = fr.map(f => f < 0 ? null : f === 0 ? 0 : null);
    const fretted = []; fr.forEach((f, i) => { if (f > 0) fretted.push({ f, i }); });
    if (!fretted.length) return { fingers, barre: null };
    const min = Math.min(...fretted.map(x => x.f));
    const atMin = fretted.filter(x => x.f === min);
    let barre = null, next = 1;
    if (atMin.length >= 2) {
      const a = atMin[0].i, b = atMin[atMin.length - 1].i; let ok = true;
      for (let i = a; i <= b; i++) if (fr[i] < min) ok = false;
      if (ok) { barre = { fret: min, from: a, to: b }; atMin.forEach(x => fingers[x.i] = 1); next = 2; }
    }
    const rest = fretted.filter(x => fingers[x.i] == null).sort((p, q) => p.f - q.f || p.i - q.i);
    for (const x of rest) {
      const fg = Math.max(next, barre ? Math.min(4, x.f - min + 1) : 1);
      if (fg > 4) return null;
      fingers[x.i] = fg; next = fg + 1;
    }
    return { fingers, barre };
  };

  /* ---------------- Voicing search (guitar & bass) ----------------
     o: {span, maxFret, open, inv, min, gaps, mask} */
  T.voicings = (tun, rootPc, q, o) => {
    const ch = T.CH[q], n = tun.length, span = o.span || 3, maxF = o.maxFret || 15;
    const pset = new Set(ch.semis.map(s => (rootPc + s) % 12)), req = ch.req.map(s => (rootPc + s) % 12);
    const seen = new Set(), out = [];
    const test = fr => {
      const k = fr.join(','); if (seen.has(k)) return; seen.add(k);
      const played = []; fr.forEach((f, i) => { if (f >= 0) played.push(i); });
      if (played.length < o.min) return;
      if (o.mask) { for (let i = 0; i < n; i++) if (o.mask[i] !== (fr[i] >= 0)) return; }
      const first = played[0], last = played[played.length - 1];
      let gaps = 0; for (let i = first; i <= last; i++) if (fr[i] < 0) gaps++;
      if (gaps > (o.gaps == null ? 1 : o.gaps)) return;
      const have = new Set(played.map(i => (tun[i] + fr[i]) % 12));
      for (const r of req) if (!have.has(r)) return;
      const bass = (tun[first] + fr[first]) % 12;
      if (!o.inv && bass !== rootPc) return;
      const fx = played.filter(i => fr[i] > 0).map(i => fr[i]);
      const minF = fx.length ? Math.min(...fx) : 0, maxFr = fx.length ? Math.max(...fx) : 0;
      if (maxFr - minF > span) return;
      const fg = T.finger(fr); if (!fg) return;
      const hasOpen = played.some(i => fr[i] === 0);
      out.push({ frets: fr, fingers: fg.fingers, barre: fg.barre, played, gaps, bass, minF, maxF: maxFr,
        pos: hasOpen && maxFr <= 4 ? 0 : minF, open: hasOpen, midi: played.map(i => tun[i] + fr[i]) });
    };
    for (let s = 0; s + span <= maxF; s++) {
      const opts = tun.map(m => {
        const a = [-1];
        if (o.open && pset.has(m % 12)) a.push(0);
        for (let f = Math.max(1, s); f <= s + span; f++) if (pset.has((m + f) % 12)) a.push(f);
        return a;
      });
      const cur = new Array(n);
      const dfs = i => { if (i === n) { test(cur.slice()); return; } for (const f of opts[i]) { cur[i] = f; dfs(i + 1); } };
      dfs(0);
    }
    // drop voicings that are just a fuller voicing with strings removed
    let res = out;
    if (!o.mask) {
      out.sort((a, b) => b.played.length - a.played.length);
      res = [];
      for (const v of out) {
        const sub = res.some(u => u.played.length > v.played.length && v.played.every(i => u.frets[i] === v.frets[i]));
        if (!sub) res.push(v);
      }
    }
    res.sort((a, b) => a.pos - b.pos || b.played.length - a.played.length || a.gaps - b.gaps || a.maxF - b.maxF);
    return res.slice(0, 96);
  };

  /* ---------------- Keyboard voicings ---------------- */
  T.keyVoicings = (rootPc, q) => {
    const ch = T.CH[q];
    const tones = ch.iv.map(iv => ({ iv, s: T.semi(iv) % 12 })).sort((a, b) => a.s - b.s);
    let base = 60 + rootPc; if (base > 66) base -= 12;
    const close = tones.map(t => ({ iv: t.iv, m: base + t.s }));
    const out = [];
    const names = ['Root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion'];
    for (let k = 0; k < Math.min(tones.length, 5); k++) {
      const v = close.map((t, i) => ({ iv: t.iv, m: t.m + (i < k ? 12 : 0) })).sort((a, b) => a.m - b.m);
      while (v[0].m > 67) v.forEach(t => t.m -= 12);
      out.push({ id: 'inv' + k, name: names[k], notes: v });
    }
    if (tones.length === 4) {
      const v = close.map(t => ({ ...t })); v[2].m -= 12;
      out.push({ id: 'drop2', name: 'Drop 2', notes: v.sort((a, b) => a.m - b.m) });
    }
    const lh = { iv: '1', m: 36 + rootPc };
    out.push({ id: 'lh', name: 'Left-hand root + right hand', notes: [lh].concat(close.filter(t => t.iv !== '1' || tones.length < 3)) });
    const third = ch.iv.find(i => /^b?3$|^[24]$/.test(i)), sev = ch.iv.find(i => /7$|^6$/.test(i));
    if (third && sev) {
      out.push({ id: 'shell', name: 'Shell (root · 3rd · 7th)', notes: [lh, { iv: third, m: 48 + rootPc + T.semi(third) }, { iv: sev, m: 48 + rootPc + T.semi(sev) }].sort((a, b) => a.m - b.m) });
    }
    return out;
  };

  /* ---------------- Scale positions ---------------- */
  // n-notes-per-string positions; Pos 1 starts on the root on the lowest string.
  T.nps = (tun, rootPc, semis, k) => {
    const pset = new Set(semis.map(s => (rootPc + s) % 12));
    const next = m => { do { m++; } while (!pset.has(((m % 12) + 12) % 12)); return m; };
    return semis.map(s => {
      const st = (((rootPc + s) - tun[0]) % 12 + 12) % 12;
      let m = tun[0] + st; const cells = [];
      for (let i = 0; i < tun.length; i++) {
        let c = 0, guard = 0;
        while (c < k && guard++ < 24) { const f = m - tun[i]; if (f >= 0) { cells.push([i, f]); c++; } m = next(m); }
      }
      return cells;
    });
  };
  T.scalePositions = (tun, rootPc, sid) => {
    const sc = T.SC[sid];
    if (sc.parent) {
      const par = T.SC[sc.parent], base = T.nps(tun, rootPc, par.semis, 2);
      const extra = sc.semis.filter(x => !par.semis.includes(x)).map(x => (rootPc + x) % 12);
      return base.map(cells => {
        const fr = cells.map(c => c[1]), lo = Math.min(...fr), hi = Math.max(...fr), add = [];
        tun.forEach((m, i) => { for (let f = lo; f <= hi; f++) if (extra.includes((m + f) % 12)) add.push([i, f]); });
        return cells.concat(add);
      });
    }
    return T.nps(tun, rootPc, sc.semis, sc.iv.length >= 6 ? 3 : 2);
  };
  // CAGED: the five open-chord forms moved up the neck (standard tuning). Each scale shape is the four-fret box
  // around one form, one finger per fret; a note that falls between two strings is reached with a stretch.
  const CAGED_MAJ = [['C', 0, [-1, 3, 2, 0, 1, 0]], ['A', 9, [-1, 0, 2, 2, 2, 0]], ['G', 7, [3, 2, 0, 0, 0, 3]], ['E', 4, [0, 2, 2, 1, 0, 0]], ['D', 2, [-1, -1, 0, 2, 3, 2]]];
  const CAGED_MIN = [['C', 0, [-1, 3, 1, 0, 1, -1]], ['A', 9, [-1, 0, 2, 2, 1, 0]], ['G', 7, [3, 1, 0, 0, 3, 3]], ['E', 4, [0, 2, 2, 0, 0, 0]], ['D', 2, [-1, -1, 0, 2, 3, 1]]];
  T.cagedPositions = (tun, rootPc, semis, minor, N) => {
    const pset = new Set(semis.map(s => (rootPc + s) % 12)), out = [], seen = new Set();
    (minor ? CAGED_MIN : CAGED_MAJ).forEach(([name, pc, frets]) => {
      const d0 = ((rootPc - pc) % 12 + 12) % 12;
      [d0, d0 + 12].forEach(d => {
        const chord = frets.map((f, s) => f < 0 ? null : [s, f + d]).filter(Boolean), fr = chord.map(c => c[1]);
        const hi = Math.max(...fr), lo = Math.max(0, Math.min(Math.min(...fr), hi - 3));
        if (hi > N) return;
        const cells = [];
        tun.forEach((m, s) => { for (let f = lo; f <= hi; f++) if (pset.has((m + f) % 12)) cells.push([s, f]); });
        for (let s = 0; s + 1 < tun.length; s++) for (let p = tun[s] + hi + 1; p < tun[s + 1] + lo; p++) if (pset.has(p % 12) && p - tun[s] <= N) cells.push([s, p - tun[s]]);
        const key = cells.map(c => c.join(':')).sort().join(','); if (seen.has(key)) return; seen.add(key);
        out.push({ name: name + ' shape', short: name, cells, chord: chord.filter(([s, f]) => pset.has((tun[s] + f) % 12)), lo, hi: Math.max(...cells.map(c => c[1])) });
      });
    });
    return out.sort((a, b) => a.lo - b.lo);
  };
  // Segovia-style scales: two or three octaves from a root on the 6th or 5th string, climbing the neck with shifts,
  // notes shared out over the strings (4-4-4-4-3-3 for three octaves of a seven-note scale).
  T.segoviaPositions = (tun, rootPc, semis, N) => {
    const ss = [...new Set(semis.map(x => x % 12))].sort((a, b) => a - b), out = [];
    [3, 2].forEach(oct => [0, 1].forEach(s0 => {
      for (let f0 = 0; f0 <= N; f0++) {
        if ((tun[s0] + f0) % 12 !== rootPc) continue;
        const start = tun[s0] + f0, notes = [];
        for (let o = 0; o < oct; o++) ss.forEach(x => notes.push(start + 12 * o + x));
        notes.push(start + 12 * oct);
        const ns = tun.length - s0, base = Math.floor(notes.length / ns), extra = notes.length - base * ns;
        if (base < 2) continue;
        const cells = []; let idx = 0, ok = true;
        for (let j = 0; j < ns && ok; j++) {
          const s = s0 + j, cnt = base + (j < extra ? 1 : 0), fr = [];
          for (let c = 0; c < cnt; c++) { const f = notes[idx++] - tun[s]; if (f < 0 || f > N) ok = false; fr.push(f); cells.push([s, f]); }
          if (Math.max(...fr) - Math.min(...fr) > 6) ok = false;
        }
        if (!ok) continue;
        const fr = cells.map(c => c[1]);
        out.push({ name: `${oct} octaves from the ${s0 === 0 ? '6th' : '5th'} string`, short: oct + ' oct', cells, route: cells.slice(), lo: Math.min(...fr), hi: Math.max(...fr), oct });
      }
    }));
    return out.sort((a, b) => b.oct - a.oct || a.lo - b.lo);
  };
  // Left-hand fingers (1 index … 4 pinky, 0 open) for the notes of one scale or arpeggio position.
  // box: one finger per fret from a hand position chosen to cover the most notes, stretching with 1 or 4 for a note just outside;
  // shift (Segovia): each string from its own lowest note, sliding the hand up when a string spans more than four frets.
  T.fingerCells = (cells, mode = 'box') => {
    const out = new Map(), fr = cells.map(c => c[1]).filter(f => f > 0);
    if (!fr.length) { cells.forEach(([s, f]) => out.set(s + ':' + f, 0)); return out; }
    const lo = Math.min(...fr), cost = p => fr.reduce((a, f) => a + (f < p ? (p - f) * 2 : f > p + 3 ? f - p - 3 : 0), 0);
    let P = lo; for (let p = lo + 1; p <= lo + 2; p++) if (cost(p) < cost(P)) P = p;
    const strings = new Map(); cells.forEach(([s, f]) => { if (!strings.has(s)) strings.set(s, []); strings.get(s).push(f); });
    strings.forEach((fs, s) => {
      fs = [...new Set(fs)].sort((a, b) => a - b);
      fs.filter(f => f === 0).forEach(() => out.set(s + ':0', 0));
      const n = fs.filter(f => f > 0); if (!n.length) return;
      const a = n[0], b = n[n.length - 1], span = b - a, set = (f, k) => out.set(s + ':' + f, k);
      if (span <= 3) {
        const h = mode === 'shift' ? a : P;
        let k = n.map(f => f - h + 1); const mn = Math.min(...k), mx = Math.max(...k);
        if (mn < 1) k = k.map(x => x + 1 - mn); else if (mx > 4) k = k.map(x => x - (mx - 4));
        n.forEach((f, i) => set(f, Math.max(1, Math.min(4, k[i]))));
      } else if (span === 4 && n.length <= 4) {   // a stretch: index and pinky on the outside notes
        const mid = n.slice(1, -1);
        set(a, 1); set(b, 4);
        if (mid.length === 1) set(mid[0], mid[0] - a <= 1 ? 2 : b - mid[0] <= 1 ? 3 : 2);
        else mid.forEach((f, i) => set(f, i + 2));
      } else {   // shifting along the string
        let h = a, prev = null;
        n.forEach(f => {
          let k = f - h + 1;
          if (k > 4) { k = prev != null && f - prev <= 1 ? 2 : 1; h = f - k + 1; }
          set(f, k); prev = f;
        });
      }
    });
    return out;
  };
  // fret-window positions anchored on each chord/scale tone of the lowest string
  T.windows = (tun, rootPc, semis, w) => {
    const pset = new Set(semis.map(s => (rootPc + s) % 12));
    return semis.map(s => {
      const f = (((rootPc + s) - tun[0]) % 12 + 12) % 12;
      const lo = Math.max(0, f - 1), hi = f + w - 1, cells = [];
      tun.forEach((m, i) => { for (let x = lo; x <= hi; x++) if (pset.has((m + x) % 12)) cells.push([i, x]); });
      return cells;
    });
  };

  window.ST = window.ST || {};
  window.ST.T = T;
})();
