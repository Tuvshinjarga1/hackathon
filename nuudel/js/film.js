// The story at the beginning: grandfather parts animals from his herd, and a new family sets out.
// Every scene draws itself from the seconds since it began. js/play.js shows them one after another.
(function (root) {
  const { INK, mix, blob, line, shape, animal, person, rider, packCamel, ger, larch, tuft, cloud, grandpa } = Art;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const soft = (p) => 1 - (1 - clamp(p, 0, 1)) ** 3;

  function sky(c, f, top, low, y = 10) {
    const g = c.createLinearGradient(0, -f.ey - f.low, 0, y);
    g.addColorStop(0, top); g.addColorStop(1, low);
    c.fillStyle = g; c.fillRect(-f.ex - 6, -f.ey - f.low - 6, f.ex * 2 + 12, f.ey * 2 + 80);
  }
  /** A range of hills that slides past. */
  function hills(c, f, y, high, step, shift, color, edge) {
    const pts = [[-f.ex - 40, y + 4]];
    for (let x = -f.ex - 40, i = Math.floor(shift / step); x < f.ex + 60; x += step, i++) pts.push([x - (shift % step), y - high * (0.35 + 0.65 * Math.abs(Math.sin(i * 2.4 + 1)))]);
    pts.push([f.ex + 70, y + 4], [f.ex + 70, f.ey + 60], [-f.ex - 40, f.ey + 60]);
    shape(c, pts, color, edge, 0.6);
  }
  function grass(c, f, from, color, t, shift = 0) {
    const rnd = Art.seeded('film');
    const wide = f.ex * 2 + 20;
    for (let i = 0; i < f.ex * 1.1; i++) { const y = from + rnd() * (f.ey + 6 - from); const x = ((rnd() * wide - shift * (1 + (y - from) * 0.02)) % wide + wide) % wide - f.ex - 10; tuft(c, x + Math.sin(t * 1.5 + i) * 0.3, y, 2.4 + rnd() * 2.4 + (y - from) * 0.03, color, 0.55); }
  }
  /** The camp by day: used while grandfather speaks and gives. */
  function morning(c, f, t) {
    sky(c, f, '#4fa6de', '#e4f4f0', 0);
    for (const [k, y, s] of [[0, 0.74, 6], [0.55, 0.88, 4]]) cloud(c, ((t * 1.6 + k * f.ex * 2) % (f.ex * 2 + 30)) - f.ex - 15, -f.ey * y - f.low, s);
    hills(c, f, -10, 22, 26, 0, '#7fb0c9', 'rgba(24,44,54,.3)');
    hills(c, f, 0, 12, 21, 9, '#5d9a86', 'rgba(24,44,54,.3)');
    shape(c, [[-f.ex - 9, 4], [-f.ex * 0.3, -3], [f.ex * 0.4, 3], [f.ex + 9, -2], [f.ex + 9, f.ey + 60], [-f.ex - 9, f.ey + 60]], '#8cc85a');
    for (const k of [0, 1, 2]) larch(c, Math.min(f.ex - 6, 66) - k * 7, 2 + (k % 2) * 2, 17 - k, 'summer', k % 2);
    grass(c, f, 10, '#4d8f3d', t);
  }

  const KINDS = ['camel', 'horse', 'cow', 'sheep', 'goat'];
  /** words: the lines of the story. herd: how many of each kind, and their names. */
  function scenes(words, herd, names) {
    const write = (c, text, x, y, size) => { c.font = `900 ${size}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.lineWidth = size * 0.32; c.strokeText(text, x, y); c.fillStyle = INK; c.fillText(text, x, y); };
    return [
      { time: 6, text: words.dawn, draw(c, f, t, p) {
        const day = soft(p * 1.1);
        sky(c, f, mix('#101f3c', '#4fa6de', day), mix('#d9764a', '#fbe6bd', day), 4);
        const rnd = Art.seeded('stars');
        c.globalAlpha = 1 - day; for (let i = 0; i < 70; i++) blob(c, (rnd() * 2 - 1) * f.ex, -f.ey - f.low + rnd() * f.ey, 0.4, 0.4, '#ffffff'); c.globalAlpha = 1;
        const y = 14 - day * 34; blob(c, 16, y, 17, 17, 'rgba(255,214,130,.35)'); blob(c, 16, y, 11, 11, '#f7b733');
        const go = calm.matches ? 0 : t * 2;
        hills(c, f, -2, 30, 30, go * 0.4, mix('#2b3f63', '#7fb0c9', day), 'rgba(16,30,48,.4)');
        hills(c, f, 10, 17, 25, go * 0.8 + 8, mix('#24405a', '#5d9a86', day), 'rgba(16,30,48,.4)');
        shape(c, [[-f.ex - 9, 17], [-f.ex * 0.3, 11], [f.ex * 0.4, 17], [f.ex + 9, 11], [f.ex + 9, f.ey + 60], [-f.ex - 9, f.ey + 60]], mix('#24493f', '#8cc85a', day));
        grass(c, f, 24, mix('#1a352f', '#4d8f3d', day), t);
        ger(c, -20, 32, 34, { smoke: { lean: 0.12, phase: (t * 0.3) % 1 } }); ger(c, 16, 25, 20, { smoke: { lean: 0.12, phase: (t * 0.3 + 0.4) % 1 } });
        for (const [i, [x, gy]] of [[-2, 38], [8, 44], [19, 37], [30, 43], [38, 36]].entries()) animal(c, i === 3 ? 'goat' : 'sheep', x, gy, 9, { coat: i, graze: Math.sin(t * 0.8 + i) > 0, flip: i % 2 === 0 });
      } },
      { time: 8, text: words.talk, draw(c, f, t) {
        morning(c, f, t);
        ger(c, -27, 26, 52, { smoke: { lean: 0.25, phase: (t * 0.35) % 1 } });
        person(c, -2, 42, 29, { old: true, arm: 0.35 + Math.sin(t * 2.4) * 0.2 });
        person(c, 24, 43, 25, { flip: true, deel: '#2f8f5b', sash: '#f2b632', arm: 0.05 });
      } },
      { time: 10.5, text: words.herd, draw(c, f, t) {
        morning(c, f, t);
        // the pen is open, and they come out one kind after another
        const left = -f.ex + 2;
        for (const y of [18, 24]) { line(c, [[left - 6, y], [left + 13, y]], INK, 2.8, false); line(c, [[left - 6, y], [left + 13, y]], '#b9743c', 1.8, false); }
        for (const x of [0, 6, 12]) { line(c, [[left + x, 28], [left + x, 13]], INK, 2.6, false); line(c, [[left + x, 28], [left + x, 13]], '#b9743c', 1.6, false); }
        // in one row when there is room, else three behind and two in front
        const one = f.ex > 78, front = clamp(f.ey - f.low - 13, 44, 62);
        const order = KINDS.map((kind, i) => ({ kind, i, goal: one ? 58 - i * 24 : [f.ex - 13, 24, 7, -14, -13][i], row: one ? 36 : [28, front, 28, front, 28][i], s: { camel: 15, horse: 16, cow: 14, sheep: 16, goat: 15 }[kind] }));
        const said = []; // the numbers stay in front of all the animals
        for (const a of order.sort((q, r) => q.row - r.row || r.i - q.i)) {
          const p = calm.matches ? 1 : soft((t - 0.4 - a.i * 1.35) / 2.1);
          if (p <= 0) continue;
          const x = left - 14 + (a.goal - left + 14) * p, walk = p < 0.97;
          animal(c, a.kind, x - 5, a.row - 3, a.s * 0.8, { coat: 1, step: walk ? Math.sin(t * 9 + 1) * 0.1 : 0, graze: !walk });
          animal(c, a.kind, x, a.row, a.s, { coat: a.kind === 'horse' ? 2 : 0, step: walk ? Math.sin(t * 9) * 0.1 : 0 });
          const s = calm.matches ? 1 : clamp((t - 2 - a.i * 1.35) * 3, 0, 1);
          if (s) said.push([s, `${herd[a.kind]} ${names[a.kind].toLowerCase()}`, clamp(x, -f.ex + 12, f.ex - 11), a.row + 7.5 - (1 - s) * 4]);
        }
        for (const [s, text, x, y] of said) { c.globalAlpha = s; write(c, text, x, y, 4.8); c.globalAlpha = 1; }
        person(c, one ? left + 17 : left + 9, one ? 38 : (28 + front) / 2, 22, { old: true, arm: 0.6 + Math.sin(t * 2) * 0.15 });
      } },
      { time: 9, text: words.wish, draw(c, f, t) {
        morning(c, f, t);
        const s = 0.92 + (calm.matches ? 0.06 : Math.min(0.1, t * 0.012));
        c.save(); c.translate(-50 * s, 60 + f.low * 0.5 - 100 * s); c.scale(s, s);
        grandpa(c, { mood: t < 6.5 ? 'talk' : 'happy', t: calm.matches ? 1 : t }); c.restore();
      } },
      { time: 7, text: words.go, draw(c, f, t) {
        sky(c, f, '#4fa6de', '#fbeecb', 0);
        cloud(c, f.ex * 0.4 - t * 1.4, -f.ey * 0.7 - f.low, 6);
        const go = calm.matches ? 0 : t * 5;
        hills(c, f, -8, 26, 30, go * 0.3, '#7fb0c9', 'rgba(24,44,54,.3)'); hills(c, f, 2, 14, 24, go * 0.5, '#5d9a86', 'rgba(24,44,54,.3)');
        shape(c, [[-f.ex - 9, 9], [-f.ex * 0.3, 13], [f.ex * 0.3, 3], [f.ex + 9, -4], [f.ex + 9, f.ey + 60], [-f.ex - 9, f.ey + 60]], '#8cc85a');
        grass(c, f, 16, '#4d8f3d', t);
        // the family climbs away, smaller and smaller
        const p = calm.matches ? 0.4 : clamp(t / 7, 0, 1), k = 1 - p * 0.35, step = Math.sin(t * 9) * 0.1;
        const at = (n) => [4 + p * (f.ex - 18) - n * 11 * k, 26 - p * 17 + n * 2 * k];
        for (const n of [4, 3, 2, 1, 0]) { const [x, y] = at(n); if (n === 0) rider(c, x, y, 11 * k, { step }); else if (n < 3) packCamel(c, x, y, 10 * k, { step }); else animal(c, n === 3 ? 'cow' : 'sheep', x, y, 8 * k, { step }); }
        for (let i = 0; i < 7; i++) animal(c, i % 3 === 2 ? 'goat' : 'sheep', at(1.5)[0] - 6 + ((i * 13) % 34) * k, at(1)[1] + 8 * k + (i % 3) * 3 * k, 7 * k, { coat: i, step });
        const throwing = calm.matches ? 0.7 : Math.abs(Math.sin(t * 2.1));
        const X = -Math.min(f.ex - 16, 34);
        ger(c, X - 14, 30, 30, { smoke: { lean: 0.3, phase: (t * 0.35) % 1 } });
        person(c, X + 7, 45, 30, { old: true, arm: 0.5 + throwing * 0.7, ladle: true });
        for (let i = 0; i < 9; i++) { const q = (t * 0.9 + i / 9) % 1; blob(c, X + 24 + q * (12 + (i % 3) * 5), 14 - Math.sin(q * 3.1) * (9 + (i % 4) * 2) + q * 12, 0.8, 1.1, `rgba(255,255,255,${1 - q})`, INK, 0.12); }
      } },
    ];
  }

  root.Film = { scenes };
})(window);
