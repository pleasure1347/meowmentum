import { describe, expect, it } from 'vitest';
import {
  buyBlock,
  CATALOG,
  cleanName,
  DEFAULT_OUTFIT,
  normalizeOutfit,
  ownedItems,
  renameCat,
  shopItem,
  STARTER_ITEMS,
  toggleWear,
  type AccessoryItem,
  type ShopItem,
} from './shop';

const wallet = (fish: number, clovers = 0) => ({ fish, clovers, cards: 0 });
const item = (id: string) => shopItem(id) as ShopItem;
const accessory = (id: string) => shopItem(id) as AccessoryItem;
const buy = (ref: string, deletedAt: number | null = null) => ({ kind: 'shop-buy', ref, deletedAt });

describe('catalog', () => {
  it('has the confirmed prices (SPEC 实现备注, 2026-12-10)', () => {
    const prices = Object.fromEntries(CATALOG.map((i) => [i.id, `${i.price} ${i.currency}`]));
    expect(prices).toEqual({
      'cat-orange': '0 fish',
      'cat-black': '300 fish',
      'cat-cow': '500 fish',
      'cat-calico': '800 fish',
      'acc-bow': '40 fish',
      'acc-bell': '50 fish',
      'acc-flower': '60 fish',
      'acc-scarf': '80 fish',
      'acc-glasses': '80 fish',
      'acc-beanie': '100 fish',
      'acc-shades': '120 fish',
      'acc-wizard': '150 fish',
      'acc-headphones': '150 fish',
      'acc-crown': '200 fish',
      'acc-clover-clip': '3 clovers',
      'acc-clover-cape': '6 clovers',
      'cat-white': '12 clovers',
    });
  });

  it('starts everyone with the orange cat only', () => {
    expect(STARTER_ITEMS).toEqual(['cat-orange']);
  });
});

describe('ownedItems', () => {
  it('adds live purchases of known items to the starter cat', () => {
    const owned = ownedItems([
      buy('cat-black'),
      buy('acc-bow', 123),
      buy('no-such-item'),
      { kind: 'card-buy', ref: null, deletedAt: null },
    ]);
    expect([...owned].sort()).toEqual(['cat-black', 'cat-orange']);
  });
});

describe('buyBlock', () => {
  const owned = new Set(['cat-orange', 'acc-bow']);
  it('refuses what you already own', () => {
    expect(buyBlock(item('acc-bow'), wallet(1000), owned)).toBe('owned');
    expect(buyBlock(item('cat-orange'), wallet(0), owned)).toBe('owned');
  });
  it('needs the full price in the right currency', () => {
    expect(buyBlock(item('cat-black'), wallet(299), owned)).toBe('not-enough-fish');
    expect(buyBlock(item('cat-black'), wallet(300), owned)).toBeNull();
    expect(buyBlock(item('acc-clover-clip'), wallet(1000, 2), owned)).toBe('not-enough-clovers');
    expect(buyBlock(item('acc-clover-clip'), wallet(0, 3), owned)).toBeNull();
  });
});

describe('outfit', () => {
  const owned = new Set(['cat-orange', 'cat-black', 'acc-bow', 'acc-crown', 'acc-scarf']);

  it('falls back to the default for missing or broken values', () => {
    expect(normalizeOutfit(undefined, owned)).toEqual(DEFAULT_OUTFIT);
    expect(normalizeOutfit('junk', owned)).toEqual(DEFAULT_OUTFIT);
    expect(normalizeOutfit({ cat: 42, wear: 'x', names: null }, owned)).toEqual(DEFAULT_OUTFIT);
  });

  it('keeps only owned items in their own slot', () => {
    const outfit = normalizeOutfit(
      { cat: 'cat-black', wear: { head: 'acc-crown', neck: 'acc-bow', face: 'acc-shades' }, names: {} },
      owned,
    );
    expect(outfit).toEqual({ cat: 'cat-black', wear: { head: 'acc-crown' }, names: {} });
    expect(normalizeOutfit({ cat: 'cat-calico' }, owned).cat).toBe('cat-orange');
    expect(normalizeOutfit({ cat: 'acc-bow' }, owned).cat).toBe('cat-orange');
  });

  it('keeps cleaned names of known cats, even ones not bought yet', () => {
    const outfit = normalizeOutfit({ names: { 'cat-orange': '  橘子  ', 'cat-cow': 'Moo', 'acc-bow': 'x', 'cat-black': '   ' } }, owned);
    expect(outfit.names).toEqual({ 'cat-orange': '橘子', 'cat-cow': 'Moo' });
  });

  it('puts an accessory on, swaps within a slot, and takes it off', () => {
    let outfit = toggleWear(DEFAULT_OUTFIT, accessory('acc-bow'));
    expect(outfit.wear).toEqual({ head: 'acc-bow' });
    outfit = toggleWear(toggleWear(outfit, accessory('acc-scarf')), accessory('acc-crown'));
    expect(outfit.wear).toEqual({ head: 'acc-crown', neck: 'acc-scarf' });
    outfit = toggleWear(outfit, accessory('acc-crown'));
    expect(outfit.wear).toEqual({ neck: 'acc-scarf' });
    expect(DEFAULT_OUTFIT.wear).toEqual({});
  });

  it('renames, and an empty name goes back to the breed', () => {
    const named = renameCat(DEFAULT_OUTFIT, 'cat-orange', ' 小橘  子 ');
    expect(named.names).toEqual({ 'cat-orange': '小橘 子' });
    expect(renameCat(named, 'cat-orange', '  ').names).toEqual({});
  });

  it('cuts names to 12 characters without splitting emoji', () => {
    expect(cleanName('一二三四五六七八九十一二三四')).toBe('一二三四五六七八九十一二');
    expect(cleanName('🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱')).toHaveLength(24);
  });
});
