import type { DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import type { LedgerEntry } from '../domain/economy';
import { buyBlock, normalizeOutfit, ownedItems, purchaseId, shopItem, toggleWear, type Outfit } from '../domain/shop';
import type { MeowmentumDB } from './db';
import { loadWallet, walletTables } from './economyRepo';

export const OUTFIT_KEY = 'catOutfit';

async function loadOwned(db: MeowmentumDB): Promise<Set<string>> {
  return ownedItems(await db.ledger.toArray());
}

/** The companion's outfit, checked against what is owned. Call inside a transaction with `ledger` and `kv`, or alone. */
export async function loadOutfit(db: MeowmentumDB): Promise<Outfit> {
  const [owned, row] = await Promise.all([loadOwned(db), db.kv.get(OUTFIT_KEY)]);
  return normalizeOutfit(row?.value, owned);
}

export interface ShopState {
  owned: Set<string>;
  outfit: Outfit;
}

export async function loadShop(db: MeowmentumDB): Promise<ShopState> {
  return db.transaction('r', [db.ledger, db.kv], async () => ({ owned: await loadOwned(db), outfit: await loadOutfit(db) }));
}

/**
 * Buy an item once, then show it off right away: a new cat becomes the
 * companion, a new accessory goes on (replacing its slot).
 */
export async function buyItem(db: MeowmentumDB, itemId: string, today: DateStr, now = Date.now()): Promise<void> {
  const item = shopItem(itemId);
  if (!item) throw new DomainError('unknown-item');
  await db.transaction('rw', [...walletTables(db), db.kv], async () => {
    const owned = await loadOwned(db);
    const block = buyBlock(item, await loadWallet(db), owned);
    if (block === 'owned') throw new DomainError('already-owned');
    if (block) throw new DomainError(block);
    const entry: LedgerEntry = {
      id: purchaseId(item.id),
      kind: 'shop-buy',
      fish: item.currency === 'fish' ? -item.price : 0,
      clovers: item.currency === 'clovers' ? -item.price : 0,
      cards: 0,
      date: today,
      ref: item.id,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.ledger.put(entry);
    const outfit = await loadOutfit(db);
    const next = item.kind === 'cat' ? { ...outfit, cat: item.id } : outfit.wear[item.slot] === item.id ? outfit : toggleWear(outfit, item);
    await db.kv.put({ key: OUTFIT_KEY, value: next, updatedAt: now });
  });
}

/** Save the outfit; anything not owned is dropped rather than stored. */
export async function saveOutfit(db: MeowmentumDB, outfit: Outfit, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.ledger, db.kv], async () => {
    const clean = normalizeOutfit(outfit, await loadOwned(db));
    await db.kv.put({ key: OUTFIT_KEY, value: clean, updatedAt: now });
  });
}
