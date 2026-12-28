// The work that is done by hand: shearing, combing, haymaking, herding and the rest, and
// the reading of a sign. This file knows how each one feels. What comes of it is in engine.js,
// and the words come from main.js.
//
// Every game is drawn around the point 0, 0 in a square that always fits the screen (−50 to 50
// both ways). The picture goes on beyond the square as far as f.ex and f.ey.
(function (root) {
  const { TAU, INK, SKY, RANGE, LUSH, blob, line, shape, animal, person, rider, ger, larch, tuft, rock, cloud, puffs, hound } = Art;
  const $ = (id) => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const far = (a, b, x, y) => Math.hypot(a - x, b - y);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const buzz = (ms) => { try { if (Sound.on) navigator.vibrate?.(ms); } catch { /* not on this phone */ } };

  // ---------- small things several games draw ----------
  function bundle(c, x, y, s) {
    blob(c, x, y + s * 0.42, s * 0.62, s * 0.12, 'rgba(24,44,54,.25)');
    shape(c, [[x - s * 0.55, y + s * 0.4], [x - s * 0.5, y - s * 0.2], [x - s * 0.2, y - s * 0.42], [x + s * 0.25, y - s * 0.42], [x + s * 0.52, y - s * 0.18], [x + s * 0.55, y + s * 0.4]], '#e3b63f', INK, s * 0.07);
    for (const k of [-0.3, -0.08, 0.14, 0.34]) line(c, [[x + k * s, y - s * 0.3], [x + k * s * 1.15, y + s * 0.34]], '#b98a22', s * 0.05);
    line(c, [[x - s * 0.52, y + s * 0.06], [x + s * 0.52, y + s * 0.06]], '#c73a22', s * 0.1);
  }
  function heart(c, x, y, s, color = '#d2401d') {
    c.beginPath(); c.moveTo(x, y + s * 0.5);
    c.bezierCurveTo(x - s, y - s * 0.1, x - s * 0.5, y - s * 0.7, x, y - s * 0.2);
    c.bezierCurveTo(x + s * 0.5, y - s * 0.7, x + s, y - s * 0.1, x, y + s * 0.5);
    c.fillStyle = color; c.fill(); c.strokeStyle = INK; c.lineWidth = s * 0.12; c.stroke();
  }
  /** The thought of an animal that wants something. */
  function wish(c, x, y, draw) { blob(c, x - 3, y + 8.500, 1.4, 1.4, '#ffffff', INK, 0.5); blob(c, x, y, 7, 6.2, '#ffffff', INK, 0.8); draw(x, y); }
  /** An ovoo: a heap of stones with a blue khadag. */
  function ovoo(c, x, y, s) {
    for (const [dx, dy, r] of [[-0.42, 0, 0.26], [0, 0.02, 0.3], [0.42, 0, 0.26], [-0.22, -0.28, 0.25], [0.2, -0.28, 0.25], [0, -0.54, 0.22]]) blob(c, x + dx * s, y + dy * s - s * 0.2, r * s, r * s * 0.8, '#93a0a8', INK, s * 0.05);
    line(c, [[x, y - s * 0.8], [x, y - s * 1.6]], '#8a5a2c', s * 0.08, false);
    line(c, [[x, y - s * 1.5], [x + s * 0.5, y - s * 1.36], [x + s * 0.9, y - s * 1.5]], '#1f7fd0', s * 0.2);
  }
  function finger(c, x, y, down) {
    c.save(); c.translate(x, y + (down ? 0 : -3)); c.scale(0.9, 0.9);
    if (down) blob(c, 0, 0, 5.5, 5.5, 'rgba(255,255,255,.45)', '#ffffff', 0.9);
    shape(c, [[-1.9, 0.6], [0, -1.8], [1.9, 0.6], [2.2, 7], [7.5, 9], [8.5, 13], [6.5, 20], [-2, 20], [-6.5, 13.5], [-5, 11.5], [-2, 12.8]], '#fffdf5', INK, 0.9);
    c.restore();
  }

  /** The land behind the work: sky, far mountains, the pasture and somebody's ger. Drawn once for each size. */
  function backdrop(c, f, season, { night = false, dust = false, line: horizon = -14, camp = true } = {}) {
    const { ex, ey } = f;
    const top = night ? ['#101f3c', '#40598a'] : dust ? ['#b06a35', '#ecc48a'] : SKY[season];
    const sky = c.createLinearGradient(0, -ey, 0, horizon + 6);
    sky.addColorStop(0, top[0]); sky.addColorStop(1, top[1]);
    c.fillStyle = sky; c.fillRect(-ex - 1, -ey - 30, ex * 2 + 2, ey + horizon + 42);
    const rnd = Art.seeded('work' + season);
    if (night) { for (let i = 0; i < 60; i++) blob(c, (rnd() * 2 - 1) * ex, -ey + rnd() * (ey + horizon), 0.35, 0.35, '#ffffff'); blob(c, ex * 0.6, -ey + 14, 7, 7, '#f7edc4'); }
    const tint = (color) => (night ? Art.mix(color, '#13263f', 0.62) : dust ? Art.mix(color, '#b9743c', 0.45) : color);
    for (const [k, h] of [[0, 15], [1, 9]]) {
      const pts = [[-ex - 4, horizon + 5]];
      for (let x = -ex - 4, i = 0; x <= ex + 20; x += 17, i++) pts.push([x, horizon - h * (i % 2 ? 1 : 0.45) * (0.7 + rnd() * 0.6)]);
      pts.push([ex + 24, horizon + 5]);
      shape(c, pts, tint(RANGE[season][k]), Art.alpha(INK, 0.35), 0.5);
    }
    const near = LUSH[season === 'winter' ? 'steppe' : 'valley'][season];
    const snow = season === 'winter';
    shape(c, [[-ex - 9, horizon + 3], [-ex * 0.4, horizon - 3], [ex * 0.3, horizon + 2], [ex + 9, horizon - 3], [ex + 9, ey + 9], [-ex - 9, ey + 9]], tint(snow ? '#dbe6ef' : Art.mix(near, '#ffffff', 0.16)));
    shape(c, [[-ex - 9, horizon + 15], [-ex * 0.3, horizon + 10], [ex * 0.4, horizon + 16], [ex + 9, horizon + 9], [ex + 9, ey + 9], [-ex - 9, ey + 9]], tint(snow ? '#eef4f8' : near));
    if (camp) {
      const at = -Math.min(ex - 14, 62);
      ger(c, at, horizon + 9, 19); if (ex > 60) ger(c, at + 19, horizon + 6, 13);
      for (const k of [0, 1, 2]) larch(c, Math.min(ex - 6, 70) - k * 6, horizon + 5 + (k % 2) * 2, 13 - k, season, k % 2);
    }
    for (let i = 0; i < ex * 0.7; i++) tuft(c, (rnd() * 2 - 1) * ex, horizon + 18 + rnd() * (ey - horizon - 18), 1.6 + rnd() * 1.6, tint(Art.mix(near, snow ? '#8f8a6a' : '#1f4a33', 0.45)), 0.4);
  }

  /** A large animal seen from the side, standing with its feet at 0, 36. What grows on it is drawn over it. */
  function big(c, kind, { t, blink, happy }) {
    const goat = kind === 'goat';
    const skin = goat ? '#d9cdbb' : '#f1d6c2', dark = goat ? '#6d6258' : '#4a3830';
    blob(c, 0, 37, 34, 4, 'rgba(24,44,54,.25)');
    for (const x of [-20, -12, 13, 21]) { line(c, [[x, 20], [x, 34]], INK, 5.8, false); line(c, [[x, 20], [x, 34]], dark, 4.2, false); }
    if (goat) line(c, [[-29, 0], [-35, -9]], skin, 5);
    shape(c, [[-30, 4], [-22, -9], [0, -12], [20, -10], [30, 0], [29, 16], [12, 25], [-12, 25], [-28, 18]], skin, INK, 1.4);
    line(c, [[22, -4], [31, -16]], INK, 14.500); line(c, [[22, -4], [31, -16]], skin, 12);
    c.save();
    c.translate(35, -20); c.rotate(Math.sin(t * 2) * 0.04 - (happy ? 0.12 : 0));
    if (goat) { line(c, [[-2, -7], [-7, -18], [-15, -23]], INK, 4.6); line(c, [[-2, -7], [-7, -18], [-15, -23]], '#a59782', 3); }
    line(c, [[-6, -3], [-15, 1 + Math.sin(t * 2.6)]], INK, 5.6); line(c, [[-6, -3], [-15, 1 + Math.sin(t * 2.6)]], dark, 4);
    shape(c, [[-9, -6], [0, -9], [9, -3], [15, 6], [12, 12], [3, 12], [-7, 6]], goat ? skin : dark, INK, 1.3);
    if (goat) line(c, [[5, 12], [4, 20]], '#fffaf0', 3.4);
    if (happy || blink) line(c, happy ? [[-1.5, -1], [1, -3.5], [3.5, -1]] : [[-1.5, -1.5], [3.5, -1.5]], goat ? INK : '#fff7ea', 1.2);
    else { blob(c, 1, -2, 2.5, 2.5, '#fff7ea', INK, 0.5); blob(c, 1.6, -1.8, 1.3, 1.5, INK); }
    blob(c, 12, 6, 0.8, 0.8, goat ? INK : '#1c1412');
    line(c, [[8, 10 + Math.sin(t * 7) * 0.5], [12.5, 9.5]], goat ? INK : '#1c1412', 0.9);
    c.restore();
  }

  function scissors(c, x, y, down, t) {
    const a = down ? 0.16 + Math.abs(Math.sin(t * 22)) * 0.3 : 0.4;
    for (const k of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(0.7 + k * a); shape(c, [[0, 0], [2.4 * k, -9], [0, -17]], '#cfd8de', INK, 0.8, false); line(c, [[0, 0], [k * 1.5, 8]], INK, 3.4); line(c, [[0, 0], [k * 1.5, 8]], '#d2401d', 2.2); c.restore(); }
  }

  // ---------- the games ----------
  // touch: the finger moves over a point. tap: it comes down. key: one step of the work without a finger.
  // done: true when finished. bar: 0–1 for the bar above; without it the bar shows the time left for three stars.
  const GAMES = {
    shear(f) {
      let n = 0, piled = 0, cut = 0;
      const wool = () => {
        const list = [];
        for (let row = -2; row <= 2; row++) for (let k = -4; k <= 4; k++) {
          const x = k * 9.4 + (row % 2 ? 4.7 : 0), y = 6 + row * 7.6;
          if ((x / 32) ** 2 + ((y - 6) / 20) ** 2 <= 1) list.push({ x: x + rand(-0.7, 0.7), y: y + rand(-0.7, 0.7), r: rand(6.8, 8) });
        }
        return list;
      };
      const fresh = () => ({ x: calm.matches ? REST : -f.ex - 46, wool: wool(), away: 0, hop: 0 });
      let sheep;
      const REST = -7;
      const ready = () => Math.abs(sheep.x - REST) < 6 && !sheep.away;
      sheep = fresh();
      const take = (w) => {
        sheep.wool.splice(sheep.wool.indexOf(w), 1);
        sheep.hop = Math.max(sheep.hop, 0.12);
        f.hit('snip');
        f.fly(sheep.x + w.x, w.y, 33 + rand(-6, 6), 47 - Math.min(9, piled * 0.2) + rand(-2, 2), (c, x, y) => blob(c, x, y, w.r * 0.62, w.r * 0.56, '#fffef8', INK, 0.7), 0.5, () => { piled++; });
        if (sheep.wool.length) return;
        n++; sheep.away = 0.001; sheep.hop = 1.2;
        f.cheer(sheep.x, 0);
      };
      return {
        times: [13, 23],
        done: () => n >= 2 && Math.abs(sheep.x) > f.ex + 36,
        touch(x, y) { if (ready()) for (const w of [...sheep.wool]) if (far(x, y, sheep.x + w.x, w.y) < 8.4) take(w); },
        key() { if (ready()) for (const w of sheep.wool.slice(-4)) take(w); },
        demo: (k) => ({ x: -24 + k * 48, y: 6 + Math.sin(k * 9) * 9, down: true }),
        draw(c, t, dt) {
          if (sheep.away) { sheep.away += dt; if (sheep.away > 0.5) sheep.x += dt * 130; if (sheep.x > f.ex + 40 && n < 2) sheep = fresh(); } else if (sheep.x < REST) sheep.x = Math.min(REST, sheep.x + dt * 130);
          sheep.hop = Math.max(0, sheep.hop - dt);
          const walking = sheep.away > 0.5 || sheep.x < REST - 1;
          c.save(); c.translate(sheep.x, -Math.abs(Math.sin(t * 11)) * (walking ? 3.5 : sheep.hop > 0.3 ? 6 : sheep.hop * 8));
          big(c, 'sheep', { t, blink: t % 2.9 < 0.12, happy: sheep.away > 0 });
          for (const w of sheep.wool) blob(c, w.x, w.y, w.r + 1.1, w.r + 1.1, INK);
          for (const w of sheep.wool) { blob(c, w.x, w.y, w.r, w.r, '#fbfaf3'); c.beginPath(); c.arc(w.x, w.y, w.r * 0.52, 0.4, 3.6); c.strokeStyle = 'rgba(110,125,135,.55)'; c.lineWidth = 0.9; c.stroke(); }
          c.restore();
          // the wool on its felt mat
          shape(c, [[14, 49.500], [19, 45], [46, 45], [49, 49.500]], '#1c5f9e', INK, 0.9, false);
          for (let i = 0; i < Math.min(26, piled); i++) blob(c, 33 + ((i * 7.3) % 22) - 11 + (i > 13 ? 1.5 : 0), 46 - Math.floor(i / 9) * 3.4, 4.2, 3.6, '#fffef8', INK, 0.6);
        },
        tool: scissors,
      };
    },
    comb(f) {
      const hair = [];
      for (let k = 0; k < 11; k++) for (let row = 0; row < 3; row++) hair.push({ x: -27 + k * 5.4, y: -8 + row * 10 + rand(-1, 1), on: true });
      let ball = 0, cross = 0, over = 0;
      const left = () => hair.filter((h) => h.on);
      const take = (h) => {
        h.on = false; ball++;
        f.hit('comb');
        f.fly(h.x - 4, h.y + 8, -34, 44, (c, x, y) => { blob(c, x, y, 2.4, 2, '#e9d6b6', INK, 0.4); }, 0.55);
        if (!left().length) { over = 0.001; f.cheer(0, 0); }
      };
      return {
        times: [10, 19],
        done: () => over > 1.1,
        touch(x, y, dx, dy) {
          if (over) return;
          if (dy < -0.8) { if (left().some((h) => far(x + 4, y, h.x, h.y + 5) < 7) && !cross) { cross = 0.6; f.label(f.words.combUp, 'bad'); f.hit('thud'); } return; }
          if (dy > 0.05) for (const h of left()) if (Math.abs(x + 4 - h.x) < 4.6 && y > h.y && y < h.y + 13) take(h);
        },
        key() { for (const h of left().slice(0, 4)) take(h); },
        demo: (k) => { const q = (k * 3) % 1; return { x: -18 + Math.floor(k * 3) * 16, y: q < 0.75 ? -12 + (q / 0.75) * 38 : 26 - ((q - 0.75) / 0.25) * 38, down: q < 0.75 }; },
        draw(c, t, dt) {
          cross = Math.max(0, cross - dt); if (over) over += dt;
          c.save(); c.translate((cross ? Math.sin(t * 50) * 1.6 : 0) - 4, over ? -Math.abs(Math.sin(t * 10)) * 5 : 0);
          big(c, 'goat', { t, blink: t % 3.1 < 0.12 || cross > 0, happy: over > 0 });
          for (const h of hair) {
            if (!h.on) { line(c, [[h.x, h.y], [h.x + 0.6, h.y + 8]], 'rgba(120,100,78,.45)', 0.7); continue; }
            const s = Math.sin(t * 2 + h.x) * 0.8;
            for (const k of [-2, 0, 2]) line(c, [[h.x + k, h.y], [h.x + k + s * 0.5, h.y + 6], [h.x + k * 1.5 + s, h.y + 12]], INK, 3);
            for (const k of [-2, 0, 2]) line(c, [[h.x + k, h.y], [h.x + k + s * 0.5, h.y + 6], [h.x + k * 1.5 + s, h.y + 12]], k ? '#efe0c6' : '#dcc7a3', 2);
          }
          c.restore();
          const r = 3 + ball * 0.24;
          blob(c, -34, 47.500, r + 2, 2, 'rgba(24,44,54,.2)'); blob(c, -34, 47 - r * 0.8, r, r * 0.85, '#e9d6b6', INK, 0.9);
          c.beginPath(); c.arc(-34, 47 - r * 0.8, r * 0.55, 0.3, 4.4); c.strokeStyle = '#b89d6d'; c.lineWidth = 0.8; c.stroke();
        },
        tool(c, x, y) {
          for (const [color, w] of [[INK, 1.9], ['#cfd8de', 1]]) for (const k of [-5, -2.5, 0, 2.5, 5]) line(c, [[x + k * 0.4, y - 12], [x + k, y - 3], [x + k, y + 1], [x + k + 1.2, y + 1.6]], color, w);
          line(c, [[x, y - 11], [x + 2, y - 26]], INK, 5.2); line(c, [[x, y - 11], [x + 2, y - 26]], '#b9743c', 3.8);
        },
      };
    },

    /** Three swaths of grass. Every one is a bundle, and every one is taken from what the land keeps. */
    cut(f) {
      const { most, share } = f.data;
      const rows = [0, 1, 2].map((r) => ({ y: 4 + r * 18, open: r < most, stack: 0, tufts: Array.from({ length: 17 }, (_, i) => ({ x: -46 + i * 5.7 + rand(-0.8, 0.8), up: r < most, h: rand(13, 17) + r * 1.4, fall: 0 })) }));
      let amount = 0;
      const tell = () => { f.level(share[amount]); f.label(f.words.takes(Math.round(share[amount] * 100)), share[amount] > 0.5 ? 'bad' : 'good'); };
      const take = (row, h) => {
        h.up = false; h.fall = 0.001;
        f.hit('swish', null, 60);
        f.spark(h.x, row.y - 6, ['#e2c14c', '#8fa548'], 2);
        const up = row.tufts.filter((x) => x.up);
        if (up.length > 1 || row.stack) return;
        for (const x of up) { x.up = false; x.fall = 0.001; }
        row.stack = 0.001; amount++;
        f.cheer(0, row.y - 8, '+1'); tell();
        if (share[amount] > 0.5) { f.mood('sad'); buzz(60); }
      };
      return {
        mark: 0.5, start: tell,
        done: () => amount >= most && rows.every((r) => !r.stack || r.stack > 0.9),
        amount: () => amount,
        stars: () => (share[amount] > 0.5 ? 1 : amount ? 3 : 2),
        touch(x, y) { for (const row of rows) if (row.open && y < row.y + 4 && y > row.y - 15) for (const h of row.tufts) if (h.up && Math.abs(h.x - x) < 4) take(row, h); },
        key() { const row = [...rows].reverse().find((r) => r.open && !r.stack); if (row) for (const h of row.tufts.filter((x) => x.up).slice(0, 6)) take(row, h); },
        demo: (k) => ({ x: -44 + k * 88, y: rows[Math.max(0, most - 1)].y - 5, down: true }),
        draw(c, t, dt) {
          for (const row of rows) {
            for (const h of row.tufts) {
              if (h.fall) h.fall += dt;
              const lean = Math.sin(t * 1.7 + h.x * 0.1) * 1.2;
              if (h.up || !row.open) {
                const tall = row.open ? h.h : 5;
                for (const k of [-2.4, -0.8, 0.8, 2.4]) line(c, [[h.x + k * 0.5, row.y], [h.x + k + lean * 0.4, row.y - tall * 0.6], [h.x + k * 1.5 + lean, row.y - tall]], k > 0 ? '#c79c2c' : '#9a9a3a', 1.3);
                if (row.open) blob(c, h.x + lean + 1, row.y - tall, 1.1, 2.2, '#e8c45a', '#8f6a1c', 0.4);
              } else {
                for (const k of [-1.6, 0, 1.6]) line(c, [[h.x + k, row.y], [h.x + k, row.y - 2.4]], '#b99a4a', 0.8, false);
                if (!row.stack || row.stack < 0.45) line(c, [[h.x - 4, row.y - 1], [h.x + 5, row.y - 1.6 - Math.max(0, 1 - h.fall * 4) * 9]], '#d8b144', 1.8);
              }
            }
            if (row.stack) { row.stack += dt; const p = clamp((row.stack - 0.3) * 3, 0, 1); if (p) bundle(c, 0, row.y - 5, 15 * (p < 1 ? p * 1.15 : 1)); }
          }
        },
        tool(c, x, y, down, t) {
          c.save(); c.translate(x, y); c.rotate(-0.5 + (down ? Math.sin(t * 16) * 0.25 : 0));
          line(c, [[2, 2], [22, 26]], INK, 3.4, false); line(c, [[2, 2], [22, 26]], '#a9793f', 2.2, false);
          shape(c, [[3, 3], [-6, -4], [-19, -5], [-7, 0], [0, 5]], '#d5dee4', INK, 0.8); c.restore();
        },
      };
    },

    /** Riding behind the animals. Used for the otor, for the pen and for driving them to shelter. */
    herd(f) {
      const { goal, kinds, wind = 0, poor = false } = f.data;
      const R = () => Math.min(f.ex, 74);
      const flock = Array.from({ length: 8 }, (_, i) => ({ kind: kinds[i % kinds.length], coat: i, x: rand(-0.45, 0.3) * R(), y: rand(-2, Math.min(f.ey, 52) - 10), vx: 0, vy: 0, home: 0, slot: 0, flip: false, wind: rand(0, 6) }));
      const me = { x: -R() + 8, y: 24, flip: false, go: 0 };
      let home = 0;
      const arrive = (a) => {
        a.home = 0.001; a.slot = home++;
        f.hit('step', 6 + home);
        f.cheer(R() - 12, a.y - 10, `${home}/8`, 0.4); f.level(home / 8);
      };
      const size = (a) => (goal === 'far' ? 10.5 : 13) * Math.min(1.35, R() / 50) + (a.y + 10) * 0.05;
      return {
        times: [15, 28], done: () => home >= 8 && flock.every((a) => a.home > 0.9),
        touch() {}, key() { const a = flock.find((x) => !x.home); if (a) { me.x = a.x - 16; me.y = a.y; arrive(a); } },
        demo: (k) => ({ x: -R() + 12 + k * R(), y: 18, down: true }),
        draw(c, t, dt) {
          const edge = R() - 15;
          const deep = Math.min(f.ey, 52) - 5;
          if (f.aim && f.going) {
            const [dx, dy] = [f.aim.x - me.x, f.aim.y - me.y], d = Math.hypot(dx, dy);
            const v = Math.min(d * 7, 74) * dt;
            if (d > 1) { me.x += (dx / d) * v; me.y = clamp(me.y + (dy / d) * v, -4, deep + 3); me.go = v > 0.15 ? me.go + dt : 0; if (Math.abs(dx) > 2) me.flip = dx < 0; }
          }
          for (const a of flock) {
            if (a.home) {
              a.home += dt;
              const to = goal === 'far' ? [f.ex + 30, a.y] : [R() - 10 + (a.slot % 2) * 11 - 2, 9 + a.slot * 4.6];
              const k = 1 - Math.exp(-dt * (goal === 'far' ? 1.6 : 4)); a.x += (to[0] - a.x) * k; a.y += (to[1] - a.y) * k; a.vx = a.home < 0.8 ? 20 : 0; a.flip = false; continue;
            }
            // the longer it takes, the more the animals find the way themselves
            let [ax, ay] = [-wind * 3 + Math.sin(t * 0.9 + a.wind) * 9 + Math.max(0, (f.clock || 0) - 16) * 4, Math.cos(t * 0.7 + a.wind * 2) * 7];
            const d = far(a.x, a.y, me.x, me.y);
            if (d < 27 && f.going) { const push = (1 - d / 27) * 420; const side = (a.x - me.x) / (d || 1); ax += (side < 0 ? side * 0.15 + 0.12 : side + 0.25) * push; ay += ((a.y - me.y) / (d || 1)) * push * 0.7; }
            for (const b of flock) if (b !== a && !b.home) { const e = far(a.x, a.y, b.x, b.y); if (e < 12) { ax += ((a.x - b.x) / (e || 1)) * 26; ay += ((a.y - b.y) / (e || 1)) * 26; } }
            const L = -R() + 9;
            if (a.x < L + 8) ax += (L + 8 - a.x) * 14; if (a.y < 0) ay += -a.y * 14; if (a.y > deep) ay -= (a.y - deep) * 14;
            const drag = Math.exp(-dt * 2.2); a.vx = clamp((a.vx + ax * dt) * drag, -30, 62); a.vy = clamp((a.vy + ay * dt) * drag, -34, 34);
            a.x = clamp(a.x + a.vx * dt, L, 999); a.y = clamp(a.y + a.vy * dt, -3, deep + 2);
            if (Math.abs(a.vx) > 5) a.flip = a.vx < 0;
            if (a.x > edge && f.going) arrive(a);
          }
          // where they have to go
          if (goal === 'far') { ovoo(c, R() - 9, 2, 9); ovoo(c, R() - 5, deep + 3, 12); }
          if (goal === 'lee') { if (!poor) rock(c, R() - 14, 6, 26, 21, '#8d745d'); rock(c, R() + 1, 9, 44, poor ? 9 : 36, '#a3876c'); }
          const fence = (y) => { for (const [col, w] of [[INK, 2.6], ['#b9743c', 1.6]]) { for (const dy of [0, 4]) line(c, [[R() - 16, y - dy - 2], [R() + 12, y - dy - 2]], col, w, false); for (let x = R() - 16; x < R() + 13; x += 9) line(c, [[x, y + 1], [x, y - 9]], col, w, false); } };
          if (goal === 'pen') fence(-5);
          const list = [...flock.map((a) => ({ y: a.y, draw: () => { const run = Math.hypot(a.vx, a.vy) > 7; animal(c, a.kind, a.x, a.y + (run ? -Math.abs(Math.sin(t * 13 + a.wind)) * 1.4 : 0), size(a), { coat: a.coat, flip: a.flip, graze: !run && !a.home, step: run ? Math.sin(t * 13 + a.wind) * 0.12 : 0 }); } })),
            { y: me.y, draw: () => rider(c, me.x, me.y - (me.go ? Math.abs(Math.sin(t * 14)) * 1.5 : 0), 12.5 * Math.min(1.35, R() / 50), { flip: me.flip, step: me.go ? Math.sin(t * 14) * 0.16 : 0 }) }];
          for (const x of list.sort((a, b) => a.y - b.y)) x.draw();
          if (goal === 'pen') fence(deep + 6);
          if (home < 8 && f.going) { const p = (t * 1.3) % 1; c.globalAlpha = 1 - p; line(c, [[edge - 12 + p * 9, deep / 2 - 5], [edge - 7 + p * 9, deep / 2], [edge - 12 + p * 9, deep / 2 + 5]], '#ffffff', 2.6, false); c.globalAlpha = 1; }
          if (wind) for (let i = 0; i < 9; i++) { const x = f.ex - ((t * 70 + i * 47) % (f.ex * 2 + 60)), y = -f.ey * 0.5 + i * (f.ey * 0.16); line(c, [[x, y], [x + 14, y - 1.5], [x + 30, y + 1]], 'rgba(255,238,205,.6)', 1.2); }
        },
      };
    },

    /** Hay for hungry animals: tap one and it eats. Each bundle given is a bundle gone. */
    feed(f) {
      const { hay, young } = f.data;
      const low = Math.min(f.ey, 62) - 15;
      const spots = [['cow', -27, 2, 20], ['sheep', 27, 0, 21], ['goat', -27, low, 21], ['camel', 25, low + 2, 18]].map(([kind, x, y, s]) => ({ kind: young ? kind : ['sheep', 'goat'][Math.abs(x) % 2], x, y, s: young ? s : 22, fed: 0, coming: false }));
      let left = hay, given = 0;
      const most = Math.min(hay, young ? 4 : 2);
      const give = (m) => {
        if (m.coming || left < 1 || given >= most) return;
        m.coming = true; left--; given++;
        f.hit('swish'); f.label(f.words.left(left));
        f.fly(0, 20, m.x + 11, m.y - 4, (c, x, y) => bundle(c, x, y, 9), 0.45, () => { m.fed = 0.001; f.hit('step', 6 + given * 2); f.cheer(m.x, m.y - 22, '', 0.6); f.hearts(m.x, m.y - 22); f.level(given / most); });
      };
      return {
        start: () => { f.level(0); f.label(f.words.left(left)); },
        done: () => given >= most && spots.every((m) => !m.coming || m.fed > 1.2),
        amount: () => given, stars: () => (most < (young ? 1 : 2) ? 1 : given >= Math.min(3, most) ? 3 : given >= 2 ? 2 : 1),
        tap(x, y) { const m = [...spots].sort((a, b) => far(x, y, a.x, a.y - 8) - far(x, y, b.x, b.y - 8))[0]; if (far(x, y, m.x, m.y - 8) < 21) give(m); },
        touch() {}, key() { const m = spots.find((s) => !s.coming); if (m) give(m); },
        demo: (k) => ({ x: k < 0.5 ? k * -42 : -21, y: 20 - Math.min(1, k * 2) * 24, down: k > 0.5 && k < 0.8 }),
        draw(c, t, dt) {
          for (const [i, m] of spots.entries()) {
            if (m.fed) m.fed += dt;
            const glad = m.fed && m.fed < 1.4;
            const flip = m.x > 0;
            animal(c, m.kind, m.x, m.y - (glad ? Math.abs(Math.sin(t * 10)) * 2.5 : 0), m.s, { coat: i, flip, graze: Boolean(m.fed) });
            if (young) animal(c, m.kind, m.x + (flip ? 17 : -17), m.y + 5 - (m.fed ? Math.abs(Math.sin(t * 8 + i)) * 4 : 0), m.s * 0.5, { coat: i + 1, flip });
            if (m.fed) bundle(c, m.x + (flip ? -13 : 13), m.y - 1, 6.5);
            else if (!m.coming && left > 0) wish(c, m.x + (flip ? 4 : -4), m.y - m.s * 1.2 - 3 + Math.sin(t * 3 + i) * 1.2, (x, y) => bundle(c, x, y - 0.4, 7));
          }
          for (let i = 0; i < Math.min(6, left); i++) bundle(c, (i % 3) * 7 - 7, 24 - Math.floor(i / 3) * 6, 9);
        },
      };
    },

    /** Strike when the ring closes on the hole. */
    chop(f) {
      const dry = !f.data.well;
      const NEED = 10;
      let got = 0, hits = 0, clean = 0, blow = 0, began = 0, over = 0;
      const cracks = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + rand(-0.2, 0.2); return [0, 1, 2, 3].map((k) => [Math.cos(a + rand(-0.2, 0.2) * k) * k * 9, 14 + Math.sin(a + rand(-0.2, 0.2) * k) * k * 5]); });
      const ring = (t) => 38 - (((t - began) % 1.05) / 1.05) * 32;
      const strike = (q) => {
        if (over) return;
        hits++; got += q; blow = 0.16;
        if (q > 2) clean++;
        f.hit('chop', q > 2 ? 5 + Math.min(9, clean) : null); f.shake(q > 2 ? 2.2 : 1); buzz(q > 2 ? 25 : 10);
        f.spark(0, 12, ['#ffffff', '#cfe9f7', '#8cc7e8'], q > 2 ? 12 : 5);
        f.pop(q > 2 ? f.words.perfect : q > 1 ? f.words.good : f.words.weak, 0, -12, q > 2 ? '#f2b632' : '#ffffff');
        f.level(got / NEED); began = f.t;
        if (got >= NEED) { over = 0.001; f.cheer(0, 0); f.hit(dry ? 'thud' : 'pour'); if (dry) f.mood('sad'); }
      };
      return {
        start: () => { f.level(0); began = f.t; },
        done: () => over > 1.7, stars: () => (clean / hits >= 0.7 ? 3 : clean / hits >= 0.35 ? 2 : 1),
        touch() {}, tap() { const d = Math.abs(ring(f.t) - 15); strike(d < 4.5 ? 2.5 : d < 9.5 ? 1.5 : 0.7); }, key() { strike(2.5); },
        demo: (k) => ({ x: 4, y: 16, down: (k * 3) % 1 > 0.7 }),
        draw(c, t, dt) {
          blow = Math.max(0, blow - dt); if (over) over += dt;
          shape(c, [[-f.ex - 8, 6], [-30, -5], [30, -5], [f.ex + 8, 6], [f.ex + 8, 40], [30, 48], [-30, 48], [-f.ex - 8, 40]], '#b3daef', INK, 1);
          for (const p of [[[-44, 10], [-30, 6], [-22, 12]], [[26, 32], [38, 26], [48, 30]], [[-36, 34], [-24, 38]]]) line(c, p, '#ffffff', 1.2, false);
          const p = clamp(got / NEED, 0, 1);
          for (const [i, k] of cracks.entries()) if (p * 9.5 > i) line(c, k, '#2f6f9e', 1.1, false);
          const r = over ? 20 : 4 + p * 9;
          blob(c, 0, 14, r + 1.6, (r + 1.6) * 0.55, '#ffffff', INK, 0.8); blob(c, 0, 14, r, r * 0.55, dry ? '#8c7762' : '#1d5c8f', INK, 0.7);
          if (!dry && (over || p > 0.4)) blob(c, -r * 0.25, 13, r * 0.4, r * 0.12, 'rgba(255,255,255,.5)');
          const near = over ? clamp(over * 1.6, 0, 1) : 0;
          animal(c, 'cow', -46 + near * 16, 14 + near * 6, 27, { graze: over && !dry }); animal(c, 'sheep', 46 - near * 18, 16 + near * 5, 22, { flip: true, graze: over && !dry }); animal(c, 'horse', 40 - near * 8, 0 + near * 4, 25, { flip: true, coat: 1, graze: over && !dry });
          if (over) return;
          if (f.going) {
            const R = ring(t), hot = Math.abs(R - 15) < 4.5;
            c.beginPath(); c.ellipse(0, 14, 15, 9, 0, 0, TAU); c.strokeStyle = hot ? '#f2b632' : 'rgba(20,40,58,.55)'; c.lineWidth = hot ? 4 : 2; c.stroke();
            c.beginPath(); c.ellipse(0, 14, R, R * 0.6, 0, 0, TAU); c.strokeStyle = hot ? '#d2401d' : '#ffffff'; c.lineWidth = 2.4; c.stroke();
          }
          const up = blow ? 0 : 13 + Math.sin(t * 3) * 1.5;
          line(c, [[2, 12 - up], [15, -30 - up]], INK, 4.6, false); line(c, [[2, 12 - up], [15, -30 - up]], '#a9793f', 3.2, false); line(c, [[0, 14 - up], [5, 0 - up]], INK, 5, false); line(c, [[0, 14 - up], [5, 0 - up]], '#8fa0ab', 3.4, false);
        },
      };
    },

    /** Pull the rope down, again and again, until the bucket is up. */
    well(f) {
      const NEED = 3;
      let up = 0, full = 0, tip = 0;
      const pull = (n) => {
        if (tip || full >= NEED) return;
        up += n; f.hit('step', null, 130);
        if (up < 1) return;
        up = 1; tip = 0.001; full++; f.hit('pour', 6 + full * 2); f.cheer(24, 22, `${full}/${NEED}`); f.level(full / NEED); buzz(20);
      };
      return {
        times: [9, 16], done: () => full >= NEED && tip > 0.95,
        touch(x, y, dx, dy) { if (dy > 0) pull(dy * 0.0135); }, key() { pull(0.34); },
        demo: (k) => { const q = (k * 2) % 1; return { x: 0, y: q < 0.7 ? -26 + (q / 0.7) * 34 : 8 - ((q - 0.7) / 0.3) * 34, down: q < 0.7 }; },
        draw(c, t, dt) {
          if (tip) { tip += dt; if (tip > 1 && full < NEED) { tip = 0; up = 0; } } else up = Math.max(0, up - dt * 0.07);
          blob(c, 0, 27, 21, 8, '#173a54', INK, 1.2);
          const y = 24 - up * 24;
          for (const [color, w] of [[INK, 5.4], ['#a9793f', 4]]) { line(c, [[-19, 28], [-15, -36]], color, w, false); line(c, [[19, 28], [15, -36]], color, w, false); line(c, [[-20, -34], [20, -34]], color, w, false); }
          blob(c, 0, -34, 5, 5, '#8fa0ab', INK, 1); line(c, [[0, -32], [0, y - 9]], '#e0b676', 1.5, false); line(c, [[4.5, -34], [5, -12 + Math.sin(up * 40) * 3]], '#e0b676', 1.5, false);
          if (up > 0.12) { c.save(); c.translate(0, y); c.rotate(tip ? 0.7 : Math.sin(t * 5) * 0.06); shape(c, [[-6.5, -8], [6.5, -8], [5, 5], [-5, 5]], '#b9743c', INK, 1, false); blob(c, 0, -8, 6.5, 2, '#4aa3d6', INK, 0.8); c.restore(); }
          for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; blob(c, Math.cos(a) * 22, 29 + Math.sin(a) * 8, 5.2, 4.2, i % 2 ? '#9aa6ad' : '#b1bbc0', INK, 0.8); }
          shape(c, [[20, 38], [50, 38], [47, 48], [23, 48]], '#8a5a2c', INK, 1, false); blob(c, 35, 38, 15, 3, '#5f3d1e', INK, 0.8); if (full) blob(c, 35, 38.500 - full * 0.2, 13, 2.4, '#4aa3d6');
          if (tip && tip < 0.6) line(c, [[6, y - 4], [20, y + 4], [33, 37]], '#4aa3d6', 3.4);
          for (const [i, [kind, x, fy]] of [['sheep', -38, 38], ['cow', -44, 18], ['horse', 44, 24]].entries()) animal(c, kind, x, fy - (full > i ? Math.abs(Math.sin(t * 8 + i)) * 2 : 0), 24, { coat: i, flip: x > 0 });
        },
      };
    },

    /** The horses paw the snow away and the sheep graze behind them. */
    dig(f) {
      const few = !f.data.well;
      const snow = [];
      for (let y = 2, r = 0; y < Math.min(f.ey, 50) - 2; y += 6.4, r++) for (let x = -44 + (r % 2) * 3.6; x <= 44; x += 7.2) snow.push({ x, y, r: rand(5, 6), on: true });
      const all = snow.length, need = few ? 0.5 : 0.86;
      const horse = { x: -40, y: 20, flip: false, go: 0 };
      let over = 0, tired = 0;
      const open = () => snow.filter((s) => !s.on).length / all;
      const clear = (x, y, reach) => {
        for (const s of snow) if (s.on && far(x, y, s.x, s.y) < reach) { s.on = false; f.hit('dig', null, 55); if (Math.random() < 0.4) f.spark(s.x, s.y, ['#ffffff', '#dfe9f2'], 2); }
        f.level(open() / need);
        if (!over && open() >= need) { over = 0.001; f.cheer(0, 10); if (few) f.mood('sad'); }
      };
      return {
        times: few ? [14, 24] : [11, 20], done: () => over > 1.4, touch() {}, key() { const s = snow.find((x) => x.on); if (s && !over) { horse.x = s.x; horse.y = s.y; clear(s.x + 5, s.y + 3, 17); } },
        demo: (k) => ({ x: -36 + k * 72, y: 12 + Math.sin(k * 10) * 10, down: true }),
        draw(c, t, dt) {
          if (over) over += dt;
          if (f.aim && f.going && !over) {
            const [dx, dy] = [f.aim.x - horse.x, f.aim.y - horse.y], d = Math.hypot(dx, dy), v = Math.min(d * 9, few ? 58 : 105) * dt;
            if (d > 1) { horse.x += (dx / d) * v; horse.y += (dy / d) * v; horse.go += dt; tired += dt; if (Math.abs(dx) > 2) horse.flip = dx < 0; clear(horse.x + (horse.flip ? -5 : 5), horse.y - 1, few ? 7.5 : 10.5); } else horse.go = 0;
          }
          const deep = Math.min(f.ey, 50);
          shape(c, [[-50, 0], [0, -3], [50, 0], [52, deep], [-52, deep]], '#c3ad62');
          for (let i = 0; i < 46; i++) tuft(c, -44 + ((i * 19.7) % 90), 5 + ((i * 11.3) % (deep - 5)), 5, i % 3 ? '#8c8a3a' : '#6f8a3a', 1);
          for (const s of snow) if (s.on) blob(c, s.x, s.y + 0.8, s.r + 0.8, s.r + 0.6, '#b9cbdb');
          for (const s of snow) if (s.on) blob(c, s.x, s.y, s.r + 0.6, s.r + 0.2, '#ffffff');
          const came = clamp(open() / need, 0, 1);
          for (let i = 0; i < 5; i++) if (came > i * 0.19 + 0.05) animal(c, i % 3 === 2 ? 'goat' : 'sheep', -38 + i * 18, 12 + ((i * 13) % 26) - (over ? Math.abs(Math.sin(t * 9 + i)) * 2 : 0), 17, { coat: i, graze: !over, flip: i % 2 === 1 });
          animal(c, 'horse', horse.x, horse.y, 25, { coat: 0, flip: horse.flip, graze: horse.go > 0, step: horse.go ? Math.sin(t * 15) * 0.16 : 0 });
        },
      };
    },

    /** Night. Wolves come from every side; light or the dog drives them off. */
    wolf(f) {
      const { dogs, well } = f.data;
      const hidden = dogs && !well;
      const MID = 14, COUNT = 10;
      const list = Array.from({ length: COUNT }, (_, i) => ({ at: 0.6 + i * 1.05, a: rand(0, TAU), v: 13 + i * 0.7, x: 0, y: 0, state: 'wait', gone: 0 }));
      const dog = { x: -14, y: 24, flip: false, go: 0 };
      let start = null, close = 0, fright = 0;
      const chase = (w) => { w.state = 'away'; f.hit('thud', 5 + (list.filter((x) => x.state === 'away' || x.state === 'gone').length % 9)); f.pop('!', w.x, w.y - 12, '#f2b632'); f.spark(w.x, w.y, ['#f2b632', '#ffffff'], 5); buzz(12); };
      return {
        start: () => { start = f.t; f.level(0); }, done: () => list.every((w) => w.state === 'gone'),
        stars: () => (close < 1 ? 3 : close < 3 ? 2 : 1),
        touch() {}, key() { const w = list.find((x) => x.state === 'come'); if (w) chase(w); },
        demo: (k) => ({ x: Math.cos(k * TAU) * 32, y: MID + Math.sin(k * TAU) * 22, down: true }),
        draw(c, t, dt) {
          const now = start === null ? 0 : t - start;
          fright = Math.max(0, fright - dt);
          const aim = f.aim || { x: 0, y: MID };
          if (dogs) { const [dx, dy] = [aim.x - dog.x, aim.y - dog.y], d = Math.hypot(dx, dy), v = Math.min(d * 9, 105) * dt; if (d > 1.5 && f.going) { dog.x += (dx / d) * v; dog.y += (dy / d) * v; dog.go += dt; if (Math.abs(dx) > 2) dog.flip = dx < 0; } else dog.go = 0; }
          const guard = dogs ? dog : aim;
          ger(c, -14, MID - 8, 22);
          for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; animal(c, i % 4 === 3 ? 'goat' : 'sheep', Math.cos(a) * (13 - (i % 2) * 5), MID + 4 + Math.sin(a) * 8 - (fright ? Math.abs(Math.sin(t * 16 + i)) * 4 : 0), 12, { coat: i, flip: i % 2 === 0 }); }
          for (const w of list) {
            if (w.state === 'gone') continue;
            if (w.state === 'wait') { if (start === null || now < w.at) continue; w.state = 'come'; const r = Math.min(76, Math.hypot(Math.min(f.ex, 70), Math.min(f.ey, 60))); w.x = clamp(Math.cos(w.a) * r, -f.ex - 6, f.ex + 6); w.y = clamp(MID + Math.sin(w.a) * r * 0.8, -12, f.ey + 6); }
            const [dx, dy] = [w.x, w.y - MID], d = Math.hypot(dx, dy) || 1;
            if (w.state === 'come') {
              w.x -= (dx / d) * w.v * dt; w.y -= (dy / d) * w.v * dt;
              if (far(w.x, w.y - 4, guard.x, guard.y) < (dogs ? 11 : 13) && f.aim) chase(w);
              else if (d < 17) { close++; fright = 0.8; w.state = 'away'; f.shake(2.5); f.hit('thud'); f.pop(f.words.scared, 0, MID - 16, '#ff9a7d'); buzz(80); }
            } else { w.gone += dt; w.x += (dx / d) * 62 * dt; w.y += (dy / d) * 62 * dt; if (w.gone > 0.9) { w.state = 'gone'; f.level(list.filter((x) => x.state === 'gone').length / COUNT); } }
            const lit = far(w.x, w.y, guard.x, guard.y) < 26 || d < (hidden ? 27 : 200);
            c.globalAlpha = (lit ? 1 : 0.12) * (w.state === 'away' ? clamp(1 - w.gone, 0, 1) : 1);
            hound(c, w.x, w.y, 15, { flip: (w.state === 'away') !== dx > 0, step: Math.sin(t * 13 + w.a) * 0.13 });
            c.globalAlpha = 1;
          }
          if (dogs) hound(c, dog.x, dog.y - (dog.go ? Math.abs(Math.sin(t * 15)) * 1.5 : 0), 16, { dog: true, flip: dog.flip, step: dog.go ? Math.sin(t * 15) * 0.15 : 0 });
          else {
            const g = c.createRadialGradient(aim.x, aim.y, 1, aim.x, aim.y, 25); g.addColorStop(0, 'rgba(255,226,140,.75)'); g.addColorStop(1, 'rgba(255,210,110,0)'); c.fillStyle = g; c.beginPath(); c.arc(aim.x, aim.y, 25, 0, TAU); c.fill();
            line(c, [[aim.x, aim.y - 7], [aim.x, aim.y - 11]], INK, 1.4, false); shape(c, [[aim.x - 4, aim.y - 6], [aim.x + 4, aim.y - 6], [aim.x + 3.4, aim.y + 5], [aim.x - 3.4, aim.y + 5]], '#ffe08a', INK, 1.1, false); blob(c, aim.x, aim.y, 1.5, 2.8, '#d2401d');
          }
        },
      };
    },

    /** Coaxing a camel: a slow tune, played on the beat. */
    song(f) {
      const TUNE = [5, 7, 8, 10, 9, 8, 7, 10];
      const notes = TUNE.map((n, i) => ({ n, at: 1.7 + i * 0.95, hit: 0, y: (n - 7.5) * -2.4 }));
      const X = -24;
      let start = null, love = 0, over = 0;
      const row = () => -Math.min(f.ey - 16, 34);
      const play = (note, q) => { note.hit = q; love++; f.hit('pop', note.n); f.pop(q > 1 ? f.words.perfect : f.words.good, X, row() - 13, q > 1 ? '#f2b632' : '#ffffff'); f.spark(X, row() + note.y, ['#f2b632', '#ffffff', '#1f7fd0'], q > 1 ? 9 : 4); f.level(love / notes.length); buzz(12); };
      const due = () => notes.find((n) => !n.hit);
      return {
        start: () => { start = f.t; f.level(0); }, done: () => over > 2,
        stars: () => (love >= 7 ? 3 : love >= 4 ? 2 : 1),
        touch() {}, tap() { const now = f.t - start; const n = notes.filter((x) => !x.hit).sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0]; if (!n) return; const d = Math.abs(n.at - now); if (d < 0.26) play(n, d < 0.11 ? 2 : 1); else f.hit('pop'); }, key() { const n = due(); if (n) play(n, 2); },
        demo: (k) => ({ x: X, y: row() + 4, down: (k * 3) % 1 > 0.6 }),
        draw(c, t, dt) {
          const now = start === null ? 0 : t - start;
          for (const n of notes) if (!n.hit && start !== null && now - n.at > 0.3) n.hit = -1;
          if (start !== null && !due()) over += dt;
          const Y = row();
          for (const k of [-6, 0, 6]) { const pts = []; for (let x = -f.ex - 5; x <= f.ex + 10; x += 9) pts.push([x, Y + k + Math.sin(x * 0.05 + t) * 1.2]); line(c, pts, 'rgba(255,255,255,.75)', 0.9); }
          blob(c, X, Y, 9, 9, 'rgba(255,255,255,.35)', '#d2401d', 2);
          for (const n of notes) if (n.hit <= 0) {
            const x = X + (n.at - (start === null ? 0 : now)) * 40; if (x > f.ex + 8 || x < X - 40) continue;
            c.globalAlpha = n.hit < 0 ? 0.25 : 1; line(c, [[x + 3, Y + n.y], [x + 3, Y + n.y - 12], [x + 8, Y + n.y - 9]], INK, 1.7); blob(c, x, Y + n.y, 4.2, 3.4, '#f2b632', INK, 1.1); c.globalAlpha = 1;
          }
          const p = over ? 1 : love / notes.length;
          animal(c, 'camel', -16, 42, 28, { coat: 0, graze: over > 0 }); if (p > 0.5) for (const k of [0, 1]) { const d = (t * 0.7 + k * 0.5) % 1; blob(c, 21, (over ? 30 : -5) + d * 14, 1, 1.5, `rgba(74,163,214,${1 - d})`); }
          animal(c, 'camel', 48 - p * 10, 45 - Math.abs(Math.sin(t * 7)) * (over ? 4 : p * 1.5), 14, { coat: 1, flip: true });
          for (let i = 0; i < Math.floor(p * 4 + 0.01); i++) heart(c, 26 + i * 7, 8 - i * 4 + Math.sin(t * 3 + i) * 1.4, 4.6);
        },
      };
    },

    /** Hold to pour the milk, let go when it reaches the green. */
    bottle(f) {
      const ROUNDS = 3;
      let level = 0, round = 0, good = 0, holding = false, drink = 0, band = 0.68;
      const judge = () => {
        holding = false; if (level < 0.08) { level = 0; return; }
        const ok = Math.abs(level - band) < 0.12;
        if (ok) good++;
        round++; drink = 0.9; f.hit(ok ? 'pour' : 'thud', ok ? 7 + good * 2 : null); f.level(round / ROUNDS);
        if (ok) { f.cheer(20, 0, f.words.good); f.hearts(24, 10); } else f.pop(level > band ? f.words.much : f.words.little, -24, -30, '#ffffff');
      };
      return {
        start: () => f.level(0), done: () => round >= ROUNDS && drink <= 0, stars: () => (good >= 3 ? 3 : good === 2 ? 2 : 1),
        touch() {}, tap() { if (!drink && round < ROUNDS) holding = true; }, lift() { if (holding) judge(); }, key() { if (!drink && round < ROUNDS) { level = band; judge(); } },
        demo: (k) => ({ x: -24, y: 26, down: k < 0.75 }),
        draw(c, t, dt) {
          if (holding) { level += dt * 0.62; f.hit('pour', null, 260); if (level >= 1) { level = 1; judge(); } }
          if (drink) { drink = Math.max(0, drink - dt); level = Math.max(0, level - dt * 1.4); if (!drink) { level = 0; band = [0.68, 0.52, 0.8][round % 3]; } }
          shape(c, [[-36, -30], [-12, -30], [-10, 26], [-38, 26]], '#f5efe2', INK, 1.6, false);
          const y = (n) => 24 - n * 52;
          c.fillStyle = '#ffffff'; c.fillRect(-36.5, y(level), 25, 24 - y(level) + 1); c.fillStyle = 'rgba(47,158,99,.45)'; c.fillRect(-36, y(band + 0.12), 24, y(band - 0.12) - y(band + 0.12));
          line(c, [[-36, y(band)], [-12, y(band)]], '#17744a', 1.6, false); line(c, [[-36.500, y(level)], [-11.500, y(level)]], '#4aa3d6', 1.4, false);
          shape(c, [[-28, -30], [-27, -39], [-21, -39], [-20, -30]], '#b9743c', INK, 1.2, false);
          animal(c, 'camel', 27, 40 - (drink ? Math.abs(Math.sin(t * 9)) * 2.5 : 0), 23, { coat: 1, flip: true, graze: drink > 0 });
          if (holding) line(c, [[-24, -46], [-24, y(level)]], '#ffffff', 3);
        },
      };
    },

    /**
     * Before winter. On the left the animals that stay, on the right the pen of those to trade. A tap sends
     * an animal across, another tap brings it back. One picture is ten animals, and ten animals are one bundle.
     */
    trade(f) {
      const { sheep, goats, state } = f.data; // tens that may go; state(s, g) tells how things stand then
      const herd = [...Array.from({ length: sheep }, () => 'sheep'), ...Array.from({ length: goats }, () => 'goat')].map((kind, i) => ({ kind, i, sold: 0, x: null, y: 0 }));
      let order = 0;
      const COLS = 4, STEP = 11.2, TOP = 13;
      const count = (kind) => herd.filter((a) => a.kind === kind && a.sold).length;
      const now = () => state(count('sheep'), count('goat'));
      const rows = () => clamp(Math.floor((Math.min(f.ey - f.low, 70) - 3 - TOP) / 11.5) + 1, 3, 6);
      /** Where everyone stands. What does not fit is only counted. */
      const places = () => {
        const n = rows() * COLS, out = [];
        const stay = herd.filter((a) => !a.sold), pen = herd.filter((a) => a.sold).sort((a, b) => a.sold - b.sold);
        const goat = stay.filter((a) => a.kind === 'goat').slice(0, COLS * 2);
        const lines = Math.ceil(goat.length / COLS);
        const first = stay.filter((a) => a.kind === 'sheep').slice(0, n - lines * COLS);
        const set = (list, x0, row0) => list.forEach((a, i) => out.push({ a, x: x0 + (i % COLS) * STEP, y: TOP + (row0 + Math.floor(i / COLS)) * 11.5 }));
        set(first, -43, 0); set(goat, -43, Math.ceil(first.length / COLS)); set(pen.slice(0, n), 9.5, 0);
        return { out, more: [stay.length - first.length - goat.length, Math.max(0, pen.length - n)] };
      };
      const tell = () => {
        const s = now(), n = count('sheep') + count('goat');
        f.label(f.words.stock(s), s.hay >= s.need ? 'good' : 'bad');
        f.button('stop', f.words.deal(n)); f.button('undo', null, !n);
      };
      const cross = (a) => { a.sold = a.sold ? 0 : ++order; f.hit(a.sold ? 'step' : 'pop', a.sold ? 5 + (count(a.kind) % 8) : 5); f.touched = true; tell(); buzz(10); };
      const text = (c, words, x, y, size, color = INK) => { c.font = `900 ${size}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = '#ffffff'; c.lineWidth = size * 0.3; c.strokeText(words, x, y); c.fillStyle = color; c.fillText(words, x, y); };
      return {
        plain: true, start: tell, done: () => false, stars: () => 0,
        amount: () => ({ sheep: count('sheep'), goat: count('goat') }),
        undo() { for (const a of herd) a.sold = 0; f.hit('pop'); tell(); },
        touch() {}, tap(x, y) { const p = places().out.find((q) => Math.abs(q.x - x) < STEP / 2 && y < q.y + 2 && y > q.y - 9.8); if (p) cross(p.a); }, key() { const a = herd.find((q) => !q.sold); if (a) cross(a); },
        demo: (k) => ({ x: -43 + STEP, y: TOP - 4, down: k > 0.4 && k < 0.7 }),
        draw(c, t, dt) {
          const s = now(), { out, more } = places();
          const low = TOP + (rows() - 1) * 11.5 + 4;
          // the hay: a place for every bundle the winter may ask for
          const n = Math.max(s.need, s.hay), gap = Math.min(10.5, 92 / n), x0 = -((n - 1) * gap) / 2;
          for (let i = 0; i < n; i++) {
            const x = x0 + i * gap, size = Math.min(9.5, gap * 1.05);
            if (i < s.hay) bundle(c, x, -24, size);
            else { c.setLineDash([1.6, 1.4]); shape(c, [[x - size * 0.5, -20.2], [x - size * 0.45, -26], [x - size * 0.2, -28], [x + size * 0.2, -28], [x + size * 0.45, -26], [x + size * 0.5, -20.2]], 'rgba(255,255,255,.45)', '#d2401d', 0.8); c.setLineDash([]); }
          }
          // the two sides
          const side = (x, fill, edge) => { c.beginPath(); c.roundRect(x, -8.5, 47, low + 8.5, 3); c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = 0.9; c.stroke(); };
          side(-49, 'rgba(174,208,140,.75)', '#5d8a4a'); side(2, 'rgba(240,214,150,.9)', '#8a5a2c');
          for (const y of [-8.5, low]) for (let x = 2; x <= 49; x += 9.4) line(c, [[x, y + 1.6], [x, y - 3]], '#8a5a2c', 1.5, false);
          text(c, f.words.stay, -25.5, -2.2, 4.8); text(c, f.words.sell, 25.5, -2.2, 4.8);
          const sold = count('sheep') + count('goat');
          if (!sold) for (const [i, words] of f.words.empty.entries()) text(c, words, 25.5, (low + 2) / 2 + i * 6, 4.2, '#7a4d1f');
          for (const p of out) {
            const a = p.a, k = calm.matches || a.x === null ? 1 : 1 - Math.exp(-dt * 9);
            if (a.x === null) { a.x = p.x; a.y = p.y; }
            const go = Math.hypot(p.x - a.x, p.y - a.y) > 1.5, flip = go && p.x < a.x;
            a.x += (p.x - a.x) * k; a.y += (p.y - a.y) * k;
            animal(c, a.kind, a.x, a.y - (go ? Math.abs(Math.sin(t * 16)) * 2 : 0), 9.6, { coat: a.i, flip, graze: !go && !a.sold && Math.sin(t * 0.8 + a.i) > 0.2, step: go ? Math.sin(t * 16) * 0.14 : 0 });
            if (a.sold && !go) bundle(c, a.x + 3, a.y - 1.2, 4.6);
          }
          if (more[0] > 0) text(c, `+${more[0]}`, -8, low - 1, 4.2);
          if (more[1] > 0) text(c, `+${more[1]}`, 44, low - 1, 4.2);
        },
      };
    },
  };

  Object.assign(GAMES, {
    /** One teat and then the other: the milk comes when the hands take turns. */
    milk(f) {
      const NEED = 18, COW = { x: -9, y: 34, s: 44 };
      const BAG = -13; // the udder hangs just in front of the hind legs
      const teats = [{ x: BAG - 5, y: 29 }, { x: BAG + 5, y: 29 }];
      let turn = 0, n = 0, over = 0, wrong = 0;
      const jets = [0, 0];
      const pull = (side) => {
        if (over) return;
        if (side !== turn) { f.hit('thud', null, 200); wrong = 0.5; return; } // the ring on the other one jumps
        jets[side] = 0.22; n++; turn = 1 - turn;
        f.hit('pour', 5 + (n % 5), 30); f.spark(BAG, 42, ['#ffffff', '#fffaf0'], 3);
        if (n >= NEED) { over = 0.001; f.cheer(BAG, 20); f.hearts(28, -14); }
      };
      return {
        times: [9, 16], done: () => over > 1.2,
        touch() {}, tap(x) { pull(x < BAG ? 0 : 1); }, key() { pull(turn); },
        demo: (k) => { const side = Math.floor(k * 4) % 2; return { x: teats[side].x, y: teats[side].y + 2, down: (k * 4) % 1 > 0.35 }; },
        draw(c, t, dt) {
          if (over) over += dt;
          wrong = Math.max(0, wrong - dt);
          blob(c, BAG, 18.5, 11.5, 9, '#f0c3ae', INK, 1.2);
          animal(c, 'cow', COW.x, COW.y - (over ? Math.abs(Math.sin(t * 8)) * 2 : 0), COW.s, { coat: 0, graze: false });
          animal(c, 'cow', 37, 46, 14, { coat: 2, flip: true }); // the calf waits by its mother's head
          for (const [i, q] of teats.entries()) {
            const pulled = jets[i] > 0 ? 3 : 0;
            jets[i] = Math.max(0, jets[i] - dt);
            if (pulled) line(c, [[q.x, q.y + 4], [BAG + (q.x - BAG) * 0.6, 41]], '#ffffff', 1.6, false);
            line(c, [[q.x, q.y - 2.5], [q.x, q.y + 1.5 + pulled]], INK, 5); line(c, [[q.x, q.y - 4], [q.x, q.y + 1.5 + pulled]], '#eab49b', 3.4);
            if (i === turn && !over && f.going) { const p = 1 + (wrong ? Math.sin(t * 30) * 0.3 : Math.sin(t * 9) * 0.1); c.beginPath(); c.arc(q.x, q.y, 6 * p, 0, TAU); c.strokeStyle = '#f2b632'; c.lineWidth = 2.2; c.stroke(); }
          }
          const up = clamp(n / NEED, 0, 1);
          shape(c, [[BAG - 11, 38], [BAG + 11, 38], [BAG + 8, 50], [BAG - 8, 50]], '#c78d4e', INK, 1.2, false);
          blob(c, BAG, 38, 11, 2.6, '#7a5128', INK, 1); blob(c, BAG, 39 - up * 1.2, 9.4 * (0.5 + up * 0.5), 2 * (0.5 + up * 0.5), '#fffdf6');
          line(c, [[BAG - 10, 44], [BAG + 10, 44]], '#8a5a2c', 1.2, false);
        },
      };
    },

    /** Milk while the mare stands calm, and let go when her ears go back. */
    mare(f) {
      const PAIL = -17; // under the udder, in front of the hind legs
      let level = 0, slips = 0, mood = 'calm', left = 2.4, holding = false, over = 0, kick = 0;
      const slip = () => { slips++; holding = false; kick = 0.6; level = Math.max(0, level - 0.1); f.hit('thud'); f.shake(3); buzz(50); f.pop(f.words.kick, PAIL, -20, '#ffb199'); f.mood('sad'); };
      return {
        start: () => f.level(0), done: () => over > 1.4, stars: () => (slips === 0 ? 3 : slips <= 2 ? 2 : 1),
        touch() {}, tap() { if (over || kick) return; if (mood === 'wild') slip(); else holding = true; }, lift() { holding = false; },
        key() { if (!over && mood !== 'wild') level = Math.min(1, level + 0.12); },
        demo: (k) => ({ x: PAIL + 1, y: 25, down: k < 0.7 }),
        draw(c, t, dt) {
          if (f.going) {
            left -= dt;
            if (left <= 0) { [mood, left] = { calm: ['warn', 0.65], warn: ['wild', rand(0.8, 1.2)], wild: ['calm', rand(1.5, 2.8)] }[mood]; if (mood === 'wild' && holding) slip(); }
            if (holding) { level = Math.min(1, level + dt * 0.17); f.hit('pour', null, 240); }
            f.level(level);
            if (level >= 1 && !over) { over = 0.001; holding = false; mood = 'calm'; f.cheer(PAIL, 10); f.hearts(30, -30); }
          }
          if (over) { over += dt; mood = 'calm'; }
          kick = Math.max(0, kick - dt);
          const S = 40, X = -12 + (mood === 'wild' ? Math.sin(t * 40) * 1.2 : 0), Y = 40 - (kick ? 3 : 0);
          blob(c, PAIL, Y - S * 0.54, 4.2, 4, '#c99a80', INK, 1);
          animal(c, 'horse', X, Y, S, { coat: 2 });
          // the ears: up when she is calm, laid back when she is not
          const u = S * 1.16, ear = (dx, dy) => [X + (0.66 + dx) * u, Y + (-1.42 + dy) * u];
          line(c, mood === 'calm' ? [ear(0, 0), ear(0.02, -0.16)] : [ear(0, 0), ear(-0.17, 0.02)], INK, 4.6); line(c, mood === 'calm' ? [ear(0, 0), ear(0.02, -0.16)] : [ear(0, 0), ear(-0.17, 0.02)], '#b0713a', 3);
          if (mood !== 'calm') { const [ex, ey] = ear(0.3, -0.2); shape(c, [[ex - 1.6, ey - 9], [ex + 1.6, ey - 9], [ex + 0.9, ey - 2], [ex - 0.9, ey - 2]], '#d2401d', '#ffffff', 0.8, false); blob(c, ex, ey + 1, 1.5, 1.5, '#d2401d', '#ffffff', 0.8); }
          animal(c, 'horse', 36, 46 - (over ? Math.abs(Math.sin(t * 9)) * 4 : 0), 17, { coat: 2, flip: true });
          if (holding) for (const k of [0, 0.5]) { const p = (t * 3 + k) % 1; line(c, [[PAIL, 20 + p * 17], [PAIL, 24 + p * 15]], '#ffffff', 1.8, false); }
          person(c, PAIL - 16, 48, 21, { deel: '#8a3b7a', arm: holding ? 0.35 : 0.1 });
          shape(c, [[PAIL - 7, 37], [PAIL + 7, 37], [PAIL + 5, 48], [PAIL - 5, 48]], '#c78d4e', INK, 1.2, false); blob(c, PAIL, 37, 7, 1.9, '#7a5128', INK, 0.9); if (level > 0.05) blob(c, PAIL, 37.4, 6 * Math.min(1, 0.4 + level), 1.4, '#fffdf6');
        },
      };
    },

    /** The horses come one by one. Clip along the mane, but let the stallion keep his. */
    mane(f) {
      const at = 1 + Math.floor(rand(0, 3)), S = 41, U = S * 1.16, X = -14, Y = 47;
      const coats = [2, 0, 3, 2];
      const strands = (stallion) => Array.from({ length: 9 }, (_, i) => { const k = i / 8; return { x: (0.2 + k * 0.4) * U, y: (-0.93 - k * 0.53) * U, long: stallion ? rand(25, 30) : rand(9, 12), on: true, sway: rand(0, 6) }; });
      const make = (i) => ({ stallion: i === at, coat: i === at ? 1 : coats[i], x: calm.matches ? X : -f.ex - 40, hair: strands(i === at), away: 0 });
      let i = 0, wrong = 0, cutHim = false, horse = make(0);
      const ready = () => !horse.away && Math.abs(horse.x - X) < 1.5;
      const off = () => { horse.away = 0.001; };
      const next = () => { i++; if (i < 4) horse = make(i); };
      const take = (h) => {
        h.on = false; f.hit('snip');
        f.fly(horse.x + h.x, Y + h.y, 38, 45, (c, x, y) => line(c, [[x, y], [x - 2, y + 6]], '#2a1c14', 1.6), 0.5);
        if (horse.stallion) { wrong++; cutHim = true; f.mood('sad'); f.shake(3); buzz([40, 40, 60]); f.pop(f.words.stallion, 4, -30, '#ffb199'); return off(); }
        if (!horse.hair.some((q) => q.on)) { f.cheer(horse.x + 20, -20); off(); }
      };
      return {
        times: [22, 38], done: () => i >= 4, amount: () => (cutHim ? 'stallion' : 'clean'),
        stars: () => (wrong ? (wrong > 1 ? 1 : 2) : f.clock <= 22 ? 3 : 2),
        undo() { if (!ready()) return; if (horse.stallion) { f.cheer(horse.x + 14, -20, f.words.good, 0.6); f.hit('step', 9); } else { wrong++; f.hit('thud'); f.pop(f.words.weak, 0, -30); } off(); },
        touch(x, y) { if (ready()) for (const h of horse.hair) if (h.on && ready() && Math.abs(x - horse.x - h.x) < 4 && y > Y + h.y - 5 && y < Y + h.y + h.long) take(h); },
        key() { if (!ready()) return; if (horse.stallion) this.undo(); else for (const h of horse.hair.filter((q) => q.on).slice(0, 3)) take(h); },
        demo: (k) => ({ x: X + (0.2 + k * 0.4) * U, y: Y + (-0.88 - k * 0.53) * U + 5, down: true }),
        draw(c, t, dt) {
          if (horse.away) { horse.away += dt; if (horse.away > 0.3) horse.x += dt * 120; if (horse.x > f.ex + 45) next(); } else if (horse.x < X) horse.x = Math.min(X, horse.x + dt * 110);
          if (i >= 4) return;
          const run = horse.away > 0.3 || horse.x < X - 1;
          const lift = run ? Math.abs(Math.sin(t * 11)) * 3 : 0;
          animal(c, 'horse', horse.x, Y - lift, S, { coat: horse.coat, step: run ? Math.sin(t * 11) * 0.13 : 0 });
          const dark = horse.stallion ? '#160f0b' : '#33211a';
          for (const pass of [0, 1]) for (const h of horse.hair) {
            const long = h.on ? h.long : 2.6, sway = Math.sin(t * 2 + h.sway) * long * 0.06 - (run ? long * 0.3 : 0);
            const x = horse.x + h.x, y = Y - lift + h.y;
            line(c, [[x, y], [x - long * 0.16 + sway * 0.5, y + long * 0.5], [x - long * 0.1 + sway, y + long]], pass ? (h.on ? dark : '#5a3a28') : INK, (h.on ? 4.2 : 3.4) + (pass ? 0 : 1.4));
          }
          // the hair that will be rope
          const n = i * 9 + horse.hair.filter((q) => !q.on).length;
          for (let k = 0; k < Math.min(18, n); k++) line(c, [[31 + (k * 5.3) % 15, 48 - Math.floor(k / 5) * 1.6], [36 + (k * 5.3) % 15, 47 - Math.floor(k / 5) * 1.6]], '#2a1c14', 1.5, false);
        },
        tool: scissors,
      };
    },

    /** Something swings across: let it fall in the right place. The felt on the camels, the boards on the pen. */
    drop(f) {
      const felt = f.data.what === 'felt', ROUNDS = felt ? 3 : 4;
      const gaps = [-30, 12, -9, 33];
      let i = 0, miss = 0, exact = 0, fall = 0, rest = 0, began = 0, from = 0, over = 0, bad = 0;
      const camels = Array.from({ length: 3 }, () => ({ on: false }));
      const goal = () => (felt ? -8 : gaps[i]);
      const swing = (t) => Math.sin((t - began) * (1.9 + i * 0.35)) * 38;
      const low = felt ? -10 : 28;
      const release = (x) => { if (fall || rest || over || !f.going) return; from = x; fall = 0.001; f.hit('swish'); };
      const land = () => {
        const d = Math.abs(from - goal());
        fall = 0;
        if (d > (felt ? 11 : 6.5)) { miss++; bad = 0.9; f.hit('thud'); f.shake(1.5); began = f.t; return; }
        if (d < (felt ? 4.5 : 2.8)) { exact++; f.pop(f.words.perfect, goal(), -28, '#f2b632'); } else f.pop(f.words.good, goal(), -28);
        f.hit('chop', 6 + i * 2); f.spark(goal(), low, ['#f2b632', '#ffffff', '#d2401d'], 10); buzz(20);
        if (felt) { camels[i].on = true; f.hearts(18, -24); }
        rest = 0.001;
      };
      return {
        start: () => { began = f.t; f.level(0); }, done: () => over > 1,
        stars: () => (miss === 0 && exact >= ROUNDS - 1 ? 3 : miss <= 1 ? 2 : 1),
        touch() {}, tap() { release(swing(f.t)); }, key() { release(goal()); },
        demo: (k) => ({ x: 6, y: 14, down: k > 0.45 && k < 0.6 }),
        draw(c, t, dt) {
          bad = Math.max(0, bad - dt);
          if (fall) { fall += dt * 2.6; if (fall >= 1) land(); }
          if (rest) { rest += dt; if (rest > (felt ? 1.1 : 0.35)) { rest = 0; i++; f.level(i / ROUNDS); began = f.t; if (i >= ROUNDS) { over = 0.001; f.cheer(0, -10); } } }
          if (over) over += dt;
          if (felt) {
            for (const [k, a] of camels.entries()) {
              if (k < i - (over ? 1 : 0) || k > i) continue;
              const x = k === i ? (rest > 0.5 ? (rest - 0.5) * 150 : 0) : 0;
              animal(c, 'camel', x - 7, 46, 34, { coat: k % 2 });
              if (a.on) blanket(c, x - 7, 46, 34);
            }
          } else {
            const Y = 44;
            shed(c, 0, 30, 48, 36);
            for (const y of [16, 34]) { line(c, [[-48, y], [48, y]], INK, 4.6, false); line(c, [[-48, y], [48, y]], '#a9793f', 3.2, false); }
            for (let x = -44; x <= 47; x += 7) { const g = gaps.findIndex((q) => Math.abs(q - x) < 3.6); if (g < 0 || g < i || (g === i && rest)) board(c, x, Y, g >= 0 ? '#d9a35c' : ['#b9743c', '#a9683a', '#c28349'][Math.abs(x) % 3]); else if (g === i) { c.setLineDash([2, 1.6]); c.strokeStyle = '#ffffff'; c.lineWidth = 1; c.strokeRect(x - 3, 8, 6, 36); c.setLineDash([]); } }
            for (const [k, kind] of ['sheep', 'goat', 'sheep'].entries()) if (over) animal(c, kind, -30 + k * 30, 4 - Math.abs(Math.sin(t * 8 + k)) * 3, 13, { coat: k });
          }
          if (over || rest) return;
          const x = fall ? from : swing(t), y = (felt ? -44 : -26) + (fall ? fall * fall * (low - (felt ? -44 : -26)) : 0);
          if (!fall) { line(c, [[x, y - 6], [x * 0.4, -f.ey - 10]], '#8a5a2c', 1.2, false); }
          c.globalAlpha = bad ? 0.6 : 1;
          if (felt) shape(c, [[x - 17, y + 5], [x - 15, y - 4], [x, y - 6], [x + 15, y - 4], [x + 17, y + 5], [x, y + 3]], '#f4efe2', INK, 1.2); else board(c, x, y + 16, '#d9a35c');
          if (felt) line(c, [[x - 14, y + 1], [x, y - 1.5], [x + 14, y + 1]], '#1f5f9e', 1.4);
          c.globalAlpha = 1;
        },
      };
    },
  });
  function board(c, x, y, color) { shape(c, [[x - 2.9, y], [x - 2.9, y - 34], [x, y - 37], [x + 2.9, y - 34], [x + 2.9, y]], color, INK, 0.9, false); line(c, [[x - 0.8, y - 30], [x - 0.4, y - 4]], 'rgba(70,40,18,.35)', 0.7); }
  /** The felt over a camel's back, tied under it. Drawn on the camel of the same size. */
  function blanket(c, x, y, size) {
    const u = size * 1.3, p = (a, b) => [x + a * u, y + b * u];
    line(c, [p(-0.3, -0.7), p(-0.26, -0.5)], '#8a5a2c', u * 0.04); line(c, [p(0.26, -0.7), p(0.24, -0.5)], '#8a5a2c', u * 0.04);
    shape(c, [p(-0.56, -0.98), p(-0.34, -1.42), p(-0.12, -1.1), p(0.04, -1.1), p(0.2, -1.44), p(0.42, -1.06), p(0.48, -0.66), p(0, -0.58), p(-0.54, -0.66)], '#f4efe2', INK, u * 0.03);
    line(c, [p(-0.52, -0.76), p(0, -0.68), p(0.46, -0.76)], '#1f5f9e', u * 0.045);
  }

  // ---------- the stage ----------
  let f = null; // the game that is being played
  let loop = 0;
  let mode = '';
  let finish = null;
  let closed = 0;
  const dialog = () => $('play');

  function resize() {
    const box = $('play-canvas');
    if (!f || !box.clientWidth) return;
    const [w, h] = [box.clientWidth, box.clientHeight], dpr = Math.min(2, root.devicePixelRatio || 1);
    if (f.w === w && f.h === h) return;
    f.w = w; f.h = h; f.u = Math.min(w / 100, h / 100); f.ex = w / 2 / f.u; f.ey = h / 2 / f.u; f.low = Math.max(0, f.ey - 55) * 0.36;
    box.width = w * dpr; box.height = h * dpr;
    f.back = document.createElement('canvas'); f.back.width = box.width; f.back.height = box.height;
    const c = f.back.getContext('2d');
    c.setTransform(f.u * dpr, 0, 0, f.u * dpr, box.width / 2, box.height / 2 + f.low * f.u * dpr);
    backdrop(c, f, f.season, f.scenery);
    f.dpr = dpr;
    f.placed?.();
  }

  function field(spec) {
    const last = {};
    let combo = 0, comboAt = 0;
    const fx = [];
    return {
      data: spec.data || {}, words: spec.words || {}, season: spec.season, scenery: spec.scenery || {}, t: 0, aim: null, held: false, going: false, fx, jolt: 0, ex: 50, ey: 50,
      /** Notes climb while the hand keeps going without a pause. */
      hit(kind, step = undefined, gap = 45) {
        const now = performance.now();
        if (now - (last[kind] || 0) < gap) return;
        last[kind] = now;
        if (now - comboAt > 900) combo = 0;
        comboAt = now; combo++;
        Sound.hit(kind, step !== undefined ? step : combo % 3 === 0 ? 5 + Math.min(9, combo / 3) : null);
        if (combo % 4 === 0) buzz(6);
      },
      fly(x, y, tx, ty, draw, time, then) { if (calm.matches) return then?.(); fx.push({ t: 0, time, draw: (c, p) => draw(c, x + (tx - x) * p, y + (ty - y) * p - Math.sin(p * Math.PI) * 16), then }); },
      spark(x, y, colors, n) { if (calm.matches) return; for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(10, 34), color = colors[i % colors.length], r = rand(0.7, 1.7); fx.push({ t: 0, time: rand(0.35, 0.7), draw: (c, p, s) => blob(c, x + Math.cos(a) * v * s, y + Math.sin(a) * v * s + 50 * s * s, r * (1 - p), r * (1 - p), color) }); } },
      pop(text, x, y, color = '#ffffff') { fx.push({ t: 0, time: 0.85, draw: (c, p) => { c.font = `900 ${7.5 * Math.min(1, 0.6 + p * 4)}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.lineJoin = 'round'; c.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1; const X = clamp(x, -f.ex + 16, f.ex - 16); c.strokeStyle = INK; c.lineWidth = 2; c.strokeText(text, X, y - p * 9); c.fillStyle = color; c.fillText(text, X, y - p * 9); c.globalAlpha = 1; } }); },
      hearts(x, y) { if (!calm.matches) for (const k of [-1, 0, 1]) fx.push({ t: 0, time: 0.9 + k * 0.1, draw: (c, p) => { c.globalAlpha = 1 - p; heart(c, x + k * 7 + Math.sin(p * 6 + k) * 2, y - p * 16, 3.6); c.globalAlpha = 1; } }); },
      cheer(x, y, text = '', size = 1) { this.spark(x, y, ['#f2b632', '#d2401d', '#1f7fd0', '#ffffff'], Math.round(16 * size)); if (text) this.pop(text, x, y - 6, '#f2b632'); if (size === 1) Sound.play('learn'); },
      shake(n) { if (!calm.matches) this.jolt = n; },
      label(text, tone = '') { const el = $('play-label'); el.textContent = text; el.className = `play-label ${tone}`; el.hidden = !text; },
      level(n) { this.filled = clamp(n, 0, 1); },
      /** What a button does can change while the work goes on. */
      button(act, text, off = false) { const b = $('play-acts').querySelector(`[data-act=${act}]`); if (!b) return; if (text) b.textContent = text; b.disabled = off; },
      mood(m, seconds = 2) { face(m, seconds); },
    };
  }

  // ---------- grandfather ----------
  let look = { mood: 'calm', until: 0, base: 'calm' };
  function face(mood, seconds = 0) { if (seconds) { look.mood = mood; look.until = performance.now() + seconds * 1000; } else look = { mood, until: 0, base: mood }; }
  /** Every canvas marked data-grandpa on the page is he. */
  function drawGrandpas() {
    const now = performance.now();
    if (look.until && now > look.until) look = { mood: look.base, until: 0, base: look.base };
    for (const el of document.querySelectorAll('canvas[data-grandpa]')) {
      if (!el.clientWidth) continue;
      const size = Math.round(el.clientWidth * Math.min(2, root.devicePixelRatio || 1));
      if (el.width !== size) el.width = el.height = size;
      const c = el.getContext('2d');
      c.setTransform(size / 100, 0, 0, size / 100, 0, 0); c.clearRect(0, 0, 100, 100);
      c.translate(4, 7); c.scale(0.92, 0.92);
      Art.grandpa(c, { mood: el.dataset.grandpa || look.mood, t: calm.matches ? 1 : now / 1000 });
    }
  }
  setInterval(() => { if (!document.hidden) drawGrandpas(); }, 50);

  const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  /** What grandfather says, and the buttons under it. */
  function say({ title = '', text = '', note = '', tone = '', acts = '' }) {
    $('play-say').innerHTML = `${title ? `<h2 id="play-title" tabindex="-1">${title}</h2>` : ''}${text ? `<p>${text}</p>` : ''}${note ? `<p class="play-note">${note}</p>` : ''}`;
    $('play-say').classList.remove('new'); void $('play-say').offsetWidth; $('play-say').classList.add('new');
    $('play-acts').innerHTML = acts;
    dialog().dataset.tone = tone;
  }
  const door = (act, text, go = true) => `<button type="button" class="door" data-act="${act}">${text}${go ? icon('go') : ''}</button>`;
  const ghost = (act, text) => (text ? `<button type="button" class="ghost" data-act="${act}">${text}</button>` : '');

  function setMode(next) {
    mode = next;
    dialog().dataset.mode = next;
    $('play-how').hidden = true;
    $('play-help').hidden = next !== 'play';
    if (!['camp', 'warn'].includes(next)) $('play-spots').innerHTML = '';
    for (const b of $('play-spots').children) b.inert = next === 'warn';
  }
  function confetti() {
    if (calm.matches) return;
    const colors = ['#d2401d', '#f2b632', '#1f7fd0', '#2f9e63', '#ffffff'];
    for (let i = 0; i < 70; i++) { const x = rand(-f.ex, f.ex), v = rand(34, 80), spin = rand(3, 9), color = colors[i % 5], w = rand(1.6, 3), s = rand(0, TAU); f.fx.push({ t: -rand(0, 0.7), time: 2.4, draw: (c, p, t) => { c.save(); c.translate(x + Math.sin(t * 3 + s) * 5, -f.ey - 6 + t * v); c.rotate(t * spin); c.scale(1, Math.cos(t * spin * 1.4)); c.fillStyle = color; c.fillRect(-w / 2, -w, w, w * 1.8); c.restore(); } }); }
  }
  const starRow = (n) => `<span class="play-stars" role="img" aria-label="${n}/3">${[1, 2, 3].map((i) => `<svg class="${i <= n ? 'on' : ''}" style="--i:${i}" aria-hidden="true"><use href="#i-star"/></svg>`).join('')}</span>`;

  function open(kind) {
    resize();
    dialog().dataset.kind = kind;
    if (!dialog().open) dialog().showModal();
    resize();
    $('play').classList.toggle('calm', calm.matches);
    cancelAnimationFrame(loop);
    let before = performance.now();
    $('play').classList.toggle('quick', before - closed < 200); // straight from one stage to the next
    (function frame(now) {
      if (!f) return;
      resize();
      const dt = clamp((now - before) / 1000, 0, 0.05); // the first frame may be older than the stage
      before = now;
      f.t += dt;
      paint(dt);
      loop = requestAnimationFrame(frame);
    })(before);
  }
  function close(result) {
    cancelAnimationFrame(loop);
    f = null; mode = '';
    closed = performance.now();
    dialog().close();
    const done = finish; finish = null;
    done?.(result);
  }

  function paint(dt) {
    const c = $('play-canvas').getContext('2d');
    if (!f.back) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(f.back, 0, 0);
    f.jolt *= Math.exp(-dt * 9);
    const [jx, jy] = f.jolt > 0.1 ? [Math.sin(f.t * 70) * f.jolt, Math.cos(f.t * 60) * f.jolt] : [0, 0];
    c.setTransform(f.u * f.dpr, 0, 0, f.u * f.dpr, (f.w / 2 + jx * f.u) * f.dpr, (f.h / 2 + (jy + f.low) * f.u) * f.dpr);
    if (!f.scenery.night && !f.scenery.dust) for (const [k, y, s] of [[0, 0.72, 5], [0.6, 0.86, 3.6]]) cloud(c, ((f.t * 1.6 + k * f.ex * 2) % (f.ex * 2 + 30)) - f.ex - 15, -f.ey * y, s);
    const g = f.game;
    if (g) {
      g.draw(c, f.t, dt);
      // grandfather speaks: the work stands still behind him
      if (['teach', 'warn'].includes(mode)) { c.fillStyle = 'rgba(12,26,38,.55)'; c.fillRect(-f.ex - 5, -f.ey - 40, f.ex * 2 + 10, f.ey * 2 + 80); }
      if (mode === 'play') {
        $('play-canvas').classList.toggle('armed', Boolean(g.tool && f.aim)); // the tool takes the place of the pointer
        if (g.tool && f.aim) g.tool(c, f.aim.x, f.aim.y, f.held, f.t);
        if (f.going) f.clock += dt;
        if (g.done() && !f.ended) { f.ended = true; f.going = false; wait(calm.matches ? 0 : 350).then(() => f?.game === g && result(false)); }
      }
      // until the first touch a hand shows what to do
      if ((mode === 'teach' || (mode === 'play' && !f.touched)) && g.demo && !calm.matches) { const d = g.demo((f.t % 2.4) / 2.4); if (g.tool) g.tool(c, d.x, d.y, d.down, f.t); finger(c, d.x, d.y + 2, d.down); }
    }
    for (const p of [...f.fx]) {
      p.t += dt;
      if (p.t < 0) continue;
      if (p.t >= p.time) { f.fx.splice(f.fx.indexOf(p), 1); p.then?.(); continue; }
      p.draw(c, p.t / p.time, p.t);
    }
    if (mode === 'play' && g) {
      const timed = Boolean(g.times);
      const full = timed ? g.times[1] * 1.3 : 1;
      $('play-fill').style.width = `${(timed ? clamp(1 - f.clock / full, 0, 1) : f.filled || 0) * 100}%`;
      $('play-bar').classList.toggle('over', g.mark === 0.5 && f.filled > 0.5);
      if (timed) $('play-bar').dataset.stars = f.clock <= g.times[0] ? 3 : f.clock <= g.times[1] ? 2 : 1;
    }
  }

  /** Now the hands: nobody speaks, there is only the work, one number and the buttons it needs. */
  function begin() {
    const { spec } = f;
    setMode('play');
    face('calm');
    say({ acts: ghost('undo', spec.undo) + (spec.stop ? door('stop', spec.stop, false) : '') + ghost('skip', spec.skip) });
    f.fx.length = 0;
    resize();
    const game = f.game = GAMES[spec.game](f); // afresh, for the room there is now
    f.clock = 0; f.filled = 0; f.touched = false; f.ended = false; f.going = true; f.aim = null;
    const timed = Boolean(game.times);
    $('play-bar').hidden = Boolean(game.plain);
    $('play-bar').className = `play-bar${timed ? ' timed' : ''}${game.mark ? ' marked' : ''}`;
    $('play-bar').style.setProperty('--mark', `${(game.mark || 0) * 100}%`);
    const full = timed ? game.times[1] * 1.3 : 1;
    $('play-marks').innerHTML = timed ? game.times.map((s) => `<i style="left:${(1 - s / full) * 100}%"><svg aria-hidden="true"><use href="#i-star"/></svg></i>`).join('') : '';
    $('play-label').hidden = true;
    $('play-how').textContent = spec.how; $('play-how').hidden = true;
    game.start?.();
    $('play-canvas').setAttribute('aria-label', spec.how);
    $('play-canvas').focus({ preventScroll: true });
  }

  /** skipped: the family finished the work. It is done all the same, but earns no stars. */
  function result(skipped) {
    const { game, spec } = f;
    f.going = false;
    const amount = game.amount?.();
    const stars = skipped ? 0 : !game.stars ? (f.clock <= game.times[0] ? 3 : f.clock <= game.times[1] ? 2 : 1) : game.stars();
    f.out = { did: true, stars, amount, skipped };
    if (skipped || !spec.done) return close(f.out);
    const { title, text, chip = '' } = spec.done(f.out);
    setMode('done');
    $('play-label').hidden = true;
    const glad = f.data.well !== false;
    face(glad ? 'happy' : 'sad');
    if (glad && stars === 3) confetti();
    for (let i = 1; i <= stars; i++) wait(calm.matches ? 0 : i * 230).then(() => { if (mode === 'done') { Sound.hit('pop', 8 + i * 2); buzz(15); } });
    say({ title, text, tone: glad ? 'good' : '', acts: door('next', spec.next) });
    $('play-say').insertAdjacentHTML('afterbegin', starRow(stars));
    if (chip) $('play-say').insertAdjacentHTML('beforeend', `<p class="play-chip">${chip}</p>`);
    // not at once: a key still being tapped for the work would press it
    wait(700).then(() => { if (mode === 'done' && f.game === game) $('play-acts').querySelector('.door').focus({ preventScroll: true }); });
  }

  /**
   * One piece of work. spec: { game, season, data, scenery, words, teach?, title, how, begin, skip?, stop?, undo?, next, done(result), out? }.
   * teach: this is the first time, so grandfather shows how it is done and waits.
   * Resolves to { did, stars, amount }, or to null when the player leaves it.
   */
  function work(spec) {
    f = field(spec);
    f.spec = spec;
    $('play-out').hidden = !spec.out;
    $('play-quiz').hidden = true;
    $('play-label').hidden = true;
    return new Promise((done) => {
      finish = done;
      if (spec.teach) {
        setMode('teach');
        face('talk', 1.8); look.base = 'calm';
        say({ title: spec.title, text: spec.how, acts: door('yes', spec.begin) });
        $('play-label').className = 'play-label teaching'; $('play-label').textContent = spec.teaching; $('play-label').hidden = false;
      }
      open('work');
      if (!spec.teach) return begin();
      f.game = GAMES[spec.game](f);
      $('play-title').focus({ preventScroll: true });
    });
  }

  // ---------- the camp ----------
  /** The low roof of a winter camp, where the animals stand out of the snow. x, y: the middle of its foot. */
  function shed(c, x, y, half, high) {
    const w = high * 0.09;
    shape(c, [[x - half * 0.94, y], [x - half * 0.94, y - high * 0.8], [x + half * 0.94, y - high * 0.94], [x + half * 0.94, y]], '#5b3c22', INK, w * 0.5, false);
    for (const k of [-0.9, -0.3, 0.3, 0.9]) { line(c, [[x + k * half, y], [x + k * half, y - high * 0.85]], INK, w * 1.5, false); line(c, [[x + k * half, y], [x + k * half, y - high * 0.85]], '#a9793f', w, false); }
    shape(c, [[x - half * 1.08, y - high * 0.74], [x - half * 1.08, y - high * 0.92], [x + half * 1.08, y - high * 1.08], [x + half * 1.08, y - high * 0.9]], '#8a7a4c', INK, w * 0.6, false);
  }
  /** What stands in the yard for each piece of work. */
  const YARD = {
    shear(c, x, y, t) { animal(c, 'sheep', x, y, 24, { graze: Math.sin(t * 0.8) > 0 }); },
    milk(c, x, y, t) { animal(c, 'cow', x - 3, y, 19, { graze: Math.sin(t * 0.6) > 0.3 }); animal(c, 'cow', x + 15, y + 2, 9, { coat: 2, flip: true }); },
    mare(c, x, y) { animal(c, 'horse', x - 4, y, 18, { coat: 2 }); animal(c, 'horse', x + 14, y + 2, 9, { coat: 2, flip: true }); },
    cut(c, x, y, t) { for (let i = 0; i < 9; i++) tuft(c, x - 16 + i * 3, y + (i % 2), 9 + (i % 3) * 1.5 + Math.sin(t * 2 + i) * 0.5, ['#c79c2c', '#9a9a3a'][i % 2], 1.2); bundle(c, x + 13, y - 3, 12); },
    otor(c, x, y, t) { ovoo(c, x + 16, y - 6, 7); rider(c, x - 7, y, 14); animal(c, 'cow', x + 9, y + 1, 9, { step: Math.sin(t * 6) * 0.08 }); },
    pen(c, x, y) { shed(c, x, y - 7, 20, 17); for (const dy of [4, 11]) { line(c, [[x - 18, y - dy], [x + 18, y - dy]], INK, 2.4, false); line(c, [[x - 18, y - dy], [x + 18, y - dy]], '#a9793f', 1.4, false); } for (const k of [-15, -10, -5, 9, 15]) shape(c, [[x + k - 1.7, y], [x + k - 1.7, y - 16], [x + k, y - 18], [x + k + 1.7, y - 16], [x + k + 1.7, y]], '#b9743c', INK, 0.7, false); },
    trade(c, x, y) { animal(c, 'sheep', x - 11, y, 15); animal(c, 'goat', x - 2, y + 1, 13, { coat: 1 }); line(c, [[x + 5, y - 8], [x + 10, y - 8]], INK, 2.2, false); line(c, [[x + 8, y - 10.500], [x + 11, y - 8], [x + 8, y - 5.500]], INK, 1.8, false); bundle(c, x + 17, y - 5, 10); },
    cover(c, x, y) { animal(c, 'camel', x - 3, y, 19); shape(c, [[x + 11, y], [x + 11, y - 5], [x + 22, y - 5], [x + 22, y]], '#f4efe2', INK, 0.8); line(c, [[x + 11, y - 2.500], [x + 22, y - 2.500]], '#1f5f9e', 0.9); },
    comb(c, x, y, t) { animal(c, 'goat', x, y, 24, { coat: 2, graze: Math.sin(t * 0.7) > 0.2 }); },
    feed(c, x, y) { animal(c, 'cow', x - 6, y, 17, { coat: 1, graze: true }); bundle(c, x + 13, y - 4, 10); },
    mane(c, x, y, t) { animal(c, 'horse', x - 2, y, 19, { coat: 0 }); for (let i = 0; i < 6; i++) { const u = 22, px = x - 2 + (0.22 + i * 0.07) * u, py = y - (0.96 + i * 0.09) * u; line(c, [[px, py], [px - 1.4 + Math.sin(t * 2 + i) * 0.5, py + 7]], '#2a1c14', 1.8); } },
  };
  /** Where the pieces of work stand: side by side when there is room, two and two on a phone. */
  function plots(n) {
    if (f.ex > 78) { const step = Math.min(50, (f.ex * 2 - 8) / n); return Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * step, 20]); }
    const high = Math.max(40, Math.min(58, f.ey * 0.72)), top = n > 2 ? Math.min(12, f.ey - f.low - high - 27) : 22;
    return Array.from({ length: n }, (_, i) => [n === 1 || (n === 3 && i === 2) ? 0 : i % 2 ? 25 : -25, top + Math.floor(i / 2) * high]);
  }

  /**
   * The family's yard, and what can be done there. spec: { season, place, jobs: [{ id, name, note, stars, open, free }], ready, remind() }.
   * Resolves to { job }, to { ready: true }, or to null when the player goes back to the map.
   */
  function camp(spec) {
    f = field(spec);
    f.spec = { ...spec, out: true };
    f.scenery = { line: -12 };
    $('play-out').hidden = false;
    $('play-quiz').hidden = true;
    return new Promise((done) => {
      finish = done;
      setMode('camp');
      face('calm');
      say({ acts: `<button type="button" class="door" data-act="ready">${spec.ready}${icon('go')}</button>` });
      $('play-label').className = 'play-label';
      $('play-label').innerHTML = `<b>${spec.place}</b>`;
      $('play-label').hidden = false;
      $('play-spots').innerHTML = spec.jobs.map((j) => `<button type="button" class="spot${j.stars !== null ? ' did' : ''}" data-job="${j.id}"${j.open ? '' : ' disabled'}><span><b>${j.stars !== null ? icon('ok') : ''}${j.name}</b><small>${j.stars ? starRow(j.stars) : j.note}</small></span></button>`).join('');
      f.placed = () => { const at = plots(spec.jobs.length), step = f.ex > 78 ? Math.min(48, (f.ex * 2 - 8) / at.length - 2) : at.length === 1 ? 70 : 48; [...$('play-spots').children].forEach((b, i) => { b.style.cssText = `left:${f.w / 2 + at[i][0] * f.u}px;top:${f.h / 2 + (at[i][1] + f.low - 27) * f.u}px;width:${step * f.u}px;--art:${29 * f.u}px`; }); };
      open('camp');
      f.placed();
      f.game = {
        done: () => false,
        draw(c, t) {
          // the rest of the herd grazes between the ger and the trees
          const from = -Math.min(f.ex - 14, 62) + (f.ex > 60 ? 32 : 15), to = Math.min(f.ex - 6, 70) - 19;
          for (const [i, kind] of ['sheep', 'camel', 'goat', 'horse', 'sheep', 'cow', 'sheep'].entries()) animal(c, kind, from + ((i * 0.31 + 0.12) % 1) * (to - from) + Math.sin(t * 0.2 + i) * 2, -9 + (i % 3) * 2.4, 6, { coat: i, graze: i % 2 === 0, flip: i % 3 === 0 });
          for (const [i, [x, y]] of plots(spec.jobs.length).entries()) {
            const j = spec.jobs[i];
            c.globalAlpha = j.open || j.stars !== null ? 1 : 0.45;
            blob(c, x, y, 24, 4, 'rgba(255,255,255,.35)');
            YARD[j.id](c, x, y, t + i);
            c.globalAlpha = 1;
            if (j.open && mode === 'camp') { const b = calm.matches ? 0 : Math.abs(Math.sin(t * 3 + i * 0.7)) * 3; shape(c, [[x - 4.500, y - 34 - b], [x + 4.500, y - 34 - b], [x, y - 28 - b]], '#f2b632', INK, 0.9, false); }
          }
        },
      };
    });
  }

  // ---------- the story at the beginning ----------
  /** spec: { scenes: [{ time, text, draw(c, f, t, p) }], next, skip }. A tap goes on, and so does time. */
  function film(spec) {
    f = field({ season: 'summer', scenery: { night: true, camp: false } });
    f.spec = spec;
    let i = -1, began = 0;
    for (const id of ['play-out', 'play-quiz', 'play-label']) $(id).hidden = true;
    return new Promise((done) => {
      finish = done;
      setMode('film');
      f.onward = () => {
        i++; began = f.t;
        if (i >= spec.scenes.length) return close({ did: true });
        const { text } = spec.scenes[i];
        if (i) { $('play-say').innerHTML = `<p>${text}</p>`; $('play-say').classList.remove('new'); void $('play-say').offsetWidth; $('play-say').classList.add('new'); } else say({ text, acts: ghost('skip', spec.skip) + door('onward', spec.next) });
        Sound.play('pick');
      };
      f.game = {
        done: () => false,
        draw(c, t) {
          const s = spec.scenes[Math.min(i, spec.scenes.length - 1)], at = t - began;
          s.draw(c, f, at, clamp(at / s.time, 0, 1));
          const dark = calm.matches ? 0 : Math.max(1 - at / 0.6, i < spec.scenes.length - 1 ? (at - s.time + 0.4) / 0.4 : 0);
          if (dark > 0) { c.fillStyle = `rgba(8,16,24,${Math.min(1, dark)})`; c.fillRect(-f.ex - 5, -f.ey - 40, f.ex * 2 + 10, f.ey * 2 + 80); }
          if (at > s.time) wait(0).then(() => f?.spec === spec && f.t - began > s.time && f.onward());
        },
      };
      f.onward();
      open('film');
      $('play-acts').querySelector('.door').focus({ preventScroll: true });
    });
  }

  /**
   * Reading a sign. spec: { season, sign, see, label, title, answers: [{ id, name }], ask: { text, note } | null,
   * judge(id) → { right, answer?, title, text, chip }, call() → { answer, title, text }, next }.
   */
  function quiz(spec) {
    f = field(spec);
    f.spec = spec;
    f.scenery = { line: 4, camp: false };
    $('play-out').hidden = true;
    $('play-label').hidden = true;
    return new Promise((done) => {
      finish = done;
      setMode('quiz');
      face('think');
      $('play-quiz').hidden = false;
      $('play-quiz').innerHTML = `<figure><canvas class="quiz-pic" id="quiz-pic" aria-hidden="true"></canvas><figcaption>${spec.see}</figcaption></figure>`;
      say({ title: spec.title, acts: `<div class="answers n${spec.answers.length}" role="group" aria-label="${spec.title}">${spec.answers.map((a, i) => `<button type="button" class="answer" style="--i:${i}" data-answer="${a.id}"><canvas aria-hidden="true"></canvas><span>${a.name}</span></button>`).join('')}</div>${spec.ask ? `<button type="button" class="ghost ring" data-act="call">${icon('phone')}<span>${spec.ask.text}<small>${spec.ask.note}</small></span></button>` : ''}` });
      open('quiz');
      Art.sign($('quiz-pic'), spec.sign);
      for (const b of dialog().querySelectorAll('.answer')) Art.weather(b.querySelector('canvas'), b.dataset.answer);
      $('play-title').focus({ preventScroll: true });
    });
  }
  function answered(said, chosen) {
    const { spec } = f;
    setMode('told');
    for (const b of dialog().querySelectorAll('.answer')) {
      b.disabled = true;
      b.classList.toggle('yes', b.dataset.answer === said.answer);
      b.classList.toggle('no', b.dataset.answer === chosen && chosen !== said.answer);
    }
    dialog().querySelector('[data-act=call]')?.remove();
    const right = said.right ?? null;
    face(right === false ? 'sad' : right ? 'happy' : 'talk');
    Sound.play(right === false ? 'wrong' : 'right');
    buzz(right === false ? [30, 40, 30] : 20);
    if (right) confetti();
    if (right === false) f.shake(2);
    dialog().dataset.tone = right === false ? 'bad' : 'good';
    $('play-say').innerHTML = `<h2 id="play-title" tabindex="-1">${said.title}</h2><p>${said.text}</p>${said.chip ? `<p class="play-chip">${said.chip}</p>` : ''}`;
    $('play-say').classList.remove('new'); void $('play-say').offsetWidth; $('play-say').classList.add('new');
    $('play-acts').insertAdjacentHTML('beforeend', door('next', spec.next));
    $('play-acts').querySelector('.door').focus({ preventScroll: true });
    f.out = { did: true, right };
  }

  // ---------- hands and keys ----------
  function act(name) {
    if (!f) return;
    if (name === 'yes') begin();
    else if (name === 'help') { $('play-how').hidden = !$('play-how').hidden; }
    else if (name === 'ready') {
      f.warn = f.spec.remind();
      if (!f.warn) return close({ ready: true });
      setMode('warn'); face('talk', 1.8);
      say({ title: f.warn.title, text: f.warn.text, acts: door('stay', f.warn.stay) + ghost('leave', f.warn.leave) });
      $('play-title').focus({ preventScroll: true });
    } else if (name === 'stay') close({ job: f.warn.job });
    else if (name === 'leave') close({ ready: true });
    else if (name === 'onward') f.onward();
    else if (name === 'skip' && mode === 'film') close({ did: true });
    else if (name === 'out') close(null);
    else if (name === 'next') close(f.out);
    else if (name === 'skip') result(true);
    else if (name === 'stop') { if (!f.spec.done || !f.game.amount?.()) close({ did: Boolean(f.game.amount?.()), stars: 0, amount: f.game.amount?.() }); else result(false); }
    else if (name === 'undo') f.game.undo();
    else if (name === 'call') answered(f.spec.call(), null);
  }
  function wire() {
    const canvas = $('play-canvas');
    const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left - r.width / 2) / f.u, y: (e.clientY - r.top - r.height / 2) / f.u - f.low }; };
    const live = () => f && mode === 'play' && f.going;
    canvas.addEventListener('pointerdown', (e) => {
      if (f && mode === 'film') return f.onward();
      if (!live()) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch { /* an old pointer */ }
      const p = at(e);
      f.aim = p; f.held = true; f.touched = true;
      $('play-how').hidden = true;
      f.game.tap?.(p.x, p.y);
      f.game.touch(p.x, p.y, 0, 0);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!live() || (!f.held && e.pointerType !== 'mouse')) return;
      const p = at(e), was = f.aim || p;
      f.aim = p;
      if (!f.held) return;
      // a quick finger jumps: go over the ground in between as well
      const [dx, dy] = [p.x - was.x, p.y - was.y], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3.5));
      for (let i = 1; i <= n; i++) f?.game.touch(was.x + (dx * i) / n, was.y + (dy * i) / n, dx / n, dy / n);
    });
    canvas.addEventListener('pointerleave', (e) => { if (f?.game?.tool && !f.held && e.pointerType === 'mouse') f.aim = null; }); // do not leave the tool behind
    const up = () => { if (!f) return; f.held = false; f.game?.lift?.(); };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('keydown', (e) => {
      if (!live() || ![' ', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      f.touched = true; $('play-how').hidden = true;
      f.game.key();
    });
    dialog().addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !f) return;
      e.stopPropagation();
      if (b.dataset.answer) { if (mode === 'quiz') answered(f.spec.judge(b.dataset.answer), b.dataset.answer); } else if (b.dataset.job) { if (mode === 'camp') close({ job: b.dataset.job }); } else if (b.dataset.act) act(b.dataset.act);
    });
    dialog().addEventListener('cancel', (e) => { e.preventDefault(); if (f?.spec.out) act('out'); });
    root.addEventListener('resize', resize);
  }
  wire();

  root.Play = { work, quiz, camp, film, face, ovoo, drawGrandpas, get busy() { return Boolean(f); } };
})(window);
