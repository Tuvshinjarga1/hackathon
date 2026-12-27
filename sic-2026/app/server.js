// Runs the app on this computer: node server.js
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './src/app.js';
import { openDatabase } from './src/d1-node.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 3000);
const env = {
  DB: openDatabase(process.env.DB_FILE || join(here, 'tamga.db'), readFileSync(join(here, 'schema.sql'), 'utf8')),
  BASE_URL: process.env.BASE_URL || `http://localhost:${port}`,
  ADMIN_KEY: process.env.ADMIN_KEY,
  TEAM: process.env.TEAM,
  FEATURED_CODE: process.env.FEATURED_CODE,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
};

const MAX_BODY = 4_500_000;
const STATIC = /^\/[\w-]+\.(css|js|svg)$/;
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (STATIC.test(url.pathname)) {
    try {
      const file = await readFile(join(here, 'public', url.pathname));
      res.writeHead(200, { 'content-type': `${TYPES[extname(url.pathname)]}; charset=utf-8`, 'cache-control': 'no-cache' });
      res.end(file);
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  const body = req.method === 'POST' ? await readBody(req) : undefined;
  if (body === null) {
    res.writeHead(413, { connection: 'close' }).end();
    return;
  }
  const request = new Request(url, { method: req.method, headers: req.headers, body });
  const response = await handle(request, env);
  const content = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'content-length': content.length });
  res.end(req.method === 'HEAD' ? undefined : content);
}).listen(port, () => console.log(`Tamga: ${env.BASE_URL}`));
