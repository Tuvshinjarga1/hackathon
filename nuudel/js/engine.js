// The rules of the game. No drawing and no words here, so the same code runs in the
// browser and in the tests (node --test).
//
// One turn is one season. The player picks a place, the herd eats there, and the
// rest of the land recovers. Two ideas carry everything:
//   1. Eat more than half of the grass and the soil gets worse.
//   2. The weather is hidden, but a sign in nature tells it to those who can read it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'));
  else root.Engine = factory(root.DATA);
})(typeof self !== 'undefined' ? self : this, function (DATA) {
  const { PLACES, SIGNS } = DATA;
  const SEASONS = ['summer', 'autumn', 'winter', 'spring'];
  const YEARS = 3;
  const TURNS = YEARS * 4;
  const KINDS = ['sheep', 'goat', 'cow', 'horse', 'camel'];
  const UNIT = { sheep: 1, goat: 0.7, cow: 7, horse: 7, camel: 10.5 }; // how much one animal eats, in sheep: the traditional "bod" (FAO)
  const START = { sheep: 120, goat: 40, cow: 12, horse: 14, camel: 4 };
  const BIRTHS = { sheep: 0.38, goat: 0.46, cow: 0.18, horse: 0.14, camel: 0.1 };
  const FRAIL = { sheep: 1, goat: 1, cow: 1.1, horse: 0.7, camel: 0.5 };
  const BUNDLE = 4; // grass points in one bundle of hay
  const CALLS_PER_YEAR = 2;
  const GOOD_GOATS = 0.2; // goats may be up to a fifth of the sheep and goats

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const byId = Object.fromEntries(PLACES.map((p) => [p.id, p]));
  const signById = Object.fromEntries(SIGNS.map((s) => [s.id, s]));

  /** Small seeded random generator, so a game can be replayed in tests. */
  function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** The first year is gentle. A dry summer, two kinds of dzud and a spring storm come later. */
  function planYears(rnd) {
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const dryYear = 1 + Math.floor(rnd() * 2);
    const firstDzud = pick(['white', 'black', 'cold']);
    const secondDzud = pick(['white', 'black', 'cold'].filter((w) => w !== firstDzud));
    const stormYear = 1 + Math.floor(rnd() * 2);
    const used = new Set();
    const signFor = (season, weather) => {
      const fits = SIGNS.filter((s) => s.season === season && s.means === weather);
      const sign = pick(fits.filter((s) => !used.has(s.id)).length ? fits.filter((s) => !used.has(s.id)) : fits);
      used.add(sign.id);
      return sign.id;
    };
    const plan = [];
    for (let year = 0; year < YEARS; year++) {
      const summer = year === dryYear ? 'drought' : pick(['normal', 'rain']);
      const winter = year === 0 ? 'mild' : year === 1 ? firstDzud : secondDzud;
      const spring = year === stormYear || (year > 0 && rnd() < 0.35) ? 'storm' : 'calm';
      const winterSign = signFor('autumn', winter); // seen in autumn, in time to get ready
      plan.push(
        { weather: summer, sign: signFor('summer', summer) },
        { weather: 'calm', sign: winterSign },
        { weather: winter, sign: winterSign },
        { weather: spring, sign: signFor('spring', spring) }
      );
    }
    return plan;
  }

  function newGame(seed = Date.now(), known = []) {
    return {
      v: 1,
      seed: seed >>> 0,
      plan: planYears(randomFrom(seed)),
      turn: 0,
      at: 'tolgod',
      land: Object.fromEntries(PLACES.map((p) => [p.id, { grass: Math.round(p.fert * p.soil * 0.45), soil: p.soil, rest: 2 }])),
      herd: { ...START },
      cond: 60, // how fat and strong the herd is, 0–100
      hay: 2,
      calls: CALLS_PER_YEAR,
      known: [...known], // signs and facts in the notebook
      learned: [], // the ones that are new in this game
      trail: ['tolgod'],
      sold: false,
      over: null,
    };
  }

  const seasonOf = (s) => SEASONS[s.turn % 4];
  const yearOf = (s) => Math.floor(s.turn / 4) + 1;
  const signOf = (s) => signById[s.plan[Math.min(s.turn, TURNS - 1)].sign];
  const units = (herd) => KINDS.reduce((sum, k) => sum + herd[k] * UNIT[k], 0);
  const heads = (herd) => KINDS.reduce((sum, k) => sum + herd[k], 0);
  const goatShare = (herd) => herd.goat / Math.max(1, herd.goat + herd.sheep);
  const landHealth = (land) => PLACES.reduce((sum, p) => sum + land[p.id].soil, 0) / PLACES.length;
  const START_LAND = PLACES.reduce((sum, p) => sum + p.soil, 0) / PLACES.length;
  const distance = (a, b) => Math.max(Math.abs(byId[a].row - byId[b].row), Math.abs(byId[a].col - byId[b].col));

  /** Weather the player can count on: the real one if the sign is understood, else an ordinary season. */
  function believed(s) {
    const usual = { summer: 'normal', autumn: 'calm', winter: 'mild', spring: 'calm' }[seasonOf(s)];
    return s.known.includes(signOf(s).id) ? s.plan[s.turn].weather : usual;
  }

  function growth(place, soil, season, weather) {
    const f = (place.fert * soil) / 100;
    if (season === 'summer') {
      const wet = place.water === 3 ? 18 : 0; // streams and the lake keep their banks green
      return f * { normal: 56, rain: 82, drought: 20 + wet }[weather];
    }
    if (season === 'autumn') return f * 8;
    if (season === 'spring') return f * (weather === 'storm' ? 8 : 15);
    return 0;
  }

  const SNOW = { mild: 0.3, cold: 0.5, white: 1.9, black: 0 };

  /** What one season at a place does. Used for the forecast and for the real thing. */
  function outcome(s, id, weather) {
    const place = byId[id];
    const { grass, soil } = s.land[id];
    const season = seasonOf(s);
    const cap = place.fert * soil;
    const kept = season === 'spring' ? 0.86 : season === 'summer' ? 0.6 : 1; // old grass withers
    const avail = Math.min(cap, grass * kept + growth(place, soil, season, weather));
    const demand = (units(s.herd) / 12.8) * { summer: 1, autumn: 1, winter: 0.92, spring: 0.8 }[season];

    const digs = season === 'winter' && weather === 'white' && s.herd.horse >= 8;
    const covered = season === 'winter' ? clamp(place.snow * SNOW[weather] - (digs ? 0.12 : 0), 0, 0.93) : 0;
    const eaten = Math.min(demand, avail * (1 - covered) * 0.95);
    const cold = season === 'winter' || season === 'spring';
    const hay = cold ? Math.min(s.hay, Math.ceil((demand - eaten) / BUNDLE - 0.05)) : 0;
    const fed = clamp((eaten + Math.max(0, hay) * BUNDLE) / demand, 0, 1);
    const share = avail > 0 ? eaten / avail : 1;

    // The land
    const goats = 1 + Math.max(0, goatShare(s.herd) - GOOD_GOATS) * 4;
    const tender = { summer: 1, autumn: 0.9, winter: 0.65, spring: 1.3 }[season];
    const damage = share > 0.5 ? (share - 0.5) * 52 * goats * tender : 0;
    const soilChange = damage > 0 ? -damage : 0.3;

    // The herd
    const far = distance(s.at, id);
    const parts = {
      season: { summer: 15, autumn: 12, winter: -10, spring: -6 }[season],
      hunger: -(1 - fed) * 60,
      far: -[0, 0, 5, 11][far] * (season === 'winter' ? 1.4 : 1),
      thirst: 0,
      wind: 0,
      place: 0,
    };
    if (season === 'summer') {
      parts.thirst = -Math.max(0, 2 - place.water) * (weather === 'drought' ? 13 : weather === 'rain' ? 2 : 5);
      parts.place = place.zone === 'high' ? 4 : place.zone === 'gobi' ? -6 : 0;
    }
    if (season === 'autumn') parts.place = place.zone === 'steppe' ? 5 : 0;
    if (season === 'winter') {
      if (weather === 'black') parts.thirst = -Math.max(0, 2 - place.water) * 24;
      const need = weather === 'cold' ? 3 : 2;
      parts.wind = -Math.max(0, need - place.shelter) * { mild: 5, black: 5, white: 8, cold: 20 }[weather];
    }
    if (season === 'spring') parts.wind = -Math.max(0, (weather === 'storm' ? 2 : 1) - place.shelter) * (weather === 'storm' ? 12 : 3);

    const cond = clamp(s.cond + Object.values(parts).reduce((a, b) => a + b, 0), 8, 100);
    const lossRate = clamp(0.01 + Math.max(0, 52 - cond) * 0.0095 + Math.max(0, 0.5 - fed) * 0.35, 0, 0.5) * (cold ? 1 : 0.25);
    const birthRate = season === 'spring' ? clamp((cond - 18) / 48, 0, 1.1) * (weather === 'storm' && place.shelter < 2 ? 0.55 : 1) : 0;
    return { id, season, weather, avail, cap, demand, covered, eaten, hay: Math.max(0, hay), fed, share, damage, soilChange, far, parts, cond, lossRate, birthRate, digs };
  }

  const forecast = (s, id) => outcome(s, id, believed(s));

  function learn(s, id) {
    if (s.known.includes(id)) return false;
    s.known.push(id);
    s.learned.push(id);
    return true;
  }

  /** Phone grandfather about the sign. The network only holds twice a year. */
  function call(s) {
    const { id } = signOf(s);
    if (s.known.includes(id) || s.calls < 1) return false;
    s.calls -= 1;
    return learn(s, id);
  }

  /** Move to a place and live there for the season. Returns what happened. */
  function move(s, id) {
    if (s.over) throw new Error('The game is over');
    const season = seasonOf(s);
    const weather = s.plan[s.turn].weather;
    const o = outcome(s, id, weather);
    const before = { herd: { ...s.herd }, cond: s.cond, soil: s.land[id].soil, land: landHealth(s.land), hay: s.hay, rest: s.land[id].rest };

    for (const p of PLACES) {
      const l = s.land[p.id];
      if (p.id === id) continue;
      const kept = season === 'spring' ? 0.86 : season === 'summer' ? 0.6 : 1;
      l.grass = Math.min(p.fert * l.soil, l.grass * kept + growth(p, l.soil, season, weather));
      l.rest += 1;
      l.soil = Math.min(100, l.soil + (l.rest >= 3 ? 0.65 : 0.3));
    }
    const here = s.land[id];
    here.grass = Math.max(0, o.avail - o.eaten);
    here.soil = clamp(here.soil + o.soilChange, 5, 100);
    here.rest = 0;

    const lost = {};
    const born = {};
    for (const k of KINDS) {
      lost[k] = Math.min(s.herd[k], Math.round(s.herd[k] * o.lossRate * FRAIL[k]));
      born[k] = Math.round((s.herd[k] - lost[k]) * BIRTHS[k] * o.birthRate);
      s.herd[k] += born[k] - lost[k];
    }
    s.cond = Math.round(o.cond);
    s.hay -= o.hay;
    const cashmere = season === 'spring' ? Math.floor(s.herd.goat / 25) : 0; // combed in spring, traded for hay
    s.hay += cashmere;

    // What the family learned: by living through it, a sign is understood too.
    const fresh = [];
    const note = (what) => learn(s, what) && fresh.push(what);
    if (season !== 'autumn') note(signOf(s).id);
    note('unesco');
    if (o.damage > 0 || s.turn >= 2) note('half');
    if (season === 'autumn' && o.far >= 2) note('otor');
    if (season === 'winter') note('camp');
    if (['white', 'black', 'cold'].includes(weather)) note(weather);
    if (o.digs) note('horse');
    if (season === 'spring') note(s.turn < 4 ? 'reserve' : 'tender');
    if (here.soil < 45) note('soil');

    const report = {
      ...o, turn: s.turn, year: yearOf(s), before, lost, born, cashmere, fresh,
      after: { herd: { ...s.herd }, cond: s.cond, soil: here.soil, land: landHealth(s.land), hay: s.hay },
    };
    s.at = id;
    s.trail.push(id);
    s.sold = false;
    s.turn += 1;
    if (s.turn % 4 === 0) s.calls = CALLS_PER_YEAR;
    if (units(s.herd) < units(START) * 0.12) s.over = 'lost';
    else if (s.turn >= TURNS) s.over = 'done';
    return report;
  }

  /** In autumn, before winter: trade animals for hay, ten at a time. */
  function sell(s, sheepTens, goatTens) {
    const sheep = clamp(sheepTens * 10, 0, Math.max(0, s.herd.sheep - 10));
    const goat = clamp(goatTens * 10, 0, s.herd.goat);
    s.herd.sheep -= sheep;
    s.herd.goat -= goat;
    s.hay += Math.floor(sheep / 10) + Math.floor(goat / 10);
    s.sold = true;
    learn(s, 'goat');
    learn(s, 'bod');
  }

  function score(s) {
    const land = landHealth(s.land);
    const size = units(s.herd) / units(START);
    const landScore = Math.round(clamp(50 + (land - START_LAND) * 5, 0, 100));
    const herdScore = Math.round(clamp(size <= 1 ? 65 * size : 65 + (size - 1) * 70, 0, 100));
    let title = 'middle';
    if (s.over === 'lost') title = 'lost';
    else if (landScore >= 65 && herdScore >= 70) title = 'master';
    else if (landScore < 50 && herdScore >= 50) title = 'tiredLand';
    else if (herdScore < 50 && landScore >= 50) title = 'tiredHerd';
    else if (herdScore < 50) title = 'tiredBoth';
    return { landScore, herdScore, land, startLand: START_LAND, size, title, learned: s.learned.length };
  }

  return {
    SEASONS, YEARS, TURNS, KINDS, START, START_LAND, BUNDLE, GOOD_GOATS, CALLS_PER_YEAR,
    newGame, seasonOf, yearOf, signOf, units, heads, goatShare, landHealth, distance,
    believed, outcome, forecast, call, move, sell, score, randomFrom, byId, signById,
  };
});
