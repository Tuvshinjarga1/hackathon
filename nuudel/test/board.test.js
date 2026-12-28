// The board of the best herders, from the moves of a game to the line on the board. Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const E = require('../js/engine.js');
const D = require('../js/data.js');
const Names = require('../js/names.js');
const createBoard = require('../js/board.js');

const HOST = 'https://example.test';
const noon = Date.parse('2026-12-28T12:00:00+08:00');
const server = import('../server/worker.mjs');
const copy = (x) => JSON.parse(JSON.stringify(x));

/** A whole game with every kind of move in it, saved and opened again after each season. */
function play(seed, known = []) {
  const rnd = E.randomFrom(seed * 31);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  let g = E.newGame(seed, known);
  while (!g.over || g.trouble) {
    if (g.trouble) { E.face(g, pick(Object.keys(E.TROUBLES[g.trouble])), Math.floor(rnd() * 4)); continue; }
    if (rnd() < 0.3) E.call(g); else if (E.seasonOf(g) !== 'winter') E.guess(g, pick(E.meanings(g)));
    E.arrive(g, pick(D.PLACES).id);
    for (const j of E.jobs(g)) {
      if (rnd() < 0.4) continue;
      if (j.id === 'trade') E.sell(g, Math.floor(rnd() * 3), Math.floor(rnd() * 3));
      else E.labour(g, j.id, ['cut', 'feed'].includes(j.id) ? 1 + Math.floor(rnd() * 3) : true, Math.floor(rnd() * 4));
    }
    E.leave(g);
    g = copy(g);
  }
  return g;
}
const moves = (g) => copy({ seed: g.seed, known: g.began, acts: g.acts });
const total = (g) => E.score(g).total;

test('the moves of a game lead to the same end when they are played again', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const g = play(seed, seed % 3 ? [] : [D.SIGNS[0].id, D.FACTS[0].id]);
    g.acts.forEach(([name]) => seen.add(name));
    const again = E.replay(moves(g));
    assert.ok(again, `seed ${seed}`);
    assert.deepEqual(E.score(again), E.score(g));
    assert.deepEqual(again.herd, g.herd);
  }
  assert.deepEqual([...seen].sort(), ['arrive', 'call', 'face', 'guess', 'labour', 'leave', 'sell']);
});

test('a game that could not have been played is refused', () => {
  const g = play(7);
  const change = (f) => { const m = moves(g); f(m); return E.replay(m); };
  assert.ok(change(() => {}));
  const face = g.acts.findIndex(([name]) => name === 'face');
  for (const [what, f] of Object.entries({
    unfinished: (m) => m.acts.pop(),
    'after the end': (m) => m.acts.push(['call']),
    'a trouble left out': (m) => m.acts.splice(face, 1),
    'an unknown move': (m) => m.acts.unshift(['constructor']),
    'a move that is no list': (m) => m.acts.unshift('call'),
    'nowhere': (m) => { m.acts.find(([n]) => n === 'arrive')[1] = 'constructor'; },
    'a way out that is none': (m) => { m.acts[face][1] = 'constructor'; },
    'too many stars': (m) => { m.acts[face][2] = 9; },
    'two camps at once': (m) => m.acts.splice(m.acts.findIndex(([n]) => n === 'arrive'), 0, ['arrive', 'tal']),
    'known twice': (m) => { m.known = [D.SIGNS[0].id, D.SIGNS[0].id]; },
    'known that is not there': (m) => { m.known = ['toString']; },
    'no seed': (m) => { m.seed = '7'; },
    'too long': (m) => { m.acts = Array(301).fill(['call']); },
    'no moves': (m) => { delete m.acts; },
  })) assert.equal(change(f), null, what);
});

test('names are one short readable line', () => {
  assert.equal(Names.clean('  Бат \n  Болд '), 'Бат Болд');
  assert.equal(Names.clean('Үүрийн\u202e\u200b Ө'), 'Үүрийн Ө');
  assert.equal(Names.clean('я'.repeat(50)).length, Names.LONGEST);
  assert.equal(Names.clean(`a${'\u0301'.repeat(30)}`).length, 2);
  for (const none of ['', '   ', '...', '\u200b', '🙂', null, 5, {}]) assert.equal(Names.clean(none), '');
  for (const [lang, [first, second]] of Object.entries(Names.WORDS)) {
    for (const a of first) for (const b of second) assert.equal(Names.clean(`${a} ${b}`), `${a} ${b}`, lang);
    assert.match(Names.random(lang), /^\S+ \S+$/);
  }
  assert.match(readFileSync(join(__dirname, '../index.html'), 'utf8'), new RegExp(`id="board-name"[^>]*maxlength="${Names.LONGEST}"`));
});

function makeEnv({ open = true } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(__dirname, '../server/schema.sql'), 'utf8'));
  const statement = (sql, values = []) => ({
    bind: (...v) => statement(sql, v),
    all: async () => ({ results: db.prepare(sql).all(...values).map((row) => ({ ...row })) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  });
  return { db, DB: { prepare: (sql) => statement(sql) }, LIMIT: { limit: async () => ({ success: open }) } };
}
const id = (n) => n.toString(16).padStart(32, '0');
const ask = (body, headers = {}) => new Request(`${HOST}/board`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { origin: HOST, ...headers } });
const look = { id: null, name: null, game: null };

test('everyone has one line with the best score, under the newest name', async () => {
  const { handle } = await server;
  const env = makeEnv();
  let now = noon;
  const send = async (body) => { const r = await handle(ask(body), env, now++); return [r.status, r.status === 200 ? await r.json() : null]; };
  assert.deepEqual(await send(look), [200, { top: [], me: null }]);
  const games = [3, 4, 5, 6].map((seed) => play(seed)).sort((a, b) => total(a) - total(b));
  const [low, , , high] = games;
  assert.ok(total(low) < total(high));
  assert.deepEqual((await send({ id: id(1), name: 'Бат', game: moves(low) }))[1], { top: [{ name: 'Бат', score: total(low), me: true }], me: { rank: 1, score: total(low) } });
  await send({ id: id(1), name: 'Бат', game: moves(high) });
  await send({ id: id(1), name: 'Болд', game: moves(low) }); // a worse game changes the name only
  assert.deepEqual((await send(look))[1], { top: [{ name: 'Болд', score: total(high), me: false }], me: null });
  assert.deepEqual((await send({ id: id(1), name: 'Дорж', game: null }))[1].top[0].name, 'Дорж');
  assert.deepEqual((await send({ id: id(2), name: 'Сараа', game: null }))[1], { top: [{ name: 'Дорж', score: total(high), me: false }], me: null }); // a name alone is no line
  const [, tied] = await send({ id: id(2), name: 'Сараа', game: moves(high) });
  assert.deepEqual([tied.top.map((p) => p.name), tied.me.rank], [['Дорж', 'Сараа'], 2]); // the earlier one stands higher
  assert.equal(JSON.stringify(tied).includes(id(2)), false);
});

test('twenty are shown, and the player further down still learns the place', async () => {
  const { handle } = await server;
  const env = makeEnv();
  for (let n = 0; n < 30; n++) env.db.prepare('INSERT INTO players VALUES (?, ?, ?, ?)').run(id(n), `Малчин ${n}`, 900 - n * 10, n);
  const see = async (n) => (await handle(ask({ id: id(n), name: `Малчин ${n}`, game: null }), env, noon)).json();
  const far = await see(24);
  assert.equal(far.top.length, 20);
  assert.ok(!far.top.some((p) => p.me));
  assert.deepEqual(far.me, { rank: 25, score: 660 });
  assert.deepEqual((await see(19)).me, { rank: 20, score: 710 });
});

test('the board refuses what the game would not send, and stores nothing then', async () => {
  const { handle } = await server;
  const env = makeEnv();
  const good = { id: id(1), name: 'Бат', game: moves(play(3)) };
  const status = async (request, e = env) => (await handle(request, e, noon)).status;
  for (const bad of ['', 'null', '5', '{}', { ...good, id: 'x' }, { ...good, id: null }, { ...good, name: ' ' }, { ...good, name: 5 }, { ...good, game: 900 }]) assert.equal(await status(ask(bad)), 400, JSON.stringify(bad).slice(0, 60));
  for (const game of [{}, { score: 1000 }, { ...good.game, acts: [] }, { ...good.game, seed: good.game.seed + 1, acts: [['leave']] }]) assert.equal(await status(ask({ ...good, game })), 422);
  assert.equal(await status(ask(good, { origin: 'https://elsewhere.test' })), 403);
  assert.equal(await status(ask(good, { 'content-length': '20000' })), 413);
  assert.equal(await status(ask(good), makeEnv({ open: false })), 429);
  assert.equal(await status(new Request(`${HOST}/board`)), 405);
  assert.equal(env.db.prepare('SELECT COUNT(*) AS n FROM players').get().n, 0);
  assert.equal(await status(ask(good)), 200);
  for (let seed = 1; seed <= 300; seed++) assert.ok(JSON.stringify({ ...good, game: moves(play(seed)) }).length < 8000); // well under the limit
});

test('a game finished without a network waits, and only the best one', async () => {
  const kept = {};
  const store = { read: (k) => (k in kept ? copy(kept[k]) : null), write: (k, v) => { kept[k] = copy(v); } };
  const sent = [];
  let status = 0;
  const open = () => createBoard(store, async (body) => { sent.push(copy(body)); return { status, data: status === 200 ? { top: [], me: null } : null }; }, () => id(9));
  let b = open();
  await b.load();
  assert.deepEqual(sent.pop(), look); // looking alone says nothing about anyone
  const [low, high] = [play(3), play(4)].sort((x, y) => total(x) - total(y));
  b.finish(low, total(low));
  b.finish(high, total(high));
  b.finish(low, total(low));
  assert.equal(b.name, '');
  b.call('  ', 'Цовоо Унага');
  assert.equal(b.name, 'Цовоо Унага');
  assert.equal(await b.load(), null);
  assert.ok(b.waiting);
  b = open(); // the page is loaded again
  status = 200;
  assert.ok(await b.load());
  assert.deepEqual(sent.pop(), { id: id(9), name: 'Цовоо Унага', game: moves(high) });
  assert.ok(!b.waiting);
  b.call('Бат', 'x');
  await b.load();
  assert.deepEqual(sent.pop(), { id: id(9), name: 'Бат', game: null });
  b.finish({ seed: 1 }, 500); // saved before moves were written down
  assert.ok(!b.waiting);
  // a game the server cannot follow is dropped, not sent forever
  b.finish(low, total(low));
  status = 422;
  const before = sent.length;
  await b.load();
  assert.deepEqual([sent.length - before, b.waiting, sent.at(-1).game], [2, false, null]);
});
