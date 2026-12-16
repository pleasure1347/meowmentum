import { useCallback } from 'react';
import { playSfx } from '../../audio/sfx';
import { useDb } from '../../db/DbContext';
import { saveJournal, saveMood, type SaveJournalResult } from '../../db/journalRepo';
import type { JournalInput, MoodLevel } from '../../domain/journal';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { useReportError } from '../habit/useReportError';
import { useToast } from '../ui/Toast';

/** Save a day's mood / journal and say what it earned. Resolves null when the save failed. */
export function useJournalSave() {
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const report = useReportError();
  const { t } = useI18n();

  const announce = useCallback(
    (r: SaveJournalResult) => {
      const fish = r.moodEarned + r.journalEarned;
      if (fish > 0) {
        playSfx('coin');
        const key = r.moodEarned > 0 && r.journalEarned > 0 ? 'journal.earnBoth' : r.moodEarned > 0 ? 'journal.earnMood' : 'journal.earnText';
        toast({ message: t(key, { fish }) });
      } else {
        playSfx('check');
        toast({ message: t(r.entry ? 'journal.saved' : 'journal.cleared') });
      }
    },
    [t, toast],
  );

  const save = useCallback(
    async (input: JournalInput): Promise<SaveJournalResult | null> => {
      try {
        const r = await saveJournal(db, input, today);
        announce(r);
        return r;
      } catch (e) {
        report(e);
        return null;
      }
    },
    [db, today, announce, report],
  );

  const pickMood = useCallback(
    async (date: DateStr, mood: MoodLevel | null): Promise<SaveJournalResult | null> => {
      try {
        const r = await saveMood(db, date, mood, today);
        announce(r);
        return r;
      } catch (e) {
        report(e);
        return null;
      }
    },
    [db, today, announce, report],
  );

  return { save, pickMood };
}
