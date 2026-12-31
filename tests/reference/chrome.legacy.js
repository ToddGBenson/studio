// The page chrome's data and layout sums, as they were in app.js before they moved to src/chrome.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, M, T, PG, SH, PN, ACTS, UI, $, document, matchMedia, innerHeight, getComputedStyle, requestAnimationFrame, NOW, buildPlan, DATA.
// The lines down to the first blank line stand in for the old file's short helpers.
  const { KEYMODES, LEADS, PSECTIONS, BUSES, PARTS, DTABS } = DATA;
  const tuning = () => SH.tuningOf(S);
  const chordRoot = it => PG.chordRoot(S.prog.key, it);
  const pctx = () => ({ prog: S.prog, inst: S.inst, tuning: tuning(), guitarTuning: S.tun.guitar, frets: S.frets });
  const progVoicings = () => PG.progVoicings(pctx());
  const vKey = () => PG.vKey(pctx());
  const runPart = () => PG.runPart(pctx());
  const partChord = (part, ci, pv) => PG.partChord(pctx(), part, ci, pv);
  const modeName = PN.modeName;
  const scaleSys = () => SH.scaleSys(S), scalePosList = () => SH.scalePosList(S), arpCells = () => SH.arpCells(S);

  const APPQ = matchMedia('(min-width: 900px) and (min-height: 560px)');
  const drawerFrac = () => S.dh || (innerHeight < 820 ? 0.3 : 0.36);
  function fitNeck(dragPx) {
    const w = $('#instwrap'), b = document.body;
    if (!APPQ.matches) { b.style.removeProperty('--nh'); b.style.removeProperty('--dhpx'); return; }
    const H = innerHeight, hid = dragPx == null ? S.drawer === 'min' : false;
    const bar = $('#dgrip').offsetHeight + $('.dtop').offsetHeight + 1;
    const above = $('#session').offsetHeight;   // the rail is beside the column, not above it
    const st = $('.stage'), kids = [...st.children].filter(x => x.offsetParent !== null || x === w);
    const cs = getComputedStyle(st), content = Math.round(kids[kids.length - 1].getBoundingClientRect().bottom - kids[0].getBoundingClientRect().top + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom));
    const rest = content - (S.view === 'rhythm' ? 0 : w.offsetHeight);   // the stage without the neck
    let nh = 0;
    if (S.view !== 'rhythm') {
      const sv = w.querySelector(S.inst === 'keys' ? '#keys svg' : '#neck svg'), vb = sv && sv.viewBox.baseVal;
      const natural = vb && vb.width ? Math.round(Math.max(760, w.clientWidth) * vb.height / vb.width) : 330;
      const want = hid ? bar : Math.max(bar + 120, dragPx != null ? dragPx : Math.round(H * drawerFrac()));
      nh = Math.max(120, Math.min(natural, hid ? 460 : 400, H - above - rest - want));
      b.style.setProperty('--nh', nh + 'px');
    } else b.style.removeProperty('--nh');
    const stageH = S.view === 'rhythm' ? Math.min(content, Math.round(H * 0.62)) : rest + nh;
    // open: the panel takes every pixel the stage doesn't need; hidden: just its tab bar
    b.style.setProperty('--dhpx', Math.max(hid ? bar : bar + 100, hid ? bar : H - above - stageH) + 'px');
  }
  const libLens = () => ACTS.libLens(S);
  function renderCtx() {
    if (S.inst === 'keys') M.rigOpen = false;
    const t = tuning();
    UI.setRig({ lens: libLens() ? 'library' : S.view, inst: S.inst, open: M.rigOpen, tuningName: t.name, tuningId: S.tun[S.inst] || t.id, frets: S.frets, lefty: !!S.lefty,
      tunings: S.inst === 'keys' ? [] : T.TUNINGS[S.inst].map(x => [x.id, `${x.name} · ${x.notes.map(n => n.replace(/-?\d/, '')).join(' ')}`]) });
  }
  function renderSession() {
    const P = S.prog, page = S.view === 'progressions', can = S.inst !== 'keys';
    let fit = null;
    if (S.view === 'scales') { const sc = T.SC[S.scale], r = T.pc(S.root); fit = new Set(sc.semis.map(x => (x + r) % 12)); }
    const chords = P.items.map(it => {
      const r = chordRoot(it), ch = T.CH[it.q], pc = T.pc(r);
      return { numeral: T.numeral(it.iv, it.q), name: T.chordName(r, it.q), fits: fit ? ch.pcset.every(x => fit.has((x + pc) % 12)) : null, own: can && !!(it.vo && it.vo[vKey()]) };
    });
    const rp = runPart(), rpLabel = rp ? (LEADS.find(l => l[0] === P.parts[rp].lead) || LEADS[0])[1].toLowerCase() : 'arpeggios';
    UI.setSession({ chords, summary: chords.length ? `${T.pretty(P.key)} ${modeName(P.mode)} · ${P.tempo} bpm` : 'no chords yet',
      scaleName: fit ? T.pretty(S.root) + ' ' + T.SC[S.scale].name : '', sel: P.sel, now: NOW.idx, playing: NOW.playing === 'prog', loop: !!P.loop,
      page, follow: P.follow === 'run' || P.follow === 'bass' ? P.follow : 'chords', followOpts: [['chords', 'chords'], ['run', rpLabel], ['bass', 'bass line']],
      pop: M.vpick && can && P.items[P.sel] ? P.sel : -1, canVoice: can });
  }
  const dSel = view => PN.dSel(S, view);
  const secSel = id => S.view === 'progressions' ? '#' + id : `#panel section[data-tab="${id}"]`;
  function renderDrawer() {
    const p = $('#panel');
    S.drawer = S.drawer || 'open';
    if (S.drawer === 'tall') { S.drawer = 'open'; S.dh = 0.54; }   // older saved setting
    const hid = S.drawer === 'min';
    document.body.classList.toggle('dr-min', hid);
    $('#dgrip').setAttribute('aria-valuenow', String(Math.round((hid ? 0 : drawerFrac()) * 100)));
    const chipB = (action, id, label, on) => ({ action, id, label, on: !!on });
    let h;
    if (S.view === 'progressions') {
      const P = S.prog;
      h = PSECTIONS.map(([id, l]) => chipB('ptog', id, l, P.psel.includes(id)));
    } else {
      const secs = [...p.querySelectorAll('section[data-tab]')], have = new Set(secs.map(x => x.dataset.tab));
      const list = (DTABS[S.view] || []).filter(([id]) => have.has(id)), cur = dSel(S.view);
      h = list.map(([id, l]) => chipB('dtab', id, l, cur.includes(id)));
    }
    if (M.scrollTo) { const el = document.querySelector(secSel(M.scrollTo)); M.scrollTo = null; if (el && !hid) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); }
    UI.setPanel({ chips: h, hidden: hid });
  }
  function renderRoots() {
    if (S.view === 'rhythm') { UI.setRoots({ show: false, label: 'Root', roots: [], selects: [] }); return; }
    const cur = S.view === 'progressions' ? S.prog.key : S.root, cpc = T.pc(cur);
    UI.setRoots({ show: true, label: S.view === 'progressions' ? 'Key' : 'Root', selects: railSelects(),
      roots: T.ROOTS.map((names, pc) => {
        const on = pc === cpc;
        return { pc, name: T.pretty(on ? cur : names[0]), on, alt: names.length > 1, title: names.map(T.pretty).join(' / ') + (names.length > 1 && on ? ' — click again to switch spelling' : '') };
      }) });
  }
  // the choices that change the neck, in one line right above it
  function railSelects() {
    const out = [], f = (field, x) => out.push(Object.assign({ field }, x)), gtr = S.inst !== 'keys';
    const sel = (id, options, value, action) => ({ id, action, value, options });   // a dropdown for the Roots component
    const frs = c => { const fr = c.map(x => x[1]); return `frets ${Math.min(...fr)}–${Math.max(...fr)}`; };
    if (S.view === 'chords') {
      const groups = {}; T.CHORDS.forEach(c => (groups[c.g] = groups[c.g] || []).push([c.id, T.pretty(S.root) + c.sym + ' · ' + c.name]));
      f('Chord', sel('rchord', Object.entries(groups).map(([label, items]) => ({ label, items })), S.chord, 'chord'));
    } else if (S.view === 'scales') {
      const groups = {}; T.SCALES.forEach(x => (groups[x.g] = groups[x.g] || []).push([x.id, x.name]));
      f('Scale', sel('rscale', Object.entries(groups).map(([label, items]) => ({ label, items })), S.scale, 'scale'));
      if (gtr) {
        const pl = scalePosList(), sys = scaleSys();
        f(sys === 'caged' ? 'CAGED shape' : sys === 'segovia' ? 'Fingering' : 'Position', sel('rspos', [['all', 'Whole neck']].concat(pl.map((p, i) => [String(i), `${p.short || i + 1} · ${frs(p.cells)}`]), [['range', 'Fret range']]), S.spos, 'spos'));
      }
    } else if (S.view === 'arpeggios') {
      const groups = {}; T.CHORDS.forEach(c => (groups[c.g] = groups[c.g] || []).push([c.id, T.pretty(S.root) + c.sym]));
      if (M.arps.length) groups['Your arpeggios'] = M.arps.map(x => [x.id, x.name]);
      if (S.arp === 'udraft') groups['Draft'] = [['udraft', 'Draft (being built)']];
      f('Arpeggio', sel('rarp', Object.entries(groups).map(([label, items]) => ({ label, items })), S.arp, 'arp'));
      if (gtr) { const ws = arpCells().ws || []; f('Position', sel('rapos', [['all', 'Whole neck']].concat(ws.map((c, i) => [String(i), `${i + 1} · ${frs(c)}`])), S.apos, 'apos')); }
    } else if (S.view === 'progressions') {
      f('Mode', sel('rmode', KEYMODES.map(k => [k[0], k[1]]), S.prog.mode, 'pmode'));
    }
    return out;
  }
  function progSong() {
    const P = S.prog, g = S.groove, pv = progVoicings(), M = P.mix;
    const anySolo = BUSES.some(([b]) => M[b].s), on = b => !M[b].m && (!anySolo || M[b].s);
    buildPlan();
    return { title: P.from || 'Studio progression', tempo: P.tempo, plan: NOW.plan,
      chords: P.items.map((it, ci) => ({ name: T.chordName(chordRoot(it), it.q), beats: it.b, held: partChord('keys', ci, pv) })),
      parts: PARTS.map(([part, label]) => ({ part, label, on: P.parts[part].role !== 'off' && on(part) })),
      bassOn: P.bass !== 'off' && on('bass'), drums: { on: on('drums'), steps: g.steps, swing: g.swing || 0, tracks: g.tracks } };
  }
  const exportBase = () => { const P = S.prog; return `${P.from || 'Progression'} - ${T.pretty(P.key)} ${modeName(P.mode)} ${P.tempo} bpm`; };   // from exportProg
