// The painted land and everything that moves on it. As on the old hand-painted banner
// maps, each place is a hill seen from the side, with its name on a slip of paper.
// Two layers: the land is painted once per season, the living things every frame.
(function (root) {
  const Art = root.Art;
  const { TAU, INK, LUSH, BARE, SKY, RANGE, mix, alpha, seeded, curve, blob, line, shape } = Art;
  const { PLACES } = root.DATA;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));

  // Crest of each hill as [across, up]: across from -1 to 1, up in row heights.
  const CREST = {
    tsast: [[-0.82, -0.42], [-0.55, 0.1], [-0.4, 0.42], [-0.3, 0.5], [-0.14, 0.92], [-0.02, 1.1], [0.1, 0.84], [0.22, 0.6], [0.34, 0.68], [0.46, 0.5], [0.64, 0.12], [0.82, -0.3]],
    mod: [[-0.78, -0.2], [-0.4, 0.15], [0, 0.26], [0.4, 0.15], [0.78, -0.2]],
    nuur: [[-0.8, -0.16], [-0.5, 0.06], [-0.1, 0.12], [0.3, 0.06], [0.66, 0.14], [0.86, -0.04]],
    uvur: [[-0.84, -0.12], [-0.5, 0.2], [-0.2, 0.36], [0.1, 0.27], [0.5, -0.03], [0.78, -0.34]],
    tolgod: [[-0.78, -0.22], [-0.46, 0.12], [-0.14, -0.02], [0.18, 0.12], [0.46, 0.2], [0.78, -0.2]],
    had: [[-0.8, -0.26], [-0.5, 0], [-0.1, 0.14], [0.3, 0.18], [0.66, 0.12], [0.86, -0.06]],
    gol: [[-0.86, -0.04], [-0.56, 0.14], [-0.2, -0.02], [0.06, -0.1], [0.34, -0.02], [0.58, 0.08], [0.8, -0.2]],
    tal: [[-0.82, -0.16], [-0.44, 0.04], [0, 0.09], [0.44, 0.03], [0.82, -0.16]],
    hyalgana: [[-0.8, -0.2], [-0.44, 0.04], [0, 0.03], [0.44, 0.1], [0.84, -0.04]],
    zag: [[-0.84, -0.1], [-0.5, 0.06], [0, 0], [0.42, 0.09], [0.8, -0.2]],
    shar: [[-0.8, -0.18], [-0.4, 0.02], [0.1, 0.08], [0.5, 0], [0.8, -0.18]],
    els: [[-0.8, -0.24], [-0.58, 0.06], [-0.34, 0.3], [-0.14, 0.06], [0.14, 0.04], [0.44, 0.36], [0.66, 0.1], [0.84, -0.12]],
  };
  // Both sides of every hill slope down behind the row in front, so no edge shows.
  const SIDE = [[1.02, -0.46], [1.28, -0.9], [1.52, -1.4], [1.66, -2]];
  const STEEP = [[1.06, -0.95], [1.3, -2]];
  // Columns of each row, painted back to front.
  const ORDER = [[0, 2, 1], [1, 0, 2], [1, 2, 0], [0, 2, 1]];
  const ROW_SHARE = [0.215, 0.235, 0.26, 0.29];
  const SNOW = { mild: 0.45, white: 1.05, cold: 0.65, black: 0 };
  const SPOT = { sheep: [0.64, 0.3, 0.32, 0.8], goat: [0.6, 0.2, 0.36, 0.9], cow: [-0.62, 0.5, 0.2, 0.5], horse: [-0.82, -0.6, 0.24, 0.5], camel: [0.98, -0.9, 0.12, 0.3] }; // where each kind stands around the ger
  const DRAWN = { horse: 5, camel: 2, cow: 5, goat: 14, sheep: 12 }; // one drawn animal stands for this many

  root.createScene = function createScene(stage, { onPick, onLayout }) {
    const lands = [...stage.querySelectorAll('.land')];
    const life = stage.querySelector('.life');
    const probe = document.createElement('canvas').getContext('2d');
    const still = root.matchMedia('(prefers-reduced-motion: reduce)');

    let w = 1, h = 1, cw = 1, half = 1, unit = 1, sky = 0.17;
    let rows = [];
    let hills = {};
    let drawn = []; // hills in painting order
    let view = null;
    let front = 0;
    let camp = null; // where the ger stands
    let picked = null;
    let flock = [];
    let trip = null;
    let walk = 0; // height of the caravan on the title page, 0 when there is none
    let fall = null; // rain, snow or dust
    let raised = 1; // the ger going up, 0–1

    // ---------- measuring ----------
    function measure() {
      w = Math.max(1, stage.clientWidth);
      h = Math.max(1, stage.clientHeight);
      const dpr = Math.min(2.5, root.devicePixelRatio || 1);
      for (const el of [...lands, life]) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
        el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      cw = w / 3;
      half = cw * 0.82;
      let y = h * sky;
      rows = ROW_SHARE.map((k) => { const row = { y, size: h * (1 - sky) * k }; y += row.size; return row; });
      unit = Math.min(cw / 118, rows[1].size / 66);
      hills = {};
      drawn = [];
      ORDER.forEach((cols, r) => cols.forEach((col) => {
        const place = PLACES.find((p) => p.row === r && p.col === col);
        const row = rows[r];
        const cx = cw * (col + 0.5);
        const sharp = place.id === 'tsast';
        const side = sharp ? STEEP : SIDE;
        const pts = [...side.map(([u, v]) => [-u, v]).reverse(), ...CREST[place.id], ...side].map(([u, v]) => [cx + u * half, row.y - v * row.size]);
        const crest = new Path2D();
        if (sharp) pts.forEach((p, i) => (i ? crest.lineTo(...p) : crest.moveTo(...p))); else curve(crest, pts);
        const path = new Path2D(crest);
        const floor = row.y + row.size * 2.6;
        path.lineTo(pts[pts.length - 1][0], floor);
        path.lineTo(pts[0][0], floor);
        path.closePath();
        const hill = { place, row, cx, pts, sharp, crest, path, floor, scale: 0.84 + r * 0.09, top: Math.min(...pts.map((p) => p[1])) };
        hill.line = sampleCrest(hill);
        hill.camp = [cx + CAMP[place.id][0] * cw, row.y + CAMP[place.id][1] * row.size];
        hill.label = [cx, row.y + row.size * 0.34];
        hills[place.id] = hill;
        drawn.push(hill);
      }));
    }

    // Where the ger stands, as a share of the column and the row.
    const CAMP = {
      tsast: [0.04, 0.86], mod: [0, 0.9], nuur: [-0.22, 0.88], uvur: [0.06, 0.88], tolgod: [-0.14, 0.88], had: [-0.1, 0.88],
      gol: [-0.1, 0.86], tal: [0, 0.86], hyalgana: [-0.04, 0.86], zag: [0, 0.84], shar: [-0.06, 0.84], els: [0.02, 0.84],
    };

    function sampleCrest({ pts, sharp }) {
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        const a = sharp ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const b = sharp ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        for (let t = 0; t < 1; t += 0.125) {
          const q = 1 - t;
          out.push([0, 1].map((k) => q * q * q * p1[k] + 3 * q * q * t * a[k] + 3 * q * t * t * b[k] + t * t * t * p2[k]));
        }
      }
      out.push(pts[pts.length - 1]);
      return out;
    }
    function crestAt(hill, x) {
      const s = hill.line;
      if (x <= s[0][0]) return s[0][1];
      for (let i = 1; i < s.length; i++) if (x <= s[i][0]) {
        const [a, b] = [s[i - 1], s[i]];
        return a[1] + ((b[1] - a[1]) * (x - a[0])) / Math.max(0.001, b[0] - a[0]);
      }
      return s[s.length - 1][1];
    }

    // ---------- painting the land ----------
    function paintSky(c) {
      const { season, weather } = view;
      let [top, low] = SKY[season];
      if (weather === 'storm') [top, low] = ['#a08f74', '#dcc9a0'];
      if (weather === 'white') [top, low] = ['#a7b7c9', '#eef2f6'];
      if (weather === 'drought') [top, low] = ['#6fb1d2', '#fbe3a6'];
      if (weather === 'rain') [top, low] = ['#4f86ae', '#cfe3e4'];
      const g = c.createLinearGradient(0, 0, 0, rows[0].y + rows[0].size * 0.6);
      g.addColorStop(0, top);
      g.addColorStop(1, low);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);

      if (!['storm', 'white', 'rain'].includes(weather)) {
        const r = Math.min(w * 0.045, h * sky * 0.24, 30) * (weather === 'drought' ? 1.4 : 1);
        const [x, y] = walk ? [w * 0.82, h * sky * 0.66] : [w * 0.385, h * sky * 0.42];
        const sun = season === 'winter' ? '#f6e7c6' : walk ? '#ffd35a' : '#e2472b';
        blob(c, x, y, r * 1.38, r * 1.38, null, alpha(sun, 0.55), Math.max(1, r * 0.08));
        blob(c, x, y, r, r, sun, season === 'winter' ? '#b7a987' : walk ? '#c98a1c' : '#8a2412', Math.max(1, r * 0.07));
      }

      RANGE[season].forEach((color, k) => {
        const rnd = seeded('range' + k);
        const n = k ? 9 : 6;
        const base = rows[0].y + rows[0].size * (0.16 + k * 0.14);
        const tall = rows[0].size * (k ? 0.42 : 0.72);
        const tint = weather === 'storm' ? mix(color, '#cbb58c', 0.5) : color;
        const pts = [];
        for (let i = 0; i <= n * 2; i++) pts.push([(i / (n * 2)) * w * 1.1 - w * 0.05, base - (i % 2 ? tall * (0.62 + rnd() * 0.38) : tall * (0.12 + rnd() * 0.2))]);
        shape(c, [...pts, [w * 1.1, h], [-w * 0.1, h]], tint, alpha(INK, 0.55), 1.1, false);
        for (let i = 1; i < pts.length - 1; i += 2) {
          const [a, b] = [pts[i], pts[i + 1]];
          shape(c, [a, b, [b[0], base], [a[0] + (b[0] - a[0]) * 0.25, base]], alpha(INK, 0.13), null, 1, false);
          const cap = tall * 0.17;
          shape(c, [a, [a[0] + (b[0] - a[0]) * 0.3, a[1] + cap], [a[0], a[1] + cap * 0.7], [a[0] - (b[0] - a[0]) * 0.28, a[1] + cap]], '#ffffff', null, 1, false);
        }
      });
    }

    function paintHill(c, hill) {
      const { place, row, cx, path } = hill;
      const { season, weather } = view;
      const { grass, soil } = view.land[place.id];
      const k = hill.scale * unit;
      const winter = season === 'winter';
      const snow = winter ? clamp(place.snow * (SNOW[weather] ?? 0.4), 0, 1) : 0;
      const fullness = clamp(grass / (place.fert * 78), 0, 1);

      // Body: worn ground turns to dust, rested ground is rich
      let lush = LUSH[place.zone][season];
      if (weather === 'drought') lush = mix(lush, BARE.summer, 0.42);
      if (weather === 'rain') lush = mix(lush, '#2c9a58', 0.24);
      if (weather === 'black') lush = mix(lush, '#8f7a63', 0.5);
      let body = mix(BARE[season], lush, 0.3 + 0.7 * fullness - Math.max(0, 62 - soil) * 0.012);
      body = mix(body, SKY[season][1], [0.2, 0.1, 0.04, 0][place.row]);
      if (weather === 'storm') body = mix(body, '#c2a878', 0.3);
      const haze = weather === 'storm' ? '#e2cfa4' : mix(SKY[season][1], '#fff4cf', 0.35);

      c.save();
      c.clip(path);
      const g = c.createLinearGradient(0, hill.top, 0, row.y + row.size * 1.7);
      if (hill.sharp) {
        g.addColorStop(0, winter ? '#6d8db3' : '#2f6da8');
        g.addColorStop(0.34, winter ? '#8fa7c0' : '#3f87ae');
        g.addColorStop(0.52, body);
      } else {
        g.addColorStop(0, mix(body, '#0f6a5a', winter ? 0.06 : 0.16));
        g.addColorStop(0.4, body);
      }
      g.addColorStop(1, mix(body, haze, 0.5));
      c.fillStyle = g;
      c.fillRect(cx - half * 1.7, hill.top - 4, half * 3.4, hill.floor - hill.top + 8);
      // light catches the edge of the crest
      c.save();
      c.translate(0, Math.max(2, k * 2.2));
      c.strokeStyle = alpha('#fffbe0', winter ? 0.6 : 0.42);
      c.lineWidth = Math.max(1.5, k * 2);
      c.stroke(hill.crest);
      c.restore();

      // Lines that follow the crest, the way Mongol zurag builds up a hill
      if (!hill.sharp) for (let i = 1; i <= 3; i++) {
        const drop = row.size * (0.13 * i + 0.03 * i * i);
        const squeeze = 1 - i * 0.13;
        line(c, hill.line.filter(([x], j) => j % 3 === 0 && Math.abs(x - cx) < half * 0.86).map(([x, y]) => [cx + (x - cx) * squeeze + k * i * 2, y + drop]), alpha(mix(body, INK, 0.62), 0.4 - i * 0.07), Math.max(0.9, k * 1.1));
      }
      else paintPeak(c, hill, winter);

      if (snow > 0) paintSnow(c, hill, snow);
      else if (soil < 64) paintBare(c, hill, soil, season);
      paintWater(c, hill, winter);
      c.restore();

      c.strokeStyle = INK;
      c.lineWidth = Math.max(1.3, k * 1.5);
      c.lineJoin = 'round';
      c.stroke(hill.crest);

      paintGrass(c, hill, { fullness, soil, snow, body });
      paintThings(c, hill, { snow });
      paintOldCamp(c, hill);
    }

    /** A point on a hill: u across (-1 to 1), d down from the crest in row heights. */
    const spot = (hill, u, d = 0) => { const x = hill.cx + u * half; return [x, crestAt(hill, x) + d * hill.row.size]; };
    /** Where plants can stand: on the slope, but below the snow of the high peak. */
    const ground = (hill, u, d) => (hill.sharp ? [hill.cx + u * half, Math.max(crestAt(hill, hill.cx + u * half), hill.row.y - hill.row.size * 0.12) + d * hill.row.size] : spot(hill, u, d));
    /** The same, but measured up from the row line instead of the crest. */
    const above = (hill, u, up) => [hill.cx + u * half, hill.row.y - up * hill.row.size];

    function paintPeak(c, hill, winter) {
      const up = (list) => list.map(([u, v]) => above(hill, u, v));
      shape(c, up([[-0.02, 1.1], [0.1, 0.84], [0.22, 0.6], [0.34, 0.68], [0.46, 0.5], [0.64, 0.12], [1, -0.7], [0.3, -0.8], [0.12, -0.2], [0.18, 0.2], [0.02, 0.56]]), 'rgba(18,44,86,.2)', null, 1, false);
      for (const l of [[[-0.3, 0.5], [-0.26, 0.3], [-0.36, 0.02], [-0.3, -0.24]], [[0.34, 0.68], [0.32, 0.4], [0.42, 0.14], [0.38, -0.14]], [[-0.02, 1.1], [0.02, 0.56], [0.12, 0.26], [0.04, -0.06]]]) line(c, up(l), alpha(INK, 0.55), Math.max(0.9, unit), false);
      const low = winter ? 0.2 : 0;
      shape(c, up([[-0.4, 0.42], [-0.3, 0.5], [-0.14, 0.92], [-0.02, 1.1], [0.1, 0.84], [0.22, 0.6], [0.34, 0.68], [0.46, 0.5], [0.42, 0.36 - low], [0.34, 0.46 - low], [0.26, 0.32 - low], [0.16, 0.52 - low], [0.06, 0.36 - low], [-0.04, 0.6 - low], [-0.13, 0.4 - low], [-0.22, 0.48 - low], [-0.32, 0.26 - low]]), '#ffffff', alpha(INK, 0.6), Math.max(0.9, unit * 0.9), false);
      shape(c, up([[-0.02, 1.1], [0.1, 0.84], [0.22, 0.6], [0.2, 0.44 - low], [0.16, 0.52 - low], [0.06, 0.36 - low], [0.03, 0.7]]), 'rgba(84,130,186,.38)', null, 1, false);
    }

    function paintSnow(c, hill, snow) {
      const { row, cx } = hill;
      const rnd = seeded(hill.place.id + 'snow');
      if (snow > 0.12) {
        c.fillStyle = `rgba(249,251,254,${0.3 + 0.64 * snow})`;
        c.fillRect(cx - half * 1.7, hill.top - 2, half * 3.4, hill.floor - hill.top);
      }
      for (let i = 0; i < 16; i++) {
        const [x, y] = spot(hill, rnd() * 1.7 - 0.85, 0.05 + rnd() * 1.1);
        const s = row.size * (0.1 + rnd() * 0.12) * (0.4 + snow);
        blob(c, x, y, s * 2.1, s * 0.5, `rgba(255,255,255,${0.35 + snow * 0.6})`);
        if (snow > 0.3) line(c, [[x - s * 1.9, y + s * 0.34], [x, y + s * 0.62], [x + s * 1.9, y + s * 0.3]], 'rgba(112,150,190,.5)', Math.max(0.8, unit * 0.9));
      }
    }

    function paintBare(c, hill, soil, season) {
      const rnd = seeded(hill.place.id + 'bare');
      const n = Math.min(9, Math.ceil((64 - soil) / 3.2));
      const dust = mix(BARE[season], '#f3dcb4', 0.25);
      for (let i = 0; i < n; i++) {
        const [x, y] = spot(hill, rnd() * 1.3 - 0.65, 0.18 + rnd() * 0.75);
        const s = hill.row.size * (0.1 + rnd() * 0.1);
        const edge = (grow) => Array.from({ length: 10 }, (_, j) => { const a = (j / 9) * TAU; const r = grow * (0.72 + 0.4 * Math.abs(Math.sin(j * 2.1 + i * 1.7))); return [x + Math.cos(a) * s * 2.1 * r, y + Math.sin(a) * s * 0.6 * r]; });
        shape(c, edge(1.25), alpha(dust, 0.45));
        shape(c, edge(0.9), dust);
        for (let j = 0; j < 4; j++) {
          const a = rnd() * TAU;
          line(c, [[x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.07], [x + Math.cos(a + 0.3) * s * 0.8, y + Math.sin(a + 0.3) * s * 0.24], [x + Math.cos(a) * s * 1.5, y + Math.sin(a) * s * 0.42]], alpha('#7a4a26', 0.75), Math.max(0.8, unit * 0.7), false);
        }
      }
    }

    function paintWater(c, hill, winter) {
      const { place, row, cx } = hill;
      const [deep, light, edge] = winter ? ['#c3d9e6', '#eef6fa', '#7c9db6'] : ['#2b8ccb', '#8ad0ea', '#175a8c'];
      const lw = Math.max(1, unit * 1.2);
      const S = row.size;
      hill.wet = new Path2D();
      if (place.id === 'nuur') {
        const [x, y] = [cx + cw * 0.06, row.y + S * 0.36];
        blob(c, x, y, cw * 0.41, S * 0.24, light, edge, lw);
        hill.wet.ellipse(x, y, cw * 0.43, S * 0.28, 0, 0, TAU);
        blob(c, x, y + S * 0.02, cw * 0.36, S * 0.18, deep);
        for (const [dx, dy, l] of [[-0.24, -0.06, 0.1], [0.12, -0.09, 0.12], [-0.05, 0.05, 0.14], [0.2, 0.06, 0.09], [-0.27, 0.07, 0.08]]) {
          const [a, b] = [x + dx * cw, y + dy * S];
          line(c, [[a - l * cw * 0.5, b], [a - l * cw * 0.2, b - S * 0.03], [a + l * cw * 0.1, b], [a + l * cw * 0.5, b - S * 0.02]], winter ? '#8fb0c6' : '#dff3fb', lw);
        }
      }
      const stream = (mid) => { // [across, down, half width], in columns and rows
        const bank = (side) => mid.map(([u, d, wide]) => [cx + (u + wide * side) * cw, row.y + d * S]);
        curve(hill.wet, bank(-1));
        const right = bank(1).reverse();
        hill.wet.lineTo(...right[0]);
        curve(hill.wet, right, false);
        hill.wet.closePath();
        c.fillStyle = deep; c.fill(hill.wet); c.strokeStyle = edge; c.lineWidth = lw; c.stroke(hill.wet);
        for (const shift of [-0.4, 0.35]) line(c, mid.slice(1).map(([u, d, wide]) => [cx + (u + wide * shift) * cw, row.y + d * S]), light, lw * 0.9);
      };
      if (place.id === 'gol') stream([[0.02, 0.04, 0.012], [0.1, 0.2, 0.03], [0.02, 0.36, 0.045], [0.14, 0.55, 0.06], [0.3, 0.76, 0.075], [0.2, 1.02, 0.095], [0.24, 1.5, 0.12]]);
      if (place.id === 'tsast') stream([[0.06, -0.3, 0.004], [0.1, -0.12, 0.007], [0.05, 0.06, 0.01], [0.16, 0.3, 0.014], [0.2, 0.56, 0.02], [0.12, 0.8, 0.026], [0.16, 1.2, 0.034]]);
      const pool = { tolgod: [0.42, 0.5, 0.1], els: [-0.42, 0.52, 0.11], mod: [-0.55, 0.6, 0.08], tal: [-0.3, 0.6, 0.09] }[place.id];
      if (pool) {
        const [x, y] = [cx + pool[0] * half, row.y + pool[1] * S];
        blob(c, x, y, pool[2] * cw, S * 0.065, deep, edge, lw);
        hill.wet.ellipse(x, y, pool[2] * cw * 1.1, S * 0.1, 0, 0, TAU);
        line(c, [[x - pool[2] * cw * 0.5, y], [x, y - S * 0.02], [x + pool[2] * cw * 0.5, y]], light, lw);
      }
    }

    function paintGrass(c, hill, { fullness, soil, snow, body }) {
      const { place, row } = hill;
      const { season } = view;
      const rnd = seeded(place.id + 'grass');
      const k = hill.scale * unit;
      const many = Math.round(clamp((cw * row.size) / 130, 60, 190) * (place.zone === 'gobi' ? 0.55 : 1));
      const count = many * (0.08 + 0.92 * fullness) * (1 - snow * 0.85);
      const dark = season === 'winter' ? '#8d7a4c' : mix(body, season === 'autumn' ? '#8a5410' : '#0f5f3d', 0.42);
      const lit = mix(body, '#fff3b8', 0.42);
      for (let i = 0; i < many; i++) {
        const [u, d, r] = [rnd() * 1.8 - 0.9, 0.07 + rnd() * 1.15, rnd()];
        if (i > count) continue;
        const [x, y] = ground(hill, u, d);
        if (probe.isPointInPath(hill.wet, x, y)) continue;
        if (place.id === 'hyalgana' && r < 0.62) Art.plume(c, x, y, k * (8 + r * 9), season === 'summer' ? '#6f8f35' : '#a5803a', season === 'summer' ? '#f4f7dc' : '#fffaf0');
        else Art.tuft(c, x, y, k * (4 + r * 4), r > 0.72 ? lit : dark, Math.max(0.8, k * 0.95));
      }
      // Flowers only grow on healthy soil
      if ((season === 'summer' || season === 'spring') && soil > 70 && view.weather !== 'drought') {
        const colors = season === 'spring' ? ['#8d79c9', '#f0e59a'] : ['#ffffff', '#ffffff', '#f7cf45', '#9a8be0'];
        for (let i = 0; i < Math.min(26, (soil - 68) * 1.5); i++) {
          const [x, y] = ground(hill, rnd() * 1.6 - 0.8, 0.14 + rnd() * 0.95);
          const color = colors[Math.floor(rnd() * colors.length)];
          if (!probe.isPointInPath(hill.wet, x, y)) Art.flower(c, x, y, Math.max(1, k * 1.25), color);
        }
      }
    }

    function paintThings(c, hill, { snow }) {
      const { place, row } = hill;
      const { season } = view;
      const rnd = seeded(place.id + 'things');
      const S = row.size;
      const k = hill.scale * unit;
      const by = (a, b) => a[1] - b[1];
      const cap = (x, y, r) => snow > 0.25 && blob(c, x, y, r, r * 0.4, '#ffffff');
      const things = {
        mod() {
          const spots = [];
          for (let i = 0; i < 19; i++) spots.push([-0.82 + i * 0.09 + rnd() * 0.05, 0.02 + rnd() * 0.1, 0.36 + rnd() * 0.16]);
          for (const [u, d, z] of [[-0.62, 0.32, 0.42], [-0.72, 0.5, 0.44], [0.6, 0.34, 0.42], [0.7, 0.52, 0.46], [0.5, 0.24, 0.36]]) spots.push([u, d, z]);
          spots.map(([u, d, z]) => [...spot(hill, u, d), z]).sort(by).forEach(([x, y, z], i) => { Art.larch(c, x, y, S * z, season, i % 2); cap(x, y - S * z * 0.62, S * 0.05); });
        },
        uvur() {
          for (const [u, z] of [[0.5, 0.3], [0.58, 0.36], [0.67, 0.28]]) { const [x, y] = spot(hill, u, 0.06); Art.larch(c, x, y, S * z, season, 0); }
          // a stone fold for the winter camp
          const [x, y] = above(hill, -0.52, -0.52);
          for (let i = 0; i < 7; i++) { const a = Math.PI * (0.95 + (i / 6) * 1.1); Art.rock(c, x + Math.cos(a) * k * 15, y + Math.sin(a) * k * 6, k * 6.4, k * 5.4, '#b9ac98'); cap(x + Math.cos(a) * k * 15, y + Math.sin(a) * k * 6 - k * 5, k * 2.6); }
        },
        had() {
          for (const [u, wide, tall, color] of [[0.2, 0.12, 0.24, '#a58f80'], [0.66, 0.17, 0.36, '#9b8577'], [0.42, 0.2, 0.46, '#b59c8a'], [0.56, 0.12, 0.2, '#ab9484'], [0.06, 0.08, 0.13, '#a08b7c']]) {
            const [x, y] = spot(hill, u, 0.12);
            Art.rock(c, x, y, cw * wide, S * tall, color);
            cap(x - cw * wide * 0.05, y - S * tall * 0.93, cw * wide * 0.28);
          }
        },
        tolgod() { const [x, y] = spot(hill, 0.44, 0.03); ovoo(c, x, y, k * 15); },
        gol() {
          for (const [u, d, z] of [[-0.1, 0.12, 1], [0.24, 0.2, 1.1], [-0.12, 0.4, 1.2], [0.42, 0.5, 1.3], [0.58, 0.72, 1.4]]) {
            const [x, y] = [hill.cx + u * half, row.y + d * S];
            const green = { summer: '#2f8a55', autumn: '#d99a26', winter: '#9a8b78', spring: '#8fae55' }[season];
            blob(c, x - k * 3 * z, y - k * 3 * z, k * 4.4 * z, k * 3.8 * z, green, alpha(INK, 0.5), 0.9);
            blob(c, x + k * 3 * z, y - k * 3.6 * z, k * 4.6 * z, k * 4.2 * z, mix(green, '#ffffff', 0.12), alpha(INK, 0.5), 0.9);
          }
        },
        hyalgana() {
          // a deer stone, older than any herder's memory
          const [x, y] = above(hill, 0.48, -0.4);
          shape(c, [[x - k * 3.4, y], [x - k * 3, y - k * 17], [x + k * 2.6, y - k * 19.5], [x + k * 3.4, y]], '#b7aea2', INK, Math.max(0.9, k), false);
          shape(c, [[x + k * 1, y], [x + k * 0.8, y - k * 18.6], [x + k * 2.6, y - k * 19.5], [x + k * 3.4, y]], 'rgba(20,34,60,.25)', null, 1, false);
          for (const d of [5, 8.5, 12]) line(c, [[x - k * 2.2, y - k * d], [x - k * 0.6, y - k * (d + 1.6)], [x + k * 1.6, y - k * (d + 0.4)]], '#8c4b35', Math.max(0.8, k * 0.8));
        },
        zag() {
          for (const [u, d, z] of [[-0.72, 0.24, 1.1], [-0.5, 0.05, 0.8], [0.44, 0.06, 0.9], [0.66, 0.3, 1.2], [0.56, 0.72, 1.3], [-0.62, 0.7, 1.3], [0.04, 0.02, 0.7]]) saxaul(c, ...spot(hill, u, d), k * 13 * z, season);
        },
        shar() {
          const [x, y] = above(hill, 0.56, -0.62);
          for (let i = 0; i < 6; i++) Art.rock(c, x - k * 8 + i * k * 3.2, y + (i % 2) * k * 1.4, k * 4.4, k * 4, '#b5a28a');
          line(c, [[x - k * 7, y - k * 2], [x - k * 7, y - k * 13]], '#6d4a2c', k * 1.4, false);
          line(c, [[x + k * 7, y - k * 2], [x + k * 7, y - k * 13]], '#6d4a2c', k * 1.4, false);
          line(c, [[x - k * 9, y - k * 12.6], [x + k * 9, y - k * 12.6]], '#6d4a2c', k * 1.6, false);
          line(c, [[x, y - k * 12.6], [x, y - k * 6]], '#3b2d22', Math.max(0.8, k * 0.7), false);
          shape(c, [[x - k * 2, y - k * 6], [x + k * 2, y - k * 6], [x + k * 1.5, y - k * 2.6], [x - k * 1.5, y - k * 2.6]], '#8a5a34', INK, 0.8, false);
          for (let i = 0; i < 9; i++) { const [a, b] = spot(hill, rnd() * 1.4 - 0.7, 0.2 + rnd() * 0.8); blob(c, a, b, k * 1.5, k * 0.9, '#a7815a'); }
        },
        els() {
          for (const [from, top, to] of [[[-0.34, 0.3], [-0.24, 0.02], [-0.14, -0.34]], [[0.44, 0.36], [0.54, 0.04], [0.62, -0.38]]]) {
            c.save(); c.clip(hill.path);
            shape(c, [above(hill, ...from), above(hill, from[0] + 0.12, from[1] - 0.18), above(hill, from[0] + 0.34, -0.1), above(hill, to[0] + 0.3, to[1] - 0.3), above(hill, ...to), above(hill, ...top)], alpha('#8a4f1e', 0.3));
            line(c, [above(hill, ...from), above(hill, ...top), above(hill, ...to)], alpha(INK, 0.6), Math.max(0.9, k));
            c.restore();
          }
          for (const u of [-0.5, -0.46, -0.36, -0.33]) { const [x, y] = above(hill, u, -0.47); line(c, [[x, y], [x + k, y - k * 7]], '#5f8a44', Math.max(0.9, k)); }
        },
      };
      things[place.id]?.();
    }

    function ovoo(c, x, y, s) {
      for (const a of [-0.34, 0, 0.32]) line(c, [[x, y - s * 0.5], [x + a * s, y - s * 1.35]], '#7a5533', Math.max(0.9, s * 0.07), false);
      for (const [dx, dy, r] of [[-0.42, 0, 0.2], [-0.12, 0.03, 0.22], [0.2, 0.02, 0.22], [0.46, 0, 0.17], [-0.27, -0.24, 0.19], [0.03, -0.26, 0.2], [0.3, -0.22, 0.17], [-0.1, -0.46, 0.17], [0.14, -0.46, 0.15], [0.02, -0.64, 0.12]]) blob(c, x + dx * s, y + dy * s, r * s, r * s * 0.8, '#b5aa9a', INK, 0.9);
      for (const [dx, dy, l] of [[-0.3, -1.22, 0.5], [0.02, -1.26, 0.62], [0.3, -1.16, 0.44]]) line(c, [[x + dx * s, y + dy * s], [x + (dx + l * 0.5) * s, y + (dy + 0.12) * s], [x + (dx + l) * s, y + (dy + 0.02) * s]], '#1d6fc0', s * 0.13);
    }
    function saxaul(c, x, y, s, season) {
      const wood = '#6b4c35';
      line(c, [[x, y], [x - s * 0.08, y - s * 0.4], [x - s * 0.42, y - s * 0.8]], wood, Math.max(1.1, s * 0.12));
      line(c, [[x - s * 0.04, y - s * 0.3], [x + s * 0.2, y - s * 0.55], [x + s * 0.4, y - s * 0.86]], wood, Math.max(1, s * 0.1));
      line(c, [[x - s * 0.05, y - s * 0.4], [x + s * 0.02, y - s * 0.95]], wood, Math.max(0.9, s * 0.08));
      const leaf = { summer: '#7d9850', autumn: '#c78f3b', winter: '#a08a6c', spring: '#94a45a' }[season];
      for (const [dx, dy] of [[-0.44, -0.86], [-0.24, -0.92], [0.02, -1.06], [0.24, -0.9], [0.44, -0.92], [-0.08, -0.78], [0.14, -0.72]]) for (const j of [-0.12, 0, 0.12]) line(c, [[x + dx * s, y + dy * s], [x + (dx + j) * s, y + (dy - 0.2) * s]], leaf, Math.max(0.9, s * 0.07), false);
    }

    /** The ring a ger leaves in the grass. It fades as the land rests. */
    function paintOldCamp(c, hill) {
      const last = (view.trail || []).lastIndexOf(hill.place.id);
      if (last < 0) return;
      const age = view.trail.length - 1 - last;
      if (age > 4) return;
      ring(c, hill.camp, hill.scale * unit * 15, 0.75 - age * 0.15);
    }
    function ring(c, [x, y], r, a) {
      blob(c, x, y, r, r * 0.3, `rgba(214,184,140,${a * 0.75})`, `rgba(110,74,44,${a})`, Math.max(1, unit * 1.2));
      blob(c, x, y, r * 0.2, r * 0.07, `rgba(70,48,36,${a})`);
    }

    function repaint(fade) {
      if (!view) return;
      const next = fade ? 1 - front : front;
      const el = lands[next];
      const c = el.getContext('2d');
      c.clearRect(0, 0, w, h);
      paintSky(c);
      drawn.forEach((hill) => paintHill(c, hill));
      if (!fade) return;
      const old = lands[front];
      front = next;
      el.style.zIndex = 1;
      old.style.zIndex = 0;
      el.classList.remove('fade');
      el.style.opacity = 0;
      void el.offsetWidth; // start the fade from here
      el.classList.add('fade');
      el.style.opacity = 1;
    }

    // ---------- the living layer ----------
    function setFlock(herd, young = 0) {
      const rnd = seeded('flock');
      const list = [];
      for (const kind of Object.keys(DRAWN)) {
        const n = herd[kind] > 0 ? Math.min(kind === 'sheep' ? 20 : 7, Math.max(1, Math.round(herd[kind] / DRAWN[kind]))) : 0;
        for (let i = 0; i < n; i++) list.push({ kind, small: false });
      }
      for (let i = 0; i < Math.min(9, young); i++) list.push({ kind: i % 4 === 3 ? 'goat' : 'sheep', small: true });
      flock = list.map((a, i) => {
        const angle = rnd() * TAU;
        const far = Math.sqrt(rnd());
        const [x, y, wide, deep] = SPOT[a.kind];
        return { ...a, i, coat: Math.floor(rnd() * 4), dx: x + Math.cos(angle) * far * wide, dy: y + Math.sin(angle) * far * deep, flip: rnd() < 0.5, beat: rnd() * TAU, wait: 0.05 + (i / list.length) * 0.3 + rnd() * 0.04 };
      });
    }
    const spread = (hill) => [cw * 0.4, hill.row.size * 0.13];
    const sizeOf = (a, scale) => unit * scale * (a.small ? 6.4 : 10);

    function drawBeing(c, { kind, coat, small }, x, y, scale, pose) {
      Art.animal(c, kind, x, y, sizeOf({ small }, scale), { coat, ...pose });
    }

    function drawCamp(c, t) {
      const hill = hills[camp];
      const [x, y] = hill.camp;
      const [rx, ry] = spread(hill);
      const storm = fall === 'storm' || fall === 'blizzard';
      const beings = flock.map((a) => {
        const drift = Math.sin(t * 0.16 + a.beat);
        const walking = Math.abs(Math.cos(t * 0.16 + a.beat)) > 0.72 && !storm;
        return { a, x: x + a.dx * rx + drift * unit * 6, y: y + a.dy * ry + unit * 2, walking, flip: storm ? a.dx > 0 : walking ? Math.cos(t * 0.16 + a.beat) < 0 : a.flip };
      });
      beings.push({ ger: true, x, y });
      beings.sort((p, q) => p.y - q.y).forEach((b) => {
        if (b.ger) {
          if (raised < 1) { c.save(); c.translate(x, y); c.scale(1, ease(raised)); c.translate(-x, -y); }
          Art.ger(c, x, y, unit * hill.scale * 30, { smoke: raised < 1 ? null : { lean: storm ? 1 : 0.28, phase: (t * 0.35) % 1 } });
          if (raised < 1) c.restore();
        } else {
          drawBeing(c, b.a, b.x, b.y, hill.scale, { graze: !b.walking && !storm, flip: b.flip, step: b.walking ? Math.sin(t * 7 + b.a.beat) * 0.09 : 0 });
        }
      });
    }

    function drawTrip(c, t) {
      const [from, to] = [hills[trip.from], hills[trip.to]];
      const p = trip.p;
      const [ax, ay] = from.camp;
      const [bx, by] = to.camp;
      ring(c, from.camp, from.scale * unit * 15, 0.7);
      const flip = bx < ax || (bx === ax && trip.to < trip.from);
      const lift = Math.min(h * 0.06, Math.hypot(bx - ax, by - ay) * 0.16);
      const at = (q, off, fromOff) => {
        const e = ease(q);
        const bend = Math.sin(e * Math.PI);
        const gather = 1 - 0.62 * bend;
        return [ax + (bx - ax) * e + (fromOff[0] * (1 - e) + off[0] * e) * gather, ay + (by - ay) * e - bend * lift + (fromOff[1] * (1 - e) + off[1] * e) * gather];
      };
      const span = 0.62;
      const scale = from.scale + (to.scale - from.scale) * p;
      const [rx0, ry0] = spread(from);
      const [rx1, ry1] = spread(to);
      const beings = flock.map((a) => {
        const q = clamp((p - a.wait) / span, 0, 1);
        const [x, y] = at(q, [a.dx * rx1, a.dy * ry1 + unit * 2], [a.dx * rx0, a.dy * ry0 + unit * 2]);
        return { x, y, q, draw: (s) => drawBeing(c, a, x, y - s.hop, scale, { flip, graze: q === 0 || q === 1, step: s.step }), beat: a.beat };
      });
      [0, 1, 2].forEach((i) => {
        const q = clamp((p - i * 0.045) / span, 0, 1);
        const [x, y] = at(q, [flip ? i * unit * 17 : -i * unit * 17, unit * 7], [flip ? i * unit * 17 : -i * unit * 17, unit * 7]);
        beings.push({ x, y: y + unit, q, beat: i, draw: (s) => (i === 0 ? Art.rider : Art.packCamel)(c, x, y - s.hop, unit * scale * 12, { flip, step: s.step }) });
      });
      beings.sort((a, b) => a.y - b.y).forEach((b) => {
        const going = b.q > 0 && b.q < 1;
        b.draw({ hop: going ? Math.abs(Math.sin(t * 9 + b.beat)) * unit * 0.9 : 0, step: going ? Math.sin(t * 9 + b.beat) * 0.13 : 0 });
      });
    }

    /** The long caravan that crosses the title page. */
    function drawWalk(c, t) {
      const size = Math.min(unit * 1.25, w / 330);
      const line0 = [];
      line0.push(['rider'], ['pack'], ['pack'], ['pack']);
      for (const [kind, n] of [['horse', 4], ['cow', 3], ['camel', 2], ['sheep', 13], ['goat', 4]]) for (let i = 0; i < n; i++) line0.push([kind, i]);
      const gaps = { rider: 22, pack: 22, horse: 17, cow: 17, camel: 19, sheep: 7.4, goat: 8 };
      const length = line0.reduce((sum, [kind]) => sum + gaps[kind], 0) * size;
      const loop = w + length + 60 * size;
      let x = ((t * 15 * size + w * 0.74) % loop);
      const rnd = seeded('walk');
      line0.forEach(([kind, i]) => {
        const lane = (kind === 'sheep' || kind === 'goat' ? (rnd() - 0.5) * 12 : (rnd() - 0.5) * 3) * size;
        const beat = rnd() * TAU;
        if (x > -30 * size && x < w + 30 * size) {
          const y = walk + Math.sin(x / (w * 0.21)) * 4 * size + lane;
          const step = still.matches ? 0.06 : Math.sin(t * 7 + beat) * 0.12;
          if (kind === 'rider') Art.rider(c, x, y, size * 15, { step });
          else if (kind === 'pack') Art.packCamel(c, x, y, size * 15, { step, coat: 0 });
          else Art.animal(c, kind, x, y, size * 11.5, { step, coat: i });
        }
        x -= gaps[kind] * size;
      });
    }

    function drawChoice(c, t) {
      const hill = hills[picked];
      const [x, y] = hill.camp;
      c.save();
      c.lineJoin = 'round';
      const [lo, hi] = [hill.cx - cw * 0.36, hill.cx + cw * 0.36];
      const top = hill.line.filter(([px]) => px > lo && px < hi);
      line(c, top, '#ffffff', unit * 5);
      line(c, top, '#c7371d', unit * 2.4);
      if (picked !== camp && camp) {
        const [ax, ay] = hills[camp].camp;
        const lift = Math.min(h * 0.06, Math.hypot(x - ax, y - ay) * 0.16);
        for (const [color, wide] of [['rgba(255,255,255,.9)', 5], ['#c7371d', 2.4]]) {
          c.beginPath();
          c.moveTo(ax, ay);
          c.quadraticCurveTo((ax + x) / 2, (ay + y) / 2 - lift * 2, x, y);
          c.setLineDash([unit * 7, unit * 6]);
          c.lineDashOffset = still.matches ? 0 : -t * 14 * unit;
          c.strokeStyle = color; c.lineWidth = unit * wide; c.lineCap = 'round'; c.stroke();
        }
        c.setLineDash([]);
        c.globalAlpha = 0.78;
        Art.ger(c, x, y, unit * hill.scale * 28);
      }
      c.restore();
    }

    function drawSky(c, t) {
      const top = h * sky;
      const s = Math.min(top * 0.17, w * 0.04);
      const tint = { storm: ['#e2d2ae', 'rgba(110,86,52,.55)'], blizzard: ['#dfe7ef', 'rgba(80,104,134,.5)'], rain: ['#d5e0e8', 'rgba(52,84,112,.6)'] }[fall] || ['#ffffff', 'rgba(28,80,130,.55)'];
      for (const [x0, y, k, v] of walk ? [[0.1, 0.16, 0.9, 3], [0.88, 0.12, 0.8, 2], [0.66, 0.9, 0.5, 4]] : [[0.62, 0.34, 1.1, 3], [0.93, 0.66, 0.8, 2], [0.05, 0.3, 0.75, 4]]) {
        const span = w + s * 6;
        const x = ((((x0 * w + t * v * unit + s * 3) % span) + span) % span) - s * 3;
        Art.cloud(c, x, top * y, s * k * (walk ? 0.62 : 1), ...tint);
      }
    }

    function drawFall(c, t) {
      const rnd = seeded('fall');
      const wash = { storm: 'rgba(190,150,92,.2)', rain: 'rgba(40,86,120,.1)', blizzard: 'rgba(236,242,248,.26)' }[fall];
      if (wash) { c.fillStyle = wash; c.fillRect(0, 0, w, h); }
      const area = Math.sqrt((w * h) / 200000);
      if (fall === 'rain') {
        c.strokeStyle = 'rgba(214,236,248,.85)'; c.lineWidth = Math.max(1, unit * 1.1); c.beginPath();
        for (let i = 0; i < 90 * area; i++) { const v = 0.8 + rnd() * 0.5; const y = (rnd() * h + t * 520 * v) % (h + 20); const x = (rnd() * w * 1.2 - (y / h) * 30 + w) % (w * 1.1); c.moveTo(x, y); c.lineTo(x - 3 * unit, y + 12 * unit); }
        c.stroke();
      } else if (fall === 'snow' || fall === 'blizzard') {
        const hard = fall === 'blizzard';
        c.fillStyle = '#ffffff';
        for (let i = 0; i < (hard ? 230 : 80) * area; i++) {
          const v = 0.6 + rnd() * 0.8;
          const y = (rnd() * h + t * (hard ? 120 : 38) * v) % (h + 8);
          const x = (((rnd() * w + Math.sin(t + i) * 8 + t * (hard ? 150 : 8) * v) % w) + w) % w;
          c.beginPath(); c.arc(x, y, unit * (0.9 + rnd() * 1.3), 0, TAU); c.fill();
        }
      } else if (fall === 'storm') {
        c.lineCap = 'round';
        for (let i = 0; i < 46 * area; i++) {
          const v = 0.7 + rnd() * 0.8;
          const len = unit * (24 + rnd() * 46);
          const x = ((rnd() * (w + 200) + t * 330 * v) % (w + 200)) - 100;
          const y = rnd() * h + Math.sin(t * 2 + i) * 4;
          c.strokeStyle = `rgba(${rnd() < 0.5 ? '255,246,222' : '142,104,58'},${0.3 + rnd() * 0.4})`;
          c.lineWidth = unit * (0.8 + rnd());
          c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len * 0.5, y - 5 * unit, x + len, y); c.stroke();
        }
      }
    }

    function draw(now) {
      const t = now / 1000;
      const c = life.getContext('2d');
      c.clearRect(0, 0, w, h);
      if (!view) return;
      drawSky(c, t);
      if (walk) drawWalk(c, t);
      else {
        if (picked && !trip) drawChoice(c, t);
        if (trip) drawTrip(c, t); else if (camp) drawCamp(c, t);
      }
      if (fall) drawFall(c, t);
    }

    // ---------- time ----------
    let last = 0;
    function tick(now) {
      root.requestAnimationFrame(tick);
      if (document.hidden || now - last < 30) return; // about 30 frames a second is enough, and kinder to batteries
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (trip) {
        trip.p = Math.min(1, trip.p + dt / trip.seconds);
        if (trip.p >= 1) {
          const { to, done } = trip;
          trip = null;
          camp = to;
          raised = 0;
          done();
        }
      } else if (raised < 1) raised = Math.min(1, raised + dt * 2.4);
      draw(now);
    }
    const refresh = () => still.matches && draw(3000);
    if (still.matches) refresh(); else root.requestAnimationFrame(tick);

    new ResizeObserver(() => { measure(); repaint(false); draw(last || 3000); onLayout(); }).observe(stage);
    stage.addEventListener('click', (e) => {
      if (e.target.closest('button') || walk || trip) return;
      const box = stage.getBoundingClientRect();
      const [x, y] = [e.clientX - box.left, e.clientY - box.top];
      for (let i = drawn.length - 1; i >= 0; i--) if (probe.isPointInPath(drawn[i].path, x, y)) return onPick(drawn[i].place.id);
    });

    measure();
    return {
      /** view: { season, weather or null, land, trail } */
      paint(next, fade = true) { view = next; repaint(fade && !still.matches); refresh(); },
      setSky(share) { if (share !== sky) { sky = share; measure(); onLayout(); } },
      setFlock(herd, young) { setFlock(herd, young); refresh(); },
      setCamp(id) { camp = id; raised = 1; refresh(); },
      setWalk(y) { walk = y; refresh(); },
      setFall(kind) { fall = kind; refresh(); },
      select(id) { picked = id; refresh(); },
      travel(to, seconds) {
        picked = null;
        if (still.matches) { camp = to; refresh(); return Promise.resolve(); }
        if (to === camp) return new Promise((done) => setTimeout(done, 500));
        return new Promise((done) => { trip = { from: camp, to, p: 0, seconds, done }; });
      },
      labels: () => Object.fromEntries(PLACES.map((p) => [p.id, hills[p.id].label])),
    };
  };
})(typeof self !== 'undefined' ? self : this);
