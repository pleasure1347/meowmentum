import type { DateStr } from '../lib/dates';
import { checkInReward, cloverChance, missedGap, streakDayFor } from '../domain/checkin';
import { DomainError } from '../domain/errors';
import { buyCardBlock, CARD_PRICE, computeWallet, type LedgerEntry, type Wallet } from '../domain/economy';
import { reachedMilestones } from '../domain/milestones';
import type { CheckIn } from '../domain/types';
import type { MeowmentumDB } from './db';

/** Every table the wallet is summed from. A transaction that reads the wallet must include all of them. */
export const walletTables = (db: MeowmentumDB) => [db.habits, db.checkIns, db.completions, db.ledger, db.sleep, db.focusSessions, db.journal, db.planTasks];

/** Sum the wallet from records. Call inside a transaction that includes `walletTables`. */
export async function loadWallet(db: MeowmentumDB): Promise<Wallet> {
  const [habits, checkIns, completions, ledger, sleeps, focusSessions, journals, plans] = await Promise.all([
    db.habits.toArray(),
    db.checkIns.toArray(),
    db.completions.toArray(),
    db.ledger.toArray(),
    db.sleep.toArray(),
    db.focusSessions.toArray(),
    db.journal.toArray(),
    db.planTasks.toArray(),
  ]);
  // Habits checked from sleep records, deleted ones included (their marks are tombstoned with them).
  const auto = new Set(habits.filter((h) => h.autoCheck != null).map((h) => h.id));
  return computeWallet({
    checkIns,
    completions: completions.map((c) => ({ source: c.source, auto: auto.has(c.habitId), deletedAt: c.deletedAt })),
    ledger,
    sleeps,
    focusSessions,
    milestones: reachedMilestones({ habits, completions, checkIns, focusSessions }),
    journals,
    plans,
  });
}

async function checkInDays(db: MeowmentumDB): Promise<Set<DateStr>> {
  return new Set((await db.checkIns.toArray()).filter((c) => c.deletedAt === null).map((c) => c.date));
}

function ledgerEntry(fields: Pick<LedgerEntry, 'kind' | 'fish' | 'cards' | 'date' | 'ref'>, now: number): LedgerEntry {
  return { id: crypto.randomUUID(), clovers: 0, createdAt: now, updatedAt: now, deletedAt: null, ...fields };
}

export interface CheckInResult {
  checkIn: CheckIn;
  /** Streak length including today. */
  streakDay: number;
}

/** Today's check-in: rolls the clover and records the reward. `random` is injectable for tests. */
export async function checkIn(db: MeowmentumDB, today: DateStr, random = Math.random, now = Date.now()): Promise<CheckInResult> {
  return db.transaction('rw', db.checkIns, async () => {
    const days = await checkInDays(db);
    if (days.has(today)) throw new DomainError('already-checked-in');
    const streakDay = streakDayFor(days, today);
    const record: CheckIn = {
      id: today,
      date: today,
      source: 'on-time',
      fish: checkInReward(streakDay),
      clover: random() < cloverChance(streakDay),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.checkIns.put(record);
    return { checkIn: record, streakDay };
  });
}

export async function buyCard(db: MeowmentumDB, today: DateStr, now = Date.now()) {
  await db.transaction('rw', walletTables(db), async () => {
    const block = buyCardBlock(await loadWallet(db));
    if (block) throw new DomainError(block);
    await db.ledger.put(ledgerEntry({ kind: 'card-buy', fish: -CARD_PRICE, cards: 1, date: today, ref: null }, now));
  });
}

/** Fill the missed check-in days before the current run, one card each. Returns the filled days. */
export async function fillCheckInGap(db: MeowmentumDB, today: DateStr, now = Date.now()): Promise<DateStr[]> {
  return db.transaction('rw', walletTables(db), async () => {
    const gap = missedGap(await checkInDays(db), today);
    if (gap.length === 0) throw new DomainError('nothing-to-fill');
    const wallet = await loadWallet(db);
    if (wallet.cards < gap.length) throw new DomainError('no-card', { need: gap.length, have: wallet.cards });
    for (const date of gap) {
      await db.checkIns.put({ id: date, date, source: 'backfill', fish: 0, clover: false, createdAt: now, updatedAt: now, deletedAt: null });
      await db.ledger.put(ledgerEntry({ kind: 'card-use', fish: 0, cards: -1, date: today, ref: `checkin:${date}` }, now));
    }
    return gap;
  });
}

/** Spend one card for a habit backfill. Call inside a transaction that includes the wallet tables. */
export async function spendCardFor(db: MeowmentumDB, ref: string, today: DateStr, now: number) {
  const wallet = await loadWallet(db);
  if (wallet.cards < 1) throw new DomainError('no-card', { need: 1, have: wallet.cards });
  await db.ledger.put(ledgerEntry({ kind: 'card-use', fish: 0, cards: -1, date: today, ref }, now));
}
