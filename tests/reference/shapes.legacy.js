// Scale and arpeggio note selection and saved shapes as they were in app.js before they moved to src/shapes.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, T, tuning, rootPc, leadSeq, SYSTEMS, RUN_PATS, SHAPES, store, toast, $, A, render, runKind, NOW, stopAll, go, Date, Math.
  let shapeName = '', builder = null;
  const CHAR = { dorian: ['6'], phrygian: ['b2'], lydian: ['#4'], mixolydian: ['b7'], aeolian: ['b6'], locrian: ['b5'], harmmin: ['7'], melmin: ['6', '7'], phrygdom: ['3', 'b2'], lyddom: ['#4', 'b7'], blues: ['b5'], majblues: ['b3'], altered: ['#2', 'b5'] };

  // fingering systems for scale positions (guitar): the stock 3-notes-per-string / pentatonic boxes, CAGED, Segovia
  const scaleSys = () => S.inst !== 'guitar' ? 'nps' : S.ssys === 'caged' && tuning().id !== 'std' ? 'nps' : S.ssys || 'nps';
  const posCache = new Map();
  function scalePosList() {
    const sc = T.SC[S.scale], t = tuning(), r = rootPc(), sys = scaleSys(), key = [sys, S.inst, t.id, r, S.scale, S.frets].join('|');
    if (posCache.has(key)) return posCache.get(key);
    const minor = sc.semis.includes(3) && !sc.semis.includes(4);
    const pl = sys === 'caged' ? T.cagedPositions(t.midi, r, sc.semis, minor, S.frets)
      : sys === 'segovia' ? T.segoviaPositions(t.midi, r, sc.semis, S.frets)
      : T.scalePositions(t.midi, r, S.scale).map(cells => ({ cells }));
    if (posCache.size > 200) posCache.clear();
    posCache.set(key, pl); return pl;
  }
  // what to draw over the neck for the chosen system: CAGED boxes (and the chord form inside one), or a Segovia fingering's path
  function scaleOverlay(p) {
    const sys = scaleSys(); if (!S.sov || sys === 'nps' || S.spos === 'range') return [];
    if (p.all) return sys === 'caged' ? p.pl.map(x => ({ band: [x.lo, x.hi], label: x.short })) : [];
    const c = p.cur; if (!c) return [];
    return sys === 'caged' ? [{ band: [c.lo, c.hi], label: c.name, cur: true }, { halo: c.chord }] : [{ route: c.route, label: c.name, band: [c.lo, c.hi], cur: true }];
  }
  function scaleCells() {
    const sc = T.SC[S.scale], t = tuning(), r = rootPc(), pcs = new Set(sc.semis.map(x => (x + r) % 12));
    const all = () => { const c = []; t.midi.forEach((m, s) => { for (let f = 0; f <= S.frets; f++) if (pcs.has((m + f) % 12)) c.push([s, f]); }); return c; };
    if (S.spos === 'range') {
      const lo = +S.rstart, hi = lo + +S.rwidth - 1, c = [];
      t.midi.forEach((m, s) => { for (let f = lo; f <= hi; f++) if (pcs.has((m + f) % 12)) c.push([s, f]); if (lo <= 1 && pcs.has(m % 12)) c.push([s, 0]); });
      return { cells: c, all: false };
    }
    const pl = scalePosList(), ps = pl.map(p => p.cells);
    const i = +S.spos;
    if (S.spos === 'all' || !ps[i]) return { cells: all(), all: true, ps, pl };
    return { cells: ps[i], all: false, ps, pl, cur: pl[i] };
  }
  function arpCells() {
    const ch = T.CH[S.arp] || T.CH.m7, t = tuning(), r = rootPc(), pcs = new Set(ch.pcset.map(x => (x + r) % 12));
    const semis = [...new Set(ch.semis.map(s => s % 12))].sort((a, b) => a - b);
    const ws = T.windows(t.midi, r, semis, +S.aw), i = +S.apos;
    if (S.apos === 'all' || !ws[i]) {
      const c = []; t.midi.forEach((m, s) => { for (let f = 0; f <= S.frets; f++) if (pcs.has((m + f) % 12)) c.push([s, f]); });
      return { cells: c, all: true, ws, label: 'whole neck' };
    }
    const fr = ws[i].map(c => c[1]);
    return { cells: ws[i], all: false, ws, label: `position ${i + 1} · frets ${Math.min(...fr)}–${Math.max(...fr)}` };
  }
  // your choices are kept per scale or arpeggio, root, instrument, tuning and position
  function selSig(kind) {
    const where = S.inst === 'keys' ? 'keys' : [S.inst, tuning().id, S.frets, kind === 'scale' ? (S.spos === 'range' ? 'r' + S.rstart + '-' + S.rwidth : (scaleSys() === 'nps' ? '' : scaleSys() + '-') + S.spos) : S.apos + '-' + S.aw].join(':');
    return [kind, rootPc(), kind === 'scale' ? S.scale : S.arp, where].join('|');
  }
  // the notes on show: base (the stock shape), active (what plays), ex (the ones you switched off)
  function noteSel(kind) {
    const sig = selSig(kind), ed = S.edits[sig] || { off: [], add: [] }, off = new Set(ed.off);
    const sc = kind === 'scale' ? T.SC[S.scale] : null, ch = kind === 'arp' ? (T.CH[S.arp] || T.CH.m7) : null;
    const pcs = new Set((sc ? sc.semis : ch.pcset).map(x => (x + rootPc()) % 12));
    let base, all = false, extra = null;
    if (S.inst === 'keys') {
      const b = 48 + rootPc();
      base = [...new Set((sc ? sc.semis : ch.semis).map(s => b + s).concat([b + 12]))].map(m => ({ key: 'k:' + m, m }));
    } else {
      const t = tuning(), p = sc ? scaleCells() : arpCells();
      all = p.all; extra = p;
      base = p.cells.map(([s, f]) => ({ key: s + ':' + f, m: t.midi[s] + f, s, f }));
    }
    const baseKeys = new Set(base.map(x => x.key));
    const added = ed.add.map(k => {
      if (baseKeys.has(k)) return null;
      if (k[0] === 'k') { const m = +k.slice(2); return S.inst === 'keys' && pcs.has(m % 12) && m >= 36 && m <= 83 ? { key: k, m } : null; }
      if (S.inst === 'keys') return null;
      const [s, f] = k.split(':').map(Number), t = tuning();
      return s < t.midi.length && f <= S.frets && pcs.has((t.midi[s] + f) % 12) ? { key: k, m: t.midi[s] + f, s, f } : null;
    }).filter(Boolean);
    const active = base.filter(x => !off.has(x.key)).concat(added), ex = base.filter(x => off.has(x.key));
    return { sig, pcs, all, base, baseKeys, active, ex, added, edited: ex.length + added.length > 0, pos: extra };
  }
  // tap a note on the Scales or Arpeggios page: switch it off, or back on; tap a faint note to add it
  function noteClick(m, key) {
    const kind = runKind(), inst = S.inst;
    if (!kind) { A.play([m], inst, { vel: 0.8 }); return; }
    const N = noteSel(kind), ed = S.edits[N.sig] || { off: [], add: [] };
    const oi = ed.off.indexOf(key), ai = ed.add.indexOf(key);
    let on;
    if (N.baseKeys.has(key)) { if (oi >= 0) { ed.off.splice(oi, 1); on = true; } else { ed.off.push(key); on = false; } }
    else if (ai >= 0) { ed.add.splice(ai, 1); on = false; }
    else if (N.pcs.has(m % 12)) { ed.add.push(key); on = true; }
    else { A.play([m], inst, { vel: 0.8 }); return; }   // not in this scale or arpeggio: just hear it
    delete S.edits[N.sig];
    if (ed.off.length || ed.add.length) S.edits[N.sig] = ed;
    const ks = Object.keys(S.edits); if (ks.length > 80) ks.slice(0, ks.length - 80).forEach(k => delete S.edits[k]);
    if (on) A.play([m], inst, { vel: 0.8 });
    render();
  }
  // the order the run plays: one spot per pitch (on the neck, the one nearest the last), in the chosen pattern
  function runNotes(kind, once) {
    const N = noteSel(kind); if (!N.active.length) return [];
    const byM = new Map(); N.active.forEach(x => { if (!byM.has(x.m)) byM.set(x.m, []); byM.get(x.m).push(x); });
    let ms = [...byM.keys()].sort((a, b) => a - b);
    if (N.all) {   // the whole neck: from the lowest root to the highest
      const rs = ms.filter(m => m % 12 === rootPc());
      if (rs.length >= 2) ms = ms.filter(m => m >= rs[0] && m <= rs[rs.length - 1]);
    }
    const pick = new Map(); let pf = null;
    ms.forEach(m => {
      const c = byM.get(m).slice().sort((a, b) => pf == null ? (a.f - b.f) || (a.s - b.s) : (Math.abs(a.f - pf) - Math.abs(b.f - pf)) || (a.s - b.s));
      pick.set(m, c[0]); if (c[0].f != null) pf = c[0].f;
    });
    let seq = leadSeq(ms, S.rpat);
    if (once && seq.length > 1 && (S.rpat === 'updown' || S.rpat === 'downup')) seq = seq.concat([seq[0]]);   // played once: finish where it began
    return seq.map(m => pick.get(m));
  }
  /* ===== Saved shapes: a scale or arpeggio exactly as you set it up (position, fingering, the notes you switched off or added) ===== */
  function shapeNow(kind) {
    const N = noteSel(kind), o = { kind, inst: S.inst, tun: S.inst === 'keys' ? null : S.tun[S.inst], frets: S.frets, root: S.root, cells: N.active.map(x => x.key).sort() };
    if (kind === 'scale') Object.assign(o, { scale: S.scale, spos: S.spos, rstart: S.rstart, rwidth: S.rwidth, ssys: scaleSys() });
    else Object.assign(o, { arp: S.arp, apos: S.apos, aw: S.aw });
    return o;
  }
  // the parts of a shape that make it the same shape (not its name, speed or pattern)
  const shapeKey = o => JSON.stringify([o.kind, o.inst, o.tun, T.pc(o.root), o.kind === 'scale' ? [o.scale, o.spos, o.spos === 'range' ? [o.rstart, o.rwidth] : 0, o.ssys] : [o.arp, o.apos, o.aw], o.cells]);
  const shapeTitle = o => o.kind === 'scale' ? `${T.pretty(o.root)} ${(T.SC[o.scale] || { name: o.scale }).name}` : `${T.pretty(o.root)}${T.CH[o.arp] ? (T.CH[o.arp].g === 'Your arpeggios' ? ' ' + T.CH[o.arp].name : T.CH[o.arp].sym) : ' (deleted arpeggio)'} arpeggio`;
  function shapeDesc(o) {
    const inst = o.inst === 'keys' ? 'Keys' : `${o.inst === 'bass' ? 'Bass' : 'Guitar'}, ${((T.TUNINGS[o.inst] || []).find(t => t.id === o.tun) || { name: o.tun }).name.toLowerCase()}`;
    const fr = o.inst === 'keys' ? [] : o.cells.map(k => +k.split(':')[1]);
    const where = o.inst === 'keys' ? '' : o.spos === 'all' || o.apos === 'all' ? 'whole neck' : fr.length ? `frets ${Math.min(...fr)}–${Math.max(...fr)}` : '';
    const sys = o.kind === 'scale' && o.ssys && o.ssys !== 'nps' ? (SYSTEMS.find(x => x[0] === o.ssys) || ['', ''])[1] : '';
    return [inst, sys, where, o.cells.length + ' notes'].filter(Boolean).join(' · ');
  }
  function shapeDefaultName(kind) {
    const o = shapeNow(kind), N = noteSel(kind), cur = kind === 'scale' && N.pos && N.pos.cur && N.pos.cur.name;
    return shapeTitle(o) + (cur ? ' · ' + cur : '') + (N.edited ? ' · my fingering' : '');
  }
  // the saved-shapes section as data, for the SavedShapes component
  function shapesData(kind) {
    const mine = shapeKey(shapeNow(kind)), cur = SHAPES.find(x => shapeKey(x) === mine);
    const list = SHAPES.slice().sort((a, b) => (a.kind === kind ? 0 : 1) - (b.kind === kind ? 0 : 1) || b.at - a.at);
    return { kind, savedAs: cur ? cur.name : null, name: shapeName, placeholder: shapeDefaultName(kind), canSave: !(kind === 'arp' && S.arp === 'udraft'),
      list: list.map(o => ({ id: o.id, name: o.name, kindLabel: o.kind === 'scale' ? 'Scale' : 'Arpeggio', title: shapeTitle(o), desc: shapeDesc(o), current: !!cur && cur.id === o.id })) };
  }
  function saveShape(kind) {
    if (kind === 'arp' && S.arp === 'udraft') return;
    const o = shapeNow(kind), name = (shapeName.trim() || shapeDefaultName(kind)).slice(0, 48);
    Object.assign(o, { name, rpat: S.rpat, rspeed: S.rspeed, rswing: S.rswing || 0, at: Date.now() });
    const same = SHAPES.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
    if (same >= 0) { o.id = SHAPES[same].id; SHAPES[same] = o; } else { o.id = 'sh' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); SHAPES.push(o); }
    store.set('shapes', SHAPES); shapeName = '';
    const box = $('#shname'); if (box) box.value = '';   // the box was typed into, not set by a redraw, so clear it by hand
    toast(same >= 0 ? `Updated “${name}”` : `Saved “${name}”`);
  }
  function loadShape(id) {
    const o = SHAPES.find(x => x.id === id); if (!o) return;
    if (o.kind === 'arp' && !T.CH[o.arp]) { toast('That arpeggio was deleted, so this shape can’t open'); return; }
    if (NOW.playing === 'run') stopAll();
    if (builder) builder = null;
    S.inst = o.inst; if (o.tun && T.TUNINGS[o.inst] && T.TUNINGS[o.inst].some(t => t.id === o.tun)) S.tun[o.inst] = o.tun;
    S.frets = o.frets || S.frets; S.root = o.root;
    if (o.rpat && RUN_PATS.some(p => p[0] === o.rpat)) S.rpat = o.rpat;
    if (o.rspeed) S.rspeed = o.rspeed;
    if (typeof o.rswing === 'number') S.rswing = o.rswing;
    if (o.kind === 'scale') { Object.assign(S, { scale: o.scale, spos: o.spos, rstart: o.rstart, rwidth: o.rwidth }); if (o.ssys) S.ssys = o.ssys; go('scales'); }
    else { Object.assign(S, { arp: o.arp, apos: o.apos, aw: o.aw }); go('arpeggios'); }
    // rebuild your note choices against the stock shape: anything not lit was switched off, anything extra was added
    const N = noteSel(o.kind), want = new Set(o.cells), sig = selSig(o.kind);
    const off = N.base.filter(x => !want.has(x.key)).map(x => x.key), add = o.cells.filter(k => !N.baseKeys.has(k));
    delete S.edits[sig]; if (off.length || add.length) S.edits[sig] = { off, add };
    toast(`Opened “${o.name}”`);
  }

