// The data for the lower panels, as it was in app.js before it moved to src/panels.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, T, A, D, R, PG, SH, STG, UI, document, NOW, ARPS, PROGS, SGROOVES, USOUNDS, SHAPES, builder, hist,
// pvReg, pvInv, libQuery0, progName, grooveName, soundName, shapeName, DATA.
// Only change from the original: libQuery starts from libQuery0 (it was '' until typed into).
  const { KIT, PERC, GROOVES, PRESETS, CATS, KEYMODES, MAJORLIKE, BASSLINES, LEADS, PLAYS, playsOf, LPATS, LRATES, COMPS, PSECTIONS, BUSES, DTABS, SYSTEMS } = DATA;
  const tuning = () => SH.tuningOf(S);
  const rootPc = () => T.pc(S.root);
  const ivFor = semi => PG.ivFor(S.prog.mode, semi);
  const chordRoot = it => PG.chordRoot(S.prog.key, it);
  const ctxMap = STG.ctxMap;
  const guitarVoicings = (pc, q, o) => PG.guitarVoicings(pctx(), pc, q, o);
  const stringSets = () => STG.stringSets(S), REG = STG.REG, inReg = STG.inReg, chordList = () => STG.chordList(S);
  const pctx = () => ({ prog: S.prog, inst: S.inst, tuning: tuning(), guitarTuning: S.tun.guitar, frets: S.frets });
  const dia = () => PG.dia(S.prog), tri = () => PG.tri(S.prog);
  const suggestNext = it => PG.suggestNext(S.prog, it), substitutes = it => PG.substitutes(S.prog, it);
  const progVoicings = () => PG.progVoicings(pctx());
  const vKey = () => PG.vKey(pctx());
  const customNote = part => PG.customNote(S.prog.parts[part]);
  const scaleSys = () => SH.scaleSys(S), scalePosList = () => SH.scalePosList(S), scaleCells = () => SH.scaleCells(S), arpCells = () => SH.arpCells(S);
  const shapesData = kind => SH.shapeList(S, kind, SHAPES, shapeName);
  function dSel(view) {
    S.dsel = S.dsel || {};
    if (!Array.isArray(S.dsel[view])) S.dsel[view] = S.dtab && S.dtab[view] ? [S.dtab[view]] : [(DTABS[view] || [[null]])[0][0]];   // older saves: one tab
    return S.dsel[view];
  }
  // chord / arpeggio types grouped by family, as chip data
  function qualityGroups(cur, withCustom) {
    const groups = {};
    T.CHORDS.forEach(c => (groups[c.g] = groups[c.g] || []).push(c));
    if (withCustom) ARPS.forEach(x => (groups['Your arpeggios'] = groups['Your arpeggios'] || []).push(T.CH[x.id]));
    return Object.entries(groups).map(([label, cs]) => ({ label, items: cs.map(c => ({ value: c.id, label: c.g === 'Your arpeggios' ? c.name : T.pretty(S.root) + c.sym, on: cur === c.id, title: c.name })) }));
  }

  // everything the Chords page's panel shows, as data for the ChordsPanel component
  function panelChords() {
    const list = chordList(), ch = T.CH[S.chord], ctx = ctxMap(S.root, ch.iv), t = tuning(), fretted = S.inst !== 'keys';
    const o = { active: true, shown: dSel('chords').slice(), groups: qualityGroups(S.chord, false), fretted, regions: [], sets: [], inv: !!S.inv, open: !!S.open, ghost: !!S.ghost,
      tuningName: t.name, chordName: T.chordName(S.root, S.chord), fits: T.fitScales(S.chord).map(x => ({ value: x.id, label: T.pretty(S.root) + ' ' + x.name, on: false })) };
    if (fretted) {
      o.regions = REG.map(([v, l]) => ({ value: v, label: l, on: S.reg === v }));
      o.sets = [{ value: 'all', label: 'Any', on: S.sset === 'all' }].concat(stringSets().map(x => ({ value: x.id, label: x.lab, on: S.sset === x.id })));
      const names = t.notes.map(n => T.pretty(n.replace(/-?\d/, '')));
      o.cards = list.map((v, i) => {
        const labs = v.frets.map((f, s) => { if (f < 0) return ''; const info = ctx.get((t.midi[s] + f) % 12); return S.lab === 'note' ? T.pretty(info.n) : S.lab === 'fing' ? String(v.fingers[s] || '') : T.prettyIv(info.iv); });
        const ks = v.frets.map((f, s) => f < 0 ? '' : ctx.get((t.midi[s] + f) % 12).k);
        const slash = v.bass !== rootPc() ? ' /' + T.pretty(ctx.get(v.bass).n) : '';
        return { value: String(i), on: i === S.vsel, aria: 'Voicing ' + (i + 1), html: D.diagram(v, labs, ks, names), label: (v.pos === 0 ? 'Open' : 'Fret ' + v.pos) + slash, small: v.frets.map(f => f < 0 ? 'x' : f).join(v.frets.some(f => f > 9) ? '-' : '') };
      });
    } else {
      const cur = (list.find(x => x.id === S.kv) || list[0] || {}).id;
      o.cards = list.map(v => ({ value: v.id, on: v.id === cur, html: D.miniKeys(v.notes.map(n => ({ m: n.m, k: T.kOf(n.iv) }))), label: v.name, small: v.notes.map(n => T.pretty(T.spell(S.root, n.iv))).join(' ') }));
    }
    return o;
  }

  // everything the Scales page's panel shows, as data for the ScalesPanel component
  function panelScales() {
    const sc = T.SC[S.scale], groups = {}, fretted = S.inst !== 'keys', guitar = S.inst === 'guitar';
    T.SCALES.forEach(x => (groups[x.g] = groups[x.g] || []).push([x.id, x.name]));
    const o = { active: true, shown: dSel('scales').slice(), rootName: T.pretty(S.root), scaleName: sc.name, scale: S.scale, fretted, guitar,
      scaleGroups: Object.entries(groups).map(([label, items]) => ({ label, items })),
      modes: T.MODES.map(m => ({ value: m.id, label: m.name.replace(/ \(.*\)/, '').replace('Natural minor', 'Aeolian').replace('Major', 'Ionian'), on: S.scale === m.id })),
      systems: [], overlay: null, systemNote: '', positionKind: '', positions: [], range: null, saved: shapesData('scale') };
    if (fretted) {
      const pl = scaleCells().pl || scalePosList(), ps = pl.map(p => p.cells), sys = scaleSys(), std = tuning().id === 'std';
      o.positionKind = sys === 'caged' ? 'CAGED shapes' + (sc.semis.includes(3) && !sc.semis.includes(4) ? ' (minor forms)' : '') : sys === 'segovia' ? 'Segovia fingerings' : sc.parent ? 'pentatonic box' : sc.iv.length >= 6 ? '3 notes per string' : '2 notes per string';
      o.systems = SYSTEMS.map(([v, l, d]) => ({ value: v, label: l, title: d, on: sys === v, disabled: v === 'caged' && !std }));
      o.overlay = sys !== 'nps' ? !!S.sov : null;
      o.systemNote = (SYSTEMS.find(x => x[0] === sys) || SYSTEMS[0])[2] + '.'
        + (sys === 'caged' ? ' Pick Whole neck to see all five boxes laid over the scale; pick a shape to see its chord form glow inside it.' : sys === 'segovia' ? ' The line shows the path up the strings, where to shift.' + (ps.length ? '' : ' None fits this root on ' + S.frets + ' frets — try more frets.') : '')
        + (!std ? ' CAGED needs standard tuning.' : '');
      o.positions = [{ value: 'all', label: 'Whole neck', on: S.spos === 'all' }]
        .concat(ps.map((c, i) => { const fr = c.map(x => x[1]); return { value: String(i), label: pl[i].short ? pl[i].short : String(i + 1), small: `fr ${Math.min(...fr)}–${Math.max(...fr)}`, on: S.spos === String(i), title: pl[i].name || undefined }; }),
          [{ value: 'range', label: 'Fret range', on: S.spos === 'range' }]);
      if (S.spos === 'range') o.range = { start: S.rstart, width: S.rwidth, maxStart: S.frets - 3 };
    }
    // the modes that share these notes
    o.relatives = [];
    if (sc.mode !== undefined) {
      const mp = T.modeParent(S.root, S.scale), parent = mp ? mp.parent : S.root;
      o.relatives = T.MODES.map(m => { const r = T.spell(parent, T.SC.ionian.iv[m.mode]); return { value: r + '|' + m.id, label: T.pretty(r) + ' ' + m.name.replace(/ \(.*\)/, ''), on: m.id === S.scale }; });
    }
    const dchips = ds => ds.map(d => { const r = T.spell(S.root, d.iv); return { value: r + '|' + d.q, numeral: T.numeral(d.iv, d.q), name: T.chordName(r, d.q) }; });
    o.triads = dchips(T.diatonic(S.scale, false)); o.sevenths = dchips(T.diatonic(S.scale, true));
    const steps = sc.semis.map((x, i) => ((sc.semis[(i + 1) % sc.semis.length] - x + 12) % 12 || 12)).map(x => x === 1 ? 'H' : x === 2 ? 'W' : x === 3 ? 'W+H' : x + 'st');
    o.formula = sc.iv.map((iv, i) => ({ k: T.kOf(iv), iv: T.prettyIv(iv), step: i < steps.length ? steps[i] : '' }));
    return o;
  }

  const IVS = ['b2', '2', 'b3', '3', '4', '#4', 'b5', '5', '#5', '6', 'bb7', 'b7', '7', 'b9', '9', '#9', '11', '#11', 'b13', '13'];
  // everything the Arpeggios page's panel shows, as data for the ArpsPanel component
  function panelArps() {
    const fretted = S.inst !== 'keys';
    const o = { active: true, shown: dSel('arpeggios').slice(), groups: qualityGroups(S.arp, true), fretted, positions: [], widths: [], builder: null,
      own: ARPS.map(a => ({ id: a.id, name: a.name, ivs: a.iv.map(T.prettyIv).join(' ') })), saved: shapesData('arp') };
    if (fretted) {
      o.positions = [{ value: 'all', label: 'Whole neck', on: S.apos === 'all' }].concat(arpCells().ws.map((c, i) => { const fr = c.map(x => x[1]); return { value: String(i), label: String(i + 1), small: `fr ${Math.min(...fr)}–${Math.max(...fr)}`, on: S.apos === String(i) }; }));
      o.widths = [3, 4, 5, 6].map(w => ({ value: String(w), label: (w + 1) + ' frets', on: +S.aw === w }));
    }
    if (builder) {
      const same = builder.iv.length > 1 ? T.identify(['1'].concat(builder.iv).map(T.semi)) : null;
      o.builder = { editing: !!builder.editId, name: builder.name, canSave: builder.iv.length >= 2,
        ivs: IVS.map(iv => ({ value: iv, label: T.prettyIv(iv), on: builder.iv.includes(iv) })),
        note: builder.iv.length ? `Notes on ${T.pretty(S.root)}: ${['1'].concat(builder.iv).map(iv => T.pretty(T.spell(S.root, iv))).join(' · ')}${same ? ` — same notes as ${T.chordName(S.root, same.id)}` : ''}` : 'Choose at least two intervals.' };
    }
    return o;
  }

  const ivForMode = (semi, mode) => { const sc = T.SC[(KEYMODES.find(k => k[0] === mode) || KEYMODES[0])[2]], i = sc.semis.indexOf(semi); return i >= 0 ? sc.iv[i] : T.DEFAULT_IV[semi]; };
  const modeName = m => (KEYMODES.find(k => k[0] === m) || KEYMODES[0])[1].toLowerCase();
  let libQuery = libQuery0;

  // the voicing pop-up, as data for the VoicePop component
  function voicePop() {
    const P = S.prog, i = P.sel, it = P.items[i]; if (!it || S.inst === 'keys') return { open: false };
    const r = chordRoot(it), pc = T.pc(r), ch = T.CH[it.q], ctx = ctxMap(r, ch.iv), t = tuning(), cur = progVoicings()[i], own = !!(it.vo && it.vo[vKey()]);
    const list = guitarVoicings(pc, it.q, { inv: pvInv, open: true, mask: null }).filter(v => inReg(v, pvReg));
    const curF = cur ? cur.frets.join(',') : '', names = t.notes.map(n => T.pretty(n.replace(/-?\d/, '')));
    const card = v => {
      const labs = v.frets.map((f, s) => { if (f < 0) return ''; const info = ctx.get((t.midi[s] + f) % 12); return S.lab === 'note' ? T.pretty(info.n) : S.lab === 'fing' ? String(v.fingers[s] || '') : T.prettyIv(info.iv); });
      const ks = v.frets.map((f, s) => f < 0 ? '' : ctx.get((t.midi[s] + f) % 12).k), fs = v.frets.join(',');
      const slash = v.bass !== pc ? ' /' + T.pretty(ctx.get(v.bass).n) : '', where = v.pos === 0 ? 'Open' : 'Fret ' + v.pos;
      return { value: fs, on: fs === curF, aria: where + ' voicing', html: D.diagram(v, labs, ks, names), label: where + slash, small: v.frets.map(f => f < 0 ? 'x' : f).join(v.frets.some(f => f > 9) ? '-' : '') };
    };
    const seen = new Set();
    return { open: true, chordName: T.chordName(r, it.q), where: `chord ${i + 1} of ${P.items.length} · ${t.name} ${S.inst}`, own, anyOwn: P.items.some(x => x.vo && x.vo[vKey()]),
      canUndo: !!hist.length, regions: REG.map(([v, l]) => ({ value: v, label: l, on: pvReg === v })), inv: !!pvInv,
      cards: list.map(card).filter(c => !seen.has(c.value) && seen.add(c.value)), foot: S.view !== 'progressions' };
  }
  // everything the Progression page's panel shows, as data for the ProgPanel component
  function panelProg() {
    const P = S.prog;
    return { active: true, shown: PSECTIONS.map(x => x[0]).filter(id => P.psel.includes(id)), now: NOW.idx,
      timeline: progTimeline(), mix: progMix(), ideas: progIdeas(), build: progBuild(), library: progLibrary(), saved: progSaved() };
  }

  function progTimeline() {
    const P = S.prog, pv = progVoicings(), bars = P.items.reduce((a, b) => a + b.b, 0) / 4, t = tuning();
    return { sel: P.sel, canUndo: !!hist.length,
      summary: `${P.items.length} chord${P.items.length === 1 ? '' : 's'} · ${bars} bar${bars === 1 ? '' : 's'} in ${T.pretty(P.key)} ${modeName(P.mode)}${P.from ? ` · from “${P.from}”` : ''}`,
      cards: P.items.map((it, i) => {
        const r = chordRoot(it), v = pv[i], ctx = ctxMap(r, T.CH[it.q].iv);
        let mini = '';
        if (v && it.b >= 4) {
          if (S.inst === 'keys') mini = D.miniKeys(v.notes.map(n => ({ m: n.m, k: T.kOf(n.iv) })));
          else mini = D.diagram(v, v.frets.map((f, s) => f < 0 ? '' : S.lab === 'fing' ? String(v.fingers[s] || '') : S.lab === 'note' ? T.pretty(ctx.get((t.midi[s] + f) % 12).n) : T.prettyIv(ctx.get((t.midi[s] + f) % 12).iv)), v.frets.map((f, s) => f < 0 ? '' : ctx.get((t.midi[s] + f) % 12).k));
        }
        return { name: T.chordName(r, it.q), numeral: T.numeral(it.iv, it.q), beats: it.b, own: !!(it.vo && it.vo[vKey()]) && S.inst !== 'keys', mini };
      }) };
  }

  // the custom chord rhythm: one box per 16th note, a block per chord, for the whole progression
  const rhythmOf = (it, part) => R.fitPattern(it.rh && it.rh[part], it.b);
  function rhythmGrid(part) {
    const P = S.prog;
    return { x: part[0], title: part === 'keys' ? 'Keys' : 'Guitar', grid: R.GRID,
      blocks: P.items.map((it, ci) => ({ numeral: T.numeral(it.iv, it.q), name: T.chordName(chordRoot(it), it.q), on: ci === P.sel, pat: rhythmOf(it, part).slice() })),
      fills: COMPS.filter(c => c[0] !== 'custom').map(([v, l]) => ({ value: v, label: l.split(' · ')[0], on: false, title: `Write out ${l} on the grid, to edit` })) };
  }
  function progMix() {
    const P = S.prog, M = P.mix, anySolo = BUSES.some(([b]) => M[b].s), tab = P.mtab;
    const partSub = k => { const c = P.parts[k]; return c.role === 'off' ? 'sitting out' : c.role === 'run' ? (LEADS.find(l => l[0] === c.lead) || LEADS[0])[1] : (COMPS.find(x => x[0] === c.comp) || COMPS[0])[1].split(' · ')[0]; };
    const subs = { guitar: partSub('guitar'), keys: partSub('keys'), bass: (BASSLINES.find(b => b[0] === P.bass) || ['', 'Off'])[1].split(' · ')[0], drums: S.groove.name };
    const strip = (b, l) => {
      const ch = b === 'master' ? null : M[b], v = b === 'master' ? M.master : ch.v;
      return { bus: b, label: l, value: Math.round(v * 100), master: !ch, silent: !!(ch && (ch.m || (anySolo && !ch.s))), sel: b === tab, mute: !!(ch && ch.m), solo: !!(ch && ch.s), sub: ch ? subs[b] || '' : 'all parts' };
    };
    let body;
    if (tab === 'guitar' || tab === 'keys') {
      const c = P.parts[tab], nm = tab === 'keys' ? 'keys' : 'guitar', lead = (LEADS.find(l => l[0] === c.lead) || LEADS[0])[1];
      body = { kind: 'part', x: tab[0], role: c.role, plays: PLAYS.map(([v, l]) => ({ value: v, label: l, on: playsOf(c) === v })),
        comps: COMPS.map(([v, l]) => ({ value: v, label: l.split(' · ')[0], on: c.comp === v, title: l })),
        compNote: `${tab === 'keys' ? 'Keys comp the changes in a mid-register voicing' : 'Guitar strums the changes'}${S.inst === tab ? ', using the voice-led shapes shown on the ' + (tab === 'keys' ? 'keyboard' : 'neck') : ''}. ${c.comp === 'custom' ? 'Draw the rhythm on the grid below.' : 'Pick a rhythm to set the feel, or Custom to draw your own.'}`,
        leads: c.lead !== 'arp' ? [{ value: 'scale', label: 'Each chord’s own scale', on: c.lead === 'scale' }, { value: 'key', label: 'The key’s scale', on: c.lead === 'key' }] : null,
        pats: LPATS.map(([v, l, ex]) => ({ value: v, label: l, small: ex, on: c.lpat === v, title: l + ' · ' + ex })),
        custom: c.lpat === 'custom' ? { value: c.lcustom || '', note: customNote(tab) } : null,
        rate: String(c.lrate), rates: LRATES,
        runNote: [`${{ arp: 'Each chord’s arpeggio', scale: 'Each chord’s own scale (its mode in the key, or the best fit if it’s borrowed)', key: 'The key’s scale' }[c.lead]} runs over every chord. Choose `, `Follow → ${lead}`, ` above the ${S.inst === 'keys' ? 'keyboard' : 'neck'} to watch it light up, or mute the ${nm} to play it yourself.`],
        offNote: `The ${nm} is silent. Give it chords or a lead run to bring it back in.` };
    } else if (tab === 'bass') {
      body = { kind: 'bass', lines: BASSLINES.map(([v, l]) => ({ value: v, label: l.split(' · ')[0], on: P.bass === v, title: l })),
        note: `${(BASSLINES.find(b => b[0] === P.bass) || ['', 'Off'])[1]}. Every line follows the chord roots, so it changes with your progression and key.` };
    } else {
      const gopts = GROOVES.map((g, i) => ['g' + i, g.name]).concat(SGROOVES.map((g, i) => ['s' + i, g.name + ' (saved)']));
      const gcur = (gopts.find(o => o[1] === S.groove.name || o[1] === S.groove.name + ' (saved)') || ['cur'])[0];
      if (gcur === 'cur') gopts.unshift(['cur', S.groove.name + ' (edited)']);
      body = { kind: 'drums', groove: gcur, grooves: gopts, note: `${S.groove.steps === 12 ? 'A triplet-feel groove' : 'A ' + S.groove.steps + '-step groove'}; its tempo follows the progression. Build your own under Drums & percussion.` };
    }
    return { strips: BUSES.map(([b, l]) => strip(b, l)).concat([strip('master', 'Master')]),
      tabs: BUSES.map(([b, l]) => ({ bus: b, label: l, sub: subs[b], on: b === tab })), body, sound: soundData(tab),
      rhythm: (tab === 'guitar' || tab === 'keys') && P.parts[tab].role === 'chords' && P.parts[tab].comp === 'custom' ? rhythmGrid(tab) : null };
  }

  function progIdeas() {
    const P = S.prog, cur = P.items[P.sel]; if (!cur) return null;
    const sc = (o, action, verb) => ({ cls: o.tag || o.act || '', action, value: o.semi + '|' + o.q, numeral: T.numeral(o.iv, o.q), name: T.chordName(T.spell(P.key, o.iv), o.q), why: o.why, verb });
    return { name: T.chordName(chordRoot(cur), cur.q), next: suggestNext(cur).map(o => sc(o, 'pnext')),
      subs: substitutes(cur).map(o => sc(o, o.act === 'before' ? 'pbefore' : 'psub', o.act === 'before' ? 'Insert before' : 'Replace')) };
  }

  function progBuild() {
    const P = S.prog, d3 = dia(), maj = MAJORLIKE.includes(P.mode);
    const kd = (semi, q, why) => { const iv = ivFor(semi); return { value: semi + '|' + q, numeral: T.numeral(iv, q), name: T.chordName(T.spell(P.key, iv), q), title: why || T.CH[q].name }; };
    const borrowed = maj ? [[3, P.sev ? 'maj7' : 'maj'], [5, P.sev ? 'm7' : 'min'], [8, P.sev ? 'maj7' : 'maj'], [10, P.sev ? '7' : 'maj'], [0, P.sev ? 'm7' : 'min']] : [[7, '7'], [5, P.sev ? '7' : 'maj'], [0, P.sev ? 'maj7' : 'maj'], [1, P.sev ? 'maj7' : 'maj']];
    const secd = tri().filter((x, i) => i > 0 && x.q !== 'dim').map(x => [(x.semi + 7) % 12, '7']);
    return { mode: P.mode, modes: KEYMODES.map(k => [k[0], k[1]]), sev: !!P.sev, inKey: d3.map(x => kd(x.semi, x.q)),
      borrowed: borrowed.map(([s, q]) => kd(s, q, 'Borrowed from the parallel key')), secondary: secd.map(([s, q]) => kd(s, q, 'Secondary dominant')) };
  }

  function libMatches() {
    const P = S.prog, q = libQuery.trim().toLowerCase();
    return PRESETS.map((p, i) => ({ p, i })).filter(({ p }) => (P.libcat === 'All' || p.cat === P.libcat) &&
      (!q || (p.name + ' ' + p.cat + ' ' + modeName(p.mode) + ' ' + libNumerals(p).join(' ')).toLowerCase().includes(q)));
  }
  const libNumerals = p => p.items.map(([s, q]) => T.numeral(ivForMode(s, p.mode), q));
  function progLibrary() {
    const P = S.prog, counts = {}; PRESETS.forEach(p => counts[p.cat] = (counts[p.cat] || 0) + 1);
    const seq = arr => arr.slice(0, 8).join(' · ') + (arr.length > 8 ? ' …' : '');
    return { count: PRESETS.length, keyName: T.pretty(P.key), query: libQuery, feel: !!P.feel,
      cats: ['All'].concat(CATS).map(c => ({ value: c, label: c, small: String(c === 'All' ? PRESETS.length : counts[c] || 0), on: P.libcat === c })),
      cards: libMatches().map(({ p, i }) => ({ i: String(i), name: p.name, on: P.from === p.name,
        meta: `${p.cat} · ${modeName(p.mode)} · ${p.items.reduce((a, x) => a + x[2], 0) / 4} bars${p.feel.g ? ' · ' + p.feel.g.toLowerCase() : ''}`,
        nums: seq(libNumerals(p)), names: seq(p.items.map(([s, q]) => T.chordName(T.spell(P.key, ivForMode(s, p.mode)), q))) })) };
  }

  function progSaved() {
    return { name: progName, list: PROGS.map((p, i) => ({ i: String(i), name: p.name, meta: `${T.pretty(p.key)} ${modeName(p.mode)} · ${p.items.length} chords` })) };
  }

  // the drum step grid above the panel, as data for the StepGrid component
  function renderSeq() {
    const g = S.groove, grp = (title, list) => ({ title, rows: list.map(([id, l]) => ({ id, label: l, steps: g.tracks[id].slice() })) });
    UI.setSteps(S.view === 'rhythm' ? { active: true, group: g.steps === 12 ? 3 : 4, groups: [S.gkit !== 'perc' ? grp('Drum kit', KIT) : null, S.gkit !== 'kit' ? grp('Percussion', PERC) : null].filter(Boolean) } : { active: false });
    if (NOW.playing !== 'groove') document.querySelectorAll('#seq .stp.now').forEach(b => b.classList.remove('now'));
  }
  // everything the Drums page's panel shows, as data for the DrumsPanel component
  function panelRhythm() {
    const g = S.groove, feels = [];
    GROOVES.forEach((x, i) => { let f = feels.find(y => y.label === x.feel); if (!f) feels.push(f = { label: x.feel, items: [] }); f.items.push({ value: String(i), label: x.name, on: g.name === x.name }); });
    return { active: true, shown: dSel('rhythm').slice(), feels, name: grooveName,
      show: [['all', 'Kit + percussion'], ['kit', 'Drum kit'], ['perc', 'Percussion']].map(([v, l]) => ({ value: v, label: l, on: S.gkit === v })),
      grid: [['16', '16 steps · 4/4'], ['12', '12 steps · 12/8']].map(([v, l]) => ({ value: v, label: l, on: String(g.steps) === v })),
      kits: A.SOUNDS.drums.map(([id, l, d]) => ({ value: id, label: l, on: S.sound.drums.preset === id, title: d })),
      saved: SGROOVES.map((x, i) => ({ i: String(i), name: x.name, meta: x.steps + ' steps' })) };
  }

  /* ================= Playback ================= */
  const SND_CTL = { tone: ['Tone', 'Dark', 'Bright'], sustain: ['Sustain', 'Short', 'Long'], attack: ['Attack', 'Soft', 'Hard'], drive: ['Drive', 'Clean', 'Dirty'], chorus: ['Chorus', 'Dry', 'Wide'], reverb: ['Reverb', 'Dry', 'Big room'], delay: ['Delay', 'None', 'Echoes'] };
  function soundData(part) {
    const s = S.sound[part], drums = part === 'drums';
    const keys = drums ? ['tone', 'sustain', 'drive', 'reverb', 'delay'] : ['tone', 'sustain', 'attack', 'drive', 'chorus', 'reverb', 'delay'];
    const lab = k => drums && k === 'tone' ? ['Tune', 'Low', 'High'] : drums && k === 'sustain' ? ['Decay', 'Tight', 'Ringing'] : part === 'keys' && k === 'attack' ? ['Attack', 'Swell', 'Fast'] : SND_CTL[k];
    const cur = A.SOUNDS[part].find(p => p[0] === s.preset) || A.SOUNDS[part][0];
    return { part, name: soundName, presets: A.SOUNDS[part].map(([id, l, d]) => ({ value: part + '|' + id, label: l, on: s.preset === id, title: d })),
      mine: USOUNDS.map((u, i) => ({ i: String(i), name: u.name, part: u.part })).filter(x => x.part === part),
      note: `${cur[2]}. Shape it below; the sound is used everywhere in Studio.`,
      ctls: keys.map(k => { const [l, lo, hi] = lab(k); return { k, label: l, lo, hi, value: Math.round(s[k]) }; }) };
  }
  // live level meters on the mixer
