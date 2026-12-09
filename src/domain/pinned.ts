import type { Habit } from './types';

/**
 * The pinned habit among active (non-deleted, non-archived) ones. The latest
 * pin wins, so two devices pinning different habits offline still resolve
 * to one after sync.
 */
export function pickPinned(habits: readonly Habit[]): Habit | null {
  let pinned: Habit | null = null;
  for (const h of habits) {
    if (h.deletedAt !== null || h.archivedAt !== null || h.pinnedAt === null) continue;
    if (pinned === null || h.pinnedAt > (pinned.pinnedAt ?? 0)) pinned = h;
  }
  return pinned;
}
