// What the instrument and title area show, as it was in app.js before it moved to src/stage.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, T, PG, SH, NOW, UI, $, neck, keys, fitNeck, renderSeq, RUN_PATS, SPEEDS, SWINGS, LEADS, KEYMODES.
  const tuning = () => SH.tuningOf(S);
  const rootPc = () => T.pc(S.root);
  const isFlat = r => T.isFlatName(r || S.root);
  const keyScale = () => PG.keyScale(S.prog.mode);
  const ivFor = semi => PG.ivFor(S.prog.mode, semi);
  const chordRoot = it => PG.chordRoot(S.prog.key, it);
  const ctxMap = (root, ivs) => {
    const m = new Map(), r = T.pc(root);
    ivs.forEach(iv => { const pc = (r + T.semi(iv)) % 12; if (!m.has(pc)) m.set(pc, { iv, n: T.spell(root, iv), k: T.kOf(iv) }); });
    return m;
  };
  const labFor = (info, finger, seq, allow) => {
    const l = allow.includes(S.lab) ? S.lab : 'iv';
    if (l === 'note') return T.pretty(info.n);
    if (l === 'fing') return finger == null ? T.prettyIv(info.iv) : finger === 0 ? 'o' : String(finger);
    if (l === 'seq') return seq == null ? '' : String(seq);
    return T.prettyIv(info.iv);
  };
  const offLab = m => T.pretty(T.pcName(m % 12, isFlat(S.view === 'progressions' ? S.prog.key : S.root)));
  const pills = (root, ivs) => ivs.map(iv => ({ k: T.kOf(iv), note: T.pretty(T.spell(root, iv)), iv: T.prettyIv(iv) }));
  const guitarVoicings = (pc, q, o) => PG.guitarVoicings(pctx(), pc, q, o);
  function stringSets() {
    const t = tuning(), n = t.midi.length, out = [];
    for (const size of (S.inst === 'bass' ? [2, 3] : [3, 4])) for (let a = n - size; a >= 0; a--) {
      out.push({ id: size + ':' + a, lab: `${n - a - size + 1}–${n - a} · ` + t.notes.slice(a, a + size).map(x => T.pretty(x.replace(/-?\d/, ''))).join(' '), mask: t.midi.map((_, i) => i >= a && i < a + size) });
    }
    return out;
  }
  const REG = [['all', 'Whole neck'], ['open', 'Open'], ['low', 'Frets 1–4'], ['mid', '5–8'], ['high', '9–12'], ['top', '13+']];
  const inReg = (v, r) => r === 'all' || (r === 'open' ? v.pos === 0 : r === 'low' ? v.pos >= 1 && v.pos <= 4 : r === 'mid' ? v.pos >= 5 && v.pos <= 8 : r === 'high' ? v.pos >= 9 && v.pos <= 12 : v.pos >= 13);
  function chordList() {
    if (S.inst === 'keys') return T.keyVoicings(rootPc(), S.chord);
    const set = stringSets().find(s => s.id === S.sset);
    return guitarVoicings(rootPc(), S.chord, { inv: S.inv, open: S.open, mask: set ? set.mask : null }).filter(v => inReg(v, S.reg));
  }

  const pctx = () => ({ prog: S.prog, inst: S.inst, tuning: tuning(), guitarTuning: S.tun.guitar, frets: S.frets });
  const dia = () => PG.dia(S.prog), tri = () => PG.tri(S.prog);
  const suggestNext = it => PG.suggestNext(S.prog, it), substitutes = it => PG.substitutes(S.prog, it);
  const progVoicings = () => PG.progVoicings(pctx());
  const vMidis = PG.vMidis, vKey = () => PG.vKey(pctx()), bassRoot = PG.bassRoot, leadSeq = PG.leadSeq, CHROM = PG.CHROM;
  let vpick = false, pvReg = 'all', pvInv = false;   // the progression's voicing picker
  const runPart = () => PG.runPart(pctx());
  const bassEvents = (it, next, B) => PG.bassEvents(S.prog, it, next, B);
  const leadFor = (i, part, show) => PG.leadFor(pctx(), i, part, show);
  const customNote = part => PG.customNote(S.prog.parts[part]);
  const runSeqFor = (ci, part) => PG.runSeqFor(pctx(), ci, part);
  const bassFor = i => PG.bassFor(pctx(), i);
  const partChord = (part, ci, pv) => PG.partChord(pctx(), part, ci, pv);
  function labSeg() {
    if (S.view === 'rhythm') return null;
    const labs = [['note', 'Notes'], ['iv', 'Intervals']];
    const bassOn = S.view === 'progressions' && S.prog.follow === 'bass';
    if (S.inst !== 'keys' && !bassOn) labs.push(['fing', 'Fingers']);
    if (bassOn || S.view === 'scales' || S.view === 'arpeggios') labs.push(['seq', 'Order']);
    return { t: 'seg', label: 'Dots', aria: 'Dot labels', cls: 'labs', items: labs.map(([v, l]) => ({ action: 'lab', value: v, label: l, on: S.lab === v || (v === 'iv' && !labs.some(x => x[0] === S.lab)) })) };
  }
  function showInst(mode) { // 'neck' | 'keys' | 'none'
    $('#neck').hidden = mode !== 'neck'; $('#keys').hidden = mode !== 'keys';
    $('#instwrap').hidden = mode === 'none'; $('#seq').hidden = S.view !== 'rhythm';
    if (mode === 'neck') neck.build(tuning().midi, S.frets, S.lefty, S.inst === 'bass');
    if (mode === 'keys') keys.build(36, 83);
  }
  function paintNeck(on, ghostPcs, ctx, seqLab, allow, hiIvs, extra) {
    // on: [{s,f,finger}]
    const map = new Map(), t = tuning(), N = S.frets;
    let order = null;
    if (seqLab) { const ms = [...new Set(on.map(c => t.midi[c.s] + c.f))].sort((a, b) => a - b); order = new Map(ms.map((m, i) => [m, i + 1])); }
    if (ghostPcs) t.midi.forEach((m, s) => { for (let f = 0; f <= N; f++) { const info = ctx.get((m + f) % 12); if (info && ghostPcs.has((m + f) % 12)) map.set(s + ':' + f, { st: 'ghost', k: info.k, lab: labFor(info, null, null, allow.filter(x => x !== 'fing' && x !== 'seq')) }); } });
    on.forEach(c => {
      if (c.f > N) return; const m = t.midi[c.s] + c.f, info = ctx.get(m % 12); if (!info) return;
      map.set(c.s + ':' + c.f, { st: 'on', k: info.k, hi: hiIvs && hiIvs.includes(info.iv), lab: labFor(info, c.finger, order && order.get(m), allow) });
    });
    if (extra) markExtra(map, extra, k => { const [s, f] = k.split(':').map(Number); return t.midi[s] + f; }, ctx);
    neck.set(map, offLab);
  }
  function markExtra(map, extra, midiOf, ctx) {
    extra.ex.forEach(k => { const key = typeof k === 'string' && k[0] === 'k' ? +k.slice(2) : k, info = ctx.get(midiOf(k) % 12); if (info) map.set(key, { st: 'ghost', ex: true, k: info.k, lab: labFor(info, null, null, ['note', 'iv']) }); });
    if (extra.now != null) { const key = typeof extra.now === 'string' && extra.now[0] === 'k' ? +extra.now.slice(2) : extra.now, d = map.get(key); if (d) d.now = true; }
  }
  function paintKeys(onMidis, ghostPcs, ctx, allow, hiIvs, extra) {
    const map = new Map();
    let order = null;
    if (allow.includes('seq')) { const ms = [...new Set(onMidis)].sort((a, b) => a - b); order = new Map(ms.map((m, i) => [m, i + 1])); }
    if (ghostPcs) for (let m = 36; m <= 83; m++) { const info = ctx.get(m % 12); if (info && ghostPcs.has(m % 12)) map.set(m, { st: 'ghost', k: info.k, lab: labFor(info, null, null, ['note', 'iv']) }); }
    onMidis.forEach(m => { const info = ctx.get(m % 12); if (info) map.set(m, { st: 'on', k: info.k, hi: hiIvs && hiIvs.includes(info.iv), lab: labFor(info, null, order && order.get(m), allow) }); });
    if (extra) markExtra(map, extra, k => typeof k === 'string' ? +k.slice(2) : k, ctx);
    keys.set(map, offLab);
  }
  const STOP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1" fill="currentColor"/></svg>';

  // paint the instrument for progression chord i: its voicing, or the lead run over it (with the sounding note lit)
  function paintProg(i) {
    const P = S.prog, it = P.items[i];
    if (!it) { if (S.inst === 'keys') { showInst('keys'); paintKeys([], null, new Map(), []); } else { showInst('neck'); paintNeck([], null, new Map(), false, []); } return; }
    const v = progVoicings()[i], root = chordRoot(it), ch = T.CH[it.q];
    const chordPcs = new Set(ch.pcset.map(x => (x + T.pc(root)) % 12));
    const B = P.follow === 'bass' ? bassFor(i) : null;
    if (B) {   // the bass line: its notes numbered in the order played, chord tones ghosted around them
      const ctx = ctxMap(root, ch.iv.concat(CHROM)), nowM = NOW.lead && NOW.lead.ci === i && NOW.lead.bass ? NOW.lead.m + B.sh : null, map = new Map();
      const allow = ['note', 'iv', 'seq'];
      const dot = m => { const info = ctx.get(m % 12); return info && { st: 'on', k: info.k, hi: m % 12 === T.pc(root), now: m === nowM, lab: labFor(info, null, B.order.get(m), allow) }; };
      const ghost = m => chordPcs.has(m % 12) && { st: 'ghost', k: ctx.get(m % 12).k, lab: labFor(ctx.get(m % 12), null, null, ['note', 'iv']) };
      if (S.inst === 'keys') {
        showInst('keys');
        for (let m = 36; m <= 83; m++) { const g = ghost(m); if (g) map.set(m, g); }
        B.midis.forEach(m => { const d = dot(m); if (d) map.set(m, d); });
        keys.set(map, offLab);
      } else {
        showInst('neck'); const t = tuning();
        t.midi.forEach((m, s) => { for (let f = 0; f <= S.frets; f++) { const g = ghost(m + f); if (g) map.set(s + ':' + f, g); } });
        B.cells.forEach(([s, f]) => { const d = dot(t.midi[s] + f); if (d) map.set(s + ':' + f, d); });
        neck.set(map, offLab);
      }
      return;
    }
    const L = runPart() && P.follow === 'run' ? leadFor(i) : null, ctx = L ? ctxMap(L.root, L.ivs) : ctxMap(root, ch.iv);
    const ghostPcs = L ? L.pcs : chordPcs, nowM = NOW.lead && NOW.lead.ci === i ? NOW.lead.m : null;
    const cn = !L && NOW.chord && NOW.chord.ci === i ? NOW.chord : null;
    const isNow = m => cn ? cn.ms.has(cn.pcs ? m % 12 : m) : nowM != null && (L && !L.exact ? m % 12 === nowM % 12 : m === nowM);
    const dot = (m, finger, allow) => { const info = ctx.get(m % 12); return info && { st: 'on', k: info.k, hi: !!(L && L.kind !== 'arp' && chordPcs.has(m % 12)), now: isNow(m), lab: labFor(info, finger, null, allow) }; };
    const ghost = m => { const info = ctx.get(m % 12); return info && ghostPcs.has(m % 12) && { st: 'ghost', k: info.k, lab: labFor(info, null, null, ['note', 'iv']) }; };
    const map = new Map();
    if (S.inst === 'keys') {
      showInst('keys');
      for (let m = 36; m <= 83; m++) { const g = ghost(m); if (g) map.set(m, g); }
      (L ? L.midis : vMidis(v)).forEach(m => { const d = dot(m, null, ['note', 'iv']); if (d) map.set(m, d); });
      keys.set(map, offLab);
    } else {
      showInst('neck');
      const t = tuning();
      t.midi.forEach((m, s) => { for (let f = 0; f <= S.frets; f++) { const g = ghost(m + f); if (g) map.set(s + ':' + f, g); } });
      const on = L ? L.cells.map(([s, f]) => ({ s, f })) : (v ? v.frets.map((f, s) => ({ s, f, finger: v.fingers[s] })).filter(c => c.f >= 0) : []);
      on.forEach(c => { if (c.f > S.frets) return; const d = dot(t.midi[c.s] + c.f, c.finger, L ? ['note', 'iv'] : ['note', 'iv', 'fing']); if (d) map.set(c.s + ':' + c.f, d); });
      // on bass the line can leave the chord shape (a fifth, an approach note): show where the sounding note is
      if (cn && S.inst === 'bass' && ![...map.values()].some(d => d.now)) {
        const B = bassFor(i), cx = ctxMap(root, ch.iv.concat(CHROM));
        const c = B && B.cells.find(([s, f]) => cn.ms.has((t.midi[s] + f) % 12));
        if (c) { const info = cx.get((t.midi[c[0]] + c[1]) % 12); map.set(c[0] + ':' + c[1], { st: 'on', k: info.k, now: true, lab: labFor(info, null, null, ['note', 'iv']) }); }
      }
      neck.set(map, offLab);
    }
  }

  let headSig = '';   // last stage header and transport HTML, so playback only repaints the instrument
  // change a readout in place, keeping the text node a component drew (it updates that same node later)
  const setText = (el, v) => { if (!el) return; if (el.firstChild && el.firstChild.nodeType === 3) el.firstChild.data = String(v); else el.textContent = v; };
  // controls for the Transport component
  const cBtn = (action, label, value = '', cls = '', icon) => ({ t: 'btn', action, value, label, cls, icon });
  const cPlay = (action, on, label = 'Play', stop = 'Stop') => cBtn(action, on ? stop : label, '', 'pri', on ? 'stop' : 'play');
  const cChip = (action, label, on) => ({ t: 'chip', action, value: '', label, on: !!on, pressed: true });
  const cSel = (id, label, options, value, title) => ({ t: 'sel', id, action: id, label, title, value, options });
  const cRange = (id, label, min, max, value, out, outId, cls) => ({ t: 'range', id, action: id, label, min, max, value, out: String(out), outId, cls });
  function setHead(h, acts = []) {
    acts = acts.filter(Boolean);
    if (S.view === 'progressions') acts.push(
      S.groove.steps === 12 ? { t: 'sel', label: 'Swing', title: 'The groove is on a 12/8 triplet grid: it already swings', value: '', options: [['', 'Triplet feel (12/8)']], disabled: true } : swingSel('pswing', S.groove.swing || 0),
      cRange('ptempo', 'Tempo', 50, 200, S.prog.tempo, S.prog.tempo, 'ptv', 'tempo'));
    const sig = JSON.stringify(h); if (headSig !== sig) { UI.setHead(Object.assign({ kind: '', sub: '', over: null, pills: [] }, h)); headSig = sig; }
    const lab = labSeg(); if (lab) acts.push(lab);
    UI.setTransport({ items: acts });
  }
  const selHint = N => ({ sel: true, bold: '', post: '', pre: S.lab === 'fing' && N.all && S.inst !== 'keys' ? 'Fingers show for one position at a time — pick a position below. 1 index · 2 middle · 3 ring · 4 pinky · o open string'
    : `${S.lab === 'fing' && S.inst !== 'keys' ? '1 index · 2 middle · 3 ring · 4 pinky · o open · ' : ''}${N.edited ? `${N.ex.length ? N.ex.length + ' switched off' : ''}${N.ex.length && N.added.length ? ' · ' : ''}${N.added.length ? N.added.length + ' added' : ''} · ` : ''}Tap a dot to leave it out of the run; tap it again, or any faint dot, to put it in` });
  // Play / Stop, the pattern, speed and loop for the Scales and Arpeggios pages
  function runActs(kind, N) {
    const on = NOW.playing === 'run' && NOW.run && NOW.run.kind === kind;
    return [cPlay(kind === 'scale' ? 'playscale' : 'playarp', on),
      cSel('rpat', 'Pattern', RUN_PATS.map(([v, l]) => [v, l]), S.rpat), cSel('rspeed', 'Speed', SPEEDS.map(([v, l]) => [v, l]), S.rspeed),
      swingSel('rswing', S.rswing || 0), cChip('rloop', 'Loop', S.rloop), N.edited ? cBtn('nreset', 'All notes on') : null];
  }
  // paint the scale or arpeggio: notes you switched off stay as hollow rings; the note sounding now is lit
  function paintSel(kind, N, ctx, hiv) {
    const cur = NOW.run && NOW.run.kind === kind && NOW.run.seq[NOW.run.i] ? NOW.run.seq[NOW.run.i].key : null;
    const extra = { ex: N.ex.map(x => x.key), now: cur };
    if (S.inst === 'keys') { showInst('keys'); paintKeys(N.active.map(x => x.m), N.pcs, ctx, ['note', 'iv', 'seq'], hiv, extra); }
    else {
      // fingers for one position (the whole neck has no single hand position, so it keeps its intervals)
      const fg = S.lab === 'fing' && !N.all ? T.fingerCells(N.active.map(x => [x.s, x.f]), kind === 'scale' && scaleSys() === 'segovia' && S.spos !== 'range' ? 'shift' : 'box') : null;
      showInst('neck'); paintNeck(N.active.map(x => ({ s: x.s, f: x.f, finger: fg ? fg.get(x.key) : null })), N.all ? null : N.pcs, ctx, S.lab === 'seq', ['note', 'iv', 'seq', 'fing'], hiv, extra);
      if (kind === 'scale' && N.pos) stageOv = scaleOverlay(N.pos);
    }
  }
  let stageOv = [];
  function renderStage() {
    stageOv = [];
    renderStage1();
    neck.overlay(stageOv);
    if (S.view === 'progressions' && NOW.playing) fitNeck();

  }
  function renderStage1() {
    if (S.view === 'chords') {
      const list = chordList(), ch = T.CH[S.chord], ctx = ctxMap(S.root, ch.iv);
      if (S.vsel >= list.length) S.vsel = 0;
      const v = S.inst === 'keys' ? (list.find(x => x.id === S.kv) || list[0]) : list[S.vsel];
      let sub = ch.name;
      if (S.inst !== 'keys') sub += v ? ` · voicing ${S.vsel + 1} of ${list.length} · ${v.pos === 0 ? 'open position' : 'fret ' + v.pos}` : ' · no voicing matches these filters';
      else sub += ' · ' + v.name;
      const bassNote = v && S.inst !== 'keys' && v.bass !== rootPc() ? '/' + T.pretty(ctx.get(v.bass).n) : '';
      setHead({ title: T.chordName(S.root, S.chord) + bassNote, sub, pills: pills(S.root, ch.iv) },
        [cPlay('playv', false), ...(S.inst !== 'keys' ? [cBtn('vstep', '←', '-1', 'sq'), cBtn('vstep', '→', '1', 'sq')] : []), cBtn('toarp', 'Arpeggio'), cBtn('addprog', '+ Progression')]);
      const pcs = new Set(ch.pcset.map(x => (x + rootPc()) % 12));
      if (S.inst === 'keys') { showInst('keys'); paintKeys(vMidis(v), S.ghost ? pcs : null, ctx, ['note', 'iv']); }
      else { showInst('neck'); paintNeck(v ? v.frets.map((f, s) => ({ s, f, finger: v.fingers[s] })).filter(c => c.f >= 0) : [], S.ghost ? pcs : null, ctx, false, ['note', 'iv', 'fing']); }
    } else if (S.view === 'scales') {
      const sc = T.SC[S.scale], ctx = ctxMap(S.root, sc.iv), rel = T.modeParent(S.root, S.scale), hiv = CHAR[S.scale] || [];
      const N = noteSel('scale');
      setHead({ title: `${T.pretty(S.root)} ${sc.name}`, over: selHint(N), pills: pills(S.root, sc.iv),
        sub: [rel && rel.text, N.pos && N.pos.cur && N.pos.cur.name ? N.pos.cur.name + (scaleSys() === 'caged' ? ' (CAGED)' : ' · Segovia fingering') : '', sc.iv.length + ' notes', hiv.length ? 'ringed: ' + hiv.map(T.prettyIv).join(', ') + ' — its signature sound' : ''].filter(Boolean).join(' · ') },
        [...runActs('scale', N), ...(S.inst !== 'keys' ? [cBtn('pstep', '←', '-1', 'sq'), cBtn('pstep', '→', '1', 'sq')] : [])]);
      paintSel('scale', N, ctx, hiv);
    } else if (S.view === 'arpeggios') {
      const ch = T.CH[S.arp] || T.CH.m7, ctx = ctxMap(S.root, ch.iv), N = noteSel('arp'), pos = N.pos || { label: '' };
      const nm = ch.g === 'Your arpeggios' || ch.id === 'udraft' ? `${T.pretty(S.root)} ${ch.name}` : T.chordName(S.root, ch.id);
      const same = (ch.g === 'Your arpeggios' || ch.id === 'udraft') ? T.identify(ch.semis) : null;
      setHead({ title: nm, kind: 'arpeggio', over: selHint(N), pills: pills(S.root, ch.iv),
        sub: [ch.g === 'Your arpeggios' ? 'your arpeggio' : ch.name, same ? 'same notes as ' + T.chordName(S.root, same.id) : '', pos.label].filter(Boolean).join(' · ') },
        [...runActs('arp', N), ...(S.inst !== 'keys' ? [cBtn('astep', '←', '-1', 'sq'), cBtn('astep', '→', '1', 'sq')] : []), ch.id !== 'udraft' && ch.g !== 'Your arpeggios' ? cBtn('tochord', 'Chord voicings') : null]);
      paintSel('arp', N, ctx, null);
    } else if (S.view === 'progressions') {
      const P = S.prog, i = NOW.idx >= 0 ? NOW.idx : P.sel, it = P.items[i];
      let hh, pacts = [];
      if (!it) hh = { title: 'Build a progression', sub: 'Pick chords from the key palette below, or start from a preset.' };
      else {
        const root = chordRoot(it), ch = T.CH[it.q], rp = runPart(), L = rp ? leadFor(i) : null, runOn = !!L && P.follow === 'run';
        const B = P.follow === 'bass' ? bassFor(i) : null;
        const rpLabel = rp ? (LEADS.find(l => l[0] === P.parts[rp].lead) || LEADS[0])[1] + (rp !== (S.inst === 'keys' ? 'keys' : 'guitar') ? ` (${rp})` : '') : 'Arpeggios';
        const over = B ? { sel: false, pre: 'Bass line: ', bold: B.name, post: `${B.where ? ' · ' + B.where : ''} · numbers show the order, root ringed` }
          : runOn ? { sel: false, pre: 'Over it: ', bold: L.name, post: ` · ${L.where}${L.kind !== 'arp' ? ' · chord tones ringed' : ''}` } : null;
        hh = { title: T.chordName(root, it.q), kind: T.numeral(it.iv, it.q), over, pills: runOn ? pills(L.root, L.ivs) : pills(root, ch.iv),
          sub: `${ch.name} · chord ${i + 1} of ${P.items.length} in ${T.pretty(P.key)} ${KEYMODES.find(k => k[0] === P.mode)[1].toLowerCase()}` };
        pacts = [cBtn('pchord', 'Hear chord'), B ? cBtn('pbhear', 'Hear the bass line') : L ? cBtn('plrun', 'Hear the run') : null, cBtn('openchord', 'Open in Chords')];
      }
      setHead(hh, pacts);
      paintProg(i);
    } else {
      showInst('none');
      const g = S.groove;
      setHead({ title: g.name, sub: `${g.steps === 12 ? '12/8 · triplet grid' : '4/4 · sixteenth grid'} · ${g.feel || 'Groove'} · click a step to cycle off → hit → accent` },
        [cPlay('gplay', NOW.playing === 'groove', 'Play groove'), cRange('gtempo', 'Tempo', 50, 180, S.gtempo, S.gtempo, 'gtv'), cRange('gswing', 'Swing', 0, 60, Math.round(g.swing * 100), Math.round(g.swing * 100) + '%')]);
      renderSeq();
    }
  }
  // which notes of a scale or arpeggio are on show, in which positions, and saved shapes: worked out in src/shapes.ts
  const CHAR = SH.CHAR, scaleSys = () => SH.scaleSys(S), scalePosList = () => SH.scalePosList(S), scaleOverlay = p => SH.scaleOverlay(S, p), scaleCells = () => SH.scaleCells(S), arpCells = () => SH.arpCells(S);

  /* ===== Scales & arpeggios: switching single notes off and on, and the run that lights them as it plays ===== */
  const swingSel = (id, v) => {
    const opts = SWINGS.map(([x, l]) => [String(x), l]), known = SWINGS.find(([x]) => Math.abs(x - v) < 0.005);
    if (!known) opts.push([String(v), `Swing ${Math.round(v * 100)}%`]);
    return cSel(id, 'Swing', opts, String(known ? known[0] : v), 'Swing: plays note pairs long–short');
  };
  const runKind = () => S.view === 'scales' ? 'scale' : S.view === 'arpeggios' ? 'arp' : null;
  const selSig = kind => SH.selSig(S, kind), noteSel = kind => SH.noteSel(S, kind), runNotes = (kind, once) => SH.runNotes(S, kind, once);
