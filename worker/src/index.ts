// The Discord focus room's server (SPEC §14, phase 13), on Cloudflare Workers.
// Discord maps the Activity's "/" to this Worker, so it serves everything:
//   /api/config         the public Discord application id
//   /api/token          exchanges Discord's one-time code for an access token
//   /api/room/<id>      the room's WebSocket (one Durable Object per Activity instance)
//   anything else       the Activity page (dist-activity/)
import type { Env } from './env';

export { FocusRoom } from './room';
export { FishWallet } from './wallet';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/config') {
      return json({ clientId: env.DISCORD_CLIENT_ID, dev: env.DEV_MODE === '1' });
    }

    if (url.pathname === '/api/token' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
      if (typeof body?.code !== 'string' || !env.DISCORD_CLIENT_SECRET) return json({ error: 'bad-request' }, 400);
      const response = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: env.DISCORD_CLIENT_ID,
          client_secret: env.DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code: body.code,
        }),
      });
      if (!response.ok) return json({ error: 'discord' }, 502);
      const { access_token } = (await response.json()) as { access_token: string };
      return json({ access_token });
    }

    const room = url.pathname.match(/^\/api\/room\/([^/]{1,200})$/);
    if (room) {
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
      return env.ROOMS.get(env.ROOMS.idFromName(decodeURIComponent(room[1]!))).fetch(request);
    }

    if (url.pathname.startsWith('/api/')) return json({ error: 'not-found' }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
