import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MeowmentumDB } from './db';
import { createHabit } from './habitsRepo';
import { setDayDone } from './completionsRepo';
import { buyCard, checkIn, fillCheckInGap, loadWallet } from './economyRepo';

const TODAY = '2026-12-09';
let db: MeowmentumDB;
const never = () => 0.99;
const always = () => 0;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

/** Check in on each of `days` (in order), as if on that day. */
async function checkInOn(days: string[], random = never) {
  for (const d of days) await checkIn(db, d, random);
}

describe('checkIn', () => {
  it('pays 10 fish and refuses a second check-in the same day', async () => {
    const { checkIn: c, streakDay } = await checkIn(db, TODAY, never);
    expect(c).toMatchObject({ id: TODAY, fish: 10, clover: false, source: 'on-time' });
    expect(streakDay).toBe(1);
    await expect(checkIn(db, TODAY, never)).rejects.toMatchObject({ code: 'already-checked-in' });
    expect(await loadWallet(db)).toEqual({ fish: 10, clovers: 0, cards: 0 });
  });

  it('pays 30 on the 7th day in a row and drops clovers by chance', async () => {
    await checkInOn(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
    const { checkIn: c, streakDay } = await checkIn(db, TODAY, always);
    expect(streakDay).toBe(7);
    expect(c).toMatchObject({ fish: 30, clover: true });
    // Plus the 7-day check-in milestone (+14, SPEC §9).
    expect(await loadWallet(db)).toEqual({ fish: 6 * 10 + 30 + 14, clovers: 1, cards: 0 });
  });

  it('rolls against the streak-scaled chance', async () => {
    // Day 1 chance is 5%: 0.049 drops, 0.05 does not.
    expect((await checkIn(db, '2026-12-01', () => 0.049)).checkIn.clover).toBe(true);
    await db.checkIns.clear();
    expect((await checkIn(db, '2026-12-01', () => 0.05)).checkIn.clover).toBe(false);
  });
});

describe('cards', () => {
  it('cost 60 fish, stack to 3, and need the fish', async () => {
    await expect(buyCard(db, TODAY)).rejects.toMatchObject({ code: 'not-enough-fish' });
    const days = Array.from({ length: 25 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    await checkInOn(days); // 25 days: 3 week bonuses → 22×10 + 3×30 = 310 fish, plus the 7- and 21-day milestones (14 + 42)
    expect((await loadWallet(db)).fish).toBe(310 + 14 + 42);
    await buyCard(db, TODAY);
    await buyCard(db, TODAY);
    await buyCard(db, TODAY);
    await expect(buyCard(db, TODAY)).rejects.toMatchObject({ code: 'max-cards' });
    expect(await loadWallet(db)).toEqual({ fish: 310 + 14 + 42 - 180, clovers: 0, cards: 3 });
  });
});

describe('fillCheckInGap', () => {
  async function withCards(n: number) {
    for (let i = 0; i < n; i++) {
      await db.ledger.put({
        id: crypto.randomUUID(), kind: 'card-buy', fish: 0, clovers: 0, cards: 1,
        date: TODAY, ref: null, createdAt: 0, updatedAt: 0, deletedAt: null,
      });
    }
  }

  it('fills missed days with cards, earning nothing, and joins the streak', async () => {
    await checkInOn(['2026-12-05', '2026-12-06']);
    await withCards(2);
    expect(await fillCheckInGap(db, TODAY)).toEqual(['2026-12-07', '2026-12-08']);
    const { streakDay } = await checkIn(db, TODAY, never);
    expect(streakDay).toBe(5);
    const filled = await db.checkIns.get('2026-12-07');
    expect(filled).toMatchObject({ source: 'backfill', fish: 0, clover: false });
    expect(await loadWallet(db)).toEqual({ fish: 30, clovers: 0, cards: 0 });
  });

  it('needs a card per missed day and something to fill', async () => {
    await expect(fillCheckInGap(db, TODAY)).rejects.toMatchObject({ code: 'nothing-to-fill' });
    await checkInOn(['2026-12-05']);
    await withCards(2);
    await expect(fillCheckInGap(db, TODAY)).rejects.toMatchObject({ code: 'no-card', detail: { need: 3, have: 2 } });
  });
});

describe('habit backfill', () => {
  it('spends one card, still earns 2 fish, and is refused without a card', async () => {
    const h = await createHabit(db, { name: 'Water', color: 'blue', startDate: '2026-12-01', nextDayConfirm: false, pinned: false }, TODAY);
    await expect(setDayDone(db, h.id, '2026-12-05', true, TODAY)).rejects.toMatchObject({ code: 'no-card' });
    await checkInOn(Array.from({ length: 6 }, (_, i) => `2026-11-0${i + 1}`)); // 60 fish
    await buyCard(db, TODAY);
    expect(await setDayDone(db, h.id, '2026-12-05', true, TODAY)).toBe('backfill');
    expect(await loadWallet(db)).toEqual({ fish: 60 - 60 + 2, clovers: 0, cards: 0 });
    // Today's check is free, and unchecking takes its 2 fish back.
    await setDayDone(db, h.id, TODAY, true, TODAY);
    await setDayDone(db, h.id, TODAY, false, TODAY);
    expect((await loadWallet(db)).fish).toBe(2);
  });
});
