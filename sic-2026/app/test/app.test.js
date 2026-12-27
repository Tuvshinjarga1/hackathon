import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { handle } from '../src/app.js';
import { LANGS, PHRASES } from '../src/catalog.js';
import { openDatabase } from '../src/d1-node.js';
import { TEXT_ROWS, formatDate, latin, pickLang } from '../src/i18n.js';
import { TAMGA_COUNT, tamgaFor, tamgaSvg } from '../public/tamga.js';

const ORIGIN = 'https://tamga.test';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(500).fill(7)]);
const WAV = new Uint8Array([...'RIFF\0\0\0\0WAVEfmt '].map((c) => c.charCodeAt(0)).concat(Array.from({ length: 1000 }, (_, i) => i % 251)));
let env;

before(() => {
  env = { DB: openDatabase(':memory:', readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')), ADMIN_KEY: 'team' };
});

const get = (path, headers = {}) => handle(new Request(ORIGIN + path, { headers }), env);
function post(path, fields = {}, headers = {}) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value instanceof Uint8Array) body.append(name, new Blob([value]), 'file');
    else body.append(name, value);
  }
  return handle(new Request(ORIGIN + path, { method: 'POST', body, headers: { origin: ORIGIN, ...headers } }), env);
}
const count = async (table) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;

const MAKER = { name: 'Тест Урч', place: 'arkhangai', soum: 'Их тамир', craft: 'felt', since: '1998', contact: '99001122', consent: 'yes' };
const ITEM = { title: 'Олбог', story: 'Ээжээсээ сурсан.', material: 'sheep', hours: '14.5', price: '85,000', count: '2', photo: JPEG, audio: WAV };

async function join(fields = {}) {
  const response = await post('/new', { ...MAKER, ...fields });
  assert.equal(response.status, 303);
  return response.headers.get('location').split('?')[0];
}
async function addItem(home, fields = {}) {
  const response = await post(`${home}/item`, { ...ITEM, ...fields });
  assert.equal(response.status, 303);
  const path = response.headers.get('location');
  const { results: tags } = await env.DB.prepare('SELECT * FROM tags WHERE item_id = ? ORDER BY rowid').bind(Number(path.split('/').pop())).all();
  return { path, tags };
}

test('a piece goes from the maker to a buyer and the order comes back', async () => {
  const home = await join();
  const { path, tags } = await addItem(home);
  assert.equal(tags.length, 2);
  const [{ code, pin }, spare] = tags;

  const page = await (await get(`/t/${code}?lang=ko`)).text();
  assert.match(page, /<html lang="ko">/);
  assert.match(page, /Ээжээсээ сурсан\./);
  assert.match(page, /아직 번역되지 않았습니다/);
  assert.match(page, /14\.5시간/);
  assert.ok(!page.includes(MAKER.contact), 'the maker\'s phone is never public');
  assert.ok(!page.includes(pin), 'the secret code is never on the page');

  assert.equal((await post(`/t/${code}/scans`)).status, 204);
  assert.equal((await post(`/t/${code}/plays`)).status, 204);

  const wrong = await post(`/t/${code}/claim?lang=en`, { name: 'Mina', city: 'Seoul', pin: pin === '0000' ? '1111' : '0000' });
  assert.equal(wrong.status, 422);
  assert.match(await wrong.text(), /does not match this tag/);

  const right = await post(`/t/${code}/claim?lang=en`, { name: 'Mina', city: 'Seoul', pin });
  assert.equal(right.headers.get('location'), `/t/${code}?lang=en&done=claim#home`);
  const second = await post(`/t/${code}/claim?lang=en`, { name: 'Bob', city: 'Berlin', pin });
  assert.equal(second.status, 409);
  const claimed = await second.text();
  assert.match(claimed, /This piece has a home/);
  assert.match(claimed, /Seoul/);
  assert.match(claimed, /≈ 2,350 km/);
  assert.ok(!claimed.includes('Mina'), 'the owner\'s name is for the maker only');

  await post(`/t/${code}/note?lang=en`, { kind: 'thanks', phrase: 'love', body: 'So warm!', name: 'Mina' });
  await post(`/t/${code}/note?lang=en`, { kind: 'order', body: 'Two more in grey', contact: 'mina@example.com' });
  await post(`/t/${spare.code}/note?lang=ja`, { kind: 'alert' });
  const dashboard = await (await get(home)).text();
  for (const part of [PHRASES.love.mn, 'So warm!', 'Two more in grey', 'mina@example.com', 'хуулбар байж магадгүй', 'Seoul', '2,350 км']) {
    assert.ok(dashboard.includes(part), part);
  }

  const print = await (await get(`${path}/print`)).text();
  assert.ok(print.includes(spare.code) && !print.includes(code), 'only free tags are printed');

  await post(`${path}/reset/${code}`);
  assert.equal((await post(`/t/${code}/claim`, { name: 'Bob', city: 'Berlin', pin })).status, 303);
});

test('two people registering the same piece at once: only one succeeds', async () => {
  const { tags } = await addItem(await join());
  const { code, pin } = tags[0];
  const answers = await Promise.all(['A', 'B', 'C', 'D'].map((name) => post(`/t/${code}/claim`, { name, city: 'Paris', pin })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [303, 409, 409, 409]);
});

test('ten wrong codes lock the tag, even for the right code, until the maker resets it', async () => {
  const { path, tags } = await addItem(await join());
  const { code, pin } = tags[0];
  const bad = pin === '1234' ? '4321' : '1234';
  for (let i = 0; i < 10; i++) assert.equal((await post(`/t/${code}/claim`, { name: 'X', city: 'Y', pin: bad })).status, 422);
  const locked = await post(`/t/${code}/claim?lang=en`, { name: 'X', city: 'Y', pin });
  assert.equal(locked.status, 429);
  assert.match(await locked.text(), /Too many wrong codes/);
  await post(`${path}/reset/${code}`);
  assert.equal((await post(`/t/${code}/claim`, { name: 'X', city: 'Y', pin })).status, 303);
});

test('names, stories and messages are escaped everywhere', async () => {
  const evil = '<script>alert(1)</script>"\'&';
  const home = await join({ name: evil, soum: evil });
  const { path, tags } = await addItem(home, { title: evil, story: evil });
  await post(`${path}/texts`, { title_en: evil, story_en: evil });
  await post(`/t/${tags[0].code}/note`, { kind: 'order', body: evil, contact: evil, name: evil });
  for (const url of [home, path, `${path}/print`, `/t/${tags[0].code}?lang=en`, `/t/${tags[0].code}?lang=mn`, `/new?name=${encodeURIComponent(evil)}`]) {
    const page = await (await get(url)).text();
    assert.ok(!page.includes('<script>alert'), url);
    assert.ok(page.includes('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&#39;&amp;'), url);
  }
});

test('translations stay marked as AI until a person has checked them', async () => {
  env.translate = async ({ title }) => Object.fromEntries(['en', 'ko', 'ja', 'zh', 'ru'].map((l) => [l, { title: `${title} ${l}`, story: `story ${l}` }]));
  const { path, tags } = await addItem(await join());
  assert.equal((await post(`${path}/translate`)).status, 303);
  delete env.translate;
  const url = `/t/${tags[0].code}?lang=en`;
  assert.match(await (await get(url)).text(), /Translated from Mongolian by AI\./);
  await post(`${path}/texts`, { title_en: 'Felt mat', story_en: 'From my mother.', checked_en: 'yes', title_ko: 'x', story_ko: 'y' });
  const checked = await (await get(url)).text();
  assert.match(checked, /Felt mat/);
  assert.match(checked, /Translated from Mongolian\.</);
  assert.match(await (await get(`/t/${tags[0].code}?lang=ko`)).text(), /AI가 번역/);
  assert.match(await (await get(`/t/${tags[0].code}?lang=ja`)).text(), /まだ翻訳されていません/, 'emptied texts are removed');
  assert.equal((await post(`${path}/translate`)).status, 503, 'no key: a clear answer');
  assert.equal((await post(`${path}/texts`, { title_en: 'only a title' })).status, 422);
});

test('files: ranges for iPhones, types from content, size limit', async () => {
  const { tags } = await addItem(await join());
  const tag = await env.DB.prepare('SELECT i.photo_id, i.audio_id FROM items i JOIN tags t ON t.item_id = i.id WHERE t.code = ?').bind(tags[0].code).first();
  const whole = await get(`/f/${tag.audio_id}`);
  assert.equal(whole.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(new Uint8Array(await whole.arrayBuffer()), WAV);
  const part = await get(`/f/${tag.audio_id}`, { range: 'bytes=0-1' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 0-1/${WAV.length}`);
  assert.equal((await part.arrayBuffer()).byteLength, 2);
  const tail = await get(`/f/${tag.audio_id}`, { range: 'bytes=-10' });
  assert.deepEqual(new Uint8Array(await tail.arrayBuffer()), WAV.slice(-10));
  assert.equal((await get(`/f/${tag.audio_id}`, { range: 'bytes=99999-' })).status, 416);
  assert.equal((await get(`/f/${tag.photo_id}`)).headers.get('content-type'), 'image/jpeg');

  const home = await join();
  const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  assert.equal((await post(`${home}/item`, { ...ITEM, photo: html })).status, 422);
  assert.equal((await post(`${home}/item`, { ...ITEM, audio: JPEG })).status, 422);
  const big = new Uint8Array(1_950_001).fill(1);
  big.set(JPEG);
  assert.equal((await post(`${home}/item`, { ...ITEM, photo: big })).status, 413);
});

test('requests from other sites are refused', async () => {
  const { tags } = await addItem(await join());
  const path = `/t/${tags[0].code}/note`;
  const order = { kind: 'order', body: 'x', contact: 'y' };
  assert.equal((await post(path, order, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await post(path, order, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await post(path, order, { origin: 'null' })).status, 403);
  assert.equal((await post(path, order, { 'sec-fetch-site': 'same-origin' })).status, 303);
});

test('editing keeps the printed tag, replaces only what was sent, and drops the old file', async () => {
  const { path, tags } = await addItem(await join());
  const id = Number(path.split('/').pop());
  const row = () => env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
  const old = await row();
  const blobs = await count('blobs');
  const { photo, audio, count: _, ...fields } = ITEM;
  assert.match(await (await get(`${path}/edit`)).text(), /value="Олбог"/);
  assert.equal((await post(`${path}/edit`, { ...fields, title: 'Шинэ нэр', price: '' })).status, 303);
  assert.deepEqual({ ...(await row()) }, { ...old, title: 'Шинэ нэр', price: null });
  assert.equal((await post(`${path}/edit`, { ...fields, audio: WAV })).status, 303);
  const edited = await row();
  assert.equal(edited.photo_id, old.photo_id);
  assert.notEqual(edited.audio_id, old.audio_id);
  assert.equal(await count('blobs'), blobs);
  assert.equal((await get(`/f/${old.audio_id}`)).status, 404);
  assert.equal((await get(`/t/${tags[0].code}`)).status, 200);
});

test('one maker cannot open or change another maker\'s piece', async () => {
  const { path } = await addItem(await join());
  const id = path.split('/').pop();
  const other = await join({ name: 'Өөр урч' });
  assert.equal((await get(`${other}/i/${id}`)).status, 404);
  assert.equal((await get(`${other}/i/${id}/edit`)).status, 404);
  assert.equal((await post(`${other}/i/${id}/edit`, ITEM)).status, 404);
  assert.equal((await post(`${other}/i/${id}/delete`)).status, 404);
  assert.equal((await get(path)).status, 200);
});

test('deleting removes the files too', async () => {
  const before = { blobs: await count('blobs'), tags: await count('tags'), makers: await count('makers') };
  const home = await join({ name: 'Устах Урч' });
  const { path } = await addItem(home);
  await addItem(home);
  assert.equal(await count('blobs'), before.blobs + 4);
  assert.equal((await post(`${path}/delete`)).status, 303);
  assert.equal(await count('blobs'), before.blobs + 2);
  assert.equal((await post(`${home}/delete`, { confirm: 'буруу' })).status, 422);
  assert.equal((await post(`${home}/delete`, { confirm: 'Устах Урч' })).status, 303);
  assert.deepEqual({ blobs: await count('blobs'), tags: await count('tags'), makers: await count('makers') }, before);
  assert.equal((await get(home)).status, 404);
});

test('every maker gets a different tamga', async () => {
  for (let i = 0; i < 12; i++) await join({ name: 'Болд' });
  const { results } = await env.DB.prepare('SELECT tamga FROM makers').all();
  assert.equal(new Set(results.map((r) => r.tamga)).size, results.length);
  const ids = new Set(Array.from({ length: 40_000 }, (_, i) => tamgaFor(`урч ${i}`, i % 9)));
  assert.equal(ids.size, TAMGA_COUNT);
  assert.equal(new Set([...ids].map((id) => tamgaSvg(id).match(/<path.*$/)[0])).size, TAMGA_COUNT, 'no two ids look the same');
});

test('team numbers leave out sample data and the buyer\'s contact', async () => {
  const numbers = async () => (await (await get('/stats?key=team')).text());
  const read = (page, name) => Number(new RegExp(`<dt>${name}</dt><dd>(\\d+)</dd>`).exec(page)[1]);
  const start = await numbers();
  const home = await join({ name: 'Жишээ', contact: '70000001' });
  const { tags } = await addItem(home);
  await post(`/t/${tags[0].code}/note`, { kind: 'order', body: 'x', contact: 'buyer@example.com' });
  await post(`/t/${tags[0].code}/scans`);
  const real = await numbers();
  assert.equal(read(real, 'Урч'), read(start, 'Урч') + 1);
  assert.equal(read(real, 'Захиалга'), read(start, 'Захиалга') + 1);
  assert.ok(real.includes('70000001') && !real.includes('buyer@example.com'));
  await env.DB.prepare('UPDATE makers SET is_sample = 1 WHERE key = ?').bind(home.split('/').pop()).run();
  const page = await numbers();
  for (const name of ['Урч', 'Бүтээл', 'Шошго', 'Уншуулсан', 'Захиалга']) assert.equal(read(page, name), read(start, name), name);
  assert.ok(!page.includes('70000001'));
  assert.equal((await get('/stats?key=wrong')).status, 404);
  assert.equal((await get('/stats')).status, 404);
});

test('consent says everything the law asks for, and the wording is recorded', async () => {
  env.TEAM = 'Туршилтын баг, 99112233';
  const form = await (await get('/new')).text();
  const needed = ['Ямар мэдээлэл', 'Юунд хэрэглэх', 'Нийтэд ил болох', 'Хэнд дамжих', 'Хугацаа', 'Хэрхэн цуцлах', 'Туршилтын баг, 99112233', 'Гадаад дахь'];
  for (const part of needed) assert.ok(form.includes(part), part);
  delete env.TEAM;
  assert.match(await (await get('/privacy')).text(), /тохируулаагүй байна/);
  const home = await join();
  const maker = await env.DB.prepare('SELECT consent_at, consent_version FROM makers WHERE key = ?').bind(home.split('/').pop()).first();
  assert.match(maker.consent_version, /^\d{4}-\d\d-\d\d$/);
  assert.ok(Date.now() - Date.parse(maker.consent_at) < 5000);
});

test('bad input gives clear answers, not crashes', async () => {
  for (const [field, value] of [['name', ''], ['place', 'mars'], ['place', 'constructor'], ['craft', ''], ['since', '1850'], ['contact', ''], ['consent', '']]) {
    assert.equal((await post('/new', { ...MAKER, [field]: value })).status, 422, `${field}=${value}`);
  }
  const home = await join();
  for (const [field, value] of [['price', '-5'], ['hours', 'abc'], ['count', '61'], ['count', '1.5'], ['story', 'x'.repeat(1201)]]) {
    assert.equal((await post(`${home}/item`, { ...ITEM, [field]: value })).status, 422, `${field}=${value.slice(0, 5)}`);
  }
  const json = await post('/new', { ...MAKER, name: '' }, { accept: 'application/json' });
  assert.deepEqual(await json.json(), { error: '«Нэр» хэсгийг бөглөнө үү.' });
  assert.equal((await get('/t/NOSUCH22?lang=ru')).status, 404);
  assert.equal((await get('/nothing')).status, 404);
  assert.equal((await handle(new Request(`${ORIGIN}/new`, { method: 'DELETE' }), env)).status, 405);
  const { tags } = await addItem(home);
  const failed = await post(`/t/${tags[0].code}/note?lang=en`, { kind: 'order', body: '', contact: 'a' });
  assert.equal(failed.status, 422);
  assert.match(await failed.text(), /That did not go through/);
  for (let i = 0; i < 20; i++) await post(`/t/${tags[0].code}/note`, { kind: 'thanks', phrase: 'love' });
  assert.equal((await post(`/t/${tags[0].code}/note`, { kind: 'thanks', phrase: 'love' })).status, 429);
  assert.equal((await post(`/t/${tags[0].code}/note`, { kind: 'thanks', phrase: 'constructor' })).status, 422);
});

test('texts are complete in all six languages', () => {
  const mayBeEmptyInMongolian = new Set(['by_ai', 'by_human', 'untranslated', 'thanks_body']);
  const names = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [key, row] of Object.entries(TEXT_ROWS)) {
    assert.equal(row.length, LANGS.length, key);
    row.forEach((s, i) => assert.ok(s || (LANGS[i] === 'mn' && mayBeEmptyInMongolian.has(key)), `${key} ${LANGS[i]}`));
    assert.equal(new Set(row.filter(Boolean).map(names)).size, 1, `${key}: same blanks in every language`);
  }
  assert.equal(pickLang(null, 'fr-FR,zh-TW;q=0.8,en;q=0.5'), 'zh');
  assert.equal(pickLang('ru', 'ko'), 'ru');
  assert.equal(pickLang('xx', ''), 'en');
  assert.equal(formatDate('2026-12-27T20:00:00.000Z', 'en'), '28 December 2026');
  assert.equal(latin('Түвшинжаргал'), 'Tuvshinjargal');
  assert.equal(latin('Баян-Өлгий, Цэцэгмаа'), 'Bayan-Ulgii, Tsetsegmaa');
});
