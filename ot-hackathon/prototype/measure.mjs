// Measures the detector on made-up walls where the answer is known.
//   node measure.mjs [first seed] [walls]
import './vision.js';
import './synth.js';
const { Vision, Synth } = globalThis;

/** One wall photographed twice. Every third wall gets no new crack. */
export function trial(seed, options = {}) {
  const rnd = Vision.random(seed * 7919);
  const scene = Synth.wall(seed, { oldCracks: (rnd() * 4) | 0 });
  const width = 1 + 4 * rnd();
  const fresh = seed % 3 === 0 ? [] : [Synth.crack(rnd, scene.W, scene.H, { length: 160 + 460 * rnd(), width })];
  const before = Synth.photo(scene, { seed: seed + 1, move: 0.3 * rnd(), noise: 0.008 + 0.016 * rnd(), soft: 0.5 + 0.5 * rnd() });
  const after = Synth.photo(scene, { fresh, seed: seed + 2, move: 0.3 + 0.9 * rnd(), stains: (rnd() * 3) | 0, noise: 0.008 + 0.016 * rnd(), soft: 0.5 + 0.5 * rnd() });
  const start = performance.now();
  const result = Vision.compare(before.image, after.image, options);
  const ms = performance.now() - start;
  return { seed, ok: result.ok, reason: result.reason, width, ms, before, after, result, ...Synth.check(result.cracks, fresh, after.place), fresh };
}

if (process.argv[1]?.endsWith('measure.mjs')) {
  const first = Number(process.argv[2] || 1000);
  const walls = Number(process.argv[3] || 12);
  const rows = Array.from({ length: walls }, (_, i) => {
    const { before, after, result, fresh, ...row } = trial(first + i);
    return row;
  });
  console.log(JSON.stringify(rows));
}
