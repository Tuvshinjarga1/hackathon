// The game's counter, its feedback box and the board of the best herders, on Cloudflare Workers with a D1 database. The game itself is plain files,
// which Cloudflare serves before this code is asked.
import { statsPage } from './stats.mjs';
import { keep, readEntry, scoreOf, show } from './board.mjs';
import { MOST_A_DAY, feedbackPage, readMessage, sameKey } from './feedback.mjs';

export const TITLES = ['master', 'middle', 'tiredLand', 'tiredHerd', 'tiredBoth', 'lost'];
/** new: first time on this browser. back: here again on another day. first-, later-: how a game ended. */
export const EVENTS = new Set(['new', 'back', 'start', ...['first', 'later'].flatMap((which) => TITLES.map((title) => `${which}-${title}`))]);

const HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const html = (body, status = 200) => new Response(body, { status, headers: { ...HEADERS, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const empty = (status, headers = {}) => new Response(null, { status, headers: { ...HEADERS, 'cache-control': 'no-store', ...headers } });

/** The date in Ulaanbaatar, which is eight hours ahead all year. */
export const dayIn = (time) => new Date(time + 8 * 3600e3).toISOString().slice(0, 10);

/** Why a message is turned away before it is read, or null. */
async function refuse(request, env, url, most) {
  if (request.method !== 'POST') return empty(405, { allow: 'POST' });
  if (request.headers.get('origin') !== url.origin) return empty(403); // only the game's own page
  // The address is used here to stop one visitor from sending hundreds, and is not kept.
  const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
  if (!success) return empty(429);
  return Number(request.headers.get('content-length')) > most ? empty(413) : null;
}

async function count(request, env, url, now) {
  const refused = await refuse(request, env, url, 100);
  if (refused) return refused;
  const events = (await request.text()).slice(0, 100).split(' ');
  if (events.length > 2 || new Set(events).size < events.length || !events.every((e) => EVENTS.has(e))) return empty(400);
  const add = env.DB.prepare('INSERT INTO counts (day, event, n) VALUES (?1, ?2, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1');
  await env.DB.batch(events.map((event) => add.bind(dayIn(now), event)));
  return empty(204);
}

async function takeFeedback(request, env, url, now) {
  const refused = await refuse(request, env, url, 8000);
  if (refused) return refused;
  const m = readMessage(await request.text());
  if (!m) return empty(400);
  const day = dayIn(now);
  const { meta } = await env.DB.prepare(`INSERT INTO feedback (at, day, text, lang, look, screen, turn)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COUNT(*) FROM feedback WHERE day = ?2) < ?8`)
    .bind(now, day, m.text, m.lang, m.look, m.screen, m.turn, MOST_A_DAY).run();
  return empty(meta.changes ? 204 : 429);
}

async function board(request, env, url, now) {
  const refused = await refuse(request, env, url, 16000);
  if (refused) return refused;
  const entry = readEntry(await request.text());
  if (!entry) return empty(400);
  const score = entry.game && scoreOf(entry.game);
  if (entry.game && score === null) return empty(422);
  if (entry.id) await keep(env.DB, entry, score, now);
  return Response.json(await show(env.DB, entry.id), { headers: { ...HEADERS, 'cache-control': 'no-store' } });
}

export async function handle(request, env, now = Date.now()) {
  const url = new URL(request.url);
  if (url.pathname === '/count') return count(request, env, url, now);
  if (url.pathname === '/board') return board(request, env, url, now);
  if (url.pathname === '/feedback' && request.method === 'POST') return takeFeedback(request, env, url, now);
  if (!['GET', 'HEAD'].includes(request.method)) return empty(405, { allow: 'GET, HEAD' });
  if (url.pathname === '/stats') {
    const { results } = await env.DB.prepare('SELECT day, event, n FROM counts ORDER BY day').all();
    return html(statsPage(results, dayIn(now)));
  }
  // People may write names and numbers here, so without the key this page does not exist.
  if (url.pathname === '/feedback' && await sameKey(url.searchParams.get('key'), env.FEEDBACK_KEY)) {
    const { results } = await env.DB.prepare('SELECT at, text, lang, look, screen, turn, COUNT(*) OVER () AS total FROM feedback ORDER BY id DESC LIMIT 500').all();
    return html(feedbackPage(results, results[0]?.total ?? 0));
  }
  return html('<!DOCTYPE html><html lang="mn"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Хуудас олдсонгүй</title><body style="font:18px/1.5 system-ui,sans-serif;padding:32px;color:#14283a"><h1 style="font-size:26px">Ийм хуудас алга</h1><p><a href="/" style="color:#1c5f9e">«Нүүдэл» тоглоом руу очих</a></p></body></html>', 404);
}

export default { fetch: (request, env) => handle(request, env) };
