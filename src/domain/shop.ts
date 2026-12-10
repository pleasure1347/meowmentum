import type { Wallet } from './economy';

/**
 * The cat shop (SPEC §4 商店, prices confirmed 2026-12-10): cats and
 * accessories bought once with fish, a few limited ones with clovers.
 * What you own is derived from the ledger; what the cat wears lives in kv.
 */

export type CatId = 'cat-orange' | 'cat-black' | 'cat-cow' | 'cat-calico' | 'cat-white';
export type Slot = 'head' | 'neck' | 'face';
export type Currency = 'fish' | 'clovers';

interface ItemBase {
  id: string;
  price: number;
  currency: Currency;
}
export interface CatItem extends ItemBase {
  kind: 'cat';
  id: CatId;
}
export interface AccessoryItem extends ItemBase {
  kind: 'accessory';
  slot: Slot;
}
export type ShopItem = CatItem | AccessoryItem;

export const DEFAULT_CAT: CatId = 'cat-orange';

const cat = (id: CatId, price: number, currency: Currency = 'fish'): CatItem => ({ kind: 'cat', id, price, currency });
const acc = (id: string, slot: Slot, price: number, currency: Currency = 'fish'): AccessoryItem => ({
  kind: 'accessory',
  id,
  slot,
  price,
  currency,
});

/** Shop order: cats, then accessories cheapest first, then the clover limited items. */
export const CATALOG: readonly ShopItem[] = [
  cat('cat-orange', 0),
  cat('cat-black', 300),
  cat('cat-cow', 500),
  cat('cat-calico', 800),
  acc('acc-bow', 'head', 40),
  acc('acc-bell', 'neck', 50),
  acc('acc-flower', 'head', 60),
  acc('acc-scarf', 'neck', 80),
  acc('acc-glasses', 'face', 80),
  acc('acc-beanie', 'head', 100),
  acc('acc-shades', 'face', 120),
  acc('acc-wizard', 'head', 150),
  acc('acc-headphones', 'head', 150),
  acc('acc-crown', 'head', 200),
  acc('acc-clover-clip', 'head', 3, 'clovers'),
  acc('acc-clover-cape', 'neck', 6, 'clovers'),
  cat('cat-white', 12, 'clovers'),
];

const BY_ID = new Map(CATALOG.map((item) => [item.id, item]));

export function shopItem(id: string): ShopItem | undefined {
  return BY_ID.get(id);
}

/** Free items everyone starts with. */
export const STARTER_ITEMS: readonly string[] = CATALOG.filter((i) => i.price === 0).map((i) => i.id);

/** Ledger id of an item's purchase: one row per item, so two tabs (or, later, two devices) can't charge twice. */
export const purchaseId = (itemId: string) => `shop:${itemId}`;

/** Items owned: the free ones plus every live `shop-buy` entry. */
export function ownedItems(ledger: readonly { kind: string; ref: string | null; deletedAt: number | null }[]): Set<string> {
  const owned = new Set(STARTER_ITEMS);
  for (const e of ledger) {
    if (e.kind === 'shop-buy' && e.deletedAt === null && e.ref !== null && BY_ID.has(e.ref)) owned.add(e.ref);
  }
  return owned;
}

export type BuyBlock = 'owned' | 'not-enough-fish' | 'not-enough-clovers';

export function buyBlock(item: ShopItem, wallet: Wallet, owned: ReadonlySet<string>): BuyBlock | null {
  if (owned.has(item.id)) return 'owned';
  if (item.currency === 'fish' && wallet.fish < item.price) return 'not-enough-fish';
  if (item.currency === 'clovers' && wallet.clovers < item.price) return 'not-enough-clovers';
  return null;
}

/** What the companion looks like: one cat, at most one accessory per slot (shared by every cat), and names. */
export interface Outfit {
  cat: CatId;
  wear: Partial<Record<Slot, string>>;
  /** Names given to cats; a cat without one goes by its breed. */
  names: Partial<Record<CatId, string>>;
}

export const MAX_NAME_LENGTH = 12;
const SLOTS: readonly Slot[] = ['head', 'neck', 'face'];

export const DEFAULT_OUTFIT: Outfit = { cat: DEFAULT_CAT, wear: {}, names: {} };

/** Trim a cat name and cut it to `MAX_NAME_LENGTH` characters (code points, so emoji stay whole). */
export function cleanName(raw: string): string {
  return [...raw.trim().replace(/\s+/g, ' ')].slice(0, MAX_NAME_LENGTH).join('');
}

/**
 * Read a stored outfit defensively: anything unknown, not owned, or in the
 * wrong slot falls back to the default, so a bad value can never break the cat.
 */
export function normalizeOutfit(raw: unknown, owned: ReadonlySet<string>): Outfit {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const catItem = typeof value.cat === 'string' ? shopItem(value.cat) : undefined;
  const catId = catItem?.kind === 'cat' && owned.has(catItem.id) ? catItem.id : DEFAULT_CAT;

  const wear: Outfit['wear'] = {};
  const rawWear = (typeof value.wear === 'object' && value.wear !== null ? value.wear : {}) as Record<string, unknown>;
  for (const slot of SLOTS) {
    const id = rawWear[slot];
    const item = typeof id === 'string' ? shopItem(id) : undefined;
    if (item?.kind === 'accessory' && item.slot === slot && owned.has(item.id)) wear[slot] = item.id;
  }

  const names: Outfit['names'] = {};
  const rawNames = (typeof value.names === 'object' && value.names !== null ? value.names : {}) as Record<string, unknown>;
  for (const item of CATALOG) {
    if (item.kind !== 'cat') continue;
    const name = rawNames[item.id];
    if (typeof name !== 'string') continue;
    const clean = cleanName(name);
    if (clean) names[item.id] = clean;
  }
  return { cat: catId, wear, names };
}

/** Put on an accessory (replacing whatever is in its slot), or take it off if it is already worn. */
export function toggleWear(outfit: Outfit, item: AccessoryItem): Outfit {
  const wear = { ...outfit.wear };
  if (wear[item.slot] === item.id) delete wear[item.slot];
  else wear[item.slot] = item.id;
  return { ...outfit, wear };
}

export function renameCat(outfit: Outfit, catId: CatId, raw: string): Outfit {
  const names = { ...outfit.names };
  const clean = cleanName(raw);
  if (clean) names[catId] = clean;
  else delete names[catId];
  return { ...outfit, names };
}
