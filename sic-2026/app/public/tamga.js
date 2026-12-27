// Tamga generator, shared by the server and the browser.
//
// A Mongolian horse brand is a base sign plus added marks, so a compound brand
// can be read as "base + what was added". This generator follows the same idea:
// core sign + top mark + base mark, and a side mark that only appears when two
// makers would otherwise get the same tamga.

const CORE = {
  nar: ['Наран', 'M60 42A19 19 0 1 1 59.99 42Z'],
  sar: ['Саран', 'M38 44A23 23 0 1 0 82 44'],
  alh: ['Алхан', 'M38 58V46H82V58M60 46V82'],
  doroo: ['Дөрөөн', 'M42 82H78M46 82V62A14 16 0 0 1 74 62V82M60 46V40'],
  num: ['Нуман', 'M48 40Q80 61 48 82M36 61H86M78 53L86 61L78 69'],
  degee: ['Дэгээн', 'M68 40V68A14 14 0 0 1 40 68V61'],
  dorv: ['Дөрвөлжин', 'M60 38L83 61L60 84L37 61Z'],
  ever: ['Эвэр', 'M60 84V62C60 50 40 54 38 40M60 62C60 50 80 54 82 40'],
  seree: ['Сэрээн', 'M40 42V52A20 17 0 0 0 80 52V42M60 42V84'],
  tulga: ['Тулган', 'M38 46H82M46 46L40 82M60 46V82M74 46L80 82'],
};

// Each entry: [Mongolian description, stroke path, dots as [x, y, r]]
const TOP = {
  o: ['', '', []],
  dusal: ['цэгтэй', '', [[60, 21, 5.5]]],
  sar: ['сартай', 'M47 12A14 14 0 0 0 73 12', []],
  narsar: ['нар сартай', 'M47 15A14 14 0 0 0 73 15', [[60, 8, 4.5]]],
  gal: ['галтай', 'M60 6V24M48 12V24M72 12V24', []],
  zuraas: ['зураастай', 'M45 22H75', []],
};

const BASE = {
  o: ['', '', []],
  suuri: ['суурьтай', 'M42 100H78', []],
  gurav: ['гурван цэгэн суурьтай', '', [[43, 102, 5], [60, 102, 5], [77, 102, 5]]],
  hol: ['хөлтэй', 'M52 96L44 110M68 96L76 110', []],
  hos: ['хос суурьтай', 'M42 98H78M48 109H72', []],
};

const LEFT_BAR = 'M18 50V72';
const RIGHT_BAR = 'M102 50V72';
const LEFT_DOT = [18, 61, 5.5];
const RIGHT_DOT = [102, 61, 5.5];
const SIDE = {
  o: ['', '', []],
  zc: ['зүүн цэгтэй', '', [LEFT_DOT]],
  bc: ['баруун цэгтэй', '', [RIGHT_DOT]],
  hc: ['хос цэгтэй', '', [LEFT_DOT, RIGHT_DOT]],
  zz: ['зүүн зураастай', LEFT_BAR, []],
  bz: ['баруун зураастай', RIGHT_BAR, []],
  hz: ['хос зураастай', LEFT_BAR + RIGHT_BAR, []],
  zb: ['зүүн зураас, баруун цэгтэй', LEFT_BAR, [RIGHT_DOT]],
  cb: ['зүүн цэг, баруун зураастай', RIGHT_BAR, [LEFT_DOT]],
};

const keys = {
  core: Object.keys(CORE),
  top: Object.keys(TOP),
  base: Object.keys(BASE),
  side: Object.keys(SIDE),
};

export const TAMGA_COUNT = keys.core.length * keys.top.length * keys.base.length * keys.side.length;

function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of text) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

/**
 * The tamga for a name. `step` 0 is the plain tamga; higher steps are the
 * alternatives to try when that one is already taken: first the same tamga with
 * a side mark, then a different one.
 */
export function tamgaFor(name, step = 0) {
  const clean = String(name).normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
  const round = Math.floor(step / keys.side.length);
  const h = hash(round ? `${clean}#${round}` : clean);
  const core = keys.core[h % keys.core.length];
  const top = keys.top[Math.floor(h / 16) % keys.top.length];
  const base = keys.base[Math.floor(h / 256) % keys.base.length];
  const side = keys.side[step % keys.side.length];
  return [core, top, base, side].join('-');
}

function parse(id) {
  const [core, top, base, side] = String(id).split('-');
  if (!CORE[core] || !TOP[top] || !BASE[base] || !SIDE[side]) throw new Error(`Unknown tamga: ${id}`);
  return { core: CORE[core], marks: [TOP[top], BASE[base], SIDE[side]] };
}

/** "Саран тамга, галтай, суурьтай" */
export function tamgaLabel(id) {
  const { core, marks } = parse(id);
  return [`${core[0]} тамга`, ...marks.map((m) => m[0]).filter(Boolean)].join(', ');
}

/** SVG markup. Built only from the constants above, never from user input. */
export function tamgaSvg(id, className = 'tamga') {
  const { core, marks } = parse(id);
  const strokes = core[1] + marks.map((m) => m[1]).join('');
  const dots = marks
    .flatMap((m) => m[2])
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`)
    .join('');
  return (
    `<svg class="${className}" viewBox="0 0 120 120" role="img" aria-label="${tamgaLabel(id)}" ` +
    `fill="none" stroke="currentColor" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${strokes}"/>${dots}</svg>`
  );
}
