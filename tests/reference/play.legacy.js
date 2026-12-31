// Playback as it was in app.js before it moved to src/play.ts. Kept only so the tests can compare.
// Runs inside new Function with: S, A, T, BUSES, TRACKS, PRESETS, SPEEDS, R, UI, document, render, renderStage, paintProg, toast, meters,
// runPart, runNotes, runKind, planFor, guitarVoicings, vMidis, bassRoot, setTimeout.
  let playing = null, playIdx = -1, playStep = -1, leadNow = null, chordNow = null, RUN = null, PLAN = [];
  function buildPlan() { PLAN = planFor(); }
  function flashChord(ci, ms, pcs, tt, dur) {
    const go = () => { if (playing !== 'prog') return; const me = { ci, ms: new Set(pcs ? ms.map(m => m % 12) : ms), pcs }; chordNow = me; if (S.view === 'progressions') paintProg(ci);
      setTimeout(() => { if (chordNow === me) { chordNow = null; if (S.view === 'progressions' && playing === 'prog') paintProg(ci); } }, Math.max(60, dur * 1000)); };
    setTimeout(go, Math.max(0, (tt - A.now()) * 1000));
  }
  function playRun(kind, restart, preview) {
    if (playing === 'run' && !restart) { stopAll(); render(); return; }
    stopAll(); if (!A.init()) { toast('Audio is not available in this browser'); return; }
    const once = preview || !S.rloop, seq = runNotes(kind, once);
    if (!seq.length) { if (!preview) toast('Every note is switched off. Tap a faint dot to bring it back.'); render(); return; }
    const gap = () => (SPEEDS.find(x => x[0] === S.rspeed) || SPEEDS[1])[2];
    RUN = { kind, seq, i: -1, once };
    playing = 'run'; document.body.classList.add('live');
    A.start({
      tempo: () => 60 / gap(), stepsPerBeat: () => 1, swing: () => S.rswing || 0, swingPairs: true, length: () => RUN ? RUN.seq.length : 1, loop: () => !!RUN && !RUN.once && S.rloop,
      onStep: (i, t) => { const n = RUN && RUN.seq[i]; if (n) A.play([n.m], S.inst, { t, dur: gap() * 1.6, vel: 0.7 }); },
      onVisual: i => { if (!RUN) return; RUN.i = i; if (runKind() === RUN.kind) renderStage(); },
      onEnd: () => { playing = null; RUN = null; document.body.classList.remove('live'); render(); }
    });
    render();
  }

  function stopAll() { A.stop(); playing = null; playIdx = -1; playStep = -1; leadNow = null; chordNow = null; RUN = null; document.body.classList.remove('live'); }
  // mixer → audio buses (mute, solo, level)
  function applyMix() {
    const M = S.prog.mix, solo = BUSES.some(([b]) => M[b].s);
    BUSES.forEach(([b]) => A.setLevel(b, M[b].m || (solo && !M[b].s) ? 0 : M[b].v));
    A.setLevel('master', M.master);
  }
  const applySound = () => BUSES.forEach(([b]) => A.setSound(b, S.sound[b]));
  // a short phrase in a part's sound, so a change can be heard at once
  function hearSound(part) {
    if (playing === 'prog' || !A.init()) return;
    const t = A.now() + 0.05;
    if (part === 'guitar') { A.play([48, 52, 55, 60, 64], 'guitar', { t, dur: 1.1 }); A.play([60, 64, 67], 'guitar', { t: t + 0.75, dur: 0.9, strum: 0.012 }); [64, 67, 72].forEach((m, i) => A.play([m], 'guitar', { t: t + 1.25 + i * 0.22, dur: 0.6 })); }
    else if (part === 'keys') { A.play([48, 55, 64, 71], 'keys', { t, dur: 1.2 }); [72, 76, 79].forEach((m, i) => A.play([m], 'keys', { t: t + 1.0 + i * 0.25, dur: 0.5 })); }
    else if (part === 'bass') [[36, 0, 0.5], [36, 0.6, 0.25], [43, 0.9, 0.5], [46, 1.5, 0.25], [48, 1.8, 0.8]].forEach(([m, at, d]) => A.play([m], 'bass', { t: t + at, dur: d, vel: 0.85 }));
    else { const sp = 0.15; ['kick', 'chh', 'snare', 'chh', 'kick', 'kick', 'snare', 'ohh'].forEach((id, i) => { A.hit(id, t + i * sp * 2, 0.9); if (id !== 'ohh' && id !== 'chh') A.hit('chh', t + i * sp * 2, 0.5); }); }
  }
  function auditionPreset(i) {
    if (playing) { stopAll(); render(); }
    if (!A.init()) return;
    const p = PRESETS[i]; let t = A.now() + 0.05;
    p.items.slice(0, 8).forEach(([s, q, b]) => {
      const pc = (T.pc(S.prog.key) + s) % 12, d = Math.max(0.45, b / 4 * 1.15);
      const v = S.inst === 'guitar' ? guitarVoicings(pc, q, { inv: false, open: true, mask: null })[0] : T.keyVoicings(pc, q)[0];
      if (v) A.play(vMidis(v), S.inst === 'guitar' ? 'guitar' : 'keys', { t, dur: d * 0.95 });
      A.pluck(bassRoot(pc), t, 0.7, true, d * 0.95);
      t += d;
    });
    toast(`Listening to “${p.name}” in ${T.pretty(S.prog.key)}`);
  }
  function warmPlan() {
    const by = { bass: [], guitar: [], keys: [] };
    PLAN.forEach(pl => { if (!pl) return; pl.bass.forEach(e => by.bass.push(e.m)); pl.notes.forEach(e => by[e.part] && by[e.part].push(...e.ms)); });
    Object.keys(by).forEach(p => by[p].length && A.warm(by[p], p));
  }
  function playProg() {
    const P = S.prog; if (!P.items.length) return;
    if (playing === 'prog') { stopAll(); render(); return; }
    stopAll(); if (!A.init()) { toast('Audio is not available in this browser'); return; }
    const g = S.groove, spb = g.steps === 12 ? 3 : 4;
    const pv = progVoicings(), starts = []; let acc = 0;
    P.items.forEach(it => { starts.push(acc); acc += it.b * spb; });
    const total = acc;
    playing = 'prog'; A.setTempo(S.prog.tempo); document.body.classList.add('live');   // note dots snap instead of animating: far less redraw while playing
    buildPlan(); warmPlan();
    const inWin = (at, a, w) => at >= a - 1e-6 && at < a + w - 1e-6;
    A.start({
      tempo: () => S.prog.tempo, stepsPerBeat: () => spb, swing: () => g.swing || 0, length: () => total, loop: () => S.prog.loop,
      onStep: (i, t) => {
        let ci = -1; for (let j = 0; j < starts.length; j++) if (i >= starts[j]) ci = j;
        const it = P.items[ci]; if (!it) return;
        const sec = 60 / S.prog.tempo, beat = (i - starts[ci]) / spb, w = 1 / spb;
        // every part's events that fall inside this step: bass line, guitar and keys (chords or runs)
        const pl = PLAN[ci];
        if (pl) {
          pl.bass.forEach(e => { if (inWin(e.at, beat, w)) A.withBus('bass', () => A.pluck(e.m, t + (e.at - beat) * sec, 0.85, true, e.len * sec * 0.95)); });
          const shown = P.follow === 'run' ? runPart() : null;
          const own = S.inst, chordsOn = P.follow === 'chords' || (P.follow === 'run' && !runPart());
          if (chordsOn && own === 'bass') pl.bass.forEach(e => { if (inWin(e.at, beat, w)) flashChord(ci, [e.m], true, t + (e.at - beat) * sec, e.len * sec * 0.9); });
          if (P.follow === 'bass') pl.bass.forEach(e => { if (inWin(e.at, beat, w)) { const tt = t + (e.at - beat) * sec; setTimeout(() => { if (playing !== 'prog') return; leadNow = { ci, m: e.m, bass: true }; if (S.view === 'progressions') paintProg(ci); }, Math.max(0, (tt - A.now()) * 1000)); } });
          pl.notes.forEach(e => {
            if (!inWin(e.at, beat, w)) return;
            const tt = t + (e.at - beat) * sec, o = { t: tt, dur: e.len * sec * 0.96, vel: e.vel, bus: e.part };
            if (e.strum != null) o.strum = e.strum; else if (e.part === 'guitar') o.strum = e.len < 0.5 ? 0.012 : 0.024;
            A.play(e.ms, e.part, o);
            if (chordsOn && e.part === own) flashChord(ci, e.ms, !!e.run, tt, e.len * sec * (e.run ? 0.9 : 0.8));
            if (e.run && e.part === shown) setTimeout(() => { if (playing !== 'prog') return; leadNow = { ci, m: e.ms[0] }; if (S.view === 'progressions') paintProg(ci); }, Math.max(0, (tt - A.now()) * 1000));
          });
        }
        { const gi = i % g.steps; TRACKS.forEach(([id]) => { const v = g.tracks[id][gi]; if (v) A.hit(id, t, v === 2 ? 1 : 0.6, 'drums'); }); }
      },
      onVisual: i => {
        let ci = 0; for (let j = 0; j < starts.length; j++) if (i >= starts[j]) ci = j;
        if (ci !== playIdx) {
          playIdx = ci;
          if (S.view === 'progressions') renderStage();
          UI.setNow(ci);
        }
        // the playhead on the custom-rhythm grid, if it is showing
        if (document.querySelector('.crg')) { const k = ci + '|' + Math.floor((i - starts[ci]) / spb * R.GRID); document.querySelectorAll('.crs .stp').forEach(b => b.classList.toggle('now', b.dataset.k === k)); }
      },
      onEnd: () => { playing = null; playIdx = -1; document.body.classList.remove('live'); render(); }
    });
    render(); meters();
  }
  function playGroove() {
    if (playing === 'groove') { stopAll(); render(); return; }
    stopAll(); if (!A.init()) { toast('Audio is not available in this browser'); return; }
    playing = 'groove'; A.setTempo(S.gtempo);
    A.start({
      tempo: () => S.gtempo, stepsPerBeat: () => S.groove.steps === 12 ? 3 : 4, swing: () => S.groove.swing || 0,
      onStep: (i, t) => { const g = S.groove, gi = i % g.steps; TRACKS.forEach(([id]) => { const v = g.tracks[id][gi]; if (v) A.hit(id, t, v === 2 ? 1 : 0.6); }); },
      onVisual: i => {
        playStep = i % S.groove.steps;
        document.querySelectorAll('.stp.now').forEach(e => e.classList.remove('now'));
        document.querySelectorAll(`.stp[data-v$="|${playStep}"]`).forEach(e => e.classList.add('now'));
      }
    });
    render();
  }
