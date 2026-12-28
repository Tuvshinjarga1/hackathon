// The board of the best herders. The browser sends the moves of a game, never a score: the game is
// played again here by the same rules, so nobody can write themselves a number.
import Engine from '../js/engine.js';
import Names from '../js/names.js';

export const PLACES = 20;

/** What the game sends, checked, or null. */
export function readEntry(body) {
  let m;
  try { m = JSON.parse(body); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  if (m.id === null && m.name === null && m.game === null) return { id: null, name: null, game: null }; // only looking
  if (typeof m.id !== 'string' || !/^[0-9a-f]{32}$/.test(m.id)) return null;
  const name = Names.clean(m.name);
  if (!name || (m.game !== null && typeof m.game !== 'object')) return null;
  return { id: m.id, name, game: m.game };
}

/** The score of a game that could really have been played to its end, or null. */
export function scoreOf(game) {
  const played = Engine.replay(game);
  return played && Engine.score(played).total;
}

/** Each player has one line: the best game so far, under the newest name. */
export async function keep(db, { id, name }, score, now) {
  if (score === null) return db.prepare('UPDATE players SET name = ?2 WHERE id = ?1 AND name <> ?2').bind(id, name).run();
  return db.prepare(`INSERT INTO players (id, name, score, at) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (id) DO UPDATE SET name = excluded.name, at = CASE WHEN excluded.score > score THEN excluded.at ELSE at END, score = MAX(score, excluded.score)`)
    .bind(id, name, score, now).run();
}

/** Of two equal scores, the earlier one stands higher. */
export async function show(db, id) {
  const { results } = await db.prepare('SELECT id, name, score FROM players ORDER BY score DESC, at LIMIT ?1').bind(PLACES).all();
  const top = results.map((p) => ({ name: p.name, score: p.score, me: p.id === id }));
  let me = null;
  if (id) {
    const own = (await db.prepare('SELECT score, at FROM players WHERE id = ?1').bind(id).all()).results[0];
    if (own) {
      const above = top.findIndex((p) => p.me);
      const count = above >= 0 ? above : (await db.prepare('SELECT COUNT(*) AS n FROM players WHERE score > ?1 OR (score = ?1 AND at < ?2)').bind(own.score, own.at).all()).results[0].n;
      me = { rank: count + 1, score: own.score };
    }
  }
  return { top, me };
}
