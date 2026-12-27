// Everything that is drawn: colours, animals, the ger, trees, clouds, and the small
// picture for each sign. The look follows Mongol zurag: flat mineral colours, layered
// hills, fine dark outlines, curled clouds. Light always comes from the upper left.
(function (root) {
  const TAU = Math.PI * 2;
  const INK = '#1c3140';

  // ---------- colour and randomness ----------
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const [x, y] = [rgb(a), rgb(b)];
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('');
  };
  const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
  function seeded(text) {
    let a = 2166136261;
    for (const ch of text) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // full pasture in each zone and season; worn-out ground is BARE
  const LUSH = {
    high: { summer: '#3f9a82', autumn: '#8e9c58', winter: '#a9b4a4', spring: '#7fa584' },
    forest: { summer: '#3c8f66', autumn: '#b09a3e', winter: '#a3ab94', spring: '#7ba270' },
    slope: { summer: '#68b35a', autumn: '#d3a338', winter: '#c8bc8c', spring: '#9db560' },
    hills: { summer: '#8ac653', autumn: '#e2b03b', winter: '#d0c18b', spring: '#aac45f' },
    valley: { summer: '#47b069', autumn: '#c9b843', winter: '#bfc297', spring: '#8dbf66' },
    steppe: { summer: '#aed04f', autumn: '#efbc3f', winter: '#dccb86', spring: '#c2c466' },
    gobi: { summer: '#d9c662', autumn: '#e8b058', winter: '#dfc495', spring: '#dac078' },
  };
  const BARE = { summer: '#cf9f6c', autumn: '#c8945c', winter: '#b99c7f', spring: '#c49b72' };
  const SKY = {
    summer: ['#2f86cf', '#a9dcf0'], autumn: ['#4d93c4', '#f6dfae'], winter: ['#7f9fc2', '#e6eef5'], spring: ['#7db4cf', '#f3e3c8'],
  };
  const RANGE = { summer: ['#7fb4d6', '#4f8fbd'], autumn: ['#a9b9c6', '#6f93b0'], winter: ['#c3d1e0', '#93abc6'], spring: ['#b4c8d0', '#83a7b5'] };

  // ---------- path helpers ----------
  /** Smooth line through points (Catmull-Rom). */
  function curve(c, pts, start = true) {
    if (start) c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
  }
  function blob(c, x, y, rx, ry, fill, stroke, w = 1) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
  }
  function line(c, pts, color, w, smooth = true) {
    c.beginPath();
    if (smooth) curve(c, pts); else pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }
  function shape(c, pts, fill, stroke, w = 1, smooth = true) {
    c.beginPath();
    if (smooth) curve(c, pts); else pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); }
  }
  /** Draw in a box where 1 unit = size, standing on (x, y), facing right unless flipped. */
  function at(c, x, y, size, flip, draw) {
    c.save();
    c.translate(x, y);
    c.scale(flip ? -size : size, size);
    draw();
    c.restore();
  }

  // ---------- the five animals ----------
  const legs = (c, xs, top, color, w, step) =>
    xs.forEach((x, i) => line(c, [[x, top], [x + (i % 2 ? -step : step), 0]], color, w, false));

  const COATS = {
    sheep: ['#fbfaf3', '#fbfaf3', '#f3ead8'], goat: ['#8d857d', '#4a4340', '#d9d2c6', '#a9754d'],
    cow: ['#8c4527', '#5a3324', '#b9733f'], horse: ['#7a3d1c', '#4a2a1c', '#b0713a', '#d8c3a0'], camel: ['#c48a48', '#b5793a'],
  };

  const ANIMAL = {
    sheep(c, coat, head, step) {
      legs(c, [-0.3, -0.18, 0.2, 0.32], -0.3, '#3b302b', 0.075, step);
      const hy = head ? -0.24 : -0.74;
      const hx = head ? 0.66 : 0.6;
      c.beginPath();
      for (const [x, y, r] of [[-0.38, -0.5, 0.24], [-0.14, -0.62, 0.27], [0.14, -0.62, 0.27], [0.36, -0.5, 0.23], [0.02, -0.42, 0.32]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
      c.strokeStyle = INK; c.lineWidth = 0.09; c.stroke();
      c.fillStyle = coat; c.fill();
      c.beginPath(); c.arc(-0.1, -0.34, 0.27, 0.1, Math.PI - 0.1); c.fillStyle = 'rgba(70,95,120,.2)'; c.fill();
      shape(c, [[hx - 0.14, hy - 0.12], [hx + 0.06, hy - 0.13], [hx + 0.2, hy + 0.1], [hx + 0.08, hy + 0.17], [hx - 0.12, hy + 0.08]], '#4a3830');
      line(c, [[hx - 0.1, hy - 0.08], [hx - 0.24, hy + 0.02]], '#4a3830', 0.09);
    },
    goat(c, coat, head, step) {
      legs(c, [-0.32, -0.2, 0.2, 0.32], -0.32, mix(coat, '#201a18', 0.5), 0.075, step);
      shape(c, [[-0.5, -0.62], [-0.2, -0.78], [0.2, -0.74], [0.44, -0.7], [0.42, -0.36], [0, -0.28], [-0.44, -0.34]], coat, INK, 0.045);
      line(c, [[-0.5, -0.64], [-0.6, -0.8]], coat, 0.1);
      const [hx, hy] = head ? [0.66, -0.3] : [0.6, -0.92];
      line(c, [[0.36, -0.6], [hx - 0.04, hy + 0.06]], coat, 0.2);
      shape(c, [[hx - 0.12, hy - 0.1], [hx + 0.08, hy - 0.08], [hx + 0.24, hy + 0.1], [hx + 0.1, hy + 0.16], [hx - 0.08, hy + 0.1]], coat, INK, 0.035);
      line(c, [[hx - 0.05, hy - 0.1], [hx - 0.14, hy - 0.32], [hx - 0.32, hy - 0.38]], '#54483c', 0.07);
      line(c, [[hx + 0.12, hy + 0.14], [hx + 0.1, hy + 0.32]], mix(coat, '#ffffff', 0.35), 0.07);
    },
    cow(c, coat, head, step) {
      legs(c, [-0.44, -0.3, 0.3, 0.44], -0.36, mix(coat, '#1d120d', 0.45), 0.11, step);
      shape(c, [[-0.64, -0.8], [-0.2, -0.88], [0.3, -0.9], [0.58, -0.8], [0.56, -0.42], [0.1, -0.3], [-0.5, -0.34]], coat, INK, 0.045);
      shape(c, [[-0.24, -0.84], [0.1, -0.86], [0.04, -0.6], [-0.2, -0.56]], '#f4eee2');
      line(c, [[-0.64, -0.76], [-0.74, -0.5], [-0.7, -0.28]], mix(coat, '#1d120d', 0.4), 0.06);
      const [hx, hy] = head ? [0.84, -0.3] : [0.82, -0.86];
      line(c, [[0.5, -0.68], [hx - 0.06, hy]], coat, 0.3);
      shape(c, [[hx - 0.16, hy - 0.15], [hx + 0.08, hy - 0.14], [hx + 0.26, hy + 0.08], [hx + 0.2, hy + 0.2], [hx - 0.1, hy + 0.14]], coat, INK, 0.035);
      blob(c, hx + 0.21, hy + 0.12, 0.09, 0.08, '#e6cdb8');
      line(c, [[hx - 0.08, hy - 0.14], [hx - 0.12, hy - 0.32], [hx + 0.02, hy - 0.4]], '#efe6cf', 0.075);
    },
    horse(c, coat, head, step) {
      const dark = mix(coat, '#17100c', 0.6);
      line(c, [[-0.52, -0.84], [-0.74, -0.68], [-0.72, -0.24]], dark, 0.15);
      legs(c, [-0.42, -0.3, 0.28, 0.42], -0.44, mix(coat, '#17100c', 0.3), 0.095, step);
      shape(c, [[-0.58, -0.82], [-0.3, -0.96], [0.1, -0.86], [0.42, -0.94], [0.5, -0.66], [0.2, -0.46], [-0.3, -0.48], [-0.56, -0.56]], coat, INK, 0.04);
      const [hx, hy] = head ? [0.86, -0.28] : [0.78, -1.3];
      shape(c, [[0.26, -0.92], [hx - 0.2, hy - 0.06], [hx - 0.02, hy + 0.12], [0.52, -0.62]], coat);
      shape(c, head
        ? [[hx - 0.14, hy - 0.16], [hx + 0.06, hy - 0.06], [hx + 0.16, hy + 0.2], [hx + 0.02, hy + 0.24], [hx - 0.16, hy + 0.04]]
        : [[hx - 0.18, hy - 0.12], [hx + 0.04, hy - 0.1], [hx + 0.32, hy + 0.12], [hx + 0.24, hy + 0.24], [hx - 0.12, hy + 0.12]], coat, INK, 0.035);
      line(c, head ? [[0.3, -0.98], [0.56, -0.78], [hx - 0.18, hy - 0.14]] : [[0.24, -0.98], [0.4, -1.2], [hx - 0.2, hy - 0.16]], dark, 0.14);
      line(c, [[hx - 0.12, hy - 0.12], [hx - 0.1, hy - 0.26]], coat, 0.07);
    },
    camel(c, coat, head, step) {
      const dark = mix(coat, '#4a2a12', 0.5);
      legs(c, [-0.44, -0.3, 0.3, 0.44], -0.56, dark, 0.1, step);
      shape(c, [[-0.62, -0.92], [-0.46, -1.02], [-0.32, -1.36], [-0.14, -1.02], [0.04, -1.02], [0.2, -1.38], [0.38, -1.02], [0.54, -0.94], [0.5, -0.62], [0, -0.54], [-0.54, -0.6]], coat, INK, 0.04);
      line(c, [[-0.34, -1.3], [-0.3, -1.1]], dark, 0.1);
      line(c, [[0.2, -1.32], [0.22, -1.1]], dark, 0.1);
      line(c, [[-0.62, -0.9], [-0.72, -0.66]], dark, 0.07);
      const [hx, hy] = head ? [0.98, -0.36] : [0.98, -1.4];
      line(c, head ? [[0.46, -0.8], [0.72, -0.5], [hx - 0.08, hy]] : [[0.46, -0.8], [0.76, -0.78], [0.84, -1.16], [hx - 0.08, hy + 0.02]], coat, 0.2);
      if (!head) line(c, [[0.52, -0.66], [0.8, -0.66], [0.88, -1.0]], dark, 0.08);
      shape(c, [[hx - 0.16, hy - 0.1], [hx + 0.06, hy - 0.1], [hx + 0.28, hy + 0.04], [hx + 0.2, hy + 0.15], [hx - 0.1, hy + 0.12]], coat, INK, 0.035);
    },
  };
  const TALL = { sheep: 0.8, goat: 0.78, cow: 1.12, horse: 1.16, camel: 1.3 };

  function animal(c, kind, x, y, size, { coat = 0, graze = false, flip = false, step = 0 } = {}) {
    at(c, x, y, size * TALL[kind], flip, () => {
      blob(c, 0, 0.01, 0.55, 0.1, 'rgba(24,44,54,.22)');
      ANIMAL[kind](c, COATS[kind][coat % COATS[kind].length], graze, step);
    });
  }

  /** A herder on horseback with a lasso pole. */
  function rider(c, x, y, size, { flip = false, step = 0 } = {}) {
    at(c, x, y, size * TALL.horse, flip, () => {
      blob(c, 0, 0.01, 0.6, 0.1, 'rgba(24,44,54,.22)');
      ANIMAL.horse(c, '#8a4a22', false, step);
      line(c, [[0.02, -1.36], [1.15, -2.3]], '#a9793f', 0.05);
      shape(c, [[-0.2, -1.5], [0.12, -1.52], [0.22, -0.84], [0.1, -0.5], [-0.06, -0.52], [-0.3, -0.86]], '#1f5f9e', INK, 0.04);
      line(c, [[-0.24, -1.06], [0.18, -1.04]], '#efa12e', 0.11);
      line(c, [[0.02, -1.4], [0.26, -1.2]], '#1f5f9e', 0.13);
      blob(c, -0.03, -1.68, 0.14, 0.16, '#d79f73', INK, 0.03);
      shape(c, [[-0.22, -1.74], [-0.02, -2.04], [0.16, -1.74]], '#c73a22', INK, 0.03);
      line(c, [[-0.22, -1.74], [0.17, -1.74]], '#3a2a22', 0.1);
    });
  }

  /** A camel carrying the folded ger. */
  function packCamel(c, x, y, size, opts = {}) {
    animal(c, 'camel', x, y, size, opts);
    at(c, x, y, size * TALL.camel, opts.flip, () => {
      shape(c, [[-0.52, -1.06], [-0.3, -1.52], [0.24, -1.54], [0.46, -1.06], [0.3, -0.72], [-0.4, -0.72]], '#f7f6f0', INK, 0.04);
      line(c, [[-0.46, -1.0], [0.4, -1.0]], '#c73a22', 0.06);
      line(c, [[-0.36, -1.28], [0.32, -1.28]], '#c73a22', 0.06);
      for (const k of [-0.24, 0, 0.22]) line(c, [[k, -1.56], [k + 0.05, -0.74]], '#b98b52', 0.035);
    });
  }

  // ---------- the ger ----------
  function ger(c, x, y, w, { smoke = null } = {}) {
    if (smoke) puffs(c, x + w * 0.05, y - w * 0.72, w, smoke);
    at(c, x, y, w, false, () => {
      blob(c, 0.06, 0.0, 0.62, 0.12, 'rgba(24,44,54,.25)');
      line(c, [[0.05, -0.6], [0.05, -0.76]], '#3b3f45', 0.05, false);
      shape(c, [[-0.5, 0.01], [-0.52, -0.33], [0.52, -0.33], [0.5, 0.01]], '#fbfbf7', INK, 0.028, false);
      c.beginPath(); c.moveTo(0.14, 0.0); c.lineTo(0.17, -0.33); c.lineTo(0.52, -0.33); c.lineTo(0.5, 0.0); c.closePath(); c.fillStyle = '#d5dee6'; c.fill();
      c.beginPath(); c.moveTo(-0.56, -0.32); c.quadraticCurveTo(-0.34, -0.55, -0.12, -0.61); c.lineTo(0.12, -0.61); c.quadraticCurveTo(0.34, -0.55, 0.56, -0.32); c.closePath();
      c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.028; c.stroke();
      c.beginPath(); c.moveTo(0.05, -0.61); c.lineTo(0.12, -0.61); c.quadraticCurveTo(0.34, -0.55, 0.56, -0.32); c.lineTo(0.2, -0.32); c.closePath(); c.fillStyle = '#dbe3ea'; c.fill();
      line(c, [[-0.52, -0.3], [0.52, -0.3]], '#1f5f9e', 0.05, false);
      line(c, [[-0.51, -0.17], [0.51, -0.17]], '#c9a36a', 0.02, false);
      shape(c, [[-0.13, -0.62], [-0.1, -0.68], [0.1, -0.68], [0.13, -0.62]], '#c73a22', INK, 0.02, false);
      shape(c, [[-0.12, 0.01], [-0.12, -0.27], [0.12, -0.27], [0.12, 0.01]], '#d8662a', INK, 0.025, false);
      line(c, [[0, -0.25], [0, 0]], '#8a2d14', 0.02, false);
      blob(c, -0.06, -0.14, 0.025, 0.05, '#f6c750'); blob(c, 0.06, -0.14, 0.025, 0.05, '#f6c750');
    });
  }
  /** Stove smoke. lean 0 = straight up, 1 = blown flat. phase 0–1 makes it rise. */
  function puffs(c, x, y, w, { lean = 0.25, phase = 0 }) {
    for (let i = 0; i < 6; i++) {
      const t = (i + phase) / 6;
      const px = x + w * (t * lean * 1.5 + Math.sin((t + phase) * 5) * 0.035 * (1 - lean));
      const py = y - w * t * (0.95 - lean * 0.75);
      blob(c, px, py, w * (0.045 + t * 0.09), w * (0.04 + t * 0.07), `rgba(245,247,248,${0.85 * (1 - t)})`);
    }
  }

  // ---------- plants, rocks, clouds ----------
  function larch(c, x, y, h, season, tone = 0) {
    const green = { summer: ['#2f7657', '#3d8a63'], autumn: ['#e2a01c', '#cf8517'], winter: ['#8c8474', '#9a9180'], spring: ['#86a84f', '#779a48'] }[season][tone];
    line(c, [[x, y], [x, y - h * 0.9]], '#5c4433', Math.max(1, h * 0.07), false);
    if (season === 'winter') {
      for (const [k, r] of [[0.35, 0.22], [0.52, 0.17], [0.68, 0.11]]) line(c, [[x - h * r, y - h * (k - 0.08)], [x, y - h * k], [x + h * r, y - h * (k - 0.08)]], '#6d5a4a', Math.max(0.8, h * 0.04), false);
      return;
    }
    for (const [low, top, r] of [[0.2, 0.6, 0.27], [0.42, 0.8, 0.21], [0.62, 1.04, 0.14]]) {
      shape(c, [[x - h * r, y - h * low], [x, y - h * top], [x + h * r, y - h * low], [x, y - h * (low - 0.05)]], green, alpha(INK, 0.55), 0.8, false);
      shape(c, [[x, y - h * top], [x + h * r, y - h * low], [x, y - h * (low - 0.05)]], 'rgba(16,40,50,.18)', null, 1, false);
    }
  }
  function tuft(c, x, y, s, color, w = 1.1) {
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y); c.quadraticCurveTo(x - s * 0.15, y - s * 0.6, x - s * 0.55, y - s * 0.8);
    c.moveTo(x, y); c.lineTo(x + s * 0.03, y - s);
    c.moveTo(x, y); c.quadraticCurveTo(x + s * 0.15, y - s * 0.6, x + s * 0.55, y - s * 0.75);
    c.stroke();
  }
  function plume(c, x, y, s, stem, feather) {
    line(c, [[x, y], [x + s * 0.12, y - s * 0.6], [x + s * 0.5, y - s]], stem, Math.max(0.8, s * 0.05));
    line(c, [[x + s * 0.16, y - s * 0.68], [x + s * 0.5, y - s], [x + s * 0.92, y - s * 0.9]], feather, Math.max(1.2, s * 0.12));
  }
  function rock(c, x, y, w, h, color) {
    shape(c, [[x - w * 0.5, y], [x - w * 0.42, y - h * 0.62], [x - w * 0.1, y - h], [x + w * 0.24, y - h * 0.86], [x + w * 0.5, y - h * 0.3], [x + w * 0.5, y]], color, INK, 1.1, false);
    shape(c, [[x + w * 0.02, y - h * 0.94], [x + w * 0.24, y - h * 0.86], [x + w * 0.5, y - h * 0.3], [x + w * 0.5, y], [x + w * 0.12, y]], 'rgba(20,34,60,.22)', null, 1, false);
    line(c, [[x - w * 0.36, y - h * 0.56], [x - w * 0.1, y - h * 0.9]], 'rgba(255,255,255,.55)', 1.4, false);
  }
  /** Curled cloud, as in Mongol zurag. */
  function cloud(c, x, y, s, fill = '#ffffff', edge = 'rgba(28,80,130,.55)') {
    const lobes = [[-1.05, 0, 0.36], [-0.55, -0.26, 0.46], [0.08, -0.42, 0.56], [0.68, -0.18, 0.44], [1.15, 0.02, 0.32]];
    c.beginPath();
    for (const [lx, ly, r] of lobes) { c.moveTo(x + (lx + r) * s, y + ly * s); c.arc(x + lx * s, y + ly * s, r * s, 0, TAU); }
    c.strokeStyle = edge; c.lineWidth = Math.max(1.4, s * 0.09); c.stroke();
    c.fillStyle = fill; c.fill();
    c.fillRect(x - 1.05 * s, y, 2.2 * s, 0.33 * s);
    c.strokeStyle = edge; c.lineWidth = Math.max(1, s * 0.055); c.lineCap = 'round';
    for (const [lx, ly, r] of lobes.slice(0, 4)) {
      c.beginPath();
      for (let a = 0; a <= 1; a += 0.05) {
        const ang = Math.PI * (1.05 + a * 2.1), rr = r * (0.66 - a * 0.42) * s;
        const px = x + lx * s + Math.cos(ang) * rr, py = y + ly * s + Math.sin(ang) * rr;
        a ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.stroke();
    }
    line(c, [[x - 1.3 * s, y + 0.34 * s], [x - 0.4 * s, y + 0.3 * s], [x + 0.5 * s, y + 0.38 * s], [x + 1.62 * s, y + 0.3 * s]], edge, Math.max(1, s * 0.055));
  }
  function flower(c, x, y, r, petal, heart = '#f2c230') {
    for (let i = 0; i < 5; i++) blob(c, x + Math.cos((i / 5) * TAU - 1.57) * r, y + Math.sin((i / 5) * TAU - 1.57) * r, r * 0.62, r * 0.62, petal);
    blob(c, x, y, r * 0.5, r * 0.5, heart);
  }

  // ---------- one small picture per sign, drawn in a 100 × 100 box ----------
  const ground = (c, color, y = 78) => { shape(c, [[-6, y + 4], [30, y - 4], [70, y + 3], [106, y - 3], [106, 110], [-6, 110]], color); };
  const skyBox = (c, a, b) => { const g = c.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 100, 100); };
  /** A birch whose crown changes colour from the top or from below. colors: low, middle, top. */
  const tree = (c, colors) => {
    line(c, [[50, 90], [50, 52]], '#f3f1ea', 7, false);
    for (const y of [86, 79, 72]) line(c, [[47, y], [51, y]], '#4b4038', 1.8, false);
    const leaves = [[50, 17, 12], [37, 27, 13], [63, 27, 13], [50, 32, 14], [28, 40, 13], [72, 40, 13], [43, 45, 14], [58, 45, 14], [27, 55, 12], [73, 55, 12], [42, 60, 12], [58, 60, 12]];
    for (const [x, y, r] of leaves) blob(c, x, y, r + 1.6, r + 1.6, INK);
    for (const [x, y, r] of leaves) blob(c, x, y, r, r, colors[y < 34 ? 2 : y < 50 ? 1 : 0]);
    for (const [x, y, r] of leaves) blob(c, x - r * 0.3, y - r * 0.32, r * 0.42, r * 0.3, 'rgba(255,255,255,.28)');
  };
  const SIGN = {
    iris(c) {
      skyBox(c, '#8fd0ee', '#e4f5f2'); ground(c, '#7dbb58', 80);
      for (const [x, y, s] of [[28, 48, 1], [54, 34, 1.2], [78, 52, 0.95]]) {
        line(c, [[x, 90], [x + 1, y + 10]], '#3c8a4c', 3); line(c, [[x - 3, 92], [x - 12, y + 30]], '#3c8a4c', 4); line(c, [[x + 3, 92], [x + 13, y + 34]], '#4c9a57', 4);
        for (const [dx, dy, r] of [[-9, 5, 0], [9, 5, 0], [0, 9, 0]]) blob(c, x + dx * s, y + dy * s, 7.5 * s, 5.5 * s, '#5a55c4', '#34318a', 1);
        blob(c, x, y - 4 * s, 5 * s, 9 * s, '#7a76de', '#34318a', 1); blob(c, x, y + 5 * s, 2.4 * s, 2.4 * s, '#f5cd3c');
      }
    },
    stalk(c) {
      skyBox(c, '#bfe0ea', '#fbeecb'); blob(c, 80, 20, 10, 10, '#f3a52a'); ground(c, '#cfa268', 74);
      for (const p of [[[12, 92], [24, 84], [34, 92]], [[52, 96], [60, 86], [76, 88]], [[24, 84], [30, 78]]]) line(c, p, '#8f6238', 1.6, false);
      for (const x of [20, 36, 52, 68, 84]) { line(c, [[x, 82], [x + 2, 62]], '#8fa548', 2.6); line(c, [[x, 82], [x - 7, 70]], '#8fa548', 2.4); blob(c, x + 2, 57, 3.6, 7, '#d3a13a', '#7d5a1c', 1); }
    },
    flowers(c) {
      skyBox(c, '#7cc3ea', '#dcf2f4'); shape(c, [[-6, 58], [24, 40], [60, 54], [106, 36], [106, 110], [-6, 110]], '#4fa367'); ground(c, '#63b765', 66);
      for (const [x, y, r] of [[14, 74, 3.4], [30, 66, 2.8], [44, 80, 4], [60, 70, 3.2], [76, 78, 4], [90, 68, 3], [22, 90, 4.4], [58, 93, 4.6], [86, 92, 4.4], [70, 60, 2.4], [40, 60, 2.2]]) flower(c, x, y, r, '#ffffff');
    },
    rope(c) {
      skyBox(c, '#8fb6cd', '#dfe9ea'); ground(c, '#74ab5c', 84);
      shape(c, [[4, 88], [2, 52], [98, 52], [96, 88]], '#fbfbf7', INK, 2, false); shape(c, [[-4, 53], [30, 26], [70, 26], [104, 53]], '#ffffff', INK, 2, false);
      for (const p of [[[-2, 60], [102, 60]], [[-2, 74], [102, 74]]]) { line(c, p, '#8a5a2c', 4.4, false); line(c, p, '#e0b676', 1.4, false); }
      for (const x of [20, 50, 80]) line(c, [[x, 27], [x > 50 ? x + 12 : x < 50 ? x - 12 : x, 60]], '#8a5a2c', 3.2, false);
      line(c, [[42, 74], [50, 82], [58, 74]], '#c73a22', 3.4, false); cloud(c, 72, 14, 11, '#c8d6df', 'rgba(40,70,95,.6)');
    },
    mist(c) {
      skyBox(c, '#58b1e4', '#e6f5f4'); blob(c, 76, 24, 11, 11, '#f7b733'); shape(c, [[-6, 60], [26, 34], [52, 56], [76, 42], [106, 60], [106, 110], [-6, 110]], '#4c9d72'); ground(c, '#7bbd5b', 82);
      for (const [y, a] of [[66, 0.95], [75, 0.8], [84, 0.6]]) line(c, [[4, y], [30, y - 3], [62, y + 2], [96, y - 2]], `rgba(255,255,255,${a})`, 6);
    },
    weeds(c) {
      skyBox(c, '#a5cfe0', '#f5e8c6'); ground(c, '#c9a54c', 84);
      ger(c, 80, 86, 24);
      for (const [x, h] of [[16, 70], [34, 78], [52, 66]]) {
        line(c, [[x, 92], [x + 2, 92 - h]], '#6d8a42', 3);
        for (let k = 0.25; k < 1; k += 0.16) { const y = 92 - h * k, r = 11 * (1.15 - k); line(c, [[x + 1, y], [x - r, y - 7]], '#7f9c4b', 2.4); line(c, [[x + 1, y], [x + r + 2, y - 7]], '#7f9c4b', 2.4); blob(c, x - r, y - 8, 2.6, 2, '#b5a04a'); blob(c, x + r + 2, y - 8, 2.6, 2, '#b5a04a'); }
      }
    },
    hazaar(c) {
      skyBox(c, '#a9d3e2', '#f7ebc9'); ground(c, '#dab14c', 72);
      for (const [x, y, s] of [[16, 80, 26], [40, 76, 30], [66, 78, 28], [88, 82, 26], [28, 95, 30], [56, 96, 34], [82, 97, 30]]) { tuft(c, x, y, s, '#8c7a2a', 2.6); tuft(c, x + 4, y, s * 0.8, '#b89a35', 2.2); }
    },
    marmot(c) {
      skyBox(c, '#a5cfe0', '#f7e6c1'); ground(c, '#d3a745', 66); blob(c, 50, 80, 38, 14, '#a87842', INK, 1.6); blob(c, 50, 79, 24, 9, '#3a261a');
      shape(c, [[34, 80], [34, 54], [42, 40], [58, 40], [66, 54], [66, 80]], '#b3793d', INK, 1.8); shape(c, [[42, 80], [42, 60], [50, 54], [58, 60], [58, 80]], '#dcae72');
      shape(c, [[36, 38], [40, 24], [50, 19], [60, 24], [64, 38], [50, 46]], '#a96f35', INK, 1.8); blob(c, 38, 25, 3.6, 4, '#8a5526', INK, 1.2); blob(c, 62, 25, 3.6, 4, '#8a5526', INK, 1.2);
      line(c, [[42, 32], [47, 32]], INK, 2.4); line(c, [[53, 32], [58, 32]], INK, 2.4); blob(c, 50, 37, 3, 2.2, INK); shape(c, [[48, 40], [52, 40], [52, 45], [48, 45]], '#ffffff', INK, 0.8, false);
    },
    brown(c) {
      skyBox(c, '#b9cfd6', '#f3e2c4'); ground(c, '#b98a55', 66);
      for (const [x, y, s] of [[14, 78, 20], [34, 72, 22], [56, 76, 20], [80, 73, 22], [24, 94, 26], [50, 95, 28], [76, 95, 26], [94, 88, 20]]) { tuft(c, x, y, s, '#7a4a24', 2.6); tuft(c, x + 5, y + 1, s * 0.75, '#9a6a3a', 2.4); tuft(c, x - 5, y + 1, s * 0.7, '#5f3718', 2.2); }
    },
    crown(c) { skyBox(c, '#8fbfda', '#f6e6c2'); ground(c, '#c8a552', 86); tree(c, ['#5c9a55', '#a9b04a', '#f0b323']); },
    feather(c) {
      skyBox(c, '#8cc4e0', '#fbeec8'); ground(c, '#e0b24a', 78);
      for (const [x, y, s] of [[2, 92, 52], [18, 96, 60], [36, 92, 56], [54, 97, 58], [72, 92, 46], [28, 99, 40], [62, 99, 40]]) plume(c, x, y, s, '#a98232', '#fffaf0');
    },
    regrow(c) {
      skyBox(c, '#93c4dc', '#f8e8c4'); shape(c, [[-6, 70], [40, 42], [106, 74], [106, 110], [-6, 110]], '#d9ab46');
      for (const [x, y] of [[12, 78], [84, 82], [66, 70], [30, 66]]) tuft(c, x, y, 16, '#a3772c', 2.2);
      for (const [x, y] of [[24, 90], [44, 76], [54, 94], [72, 92], [42, 94]]) { tuft(c, x, y, 18, '#2f9a48', 3); }
    },
    lowleaf(c) {
      skyBox(c, '#8fbfda', '#f6e6c2'); ground(c, '#c8a552', 86); tree(c, ['#f0b323', '#a9b04a', '#5c9a55']);
      for (const [x, y] of [[16, 90], [28, 95], [70, 92], [84, 96], [40, 97], [60, 97], [20, 72], [80, 74]]) blob(c, x, y, 4, 2.4, '#eaa51f', '#9a6a12', 0.8);
    },
    smokeside(c) { skyBox(c, '#a9b9bd', '#ead9b8'); ground(c, '#a9ad62', 80); puffs(c, 40, 34, 46, { lean: 1, phase: 0.6 }); puffs(c, 42, 36, 50, { lean: 0.95, phase: 0.1 }); ger(c, 38, 84, 54); for (const y of [22, 46, 62]) line(c, [[70, y], [84, y - 3], [98, y]], 'rgba(255,255,255,.85)', 2.4); },
    camel(c) {
      skyBox(c, '#a9bcc0', '#ecdcb9'); shape(c, [[-6, 40], [30, 34], [56, 60], [106, 72], [106, 110], [-6, 110]], '#b9a862'); ground(c, '#cbb673', 84);
      shape(c, [[14, 88], [16, 70], [24, 66], [31, 48], [39, 66], [48, 66], [56, 47], [64, 66], [74, 72], [76, 88]], '#c48a48', INK, 2); line(c, [[70, 78], [82, 74], [82, 56], [88, 52]], '#c48a48', 8);
      shape(c, [[82, 48], [92, 47], [99, 53], [95, 58], [84, 57]], '#c48a48', INK, 1.6); line(c, [[18, 88], [44, 90]], '#8e5c28', 5); line(c, [[52, 90], [76, 88]], '#8e5c28', 5);
      for (const y of [16, 26]) line(c, [[34, y], [58, y - 3], [90, y + 1]], 'rgba(255,255,255,.8)', 2.4);
    },
    snort(c) {
      skyBox(c, '#a5bcc4', '#ecdfc4'); ground(c, '#b3b46a', 90);
      shape(c, [[-6, 104], [-4, 48], [18, 22], [38, 14], [48, 22], [80, 54], [80, 68], [66, 72], [44, 58], [36, 74], [40, 104]], '#8a4a22', INK, 2.2); line(c, [[4, 58], [14, 30], [34, 12]], '#33201a', 11); shape(c, [[33, 17], [36, 3], [43, 16]], '#8a4a22', INK, 1.8, false);
      blob(c, 49, 33, 2.8, 3.2, INK); blob(c, 74, 58, 2.6, 2, INK);
      for (const [x, y, r] of [[88, 62, 6], [95, 70, 5], [90, 50, 4.4]]) blob(c, x, y, r, r * 0.8, 'rgba(255,255,255,.9)');
    },
    smokeup(c) { skyBox(c, '#6fbbe4', '#e9f4ea'); ground(c, '#9fc062', 80); puffs(c, 54, 38, 58, { lean: 0, phase: 0.3 }); ger(c, 50, 86, 56); },
    graze(c) { skyBox(c, '#7ac0e4', '#e6f3df'); ground(c, '#8fc05c', 60); animal(c, 'horse', 34, 76, 34, { graze: true, coat: 2 }); animal(c, 'sheep', 74, 74, 24, { graze: true }); animal(c, 'sheep', 60, 94, 26, { graze: true, flip: true, coat: 2 }); animal(c, 'goat', 20, 96, 26, { coat: 0 }); },
  };
  /** Make a square canvas sharp on this screen and give it a 100 × 100 drawing space. */
  function board(canvas) {
    const size = canvas.clientWidth || 72;
    canvas.width = canvas.height = Math.round(size * Math.min(3, root.devicePixelRatio || 1));
    const c = canvas.getContext('2d');
    c.scale(canvas.width / 100, canvas.height / 100);
    return c;
  }
  const sign = (canvas, id) => SIGN[id](board(canvas));
  const PORTRAIT = { sheep: [43, 82], goat: [42, 80], cow: [41, 47], horse: [41, 44], camel: [37, 37] }; // where it stands and how large
  const portrait = (canvas, kind) => animal(board(canvas), kind, PORTRAIT[kind][0], 90, PORTRAIT[kind][1]);

  root.Art = { TAU, INK, LUSH, BARE, SKY, RANGE, COATS, SIGN, mix, alpha, seeded, curve, blob, line, shape, animal, rider, packCamel, ger, puffs, larch, tuft, plume, rock, cloud, flower, sign, portrait };
})(typeof self !== 'undefined' ? self : this);
