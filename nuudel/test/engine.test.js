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
    for (const lang of ['mn', 'en']) assert.ok(x[lang].length === 2 && x[lang].every((s) => s.length > 2), `${x.id} ${lang}`);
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
      const r = E.move(g, ids[Math.floor(rnd() * 12)]);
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
