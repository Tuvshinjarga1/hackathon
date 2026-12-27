// Measures the detector on made-up walls where the answer is known.
//   node measure.mjs [first seed] [walls]          new cracks
//   node measure.mjs [first seed] [walls] widen    old cracks that got wider
//   node measure.mjs [first seed] [walls] hard     new cracks; camera moved twice as far, blurred, grainy, 3 wet stains
//   node measure.mjs [first seed] [walls] other    a different wall photographed by mistake
import './vision.js';
import './synth.js';
const { Vision, Synth } = globalThis;

/** One wall photographed twice. Every third wall gets no new crack. */
export function trial(seed, options = {}, mode = '') {
  const rnd = Vision.random(seed * 7919);
  const scene = Synth.wall(seed, { oldCracks: (rnd() * 4) | 0 });
  const width = 1 + 4 * rnd();
  const fresh = seed % 3 === 0 ? [] : [Synth.crack(rnd, scene.W, scene.H, { length: 160 + 460 * rnd(), width })];
  const before = Synth.photo(scene, { seed: seed + 1, move: 0.3 * rnd(), noise: 0.008 + 0.016 * rnd(), soft: 0.5 + 0.5 * rnd() });
  const hard = mode === 'hard';
  const after = Synth.photo(mode === 'other' ? Synth.wall(seed + 500000) : scene, {
    fresh, seed: seed + 2, move: (hard ? 2 : 1) * (0.3 + 0.9 * rnd()), stains: hard ? 3 : (rnd() * 3) | 0,
    noise: hard ? 0.03 : 0.008 + 0.016 * rnd(), soft: hard ? 1.2 : 0.5 + 0.5 * rnd(),
  });
  const start = performance.now();
  const result = Vision.compare(before.image, after.image, options);
  const ms = performance.now() - start;
  return { seed, ok: result.ok, reason: result.reason, width, ms, before, after, result, ...Synth.check(result.cracks, fresh, after.place), fresh };
}

/** A wall with 2-3 old cracks. On two walls out of three the first one gets 0.8-3.8 pixels wider. */
export function widening(seed) {
  const rnd = Vision.random(seed * 7919);
  const scene = Synth.wall(seed, { oldCracks: 2 + ((rnd() * 2) | 0) });
  const more = 0.8 + 3 * rnd();
  const grows = seed % 3 !== 0;
  const old = grows ? [Synth.widen(scene.old[0], more), ...scene.old.slice(1)] : scene.old;
  const before = Synth.photo(scene, { seed: seed + 1, move: 0.3 * rnd(), noise: 0.008 + 0.016 * rnd(), soft: 0.5 + 0.5 * rnd() });
  const after = Synth.photo(scene, { old, seed: seed + 2, move: 0.3 + 0.9 * rnd(), stains: (rnd() * 3) | 0, noise: 0.008 + 0.016 * rnd(), soft: 0.5 + 0.5 * rnd() });
  const result = Vision.compare(before.image, after.image);
  // How much of the crack both photos show, in pixels: some run out of the frame.
  const spots = [];
  for (let y = 8; y < 900; y += 8) for (let x = 8; x < 1200; x += 8) if (result.inside?.[y * 1200 + x]) spots.push(after.place(x, y));
  const shown = 5 * old[0][0].filter(([u, v]) => spots.some(([x, y]) => (x - u) ** 2 + (y - v) ** 2 < 50)).length;
  const right = Synth.check(result.widened, grows ? [old[0]] : [], after.place);
  return {
    seed, ok: result.ok, grows, more, shown, hit: right.hits[0] ?? null, wrong: right.wrong, falseNew: result.cracks.length,
    measured: result.widened.map((c) => c.width - c.from), lines: result.widened.map((c) => [c.length, c.from, c.width]),
  };
}

if (process.argv[1]?.endsWith('measure.mjs')) {
  const first = Number(process.argv[2] || 1000);
  const walls = Number(process.argv[3] || 12);
  const rows = Array.from({ length: walls }, (_, i) => {
    if (process.argv[4] === 'widen') return widening(first + i);
    const { before, after, result, fresh, ...row } = trial(first + i, {}, process.argv[4]);
    row.wrong += result.widened.length; // nothing got wider on these walls
    return row;
  });
  console.log(JSON.stringify(rows));
}
