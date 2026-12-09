import type { DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import { classifyDay, sourceForDay } from '../domain/habitDays';
import type { CompletionSource } from '../domain/types';
import { isAlive, type PurrsistDB } from './db';
import { spendCardFor } from './economyRepo';

export const completionId = (habitId: string, date: DateStr) => `${habitId}:${date}`;

/**
 * Mark or unmark one habit-day. Marking decides the source from the day's
 * kind (on-time / next-day / backfill) and refuses future or pre-start days.
 * A backfill spends one card (SPEC §3); clearing it later does not refund it.
 * Unmarking leaves a tombstone so the change can sync.
 * Returns the source of the (now) recorded completion, or null when unmarked.
 */
export async function setDayDone(
  db: PurrsistDB,
  habitId: string,
  date: DateStr,
  done: boolean,
  today: DateStr,
  now = Date.now(),
): Promise<CompletionSource | null> {
  return db.transaction('rw', db.habits, db.completions, db.checkIns, db.ledger, async () => {
    const habit = await db.habits.get(habitId);
    if (!isAlive(habit)) throw new DomainError('habit-not-found');
    const id = completionId(habitId, date);
    const existing = await db.completions.get(id);
    const recorded = existing !== undefined && existing.deletedAt === null;

    if (!done) {
      if (recorded) await db.completions.update(id, { deletedAt: now, updatedAt: now });
      return null;
    }

    if (recorded) return existing.source;
    const source = sourceForDay(classifyDay(habit, date, today));
    if (source === null) throw new DomainError('day-not-markable');
    if (source === 'backfill') await spendCardFor(db, id, today, now);
    await db.completions.put({
      id,
      habitId,
      date,
      source,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    });
    return source;
  });
}
