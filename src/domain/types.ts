import type { DateStr } from '../lib/dates';
import type { HabitColor } from './habitColors';

/** Fields every synced record carries. Times are epoch milliseconds. */
export interface SyncFields {
  createdAt: number;
  updatedAt: number;
  /** Soft delete (tombstone) so deletions can sync. */
  deletedAt: number | null;
}

export interface Habit extends SyncFields {
  id: string;
  name: string;
  color: HabitColor;
  /** Position in the Today list (ascending). */
  order: number;
  /** First day that counts; days before it are never "missed". */
  startDate: DateStr;
  /** Yesterday stays confirmable for free until today ends (e.g. 早睡). */
  nextDayConfirm: boolean;
  /** Pinned habit = the one with the latest `pinnedAt`. */
  pinnedAt: number | null;
  archivedAt: number | null;
  /**
   * Checked automatically instead of by hand: `sleep` = the auto-created 早睡
   * habit (from sleep records); `focus` = a pomodoro goal (`focusGoal` a day).
   */
  autoCheck: 'sleep' | 'focus' | null;
  /** Pomodoros a day that check a `focus` habit; null otherwise. */
  focusGoal: number | null;
  /** Name shown as •••• (hover to reveal), whatever the global private switch says (SPEC §11). */
  private: boolean;
  /** Its own reminder time, `HH:MM` local; null = only the daily one (SPEC §12). */
  reminder: string | null;
}

/**
 * How a completion was recorded:
 * - `on-time`: checked on the day itself
 * - `next-day`: confirmed during the free next-day window
 * - `backfill`: recorded after the free window (shown as a hollow cell)
 */
export type CompletionSource = 'on-time' | 'next-day' | 'backfill';

export interface Completion extends SyncFields {
  /** Deterministic `${habitId}:${date}` so two devices never duplicate a day. */
  id: string;
  habitId: string;
  date: DateStr;
  source: CompletionSource;
}

/** Small key-value settings table (synced later where it makes sense). */
export interface KeyValue {
  key: string;
  value: unknown;
  updatedAt: number;
}

/**
 * One day's check-in; id is the date, so two devices never duplicate a day.
 * The reward is recorded when it happens (the clover is a random draw), and
 * balances are summed from these records.
 */
export interface CheckIn extends SyncFields {
  id: DateStr;
  date: DateStr;
  /** `backfill`: filled with a card later; joins the streak but earns nothing. */
  source: 'on-time' | 'backfill';
  fish: number;
  clover: boolean;
}
