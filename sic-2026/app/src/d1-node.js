// Cloudflare D1's interface on top of Node's built-in SQLite, so the same app
// code runs on this computer and on Cloudflare. It copies D1's stricter habits
// (no undefined values, blobs read back as plain arrays, 2 MB per value) so that
// anything that works here also works there.
import { DatabaseSync } from 'node:sqlite';

const MAX_VALUE_BYTES = 2_000_000;

function toSqlite(value) {
  if (value === undefined) throw new TypeError('D1 does not accept undefined; use null');
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof ArrayBuffer) value = new Uint8Array(value);
  if (value?.byteLength > MAX_VALUE_BYTES) throw new RangeError('D1 values are limited to 2 MB');
  return value;
}

const fromSqlite = (row) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Uint8Array ? Array.from(v) : v]));

class Statement {
  constructor(db, sql, values = []) {
    Object.assign(this, { db, sql, values });
  }
  bind(...values) {
    return new Statement(this.db, this.sql, values.map(toSqlite));
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.values).map(fromSqlite) };
  }
  async first() {
    const row = this.db.prepare(this.sql).get(...this.values);
    return row ? fromSqlite(row) : null;
  }
  async run() {
    const info = this.db.prepare(this.sql).run(...this.values);
    return { meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
  }
}

export function openDatabase(file, schema) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(schema);
  return {
    prepare: (sql) => new Statement(db, sql),
    async batch(statements) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of statements) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}
