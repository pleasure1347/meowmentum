// Signing in to the focus room: inside Discord through the Embedded App SDK,
// or, when the Worker runs locally with DEV_MODE, as a made-up person (?name=Ann).
import type { DiscordSDK } from '@discord/embedded-app-sdk';

export interface RoomSession {
  /** Sent to the room server, which checks it with Discord. */
  token: string;
  /** The Activity instance: everyone who opened it together shares it. */
  instanceId: string;
  sdk: DiscordSDK | null;
}

export class OutsideDiscordError extends Error {}

const postJson = async <T>(url: string, body: unknown): Promise<T> => {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
};

export async function connectToDiscord(): Promise<RoomSession> {
  const config = (await (await fetch('/api/config')).json()) as { clientId: string; dev: boolean };
  const params = new URLSearchParams(window.location.search);

  // Discord opens Activities with a frame_id; anything else is a plain browser tab.
  if (!params.has('frame_id')) {
    if (!config.dev) throw new OutsideDiscordError();
    return { token: `dev:${params.get('name') ?? 'Guest'}`, instanceId: params.get('room') ?? 'dev-room', sdk: null };
  }

  const { DiscordSDK } = await import('@discord/embedded-app-sdk');
  const sdk = new DiscordSDK(config.clientId);
  await sdk.ready();
  const { code } = await sdk.commands.authorize({
    client_id: config.clientId,
    response_type: 'code',
    state: '',
    prompt: 'none',
    scope: ['identify'],
  });
  const { access_token } = await postJson<{ access_token: string }>('/api/token', { code });
  await sdk.commands.authenticate({ access_token });
  return { token: access_token, instanceId: sdk.instanceId, sdk };
}
