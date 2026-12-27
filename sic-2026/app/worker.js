// Runs the app on Cloudflare Workers with a D1 database. Files in public/ are
// served by Cloudflare before this code is asked.
import { handle } from './src/app.js';

export default { fetch: (request, env) => handle(request, env) };
