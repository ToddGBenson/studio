  function compEvents(style, B) {
    const ev = [], E = (at, len, vel = 0.6, o = {}) => { if (at < B - 1e-6) ev.push(Object.assign({ at, len: Math.min(len, B - at), vel }, o)); };
    const each = (step, f) => { for (let x = 0, k = 0; x < B - 1e-6; x += step, k++) f(x, k); };
    switch (style) {
      case 'pad': E(0, B, 0.5); break;
      case 'halves': each(2, x => E(x, 1.9, 0.55)); break;
      case 'quarters': each(1, (x, k) => E(x, 0.85, k % 2 ? 0.45 : 0.58)); break;
      case 'eighths': each(0.5, (x, k) => E(x, 0.45, k % 2 ? 0.36 : 0.55, { up: k % 2 === 1 })); break;
      case 'strum': each(4, x => [[0, 1, .62], [1, .5, .5], [1.5, .5, .4, 1], [2.5, .5, .4, 1], [3, .5, .5], [3.5, .5, .4, 1]].forEach(([a, l, v, u]) => E(x + a, l, v, { up: !!u }))); break;
      case 'offbeat': each(1, x => E(x + 0.5, 0.3, 0.5, { up: true })); break;
      case 'charleston': each(4, x => { E(x, 0.9, 0.55); E(x + 1.5, 0.45, 0.5); }); break;
      case 'push': each(4, x => { E(x, 1.4, 0.58); E(x + 1.5, 1.4, 0.5); E(x + 3, 0.9, 0.5); }); break;
      case 'funk': each(4, x => [[0, .6], [.75, .42], [1.5, .5], [2.5, .42], [3, .55], [3.75, .42]].forEach(([a, v], j) => E(x + a, 0.2, v, { up: j % 2 === 1 }))); break;
      case 'bossa': each(4, x => [0, 1.5, 2.5, 3.5].forEach((a, j) => E(x + a, j ? 0.45 : 1, j ? 0.42 : 0.5))); break;
      case 'picked': each(0.5, (x, k) => E(x, 1.2, k % 4 === 0 ? 0.6 : 0.45, { pick: [0, 2, 1, 2, 3, 2, 1, 2][k % 8] })); break;
    }
    return ev;
  }
