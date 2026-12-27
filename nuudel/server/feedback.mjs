// What players write to the makers of the game, and the page where only the makers read it.
export const LONGEST = 1000; // characters in one message, the same as maxlength in index.html
export const MOST_A_DAY = 300;
const SCREENS = new Set(['title', 'choose', 'moving', 'camp', 'report', 'end']);
const SEASONS = ['зун', 'намар', 'өвөл', 'хавар'];

/** The message as it is stored, or null if the game itself would not send it. */
export function readMessage(body) {
  let m;
  try { m = JSON.parse(body); } catch { return null; }
  if (!m || typeof m.text !== 'string') return null;
  const text = m.text.trim();
  if (!text || text.length > LONGEST) return null;
  if (!['mn', 'en'].includes(m.lang) || ![1, 2].includes(m.look) || !SCREENS.has(m.screen)) return null;
  if (m.turn !== null && !(Number.isInteger(m.turn) && m.turn >= 0 && m.turn < 12)) return null;
  return { text, lang: m.lang, look: m.look, screen: m.screen, turn: m.turn };
}

const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
/** Compares every byte of the digests, so that the time taken says nothing about the key. */
export async function sameKey(given, key) {
  if (!key || !given) return false;
  const [a, b] = await Promise.all([digest(given), digest(key)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const timeIn = (ms) => new Date(ms + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); // in Ulaanbaatar
function where(m) {
  if (m.screen === 'title') return 'нүүр хуудас';
  if (m.screen === 'end') return 'тоглолтын төгсгөл';
  return m.turn === null ? 'тоглож байхдаа' : `${Math.floor(m.turn / 4) + 1}-р жилийн ${SEASONS[m.turn % 4]}`;
}

export function feedbackPage(rows, total) {
  return `<!DOCTYPE html>
<html lang="mn">
<head>
<meta charset="utf-8">
<title>Нүүдэл: сэтгэгдэл</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<style>
:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #14283a; font: 500 18px/1.45 "Segoe UI", "Noto Sans", Roboto, system-ui, sans-serif; }
header { padding: 16px 20px; color: #fff; background: #1c5f9e; }
header h1, main { max-width: 640px; margin: 0 auto; }
h1 { font-size: 24px; line-height: 1.2; }
main { padding: 8px 20px 48px; }
ol { list-style: none; margin: 0; padding: 0; }
li { padding: 16px 0; border-bottom: 1px solid #c3d2da; }
p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
small { display: block; margin-top: 6px; font-size: 15px; color: #486073; }
</style>
</head>
<body>
<header><h1>«Нүүдэл» тоглоомын сэтгэгдэл: ${total}</h1></header>
<main>
  ${rows.length ? `<ol>${rows.map((m) => `<li><p>${escape(m.text)}</p><small>${timeIn(m.at)}, ${where(m)}, ${m.look}-р загвар${m.lang === 'en' ? ', англиар' : ''}</small></li>`).join('')}</ol>` : '<p>Одоогоор сэтгэгдэл ирээгүй байна.</p>'}
  ${total > rows.length ? `<small>Сүүлийн ${rows.length} сэтгэгдлийг харууллаа.</small>` : ''}
</main>
</body>
</html>`;
}
