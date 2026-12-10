import { useShop } from '../../db/DbContext';
import { catFrames, catPalette, PLAIN_LOOK } from './catLook';
import { PixelSprite } from './PixelSprite';

/** The companion asleep as a loaf, in its current outfit, with drifting z's. Decorative. */
export function SleepingCat({ scale = 5 }: { scale?: number }) {
  const shop = useShop();
  const look = shop ? { cat: shop.outfit.cat, wear: shop.outfit.wear } : PLAIN_LOOK;
  return (
    <div className="relative inline-block" aria-hidden>
      <PixelSprite rows={catFrames('sleep', look)[0]!} palette={catPalette(look.cat)} scale={scale} />
      <span className="float-z pixel pixel-24 absolute -right-5 -top-6 text-ink-3">z</span>
      <span className="float-z pixel pixel-12 absolute -right-1 top-0 text-ink-3 [animation-delay:1.4s]">z</span>
    </div>
  );
}
