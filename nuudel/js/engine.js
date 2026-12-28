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
  const { PLACES, SIGNS, FACTS } = DATA;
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
  const MOST_CUT = 3; // bundles of hay a family can cut in one autumn
  const MOST_FEED = 4; // bundles given to the mothers in one spring
  const DIGGERS = 8; // horses it takes to open snow for the flock
  const SKILL = 2; // strength saved by work done with three stars
  const TEAM = 4; // cows or mares it takes to be worth the milking, horses to be worth the clipping
  const MOST_ACTS = 300; // more than anyone can do in three years
  const OTOR_SHARE = 0.4; // the part of the herd's appetite that goes on otor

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
      felt: false, // made from the summer's wool, keeps the wind out for one winter
      airag: false, // shared in summer, so the neighbours bring a bundle of hay at haymaking
      pen: false, // the winter pen has been mended
      rope: false, // made from the horses' manes, holds the camp in the next storm
      camp: null, // where the family has just arrived, and what it has done there so far
      calls: CALLS_PER_YEAR,
      known: [...known], // signs and facts in the notebook
      learned: [], // the ones that are new in this game
      trail: ['tolgod'],
      sold: false,
      traded: 0, // animals given for hay this winter
      trouble: null, // what stands in the way at the new camp, until the player has answered it
      guess: null, // the player's own reading of this season's sign, one try for each
      streak: 0, // signs read right in a row
      longest: 0,
      asked: 0,
      right: 0,
      stars: 0, // for work done by hand, up to three each time
      deeds: 0,
      log: [], // one short line for every season, for the account at the end
      began: [...known], // what the notebook held at the start
      acts: [], // everything the player did, in order, so that the game can be played again: see replay()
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

  const wither = (season) => (season === 'spring' ? 0.86 : season === 'summer' ? 0.6 : 1); // old grass withers

  /** Where an autumn otor would go from this camp: the far pasture with the most grass. */
  function otorPlace(s, id) {
    const grassAt = (p) => Math.min(p.fert * s.land[p.id].soil, s.land[p.id].grass + growth(p, s.land[p.id].soil, 'autumn', 'calm'));
    return PLACES.filter((p) => distance(id, p.id) >= 2).reduce((best, p) => (!best || grassAt(p) > grassAt(best) ? p : best), null).id;
  }

  /**
   * What one season at a place does. Used for the forecast and for the real thing.
   * work: the season's work. Summer { shear, milk, mare }, autumn { cut, otor, pen }, winter { cover }, spring { feed, comb, mane }.
   * work.hands: how many pieces of it earned three stars.
   */
  function outcome(s, id, weather, work = {}) {
    const place = byId[id];
    const { grass, soil } = s.land[id];
    const season = seasonOf(s);
    const cap = place.fert * soil;
    const avail = Math.min(cap, grass * wither(season) + growth(place, soil, season, weather));
    const appetite = (units(s.herd) / 12.8) * { summer: 1, autumn: 1, winter: 0.92, spring: 0.8 }[season];
    const otor = season === 'autumn' && work.otor ? otorAt(s, otorPlace(s, id), appetite * OTOR_SHARE) : null;
    const demand = otor ? appetite * (1 - OTOR_SHARE) : appetite;

    const digs = season === 'winter' && weather === 'white' && s.herd.horse >= DIGGERS;
    const covered = season === 'winter' ? clamp(place.snow * SNOW[weather] - (digs ? 0.12 : 0), 0, 0.93) : 0;
    const eaten = Math.min(demand, avail * (1 - covered) * 0.95);
    const cold = season === 'winter' || season === 'spring';
    const hay = cold ? Math.min(s.hay, Math.ceil((demand - eaten) / BUNDLE - 0.05)) : 0;
    const fed = clamp((eaten + Math.max(0, hay) * BUNDLE) / demand, 0, 1);
    // Hay is cut from the grass the herd leaves, so it counts against the half as well.
    const cut = season === 'autumn' ? clamp(Math.floor((avail * 0.95 - eaten) / BUNDLE), 0, Math.min(MOST_CUT, work.cut || 0)) : 0;
    const share = avail > 0 ? (eaten + cut * BUNDLE) / avail : 1;
    const feed = season === 'spring' ? clamp(work.feed || 0, 0, Math.min(MOST_FEED, s.hay - Math.max(0, hay))) : 0;
    const shear = season === 'summer' && Boolean(work.shear) && s.herd.sheep > 0;
    const comb = season === 'spring' && Boolean(work.comb) && s.herd.goat > 0;
    const curd = season === 'summer' && work.milk && s.herd.cow >= TEAM ? clamp(Math.round(s.herd.cow / 8), 1, 3) : 0; // dried curd, traded for hay
    const help = season === 'autumn' && cut > 0 && s.airag ? 1 : 0;
    const airag = season === 'summer' && Boolean(work.mare) && s.herd.horse >= TEAM;
    const pen = season === 'autumn' && Boolean(work.pen);
    const cover = season === 'winter' && Boolean(work.cover) && s.herd.camel > 0;
    const rope = season === 'spring' && Boolean(work.mane) && s.herd.horse >= TEAM;

    // The land
    const goats = 1 + Math.max(0, goatShare(s.herd) - GOOD_GOATS) * 4;
    const tender = { summer: 1, autumn: 0.9, winter: 0.65, spring: 1.3 }[season];
    const damage = share > 0.5 ? (share - 0.5) * 52 * goats * tender : 0;
    const soilChange = damage > 0 ? -damage : 0.3;

    // The herd
    const far = distance(s.at, id);
    const parts = {
      season: { summer: 15, autumn: 12, winter: s.felt ? -6 : -10, spring: -6 }[season],
      hunger: -(1 - fed) * 60,
      far: -[0, 0, 5, 11][far] * (season === 'winter' ? 1.4 : 1),
      thirst: 0,
      wind: 0,
      place: 0,
      otor: otor ? otor.fed * 9 - 4 : 0, // good far pasture fattens, the road tires
      hands: season === 'winter' ? 0 : clamp(work.hands || 0, 0, 3) * SKILL, // quick, clean work spares the animals
      work: (shear ? (weather === 'rain' ? -12 : -2) : comb ? (weather === 'storm' ? -15 : -1) : 0) + feed * 2 + (cover ? (weather === 'cold' ? 5 : 3) : 0), // without its coat an animal freezes in bad weather
    };
    if (season === 'summer') {
      parts.thirst = -Math.max(0, 2 - place.water) * (weather === 'drought' ? 13 : weather === 'rain' ? 2 : 5);
      parts.place = place.zone === 'high' ? 4 : place.zone === 'gobi' ? -6 : 0;
    }
    if (season === 'autumn') parts.place = place.zone === 'steppe' ? 5 : 0;
    if (season === 'winter') {
      if (weather === 'black') parts.thirst = -Math.max(0, 2 - place.water) * 24;
      const need = (weather === 'cold' ? 3 : 2) - (s.pen ? 1 : 0);
      parts.wind = -Math.max(0, need - place.shelter) * { mild: 5, black: 5, white: 8, cold: 20 }[weather] * (s.felt ? 0.5 : 1);
    }
    if (season === 'spring') parts.wind = -Math.max(0, (weather === 'storm' ? 2 : 1) - place.shelter) * (weather === 'storm' ? 12 : 3) * (rope || s.rope ? 0.5 : 1);

    const cond = clamp(s.cond + Object.values(parts).reduce((a, b) => a + b, 0), 8, 100);
    const lossRate = clamp(0.01 + Math.max(0, 52 - cond) * 0.0095 + Math.max(0, 0.5 - fed) * 0.35, 0, 0.5) * (cold ? 1 : 0.25);
    const birthRate = season === 'spring' ? (clamp((cond - 18) / 48, 0, 1.1) + feed * 0.08) * (weather === 'storm' && place.shelter < 2 ? 0.55 : 1) : 0;
    const young = KINDS.reduce((sum, k) => sum + Math.round(s.herd[k] * (1 - lossRate * FRAIL[k]) * BIRTHS[k] * birthRate), 0);
    const cashmere = comb ? Math.floor(s.herd.goat / 13) : 0; // traded for hay
    return { id, season, weather, avail, cap, demand, covered, eaten, hay: Math.max(0, hay), fed, share, damage, soilChange, far, parts, cond, lossRate, birthRate, digs, cut, feed, shear, comb, cashmere, curd, help, airag, pen, cover, rope, young, otor };
  }

  /** The strong animals on a far autumn pasture. No goats go along. */
  function otorAt(s, id, demand) {
    const place = byId[id];
    const { grass, soil } = s.land[id];
    const avail = Math.min(place.fert * soil, grass + growth(place, soil, 'autumn', 'calm'));
    const eaten = Math.min(demand, avail * 0.95);
    const share = avail > 0 ? eaten / avail : 1;
    return { to: id, avail, eaten, fed: demand > 0 ? eaten / demand : 1, share, damage: share > 0.5 ? (share - 0.5) * 52 * 0.9 : 0 };
  }

  const forecast = (s, id, work) => outcome(s, id, believed(s), work);

  function learn(s, id) {
    if (s.known.includes(id)) return false;
    s.known.push(id);
    s.learned.push(id);
    return true;
  }

  /** What the sign of this season could mean: every weather that some sign of the same season tells of. */
  function meanings(s) {
    const { season } = signOf(s);
    const rnd = randomFrom(s.seed + s.turn * 104729);
    return [...new Set(SIGNS.filter((x) => x.season === season).map((x) => x.means))].map((m) => [rnd(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }

  /** The player reads the sign without help. A right reading goes into the notebook, a wrong one only rules that weather out. */
  function guess(s, weather) {
    const sign = signOf(s);
    if (s.guess?.turn === s.turn || !meanings(s).includes(weather)) return null;
    const right = sign.means === weather;
    const knew = s.known.includes(sign.id);
    s.acts?.push(['guess', weather]);
    s.guess = { turn: s.turn, weather, right };
    s.asked = (s.asked || 0) + 1;
    s.right = (s.right || 0) + (right ? 1 : 0);
    s.streak = right ? (s.streak || 0) + 1 : 0;
    s.longest = Math.max(s.longest || 0, s.streak);
    if (right) learn(s, sign.id);
    return { right, knew, streak: s.streak };
  }

  /** Stars for a piece of work done by hand. */
  function praise(s, stars) {
    s.stars = (s.stars || 0) + stars;
    s.deeds = (s.deeds || 0) + 1;
  }

  /** Phone grandfather about the sign. The network only holds twice a year. */
  function call(s) {
    const { id } = signOf(s);
    if (s.known.includes(id) || s.calls < 1) return false;
    s.calls -= 1;
    s.acts?.push(['call']);
    return learn(s, id);
  }

  // ---------- the work at the camp ----------
  /** The family has come to a place. The season passes when it leaves the work: see leave(). */
  function arrive(s, id) {
    if (s.over) throw new Error('The game is over');
    s.acts?.push(['arrive', id]);
    s.camp = { id, work: { hands: 0 }, done: {} };
    return s.camp;
  }
  /** What can be done at this camp now. Everything can be done, and everything can be left. stars: how it was done, null when it was not. */
  function jobs(s) {
    const { id, work, done } = s.camp;
    const could = (more) => forecast(s, id, { ...work, ...more });
    const list = {
      summer: () => [['shear', s.herd.sheep > 0], ['milk', could({ milk: true }).curd], ['mare', could({ mare: true }).airag]],
      autumn: () => [['cut', could({ cut: MOST_CUT }).cut], ['otor', true], ['pen', true], ['trade', s.herd.sheep >= 20 || s.herd.goat >= 10]],
      winter: () => [['cover', could({ cover: true }).cover]],
      spring: () => [['comb', could({ comb: true }).cashmere], ['feed', could({ feed: MOST_FEED }).feed], ['mane', could({ mane: true }).rope]],
    }[seasonOf(s)]();
    return list.filter(([job, can]) => can || job in done).map(([job]) => ({ id: job, free: job === 'trade', stars: done[job] ?? null, open: !(job in done) }));
  }
  /** Note a finished piece of work. value: true, or how many bundles. */
  function labour(s, job, value, stars = 0) {
    const it = jobs(s).find((x) => x.id === job);
    if (!it?.open) return false;
    const { camp } = s;
    s.acts?.push(['labour', job, value, stars]);
    camp.done[job] = stars;
    if (!it.free) camp.work[job] = value;
    if (stars === 3 && !it.free) camp.work.hands += 1;
    if (stars) praise(s, stars);
    return true;
  }
  /** The work is over and the season goes by. */
  function leave(s) {
    s.acts?.push(['leave']);
    return move(s, s.camp.id, s.camp.work);
  }

  /**
   * One thing that would have made the season better, for grandfather to tell afterwards.
   * Works on a copy from before the season. gain: animals that would have lived, or young, or strength.
   */
  function hindsight(s, id, weather, work) {
    const count = (o) => {
      let lost = 0, born = 0;
      for (const k of KINDS) {
        const gone = o.cover && k === 'camel' ? 0 : Math.min(s.herd[k], Math.round(s.herd[k] * o.lossRate * FRAIL[k]));
        lost += gone; born += Math.round((s.herd[k] - gone) * BIRTHS[k] * o.birthRate);
      }
      return { lost, born, cond: o.cond, damage: o.damage, share: o.share };
    };
    const was = count(outcome(s, id, weather, work));
    const gains = (x) => [['lost', was.lost - x.lost], ['born', x.born - was.born], ['cond', Math.round(x.cond - was.cond)]];
    const heads = (x) => x.born - x.lost - (was.born - was.lost);
    const cold = ['winter', 'spring'].includes(seasonOf(s));
    const tell = (x, what) => {
      const [kind, gain] = cold ? gains(x).slice(0, 2).sort((a, b) => b[1] - a[1])[0] : gains(x)[2];
      return { ...what, kind, gain };
    };
    // what was left undone in the summer or the autumn comes first: it is the easier lesson to use
    const made = seasonOf(s) === 'winter' ? [['felt', !s.felt], ['pen', !s.pen]].filter((x) => x[1]).map(([job]) => [job, count(outcome({ ...s, [job]: true }, id, weather, work))]).sort((a, b) => heads(b[1]) - heads(a[1]))[0] : null;
    if (made && heads(made[1]) >= 4) return tell(made[1], { job: made[0] });
    const others = PLACES.filter((p) => p.id !== id).map((p) => ({ id: p.id, ...count(outcome(s, p.id, weather, work)) })).filter((x) => x.damage <= was.damage + 0.5);
    const best = others.sort((a, b) => (cold ? heads(b) - heads(a) || b.cond - a.cond : b.cond - a.cond))[0];
    if (best && (cold ? heads(best) >= 4 : best.cond - was.cond >= 5)) return tell(best, { place: best.id });
    const kinder = was.damage > 0 && others.filter((x) => x.damage === 0 && (cold ? heads(x) >= -3 : x.cond >= was.cond - 4)).sort((a, b) => b.cond - a.cond)[0];
    return kinder ? { place: kinder.id, kind: 'half', gain: 0 } : null;
  }

  /** Move to a place and live there for the season. Returns what happened. */
  function move(s, id, work) {
    if (s.over) throw new Error('The game is over');
    const season = seasonOf(s);
    const weather = s.plan[s.turn].weather;
    const o = outcome(s, id, weather, work);
    const lesson = hindsight(s, id, weather, work);
    const read = s.known.includes(signOf(s).id); // could the family read the sign before it moved?
    const before = { herd: { ...s.herd }, cond: s.cond, soil: s.land[id].soil, land: landHealth(s.land), hay: s.hay, rest: s.land[id].rest };

    for (const p of PLACES) {
      const l = s.land[p.id];
      if (p.id === id) continue;
      if (o.otor && p.id === o.otor.to) {
        l.grass = o.otor.avail - o.otor.eaten;
        l.soil = clamp(l.soil + (o.otor.damage > 0 ? -o.otor.damage : 0.3), 5, 100);
        l.rest = 0;
        continue;
      }
      l.grass = Math.min(p.fert * l.soil, l.grass * wither(season) + growth(p, l.soil, season, weather));
      l.rest += 1;
      l.soil = Math.min(100, l.soil + (l.rest >= 3 ? 0.65 : 0.3));
    }
    const here = s.land[id];
    here.grass = Math.max(0, o.avail - o.eaten - o.cut * BUNDLE);
    here.soil = clamp(here.soil + o.soilChange, 5, 100);
    here.rest = 0;

    const lost = {};
    const born = {};
    for (const k of KINDS) {
      lost[k] = o.cover && k === 'camel' ? 0 : Math.min(s.herd[k], Math.round(s.herd[k] * o.lossRate * FRAIL[k]));
      born[k] = Math.round((s.herd[k] - lost[k]) * BIRTHS[k] * o.birthRate);
      s.herd[k] += born[k] - lost[k];
    }
    s.cond = Math.round(o.cond);
    s.hay += o.cut + o.help + o.cashmere + o.curd - o.hay - o.feed;
    const warm = season === 'winter' && Boolean(s.felt);
    if (o.shear) s.felt = true;
    if (season === 'winter') s.felt = s.pen = false; // worn out by spring
    if (o.airag) s.airag = true; else if (season === 'autumn') s.airag = false;
    if (o.pen) s.pen = true;
    if (o.rope) s.rope = true;

    // What the family learned: by living through it, a sign is understood too.
    const fresh = [];
    const note = (what) => learn(s, what) && fresh.push(what);
    if (season !== 'autumn') note(signOf(s).id);
    note('unesco');
    if (o.damage > 0 || s.turn >= 2) note('half');
    if (o.otor || (season === 'autumn' && o.far >= 2)) note('otor');
    if (o.cut) note('meadow');
    if (season === 'spring') note('young');
    if (season === 'winter') note('camp');
    if (['white', 'black', 'cold'].includes(weather)) note(weather);
    if (o.digs) note('horse');
    if (o.airag) note('airag');
    if (o.rope) note('stallion');
    if (season === 'spring') note(s.turn < 4 ? 'reserve' : 'tender');
    if (here.soil < 45) note('soil');

    const report = {
      ...o, turn: s.turn, year: yearOf(s), before, lost, born, warm, fresh, lesson,
      after: { herd: { ...s.herd }, cond: s.cond, soil: here.soil, land: landHealth(s.land), hay: s.hay },
    };
    const count = (some) => KINDS.reduce((n, k) => n + some[k], 0);
    (s.log ||= []).push({
      turn: s.turn, id, weather, read, herd: heads(s.herd), born: count(born), lost: count(lost), sold: s.traded || 0, cond: s.cond,
      soil: here.soil - before.soil, over: o.damage > 0, cut: o.cut + o.help, cashmere: o.cashmere, curd: o.curd, used: o.hay + o.feed, otor: Boolean(o.otor), felt: o.shear,
    });
    s.traded = 0;
    s.at = id;
    s.trail.push(id);
    s.sold = false;
    s.camp = null;
    s.turn += 1;
    if (s.turn % 4 === 0) s.calls = CALLS_PER_YEAR;
    s.over = ending(s);
    s.trouble = s.over === 'lost' ? null : troubleAt(s, report.turn, weather);
    return report;
  }
  const ending = (s) => (units(s.herd) < units(START) * 0.12 ? 'lost' : s.turn >= TURNS ? 'done' : null);

  // ---------- trouble at the new camp ----------
  // Each has two ways out. Which is the better one depends on the place, the herd and the hay.
  const TROUBLES = {
    ice: {
      chop: (s, place) => (place.water >= 2 ? { well: true, cond: -1 } : { cond: -7 }),
      well: (s, place) => (place.water < 2 ? { well: true, cond: -2 } : { cond: -5 }),
    },
    snow: {
      horses: (s) => (s.herd.horse >= DIGGERS ? { well: true, cond: -1 } : { cond: -8 }),
      hay: (s) => (s.hay >= 2 ? { well: true, cond: 2, hay: -2 } : { cond: -6, hay: -s.hay }),
    },
    dust: {
      pen: (s) => (s.hay >= 1 ? { well: true, cond: 0, hay: -1 } : { cond: -6 }),
      lee: (s, place) => (place.shelter >= 2 ? { well: true, cond: -1 } : { cond: -5, lost: 0.03 }),
    },
    wolf: {
      watch: () => ({ well: true, cond: -2 }),
      dogs: (s, place) => (['steppe', 'gobi', 'valley'].includes(place.zone) ? { well: true, cond: 0 } : { cond: -1, lost: 0.03 }),
    },
    calf: {
      song: () => ({ well: true, cond: -1, calf: 1 }),
      hand: (s) => (s.hay >= 1 ? { well: true, cond: 0, hay: -1, calf: 1 } : { cond: 0 }),
    },
  };
  /** A hard season always brings its own trouble, a kind one only now and then. The first move is free of it. */
  function troubleAt(s, turn, weather) {
    if (turn < 1) return null;
    const always = { black: 'ice', cold: 'ice', white: 'snow', storm: 'dust' }[weather];
    if (always) return always;
    const chance = randomFrom(s.seed + turn * 7919)();
    if (SEASONS[turn % 4] === 'spring') return s.herd.camel > 0 && chance < 0.7 ? 'calf' : null;
    return s.herd.sheep >= 20 && chance < 0.5 ? 'wolf' : null;
  }
  /** Answer the trouble. The line of the season in the log takes in what it changed. */
  function face(s, way, stars = 0) {
    const id = s.trouble;
    if (!TROUBLES[id]?.[way]) return null;
    s.acts?.push(['face', way, stars]);
    const o = { well: false, cond: 0, hay: 0, lost: 0, calf: 0, ...TROUBLES[id][way](s, byId[s.at]) };
    if (id === 'dust' && s.rope) { o.cond = Math.min(0, o.cond + 3); o.lost = 0; s.rope = false; } // everything was tied down
    const lost = Object.fromEntries(KINDS.map((k) => [k, o.lost && ['sheep', 'goat'].includes(k) ? Math.ceil(s.herd[k] * o.lost) : 0]));
    const born = Object.fromEntries(KINDS.map((k) => [k, k === 'camel' ? o.calf : 0]));
    const before = s.cond;
    for (const k of KINDS) s.herd[k] += born[k] - lost[k];
    s.cond = clamp(s.cond + o.cond + (stars >= 3 ? SKILL : 0), 8, 100);
    s.hay += o.hay;
    s.trouble = null;
    s.over = ending(s);
    const fresh = [];
    for (const what of { dust: ['dust'], wolf: ['wolf'], calf: ['coax'], snow: way === 'horses' && o.well ? ['horse'] : [] }[id] || []) if (learn(s, what)) fresh.push(what);
    const last = s.log?.[s.log.length - 1];
    if (last) Object.assign(last, { herd: heads(s.herd), born: last.born + heads(born), lost: last.lost + heads(lost), cond: s.cond, used: last.used - o.hay, trouble: id, well: o.well });
    return { id, way, well: o.well, cond: s.cond - before, hay: o.hay, lost, born, fresh };
  }

  /** In autumn, before winter: trade animals for hay, ten at a time. */
  function sell(s, sheepTens, goatTens) {
    s.acts?.push(['sell', sheepTens, goatTens]);
    const tens = (n) => Math.max(0, Math.floor(n / 10));
    const sheep = 10 * clamp(sheepTens, 0, tens(s.herd.sheep - 10));
    const goat = 10 * clamp(goatTens, 0, tens(s.herd.goat));
    s.herd.sheep -= sheep;
    s.herd.goat -= goat;
    s.hay += (sheep + goat) / 10;
    s.traded = (s.traded || 0) + sheep + goat;
    s.sold = true;
    learn(s, 'goat');
    learn(s, 'bod');
  }

  /**
   * Plays a finished game again from its beginning, so that the server need not believe a score.
   * Returns the game at its end, or null if it could not have been played like this.
   */
  function replay({ seed, known, acts }) {
    const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
    const real = (id) => SIGNS.some((x) => x.id === id) || FACTS.some((x) => x.id === id);
    if (!int(seed, 0, 0xffffffff) || !Array.isArray(known) || !known.every(real) || new Set(known).size < known.length) return null;
    if (!Array.isArray(acts) || acts.length > MOST_ACTS || !acts.every(Array.isArray)) return null;
    const s = newGame(seed, known);
    const can = {
      guess: (weather) => !s.camp && seasonOf(s) !== 'winter' && guess(s, weather),
      call: () => !s.camp && call(s),
      arrive: (id) => !s.camp && PLACES.some((p) => p.id === id) && arrive(s, id),
      labour: (job, value, stars) => s.camp && job !== 'trade' && (value === true || int(value, 1, MOST_FEED)) && int(stars, 0, 3) && labour(s, job, value, stars),
      sell: (sheep, goat) => s.camp && seasonOf(s) === 'autumn' && int(sheep, 0, 999) && int(goat, 0, 999) && (sell(s, sheep, goat), true),
      leave: () => s.camp && leave(s),
      face: (way, stars) => Object.hasOwn(TROUBLES[s.trouble] || {}, way) && int(stars, 0, 3) && face(s, way, stars),
    };
    for (const [name, ...rest] of acts) {
      if (s.trouble ? name !== 'face' : s.over) return null; // a trouble comes before anything else, and nothing after the end
      if (!Object.hasOwn(can, name) || !can[name](...rest)) return null;
    }
    return s.over && !s.trouble ? s : null;
  }

  /** The three years looked back on. Null for a game saved before the seasons were written down. */
  function account(s) {
    const log = s.log || [];
    if (!log.length || log.length !== s.turn) return null;
    const total = (key) => log.reduce((n, x) => n + (x[key] || 0), 0);
    const most = (key) => log.reduce((best, x) => (x[key] > (best ? best[key] : 0) ? x : best), null);
    const winters = log.filter((x) => x.turn % 4 === 2);
    const winterLost = winters.reduce((n, x) => n + x.lost, 0);
    const [over, blind] = [log.filter((x) => x.over).length, log.filter((x) => !x.read).length];
    // What to try next time, the weightiest first.
    const advice = [];
    if (winterLost >= 30) advice.push(['winter', winterLost]);
    if (over >= 4) advice.push(['over', over]);
    if (s.hay >= 5) advice.push(['hay', s.hay]);
    if (blind >= 4) advice.push(['blind', blind]);
    if (!log.some((x) => x.otor)) advice.push(['otor', 0]);
    if (!log.some((x) => x.cut)) advice.push(['cut', 0]);
    return {
      log, born: total('born'), lost: total('lost'), sold: total('sold'), cut: total('cut'), cashmere: total('cashmere'), curd: total('curd'), used: total('used'),
      bestBirth: most('born'), worstLoss: most('lost'), faced: log.filter((x) => x.trouble).length, well: log.filter((x) => x.well).length, asked: s.asked || 0, right: s.right || 0, longest: s.longest || 0, stars: s.stars || 0, deeds: s.deeds || 0, rested: log.length - over, read: log.length - blind, advice: advice.slice(0, 3),
    };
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
    // One number out of 1000: land 400, herd 400, and 200 for what is in the notebook.
    const points = { land: landScore * 4, herd: herdScore * 4, known: Math.round((200 * s.known.length) / (SIGNS.length + FACTS.length)) };
    return { landScore, herdScore, land, startLand: START_LAND, size, title, learned: s.learned.length, points, total: points.land + points.herd + points.known };
  }

  return {
    SEASONS, YEARS, TURNS, KINDS, START, START_LAND, BUNDLE, GOOD_GOATS, CALLS_PER_YEAR, MOST_CUT, MOST_FEED, SKILL,
    newGame, seasonOf, yearOf, signOf, units, heads, goatShare, landHealth, distance,
    believed, outcome, forecast, call, meanings, guess, praise, arrive, jobs, labour, leave, move, face, TROUBLES, sell, replay, score, account, otorPlace, randomFrom, byId, signById,
  };
});
