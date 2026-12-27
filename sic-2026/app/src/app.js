// Routes. Uses only web-standard APIs, so it runs on Node and on Cloudflare Workers.
import { tamgaFor } from '../public/tamga.js';
import { CRAFTS, LANGS, MATERIALS, PHRASES, PLACES, STORY_LANGS, distanceKm } from './catalog.js';
import { pickLang, translator } from './i18n.js';
import { qrSvg } from './qr.js';
import { translateStory } from './translate.js';
import * as views from './views.js';

const MAX_BODY = 4_200_000;
const MAX_FILE = 1_950_000;
const MAX_PIN_FAILS = 10;
const MAX_NOTES_PER_DAY = 20;
const ALERT_TEXT = 'Худалдан авагч энэ тамгыг хуулбар байж магадгүй гэж мэдэгдлээ.';
export const SAMPLE_CODE = 'TAMGA222';

const HEADERS = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; " +
    "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- small helpers ----------

const now = () => new Date().toISOString();

const page = (markup, status = 200) =>
  new Response(String(markup), {
    status,
    headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });

const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const wantsJson = (request) => (request.headers.get('accept') || '').includes('application/json');

/** After a successful POST: a redirect for plain forms, JSON for fetch(). */
const done = (request, location) =>
  wantsJson(request)
    ? json({ location })
    : new Response(null, { status: 303, headers: { ...HEADERS, location } });

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // no look-alikes: 0/O, 1/I/L, U/V
function random(length, alphabet) {
  const limit = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length];
    }
  }
  return out;
}
const newCode = () => random(8, CODE_ALPHABET);
const newPin = () => random(4, '0123456789');
const newKey = () => random(26, 'abcdefghijkmnpqrstuvwxyz23456789');

function assertSameOrigin(request, url) {
  const site = request.headers.get('sec-fetch-site');
  const origin = request.headers.get('origin');
  const ok = site ? site === 'same-origin' : !origin || (origin !== 'null' && new URL(origin).host === url.host);
  if (!ok) throw new HttpError(403, 'Хүсэлтийг өөр сайтаас илгээсэн байна.');
}

async function readForm(request) {
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) throw new HttpError(413, 'Файл хэт том байна.');
  try {
    return await request.formData();
  } catch {
    throw new HttpError(400, 'Маягтыг уншиж чадсангүй.');
  }
}

function text(form, name, label, { max, optional = false, multiline = false }) {
  let value = form.get(name);
  value = typeof value === 'string' ? value.normalize('NFC').replace(/\r\n?/g, '\n').trim() : '';
  if (!multiline) value = value.replace(/\s+/g, ' ');
  if (!value && !optional) throw new HttpError(422, `«${label}» хэсгийг бөглөнө үү.`);
  if (value.length > max) throw new HttpError(422, `«${label}» хэт урт байна (${max} тэмдэгт хүртэл).`);
  return value;
}

function number(form, name, label, { min, max, integer = true }) {
  const value = text(form, name, label, { max: 20, optional: true }).replace(/[\s,₮]/g, '');
  if (!value) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || (integer && !Number.isInteger(n)) || n < min || n > max) {
    throw new HttpError(422, `«${label}» ${min}–${max} хооронд байна.`);
  }
  return n;
}

function choice(form, name, label, options) {
  const value = String(form.get(name) ?? '');
  if (!Object.hasOwn(options, value)) throw new HttpError(422, `«${label}» хэсгээс сонгоно уу.`);
  return value;
}

/** File type from its first bytes; the name and declared type are not trusted. */
function sniff(b) {
  const at = (i, s) => [...s].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && at(1, 'PNG')) return 'image/png';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(0, 'RIFF') && at(8, 'WAVE')) return 'audio/wav';
  if (at(4, 'ftyp') && !/hei|hev|mif1|avif/.test(String.fromCharCode(...b.slice(8, 12)))) return 'audio/mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (at(0, 'OggS')) return 'audio/ogg';
  if (at(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  return null;
}

async function storeFile(db, form, name, kind, label) {
  const file = form.get(name);
  if (!file || typeof file === 'string' || !file.size) return null;
  if (file.size > MAX_FILE) throw new HttpError(413, `${label} хэт том байна.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type?.startsWith(`${kind}/`)) throw new HttpError(422, `${label} танигдахгүй байна. Өөр файл сонгоно уу.`);
  const id = newKey();
  await db.prepare('INSERT INTO blobs (id, type, data) VALUES (?, ?, ?)').bind(id, type, bytes).run();
  return id;
}

const insertTags = (db, itemId, count) =>
  Array.from({ length: count }, () =>
    db
      .prepare('INSERT INTO tags (code, item_id, pin, created_at) VALUES (?, ?, ?, ?)')
      .bind(newCode(), itemId, newPin(), now())
  );

// ---------- lookups ----------

async function findMaker(ctx) {
  const maker = await ctx.db.prepare('SELECT * FROM makers WHERE key = ?').bind(ctx.params.key).first();
  if (!maker) throw new HttpError(404, 'Ийм хуудас алга. Хадгалсан холбоосоо шалгана уу.');
  return maker;
}

async function findItem(ctx, maker) {
  const item = await ctx.db
    .prepare('SELECT * FROM items WHERE id = ? AND maker_id = ?')
    .bind(Number(ctx.params.id), maker.id)
    .first();
  if (!item) throw new HttpError(404, 'Ийм бүтээл алга.');
  return item;
}

const findTag = (db, code) =>
  db
    .prepare(
      `SELECT t.*, i.title, i.story, i.material, i.hours, i.price, i.photo_id, i.audio_id,
              m.name AS maker, m.place, m.soum, m.craft, m.since_year, m.tamga, m.is_sample
         FROM tags t JOIN items i ON i.id = t.item_id JOIN makers m ON m.id = i.maker_id
        WHERE t.code = ?`
    )
    .bind(code)
    .first();

// ---------- routes ----------

const routes = [];
const route = (method, path, handler) =>
  routes.push({
    method,
    pattern: new RegExp(`^${path.replace(/:(\w+)/g, (_, name) => `(?<${name}>[A-Za-z0-9]+)`)}$`),
    handler,
  });

route('GET', '/', async ({ db, env, baseUrl }) => {
  // FEATURED_CODE puts a real maker's tag on the front page instead of the sample.
  const featured = (env.FEATURED_CODE && (await findTag(db, env.FEATURED_CODE))) || (await findTag(db, SAMPLE_CODE));
  return page(views.landing({ featured, qr: featured && qrSvg(`${baseUrl}/t/${featured.code}`) }));
});

route('GET', '/new', ({ url, env }) =>
  page(views.newMaker({ name: (url.searchParams.get('name') || '').slice(0, 60), team: env.TEAM }))
);

route('GET', '/privacy', ({ env }) => page(views.privacy({ team: env.TEAM })));

route('POST', '/new', async ({ db, request }) => {
  const form = await readForm(request);
  const name = text(form, 'name', 'Нэр', { max: 60 });
  const place = choice(form, 'place', 'Аймаг, хот', PLACES);
  const soum = text(form, 'soum', 'Сум, дүүрэг', { max: 60, optional: true });
  const craft = choice(form, 'craft', 'Урлал', CRAFTS);
  const since = number(form, 'since', 'Хэдэн оноос', { min: 1940, max: new Date().getFullYear() });
  const contact = text(form, 'contact', 'Утас', { max: 120 });
  if (form.get('consent') !== 'yes') throw new HttpError(422, 'Нийтлэх зөвшөөрлөө тэмдэглэнэ үү.');

  const key = newKey();
  for (let step = 0; step < 90; step++) {
    const tamga = tamgaFor(name, step);
    if (await db.prepare('SELECT 1 AS taken FROM makers WHERE tamga = ?').bind(tamga).first()) continue;
    await db
      .prepare(
        `INSERT INTO makers (key, name, place, soum, craft, since_year, contact, tamga, consent_at, consent_version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(key, name, place, soum, craft, since, contact, tamga, now(), views.CONSENT_VERSION, now())
      .run();
    return done(request, `/m/${key}?welcome=${step ? 'mark' : 'yes'}`);
  }
  throw new HttpError(503, 'Тамга үүсгэж чадсангүй. Нэрээ арай өөрөөр бичээд дахин оролдоно уу.');
});

route('GET', '/m/:key', async (ctx) => {
  const maker = await findMaker(ctx);
  const [items, homes, notes] = await Promise.all([
    ctx.db
      .prepare(
        `SELECT i.id, i.title, i.photo_id, i.audio_id, COUNT(t.code) AS tags,
                COALESCE(SUM(t.claimed_at IS NOT NULL), 0) AS homes,
                COALESCE(SUM(t.scans), 0) AS scans, COALESCE(SUM(t.plays), 0) AS plays
           FROM items i LEFT JOIN tags t ON t.item_id = i.id
          WHERE i.maker_id = ? GROUP BY i.id ORDER BY i.id DESC`
      )
      .bind(maker.id)
      .all(),
    ctx.db
      .prepare(
        `SELECT t.code, t.claimed_at, t.owner_name, t.owner_city, t.owner_km, i.title
           FROM tags t JOIN items i ON i.id = t.item_id
          WHERE i.maker_id = ? AND t.claimed_at IS NOT NULL ORDER BY t.claimed_at DESC`
      )
      .bind(maker.id)
      .all(),
    ctx.db
      .prepare(
        `SELECT n.kind, n.body, n.name, n.contact, n.lang, n.created_at, n.tag_code, i.title
           FROM notes n JOIN tags t ON t.code = n.tag_code JOIN items i ON i.id = t.item_id
          WHERE i.maker_id = ? ORDER BY n.id DESC LIMIT 200`
      )
      .bind(maker.id)
      .all(),
  ]);
  return page(
    views.dashboard({
      maker,
      items: items.results,
      homes: homes.results,
      notes: notes.results,
      welcome: ctx.url.searchParams.get('welcome'),
      link: `${ctx.baseUrl}/m/${maker.key}`,
    })
  );
});

route('POST', '/m/:key/delete', async (ctx) => {
  const maker = await findMaker(ctx);
  const form = await readForm(ctx.request);
  if (text(form, 'confirm', 'Нэр', { max: 60 }) !== maker.name) {
    throw new HttpError(422, 'Нэр таарсангүй. Юу ч устгаагүй.');
  }
  const files = 'SELECT photo_id FROM items WHERE maker_id = ? UNION SELECT audio_id FROM items WHERE maker_id = ?';
  const { results } = await ctx.db.prepare(files).bind(maker.id, maker.id).all();
  await ctx.db.batch([
    ctx.db.prepare('DELETE FROM makers WHERE id = ?').bind(maker.id),
    ...results.filter((r) => r.photo_id).map((r) => ctx.db.prepare('DELETE FROM blobs WHERE id = ?').bind(r.photo_id)),
  ]);
  return done(ctx.request, '/');
});

route('GET', '/m/:key/item', async (ctx) => page(views.itemForm({ maker: await findMaker(ctx) })));

const itemFields = (form) => [
  text(form, 'title', 'Бүтээлийн нэр', { max: 80 }),
  text(form, 'story', 'Түүх', { max: 1200, multiline: true }),
  choice(form, 'material', 'Материал', MATERIALS),
  number(form, 'hours', 'Зарцуулсан цаг', { min: 0.5, max: 5000, integer: false }),
  number(form, 'price', 'Үнэ', { min: 0, max: 1_000_000_000 }),
];

route('POST', '/m/:key/item', async (ctx) => {
  const maker = await findMaker(ctx);
  const form = await readForm(ctx.request);
  const fields = itemFields(form);
  const count = number(form, 'count', 'Шошгоны тоо', { min: 1, max: 60 }) ?? 1;
  const photo = await storeFile(ctx.db, form, 'photo', 'image', 'Зураг');
  const audio = await storeFile(ctx.db, form, 'audio', 'audio', 'Дуу');
  const { meta } = await ctx.db
    .prepare(
      `INSERT INTO items (title, story, material, hours, price, maker_id, photo_id, audio_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(...fields, maker.id, photo, audio, now())
    .run();
  await ctx.db.batch(insertTags(ctx.db, meta.last_row_id, count));
  return done(ctx.request, `/m/${maker.key}/i/${meta.last_row_id}`);
});

route('GET', '/m/:key/i/:id/edit', async (ctx) => {
  const maker = await findMaker(ctx);
  return page(views.itemForm({ maker, item: await findItem(ctx, maker) }));
});

// Printed tags keep working after an edit, so a mistake never costs a reprint.
route('POST', '/m/:key/i/:id/edit', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const form = await readForm(ctx.request);
  const fields = itemFields(form);
  const photo = await storeFile(ctx.db, form, 'photo', 'image', 'Зураг');
  const audio = await storeFile(ctx.db, form, 'audio', 'audio', 'Дуу');
  await ctx.db.batch([
    ctx.db
      .prepare('UPDATE items SET title = ?, story = ?, material = ?, hours = ?, price = ?, photo_id = ?, audio_id = ? WHERE id = ?')
      .bind(...fields, photo ?? item.photo_id, audio ?? item.audio_id, item.id),
    ctx.db.prepare('DELETE FROM blobs WHERE id IN (?, ?)').bind(photo && item.photo_id, audio && item.audio_id),
  ]);
  return done(ctx.request, `/m/${maker.key}/i/${item.id}?saved=item`);
});

route('GET', '/m/:key/i/:id', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const tags = await ctx.db.prepare('SELECT * FROM tags WHERE item_id = ? ORDER BY rowid').bind(item.id).all();
  const texts = await ctx.db.prepare('SELECT * FROM texts WHERE item_id = ?').bind(item.id).all();
  return page(
    views.item({
      maker,
      item,
      tags: tags.results,
      texts: Object.fromEntries(texts.results.map((t) => [t.lang, t])),
      canTranslate: Boolean(ctx.env.translate || ctx.env.ANTHROPIC_API_KEY),
      saved: ctx.url.searchParams.get('saved'),
    })
  );
});

const saveText = (db, itemId, lang, title, story, source) =>
  db
    .prepare(
      `INSERT INTO texts (item_id, lang, title, story, source) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (item_id, lang) DO UPDATE SET title = excluded.title, story = excluded.story, source = excluded.source`
    )
    .bind(itemId, lang, title, story, source);

route('POST', '/m/:key/i/:id/texts', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const form = await readForm(ctx.request);
  const existing = await ctx.db.prepare('SELECT * FROM texts WHERE item_id = ?').bind(item.id).all();
  const before = Object.fromEntries(existing.results.map((t) => [t.lang, t]));
  const statements = [];
  for (const lang of STORY_LANGS) {
    const title = text(form, `title_${lang}`, 'Орчуулгын нэр', { max: 200, optional: true });
    const story = text(form, `story_${lang}`, 'Орчуулга', { max: 4000, optional: true, multiline: true });
    if (!title && !story) {
      if (before[lang]) statements.push(ctx.db.prepare('DELETE FROM texts WHERE item_id = ? AND lang = ?').bind(item.id, lang));
    } else if (!title || !story) {
      throw new HttpError(422, `${lang.toUpperCase()}: нэр, түүх хоёуланг нь бөглөнө үү.`);
    } else {
      // "AI" stays on the page until a person has marked the text as checked.
      const source = form.get(`checked_${lang}`) === 'yes' ? 'human' : 'ai';
      statements.push(saveText(ctx.db, item.id, lang, title, story, source));
    }
  }
  if (statements.length) await ctx.db.batch(statements);
  return done(ctx.request, `/m/${maker.key}/i/${item.id}?saved=texts#texts`);
});

route('POST', '/m/:key/i/:id/translate', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const translate = ctx.env.translate || (ctx.env.ANTHROPIC_API_KEY && translateStory);
  if (!translate) throw new HttpError(503, 'Автомат орчуулга тохируулаагүй байна.');
  let result;
  try {
    result = await translate({ title: item.title, story: item.story }, ctx.env);
  } catch (error) {
    console.error('Translation failed:', error);
    throw new HttpError(502, 'Орчуулж чадсангүй. Дахин оролдоно уу.');
  }
  await ctx.db.batch(
    STORY_LANGS.map((lang) => saveText(ctx.db, item.id, lang, result[lang].title, result[lang].story, 'ai'))
  );
  return done(ctx.request, `/m/${maker.key}/i/${item.id}?saved=translated#texts`);
});

route('POST', '/m/:key/i/:id/tags', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const count = number(await readForm(ctx.request), 'count', 'Шошгоны тоо', { min: 1, max: 60 }) ?? 1;
  await ctx.db.batch(insertTags(ctx.db, item.id, count));
  return done(ctx.request, `/m/${maker.key}/i/${item.id}#tags`);
});

route('POST', '/m/:key/i/:id/reset/:code', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  await ctx.db
    .prepare(
      `UPDATE tags SET claimed_at = NULL, owner_name = NULL, owner_city = NULL, owner_km = NULL, pin_fails = 0
        WHERE code = ? AND item_id = ?`
    )
    .bind(ctx.params.code, item.id)
    .run();
  return done(ctx.request, `/m/${maker.key}/i/${item.id}#tags`);
});

route('POST', '/m/:key/i/:id/delete', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  await ctx.db.batch([
    ctx.db.prepare('DELETE FROM items WHERE id = ?').bind(item.id),
    ctx.db.prepare('DELETE FROM blobs WHERE id IN (?, ?)').bind(item.photo_id, item.audio_id),
  ]);
  return done(ctx.request, `/m/${maker.key}`);
});

route('GET', '/m/:key/i/:id/print', async (ctx) => {
  const maker = await findMaker(ctx);
  const item = await findItem(ctx, maker);
  const { results } = await ctx.db
    .prepare('SELECT code, pin FROM tags WHERE item_id = ? AND claimed_at IS NULL ORDER BY rowid')
    .bind(item.id)
    .all();
  const tags = results.map((t) => ({ ...t, qr: qrSvg(`${ctx.baseUrl}/t/${t.code}`) }));
  const english = await ctx.db.prepare(`SELECT title FROM texts WHERE item_id = ? AND lang = 'en'`).bind(item.id).first();
  const isLocal = /^https?:\/\/(localhost|127\.|192\.168\.|10\.)/.test(ctx.baseUrl);
  return page(views.print({ maker, item, englishTitle: english?.title, tags, isLocal, host: new URL(ctx.baseUrl).host }));
});

// ---------- the buyer's page ----------

async function tagPage(ctx, { status = 200, error } = {}) {
  const lang = pickLang(ctx.url.searchParams.get('lang'), ctx.request.headers.get('accept-language'));
  const t = translator(lang);
  const code = ctx.params.code.toUpperCase();
  const tag = await findTag(ctx.db, code);
  if (!tag) return page(views.unknownTag({ lang, t }), 404);
  const translated =
    lang === 'mn'
      ? null
      : await ctx.db.prepare('SELECT * FROM texts WHERE item_id = ? AND lang = ?').bind(tag.item_id, lang).first();
  return page(
    views.tag({
      lang,
      t,
      tag,
      translated,
      error: error && t(error),
      doneWith: ctx.url.searchParams.get('done'),
      preview: ctx.url.searchParams.has('preview'),
      locked: tag.pin_fails >= MAX_PIN_FAILS,
      baseUrl: ctx.baseUrl,
    }),
    status
  );
}

route('GET', '/t/:code', (ctx) => tagPage(ctx));

for (const column of ['scans', 'plays']) {
  route('POST', `/t/:code/${column}`, async ({ db, params }) => {
    await db.prepare(`UPDATE tags SET ${column} = ${column} + 1 WHERE code = ?`).bind(params.code.toUpperCase()).run();
    return new Response(null, { status: 204, headers: HEADERS });
  });
}

const backToTag = (ctx, what) => {
  const lang = LANGS.includes(ctx.url.searchParams.get('lang')) ? ctx.url.searchParams.get('lang') : 'en';
  return done(ctx.request, `/t/${ctx.params.code.toUpperCase()}?lang=${lang}&done=${what}#${what === 'claim' ? 'home' : 'say'}`);
};

route('POST', '/t/:code/claim', async (ctx) => {
  const code = ctx.params.code.toUpperCase();
  const form = await readForm(ctx.request);
  const tag = await findTag(ctx.db, code);
  if (!tag) throw new HttpError(404, 'Unknown tag');
  const name = text(form, 'name', 'Name', { max: 40 });
  const city = text(form, 'city', 'City', { max: 60 });
  const pin = text(form, 'pin', 'Code', { max: 10 });

  // One statement decides it, so two people cannot both register the same piece.
  const { meta } = await ctx.db
    .prepare(
      `UPDATE tags SET claimed_at = ?, owner_name = ?, owner_city = ?, owner_km = ?
        WHERE code = ? AND pin = ? AND claimed_at IS NULL AND pin_fails < ?`
    )
    .bind(now(), name, city, distanceKm(tag.place, city), code, pin, MAX_PIN_FAILS)
    .run();
  if (meta.changes) return backToTag(ctx, 'claim');
  const current = await findTag(ctx.db, code); // read again: someone may have been faster
  if (current.claimed_at) return tagPage(ctx, { status: 409 });
  if (current.pin_fails >= MAX_PIN_FAILS) return tagPage(ctx, { status: 429, error: 'locked' });
  await ctx.db.prepare('UPDATE tags SET pin_fails = pin_fails + 1 WHERE code = ?').bind(code).run();
  return tagPage(ctx, { status: 422, error: 'bad_pin' });
});

route('POST', '/t/:code/note', async (ctx) => {
  const code = ctx.params.code.toUpperCase();
  const form = await readForm(ctx.request);
  if (!(await findTag(ctx.db, code))) throw new HttpError(404, 'Unknown tag');
  const kind = choice(form, 'kind', 'kind', { thanks: 1, order: 1, alert: 1 });
  const lang = pickLang(ctx.url.searchParams.get('lang'), '');
  const contact = text(form, 'contact', 'Contact', { max: 120, optional: kind !== 'order' });
  const name = text(form, 'name', 'Name', { max: 40, optional: true });
  const phrase = kind === 'thanks' ? PHRASES[form.get('phrase')]?.mn : '';
  const own = kind === 'alert' ? '' : text(form, 'body', 'Message', { max: 600, optional: Boolean(phrase), multiline: true });
  const body = kind === 'alert' ? ALERT_TEXT : [phrase, own].filter(Boolean).join('\n');

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const recent = await ctx.db
    .prepare('SELECT COUNT(*) AS n FROM notes WHERE tag_code = ? AND created_at > ?')
    .bind(code, since)
    .first();
  if (recent.n >= MAX_NOTES_PER_DAY) throw new HttpError(429, 'Too many messages for this tag today.');
  await ctx.db
    .prepare('INSERT INTO notes (tag_code, kind, body, name, contact, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(code, kind, body, name, contact, lang, now())
    .run();
  return backToTag(ctx, 'note');
});

// ---------- files ----------

route('GET', '/f/:id', async ({ db, params, request }) => {
  const row = await db.prepare('SELECT type, data FROM blobs WHERE id = ?').bind(params.id).first();
  if (!row) throw new HttpError(404, 'Файл алга.');
  const bytes = Uint8Array.from(row.data);
  const headers = {
    ...HEADERS,
    'content-type': row.type,
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=604800, immutable',
  };
  // Safari only plays audio from servers that answer byte ranges.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return new Response(bytes, { headers });
  const start = range[1] ? Number(range[1]) : Math.max(0, bytes.length - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
  if (start > end) {
    return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${bytes.length}` } });
  }
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: { ...headers, 'content-range': `bytes ${start}-${end}/${bytes.length}` },
  });
});

// ---------- pilot numbers for the team ----------

route('GET', '/stats', async ({ db, env, url }) => {
  if (!env.ADMIN_KEY || url.searchParams.get('key') !== env.ADMIN_KEY) throw new HttpError(404, 'Ийм хуудас алга.');
  const totals = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM makers WHERE is_sample = 0) AS makers,
              (SELECT COUNT(DISTINCT place) FROM makers WHERE is_sample = 0) AS places,
              COUNT(DISTINCT i.id) AS items,
              COUNT(DISTINCT CASE WHEN i.audio_id IS NOT NULL THEN i.id END) AS voiced,
              COUNT(t.code) AS tags,
              COALESCE(SUM(t.scans), 0) AS scans,
              COALESCE(SUM(t.plays), 0) AS plays,
              COALESCE(SUM(t.claimed_at IS NOT NULL), 0) AS homes
         FROM makers m JOIN items i ON i.maker_id = m.id JOIN tags t ON t.item_id = i.id
        WHERE m.is_sample = 0`
    )
    .first();
  const notes = await db
    .prepare(
      `SELECT n.kind, COUNT(*) AS n FROM notes n JOIN tags t ON t.code = n.tag_code
         JOIN items i ON i.id = t.item_id JOIN makers m ON m.id = i.maker_id
        WHERE m.is_sample = 0 GROUP BY n.kind`
    )
    .all();
  const byKind = Object.fromEntries(notes.results.map((r) => [r.kind, r.n]));
  // During the pilot the team phones the maker about each new order. The buyer's
  // contact is left out: only the maker sees it.
  const orders = await db
    .prepare(
      `SELECT n.created_at, i.title, m.name AS maker, m.contact FROM notes n JOIN tags t ON t.code = n.tag_code
         JOIN items i ON i.id = t.item_id JOIN makers m ON m.id = i.maker_id
        WHERE m.is_sample = 0 AND n.kind = 'order' ORDER BY n.id DESC LIMIT 50`
    )
    .all();
  return page(
    views.stats({ ...totals, thanks: byKind.thanks ?? 0, orders: byKind.order ?? 0, latest: orders.results, at: now() })
  );
});

// ---------- entry point ----------

export async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : '/';
  const ctx = { request, env, url, db: env.DB, params: {}, baseUrl: (env.BASE_URL || url.origin).replace(/\/$/, '') };
  try {
    const matches = routes.filter((r) => r.pattern.test(path));
    if (!matches.length) throw new HttpError(404, 'Ийм хуудас алга.');
    const method = request.method === 'HEAD' ? 'GET' : request.method;
    const found = matches.find((r) => r.method === method);
    if (!found) throw new HttpError(405, 'Ийм үйлдэл алга.');
    if (method === 'POST') assertSameOrigin(request, url);
    ctx.params = found.pattern.exec(path).groups ?? {};
    return await found.handler(ctx);
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof HttpError ? error.message : 'Алдаа гарлаа. Дахин оролдоно уу.';
    if (wantsJson(request)) return json({ error: message }, status);
    // A buyer gets the tag page back with the error in their own language.
    if (request.method === 'POST' && ctx.params.code && !ctx.params.key && status < 500) {
      return tagPage(ctx, { status, error: 'failed' });
    }
    return page(views.problem({ message }), status);
  }
}
