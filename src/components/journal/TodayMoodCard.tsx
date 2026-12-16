import { Link } from 'react-router';
import { ChevronRight, NotebookPen } from 'lucide-react';
import { useJournal } from '../../db/DbContext';
import { JOURNAL_FISH, MOOD_FISH, journalPays } from '../../domain/journal';
import { useI18n } from '../../i18n';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useToday } from '../../lib/today';
import { Fish } from '../pixel/Fish';
import { MoodPicker } from './MoodPicker';
import { useJournalSave } from './useJournalSave';

function Earn({ fish }: { fish: number }) {
  return (
    <span aria-hidden className="flex items-center gap-0.5 text-[12px] font-medium text-ink-2">
      +{fish}
      <Fish scale={1} />
    </span>
  );
}

/** Today's mood in one tap, plus a way into today's journal (SPEC §5b). */
export function TodayMoodCard() {
  const today = useToday();
  const entries = useJournal();
  const privateMode = usePrivateMode();
  const { pickMood } = useJournalSave();
  const { t } = useI18n();
  if (entries === undefined) return null;

  const entry = entries.find((e) => e.date === today);
  const mood = entry?.mood ?? null;
  const text = entry?.text ?? '';
  const written = entry ? journalPays(entry) : false;

  return (
    <section aria-labelledby="today-mood" className="rounded-2xl border border-line bg-surface px-4 pb-3 pt-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="today-mood" className="text-sm font-semibold text-ink">
          {t(mood === null ? 'journal.todayAsk' : 'journal.todayMood')}
        </h2>
        {mood === null ? (
          <>
            <span className="sr-only">{t('journal.moodEarnHint', { fish: MOOD_FISH })}</span>
            <Earn fish={MOOD_FISH} />
          </>
        ) : null}
      </div>
      <MoodPicker value={mood} onChange={(level) => void pickMood(today, level)} />
      <Link
        to="/journal"
        className="group mt-3 flex items-center gap-2.5 rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-sm transition hover:border-solid hover:bg-surface-2"
      >
        <NotebookPen size={16} className="shrink-0 text-ink-3" />
        <span className={`min-w-0 flex-1 truncate ${text ? 'text-ink' : 'text-ink-2'}`}>
          {text ? (privateMode ? MASK : text) : t('journal.todayWrite')}
        </span>
        {text === '' || !written ? (
          <>
            <span className="sr-only">{t('journal.textEarnHint', { fish: JOURNAL_FISH })}</span>
            <Earn fish={JOURNAL_FISH} />
          </>
        ) : null}
        <ChevronRight size={14} className="shrink-0 text-ink-3 transition group-hover:text-ink-2" />
      </Link>
    </section>
  );
}
