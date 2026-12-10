import { DomainError } from '../domain/errors';
import { parseReminderSettings, type ReminderSettings } from '../domain/reminders';
import { isTimeStr } from '../domain/sleep';
import type { MeowmentumDB } from './db';

/** In kv (so it travels with backups and, later, sync for iPhone push). */
export const REMINDER_SETTINGS_KEY = 'reminderSettings';

export async function loadReminderSettings(db: MeowmentumDB): Promise<ReminderSettings> {
  return parseReminderSettings((await db.kv.get(REMINDER_SETTINGS_KEY))?.value);
}

/** Change some reminder settings, merged with the stored ones in one transaction. */
export async function updateReminderSettings(db: MeowmentumDB, patch: Partial<ReminderSettings>, now = Date.now()) {
  if (patch.time !== undefined && !isTimeStr(patch.time)) throw new DomainError('reminder-time');
  await db.transaction('rw', db.kv, async () => {
    const next = { ...(await loadReminderSettings(db)), ...patch };
    await db.kv.put({ key: REMINDER_SETTINGS_KEY, value: next, updatedAt: now });
  });
}
