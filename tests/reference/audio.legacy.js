/* Studio — Web Audio: sound presets for guitar, bass, keys and drums (Karplus-Strong strings,
   subtractive synth voices, a synthesized kit), per-part drive / chorus / reverb / delay,
   mix buses with meters, and a look-ahead step scheduler. */
(function () {
  'use strict';
  const A = { ctx: null, vol: 0.8 };
  let revConv = null, revOn = false;
  let master, noiseBuf, cur = null, curBase = null, revIn = null, dlyIn = null, dly = null;
  const cache = new Map(), buses = {};
  A.levels = {};   // mixer: bus name -> gain 0..1
  const mtof = m => 440 * 2 ** ((m - 69) / 12);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- sound presets ----------
     ks: plucked string { pick: 0 hard..0.9 soft, decay per sample, lp: tone filter Hz, body, mute: max note length s }
     syn: synth voice { osc: [[type, freq mult, gain, detune cents]], f: filter × pitch, fenv: extra filter at the attack, fdec,
          a: attack s, s: sustain level, tau: decay time, r: release, lvl }
     kit: drum kit { tune, dec, brush, e808 }
     fx: starting drive / chorus / reverb / delay (0..100) */
  const SOUNDS = {
    guitar: [
      ['clean', 'Clean electric', 'Bright single-coil with a touch of chorus', { ks: { pick: 0.25, decay: 0.998, lp: 5200 }, fx: { drive: 0, chorus: 25, reverb: 20, delay: 0 } }],
      ['acoustic', 'Acoustic steel', 'Ringing steel strings with body', { ks: { pick: 0.08, decay: 0.9982, lp: 8000, body: true, lvl: 0.8 }, fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 } }],
      ['nylon', 'Nylon classical', 'Soft, round, thumb-plucked', { ks: { pick: 0.62, decay: 0.9976, lp: 3200, body: true }, fx: { drive: 0, chorus: 0, reverb: 30, delay: 0 } }],
      ['jazz', 'Jazz archtop', 'Warm, dark neck pickup', { ks: { pick: 0.55, decay: 0.997, lp: 1700, lvl: 1.25 }, fx: { drive: 0, chorus: 0, reverb: 18, delay: 0 } }],
      ['drive', 'Overdrive', 'Crunchy amp that sustains', { ks: { pick: 0.2, decay: 0.9988, lp: 4200 }, fx: { drive: 55, chorus: 0, reverb: 22, delay: 15 } }],
      ['muted', 'Palm-muted', 'Short, chunky, damped notes', { ks: { pick: 0.35, decay: 0.986, lp: 2400, mute: 0.22 }, fx: { drive: 25, chorus: 0, reverb: 10, delay: 0 } }]
    ],
    bass: [
      ['finger', 'Fingered', 'Round, warm electric bass', { ks: { pick: 0.6, decay: 0.9975, lp: 1400, lvl: 1.2 }, fx: { drive: 0, chorus: 0, reverb: 5, delay: 0 } }],
      ['pick', 'Picked', 'Punchy, with a clear attack', { ks: { pick: 0.15, decay: 0.9975, lp: 2600 }, fx: { drive: 12, chorus: 0, reverb: 5, delay: 0 } }],
      ['slap', 'Slap', 'Bright pop and thump', { ks: { pick: 0, decay: 0.996, lp: 5200, lvl: 0.55 }, fx: { drive: 0, chorus: 0, reverb: 6, delay: 0 } }],
      ['upright', 'Upright', 'Woody acoustic double bass', { ks: { pick: 0.75, decay: 0.9945, lp: 850, body: true, lvl: 1.35 }, fx: { drive: 0, chorus: 0, reverb: 15, delay: 0 } }],
      ['synth', 'Synth bass', 'Analog saw with a filter snap', { syn: { osc: [['sawtooth', 1, 0.6, 0], ['square', 0.5, 0.5, 0]], f: 2, fenv: 6, fdec: 0.16, q: 2, a: 0.004, s: 0.7, tau: 0.6, r: 0.06, lvl: 1.25 }, fx: { drive: 0, chorus: 0, reverb: 4, delay: 0 } }]
    ],
    keys: [
      ['epiano', 'Electric piano', 'Soft tine piano', { syn: { osc: [['triangle', 1, 1, 0], ['sine', 2, 0.25, 0]], f: 6, a: 0.006, s: 0.35, tau: 0.5, r: 0.12 }, fx: { drive: 0, chorus: 20, reverb: 20, delay: 0 } }],
      ['grand', 'Grand piano', 'Bright hammer, natural decay', { syn: { osc: [['triangle', 1, 1, 0], ['sawtooth', 1, 0.3, 4], ['sine', 2, 0.25, 0], ['sine', 3, 0.08, 0]], f: 2.5, fenv: 8, fdec: 0.35, a: 0.002, s: 0.12, tau: 1.4, r: 0.25 }, fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 } }],
      ['organ', 'Organ', 'Drawbar organ, full sustain', { syn: { osc: [['sine', 1, 1, 0], ['sine', 2, 0.55, 0], ['sine', 3, 0.35, 0], ['sine', 4, 0.25, 0], ['sine', 8, 0.12, 0]], f: 12, a: 0.006, s: 1, tau: 1, r: 0.05, lvl: 0.8 }, fx: { drive: 15, chorus: 45, reverb: 18, delay: 0 } }],
      ['pad', 'Warm pad', 'Slow swell, lush and wide', { syn: { osc: [['sawtooth', 1, 0.5, -8], ['sawtooth', 1, 0.5, 8], ['triangle', 0.5, 0.4, -8]], f: 2.5, a: 0.35, s: 0.85, tau: 1, r: 0.7, lvl: 1.1 }, fx: { drive: 0, chorus: 40, reverb: 45, delay: 10 } }],
      ['lead', 'Synth lead', 'Bright, buzzy square and saw', { syn: { osc: [['square', 1, 0.5, 0], ['sawtooth', 1, 0.5, 6]], f: 3, fenv: 5, fdec: 0.2, a: 0.01, s: 0.7, tau: 0.8, r: 0.1, lvl: 0.55 }, fx: { drive: 0, chorus: 0, reverb: 20, delay: 25 } }]
    ],
    drums: [
      ['acoustic', 'Acoustic kit', 'Natural, open studio kit', { kit: { tune: 1, dec: 1 }, fx: { drive: 0, chorus: 0, reverb: 18, delay: 0 } }],
      ['tight', 'Tight & funky', 'Dry, short, tuned up', { kit: { tune: 1.15, dec: 0.65 }, fx: { drive: 0, chorus: 0, reverb: 6, delay: 0 } }],
      ['brushes', 'Brushes', 'Soft jazz brushes, swishy snare', { kit: { tune: 0.95, dec: 1.1, brush: true }, fx: { drive: 0, chorus: 0, reverb: 25, delay: 0 } }],
      ['electro', 'Electronic 808', 'Booming kick, snappy synth snare', { kit: { tune: 1, dec: 1, e808: true }, fx: { drive: 0, chorus: 0, reverb: 12, delay: 0 } }]
    ]
  };
  A.SOUNDS = SOUNDS;
  const FX_KEYS = ['drive', 'chorus', 'reverb', 'delay'];
  // a part's settings with a preset's starting effects
  A.soundDefaults = (part, id) => {
    const p = SOUNDS[part].find(x => x[0] === id) || SOUNDS[part][0];
    return Object.assign({ preset: p[0], tone: 50, sustain: 50, attack: 50 }, p[3].fx);
  };
  A.snd = {};   // part -> { preset, tone, sustain, attack, drive, chorus, reverb, delay }
  const sndOf = part => A.snd[part] || (A.snd[part] = A.soundDefaults(part));
  const presetOf = part => { const s = sndOf(part); return (SOUNDS[part].find(x => x[0] === s.preset) || SOUNDS[part][0])[3]; };
  // the reverb is the costliest thing in the mix: keep it unplugged while no part sends to it
  function revCheck() {
    if (!revConv) return;
    const on = Object.keys(SOUNDS).some(p => (sndOf(p).reverb || 0) > 0);
    if (on !== revOn) { revOn = on; if (on) revIn.connect(revConv); else revIn.disconnect(revConv); }
  }
  A.setSound = (part, s) => {
    A.snd[part] = Object.assign(A.soundDefaults(part, s && s.preset), s || {});
    Object.keys(buses).forEach(n => { if (n.replace('~', '') === part) applyFx(buses[n], A.snd[part]); });
    revCheck();
  };

  /* ---------- buses: in → drive → chorus → level → master (+ analyser, reverb & delay sends) ---------- */
  const dest = () => cur || master;
  function driveCurve() { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 3) / Math.tanh(3); } return c; }
  let DCURVE = null;
  function makeBus(name) {
    const c = A.ctx, b = {};
    b.in = c.createGain(); b.pre = c.createGain(); b.sh = c.createWaveShaper(); b.post = c.createGain(); b.cab = c.createBiquadFilter();
    b.cab.type = 'lowpass'; b.cab.frequency.value = 20000; b.cab.frequency.automationRate = 'k-rate';
    b.dry = c.createGain(); b.chd = c.createDelay(0.05); b.chd.delayTime.value = 0.018; b.wet = c.createGain(); b.wet.gain.value = 0;
    try { b.chd.delayTime.automationRate = 'k-rate'; } catch (e) {}   // the chorus sweeps once per block, not every sample
    b.lfo = c.createOscillator(); b.lfo.frequency.value = 0.8; b.lfoG = c.createGain(); b.lfoG.gain.value = 0.004; b.lfo.connect(b.lfoG); b.lfoG.connect(b.chd.delayTime); b.lfo.start();
    b.g = c.createGain(); b.an = c.createAnalyser(); b.an.fftSize = 512; b.buf = new Float32Array(512);
    b.rs = c.createGain(); b.ds = c.createGain(); b.rs.gain.value = 0; b.ds.gain.value = 0;
    b.in.connect(b.pre); b.pre.connect(b.sh); b.sh.connect(b.post); b.post.connect(b.cab);
    b.cab.connect(b.dry); b.chd.connect(b.wet); b.chOn = false; b.dry.connect(b.g); b.wet.connect(b.g);
    b.g.connect(master); b.g.connect(b.an); b.g.connect(b.rs); b.g.connect(b.ds); b.rs.connect(revIn); b.ds.connect(dlyIn);
    const preview = name.endsWith('~');
    b.g.gain.value = preview || A.levels[name] == null ? 1 : A.levels[name];
    const part = name.replace('~', '');
    if (SOUNDS[part]) applyFx(b, sndOf(part));
    return b;
  }
  // move a setting smoothly to v with a short ramp that ends: a never-ending glide keeps the browser
  // recomputing that parameter (and a filter's coefficients) every sample for as long as the node lives
  function glide(prm, v, t, len = 0.04) { prm.cancelScheduledValues(t); prm.setValueAtTime(prm.value, t); prm.linearRampToValueAtTime(v, t + len); }
  function applyFx(b, s) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime, d = (s.drive || 0) / 100;
    if (d > 0) { if (!DCURVE) DCURVE = driveCurve(); b.sh.curve = DCURVE; } else b.sh.curve = null;
    const pre = 1 + d * 14;
    glide(b.pre.gain, pre, t);
    glide(b.post.gain, d > 0 ? 0.42 / Math.min(1, 0.42 * pre) * (1 - d * 0.35) : 1, t);
    glide(b.cab.frequency, d > 0 ? 6500 - d * 2500 : 20000, t);
    const ch = (s.chorus || 0) > 0;   // the chorus is only patched in when it's used
    if (ch !== b.chOn) { b.chOn = ch; if (ch) b.cab.connect(b.chd); else b.cab.disconnect(b.chd); }
    glide(b.wet.gain, (s.chorus || 0) / 100 * 0.85, t);
    glide(b.dry.gain, 1 - (s.chorus || 0) / 100 * 0.25, t);
    glide(b.rs.gain, (s.reverb || 0) / 100 * 0.9, t);
    glide(b.ds.gain, (s.delay || 0) / 100 * 0.55, t);
  }
  // a named mix bus (guitar, keys, bass, drums); "name~" is a preview bus with the same sound at full level
  A.bus = name => {
    if (!name || !A.ctx) return master;
    if (!buses[name]) buses[name] = makeBus(name);
    return buses[name].in;
  };
  A.setLevel = (name, v) => {
    A.levels[name] = v;
    if (!A.ctx) return;
    if (name === 'master') { glide(master.gain, v * A.vol / 0.8, A.ctx.currentTime, 0.06); return; }
    A.bus(name); glide(buses[name].g.gain, v, A.ctx.currentTime, 0.06);
  };
  // peak level 0..1 of a bus right now
  A.meter = name => {
    const b = buses[name]; if (!b) return 0;
    b.an.getFloatTimeDomainData(b.buf); let pk = 0;
    for (let i = 0; i < b.buf.length; i++) { const x = Math.abs(b.buf[i]); if (x > pk) pk = x; }
    return Math.min(1, pk);
  };
  A.withBus = (bus, fn) => { const prev = cur, pb = curBase; cur = bus ? A.bus(bus) : null; curBase = bus ? bus.replace('~', '') : null; try { fn(); } finally { cur = prev; curBase = pb; } };
  // the delay repeats on the dotted eighth of the current tempo
  A.setTempo = bpm => { if (dly) glide(dly.delayTime, clamp(0.75 * 60 / bpm, 0.05, 1.9), A.ctx.currentTime, 0.1); };

  A.init = () => {
    try {
      if (!A.ctx) {
        const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
        A.ctx = new C();
        const c = A.ctx, comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4;
        master = c.createGain(); master.gain.value = A.levels.master == null ? A.vol : A.levels.master * A.vol / 0.8;
        master.connect(comp); comp.connect(c.destination);
        const sr = c.sampleRate; noiseBuf = c.createBuffer(1, sr, sr);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // shared reverb: a generated room tail
        // one channel of convolution (a stereo one costs twice as much and made playback crackle on busy machines),
        // spread to stereo by offsetting the right side a few milliseconds
        const len = Math.floor(sr * 1.3), ir = c.createBuffer(1, len, sr);   // a 1.3 s tail: convolution cost grows with its length
        { const x = ir.getChannelData(0); let lp = 0; for (let i = 0; i < len; i++) { lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45; x[i] = lp * Math.exp(-4.2 * i / len) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); } }
        const conv = c.createConvolver(); conv.buffer = ir; revIn = c.createGain(); const rret = c.createGain(); rret.gain.value = 0.8;
        const wide = c.createDelay(0.05); wide.delayTime.value = 0.017; const mg = c.createChannelMerger(2);
        revConv = conv; conv.connect(mg, 0, 0); conv.connect(wide); wide.connect(mg, 0, 1); mg.connect(rret); rret.connect(master); revCheck();
        // shared delay with darkening repeats
        dlyIn = c.createGain(); dly = c.createDelay(2); dly.delayTime.value = 0.375;
        const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3200; const fb = c.createGain(); fb.gain.value = 0.36; const dret = c.createGain(); dret.gain.value = 0.7;
        dlyIn.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(dret); dret.connect(master);
      }
      if (A.ctx.state === 'suspended') A.ctx.resume();
    } catch (e) { return null; }
    return A.ctx;
  };
  A.now = () => A.ctx ? A.ctx.currentTime : 0;
  const outFor = base => cur || A.bus(base + '~');

  /* ---------- plucked string (Karplus-Strong) ---------- */
  function ks(m, pick, decay, dur) {
    const key = [m, pick.toFixed(2), decay.toFixed(5), dur.toFixed(1)].join('|'); if (cache.has(key)) return cache.get(key);
    const sr = A.ctx.sampleRate, N = Math.floor(sr * dur);
    const buf = A.ctx.createBuffer(1, N, sr), d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / mtof(m)));
    const ring = new Float32Array(p), h = decay * 0.5; let prev = 0;
    for (let i = 0; i < p; i++) { const r = Math.random() * 2 - 1; prev = prev * pick + r * (1 - pick); ring[i] = prev; }
    let idx = 0;
    for (let i = 0; i < N; i++) { const nx = idx + 1 === p ? 0 : idx + 1, v = ring[idx]; d[i] = v; ring[idx] = h * (v + ring[nx]); idx = nx; }
    if (cache.size > 600) cache.clear();
    cache.set(key, buf); return buf;
  }
  function ksArgs(m, part, P, s) {
    const bass = part === 'bass', sus = (s.sustain - 50) / 50, k = P.ks;
    const pick = clamp(k.pick + (50 - s.attack) / 50 * 0.35, 0, 0.92);
    const hiDecay = !bass && m > 64 && k.decay > 0.996 ? k.decay - 0.0025 : k.decay;
    const decay = Math.min(0.99995, 1 - (1 - hiDecay) * 2 ** (-sus * 2.3));
    const dur = clamp((bass ? 2.6 : 2.2) * 2 ** (sus * 1.2), 0.6, 5);
    return [pick, decay, dur];
  }
  // build the string sounds a part will need before playback starts, so the first time through doesn't stall
  A.warm = (ms, part) => {
    if (!A.init()) return; const P = presetOf(part); if (!P.ks) return; const s = sndOf(part);
    new Set(ms).forEach(m => { const [pick, decay, dur] = ksArgs(m, part, P, s); ks(m, pick, decay, dur); });
  };
  function pluckKS(m, t, vel, len, part, P, s) {
    const c = A.ctx, bass = part === 'bass', sus = (s.sustain - 50) / 50, k = P.ks;
    const [pick, decay, dur] = ksArgs(m, part, P, s);
    if (k.mute) len = Math.min(len, k.mute * 2 ** (sus * 1.5));
    const src = c.createBufferSource(); src.buffer = ks(m, pick, decay, dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(k.lp * 2 ** ((s.tone - 50) / 20), 180, 16000);
    let tail = f;
    if (k.body) { const b1 = c.createBiquadFilter(); b1.type = 'peaking'; b1.frequency.value = bass ? 110 : 210; b1.Q.value = 1.1; b1.gain.value = 5; const b2 = c.createBiquadFilter(); b2.type = 'highshelf'; b2.frequency.value = 3500; b2.gain.value = bass ? 0 : 3; f.connect(b1); b1.connect(b2); tail = b2; }
    const g = c.createGain(); g.gain.setValueAtTime(vel * (bass ? 0.9 : 0.55) * (k.lvl || 1), t);
    const tc = k.mute ? 0.03 : 0.08 * 2 ** sus;
    g.gain.setTargetAtTime(0, t + len, tc);
    // stop once the fade is inaudible (-50 dB) rather than a fixed second later: strums overlap far less
    src.connect(f); tail.connect(g); g.connect(outFor(part)); src.start(t); src.stop(t + Math.min(dur, len + tc * 6));
  }

  /* ---------- synth voice (keys presets, synth bass) ---------- */
  // Oscillators that share a detune become one oscillator playing their summed waveform (organ: 5 → 1),
  // which sounds the same and costs a fraction: fewer nodes per note is what keeps playback from crackling.
  const SERIES = {
    sine: n => n === 1 ? 1 : 0,
    square: n => n % 2 ? 4 / (Math.PI * n) : 0,
    sawtooth: n => 2 / (Math.PI * n) * (n % 2 ? 1 : -1),
    triangle: n => n % 2 ? 8 / (Math.PI * Math.PI * n * n) * ((n - 1) / 2 % 2 ? -1 : 1) : 0
  };
  const waveCache = new Map();
  function waves(P) {
    let w = waveCache.get(P); if (w && w.ctx === A.ctx) return w.list;
    const groups = new Map();
    P.syn.osc.forEach(o => { const g = groups.get(o[3]) || []; g.push(o); groups.set(o[3], g); });
    const list = [...groups].map(([det, os]) => {
      const mult = Math.min(...os.map(o => o[1])), N = 96, real = new Float32Array(N + 1), imag = new Float32Array(N + 1);
      os.forEach(([type, m, gain]) => { const h = Math.round(m / mult); for (let n = 1; n * h <= N; n++) imag[n * h] += gain * SERIES[type](n); });
      return { det, mult, wave: A.ctx.createPeriodicWave(real, imag, { disableNormalization: true }) };
    });
    waveCache.set(P, { ctx: A.ctx, list }); return list;
  }
  function synth(m, t, dur, vel, part, P, s) {
    const c = A.ctx, y = P.syn, fq = mtof(m), sus = (s.sustain - 50) / 50, tf = 2 ** ((s.tone - 50) / 20);
    const at = clamp(y.a * 2 ** ((50 - s.attack) / 12.5), 0.001, 2.5);
    const sl = Math.min(1, y.s * 2 ** (sus * 1.4)), tau = y.tau * 2 ** (sus * 2), rel = y.r * 2 ** (sus * 1.6);
    const sum = y.osc.reduce((a, o) => a + o[2], 0), peak = vel * 0.32 * (1.25 / sum) * (y.lvl || 1);
    const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = y.q || 0.7;
    const base = Math.min(16000, fq * y.f * tf);
    f.frequency.automationRate = 'k-rate';   // the filter's coefficients once per block, not every sample
    if (y.fenv) { f.frequency.setValueAtTime(Math.min(16000, fq * (y.f + y.fenv) * tf), t); f.frequency.exponentialRampToValueAtTime(base, t + 0.002 + y.fdec * 2 ** sus * 2.5); } else f.frequency.value = base;
    const end = t + Math.max(dur, at);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + at);
    g.gain.setTargetAtTime(peak * sl, t + at, tau); g.gain.setTargetAtTime(0, end, rel);
    // one oscillator per detune group, its partials and their levels baked into a single waveform
    const oscs = waves(P).map(w => { const o = c.createOscillator(); o.setPeriodicWave(w.wave); o.frequency.value = fq * w.mult; o.detune.value = w.det; o.connect(f); return o; });
    f.connect(g); g.connect(outFor(part));
    oscs.forEach(o => { o.start(t); o.stop(end + rel * 4 + 0.05); });   // -35 dB by then, under the reverb
  }

  // one note in a part's current sound
  A.note = (m, t, dur, vel, part) => {
    const P = presetOf(part), s = sndOf(part);
    if (P.syn) synth(m, t, dur, vel, part, P, s); else pluckKS(m, t, vel, dur, part, P, s);
  };
  A.pluck = (m, t, vel = 0.7, bass = false, len = 2) => A.note(m, t, len, vel, curBase && SOUNDS[curBase] ? curBase : bass ? 'bass' : 'guitar');
  A.key = (m, t, dur = 1.2, vel = 0.6) => A.note(m, t, dur, vel, 'keys');

  // play a set of midi notes in the voice of an instrument (through its mix bus, or its preview bus)
  A.play = (midis, inst, opts = {}) => {
    if (!A.init()) return;
    const t = opts.t || A.now() + 0.02, strum = opts.strum == null ? (inst === 'keys' ? 0 : 0.028) : opts.strum;
    const sorted = midis.slice().sort((a, b) => a - b);
    A.withBus(opts.bus || inst + '~', () => sorted.forEach((m, i) => A.note(m, t + i * strum, opts.dur || (inst === 'keys' ? 1.4 : 2), opts.vel || (inst === 'keys' ? 0.6 : 0.7), inst)));
  };
  // play a melodic sequence
  A.seq = (midis, inst, gap = 0.22) => {
    if (!A.init()) return 0;
    const t = A.now() + 0.03;
    midis.forEach((m, i) => A.play([m], inst, { t: t + i * gap, dur: gap * 1.6 }));
    return midis.length * gap;
  };

  /* ---------- drums & percussion ---------- */
  let kT = 1, kD = 1;   // the current kit's tuning and decay
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function noise(t, d, type, fq, q, peak, a = 0.001) {
    const c = A.ctx, s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; d *= kD;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = Math.min(16000, fq * kT); if (q) f.Q.value = q;
    const g = c.createGain(); env(g, t, a, peak, d);
    s.connect(f); f.connect(g); g.connect(dest()); s.start(t); s.stop(t + a + d + 0.05);
  }
  function tone(t, f0, f1, d, peak, type = 'sine', fd) {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; d *= kD;
    o.frequency.setValueAtTime(f0 * kT, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1 * kT, t + (fd || d * 0.6));
    env(g, t, 0.002, peak, d); o.connect(g); g.connect(dest()); o.start(t); o.stop(t + d + 0.05);
  }
  A.DRUMS = {
    kick: (t, v) => { tone(t, 150, 42, 0.42, 1.1 * v, 'sine', 0.13); tone(t, 1200, 200, 0.02, 0.25 * v, 'triangle'); },
    snare: (t, v) => { noise(t, 0.18, 'highpass', 1400, 0, 0.6 * v); tone(t, 210, 160, 0.1, 0.45 * v, 'triangle'); },
    chh: (t, v) => noise(t, 0.045, 'highpass', 7500, 0, 0.32 * v),
    ohh: (t, v) => noise(t, 0.32, 'highpass', 7000, 0, 0.26 * v),
    ride: (t, v) => { noise(t, 0.7, 'bandpass', 8200, 1.2, 0.22 * v); tone(t, 3300, 3300, 0.5, 0.03 * v, 'square'); },
    tom1: (t, v) => tone(t, 240, 150, 0.32, 0.8 * v),
    tom2: (t, v) => tone(t, 150, 88, 0.42, 0.9 * v),
    clap: (t, v) => { [0, 0.011, 0.023].forEach(o => noise(t + o, 0.02, 'bandpass', 1200, 1.4, 0.7 * v)); noise(t + 0.03, 0.16, 'bandpass', 1100, 1.2, 0.45 * v); },
    rim: (t, v) => { tone(t, 1750, 1700, 0.03, 0.5 * v, 'triangle'); noise(t, 0.015, 'highpass', 4000, 0, 0.3 * v); },
    congah: (t, v) => tone(t, 360, 330, 0.2, 0.75 * v),
    congal: (t, v) => tone(t, 235, 205, 0.3, 0.8 * v),
    bongo: (t, v) => tone(t, 520, 480, 0.11, 0.6 * v),
    shaker: (t, v) => noise(t, 0.06, 'highpass', 6500, 0, 0.22 * v, 0.018),
    cowbell: (t, v) => { tone(t, 562, 562, 0.28, 0.16 * v, 'square'); tone(t, 845, 845, 0.28, 0.16 * v, 'square'); },
    clave: (t, v) => tone(t, 2500, 2450, 0.06, 0.55 * v),
    tamb: (t, v) => { noise(t, 0.16, 'highpass', 8500, 0, 0.26 * v); noise(t, 0.1, 'bandpass', 5200, 4, 0.18 * v); }
  };
  const BRUSH = {
    snare: (t, v) => { noise(t, 0.3, 'bandpass', 2600, 0.6, 0.42 * v, 0.025); tone(t, 200, 170, 0.06, 0.12 * v, 'triangle'); },
    chh: (t, v) => noise(t, 0.07, 'highpass', 6000, 0, 0.16 * v, 0.006),
    ohh: (t, v) => noise(t, 0.4, 'highpass', 5500, 0, 0.14 * v, 0.01),
    kick: (t, v) => tone(t, 110, 48, 0.32, 0.8 * v, 'sine', 0.1),
    rim: (t, v) => tone(t, 1600, 1550, 0.03, 0.3 * v, 'triangle')
  };
  const E808 = {
    kick: (t, v) => { tone(t, 120, 45, 0.95, 1.2 * v, 'sine', 0.07); tone(t, 1800, 300, 0.012, 0.3 * v, 'square'); },
    snare: (t, v) => { tone(t, 190, 175, 0.11, 0.45 * v, 'sine'); noise(t, 0.16, 'highpass', 2200, 0, 0.55 * v); },
    chh: (t, v) => noise(t, 0.04, 'bandpass', 10000, 0.9, 0.42 * v),
    ohh: (t, v) => noise(t, 0.36, 'bandpass', 9500, 0.9, 0.34 * v),
    clap: (t, v) => { [0, 0.009, 0.019, 0.03].forEach(o => noise(t + o, 0.012, 'bandpass', 1300, 1.6, 0.75 * v)); noise(t + 0.035, 0.22, 'bandpass', 1250, 1.4, 0.4 * v); },
    tom1: (t, v) => tone(t, 200, 140, 0.5, 0.85 * v),
    tom2: (t, v) => tone(t, 120, 80, 0.65, 0.95 * v),
    cowbell: (t, v) => { tone(t, 540, 540, 0.35, 0.18 * v, 'square'); tone(t, 800, 800, 0.35, 0.18 * v, 'square'); }
  };
  A.hit = (id, t, v = 1, bus) => {
    if (!A.init()) return;
    const P = presetOf('drums').kit, s = sndOf('drums');
    kT = P.tune * 2 ** ((s.tone - 50) / 50); kD = P.dec * 2 ** ((s.sustain - 50) / 35);
    const fn = (P.brush && BRUSH[id]) || (P.e808 && E808[id]) || A.DRUMS[id];
    A.withBus(bus || 'drums~', () => fn(t || A.now() + 0.01, v));
    kT = 1; kD = 1;
  };

  /* ---------- transport: calls onStep(i, time) for every step ---------- */
  // Notes are queued AHEAD s in advance, so a busy page (redraws, a slow phone) can't make them late.
  // The tick comes from a worker when possible: page timers slow to once a second in a background tab.
  const TR = { on: false, timer: null }, AHEAD = 0.3;
  let clock = null;
  function startClock(fn) {   // the page timer always runs; the worker (if the page allows one) covers background tabs
    try {
      if (!clock) { const u = URL.createObjectURL(new Blob(['let h=null;onmessage=e=>{clearInterval(h);if(e.data)h=setInterval(()=>postMessage(0),e.data)}'], { type: 'text/javascript' })); clock = new Worker(u); clock.onerror = () => { clock = null; }; }
      clock.onmessage = fn; clock.postMessage(25);
    } catch (e) { clock = null; }
    return setInterval(fn, 25);
  }
  function stopClock() { if (clock) { clock.postMessage(0); clock.onmessage = null; } clearInterval(TR.timer); TR.timer = null; }
  A.start = (cfg) => {
    if (!A.init()) return;
    A.stop();
    TR.on = true; TR.i = 0; TR.cfg = cfg; TR.next = null;
    TR.timer = startClock(() => {
      const c = TR.cfg; if (!TR.on) return;
      if (TR.next == null) TR.next = A.now() + 0.06;   // the clock starts on the first tick, after the page has finished redrawing
      while (TR.next < A.now() + AHEAD) {
        const spb = 60 / c.tempo() / c.stepsPerBeat(), sw = c.swing ? c.swing() : 0;
        // swing delays every odd step: 16ths on a 4-step grid, or every second note when the caller asks for swingPairs (scale runs)
        const off = ((c.swingPairs || c.stepsPerBeat() === 4) && TR.i % 2 === 1) ? spb * sw * 0.66 : 0;
        const t = TR.next + off, i = TR.i;
        // after a long stall (a background tab, a busy machine) drop the steps that are long gone, rather than play them all at once
        if (t > A.now() - 0.15) c.onStep(i, t);
        const delay = Math.max(0, (t - A.now()) * 1000);
        if (c.onVisual) setTimeout(() => TR.on && c.onVisual(i), delay);
        TR.next += spb; TR.i++;
        if (c.length && TR.i >= c.length()) { if (c.loop && c.loop()) TR.i = 0; else { setTimeout(() => { A.stop(); c.onEnd && c.onEnd(); }, delay + spb * 1000); TR.next = Infinity; } }
      }
    });
  };
  A.stop = () => { TR.on = false; stopClock(); };
  A.playing = () => TR.on;

  window.ST = window.ST || {};
  window.ST.A = A;
})();
