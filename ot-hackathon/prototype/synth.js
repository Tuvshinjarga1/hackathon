// Draws made-up shotcrete walls with cracks whose position is known, so the detector can
// be measured. These are test pictures, not photos of any mine.
globalThis.makeSynth = () => {
  'use strict';
  const { random, image, blur } = globalThis.Vision;

  /** Smooth random hills: a coarse random grid, interpolated. */
  function hills(w, h, cell, rnd) {
    const gw = Math.ceil(w / cell) + 3;
    const gh = Math.ceil(h / cell) + 3;
    const grid = Float32Array.from({ length: gw * gh }, () => rnd() * 2 - 1);
    const out = new Float32Array(w * h);
    const ease = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < h; y++) {
      const gy = y / cell;
      const j = gy | 0;
      const ty = ease(gy - j);
      for (let x = 0; x < w; x++) {
        const gx = x / cell;
        const i = gx | 0;
        const tx = ease(gx - i);
        const k = j * gw + i;
        out[y * w + x] = (grid[k] * (1 - tx) + grid[k + 1] * tx) * (1 - ty) + (grid[k + gw] * (1 - tx) + grid[k + gw + 1] * tx) * ty;
      }
    }
    return out;
  }

  /** A wandering line, sometimes with a branch. Points are [x, y, width in pixels]. */
  function crack(rnd, w, h, { length, width }) {
    const walk = (x, y, a, length, width) => {
      const points = [];
      let bend = 0;
      for (let done = 0; done < length; done += 5) {
        const taper = Math.min(1, done / 40, (length - done) / 40) * 0.6 + 0.4;
        points.push([x, y, width * taper * (0.6 + 0.8 * rnd())]);
        bend = bend * 0.8 + (rnd() - 0.5) * 0.32;
        a += bend * 0.5 + (rnd() - 0.5) * 0.25;
        x += 5 * Math.cos(a);
        y += 5 * Math.sin(a);
      }
      return points;
    };
    const a = rnd() * Math.PI * 2;
    const x = w * (0.25 + 0.5 * rnd()) - (Math.cos(a) * length) / 2;
    const y = h * (0.25 + 0.5 * rnd()) - (Math.sin(a) * length) / 2;
    const main = walk(x, y, a, length, width);
    const paths = [main];
    if (length > 260 && rnd() < 0.6) {
      const [bx, by] = main[(main.length * (0.3 + 0.4 * rnd())) | 0];
      paths.push(walk(bx, by, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + 0.5 * rnd()), length * 0.4, width * 0.7));
    }
    return paths;
  }

  /** The same crack, `more` pixels wider. Its thin ends open less. */
  const widen = (paths, more) => paths.map((path) => path.map(([x, y, width]) => [x, y, width + more * Math.min(1, width / 1.5)]));

  /** Share of light each pixel loses to the cracks, 0..1. */
  function paint(cracks, w, h, depth) {
    const dark = new Float32Array(w * h);
    for (const path of cracks.flat()) {
      for (let i = 1; i < path.length; i++) {
        const [x0, y0, w0] = path[i - 1];
        const [x1, y1] = path[i];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const reach = w0 / 2 + 1.5;
        for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - reach)); y <= Math.min(h - 1, Math.max(y0, y1) + reach); y++) {
          for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - reach)); x <= Math.min(w - 1, Math.max(x0, x1) + reach); x++) {
            const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
            const away = Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
            const cover = Math.max(0, Math.min(1, w0 / 2 + 0.5 - away)) * Math.min(1, w0);
            const i = y * w + x;
            if (cover * depth > dark[i]) dark[i] = cover * depth;
          }
        }
      }
    }
    return dark;
  }

  /** A wall that can be photographed several times. Everything is decided by the seed. */
  function wall(seed, { w = 1200, h = 900, oldCracks = 2 } = {}) {
    const rnd = random(seed);
    const W = Math.round(w * 1.3);
    const H = Math.round(h * 1.3);
    const height = new Float32Array(W * H);
    const tone = new Float32Array(W * H).fill(0.56 + 0.1 * rnd());
    for (const [cell, up, colour] of [[210, 18, 0.05], [70, 8, 0.03], [26, 4.4, 0.03], [11, 2.1, 0.035], [5, 0.8, 0.045], [2.5, 0.3, 0.03]]) {
      const a = hills(W, H, cell, rnd);
      const b = hills(W, H, cell, rnd);
      for (let i = 0; i < height.length; i++) {
        height[i] += a[i] * up;
        tone[i] += b[i] * colour;
      }
    }
    for (let k = 0; k < 900; k++) {
      // Pores: small dark holes, the usual false alarm for a crack detector.
      const cx = rnd() * W;
      const cy = rnd() * H;
      const r = 1 + 3.2 * rnd() ** 3;
      for (let y = Math.max(0, (cy - r - 1) | 0); y < Math.min(H, cy + r + 1); y++) {
        for (let x = Math.max(0, (cx - r - 1) | 0); x < Math.min(W, cx + r + 1); x++) {
          tone[y * W + x] *= 1 - 0.6 * Math.max(0, Math.min(1, r + 0.5 - Math.hypot(x - cx, y - cy)));
        }
      }
    }
    // Rock-bolt plates: a steel square with a domed centre and a nut. Cracks pass under them.
    const steel = new Uint8Array(W * H);
    const plates = [];
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 3; i++) plates.push([W * (0.2 + 0.3 * i) + rnd() * 60 - 30, H * (0.28 + 0.44 * j) + rnd() * 50 - 25, rnd() * 0.5 - 0.25]);
    }
    for (const [cx, cy, turn] of plates) {
      const base = height[(cy | 0) * W + (cx | 0)];
      for (let y = Math.max(0, (cy - 50) | 0); y < Math.min(H, cy + 50); y++) {
        for (let x = Math.max(0, (cx - 50) | 0); x < Math.min(W, cx + 50); x++) {
          const u = Math.abs((x - cx) * Math.cos(turn) + (y - cy) * Math.sin(turn));
          const v = Math.abs((y - cy) * Math.cos(turn) - (x - cx) * Math.sin(turn));
          const r = Math.hypot(x - cx, y - cy);
          const i = y * W + x;
          if (u < 34 && v < 34) {
            steel[i] = 1;
            height[i] = base + Math.min(6, (34 - Math.max(u, v)) * 1.5) + 7 * Math.max(0, 1 - (r / 20) ** 2) + (r < 7 ? 5 : 0);
            tone[i] = 0.62 + (tone[i] - 0.6) * 0.45;
          }
        }
      }
    }
    const old = Array.from({ length: oldCracks }, () => crack(rnd, W, H, { length: 220 + 380 * rnd(), width: 1.4 + 2.4 * rnd() }));
    return { w, h, W, H, height, tone, steel, old, rnd };
  }

  /**
   * One photo of the wall. `move` is how far the camera is from the first photo: 0 = the
   * same spot. The lamp is on the camera, so it moves too. `old` can redraw the old cracks wider.
   */
  function photo(scene, { fresh = [], move = 0, seed = 1, stains = 0, noise = 0.012, soft = 0.6, depth = 0.72, old = scene.old } = {}) {
    const { w, h, W, H, height, tone, steel } = scene;
    const rnd = random(seed);
    const swing = (a) => (rnd() * 2 - 1) * a * move;
    const lit = new Float32Array(W * H);
    const lx = W * (0.5 + swing(0.12));
    const ly = H * (0.45 + swing(0.12));
    const dark = paint([...old, ...fresh], W, H, depth);
    const wet = new Float32Array(W * H);
    for (let k = 0; k < stains; k++) {
      const cx = W * (0.2 + 0.6 * rnd());
      const cy = H * (0.2 + 0.4 * rnd());
      const rx = 30 + 70 * rnd();
      const ry = 90 + 200 * rnd();
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (d < 2.5) wet[y * W + x] = Math.max(wet[y * W + x], 0.3 * Math.min(1, 2.5 - d));
        }
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const gx = height[y * W + Math.min(W - 1, x + 1)] - height[y * W + Math.max(0, x - 1)];
        const gy = height[Math.min(H - 1, y + 1) * W + x] - height[Math.max(0, y - 1) * W + x];
        const dx = lx - x;
        const dy = ly - y;
        const dz = 1100;
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const nz = 1 / Math.sqrt(1 + (gx * gx + gy * gy) * 0.25);
        const shade = Math.max(0, ((-gx * 0.5 * dx - gy * 0.5 * dy + dz) / far) * nz);
        lit[i] = tone[i] * (0.2 + 0.95 * shade * (dz / far) ** 1.4) * (1 - wet[i]) * (steel[i] ? 1 : 1 - dark[i]);
      }
    }
    // The view: turned, shifted, tilted, and nearer parts of the wall move more.
    const turn = swing(0.07);
    const zoom = 1 + swing(0.07);
    const tx = swing(0.05) * w;
    const ty = swing(0.05) * h;
    const px = swing(0.09) / w;
    const py = swing(0.09) / h;
    const ex = swing(0.32);
    const ey = swing(0.32);
    const place = (x, y) => {
      const u = x - w / 2;
      const v = y - h / 2;
      const z = 1 + px * u + py * v;
      let X = ((u * Math.cos(turn) - v * Math.sin(turn)) * zoom) / z + tx + W / 2;
      let Y = ((u * Math.sin(turn) + v * Math.cos(turn)) * zoom) / z + ty + H / 2;
      const up = height[Math.min(H - 1, Math.max(0, Y | 0)) * W + Math.min(W - 1, Math.max(0, X | 0))];
      return [X + ex * up, Y + ey * up];
    };
    const out = image(w, h);
    const gain = 1 + swing(0.18);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let [X, Y] = place(x, y);
        X = Math.min(W - 2, Math.max(0, X));
        Y = Math.min(H - 2, Math.max(0, Y));
        const i = X | 0;
        const j = Y | 0;
        const fx = X - i;
        const fy = Y - j;
        const k = j * W + i;
        out.d[y * w + x] = gain * ((lit[k] * (1 - fx) + lit[k + 1] * fx) * (1 - fy) + (lit[k + W] * (1 - fx) + lit[k + W + 1] * fx) * fy);
      }
    }
    const picture = blur(out, soft);
    for (let i = 0; i < picture.d.length; i++) {
      const u = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
      picture.d[i] = Math.round(255 * Math.min(1, Math.max(0, picture.d[i] + u * noise * (0.5 + picture.d[i])))) / 255;
    }
    return { image: picture, place };
  }

  /** Compares the cracks that were found with the ones that were drawn (sizes in pixels). */
  function check(cracks, fresh, place) {
    const near = (x, y, paths, limit) => paths.some((path) => path.some(([u, v]) => (x - u) ** 2 + (y - v) ** 2 < limit * limit));
    const found = cracks.map((c) => ({ ...c, path: c.path.map(([x, y]) => place(x, y)) }));
    const on = (c, paths) => c.path.filter(([x, y]) => near(x, y, paths, 10)).length >= 0.5 * c.path.length;
    const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;
    return {
      /** Share of each new crack that was found. */
      hits: fresh.map(([main]) => main.filter(([x, y]) => near(x, y, found.map((c) => c.path), 9)).length / main.length),
      /** Lines that are not a new crack. */
      wrong: found.filter((c) => !on(c, fresh.flat())).length,
      sizes: fresh.map(([main]) => {
        const parts = found.filter((c) => on(c, [main]));
        return {
          length: 5 * (main.length - 1), foundLength: parts.reduce((sum, c) => sum + c.length, 0),
          width: middle(main.map((p) => p[2])), foundWidth: middle(parts.map((c) => c.width)),
        };
      }),
    };
  }

  return { wall, photo, crack, widen, check };
};
globalThis.Synth = globalThis.makeSynth();
