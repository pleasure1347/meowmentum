import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Trash2 } from 'lucide-react';
import { PageHelp } from '../components/guide/PageHelp';
import { MoodCalendar } from '../components/journal/MoodCalendar';
import { MoodFace } from '../components/journal/MoodFace';
import { MoodPicker } from '../components/journal/MoodPicker';
import { TagChips, TagPicker } from '../components/journal/TagPicker';
import { useJournalSave } from '../components/journal/useJournalSave';
import { Fish } from '../components/pixel/Fish';
import { Button, IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useJournal } from '../db/DbContext';
import {
  isJournalWritten,
  JOURNAL_FISH,
  JOURNAL_MAX_CHARS,
  JOURNAL_MIN_CHARS,
  journalLength,
  journalPays,
  journalStreak,
  MOOD_FISH,
  moodPays,
  type JournalEntry,
  type MoodLevel,
  type MoodTag,
} from '../domain/journal';
import { useI18n } from '../i18n';
import { addDays, firstOfMonth, type DateStr } from '../lib/dates';
import { MASK, usePrivateMode } from '../lib/privacy';
import { useToday } from '../lib/today';

interface Draft {
  date: DateStr;
  mood: MoodLevel | null;
  text: string;
  tags: MoodTag[];
}

const draftFor = (date: DateStr, entry: JournalEntry | undefined): Draft => ({
  date,
  mood: entry?.mood ?? null,
  text: entry?.text ?? '',
  tags: entry?.tags ?? [],
});

const isDirty = (draft: Draft, entry: JournalEntry | undefined) =>
  draft.mood !== (entry?.mood ?? null) ||
  draft.text.trim() !== (entry?.text ?? '') ||
  draft.tags.join() !== (entry?.tags ?? []).join();

export function JournalPage() {
  const entries = useJournal();
  if (entries === undefined) return null;
  return <Journal entries={entries} />;
}

function Journal({ entries }: { entries: JournalEntry[] }) {
  const today = useToday();
  const { t, fmt } = useI18n();
  const privateMode = usePrivateMode();
  const { save } = useJournalSave();
  const byDate = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);
  const [draft, setDraft] = useState<Draft>(() => draftFor(today, byDate.get(today)));
  const [month, setMonth] = useState(() => firstOfMonth(today));
  const [revealed, setRevealed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editorRef = useRef<HTMLElement>(null);

  const entry = byDate.get(draft.date);
  const dirty = isDirty(draft, entry);
  const isToday = draft.date === today;
  const length = journalLength(draft.text);
  const streak = journalStreak(new Set(entries.map((e) => e.date)), today);

  // The day changed elsewhere (the Today card, another tab): follow it unless there is unsaved typing.
  const shownEntry = useRef(entry);
  useEffect(() => {
    const before = shownEntry.current;
    shownEntry.current = entry;
    if (before === entry) return;
    setDraft((d) => (isDirty(d, before) ? d : draftFor(d.date, entry)));
  }, [entry]);

  // Leaving the page keeps what was typed.
  const pending = useRef<{ draft: Draft; dirty: boolean }>({ draft, dirty });
  pending.current = { draft, dirty };
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(
    () => () => {
      if (pending.current.dirty) void saveRef.current(pending.current.draft);
    },
    [],
  );

  const selectDay = async (date: DateStr) => {
    if (date > today) return;
    if (dirty) await save(draft);
    setDraft(draftFor(date, byDate.get(date)));
    setMonth(firstOfMonth(date));
  };

  const openDay = (date: DateStr) => {
    void selectDay(date);
    editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const monthEntries = entries.filter((e) => e.date.startsWith(month.slice(0, 7))).reverse();
  const hideText = privateMode && !revealed;

  return (
    <>
      <header className="mb-6">
        <p className="text-[13px] text-ink-2">{streak > 0 ? t('journal.streak', { n: streak }) : t('journal.tagline')}</p>
        <div className="mt-1 flex items-center gap-2">
          <h1 className="pixel pixel-36 text-ink">{t('nav.journal')}</h1>
          <PageHelp page="journal" />
        </div>
      </header>

      <div className="flex flex-col gap-4">
        <section ref={editorRef} aria-labelledby="journal-day" className="scroll-mt-20 rounded-3xl border border-line bg-surface p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <IconButton label={t('journal.prevDay')} onClick={() => void selectDay(addDays(draft.date, -1))}>
              <ChevronLeft size={18} />
            </IconButton>
            <div className="min-w-0 text-center">
              <h2 id="journal-day" className="text-[15px] font-semibold text-ink">
                {isToday ? t('journal.today') : fmt.weekdayLong(draft.date)}
              </h2>
              {isToday ? <p className="text-[12px] text-ink-3">{fmt.weekdayLong(draft.date)}</p> : <p className="text-[12px] text-ink-3">{t('journal.backfillNote')}</p>}
            </div>
            <IconButton label={t('journal.nextDay')} disabled={isToday} onClick={() => void selectDay(addDays(draft.date, 1))}>
              <ChevronRight size={18} />
            </IconButton>
          </div>

          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-[13px] font-medium text-ink-2">{t('journal.moodTitle')}</h3>
            {isToday ? <RewardTag fish={MOOD_FISH} done={entry ? moodPays(entry) : false} /> : null}
          </div>
          <MoodPicker value={draft.mood} allowClear onChange={(mood) => setDraft({ ...draft, mood })} />

          <h3 className="mb-1.5 mt-4 text-[13px] font-medium text-ink-2">
            {t('journal.tagsTitle')} <span className="font-normal text-ink-3">{t('journal.tagsHint')}</span>
          </h3>
          <TagPicker value={draft.tags} onChange={(tags) => setDraft({ ...draft, tags })} />

          <div className="mb-1.5 mt-5 flex items-center justify-between">
            <label htmlFor="journal-text" className="text-[13px] font-medium text-ink-2">
              {t('journal.textTitle')}
            </label>
            {isToday ? <RewardTag fish={JOURNAL_FISH} done={entry ? journalPays(entry) : false} /> : null}
          </div>
          {hideText ? (
            <button
              type="button"
              onClick={() => setRevealed(true)}
              className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-sm text-ink-2 transition hover:bg-surface-2"
            >
              <Eye size={18} />
              {t('journal.reveal')}
            </button>
          ) : (
            <textarea
              id="journal-text"
              value={draft.text}
              maxLength={JOURNAL_MAX_CHARS}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              placeholder={t('journal.placeholder')}
              rows={6}
              className="block w-full resize-y rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[15px] leading-relaxed text-ink outline-none transition placeholder:text-ink-3 focus:border-accent"
            />
          )}
          <p className="mt-1.5 text-[12px] text-ink-3" aria-live="polite">
            {isJournalWritten(draft.text)
              ? t('journal.lengthDone', { n: length })
              : t('journal.lengthLeft', { n: length, left: JOURNAL_MIN_CHARS - length, min: JOURNAL_MIN_CHARS })}
          </p>

          <div className="mt-4 flex items-center justify-between gap-2">
            {entry ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} />
                {t('journal.delete')}
              </Button>
            ) : (
              <span />
            )}
            <Button variant="primary" disabled={!dirty} onClick={() => void save(draft)}>
              {dirty || !entry ? t('journal.save') : t('journal.savedButton')}
            </Button>
          </div>
        </section>

        <MoodCalendar month={month} onMonth={setMonth} entries={byDate} selected={draft.date} today={today} onSelect={openDay} />

        {monthEntries.length > 0 ? (
          <section aria-labelledby="journal-list">
            <h2 id="journal-list" className="mb-2 px-1 text-sm font-semibold text-ink">
              {t('journal.listTitle', { month: fmt.monthTitle(month) })}
            </h2>
            <ul className="flex flex-col gap-2">
              {monthEntries.map((e) => (
                <li key={e.date}>
                  <button
                    type="button"
                    onClick={() => openDay(e.date)}
                    className={`flex w-full items-start gap-3 rounded-2xl border bg-surface px-4 py-3 text-left transition hover:border-line-strong hover:bg-surface-2 ${
                      e.date === draft.date ? 'border-accent' : 'border-line'
                    }`}
                  >
                    <span className="mt-0.5 grid w-[30px] shrink-0 place-items-center">
                      {e.mood ? <MoodFace level={e.mood} scale={3} /> : <span className="size-2 rounded-full bg-accent" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-ink">{fmt.weekdayLong(e.date)}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">
                        {e.text ? (privateMode ? MASK : e.text) : t('journal.moodOnly')}
                      </span>
                      <TagChips tags={e.tags} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {confirmDelete ? (
        <ConfirmDialog
          title={t('journal.deleteTitle')}
          body={isToday ? t('journal.deleteBodyToday') : t('journal.deleteBody')}
          confirmLabel={t('journal.delete')}
          tone="danger"
          onConfirm={async () => {
            await save({ date: draft.date, mood: null, text: '', tags: [] });
            setDraft(draftFor(draft.date, undefined));
          }}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </>
  );
}

function RewardTag({ fish, done }: { fish: number; done: boolean }) {
  const { t } = useI18n();
  return (
    <span className={`flex items-center gap-0.5 text-[12px] font-medium ${done ? 'text-ink-3' : 'text-ink-2'}`}>
      {done ? t('journal.earned', { fish }) : `+${fish}`}
      <Fish scale={1} />
    </span>
  );
}
