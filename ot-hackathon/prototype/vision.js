// Finds cracks that are in the "after" photo of a wall but not in the "before" photo.
// Plain JavaScript, no libraries, no network: it has to run on a laptop underground.
//
//   1. match corners between the two photos and fit a homography (RANSAC)
//   2. correct what is left, patch by patch: a tunnel wall is not flat
//   3. even out the light, then measure how much each pixel looks like a dark line
//   4. new = a dark line after, with no dark line near the same spot before
//   5. keep long thin shapes, measure length and width
//   6. measure every old crack in both photos: is it wider now?
//
// Images are { w, h, d } with d a Float32Array of brightness 0..1.
globalThis.makeVision = () => {
  'use strict';

  const image = (w, h) => ({ w, h, d: new Float32Array(w * h) });

  function fromRGBA(rgba, w, h) {
    const out = image(w, h);
    for (let i = 0, j = 0; i < out.d.length; i++, j += 4) {
      out.d[i] = (0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]) / 255;
    }
    return out;
  }

  // ---------- filters ----------

  /** Running mean over a (2r+1)-wide window along rows, result transposed. */
  function boxRows(src, w, h, r) {
    const out = new Float32Array(w * h);
    const n = 2 * r + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = src[row] * (r + 1);
      for (let x = 1; x <= r; x++) sum += src[row + Math.min(x, w - 1)];
      for (let x = 0; x < w; x++) {
        out[x * h + y] = sum / n;
        sum += src[row + Math.min(x + r + 1, w - 1)] - src[row + Math.max(x - r, 0)];
      }
    }
    return out;
  }
  const box = (d, w, h, r) => boxRows(boxRows(d, w, h, r), h, w, r);

  function convolveRows(src, w, h, kernel) {
    const out = new Float32Array(w * h);
    const r = (kernel.length - 1) / 2;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let sum = 0;
        if (x >= r && x < w - r) {
          for (let k = -r; k <= r; k++) sum += src[row + x + k] * kernel[k + r];
        } else {
          for (let k = -r; k <= r; k++) sum += src[row + Math.min(w - 1, Math.max(0, x + k))] * kernel[k + r];
        }
        out[x * h + y] = sum;
      }
    }
    return out;
  }
  function gaussian(sigma, order = 0) {
    const r = Math.ceil(3 * sigma);
    const k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
    const total = k.reduce((a, b) => a + b, 0);
    return k.map((v, i) => {
      const x = i - r;
      const g = v / total;
      if (order === 1) return (x / (sigma * sigma)) * g;
      if (order === 2) return ((x * x) / sigma ** 4 - 1 / (sigma * sigma)) * g;
      return g;
    });
  }
  const separable = (img, kx, ky) => convolveRows(convolveRows(img.d, img.w, img.h, kx), img.h, img.w, ky);
  const blur = (img, sigma) => ({ w: img.w, h: img.h, d: separable(img, gaussian(sigma), gaussian(sigma)) });

  /** Each pixel relative to its surroundings, so a moved lamp matters less. */
  function normalise(img, r) {
    const { w, h, d } = img;
    const mean = box(d, w, h, r);
    const square = box(d.map((v) => v * v), w, h, r);
    const out = image(w, h);
    for (let i = 0; i < d.length; i++) {
      out.d[i] = (d[i] - mean[i]) / (Math.sqrt(Math.max(0, square[i] - mean[i] * mean[i])) + 0.02);
    }
    return out;
  }

  function resize(img, w, h) {
    const scale = img.w / w;
    const src = scale > 1.2 ? blur(img, 0.45 * scale) : img;
    const out = image(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) out.d[y * w + x] = sample(src, (x + 0.5) * scale - 0.5, (y + 0.5) * (img.h / h) - 0.5);
    }
    return out;
  }

  function sample(img, x, y) {
    const { w, h, d } = img;
    x = Math.min(w - 1.001, Math.max(0, x));
    y = Math.min(h - 1.001, Math.max(0, y));
    const x0 = x | 0;
    const y0 = y | 0;
    const fx = x - x0;
    const fy = y - y0;
    const i = y0 * w + x0;
    return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + w] * (1 - fx) + d[i + w + 1] * fx) * fy;
  }

  // ---------- corners and descriptors ----------

  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PATCH = 15;
  const PAIRS = (() => {
    const rnd = random(11);
    const point = () => {
      for (;;) {
        const u = Math.sqrt(-2 * Math.log(1 - rnd()));
        const a = 2 * Math.PI * rnd();
        const x = u * Math.cos(a) * 6.5;
        const y = u * Math.sin(a) * 6.5;
        if (x * x + y * y < PATCH * PATCH) return [x, y];
      }
    };
    return Array.from({ length: 256 }, () => [...point(), ...point()]);
  })();

  function features(img, count) {
    const { w, h } = img;
    const smooth = blur(img, 1.2);
    const gx = image(w, h);
    const gy = image(w, h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        gx.d[i] = smooth.d[i + 1] - smooth.d[i - 1];
        gy.d[i] = smooth.d[i + w] - smooth.d[i - w];
      }
    }
    const product = (a, b) => blur({ w, h, d: a.d.map((v, i) => v * b.d[i]) }, 2).d;
    const xx = product(gx, gx);
    const yy = product(gy, gy);
    const xy = product(gx, gy);
    const score = xx.map((v, i) => v * yy[i] - xy[i] * xy[i] - 0.05 * (v + yy[i]) ** 2);

    // The best corners of every grid cell, so they cover the whole wall.
    const edge = 24;
    const cell = 40;
    const cells = new Map();
    for (let y = edge; y < h - edge; y++) {
      for (let x = edge; x < w - edge; x++) {
        const i = y * w + x;
        const s = score[i];
        if (s <= 0) continue;
        let peak = true;
        for (let dy = -2; dy <= 2 && peak; dy++) {
          for (let dx = -2; dx <= 2; dx++) if (score[i + dy * w + dx] > s) { peak = false; break; }
        }
        if (!peak) continue;
        const key = ((y / cell) | 0) * 1000 + ((x / cell) | 0);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push({ x, y, s });
      }
    }
    const perCell = Math.max(2, Math.ceil(count / cells.size));
    const points = [...cells.values()].flatMap((list) => list.sort((a, b) => b.s - a.s).slice(0, perCell));

    const soft = blur(img, 2);
    for (const p of points) {
      let mx = 0;
      let my = 0;
      for (let dy = -PATCH; dy <= PATCH; dy += 2) {
        for (let dx = -PATCH; dx <= PATCH; dx += 2) {
          if (dx * dx + dy * dy > PATCH * PATCH) continue;
          const v = soft.d[(p.y + dy) * w + p.x + dx];
          mx += dx * v;
          my += dy * v;
        }
      }
      const a = Math.atan2(my, mx);
      const c = Math.cos(a);
      const s = Math.sin(a);
      p.bits = new Int32Array(8);
      PAIRS.forEach(([x1, y1, x2, y2], k) => {
        const a1 = soft.d[Math.round(p.y + s * x1 + c * y1) * w + Math.round(p.x + c * x1 - s * y1)];
        const a2 = soft.d[Math.round(p.y + s * x2 + c * y2) * w + Math.round(p.x + c * x2 - s * y2)];
        if (a1 < a2) p.bits[k >> 5] |= 1 << (k & 31);
      });
    }
    return points;
  }

  function pyramidFeatures(img, count) {
    return [1, 0.77, 0.6].flatMap((scale) => {
      const level = scale === 1 ? img : resize(img, Math.round(img.w * scale), Math.round(img.h * scale));
      return features(level, count * scale * scale).map((p) => ({ x: p.x / scale, y: p.y / scale, bits: p.bits }));
    });
  }

  function ones(v) {
    v -= (v >>> 1) & 0x55555555;
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function match(a, b) {
    const nearest = (list, others) =>
      list.map((p) => {
        let best = 999;
        let second = 999;
        let at = -1;
        for (let j = 0; j < others.length; j++) {
          const q = others[j].bits;
          let n = 0;
          for (let k = 0; k < 8 && n < second; k++) n += ones(p.bits[k] ^ q[k]);
          if (n < best) { second = best; best = n; at = j; }
          else if (n < second) second = n;
        }
        return { at, good: best < 80 && best < 0.86 * second };
      });
    const ab = nearest(a, b);
    const ba = nearest(b, a);
    return ab.flatMap((m, i) => (m.good && ba[m.at].at === i ? [[a[i].x, a[i].y, b[m.at].x, b[m.at].y]] : []));
  }

  // ---------- homography ----------

  /** Gaussian elimination with pivoting; returns null when the system is singular. */
  function solve(m, n) {
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      if (Math.abs(m[p][c]) < 1e-12) return null;
      [m[c], m[p]] = [m[p], m[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = m[r][c] / m[c][c];
        for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
      }
    }
    return m.map((row, i) => row[n] / row[i]);
  }

  /** Least-squares homography a -> b for rows [ax, ay, bx, by], coordinates about 0..1. */
  function fit(rows) {
    const m = Array.from({ length: 8 }, () => new Float64Array(9));
    const add = (eq) => {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) m[i][j] += eq[i] * eq[j];
    };
    for (const [x, y, u, v] of rows) {
      add([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      add([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    const h = solve(m, 8);
    return h && [...h, 1];
  }
  const project = (h, x, y) => {
    const z = h[6] * x + h[7] * y + h[8];
    return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z];
  };

  function homography(matches, size, tolerance) {
    const rows = matches.map((m) => m.map((v) => v / size));
    const limit = (tolerance / size) ** 2;
    const inliers = (h) =>
      rows.filter(([x, y, u, v]) => {
        const [px, py] = project(h, x, y);
        return (px - u) ** 2 + (py - v) ** 2 < limit;
      });
    const rnd = random(5);
    let best = [];
    let rounds = 2500;
    for (let i = 0; i < rounds && rows.length >= 8; i++) {
      const pick = new Set();
      while (pick.size < 4) pick.add((rnd() * rows.length) | 0);
      const h = fit([...pick].map((k) => rows[k]));
      if (!h) continue;
      const found = inliers(h);
      if (found.length > best.length) {
        best = found;
        const share = found.length / rows.length;
        rounds = Math.min(2500, Math.max(200, Math.ceil(Math.log(1e-4) / Math.log(1 - share ** 4 + 1e-12))));
      }
    }
    if (best.length < 12) return { inliers: best.length, h: null };
    let h = fit(best);
    for (let i = 0; i < 4 && h; i++) {
      const again = inliers(h);
      if (again.length < 12) break;
      best = again;
      h = fit(best);
    }
    // A camera that moved a little cannot mirror the wall or change its size a lot.
    const corners = h && [[0, 0], [1, 0], [1, 0.7], [0, 0.7]].map(([x, y]) => project(h, x, y));
    const area = corners && corners.reduce((sum, [x, y], i) => {
      const [u, v] = corners[(i + 1) % 4];
      return sum + (x * v - u * y) / 2;
    }, 0) / 0.7;
    return { inliers: best.length, h: h && area > 0.4 && area < 2.5 ? h : null };
  }

  // ---------- alignment ----------

  /**
   * Moves `before` onto the pixels of `after`.
   * Returns { image, valid, warp, inliers, quality } or { reason } when they cannot be matched.
   */
  function align(before, after) {
    const { w, h } = after;
    const small = 800;
    const f = Math.min(1, small / w);
    const shrink = (img) => resize(img, Math.round(img.w * f), Math.round(img.h * f));
    const a = normalise(shrink(after), 24);
    const b = normalise(shrink(before), 24);
    const found = homography(match(pyramidFeatures(a, 900), pyramidFeatures(b, 900)), small, 6);
    if (!found.h) return { reason: 'no-match', inliers: found.inliers };

    // Map from each pixel after to its place before: the homography plus a small local shift.
    const size = small / f;
    const step = 32;
    const nx = Math.ceil(w / step) + 1;
    const ny = Math.ceil(h / step) + 1;
    let shift = new Float32Array(nx * ny * 2);
    const place = (x, y) => {
      const [u, v] = project(found.h, x / size, y / size);
      return [u * size, v * size];
    };
    const warp = (img) => {
      const out = image(w, h);
      const valid = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        const gy = y / step;
        const j = Math.min(ny - 2, gy | 0);
        const ty = gy - j;
        for (let x = 0; x < w; x++) {
          const gx = x / step;
          const i = Math.min(nx - 2, gx | 0);
          const tx = gx - i;
          const k = (j * nx + i) * 2;
          const row = nx * 2;
          const mix = (c) =>
            (shift[k + c] * (1 - tx) + shift[k + 2 + c] * tx) * (1 - ty) + (shift[k + row + c] * (1 - tx) + shift[k + row + 2 + c] * tx) * ty;
          const [u, v] = place(x + mix(0), y + mix(1));
          const at = y * w + x;
          if (u >= 1 && v >= 1 && u < img.w - 2 && v < img.h - 2) {
            valid[at] = 1;
            out.d[at] = sample(img, u, v);
          }
        }
      }
      return { image: out, valid };
    };

    let quality = 0;
    const target = normalise(blur(after, 1), 20);
    for (const [reach, radius, stride] of [[14, 22, 2], [3, 14, 1]]) {
      const now = warp(before);
      const source = normalise(blur(now.image, 1), 20);
      const move = new Float32Array(nx * ny * 2).fill(NaN);
      const good = [];
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const x = Math.min(w - 1 - radius - reach, Math.max(radius + reach, i * step));
          const y = Math.min(h - 1 - radius - reach, Math.max(radius + reach, j * step));
          if (!now.valid[y * w + x]) continue;
          const hit = search(target, source, x, y, reach, radius, stride);
          if (hit.score > 0.45) {
            move[(j * nx + i) * 2] = hit.dx;
            move[(j * nx + i) * 2 + 1] = hit.dy;
          }
          good.push(hit.score);
        }
      }
      good.sort((p, q) => p - q);
      quality = good[good.length >> 1] ?? 0;
      const smooth = settle(move, nx, ny);
      shift = shift.map((v, k) => v + smooth[k]);
    }
    if (quality < 0.4) return { reason: 'poor-match', inliers: found.inliers, quality };
    return { ...warp(before), warp: (img) => warp(img).image, inliers: found.inliers, quality };
  }

  /** Best shift of a patch by normalised cross-correlation, to a fraction of a pixel. */
  function search(target, source, x, y, reach, radius, stride) {
    const { w } = target;
    const score = (dx, dy) => {
      let ab = 0, aa = 0, bb = 0, sa = 0, sb = 0, n = 0;
      for (let v = -radius; v <= radius; v += 2) {
        const p = (y + v) * w + x;
        const q = (y + v + dy) * w + x + dx;
        for (let u = -radius; u <= radius; u += 2) {
          const a = target.d[p + u];
          const b = source.d[q + u];
          ab += a * b; aa += a * a; bb += b * b; sa += a; sb += b; n++;
        }
      }
      return (ab - (sa * sb) / n) / Math.sqrt((aa - (sa * sa) / n) * (bb - (sb * sb) / n) + 1e-9);
    };
    let best = { score: -1, dx: 0, dy: 0 };
    const look = (x0, y0, r, s) => {
      for (let dy = y0 - r; dy <= y0 + r; dy += s) {
        for (let dx = x0 - r; dx <= x0 + r; dx += s) {
          if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
          const c = score(dx, dy);
          if (c > best.score) best = { score: c, dx, dy };
        }
      }
    };
    look(0, 0, reach, stride);
    if (stride > 1) look(best.dx, best.dy, 1, 1);
    const { dx, dy } = best;
    const peak = (l, r) => {
      const d = l + r - 2 * best.score;
      return d < -1e-6 ? Math.max(-0.5, Math.min(0.5, (l - r) / (2 * d))) : 0;
    };
    if (Math.abs(dx) < reach && Math.abs(dy) < reach) {
      best.dx += peak(score(dx - 1, dy), score(dx + 1, dy));
      best.dy += peak(score(dx, dy - 1), score(dx, dy + 1));
    }
    return best;
  }

  /** Median of neighbours, which also fills the nodes that found no match. */
  function settle(move, nx, ny) {
    const out = new Float32Array(move.length);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        for (let c = 0; c < 2; c++) {
          let near = [];
          for (let r = 1; r <= 4 && near.length < 4; r++) {
            near = [];
            for (let v = -r; v <= r; v++) {
              for (let u = -r; u <= r; u++) {
                if (i + u < 0 || j + v < 0 || i + u >= nx || j + v >= ny) continue;
                const m = move[((j + v) * nx + i + u) * 2 + c];
                if (!Number.isNaN(m)) near.push(m);
              }
            }
          }
          near.sort((p, q) => p - q);
          out[(j * nx + i) * 2 + c] = near.length ? near[near.length >> 1] : 0;
        }
      }
    }
    return out;
  }

  // ---------- dark lines ----------

  /** How much each pixel looks like part of a dark line, and which way the line runs. */
  function lines(img) {
    const { w, h } = img;
    const flat = normalise(img, 18);
    const strength = new Float32Array(w * h);
    const angle = new Float32Array(w * h);
    for (const sigma of [1.1, 2.2]) {
      const [g0, g1, g2] = [0, 1, 2].map((order) => gaussian(sigma, order));
      const xx = separable(flat, g2, g0);
      const yy = separable(flat, g0, g2);
      const xy = separable(flat, g1, g1);
      const gain = sigma ** 1.5;
      for (let i = 0; i < strength.length; i++) {
        const half = (xx[i] - yy[i]) / 2;
        const root = Math.sqrt(half * half + xy[i] * xy[i]);
        const mid = (xx[i] + yy[i]) / 2;
        const across = mid + root;
        const along = Math.abs(mid - root);
        const s = gain * (across - along);
        if (s > strength[i]) {
          strength[i] = s;
          angle[i] = 0.5 * Math.atan2(2 * xy[i], xx[i] - yy[i]) + Math.PI / 2;
        }
      }
    }
    // Average along the line: a crack goes on, a pore or a stone edge does not.
    const reach = 9;
    const out = image(w, h);
    const floor = 0.12;
    for (let y = reach + 1; y < h - reach - 1; y++) {
      for (let x = reach + 1; x < w - reach - 1; x++) {
        const i = y * w + x;
        if (strength[i] < floor) continue;
        let best = 0;
        for (const turn of [-0.22, 0, 0.22]) {
          const c = Math.cos(angle[i] + turn);
          const s = Math.sin(angle[i] + turn);
          let sum = 0;
          for (let t = -reach; t <= reach; t++) sum += Math.min(strength[Math.round(y + s * t) * w + Math.round(x + c * t)], 3 * strength[i]);
          if (sum > best) best = sum;
        }
        out.d[i] = best / (2 * reach + 1);
      }
    }
    return out;
  }

  /** Largest value within r pixels. */
  function widest(d, w, h, r) {
    const pass = (src, w, h) => {
      const out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let m = 0;
          for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (src[y * w + k] > m) m = src[y * w + k];
          out[x * h + y] = m;
        }
      }
      return out;
    };
    return pass(pass(d, w, h), h, w);
  }

  // ---------- comparison ----------

  const DEFAULTS = { high: 0.3, low: 0.17, old: 1.3, near: 4, shortest: 60, thickest: 14, wider: 0.8, stretch: 115, clear: 0.4 };

  /** Everything slow: alignment and the line maps of both photos. */
  function study(before, after) {
    const { w, h } = after;
    const moved = align(before, after);
    if (moved.reason) return { ok: false, reason: moved.reason, inliers: moved.inliers };
    const inside = shrinkMask(moved.valid, w, h, 14);
    return {
      ok: true, after, aligned: moved.image, valid: moved.valid, warp: moved.warp, inside, inliers: moved.inliers, quality: moved.quality,
      seen: inside.reduce((n, v) => n + v, 0) / (w * h),
      now: lines(blur(after, 0.7)).d, then: lines(moved.image).d,
    };
  }

  /**
   * The new cracks in a study. mmPerPixel turns pixels into millimetres.
   * Returns [{ path, length, width }], longest first.
   */
  function newCracks(study, options = {}) {
    const o = { ...DEFAULTS, ...options };
    const mm = o.mmPerPixel || 1;
    const { after, inside, now, then } = study;
    const { w, h } = after;
    const near = widest(then, w, h, o.near);
    const fresh = new Float32Array(w * h);
    for (let i = 0; i < fresh.length; i++) {
      if (inside[i] && now[i] > o.low && now[i] > o.old * near[i]) fresh[i] = now[i];
    }
    return trace(fresh, w, h, o)
      .map((c) => ({ path: c.path, width: widthOf(after, c.path) * mm, length: c.length * mm }))
      .sort((p, q) => q.length - p.length);
  }

  /**
   * Width at points along a path, in two photos that lie on top of each other. Each photo
   * is measured where its own line is darkest, up to 3 pixels from the path.
   * Returns [[width before, width after], ...] in pixels.
   */
  function widthPairs(before, after, path) {
    const reach = 13;
    const pairs = [];
    for (let i = 6; i < path.length - 6; i += 2) {
      const [x, y] = path[i];
      const dx = path[i + 6][0] - path[i - 6][0];
      const dy = path[i + 6][1] - path[i - 6][1];
      const n = Math.hypot(dx, dy) || 1;
      pairs.push([before, after].map((img) => {
        const p = [];
        for (let t = -reach; t <= reach; t++) p.push(sample(img, x - (dy / n) * t, y + (dx / n) * t));
        let mid = reach;
        for (let k = reach - 3; k <= reach + 3; k++) if (p[k - 1] + p[k] + p[k + 1] < p[mid - 1] + p[mid] + p[mid + 1]) mid = k;
        const sides = [...p.slice(mid - 10, mid - 5), ...p.slice(mid + 6, mid + 11)].sort((a, b) => a - b);
        const wall = (sides[4] + sides[5]) / 2;
        let missing = 0;
        for (let k = mid - 5; k <= mid + 5; k++) missing += Math.max(0, wall - p[k]) / wall;
        return missing / 0.8;
      }));
    }
    return pairs;
  }
  const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

  /** Every line of the later photo that was already there. Crossing cracks come out one by one. */
  function oldLines(study, o) {
    const { after, inside, now, then } = study;
    const { w, h } = after;
    const near = widest(then, w, h, o.near);
    const left = now.map((v, i) => (inside[i] && near[i] > o.low ? v : 0));
    const found = [];
    for (let round = 0; round < 5; round++) {
      const next = trace(left, w, h, { ...o, thickest: 60 });
      if (!next.length) break;
      found.push(...next);
      const r = 7;
      for (const { path } of next) {
        for (const [x, y] of path) {
          for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) left.fill(0, v * w + Math.max(0, x - r), v * w + Math.min(w, x + r + 1));
        }
      }
    }
    return found;
  }

  /**
   * Stretches of old lines that are clearly wider now. Same shape as newCracks, plus `from`,
   * the width before, and `was`, how clear the line was before. A stretch must be long,
   * because the shadow at the edge of a bolt plate also changes when the lamp moves.
   */
  function openings(study, options = {}) {
    const o = { ...DEFAULTS, ...options };
    const mm = o.mmPerPixel || 1;
    const found = [];
    const { w, h } = study.after;
    const near = widest(study.then, w, h, o.near);
    for (const { path } of oldLines(study, o)) {
      const pairs = widthPairs(study.aligned, study.after, path);
      const more = pairs.map((_, i) => middle(pairs.slice(Math.max(0, i - 7), i + 8).map(([a, b]) => b - a)));
      for (let i = 0; i < more.length; i++) {
        if (more[i] < o.wider) continue;
        let end = i;
        while (end + 1 < more.length && more[end + 1] >= o.wider) end++;
        const part = path.slice(i * 2 + 6, end * 2 + 7);
        const length = part.reduce((sum, [x, y], k) => (k ? sum + Math.hypot(x - part[k - 1][0], y - part[k - 1][1]) : 0), 0);
        const these = pairs.slice(i, end + 1);
        const from = middle(these.map((p) => p[0]));
        if (length >= o.stretch) {
          found.push({
            path: part, length: length * mm, from: from * mm, width: (from + middle(these.map(([a, b]) => b - a))) * mm,
            was: middle(part.map(([x, y]) => near[y * w + x])),
          });
        }
        i = end;
      }
    }
    return found.sort((p, q) => q.width - q.from - (p.width - p.from));
  }

  /**
   * Everything in one call: `cracks` are new, `widened` are old and wider. Where only a faint
   * shadow was there before, an opening is a piece of a new crack.
   */
  function compare(before, after, options = {}) {
    const found = study(before, after);
    if (!found.ok) return { ...found, cracks: [], widened: [] };
    const { clear } = { ...DEFAULTS, ...options };
    const open = openings(found, options);
    const cracks = [...newCracks(found, options), ...open.filter((c) => c.was < clear).map(({ path, length, width }) => ({ path, length, width }))];
    return { ...found, cracks: cracks.sort((p, q) => q.length - p.length), widened: open.filter((c) => c.was >= clear) };
  }

  function shrinkMask(mask, w, h, r) {
    const f = box(Float32Array.from(mask), w, h, r);
    return f.map((v, i) => {
      const x = i % w;
      const y = (i / w) | 0;
      return v > 0.999 && x > r && y > r && x < w - r && y < h - r ? 1 : 0;
    });
  }

  /** Joins strong pixels into lines and keeps the long ones. */
  function trace(fresh, w, h, { high, low, shortest, thickest }) {
    const label = new Int32Array(w * h);
    const found = [];
    const gap = 3;
    for (let start = 0; start < fresh.length; start++) {
      if (fresh[start] < high || label[start]) continue;
      const id = found.length + 1;
      const pixels = [start];
      label[start] = id;
      for (let k = 0; k < pixels.length; k++) {
        const x = pixels[k] % w;
        const y = (pixels[k] / w) | 0;
        for (let dy = -gap; dy <= gap; dy++) {
          for (let dx = -gap; dx <= gap; dx++) {
            const u = x + dx;
            const v = y + dy;
            if (u < 0 || v < 0 || u >= w || v >= h) continue;
            const n = v * w + u;
            if (!label[n] && fresh[n] > low) { label[n] = id; pixels.push(n); }
          }
        }
      }
      found.push(pixels);
    }
    return found.flatMap((pixels) => {
      if (pixels.length < shortest) return [];
      const path = longestPath(pixels, w);
      let length = 0;
      for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      const strong = pixels.filter((p) => fresh[p] >= high).length / pixels.length;
      const thickness = pixels.length / Math.max(1, length);
      return length >= shortest && thickness < thickest && strong > 0.25 ? [{ path, length }] : [];
    });
  }

  /** The longest shortest path through a blob of pixels: a crack's centre line. */
  function longestPath(pixels, w) {
    const index = new Map(pixels.map((p, i) => [p, i]));
    const reach = 3;
    const steps = [];
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) if (dx || dy) steps.push([dy * w + dx, Math.hypot(dx, dy) ** 1.15]);
    }
    const far = (from) => {
      const dist = new Float64Array(pixels.length).fill(Infinity);
      const back = new Int32Array(pixels.length).fill(-1);
      const done = new Uint8Array(pixels.length);
      const buckets = [[from]];
      dist[from] = 0;
      let last = from;
      for (let d = 0; d < buckets.length; d++) {
        for (const i of buckets[d] || []) {
          // Every step costs at least 1, so a pixel is final the first time it comes up.
          if (done[i]) continue;
          done[i] = 1;
          if (dist[i] > dist[last]) last = i;
          for (const [offset, cost] of steps) {
            const j = index.get(pixels[i] + offset);
            if (j === undefined || done[j] || dist[i] + cost >= dist[j]) continue;
            dist[j] = dist[i] + cost;
            back[j] = i;
            const slot = Math.floor(dist[j]);
            (buckets[slot] ||= []).push(j);
          }
        }
      }
      return { last, back };
    };
    const end = far(0).last;
    const { last, back } = far(end);
    const path = [];
    for (let i = last; i !== -1; i = back[i]) path.push([pixels[i] % w, (pixels[i] / w) | 0]);
    return path;
  }

  /**
   * Width in pixels from the light a crack takes away: a thin crack is narrower than
   * its blurred image, but the missing light stays the same. Assumes the inside of a
   * crack reflects about a fifth of what the wall does.
   */
  function widthOf(img, path) {
    const reach = 9;
    const widths = [];
    for (let i = 4; i < path.length - 4; i += 3) {
      const [x, y] = path[i];
      const dx = path[i + 4][0] - path[i - 4][0];
      const dy = path[i + 4][1] - path[i - 4][1];
      const n = Math.hypot(dx, dy) || 1;
      const profile = [];
      for (let t = -reach; t <= reach; t++) profile.push(sample(img, x - (dy / n) * t, y + (dx / n) * t));
      const sides = [...profile.slice(0, 5), ...profile.slice(-5)].sort((p, q) => p - q);
      const wall = (sides[4] + sides[5]) / 2;
      let missing = 0;
      for (const v of profile.slice(4, -4)) missing += Math.max(0, wall - v) / wall;
      widths.push(missing / 0.8);
    }
    widths.sort((p, q) => p - q);
    return widths.length ? widths[widths.length >> 1] : 1;
  }

  return { image, fromRGBA, resize, blur, normalise, align, lines, study, newCracks, openings, compare, random, DEFAULTS };
};
globalThis.Vision = globalThis.makeVision();
