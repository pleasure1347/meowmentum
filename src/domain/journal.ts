import { addDays, isDateStr, type DateStr } from '../lib/dates';
import type { DomainErrorCode } from './errors';
import type { SyncFields } from './types';

/** 1 = awful … 5 = great (SPEC §5b). */
export type MoodLevel = 1 | 2 | 3 | 4 | 5;
export const MOOD_LEVELS: readonly MoodLevel[] = [1, 2, 3, 4, 5];

/** Feelings that can go with a mood (any number, none needed). A fixed list, so stats can group them. */
export const MOOD_TAGS = [
  'happy',
  'calm',
  'grateful',
  'excited',
  'productive',
  'tired',
  'stressed',
  'anxious',
  'sad',
  'angry',
  'lonely',
  'unwell',
] as const;
export type MoodTag = (typeof MOOD_TAGS)[number];

export const isMoodTag = (value: unknown): value is MoodTag => MOOD_TAGS.includes(value as MoodTag);

/** Known tags only, each once, in list order. */
export const normalizeTags = (tags: readonly unknown[]): MoodTag[] => MOOD_TAGS.filter((tag) => tags.includes(tag));

/** `on-time`: written on the day itself (pays fish); `backfill`: an older day (free, no fish). */
export type EntrySource = 'on-time' | 'backfill';

/**
 * One day's mood and journal. The id is the date, so each day has one entry
 * and two devices never duplicate it. Mood and journal are separate parts:
 * either can be filled on its own, and each pays its own fish.
 */
export interface JournalEntry extends SyncFields {
  id: DateStr;
  date: DateStr;
  mood: MoodLevel | null;
  /** Set while there is a mood: when it was first recorded. */
  moodSource: EntrySource | null;
  text: string;
  /** Set while the text counts as finished: when it first did. */
  textSource: EntrySource | null;
  /** Feelings picked for the day; no fish of their own. */
  tags: MoodTag[];
}

export const MOOD_FISH = 2;
export const JOURNAL_FISH = 3;
/** A journal counts as written from this many characters, spaces not counted (SPEC §5b). */
export const JOURNAL_MIN_CHARS = 20;
export const JOURNAL_MAX_CHARS = 5000;

export const isMoodLevel = (value: unknown): value is MoodLevel => MOOD_LEVELS.includes(value as MoodLevel);

/** Characters that count: spaces and line breaks don't; an emoji counts once. */
export const journalLength = (text: string): number => [...text.replace(/\s/gu, '')].length;

export const isJournalWritten = (text: string): boolean => journalLength(text) >= JOURNAL_MIN_CHARS;

export const entrySourceFor = (date: DateStr, today: DateStr): EntrySource => (date === today ? 'on-time' : 'backfill');

export interface JournalInput {
  date: DateStr;
  mood: MoodLevel | null;
  text: string;
  /** Leave out for none. */
  tags?: readonly MoodTag[];
}

export function validateJournal(input: JournalInput, today: DateStr): DomainErrorCode | null {
  if (!isDateStr(input.date) || input.date > today) return 'journal-date';
  if (input.mood !== null && !isMoodLevel(input.mood)) return 'journal-mood';
  if ([...input.text].length > JOURNAL_MAX_CHARS) return 'journal-too-long';
  if (input.tags && !input.tags.every(isMoodTag)) return 'journal-tag';
  return null;
}

/**
 * The entry after a save. Each part keeps the source it got when it first
 * appeared (an edit keeps its reward); clearing a part forgets it, so filling
 * it again later is judged on that day like a new one.
 */
export function nextJournalEntry(existing: JournalEntry | undefined, input: JournalInput, today: DateStr, now: number): JournalEntry {
  const alive = existing !== undefined && existing.deletedAt === null;
  const text = input.text.trim();
  const source = entrySourceFor(input.date, today);
  const moodSource = input.mood === null ? null : alive && existing.moodSource !== null ? existing.moodSource : source;
  const textSource = !isJournalWritten(text) ? null : alive && existing.textSource !== null ? existing.textSource : source;
  return {
    id: input.date,
    date: input.date,
    mood: input.mood,
    moodSource,
    text,
    textSource,
    tags: normalizeTags(input.tags ?? []),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    deletedAt: null,
  };
}

export type WalletJournal = Pick<JournalEntry, 'mood' | 'moodSource' | 'text' | 'textSource' | 'deletedAt'>;

export const moodPays = (e: WalletJournal): boolean => e.deletedAt === null && e.mood !== null && e.moodSource === 'on-time';
export const journalPays = (e: WalletJournal): boolean =>
  e.deletedAt === null && e.textSource === 'on-time' && isJournalWritten(e.text);

/** Fish an entry is worth right now: +2 for today's mood, +3 for today's written journal. */
export const entryFish = (e: WalletJournal): number => (moodPays(e) ? MOOD_FISH : 0) + (journalPays(e) ? JOURNAL_FISH : 0);

/** Whether the entry holds anything worth keeping (a mood, a feeling or any text). */
export const hasContent = (e: Pick<JournalEntry, 'mood' | 'text' | 'tags'>): boolean =>
  e.mood !== null || e.tags.length > 0 || e.text.trim() !== '';

/** How many days of a month had each mood (index 0 = mood 1). */
export function moodCounts(entries: readonly Pick<JournalEntry, 'date' | 'mood'>[], month: string): number[] {
  const counts = [0, 0, 0, 0, 0];
  for (const e of entries) if (e.mood !== null && e.date.startsWith(month)) counts[e.mood - 1] = (counts[e.mood - 1] ?? 0) + 1;
  return counts;
}

/** Days in a row with a mood or journal, ending today (or yesterday, while today is still open). */
export function journalStreak(dates: ReadonlySet<DateStr>, today: DateStr): number {
  let day = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(day)) {
    n += 1;
    day = addDays(day, -1);
  }
  return n;
}
