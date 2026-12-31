// The click and change handlers, as they were in app.js before they moved to src/actions.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, T, A, R, PG, SH, STG, PN, UI, $, document, location, setTimeout, store, toast, setText, renderSeq, exportProg, PLAY, DATA, state, INIT.
// The lines down to the first function stand in for the rest of the old file (its saved lists, the typed-in names and its short helpers).
  const { TRACKS, GROOVES, PRESETS, PARTS, DTABS } = DATA, { clone, DEF } = state;
  let { SHAPES, ARPS, PROGS, SGROOVES, USOUNDS, builder, hist, vpick, pvReg, pvInv, rigOpen, libQuery, progName, grooveName, soundName, shapeName, scrollToSec } = INIT;
  const NOW = PLAY.now, { stopAll, applyMix, applySound, hearSound, buildPlan, warmPlan, playProg, playGroove, playRun } = PLAY, auditionPreset = PLAY.audition;
  const save = () => store.set('prefs', S);
  function regArp(a) { T.prepChord({ id: a.id, sym: ' ' + a.name, name: a.name, g: 'Your arpeggios', iv: a.iv, opt: [] }); }
  const tuning = () => SH.tuningOf(S);
  const rootPc = () => T.pc(S.root);
  const ivFor = semi => PG.ivFor(S.prog.mode, semi);
  const chordRoot = it => PG.chordRoot(S.prog.key, it);
  const guitarVoicings = (pc, q, o) => PG.guitarVoicings(pctx(), pc, q, o);
  const chordList = () => STG.chordList(S);
  const pctx = () => ({ prog: S.prog, inst: S.inst, tuning: tuning(), guitarTuning: S.tun.guitar, frets: S.frets });
  const progVoicings = () => PG.progVoicings(pctx());
  const vMidis = PG.vMidis, vKey = () => PG.vKey(pctx());
  const runPart = () => PG.runPart(pctx());
  const bassEvents = (it, next, B) => PG.bassEvents(S.prog, it, next, B);
  const leadFor = (i, part, show) => PG.leadFor(pctx(), i, part, show);
  const customNote = part => PG.customNote(S.prog.parts[part]);
  const runSeqFor = (ci, part) => PG.runSeqFor(pctx(), ci, part);
  const partChord = (part, ci, pv) => PG.partChord(pctx(), part, ci, pv);
  const LIBSECS = ['p-lib', 'p-saved'];
  const libLens = () => S.view === 'progressions' && S.prog.psel.length > 0 && S.prog.psel.every(x => LIBSECS.includes(x));
  const dSel = view => PN.dSel(S, view);
  const scalePosList = () => SH.scalePosList(S);
  const runKind = () => S.view === 'scales' ? 'scale' : S.view === 'arpeggios' ? 'arp' : null;
  const selSig = kind => SH.selSig(S, kind);
  const panelCtx = () => ({ shapes: SHAPES, arps: ARPS, progs: PROGS, grooves: SGROOVES, sounds: USOUNDS, builder, canUndo: !!hist.length, pvReg, pvInv, libQuery, progName, grooveName, soundName, shapeName });
  const rhythmOf = PN.rhythmOf;
  const dump = () => ({ SHAPES, ARPS, PROGS, SGROOVES, USOUNDS, builder, hist, vpick, pvReg, pvInv, rigOpen, libQuery, progName, grooveName, soundName, shapeName, scrollToSec });
  function saveShape(kind) {
    const r = SH.saveShape(S, kind, SHAPES, shapeName, Date.now(), 'sh' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)); if (!r) return;
    store.set('shapes', SHAPES); shapeName = '';
    const box = $('#shname'); if (box) box.value = '';   // the box was typed into, not set by a redraw, so clear it by hand
    toast(r.updated ? `Updated “${r.name}”` : `Saved “${r.name}”`);
  }
  function loadShape(id) {
    const o = SHAPES.find(x => x.id === id); if (!o) return;
    const bad = SH.shapeProblem(o); if (bad) { toast(bad); return; }
    if (NOW.playing === 'run') stopAll();
    if (builder) builder = null;
    SH.openShape(S, o); go(o.kind === 'scale' ? 'scales' : 'arpeggios');
    toast(`Opened “${o.name}”`);
  }
  function playVoicing() {
    const list = chordList();
    const v = S.inst === 'keys' ? (list.find(x => x.id === S.kv) || list[0]) : list[S.vsel];
    if (v) A.play(vMidis(v), S.inst);
  }

  /* ================= Actions ================= */
  const pushHist = () => { hist.push(JSON.stringify(S.prog.items)); if (hist.length > 60) hist.shift(); };
  const parseSQ = v => { const [s, q] = v.split('|'); return { semi: +s, q }; };
  const newItem = (semi, q, b = 4) => ({ semi, iv: ivFor(semi), q, b });
  const PART_ACT = {};
  PARTS.forEach(([part]) => ['role', 'comp', 'lead', 'lpat', 'lrate', 'lcustom'].forEach(key => {
    PART_ACT[part[0] + 'plays'] = v => {
      const c = S.prog.parts[part];
      if (v === 'arp') { c.role = 'run'; c.lead = 'arp'; } else if (v === 'scale') { c.role = 'run'; if (c.lead === 'arp') c.lead = 'scale'; } else c.role = v;
      NOW.lead = null; S.prog.follow = c.role === 'run' ? 'run' : runPart() || S.prog.follow === 'bass' ? S.prog.follow : 'chords';
    };
    PART_ACT[part[0] + key] = v => {
      S.prog.parts[part][key] = v; NOW.lead = null;
      if (key === 'lcustom') { save(); if (NOW.playing === 'prog') { buildPlan(); warmPlan(); } setText(document.getElementById(part[0] + 'lcnote'), customNote(part)); return 'norender'; }
      if (key === 'role') S.prog.follow = v === 'run' ? 'run' : runPart() || S.prog.follow === 'bass' ? S.prog.follow : 'chords';
    };
  }));
  PARTS.forEach(([part]) => {
    const x = part[0], pats = () => S.prog.items.map(it => rhythmOf(it, part));
    const setPat = (it, pat) => { it.rh = it.rh || {}; it.rh[part] = pat; };
    const replan = () => { if (NOW.playing === 'prog') { buildPlan(); warmPlan(); } };
    // choosing Custom for the first time writes the style you had onto the grid, so it starts as that rhythm and not silence
    PART_ACT[x + 'comp'] = v => {
      const c = S.prog.parts[part], prev = c.comp;
      if (v === 'custom' && prev !== 'custom' && !pats().some(R.hasHits)) S.prog.items.forEach(it => setPat(it, R.styleToPattern(prev, it.b)));
      c.comp = v; NOW.lead = null;
    };
    PART_ACT[x + 'rstep'] = (v, el) => {
      const [ci, i] = v.split('|').map(Number), it = S.prog.items[ci]; if (!it) return 'norender';
      pushHist();
      const pat = rhythmOf(it, part); pat[i] = R.cycleStep(pat[i]); setPat(it, pat);
      el.className = 'stp' + (pat[i] ? ' v' + pat[i] : '') + (i % R.GRID === 0 ? ' beat' : '');
      el.setAttribute('aria-label', el.getAttribute('aria-label').replace(/: \w+$/, ': ' + (pat[i] === 2 ? 'accent' : pat[i] ? 'hit' : 'rest')));
      if (NOW.playing === 'prog') replan();
      else if (pat[i] && A.init()) { const ms = partChord(part, ci, progVoicings()); if (ms.length) A.play(ms, part, { dur: 0.5, vel: pat[i] === 2 ? 0.66 : 0.48, bus: part }); }
      save(); return 'norender';
    };
    PART_ACT[x + 'rfill'] = v => { pushHist(); S.prog.items.forEach(it => setPat(it, R.styleToPattern(v, it.b))); replan(); };
    PART_ACT[x + 'rclear'] = () => { pushHist(); S.prog.items.forEach(it => setPat(it, R.fitPattern(null, it.b))); replan(); };
  });
  const ACT = {
    inst: v => { S.inst = v; S.vsel = 0; },
    tuning: v => { S.tun[S.inst] = v; S.vsel = 0; },
    frets: v => { S.frets = +v; S.rstart = Math.min(S.rstart, S.frets - 3); },
    lab: v => { S.lab = v; },
    lefty: () => { S.lefty = !S.lefty; },
    root: v => {
      const pc = +v, names = T.ROOTS[pc], key = S.view === 'progressions' ? 'key' : 'root';
      const cur = key === 'key' ? S.prog.key : S.root;
      let nm = names[0];
      if (T.pc(cur) === pc && names.length > 1) nm = names[(names.indexOf(cur) + 1) % names.length];
      if (key === 'key') S.prog.key = nm; else { S.root = nm; S.vsel = 0; }
      if (key !== 'key') previewCurrent();
    },
    chord: v => { S.chord = v; S.vsel = 0; previewCurrent(); },
    reg: v => { S.reg = v; S.vsel = 0; }, sset: v => { S.sset = v; S.vsel = 0; },
    inv: () => { S.inv = !S.inv; S.vsel = 0; }, open: () => { S.open = !S.open; S.vsel = 0; }, ghost: () => { S.ghost = !S.ghost; },
    vsel: v => { S.vsel = +v; playVoicing(); },
    kv: v => { S.kv = v; playVoicing(); },
    vstep: v => { const n = chordList().length; if (n) { S.vsel = (S.vsel + +v + n) % n; playVoicing(); } },
    playv: () => playVoicing(),
    toarp: () => { if (T.CH[S.chord]) { S.arp = S.chord; S.apos = '0'; } go('arpeggios'); },
    tochord: () => { S.chord = S.arp; S.vsel = 0; go('chords'); },
    addprog: () => {
      pushHist();
      const semi = (rootPc() - T.pc(S.prog.key) + 12) % 12;
      S.prog.items.push(newItem(semi, S.chord)); S.prog.sel = S.prog.items.length - 1;
      toast(`Added ${T.chordName(S.root, S.chord)} to your progression`);
    },
    toscale: v => { S.scale = v; S.spos = 'all'; go('scales'); },
    scale: v => { S.scale = v; const n = scalePosList().length; if (S.spos !== 'all' && S.spos !== 'range' && +S.spos >= n) S.spos = n ? '0' : 'all'; },
    ssys: v => { S.ssys = v; if (S.spos !== 'all' && S.spos !== 'range') S.spos = scalePosList().length ? '0' : 'all'; },
    sov: () => { S.sov = !S.sov; },
    relmode: v => { const [r, id] = v.split('|'); S.root = r; S.scale = id; },
    spos: v => { S.spos = v; },
    pstep: v => { const n = scalePosList().length; if (!n) return; const cur = S.spos === 'all' || S.spos === 'range' ? -1 : +S.spos; S.spos = String(((cur + +v) % n + n) % n); },
    rstart: v => { S.rstart = +v; }, rwidth: v => { S.rwidth = +v; },
    gochord: v => { const [r, q] = v.split('|'); S.root = r; S.chord = q; S.vsel = 0; go('chords'); playVoicing(); },
    playscale: () => { playRun('scale'); return 'norender'; },
    rpat: v => { S.rpat = v; }, rspeed: v => { S.rspeed = v; }, rswing: v => { S.rswing = +v; }, pswing: v => { S.groove.swing = +v; }, rloop: () => { S.rloop = !S.rloop; if (NOW.run) NOW.run.once = !S.rloop; },
    nreset: () => { const k = runKind(); if (k) delete S.edits[selSig(k)]; },
    arp: v => { S.arp = v; if (builder) builder = null; previewCurrent('arp'); },
    apos: v => { S.apos = v; }, aw: v => { S.aw = +v; },
    astep: v => { const ch = T.CH[S.arp]; const n = ch.pcset.length; const cur = S.apos === 'all' ? -1 : +S.apos; S.apos = String(((cur + +v) % n + n) % n); },
    playarp: () => { playRun('arp'); return 'norender'; },
    bnew: () => { builder = { name: '', iv: ['3', '5'], prevArp: S.arp }; syncDraft(); },
    btog: v => { const i = builder.iv.indexOf(v); if (i >= 0) builder.iv.splice(i, 1); else builder.iv.push(v); builder.iv.sort((a, b) => T.semi(a) + (T.deg(a) > 7 ? 12 : 0) - T.semi(b) - (T.deg(b) > 7 ? 12 : 0)); syncDraft(); },
    bname: v => { builder.name = v; return 'norender'; },
    shname: v => { shapeName = v; return 'norender'; },
    pexport: () => { exportProg(); return 'norender'; },
    shsave: v => { saveShape(v); },
    shload: v => { loadShape(v); },
    shdel: v => { const o = SHAPES.find(x => x.id === v); SHAPES = SHAPES.filter(x => x.id !== v); store.set('shapes', SHAPES); if (o) toast(`Deleted “${o.name}”`); },
    bsave: () => {
      if (!builder || builder.iv.length < 2) return;
      const name = builder.name.trim() || ('Custom ' + (ARPS.length + 1));
      const iv = ['1'].concat(builder.iv);
      if (builder.editId) { const a = ARPS.find(x => x.id === builder.editId); a.name = name; a.iv = iv; regArp(a); S.arp = a.id; }
      else { const a = { id: 'u' + Date.now().toString(36), name, iv }; ARPS.push(a); regArp(a); S.arp = a.id; }
      store.set('arps', ARPS); builder = null; toast(`Saved “${name}”`);
    },
    bcancel: () => { S.arp = builder.prevArp; builder = null; },
    bedit: v => { const a = ARPS.find(x => x.id === v); builder = { name: a.name, iv: a.iv.filter(x => x !== '1'), prevArp: S.arp, editId: a.id }; syncDraft(); },
    bdel: v => { ARPS = ARPS.filter(x => x.id !== v); store.set('arps', ARPS); if (S.arp === v) S.arp = 'm7'; toast('Arpeggio deleted'); },
    // progressions
    pmode: v => { S.prog.mode = v; S.prog.items.forEach(it => it.iv = ivFor(it.semi)); },
    psev: v => { S.prog.sev = v === '1'; },
    ptrans: v => { const pc = (T.pc(S.prog.key) + +v + 12) % 12; S.prog.key = T.ROOTS[pc][0]; },
    padd: v => { const { semi, q } = parseSQ(v); pushHist(); const at = S.prog.items.length ? S.prog.sel + 1 : 0; S.prog.items.splice(at, 0, newItem(semi, q)); S.prog.sel = at; hearSQ(semi, q); },
    pnext: v => ACT.padd(v),
    psub: v => { const { semi, q } = parseSQ(v); pushHist(); const it = S.prog.items[S.prog.sel]; Object.assign(it, { semi, q, iv: ivFor(semi) }); delete it.vo; hearSQ(semi, q); },
    pbefore: v => {
      const { semi, q } = parseSQ(v); pushHist();
      const it = S.prog.items[S.prog.sel]; let nb = 2;
      if (it.b >= 2) { nb = Math.floor(it.b / 2); it.b -= nb; }   // steal half the time from the target chord
      S.prog.items.splice(S.prog.sel, 0, newItem(semi, q, nb)); S.prog.sel += 1; hearSQ(semi, q);
    },
    hear: v => { const { semi, q } = parseSQ(v); hearSQ(semi, q); return 'norender'; },
    psel: v => { S.prog.sel = +v; const it = S.prog.items[+v]; if (it && NOW.playing !== 'prog') A.play(vMidis(progVoicings()[+v]), S.inst); },
    pbeats: (v, el) => { pushHist(); S.prog.items[+el.dataset.i].b = +v; },
    pmove: v => { const [i, d] = v.split('|').map(Number), j = i + d, it = S.prog.items; if (j < 0 || j >= it.length) return; pushHist(); [it[i], it[j]] = [it[j], it[i]]; S.prog.sel = j; },
    pdel: v => { pushHist(); S.prog.items.splice(+v, 1); S.prog.sel = Math.max(0, Math.min(S.prog.sel, S.prog.items.length - 1)); },
    pundo: () => { if (hist.length) { S.prog.items = JSON.parse(hist.pop()); S.prog.sel = Math.min(S.prog.sel, Math.max(0, S.prog.items.length - 1)); } },
    pclear: () => { if (!S.prog.items.length) return; pushHist(); S.prog.items = []; S.prog.sel = 0; stopAll(); toast('Cleared — Undo brings it back'); },
    pplay: () => { playProg(); return 'norender'; },
    pvpick: () => { vpick = !vpick; },
    pvclose: () => { vpick = false; },
    pvreg: v => { pvReg = v; }, pvinv: () => { pvInv = !pvInv; },
    pvstep: v => { const n = S.prog.items.length; if (n) S.prog.sel = ((S.prog.sel + +v) % n + n) % n; ACT.pchord(); },
    pvset: v => { const it = S.prog.items[S.prog.sel]; if (!it) return; pushHist(); it.vo = Object.assign({}, it.vo, { [vKey()]: v }); A.play(v.split(',').map(Number).map((f, s) => f < 0 ? null : tuning().midi[s] + f).filter(x => x != null), S.inst); },
    pvauto: () => { const it = S.prog.items[S.prog.sel]; if (!it || !it.vo || !it.vo[vKey()]) return; pushHist(); it.vo = Object.assign({}, it.vo); delete it.vo[vKey()]; ACT.pchord(); },
    pvautoall: () => { pushHist(); S.prog.items.forEach(it => { if (it.vo) { it.vo = Object.assign({}, it.vo); delete it.vo[vKey()]; } }); },
    pchord: () => { const it = S.prog.items[S.prog.sel]; if (it) A.play(vMidis(progVoicings()[S.prog.sel]), S.inst); return 'norender'; },
    openchord: () => { const it = S.prog.items[NOW.idx >= 0 ? NOW.idx : S.prog.sel]; if (!it) return; S.root = chordRoot(it); S.chord = it.q; S.vsel = 0; go('chords'); },
    ptempo: v => { S.prog.tempo = +v; A.setTempo(+v); setText($('#ptv'), v); save(); return 'norender'; },
    ploop: () => { S.prog.loop = !S.prog.loop; },
    pbass: v => { S.prog.bass = v; if (v === 'off' && S.prog.follow === 'bass') S.prog.follow = 'chords'; if (v !== 'off' && !NOW.playing) { const it = S.prog.items[S.prog.sel]; if (it) { const sec = 60 / S.prog.tempo, t0 = A.now() + 0.05; bassEvents(it, S.prog.items[S.prog.sel + 1] || it, 4).forEach(e => A.pluck(e.m, t0 + e.at * sec, 0.85, true, e.len * sec * 0.95)); } } },
    pfollow: v => {
      if (v === 'bass' && S.prog.bass === 'off') { S.prog.bass = 'rootfifth'; S.prog.mtab = 'bass'; toast('Bass now plays root & fifth — pick another line under Mix & backing'); }
      if (v === 'run' && !runPart()) { const k = S.inst === 'keys' ? 'keys' : 'guitar'; Object.assign(S.prog.parts[k], { role: 'run', lead: 'arp' }); S.prog.mtab = k; toast(`${k === 'keys' ? 'Keys' : 'Guitar'} now plays arpeggios — change it under Mix & backing`); }
      S.prog.follow = v; NOW.lead = null;
    },
    mtab: v => { S.prog.mtab = v; },
    pbhear: () => { const i = NOW.idx >= 0 ? NOW.idx : S.prog.sel, it = S.prog.items[i]; if (!it) return 'norender'; const sec = 60 / S.prog.tempo, t0 = A.now() + 0.05;
      bassEvents(it, S.prog.items[(i + 1) % S.prog.items.length], it.b).forEach(e => A.withBus('bass~', () => A.pluck(e.m, t0 + e.at * sec, 0.85, true, e.len * sec * 0.95))); return 'norender'; },
    plrun: () => { const ci = NOW.idx >= 0 ? NOW.idx : S.prog.sel, L = leadFor(ci); A.seq(runSeqFor(ci, L.part), L.part, 0.18); return 'norender'; },
    preset: v => {
      const p = PRESETS[+v]; pushHist(); stopAll();
      S.prog.mode = p.mode; S.prog.items = p.items.map(([s, q, b]) => newItem(s, q, b)); S.prog.sel = 0; S.prog.from = p.name;
      S.prog.sev = p.items.some(([, q]) => T.CH[q].pcset.length > 3);
      let msg = `Loaded “${p.name}”`;
      if (S.prog.feel) {
        S.prog.tempo = p.feel.tempo; S.prog.bass = p.feel.bass; S.prog.parts.guitar.comp = p.feel.gc; S.prog.parts.keys.comp = p.feel.kc;
        const g = GROOVES.find(x => x.name === p.feel.g);
        if (g) { S.groove = clone(g); S.prog.mix.drums.m = false; } else S.prog.mix.drums.m = true;
        applyMix(); msg += ` · ${g ? g.name.toLowerCase() : 'no drums'}, ${p.feel.tempo} bpm`;
      }
      showPSec('p-prog'); toast(msg);
    },
    libappend: v => { const p = PRESETS[+v]; pushHist(); p.items.forEach(([s, q, b]) => S.prog.items.push(newItem(s, q, b))); toast(`Added “${p.name}” to the end`); },
    libhear: v => { auditionPreset(+v); return 'norender'; },
    libcat: v => { S.prog.libcat = v; },
    libq: v => { libQuery = v; UI.setProg({ library: PN.library(S, panelCtx()) }); return 'norender'; },
    pfeel: () => { S.prog.feel = !S.prog.feel; },
    // a link to a section ("Browse library"): show it (keeping the others) and bring it into view
    ptab: v => { showPSec(v); },
    // the section chips: each switches its section on or off; with none left the panel folds away
    ptog: v => toggleSec(S.prog.psel, v, () => true),
    dtab: v => toggleSec(dSel(S.view), v, () => true),
    dtog: () => {
      if (S.drawer !== 'min') { S.drawer = 'min'; return; }
      S.drawer = 'open';
      const cur = S.view === 'progressions' ? S.prog.psel : dSel(S.view);
      if (!cur.length) cur.push(S.view === 'progressions' ? 'p-prog' : (DTABS[S.view] || [[null]])[0][0]);
    },
    rig: () => { rigOpen = !rigOpen; },
    // a chord chip in the session strip: on the Progression page it selects the chord (again: its voicings);
    // on other pages it opens that chord's voicings straight away
    sgo: v => {
      const i = +v, P = S.prog, can = S.inst !== 'keys';
      if (S.view === 'progressions') { if (P.sel === i && can) vpick = !vpick; else ACT.psel(v); }
      else if (!can) { P.sel = i; go('progressions'); }
      else { vpick = !(vpick && P.sel === i); P.sel = i; }
    },
    sadd: () => { vpick = false; showPSec('p-build'); go('progressions'); },
    nav: v => {
      vpick = false;
      if (v === 'library') { S.prog.psel = LIBSECS.slice(); S.prog.ptab = 'p-lib'; S.drawer = 'open'; go('progressions'); }
      else { if (v === 'progressions' && libLens()) { S.prog.psel = ['p-prog', 'p-mix']; S.prog.ptab = 'p-prog'; } go(v); }
    },
    sopen: () => { vpick = false; if (!S.prog.items.length) showPSec('p-build'); go('progressions'); },
    mixv: (v, el) => { const b = el.dataset.bus; if (b === 'master') S.prog.mix.master = v / 100; else S.prog.mix[b].v = v / 100; applyMix(); setText(el.closest('.strip').querySelector('.mv'), v); save(); return 'norender'; },
    mixm: v => { S.prog.mix[v].m = !S.prog.mix[v].m; applyMix(); },
    mixs: v => { S.prog.mix[v].s = !S.prog.mix[v].s; applyMix(); },
    mixreset: () => { S.prog.mix = clone(DEF.prog.mix); applyMix(); },
    pgroove: v => { const g = v[0] === 'g' ? GROOVES[+v.slice(1)] : v[0] === 's' ? SGROOVES[+v.slice(1)] : null; if (g) { S.groove = clone(g); TRACKS.forEach(([id]) => { if (!S.groove.tracks[id]) S.groove.tracks[id] = Array(S.groove.steps).fill(0); }); if (NOW.playing === 'prog') { stopAll(); toast('Groove changed — press Play to restart'); } } },
    goedit: () => { go('rhythm'); },
    sndp: v => { const [part, id] = v.split('|'); S.sound[part] = A.soundDefaults(part, id); applySound(); if (NOW.playing === 'prog') warmPlan(); hearSound(part); },
    sndv: (v, el) => { const part = el.dataset.part; S.sound[part][el.dataset.k] = +v; A.setSound(part, S.sound[part]); setText(el.parentNode.querySelector('b'), v); save(); return 'norender'; },
    sndhear: v => { hearSound(v); return 'norender'; },
    sndreset: v => { S.sound[v] = A.soundDefaults(v, S.sound[v].preset); applySound(); hearSound(v); },
    sndname: v => { soundName = v; return 'norender'; },
    sndsave: v => {
      const name = soundName.trim() || `My ${v} ${USOUNDS.filter(u => u.part === v).length + 1}`;
      const ex = USOUNDS.findIndex(u => u.part === v && u.name === name), rec = { name, part: v, s: clone(S.sound[v]) };
      if (ex >= 0) USOUNDS[ex] = rec; else USOUNDS.push(rec);
      store.set('sounds', USOUNDS); soundName = ''; toast(`Saved “${name}”`);
    },
    sndload: v => { const u = USOUNDS[+v]; if (!u) return; S.sound[u.part] = Object.assign(A.soundDefaults(u.part, u.s.preset), clone(u.s)); applySound(); hearSound(u.part); },
    snddel: v => { const u = USOUNDS.splice(+v, 1)[0]; store.set('sounds', USOUNDS); if (u) toast(`Deleted “${u.name}”`); },
    gsnd: v => { S.sound.drums = A.soundDefaults('drums', v); applySound(); hearSound('drums'); },
    pname: v => { progName = v; return 'norender'; },
    psave: () => {
      if (!S.prog.items.length) { toast('Add some chords first'); return; }
      const name = progName.trim() || `${T.pretty(S.prog.key)} progression ${PROGS.length + 1}`;
      const ex = PROGS.findIndex(p => p.name === name), rec = { name, key: S.prog.key, mode: S.prog.mode, items: clone(S.prog.items), tempo: S.prog.tempo };
      if (ex >= 0) PROGS[ex] = rec; else PROGS.push(rec);
      store.set('progs', PROGS); progName = ''; toast(`Saved “${name}”`);
    },
    pload: v => { const p = PROGS[+v]; pushHist(); stopAll(); Object.assign(S.prog, { key: p.key, mode: p.mode, items: clone(p.items), tempo: p.tempo || S.prog.tempo, sel: 0 }); PARTS.forEach(([k]) => { if (S.prog.items.some(it => R.hasHits(it.rh && it.rh[k]))) S.prog.parts[k].comp = 'custom'; }); },
    pdelsaved: v => { PROGS.splice(+v, 1); store.set('progs', PROGS); },
    // rhythm
    gplay: () => { playGroove(); return 'norender'; },
    gtempo: v => { S.gtempo = +v; A.setTempo(+v); setText($('#gtv'), v); save(); return 'norender'; },
    gswing: (v, el) => { S.groove.swing = +v / 100; setText(el.nextElementSibling, v + '%'); save(); return 'norender'; },
    gkit: v => { S.gkit = v; },
    gsteps: v => { const n = +v, g = S.groove; if (g.steps === n) return; TRACKS.forEach(([id]) => { const a = g.tracks[id]; g.tracks[id] = Array.from({ length: n }, (_, i) => a[Math.round(i * g.steps / n)] || 0); }); g.steps = n; },
    gclear: () => { TRACKS.forEach(([id]) => S.groove.tracks[id] = Array(S.groove.steps).fill(0)); S.groove.name = 'New groove'; S.groove.feel = 'Your groove'; },
    gpreset: v => { const g = clone(GROOVES[+v]); S.groove = g; S.gtempo = g.tempo; },
    step: v => { const [id, i] = v.split('|'); const a = S.groove.tracks[id]; a[+i] = (a[+i] + 1) % 3; if (a[+i]) A.hit(id, 0, a[+i] === 2 ? 1 : 0.6); renderSeq(); save(); return 'norender'; },
    audition: v => { A.hit(v, 0, 1); return 'norender'; },
    gname: v => { grooveName = v; return 'norender'; },
    gsave: () => { const name = grooveName.trim() || S.groove.name; const rec = clone(S.groove); rec.name = name; rec.tempo = S.gtempo; const ex = SGROOVES.findIndex(x => x.name === name); if (ex >= 0) SGROOVES[ex] = rec; else SGROOVES.push(rec); S.groove.name = name; store.set('grooves', SGROOVES); grooveName = ''; toast(`Saved “${name}”`); },
    gload: v => { const g = clone(SGROOVES[+v]); TRACKS.forEach(([id]) => { if (!g.tracks[id]) g.tracks[id] = Array(g.steps).fill(0); }); S.groove = g; S.gtempo = g.tempo || S.gtempo; },
    gdel: v => { SGROOVES.splice(+v, 1); store.set('grooves', SGROOVES); },
    ...PART_ACT,
    goprog: () => { S.prog.mix.drums.m = false; applyMix(); go('progressions'); }
  };
  function hearSQ(semi, q) {
    const root = T.spell(S.prog.key, ivFor(semi)), pc = T.pc(root);
    const v = S.inst === 'keys' ? T.keyVoicings(pc, q)[0] : guitarVoicings(pc, q, { inv: false, open: true, mask: null })[0];
    if (v) A.play(vMidis(v), S.inst);
  }
  function syncDraft() {
    T.prepChord({ id: 'udraft', sym: ' (draft)', name: builder.name || 'draft', g: 'Draft', iv: ['1'].concat(builder.iv), opt: [] });
    S.arp = 'udraft';
  }
  function previewCurrent(kind) {
    // brief audible feedback when the root or quality changes
    if (S.view === 'chords') setTimeout(playVoicing, 0);
    else if (kind === 'arp' && S.view === 'arpeggios') setTimeout(() => { if (!NOW.playing) playRun('arp', true, true); }, 0);
  }
  function toggleSec(cur, v, emptyHides) {
    if (S.drawer === 'min') { if (!cur.includes(v)) cur.push(v); S.drawer = 'open'; scrollToSec = v; return; }
    const i = cur.indexOf(v);
    if (i >= 0) { cur.splice(i, 1); if (!cur.length && emptyHides()) S.drawer = 'min'; }
    else { cur.push(v); scrollToSec = v; }
  }
  function showPSec(v) { const P = S.prog; P.ptab = v; if (!P.psel.includes(v)) P.psel.push(v); S.drawer = 'open'; scrollToSec = v; }
  function go(v) { if (location.hash !== '#' + v) location.hash = v; S.view = v; }
