import { CAT_PALETTE, CAT_SLEEPING } from './sprites';
import { PixelSprite } from './PixelSprite';

/** The orange loaf, asleep, with drifting z's. Decorative. */
export function SleepingCat({ scale = 5 }: { scale?: number }) {
  return (
    <div className="relative inline-block" aria-hidden>
      <PixelSprite rows={CAT_SLEEPING} palette={CAT_PALETTE} scale={scale} />
      <span className="float-z pixel pixel-24 absolute -right-5 -top-6 text-ink-3">z</span>
      <span className="float-z pixel pixel-12 absolute -right-1 top-0 text-ink-3 [animation-delay:1.4s]">z</span>
    </div>
  );
}
