// The counter and the feedback box, from the game to the pages that show them. Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const createCounter = require('../js/count.js');
const { TEXT } = require('../js/data.js');

const HOST = 'https://example.test';
/** A small stand-in for Cloudflare: the same SQL on Node's own SQLite, and a limiter that can be shut. */
function makeEnv({ open = true } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(__dirname, '../server/schema.sql'), 'utf8'));
  const statement = (sql, values = []) => ({
    bind: (...v) => statement(sql, v),
    all: async () => ({ results: db.prepare(sql).all(...values).map((row) => ({ ...row })) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
  });
  const env = {
    keys: [],
    DB: { prepare: (sql) => statement(sql), batch: (list) => Promise.all(list.map((s) => s.run())) },
    LIMIT: { limit: async ({ key }) => { env.keys.push(key); return { success: open }; } },
    rows: () => db.prepare('SELECT day, event, n FROM counts ORDER BY day, event').all().map((row) => ({ ...row })),
  };
  return env;
}
const post = (body, headers = {}) => new Request(`${HOST}/count`, { method: 'POST', body, headers: { origin: HOST, 'cf-connecting-ip': '203.0.113.7', ...headers } });
const noon = Date.parse('2026-12-27T12:00:00+08:00');
const server = import('../server/worker.mjs');

test('counts events by the day in Ulaanbaatar', async () => {
  const { handle } = await server;
  const env = makeEnv();
  assert.equal((await handle(post('new start'), env, noon)).status, 204);
  assert.equal((await handle(post('new start'), env, Date.parse('2026-12-27T23:59:59+08:00'))).status, 204);
  assert.equal((await handle(post('back start'), env, Date.parse('2026-12-28T00:00:00+08:00'))).status, 204);
  assert.equal((await handle(post('first-master'), env, Date.parse('2026-12-28T00:05:00+08:00'))).status, 204);
  assert.deepEqual(env.rows(), [
    { day: '2026-12-27', event: 'new', n: 2 }, { day: '2026-12-27', event: 'start', n: 2 },
    { day: '2026-12-28', event: 'back', n: 1 }, { day: '2026-12-28', event: 'first-master', n: 1 }, { day: '2026-12-28', event: 'start', n: 1 },
  ]);
});

test('refuses anything the game itself would not send, and stores nothing then', async () => {
  const { handle } = await server;
  const env = makeEnv();
  const status = async (request, e = env) => (await handle(request, e, noon)).status;
  for (const bad of ['', ' ', 'hello', 'new new', 'new start first-master', 'new  start', "start'; DROP TABLE counts", 'first-', 'constructor', 'x'.repeat(90)]) assert.equal(await status(post(bad)), 400, bad);
  assert.equal(await status(post(`start ${'x'.repeat(500)}`)), 400);
  assert.equal(await status(post('start', { origin: 'https://elsewhere.test' })), 403);
  assert.equal(await status(new Request(`${HOST}/count`, { method: 'POST', body: 'start' })), 403);
  assert.equal(await status(new Request(`${HOST}/count`)), 405);
  assert.equal(await status(post('start'), makeEnv({ open: false })), 429);
  assert.deepEqual(env.rows(), []);
});

test('the page shows the totals, and an unknown address leads back to the game', async () => {
  const { handle } = await server;
  const env = makeEnv();
  const page = async (path = '/stats', time = noon) => { const r = await handle(new Request(HOST + path), env, time); return [r.status, await r.text()]; };
  assert.match((await page())[1], /хэн ч тоглоогүй/);
  for (const [events, times] of [['new start', 7], ['start', 2], ['first-master', 1], ['first-lost', 3], ['later-middle', 2]]) for (let i = 0; i < times; i++) await handle(post(events), env, noon);
  let [status, text] = await page();
  assert.equal(status, 200);
  assert.match(text, /<b>7<\/b> хүн тоглосон/);
  assert.match(text, /Эхэлсэн тоглолт<\/dt><dd>9</);
  assert.match(text, /Дуусгасан тоглолт<\/dt><dd>6</);
  assert.match(text, /Анхны тоглолт<\/dt>.*<b>1<\/b> \/ 4/);
  assert.match(text, /Дараагийн тоглолтууд<\/dt>.*<b>2<\/b> \/ 2/);
  assert.doesNotMatch(text, /<figure>/); // one day is not a chart yet
  await handle(post('back start'), env, noon + 24 * 3600e3);
  [, text] = await page('/stats', noon + 24 * 3600e3);
  assert.match(text, /<figure>/);
  assert.match(text, /Дахин ирсэн<\/dt><dd>1</);
  assert.doesNotMatch(text, /NaN|undefined|Infinity/);
  [status, text] = await page('/wp-admin');
  assert.equal(status, 404);
  assert.match(text, /href="\/"/);
});

const message = { text: 'Их гоё тоглоом', lang: 'mn', look: 1, screen: 'camp', turn: 5 };
const write = (body, headers = {}) => new Request(`${HOST}/feedback`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify({ ...message, ...body }), headers: { origin: HOST, 'cf-connecting-ip': '203.0.113.7', ...headers } });

test('only someone with the key can read what players wrote', async () => {
  const { handle } = await server;
  const env = Object.assign(makeEnv(), { FEEDBACK_KEY: 'a-long-key' });
  const read = async (query, e = env) => { const r = await handle(new Request(`${HOST}/feedback${query}`), e, noon); return [r.status, await r.text()]; };
  assert.match((await read('?key=a-long-key'))[1], /ирээгүй/);
  assert.equal((await handle(write({}), env, noon)).status, 204);
  assert.equal((await handle(write({ text: ' <script>alert("x")</script>&\n99 ', lang: 'en', look: 2, screen: 'title', turn: null }), env, noon)).status, 204);
  const [status, page] = await read('?key=a-long-key');
  assert.equal(status, 200);
  assert.match(page, /сэтгэгдэл: 2</);
  assert.match(page, /Их гоё тоглоом<\/p><small>2026-12-27 12:00, 2-р жилийн намар, 1-р загвар</);
  assert.match(page, /нүүр хуудас, 2-р загвар, англиар/);
  assert.doesNotMatch(page, /<script/);
  assert.ok(page.indexOf('alert') < page.indexOf('Их гоё')); // the newest first
  for (const query of ['', '?key=', '?key=wrong', '?key=a-long-keyy']) {
    const [code, text] = await read(query);
    assert.equal(code, 404, query);
    assert.doesNotMatch(text, /Их гоё/);
  }
  assert.equal((await read('?key=undefined', makeEnv()))[0], 404); // no key set yet: shut
  assert.equal((await read('', makeEnv()))[0], 404);
});

test('feedback the game would not send is not stored, and a flood stops', async () => {
  const { handle } = await server;
  const { LONGEST, MOST_A_DAY } = await import('../server/feedback.mjs');
  const env = Object.assign(makeEnv(), { FEEDBACK_KEY: 'k' });
  const status = async (request, e = env, time = noon) => (await handle(request, e, time)).status;
  for (const bad of ['', 'hello', 'null', '[]', { text: '  ' }, { text: 5 }, { text: 'x'.repeat(LONGEST + 1) }, { lang: 'fr' }, { look: 3 }, { screen: 'x' }, { turn: 12 }, { turn: 1.5 }, { turn: '1' }]) assert.equal(await status(write(bad)), 400, JSON.stringify(bad).slice(0, 40));
  assert.equal(await status(write({}, { origin: 'https://elsewhere.test' })), 403);
  assert.equal(await status(write({}, { 'content-length': '9000' })), 413);
  assert.equal(await status(write({}), makeEnv({ open: false })), 429);
  assert.match(await (await handle(new Request(`${HOST}/feedback?key=k`), env, noon)).text(), /ирээгүй/);
  assert.equal(await status(write({ text: 'ү'.repeat(LONGEST) })), 204);
  for (let i = 1; i < MOST_A_DAY; i++) assert.equal(await status(write({})), 204);
  assert.equal(await status(write({})), 429);
  assert.equal(await status(write({}), env, noon + 24 * 3600e3), 204); // open again the next day
});

test('the box in the page holds as much as the server takes', async () => {
  const { LONGEST } = await import('../server/feedback.mjs');
  assert.match(readFileSync(join(__dirname, '../index.html'), 'utf8'), new RegExp(`id="feedback-text"[^>]*maxlength="${LONGEST}"`));
});

test('the chart covers every day, even those without players, and at most thirty', async () => {
  const { summarize } = await import('../server/stats.mjs');
  const rows = [{ day: '2026-12-27', event: 'new', n: 5 }, { day: '2026-12-30', event: 'back', n: 2 }, { day: '2026-12-30', event: 'new', n: 1 }];
  assert.deepEqual(summarize(rows, '2026-12-31').days.map((d) => d.players), [5, 0, 0, 3, 0]);
  const late = summarize(rows, '2027-03-01').days;
  assert.equal(late.length, 30);
  assert.equal(late.at(-1).day, '2027-03-01');
  assert.equal(summarize(rows, '2027-03-01').people, 6); // the total still holds everyone
});

/** One browser: what it keeps, what day it thinks it is, and whether it has a network. */
function browser() {
  const b = { kept: {}, day: '2026-12-27', online: true, sent: [] };
  b.store = { read: (k) => b.kept[k] ?? null, write: (k, v) => { b.kept[k] = v; } };
  b.open = () => createCounter(b.store, async (events) => { if (b.online) b.sent.push(events.join(' ')); return b.online; }, () => b.day);
  return b;
}

test('one browser is one person, however often it plays', async () => {
  const b = browser();
  let c = b.open();
  await Promise.all([c.start(), c.start()]); // two quick presses
  await c.end('lost');
  await c.start();
  await c.end('master');
  c = b.open(); // the page is loaded again
  await c.resume();
  await c.start();
  b.day = '2026-12-28';
  await c.resume();
  await c.resume();
  assert.deepEqual(b.sent, ['new start', 'start', 'first-lost', 'start', 'later-master', 'start', 'back']);
});

test('someone who began without a network is counted when it is back', async () => {
  const b = browser();
  const c = b.open();
  b.online = false;
  await c.start();
  assert.equal(b.kept.seen, undefined);
  b.online = true;
  await c.end('middle');
  assert.deepEqual(b.sent, ['new first-middle']);
  assert.equal(b.kept.seen, '2026-12-27');
});

test('everything the game can send is something the server counts', async () => {
  const { EVENTS, TITLES } = await server;
  assert.deepEqual([...TITLES].sort(), Object.keys(TEXT.mn.end).sort());
  const b = browser();
  for (const title of TITLES) { const c = b.open(); await c.start(); await c.end(title); await c.start(); await c.end(title); b.kept = {}; }
  for (const events of b.sent) for (const e of events.split(' ')) assert.ok(EVENTS.has(e), e);
});
