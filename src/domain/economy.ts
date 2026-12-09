import type { DateStr } from '../lib/dates';
import type { SyncFields } from './types';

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
  /** Live habit completions (every source earns, backfills included). */
  completionCount: number;
  ledger: readonly { fish: number; clovers: number; cards: number; deletedAt: number | null }[];
}

export function computeWallet({ checkIns, completionCount, ledger }: WalletSources): Wallet {
  const wallet: Wallet = { fish: completionCount * HABIT_FISH, clovers: 0, cards: 0 };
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
  return wallet;
}

export type BuyCardBlock = 'max-cards' | 'not-enough-fish';

export function buyCardBlock(wallet: Wallet): BuyCardBlock | null {
  if (wallet.cards >= MAX_CARDS) return 'max-cards';
  if (wallet.fish < CARD_PRICE) return 'not-enough-fish';
  return null;
}

/** Spending and other non-check-in balance changes (purchases, card uses…). */
export type LedgerKind = 'card-buy' | 'card-use';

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
