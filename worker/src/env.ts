import { ROOM_DURATIONS, type RoomDurations } from '../../src/domain/focusRoom';
import type { FocusRoom } from './room';
import type { FishWallet } from './wallet';

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<FocusRoom>;
  WALLET: DurableObjectNamespace<FishWallet>;
  /** The Discord application id (public; in wrangler.jsonc). */
  DISCORD_CLIENT_ID: string;
  /** Set with `wrangler secret put DISCORD_CLIENT_SECRET`; never in code. */
  DISCORD_CLIENT_SECRET: string;
  /** "1" only for local testing (`npm run room:dev`): accepts made-up "dev:<name>" logins. */
  DEV_MODE?: string;
  /** Local testing only (needs DEV_MODE): a pomodoro this many seconds long. */
  DEV_FOCUS_SECONDS?: string;
}

/** Real lengths, unless testing locally with DEV_FOCUS_SECONDS. */
export function roomDurations(env: Env): RoomDurations {
  const seconds = Number(env.DEV_FOCUS_SECONDS);
  if (env.DEV_MODE !== '1' || !(seconds > 0)) return ROOM_DURATIONS;
  return { focusMs: seconds * 1000, breakMs: Math.max(1000, (seconds * 1000) / 5) };
}

export interface RoomUser {
  id: string;
  name: string;
  avatar: string | null;
}

/** Who a Discord access token belongs to (checked with Discord, never taken from the page). */
export async function userFromToken(env: Env, token: string): Promise<RoomUser | null> {
  if (env.DEV_MODE === '1' && token.startsWith('dev:')) {
    const name = token.slice(4).trim().slice(0, 32) || 'Guest';
    return { id: `dev-${name.toLowerCase()}`, name, avatar: null };
  }
  const response = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) return null;
  const user = (await response.json()) as { id: string; username: string; global_name?: string | null; avatar?: string | null };
  return { id: user.id, name: user.global_name || user.username, avatar: user.avatar ?? null };
}
