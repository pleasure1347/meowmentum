import type { PlanTask } from '../domain/planner';
import { addClass, addIdea, addTask, setTaskDone } from './plannerRepo';
import type { FocusSession } from '../domain/focus';
import type { MoodLevel, MoodTag } from '../domain/journal';
import type { Translate } from '../i18n';
import { addDays, eachDay, toLocalNoon, weekdayIndex, type DateStr } from '../lib/dates';
import type { HabitColor } from '../domain/habitColors';
import { setDayDone } from './completionsRepo';
import type { MeowmentumDB } from './db';
import { checkIn } from './economyRepo';
import { recordFocusSession } from './focusRepo';
import { createHabit } from './habitsRepo';
import { saveJournal } from './journalRepo';
import { buyItem, saveOutfit } from './shopRepo';
import { saveSleep } from './sleepRepo';

/** Days of made-up history before today. */
export const DEMO_DAYS = 150;
/** The check-in streak the demo opens on (today's check-in is left to try). */
export const CHECK_IN_DAYS = 60;

/** A small seeded random generator (mulberry32), so the demo looks the same every time. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mostly good days, a few low ones. */
const MOOD_WEIGHTS: readonly MoodLevel[] = [2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5];
/** Feelings that fit each mood, for the made-up days. */
const DEMO_TAGS: Record<MoodLevel, readonly MoodTag[]> = {
  1: ['tired', 'sad', 'unwell'],
  2: ['tired', 'stressed', 'anxious'],
  3: ['tired', 'calm', 'productive'],
  4: ['calm', 'productive', 'grateful'],
  5: ['happy', 'excited', 'grateful'],
};
const JOURNAL_LINES = ['demo.journal.1', 'demo.journal.2', 'demo.journal.3', 'demo.journal.4', 'demo.journal.5', 'demo.journal.6'] as const;

const clock = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * Fill an empty database with two months of believable, generic history
 * (SPEC §13: water, reading, exercise…), by replaying each day through the
 * same functions the app uses. Fish, streaks and milestones then add up
 * exactly as they would for a real user. Today is left half done, so the
 * check-in and a few ticks are there to try.
 */
export async function seedDemo(db: MeowmentumDB, today: DateStr, t: Translate, random = seededRandom(20261210)): Promise<void> {
  const start = addDays(today, -DEMO_DAYS);
  const at = (d: DateStr, hour: number) => toLocalNoon(d).getTime() + (hour - 12) * 3_600_000;
  const chance = (p: number) => random() < p;
  const moodRandom = seededRandom(20261217);
  const habit = (name: string, color: HabitColor, extra: { pinned?: boolean; focusGoal?: number } = {}) =>
    createHabit(
      db,
      { name, color, startDate: start, nextDayConfirm: false, pinned: extra.pinned ?? false, focusGoal: extra.focusGoal ?? null },
      start,
      at(start, 9),
    );

  await db.transaction('rw', db.tables, async () => {
    const water = await habit(t('demo.water'), 'aqua', { pinned: true });
    const reading = await habit(t('demo.reading'), 'blue');
    const exercise = await habit(t('demo.exercise'), 'orange');
    await habit(t('demo.deepWork'), 'violet', { focusGoal: 2 });

    const done = (id: string, d: DateStr, now: number) => setDayDone(db, id, d, true, d, now);
    let focusIndex = 0;
    const focus = async (d: DateStr, hour: number, completed = true) => {
      const startedAt = at(d, hour) + Math.floor(random() * 40) * 60_000;
      const focusedMs = completed ? 25 * 60_000 : Math.floor(5 + random() * 15) * 60_000;
      const session: FocusSession = {
        id: `demo-focus-${focusIndex++}`,
        date: d,
        startedAt,
        endedAt: startedAt + focusedMs,
        durationMs: 25 * 60_000,
        focusedMs,
        status: completed ? 'completed' : 'abandoned',
        createdAt: startedAt,
        updatedAt: startedAt + focusedMs,
        deletedAt: null,
      };
      await recordFocusSession(db, session, d, session.endedAt);
    };

    for (const d of eachDay(start, today)) {
      const isToday = d === today;
      const weekend = weekdayIndex(d) >= 5;
      // The last month is unbroken, so the demo opens on a long streak.
      const recent = d >= addDays(today, -30);

      // Last night's sleep, recorded in the morning: bed around 23:10, up around 7:10.
      const night = addDays(d, -1);
      if (night >= start && (recent || chance(0.85))) {
        const bed = 23 * 60 + 10 + (random() - 0.45) * 110 + (weekend ? 35 : 0);
        const wake = 7 * 60 + 10 + (random() - 0.4) * 60 + (weekend ? 50 : 0);
        await saveSleep(
          db,
          { night, bedtime: clock(bed), wake: clock(wake), quality: 3 + Math.floor(random() * 2.6), note: '' },
          d,
          t('sleep.habitName'),
          at(d, 8),
        );
      }

      if (isToday) {
        // Half done: water ticked and one pomodoro; the check-in is left to try.
        await done(water.id, d, at(d, 10));
        await focus(d, 9);
        continue;
      }

      // Check-ins began two months ago and never broke (a gap would bring up the backfill offer).
      if (d >= addDays(today, -CHECK_IN_DAYS)) await checkIn(db, d, random, at(d, 8));
      if (recent || chance(0.88)) await done(water.id, d, at(d, 20));
      if (chance(0.72)) await done(reading.id, d, at(d, 22));
      if (chance(weekend ? 0.45 : 0.62)) await done(exercise.id, d, at(d, 19));

      const pomodoros = weekend ? Math.floor(random() * 2.2) : Math.floor(random() * 4.6);
      for (let i = 0; i < pomodoros; i++) await focus(d, 9 + i * 1.5);
      if (chance(0.08)) await focus(d, 16, false);

      // Moods for the last six weeks, now and then a few lines (today's is left to try).
      // Its own random stream, so the rest of the demo stays the same as before.
      if (d >= addDays(today, -42) && moodRandom() < 0.85) {
        const mood = MOOD_WEIGHTS[Math.floor(moodRandom() * MOOD_WEIGHTS.length)] ?? 4;
        const line = moodRandom() < 0.4 ? JOURNAL_LINES[Math.floor(moodRandom() * JOURNAL_LINES.length)] : undefined;
        const pool = DEMO_TAGS[mood];
        const tags = [pool[Math.floor(moodRandom() * pool.length)], moodRandom() < 0.4 ? pool[Math.floor(moodRandom() * pool.length)] : undefined];
        await saveJournal(db, { date: d, mood, text: line ? t(line) : '', tags: tags.filter((x): x is MoodTag => x !== undefined) }, d, at(d, 22));
      }
    }
  });

  // Today's plan for the screenshots: one done, one now-ish, one later; and a weekly class.
  const hour = new Date().getHours();
  const startAt = (h: number) => `${String(Math.min(Math.max(h, 0), 22)).padStart(2, '0')}:00`;
  const first = await addTask(db, { date: today, title: t('demo.planReading'), start: startAt(hour - 2), minutes: 30 }, today, at(today, 7));
  await setTaskDone(db, first.id, true, today, at(today, 8));
  await addTask(db, { date: today, title: t('demo.planReport'), start: startAt(hour), minutes: 60 }, today, at(today, 7));
  await addTask(db, { date: today, title: t('demo.planGym'), start: startAt(hour + 2), minutes: 45 }, today, at(today, 7));
  await addClass(db, { title: t('demo.planClass'), weekdays: [0, 2, 4], start: '09:00', minutes: 90 }, at(start, 9));
  await addTask(db, { date: today, title: t('demo.planLunch'), start: '12:30', minutes: 45, kind: 'block' }, today, at(today, 7));

  // Six weeks of past plans for the stats page, on their own random stream.
  const planRandom = seededRandom(20261225);
  const titles = ['demo.planReading', 'demo.planReport', 'demo.planGym'] as const;
  const history: PlanTask[] = [];
  for (let back = 42; back >= 1; back--) {
    const d = addDays(today, -back);
    if (planRandom() > (weekdayIndex(d) >= 5 ? 0.45 : 0.8)) continue;
    const count = 1 + Math.floor(planRandom() * 3);
    if (planRandom() < 0.6) {
      history.push({
        id: `demo-lunch-${back}`,
        date: d,
        kind: 'block',
        title: t('demo.planLunch'),
        firstStep: '',
        start: '12:30',
        minutes: 45,
        doneAt: null,
        doneOn: null,
        droppedAt: null,
        startedAt: null,
        createdAt: at(d, 7),
        updatedAt: at(d, 7),
        deletedAt: null,
      });
    }
    for (let i = 0; i < count; i++) {
      const roll = planRandom();
      const startHour = 9 + Math.floor(planRandom() * 10);
      const minutes = [30, 45, 60, 90][Math.floor(planRandom() * 4)]!;
      const doneAt = roll < 0.72 ? at(d, startHour + 1) : null;
      // Most done tasks were started from "start focus": real time ran 0.7× to 1.9× the plan.
      const timed = doneAt !== null && planRandom() < 0.75;
      const actual = Math.round(minutes * (0.7 + planRandom() * 1.2));
      history.push({
        id: `demo-plan-${back}-${i}`,
        date: d,
        kind: 'task',
        title: t(titles[Math.floor(planRandom() * titles.length)]!),
        firstStep: '',
        start: `${String(startHour).padStart(2, '0')}:${planRandom() < 0.5 ? '00' : '30'}`,
        minutes,
        doneAt,
        doneOn: doneAt !== null ? d : null,
        startedAt: timed ? doneAt - actual * 60_000 : null,
        // Whatever wasn't done was dropped that evening: the demo leaves nothing hanging.
        droppedAt: roll >= 0.72 ? at(d, 21) : null,
        createdAt: at(d, 7),
        updatedAt: at(d, 21),
        deletedAt: null,
      });
    }
  }
  await db.planTasks.bulkAdd(history);
  // A few things on the not-yet-timed list.
  for (const [i, key] of (['demo.idea1', 'demo.idea2', 'demo.idea3', 'demo.idea4'] as const).entries()) await addIdea(db, t(key), at(addDays(today, -4 + i), 20));

  // Spend some of the fish; whatever can't be afforded is skipped.
  const owned: string[] = [];
  for (const item of ['cat-calico', 'acc-scarf', 'acc-bow', 'acc-glasses', 'cat-black', 'acc-bell', 'acc-flower', 'acc-clover-clip', 'cat-white']) {
    try {
      await buyItem(db, item, today);
      owned.push(item);
    } catch {
      // not enough fish for this one
    }
  }
  // Dressed for the screenshots: the calico in a scarf and bow.
  if (owned.includes('cat-calico')) {
    await saveOutfit(db, { cat: 'cat-calico', wear: { neck: 'acc-scarf', head: 'acc-bow' }, names: { 'cat-calico': t('demo.catName') } });
  }
}
