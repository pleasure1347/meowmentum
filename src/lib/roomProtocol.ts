// Messages between the Discord focus room page (activity/) and its server (worker/).
import type { RoomAction, RoomDurations, RoomTimer } from '../domain/focusRoom';

/** A person in the room, as everyone sees them. */
export interface RoomPerson {
  id: string;
  name: string;
  /** Discord avatar hash; null for the default avatar. */
  avatar: string | null;
  /** Room pomodoros finished today (their own local day). */
  today: number;
  /** Room fish (SPEC §14, phase 13: kept apart from the app's wallet). */
  fish: number;
}

export type ClientMessage =
  /** First message on a new connection. */
  | { t: 'hello'; token: string; tzOffset: number }
  | { t: 'action'; action: RoomAction };

export type ServerMessage =
  | {
      t: 'state';
      /** Server clock, so every screen counts down to the same moment. */
      now: number;
      timer: RoomTimer;
      people: RoomPerson[];
      /** The id of the person this message went to. */
      you: string;
      /** Pomodoro and break lengths (shorter only in local testing). */
      durations: RoomDurations;
    }
  /** A pomodoro finished; `earners` got its fish. */
  | { t: 'completed'; earners: string[]; fish: number }
  | { t: 'error'; code: 'auth' | 'bad-message' };

/**
 * Discord avatar image, or null for someone with the default avatar (the page
 * shows their initial instead: only cdn.discordapp.com/avatars/ is allowed by
 * the Activity's content policy).
 */
export function avatarUrl(person: Pick<RoomPerson, 'id' | 'avatar'>, size = 64): string | null {
  return person.avatar ? `https://cdn.discordapp.com/avatars/${person.id}/${person.avatar}.png?size=${size}` : null;
}
