import { describe, expect, it } from 'vitest';
import {
  entryFish,
  isJournalWritten,
  JOURNAL_MAX_CHARS,
  journalLength,
  journalStreak,
  moodCounts,
  nextJournalEntry,
  validateJournal,
  type JournalEntry,
} from './journal';

const TODAY = '2026-12-17';
const YESTERDAY = '2026-12-16';
const LONG = '今天去公园散步，看到很多小猫在晒太阳很开心'; // 21 characters

const save = (existing: JournalEntry | undefined, input: Partial<Parameters<typeof nextJournalEntry>[1]>, today = TODAY, now = 1) =>
  nextJournalEntry(existing, { date: TODAY, mood: null, text: '', ...input }, today, now);

describe('journal length', () => {
  it('counts characters without spaces, emoji once', () => {
    expect(journalLength(' a b\nc ')).toBe(3);
    expect(journalLength('😺😺')).toBe(2);
    expect(journalLength(LONG)).toBe(21);
  });

  it('counts as written from 20 characters', () => {
    expect(isJournalWritten('一'.repeat(19))).toBe(false);
    expect(isJournalWritten('一'.repeat(20))).toBe(true);
    expect(isJournalWritten('I had a nice day today')).toBe(false); // 17 letters: spaces don't count
    expect(isJournalWritten('I had a really lovely day')).toBe(true);
  });
});

describe('fish for mood and journal (SPEC §5b)', () => {
  it('pays +2 for today’s mood and +3 for today’s written journal, separately', () => {
    expect(entryFish(save(undefined, { mood: 4 }))).toBe(2);
    expect(entryFish(save(undefined, { text: LONG }))).toBe(3);
    expect(entryFish(save(undefined, { mood: 2, text: LONG }))).toBe(5);
    expect(entryFish(save(undefined, { mood: 3, text: '有点累' }))).toBe(2);
  });

  it('lets older days be filled in for free', () => {
    const entry = save(undefined, { date: YESTERDAY, mood: 5, text: LONG });
    expect(entry.moodSource).toBe('backfill');
    expect(entry.textSource).toBe('backfill');
    expect(entryFish(entry)).toBe(0);
  });

  it('keeps today’s reward when the entry is edited later', () => {
    const first = save(undefined, { mood: 1, text: LONG });
    const edited = save(first, { mood: 5, text: `${LONG}！` }, '2026-12-18', 2);
    expect(entryFish(edited)).toBe(5);
    expect(edited.createdAt).toBe(1);
    expect(edited.updatedAt).toBe(2);
  });

  it('takes the reward away when a part is cleared, and judges it again when refilled', () => {
    const first = save(undefined, { mood: 3, text: LONG });
    const cleared = save(first, { mood: null, text: '短' });
    expect(entryFish(cleared)).toBe(0);
    expect(cleared.moodSource).toBeNull();
    expect(cleared.textSource).toBeNull();
    // Refilled the next day: no longer the day itself, so no fish.
    expect(entryFish(save(cleared, { mood: 3, text: LONG }, '2026-12-18'))).toBe(0);
    // Refilled the same day: pays again (it was taken away, so nothing is paid twice).
    expect(entryFish(save(cleared, { mood: 3, text: LONG }))).toBe(5);
  });

  it('judges a journal when it first reaches 20 characters', () => {
    const short = save(undefined, { text: '今天好累' });
    expect(short.textSource).toBeNull();
    expect(entryFish(save(short, { text: LONG }, '2026-12-18'))).toBe(0);
    expect(entryFish(save(short, { text: LONG }))).toBe(3);
  });

  it('pays nothing for a deleted entry', () => {
    expect(entryFish({ ...save(undefined, { mood: 4, text: LONG }), deletedAt: 5 })).toBe(0);
  });

  it('trims the text', () => {
    expect(save(undefined, { text: '  你好 \n' }).text).toBe('你好');
  });
});

describe('validateJournal', () => {
  const input = { date: TODAY, mood: 3 as const, text: '' };
  it('accepts today and older days', () => {
    expect(validateJournal(input, TODAY)).toBeNull();
    expect(validateJournal({ ...input, date: YESTERDAY, mood: null }, TODAY)).toBeNull();
  });
  it('rejects future days, bad moods and very long text', () => {
    expect(validateJournal({ ...input, date: '2026-12-18' }, TODAY)).toBe('journal-date');
    expect(validateJournal({ ...input, date: 'nope' }, TODAY)).toBe('journal-date');
    expect(validateJournal({ ...input, mood: 6 as never }, TODAY)).toBe('journal-mood');
    expect(validateJournal({ ...input, text: 'a'.repeat(JOURNAL_MAX_CHARS + 1) }, TODAY)).toBe('journal-too-long');
  });
});

describe('summaries', () => {
  it('counts moods in a month', () => {
    const entries = [
      { date: '2026-12-01', mood: 5 as const },
      { date: '2026-12-02', mood: 5 as const },
      { date: '2026-12-03', mood: null },
      { date: '2026-11-30', mood: 1 as const },
    ];
    expect(moodCounts(entries, '2026-12')).toEqual([0, 0, 0, 0, 2]);
  });

  it('counts days in a row, today still open', () => {
    expect(journalStreak(new Set([TODAY, YESTERDAY, '2026-12-15', '2026-12-13']), TODAY)).toBe(3);
    expect(journalStreak(new Set([YESTERDAY, '2026-12-15']), TODAY)).toBe(2);
    expect(journalStreak(new Set(['2026-12-15']), TODAY)).toBe(0);
  });
});

describe('feelings (tags)', () => {
  it('keeps known tags once, in list order, and pays no fish of their own', () => {
    const entry = save(undefined, { date: TODAY, tags: ['tired', 'happy', 'tired'] });
    expect(entry.tags).toEqual(['happy', 'tired']);
    expect(entryFish(entry)).toBe(0);
  });

  it('rejects unknown tags', () => {
    expect(validateJournal({ date: TODAY, mood: null, text: '', tags: ['nope' as never] }, TODAY)).toBe('journal-tag');
  });
});
