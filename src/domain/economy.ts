import type { DateStr } from '../lib/dates';
import { FOCUS_FISH, isFinished } from './focus';
import { entryFish, type WalletJournal } from './journal';
import { PLAN_FISH, taskEarns, type PlanTask } from './planner';
import { SLEEP_FISH } from './sleep';
import type { CompletionSource, SyncFields } from './types';

export const HABIT_FISH = 2;
export const CARD_PRICE = 60;
export const MAX_CARDS = 3;

/** Balances are always summed from records, never stored. */
export interface Wallet {
  /** Small dried fish (小鱼干); may dip below zero after unchecking. */
  fish: number;
  clovers: number;
  cards: number;
}

export interface WalletSources {
  checkIns: readonly { fish: number; clover: boolean; deletedAt: number | null }[];
  /** Habit check marks; `auto`: the habit is checked from sleep records. */
  completions: readonly WalletCompletion[];
  ledger: readonly { fish: number; clovers: number; cards: number; deletedAt: number | null }[];
  /** Sleep records: only last night's (`on-time`) earns fish (SPEC §5). */
  sleeps: readonly { source: 'on-time' | 'backfill'; deletedAt: number | null }[];
  /** Focus sessions: each finished pomodoro earns fish; giving up earns nothing (SPEC §6). */
  focusSessions: readonly { status: 'completed' | 'abandoned'; deletedAt: number | null }[];
  /** Milestones reached so far, each paying its fish (SPEC §9; derived, see `reachedMilestones`). */
  milestones: readonly { fish: number }[];
  /** Mood and journal entries: today's mood +2, today's written journal +3 (SPEC §5b). */
  journals?: readonly WalletJournal[];
  /** Planner tasks: each one done on its own day +2 (SPEC §5c). */
  plans?: readonly Pick<PlanTask, 'kind' | 'date' | 'doneAt' | 'doneOn' | 'deletedAt' | 'droppedAt'>[];
}

export interface WalletCompletion {
  source: CompletionSource;
  auto: boolean;
  deletedAt: number | null;
}

/**
 * Every live check mark pays, backfills included (they cost a card), except
 * the free automatic marks on older nights: the early-night habit is checked
 * from backfilled sleep records without a card, and only last night pays
 * (2026-12-09 user decision).
 */
export const completionEarns = (c: WalletCompletion): boolean => c.deletedAt === null && !(c.auto && c.source === 'backfill');

export function computeWallet({ checkIns, completions, ledger, sleeps, focusSessions, milestones, journals = [], plans = [] }: WalletSources): Wallet {
  const wallet: Wallet = { fish: completions.filter(completionEarns).length * HABIT_FISH, clovers: 0, cards: 0 };
  for (const c of checkIns) {
    if (c.deletedAt !== null) continue;
    wallet.fish += c.fish;
    if (c.clover) wallet.clovers += 1;
  }
  for (const e of ledger) {
    if (e.deletedAt !== null) continue;
    wallet.fish += e.fish;
    wallet.clovers += e.clovers;
    wallet.cards += e.cards;
  }
  for (const s of sleeps) {
    if (s.deletedAt === null && s.source === 'on-time') wallet.fish += SLEEP_FISH;
  }
  for (const s of focusSessions) {
    if (isFinished(s)) wallet.fish += FOCUS_FISH;
  }
  for (const m of milestones) wallet.fish += m.fish;
  for (const j of journals) wallet.fish += entryFish(j);
  for (const p of plans) if (taskEarns(p)) wallet.fish += PLAN_FISH;
  return wallet;
}

export type BuyCardBlock = 'max-cards' | 'not-enough-fish';

export function buyCardBlock(wallet: Wallet): BuyCardBlock | null {
  if (wallet.cards >= MAX_CARDS) return 'max-cards';
  if (wallet.fish < CARD_PRICE) return 'not-enough-fish';
  return null;
}

/** Spending and other non-check-in balance changes (purchases, card uses…). */
export type LedgerKind = 'card-buy' | 'card-use' | 'shop-buy';

export interface LedgerEntry extends SyncFields {
  id: string;
  kind: LedgerKind;
  fish: number;
  clovers: number;
  cards: number;
  /** Local date it happened. */
  date: DateStr;
  /** What it was for, e.g. the completion or check-in id a card filled. */
  ref: string | null;
}
