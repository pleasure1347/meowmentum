import type { DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import {
  hasContent,
  JOURNAL_FISH,
  JOURNAL_MAX_CHARS,
  journalPays,
  MOOD_FISH,
  moodPays,
  nextJournalEntry,
  validateJournal,
  type JournalEntry,
  type JournalInput,
} from '../domain/journal';
import { isAlive, type MeowmentumDB } from './db';

export interface SaveJournalResult {
  /** The saved entry; null when the save emptied it (then it is deleted). */
  entry: JournalEntry | null;
  /** Fish this save newly earned for the mood (+2) and for the journal (+3). */
  moodEarned: number;
  journalEarned: number;
}

/**
 * Save one day's mood and journal (SPEC §5b). Any past day can be filled in;
 * only today's pays. Saving it empty deletes the entry.
 */
export async function saveJournal(db: MeowmentumDB, input: JournalInput, today: DateStr, now = Date.now()): Promise<SaveJournalResult> {
  const error = validateJournal(input, today);
  if (error) throw new DomainError(error, { max: JOURNAL_MAX_CHARS });
  return db.transaction('rw', db.journal, async () => {
    const existing = await db.journal.get(input.date);
    const before = isAlive(existing) ? existing : null;
    const next = nextJournalEntry(existing, input, today, now);
    if (!hasContent(next)) {
      if (before) await db.journal.update(input.date, { deletedAt: now, updatedAt: now });
      return { entry: null, moodEarned: 0, journalEarned: 0 };
    }
    await db.journal.put(next);
    return {
      entry: next,
      moodEarned: moodPays(next) && !(before && moodPays(before)) ? MOOD_FISH : 0,
      journalEarned: journalPays(next) && !(before && journalPays(before)) ? JOURNAL_FISH : 0,
    };
  });
}

/** Set only the mood, keeping the day's journal as it is (the one-tap picker). */
export async function saveMood(db: MeowmentumDB, date: DateStr, mood: JournalInput['mood'], today: DateStr, now = Date.now()) {
  return db.transaction('rw', db.journal, async () => {
    const existing = await db.journal.get(date);
    const keep = isAlive(existing) ? existing : null;
    return saveJournal(db, { date, mood, text: keep?.text ?? '', tags: keep?.tags ?? [] }, today, now);
  });
}

/** Soft-delete a day; its fish go with it. */
export async function deleteJournal(db: MeowmentumDB, date: DateStr, now = Date.now()) {
  await db.transaction('rw', db.journal, async () => {
    if (!isAlive(await db.journal.get(date))) return;
    await db.journal.update(date, { deletedAt: now, updatedAt: now });
  });
}
