// Meowmentum sync server (SPEC §14, step 2b), on Cloudflare Workers (free plan).
// The app (GitHub Pages, localhost or the Windows app) calls /api/sync/* here.
// Everything lives in one SQLite Durable Object for the owner (see owner.ts).
import type { Env } from './env';

export { SyncOwner } from './owner';

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    let response: Response;
    if (url.pathname.startsWith('/api/sync/')) {
      // One store for the one owner.
      response = await env.SYNC.get(env.SYNC.idFromName('owner')).fetch(request);
    } else {
      response = new Response(JSON.stringify({ error: 'not-found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  },
} satisfies ExportedHandler<Env>;
