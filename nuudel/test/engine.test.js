// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/data.js');
const E = require('../js/engine.js');

const ids = D.PLACES.map((p) => p.id);
/** A game standing in a chosen season with chosen weather. */
function at({ turn = 0, weather, sign, ...rest } = {}) {
  const g = E.newGame(1);
  Object.assign(g, { turn }, rest);
  if (weather) g.plan[turn] = { weather, sign: sign || g.plan[turn].sign };
  return g;
}
const full = (g) => { for (const p of D.PLACES) g.land[p.id].grass = p.fert * p.soil * 0.9; return g; };

test('notebook ids are unique across signs and facts', () => {
  const all = [...D.SIGNS, ...D.FACTS].map((x) => x.id);
  assert.equal(new Set(all).size, all.length);
});

test('every place, sign and fact has words in both languages and a known source', () => {
  for (const x of [...D.PLACES, ...D.SIGNS, ...D.FACTS]) {
    for (const lang of ['mn', 'en']) assert.ok(x[lang].length === (lang === 'mn' && x.row !== undefined ? 3 : 2) && x[lang].every((s) => s.length > 2), `${x.id} ${lang}`);
    if (x.src) assert.ok(D.SOURCES[x.src], `${x.id} source`);
  }
  assert.equal(new Set(D.PLACES.map((p) => `${p.row},${p.col}`)).size, 12);
});

test('both languages have the same texts with the same blanks to fill', () => {
  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v]] : flat(v, `${at}${k}.`)));
  const blanks = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  const [mn, en] = [new Map(flat(D.TEXT.mn)), new Map(flat(D.TEXT.en))];
  assert.deepEqual([...mn.keys()].sort(), [...en.keys()].sort());
  for (const [key, text] of mn) assert.equal(blanks(text), blanks(en.get(key)), key);
});

test('the plan: a gentle first year, then two different dzuds, one dry summer and a storm', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const { plan } = E.newGame(seed);
    assert.equal(plan.length, 12);
    const of = (season) => [0, 1, 2].map((y) => plan[y * 4 + season].weather);
    assert.equal(of(2)[0], 'mild');
    assert.ok(['white', 'black', 'cold'].includes(of(2)[1]) && of(2)[1] !== of(2)[2] && of(2)[2] !== 'mild');
    assert.equal(of(0).filter((w) => w === 'drought').length, 1);
    assert.notEqual(of(0)[0], 'drought');
    assert.ok(of(3).includes('storm') && of(3)[0] === 'calm');
    // a sign never lies, and the sign of autumn is about the coming winter
    plan.forEach((p, i) => assert.equal(E.signById[p.sign].means, i % 4 === 1 ? plan[i + 1].weather : p.weather));
  }
});

test('leaving half lets soil recover, taking more wears it down', () => {
  const small = full(at({ turn: 1 }));
  small.herd = { sheep: 40, goat: 5, cow: 3, horse: 4, camel: 1 };
  const light = E.outcome(small, 'tal', 'calm');
  assert.ok(light.share < 0.5 && light.damage === 0 && light.soilChange > 0);
  const large = full(at({ turn: 1 }));
  large.herd = { sheep: 400, goat: 60, cow: 30, horse: 30, camel: 8 };
  const heavy = E.outcome(large, 'tal', 'calm');
  assert.ok(heavy.share > 0.5 && heavy.soilChange < 0);
});

test('many goats hurt the same pasture more', () => {
  const damage = (sheep, goat) => { const g = full(at({ turn: 1 })); g.herd = { ...g.herd, sheep, goat }; g.land.tal.grass = 30; return E.outcome(g, 'tal', 'calm').damage; };
  assert.ok(damage(100, 100) > damage(156, 20)); // the same appetite: 170 units
});

test('each dzud asks for a different camp', () => {
  const cond = (weather, id) => { const g = full(at({ turn: 6, sold: true, cond: 75 })); g.at = 'tolgod'; return E.outcome(g, id, weather).cond; };
  assert.ok(cond('black', 'nuur') > cond('black', 'uvur') && cond('black', 'mod') > cond('black', 'had'), 'water saves the herd in a black dzud');
  assert.ok(cond('cold', 'uvur') > cond('cold', 'tal') + 20, 'shelter saves it in a cold dzud');
  assert.ok(cond('white', 'zag') > cond('white', 'tsast'), 'little snow saves it in a white dzud');
});

test('the forecast never gives hidden weather away', () => {
  const g = full(at({ turn: 6, weather: 'black', sign: 'crown' }));
  assert.equal(E.believed(g), 'mild');
  assert.equal(E.forecast(g, 'uvur').parts.thirst, 0);
  assert.ok(E.call(g));
  assert.equal(E.believed(g), 'black');
  assert.ok(E.forecast(g, 'uvur').parts.thirst < 0);
});

test('two calls a year, and none for a sign you already know', () => {
  const g = E.newGame(5);
  assert.ok(E.call(g));
  assert.equal(E.call(g), false);
  assert.equal(g.calls, 1);
  E.move(g, 'tsast');
  assert.ok(E.call(g));
  E.move(g, 'tal');
  E.sell(g, 0, 0);
  E.move(g, 'uvur');
  assert.equal(E.call(g), false); // spring sign, but no calls left
  E.move(g, 'gol');
  assert.equal(g.calls, 2);
});

test('a sign can be read once a season: right goes into the notebook, wrong gives nothing away', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = E.newGame(seed);
    const { id, means } = E.signOf(g);
    const list = E.meanings(g);
    assert.ok(list.includes(means) && new Set(list).size === list.length && list.length >= 2);
    assert.deepEqual(list, E.meanings(g), 'the answers keep their order');
    assert.equal(E.guess(g, 'nonsense'), null);
    if (seed % 2) {
      assert.deepEqual(E.guess(g, means), { right: true, knew: false, streak: 1 });
      assert.ok(g.known.includes(id));
    } else {
      assert.equal(E.guess(g, list.find((m) => m !== means)).right, false);
      assert.ok(!g.known.includes(id) && g.streak === 0);
      assert.equal(E.believed(g), 'normal');
    }
    assert.equal(E.guess(g, means), null, 'one try');
    E.move(g, 'tsast');
    assert.ok(E.guess(g, E.signOf(g).means).right);
    for (const m of list) for (const season of ['summer']) assert.ok(D.TEXT.mn.weather[`${season}_${m}`]);
  }
});

test('work done well spares the herd a little, and never in winter', () => {
  const g = full(at({ turn: 0 }));
  const cond = (work) => E.outcome(g, 'gol', 'normal', work).cond;
  assert.equal(cond({ shear: true, hands: 1 }) - cond({ shear: true }), E.SKILL);
  assert.equal(cond({ shear: true, hands: 9 }) - cond({ shear: true }), E.SKILL * 3);
  const w = full(at({ turn: 2 }));
  assert.equal(E.outcome(w, 'gol', 'mild', { hands: 2 }).cond, E.outcome(w, 'gol', 'mild').cond);
  const faced = (stars) => E.face(at({ turn: 5, trouble: 'wolf' }), 'watch', stars).cond;
  assert.equal(faced(3) - faced(1), E.SKILL);
});

test('trading: ten animals make one bundle, and the last ten sheep stay', () => {
  const g = at({ turn: 2 });
  g.hay = 1;
  E.sell(g, 3, 2);
  assert.deepEqual([g.herd.sheep, g.herd.goat, g.hay, g.sold], [90, 20, 6, true]);
  E.sell(g, 99, 99);
  assert.deepEqual([g.herd.sheep, g.herd.goat], [10, 0]);
});

test('whole games keep every number sane, whatever the player does', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const rnd = E.randomFrom(seed * 7);
    const g = E.newGame(seed);
    while (!g.over) {
      if (E.seasonOf(g) === 'winter') E.sell(g, Math.floor(rnd() * 4), Math.floor(rnd() * 3));
      if (rnd() < 0.3) E.call(g);
      const r = E.move(g, ids[Math.floor(rnd() * 12)], { shear: rnd() < 0.5, comb: rnd() < 0.5, otor: rnd() < 0.5, cut: Math.floor(rnd() * 5), feed: Math.floor(rnd() * 6), milk: rnd() < 0.5, mare: rnd() < 0.5, pen: rnd() < 0.5, cover: rnd() < 0.5, mane: rnd() < 0.5 });
      for (const k of E.KINDS) assert.ok(Number.isInteger(g.herd[k]) && g.herd[k] >= 0);
      for (const id of ids) assert.ok(g.land[id].soil >= 5 && g.land[id].soil <= 100 && g.land[id].grass >= 0 && g.land[id].grass <= 100);
      assert.ok(g.cond >= 8 && g.cond <= 100 && g.hay >= 0 && Number.isInteger(g.hay));
      assert.ok(r.share >= 0 && r.share <= 1 && r.fed >= 0 && r.fed <= 1);
    }
    assert.ok(g.turn <= E.TURNS);
    const s = E.score(g);
    assert.ok([s.landScore, s.herdScore].every((n) => n >= 0 && n <= 100));
    assert.ok(D.TEXT.mn.end[s.title]);
    assert.throws(() => E.move(g, 'tal'));
  }
});

test('the same seed plays the same way, and a saved game carries on unchanged', () => {
  const a = E.newGame(77);
  const b = E.newGame(77);
  for (const id of ['tsast', 'tal', 'uvur', 'tolgod', 'nuur']) {
    E.move(a, id);
    E.move(b, id);
  }
  assert.deepEqual(a, b);
  const c = JSON.parse(JSON.stringify(a));
  assert.deepEqual(E.move(a, 'hyalgana'), E.move(c, 'hyalgana'));
  assert.deepEqual(a, c);
});

test('hay is cut from what the herd leaves, and counts against the half', () => {
  const g = full(at({ turn: 1 }));
  const plain = E.outcome(g, 'tal', 'calm');
  const cut = E.outcome(g, 'tal', 'calm', { cut: 2 });
  assert.equal(cut.cut, 2);
  assert.ok(cut.share > plain.share && cut.eaten === plain.eaten);
  assert.equal(E.outcome(g, 'tal', 'calm', { cut: 99 }).cut <= E.MOST_CUT, true);
  assert.equal(E.move(g, 'tal', { cut: 2 }).after.hay, 4);
  g.land.gol.grass = 0;
  assert.equal(E.outcome(Object.assign(g, { turn: 1 }), 'gol', 'calm', { cut: 3 }).cut, 0, 'nothing to cut on bare ground');
});

test('hay for the mothers brings more young, but only hay that is there', () => {
  const g = full(at({ turn: 3, hay: 3, cond: 45 }));
  const [none, some] = [E.outcome(g, 'gol', 'calm'), E.outcome(g, 'gol', 'calm', { feed: 9 })];
  assert.ok(some.young > none.young);
  assert.equal(some.feed, 3 - some.hay);
  assert.equal(E.move(g, 'gol', { feed: 9 }).after.hay, 0);
});

test('shearing and combing pay in good weather and hurt in bad', () => {
  const summer = full(at({ turn: 0 }));
  const cost = (g, id, weather, work) => E.outcome(g, id, weather).cond - E.outcome(g, id, weather, work).cond;
  assert.ok(cost(summer, 'gol', 'rain', { shear: true }) > cost(summer, 'gol', 'normal', { shear: true }));
  const spring = full(at({ turn: 3 }));
  assert.ok(cost(spring, 'uvur', 'storm', { comb: true }) > cost(spring, 'uvur', 'calm', { comb: true }));
  assert.equal(E.outcome(spring, 'uvur', 'calm', { comb: true }).cashmere, 3);
  assert.equal(E.outcome(spring, 'uvur', 'calm').cashmere, 0);
});

test('felt lasts one winter and halves the wind', () => {
  const g = E.newGame(3);
  E.move(g, 'tsast', { shear: true });
  assert.equal(g.felt, true);
  E.move(g, 'tal');
  const bare = E.outcome({ ...g, felt: false }, 'tal', 'cold').parts.wind;
  assert.equal(E.outcome(g, 'tal', 'cold').parts.wind, bare / 2);
  E.move(g, 'tal');
  assert.equal(g.felt, false);
});

test('an otor rests the camp and grazes a far pasture instead', () => {
  const g = full(at({ turn: 1 }));
  const [stay, go] = [E.outcome(g, 'uvur', 'calm'), E.outcome(g, 'uvur', 'calm', { otor: true })];
  assert.ok(go.share < stay.share && go.cond > stay.cond);
  assert.ok(E.distance('uvur', go.otor.to) >= 2);
  const before = g.land[go.otor.to].grass;
  E.move(g, 'uvur', { otor: true });
  assert.ok(g.land[go.otor.to].grass < before && g.land[go.otor.to].rest === 0);
  assert.ok(g.known.includes('otor'));
});

test('work belongs to its season', () => {
  const all = { shear: true, comb: true, cut: 3, feed: 4, otor: true };
  const got = [0, 1, 2, 3].map((turn) => { const o = E.outcome(full(at({ turn, hay: 9 })), 'gol', turn === 2 ? 'mild' : turn ? 'calm' : 'normal', all); return [o.shear, o.comb, o.cut > 0, o.feed > 0, Boolean(o.otor)].map(Number).join(''); });
  assert.deepEqual(got, ['10000', '00101', '00000', '01010']);
});

test('the total is the sum of its parts, out of 1000', () => {
  const g = E.newGame(9);
  while (!g.over) E.move(g, 'tolgod');
  const { points, total } = E.score(g);
  assert.equal(total, points.land + points.herd + points.known);
  g.known = [...D.SIGNS, ...D.FACTS].map((x) => x.id);
  assert.equal(E.score(g).points.known, 200);
});

test('the account at the end adds up, and an old saved game does without it', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = E.randomFrom(seed);
    const g = E.newGame(seed);
    while (!g.over) {
      if (E.seasonOf(g) === 'winter') E.sell(g, Math.floor(rnd() * 3), Math.floor(rnd() * 2));
      E.move(g, ids[Math.floor(rnd() * 12)], { cut: 2, comb: rnd() < 0.5, feed: 1, otor: rnd() < 0.3, milk: rnd() < 0.5, mane: rnd() < 0.5 });
    }
    const a = E.account(g);
    assert.equal(a.log.length, g.turn);
    assert.equal(E.heads(g.herd), E.heads(E.START) + a.born - a.lost - a.sold);
    assert.equal(g.hay, 2 + a.cut + a.cashmere + a.curd + Math.floor(a.sold / 10) - a.used);
    assert.ok(a.advice.length <= 3);
    for (const lang of ['mn', 'en']) for (const [key] of a.advice) assert.ok(D.TEXT[lang].acc.tip[key], key);
    delete g.log;
    assert.equal(E.account(g), null);
  }
});

test('every trouble has words for both ways out and for how each can go', () => {
  for (const lang of ['mn', 'en']) for (const [id, ways] of Object.entries(E.TROUBLES)) {
    const words = D.TEXT[lang].trouble[id];
    assert.ok(words.name && words.text, id);
    for (const way of Object.keys(ways)) {
      assert.equal(words[way].length, 2, `${id} ${way}`);
      for (const p of D.PLACES) for (const hay of [0, 5]) for (const horse of [2, 14]) {
        const g = at({ turn: 5, at: p.id, hay, trouble: id });
        g.herd.horse = horse;
        const f = E.face(g, way);
        assert.ok(words[way + (f.well ? 'Well' : 'Bad')], `${lang} ${id} ${way} ${f.well}`);
      }
    }
  }
});

test('the better way out depends on the place, the herd and the hay', () => {
  const well = (trouble, way, rest = {}) => { const { horse, ...more } = rest; const g = at({ turn: 5, trouble, ...more }); if (horse) g.herd.horse = horse; return E.face(g, way).well; };
  assert.ok(well('ice', 'chop', { at: 'gol' }) && !well('ice', 'well', { at: 'gol' }));
  assert.ok(well('ice', 'well', { at: 'shar' }) && !well('ice', 'chop', { at: 'shar' }));
  assert.ok(well('snow', 'horses') && !well('snow', 'horses', { horse: 3 }) && !well('snow', 'hay', { hay: 1 }));
  assert.ok(well('dust', 'lee', { at: 'had' }) && !well('dust', 'lee', { at: 'tal' }));
  assert.ok(well('wolf', 'dogs', { at: 'tal' }) && !well('wolf', 'dogs', { at: 'mod' }));
});

test('a dzud and a storm always bring trouble, the first move never does, and the account still adds up', () => {
  const met = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const rnd = E.randomFrom(seed);
    const g = E.newGame(seed);
    while (!g.over) {
      if (E.seasonOf(g) === 'winter') E.sell(g, 1, 1);
      const { weather } = E.move(g, ids[Math.floor(rnd() * 12)], { cut: 2, comb: rnd() < 0.5, feed: 1 });
      if (g.turn === 1) assert.equal(g.trouble, null);
      if (['white', 'black', 'cold', 'storm'].includes(weather) && g.over !== 'lost') assert.ok(g.trouble);
      if (!g.trouble) continue;
      met.add(g.trouble);
      const ways = Object.keys(E.TROUBLES[g.trouble]);
      assert.equal(E.face(g, 'nothing'), null);
      E.face(g, ways[Math.floor(rnd() * 2)]);
      assert.equal(g.trouble, null);
      assert.ok(g.hay >= 0 && g.cond >= 8 && g.cond <= 100 && E.KINDS.every((k) => g.herd[k] >= 0));
    }
    const a = E.account(g);
    assert.equal(E.heads(g.herd), E.heads(E.START) + a.born - a.lost - a.sold);
    assert.equal(g.hay, 2 + a.cut + a.cashmere + a.sold / 10 - a.used);
    assert.ok(a.well <= a.faced);
  }
  assert.deepEqual([...met].sort(), Object.keys(E.TROUBLES).sort());
});

test('the camp: every work of the season can be done once, or left', () => {
  const g = full(at({ turn: 0 }));
  E.arrive(g, 'tsast');
  assert.deepEqual(E.jobs(g).map((j) => [j.id, j.open]), [['shear', true], ['milk', true], ['mare', true]]);
  for (const [job, stars] of [['mare', 3], ['milk', 2], ['shear', 1]]) assert.ok(E.labour(g, job, true, stars));
  assert.deepEqual(E.jobs(g).map((j) => [j.stars, j.open]), [[1, false], [2, false], [3, false]]);
  assert.equal(E.labour(g, 'milk', true, 3), false, 'a work is done once');
  const saved = JSON.parse(JSON.stringify(g));
  assert.deepEqual(E.leave(g), E.leave(saved));
  assert.deepEqual([g.turn, g.camp, g.airag, g.felt], [1, null, true, true]);
  g.trouble = null;
  E.arrive(g, 'tal');
  assert.ok(E.jobs(g).find((j) => j.id === 'trade').free);
  E.labour(g, 'cut', 2);
  const { hay } = g;
  assert.equal(E.leave(g).help, 1, 'the guests of the summer help with the hay');
  assert.equal(g.hay, hay + 3);
  assert.equal(g.airag, false);
});

test('milk, a mended pen, covered camels and a horsehair rope each do their part', () => {
  const summer = full(at({ turn: 0 }));
  assert.ok(E.outcome(summer, 'gol', 'normal', { milk: true }).curd >= 1);
  assert.equal(E.outcome(full(at({ turn: 1 })), 'gol', 'calm', { milk: true }).curd, 0);
  const winter = (more, work) => E.outcome(full(at({ turn: 2, hay: 9, ...more })), 'tal', 'cold', work);
  assert.ok(winter({ pen: true }).parts.wind > winter({}).parts.wind);
  assert.ok(winter({}, { cover: true }).parts.work > winter({}).parts.work);
  const spring = (more) => E.outcome(full(at({ turn: 3, ...more })), 'tal', 'storm');
  assert.ok(spring({ rope: true }).parts.wind > spring({}).parts.wind);
});

test('what grandfather says would have been better really would have been', () => {
  let said = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const rnd = E.randomFrom(seed * 3);
    const g = E.newGame(seed);
    while (!g.over) {
      const before = JSON.parse(JSON.stringify(g));
      const id = ids[Math.floor(rnd() * 12)];
      const { lesson } = E.move(g, id);
      if (lesson?.kind !== 'lost') continue;
      said++;
      const lost = (s, to) => { const c = JSON.parse(JSON.stringify(s)); E.move(c, to); return c.log.at(-1).lost; };
      const other = lesson.place ? lost(before, lesson.place) : lost({ ...before, [lesson.job]: true }, id);
      assert.ok(lost(before, id) - other > 0, `seed ${seed} turn ${before.turn}`);
    }
  }
  assert.ok(said > 20);
});
