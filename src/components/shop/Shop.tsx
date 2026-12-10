import { useRef, useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { playSfx } from '../../audio/sfx';
import { useDb } from '../../db/DbContext';
import { buyItem, saveOutfit, type ShopState } from '../../db/shopRepo';
import type { Wallet } from '../../domain/economy';
import { buyBlock, CATALOG, toggleWear, type Outfit, type ShopItem } from '../../domain/shop';
import { useI18n, type MessageKey, type Translate } from '../../i18n';
import { useToday } from '../../lib/today';
import { useReportError } from '../habit/useReportError';
import { catFrames, catPalette, type Look } from '../pixel/catLook';
import { Clover } from '../pixel/Clover';
import { Fish } from '../pixel/Fish';
import { PixelSprite } from '../pixel/PixelSprite';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

export const itemName = (t: Translate, id: string) => t(`item.${id}` as MessageKey);

export const priceText = (t: Translate, item: ShopItem) =>
  t(item.currency === 'fish' ? 'shop.priceFish' : 'shop.priceClovers', { n: item.price });

/** How the companion would look with this item: a cat in today's accessories, or today's cat wearing it. */
function lookWith(outfit: Outfit, item: ShopItem): Look {
  if (item.kind === 'cat') return { cat: item.id, wear: outfit.wear };
  return { cat: outfit.cat, wear: { ...outfit.wear, [item.slot]: item.id } };
}

function CatPreview({ look, scale, label }: { look: Look; scale: number; label?: string }) {
  return <PixelSprite rows={catFrames('sit', look)[0]!} palette={catPalette(look.cat)} scale={scale} title={label} />;
}

const GROUPS = [
  { key: 'cats', title: 'shop.cats', sub: 'shop.catsSub', items: CATALOG.filter((i) => i.kind === 'cat' && i.currency === 'fish') },
  {
    key: 'accessories',
    title: 'shop.accessories',
    sub: 'shop.accessoriesSub',
    items: CATALOG.filter((i) => i.kind === 'accessory' && i.currency === 'fish'),
  },
  { key: 'limited', title: 'shop.limited', sub: 'shop.limitedSub', items: CATALOG.filter((i) => i.currency === 'clovers') },
] as const;

/** The shop and wardrobe in one (SPEC §4 商店): buy once, then choose and wear. */
export function Shop({ shop, wallet }: { shop: ShopState; wallet: Wallet }) {
  const { t } = useI18n();
  const db = useDb();
  const report = useReportError();
  const [buying, setBuying] = useState<ShopItem | null>(null);

  const dress = (outfit: Outfit) => saveOutfit(db, outfit).catch(report);

  return (
    <section aria-labelledby="shop-title" className="mb-10">
      <div className="mb-4">
        <h2 id="shop-title" className="text-[13px] font-medium text-ink-2">
          {t('shop.title')}
        </h2>
        <p className="text-[12px] text-ink-3">{t('shop.sub')}</p>
      </div>
      <div className="flex flex-col gap-4">
        {GROUPS.map((group) => (
          <section
            key={group.key}
            aria-labelledby={`shop-${group.key}`}
            className="rounded-3xl border border-line bg-surface p-5"
          >
            <h3 id={`shop-${group.key}`} className="text-[15px] font-semibold text-ink">
              {group.key === 'limited' ? (
                <span className="inline-flex items-center gap-2">
                  <Clover scale={1} />
                  {t(group.title)}
                </span>
              ) : (
                t(group.title)
              )}
            </h3>
            <p className="mt-0.5 text-[12px] text-ink-3">{t(group.sub)}</p>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {group.items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  shop={shop}
                  wallet={wallet}
                  onBuy={() => setBuying(item)}
                  onDress={dress}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {buying ? <BuyDialog item={buying} outfit={shop.outfit} onClose={() => setBuying(null)} /> : null}
    </section>
  );
}

interface ItemCardProps {
  item: ShopItem;
  shop: ShopState;
  wallet: Wallet;
  onBuy: () => void;
  onDress: (outfit: Outfit) => void;
}

function ItemCard({ item, shop, wallet, onBuy, onDress }: ItemCardProps) {
  const { t } = useI18n();
  const { outfit, owned } = shop;
  const name = itemName(t, item.id);
  const isOwned = owned.has(item.id);
  const inUse = item.kind === 'cat' ? outfit.cat === item.id : outfit.wear[item.slot] === item.id;
  const block = buyBlock(item, wallet, owned);
  const short = block === 'not-enough-fish' ? item.price - wallet.fish : block === 'not-enough-clovers' ? item.price - wallet.clovers : 0;

  let action: ReactNode;
  if (!isOwned) {
    action = (
      <Button
        size="sm"
        // The green clover is lost on the purple button, so clover prices sit on the dark one.
        variant={block || item.currency === 'clovers' ? 'secondary' : 'primary'}
        className="w-full"
        disabled={block !== null}
        aria-label={t('shop.buyLabel', { name, price: priceText(t, item) })}
        onClick={onBuy}
      >
        {item.currency === 'fish' ? <Fish scale={1} /> : <Clover scale={1} />}
        <span className="tabular-nums">{item.price}</span>
      </Button>
    );
  } else if (item.kind === 'cat') {
    action = inUse ? (
      <span className="flex h-8 items-center justify-center gap-1 text-[13px] font-medium text-accent">
        <Check size={14} aria-hidden />
        {t('shop.companion')}
      </span>
    ) : (
      <Button size="sm" className="w-full" onClick={() => onDress({ ...outfit, cat: item.id })}>
        {t('shop.choose')}
      </Button>
    );
  } else {
    action = (
      <Button
        size="sm"
        variant={inUse ? 'ghost' : 'secondary'}
        className="w-full"
        aria-pressed={inUse}
        onClick={() => onDress(toggleWear(outfit, item))}
      >
        {inUse ? t('shop.takeOff') : t('shop.wear')}
      </Button>
    );
  }

  return (
    <li
      className={`flex flex-col items-center gap-2 rounded-2xl border p-3 text-center transition ${
        inUse ? 'border-accent/60 bg-accent-soft' : 'border-line bg-surface-2'
      }`}
    >
      <div className="grid h-[72px] place-items-end">
        <CatPreview look={lookWith(outfit, item)} scale={3} label={t('shop.preview', { name })} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-ink">{name}</p>
        <p className="text-[11px] text-ink-3">
          {item.kind === 'accessory'
            ? t(`shop.slot.${item.slot}`)
            : item.price === 0
              ? t('shop.free')
              : isOwned
                ? ' '
                : priceText(t, item)}
          {item.kind === 'accessory' && !isOwned ? ` · ${priceText(t, item)}` : null}
        </p>
      </div>
      {action}
      {short > 0 ? <p className="-mt-1 text-[11px] text-ink-3">{t('shop.short', { n: short })}</p> : null}
    </li>
  );
}

function BuyDialog({ item, outfit, onClose }: { item: ShopItem; outfit: Outfit; onClose: () => void }) {
  const { t } = useI18n();
  const db = useDb();
  const today = useToday();
  const toast = useToast();
  const report = useReportError();
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const name = itemName(t, item.id);

  const buy = async () => {
    setBusy(true);
    try {
      await buyItem(db, item.id, today);
      playSfx('coin');
      toast({ message: t('shop.bought', { name }) });
      onClose();
    } catch (error) {
      report(error);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('shop.confirmTitle', { name })}
      onClose={onClose}
      initialFocus={confirmRef}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button ref={confirmRef} variant="primary" onClick={buy} disabled={busy}>
            {t('shop.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <CatPreview look={lookWith(outfit, item)} scale={5} label={t('shop.preview', { name })} />
        <p className="text-sm leading-relaxed text-ink-2">{t('shop.confirmBody', { price: priceText(t, item) })}</p>
      </div>
    </Modal>
  );
}
