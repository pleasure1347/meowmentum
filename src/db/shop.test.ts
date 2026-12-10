import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MeowmentumDB } from './db';
import { loadWallet, walletTables } from './economyRepo';
import { buyItem, loadShop, OUTFIT_KEY, saveOutfit } from './shopRepo';
import { createBackup, parseBackup, restoreBackup } from './backup';

const TODAY = '2026-12-10';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

/** A test grant: a ledger row that only adds to the pocket. */
async function grant(fish: number, clovers = 0) {
  await db.ledger.put({
    id: crypto.randomUUID(),
    kind: 'card-buy',
    fish,
    clovers,
    cards: 0,
    date: TODAY,
    ref: null,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  });
}

const wallet = () => db.transaction('r', walletTables(db), () => loadWallet(db));

describe('shop', () => {
  it('starts with the orange cat and nothing worn', async () => {
    expect(await loadShop(db)).toEqual({
      owned: new Set(['cat-orange']),
      outfit: { cat: 'cat-orange', wear: {}, names: {} },
    });
  });

  it('buys a cat with fish and makes it the companion', async () => {
    await grant(350);
    await buyItem(db, 'cat-black', TODAY, 5);
    expect((await wallet()).fish).toBe(50);
    const shop = await loadShop(db);
    expect(shop.owned.has('cat-black')).toBe(true);
    expect(shop.outfit.cat).toBe('cat-black');
    expect(await db.ledger.get('shop:cat-black')).toMatchObject({ kind: 'shop-buy', fish: -300, clovers: 0, ref: 'cat-black', date: TODAY });
  });

  it('buys a clover item with clovers and puts it on, replacing the slot', async () => {
    await grant(40, 3);
    await buyItem(db, 'acc-bow', TODAY);
    await buyItem(db, 'acc-clover-clip', TODAY);
    expect(await wallet()).toMatchObject({ fish: 0, clovers: 0 });
    expect((await loadShop(db)).outfit.wear).toEqual({ head: 'acc-clover-clip' });
  });

  it('refuses to buy twice, without enough, or something unknown', async () => {
    await grant(300, 2);
    await buyItem(db, 'cat-black', TODAY);
    await expect(buyItem(db, 'cat-black', TODAY)).rejects.toMatchObject({ code: 'already-owned' });
    await expect(buyItem(db, 'acc-bow', TODAY)).rejects.toMatchObject({ code: 'not-enough-fish' });
    await expect(buyItem(db, 'acc-clover-clip', TODAY)).rejects.toMatchObject({ code: 'not-enough-clovers' });
    await expect(buyItem(db, 'acc-rocket', TODAY)).rejects.toMatchObject({ code: 'unknown-item' });
    expect(await wallet()).toMatchObject({ fish: 0, clovers: 2 });
  });

  it('only one of two buys at once goes through (two tabs)', async () => {
    await grant(800);
    const results = await Promise.allSettled([buyItem(db, 'cat-calico', TODAY), buyItem(db, 'cat-calico', TODAY)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await wallet()).fish).toBe(0);
  });

  it('saves the outfit, dropping what is not owned', async () => {
    await grant(40);
    await buyItem(db, 'acc-bow', TODAY);
    await saveOutfit(db, { cat: 'cat-cow', wear: { head: 'acc-bow', face: 'acc-shades' }, names: { 'cat-orange': ' 橘子 ' } });
    expect((await loadShop(db)).outfit).toEqual({ cat: 'cat-orange', wear: { head: 'acc-bow' }, names: { 'cat-orange': '橘子' } });
  });

  it('keeps purchases and the outfit in a backup', async () => {
    await grant(300);
    await buyItem(db, 'cat-black', TODAY);
    const backup = parseBackup(JSON.parse(JSON.stringify(await createBackup(db))));
    const other = new MeowmentumDB(`test-${crypto.randomUUID()}`);
    try {
      await restoreBackup(other, backup);
      const shop = await loadShop(other);
      expect(shop.outfit.cat).toBe('cat-black');
      expect(await other.kv.get(OUTFIT_KEY)).toBeDefined();
    } finally {
      await other.delete();
    }
  });
});
