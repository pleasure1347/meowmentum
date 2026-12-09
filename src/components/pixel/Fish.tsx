import { FISH, FISH_PALETTE } from './sprites';
import { PixelSprite } from './PixelSprite';

/** The fish currency icon. Decorative unless given a title. */
export function Fish({ scale = 2, className, title }: { scale?: number; className?: string; title?: string }) {
  return <PixelSprite rows={FISH} palette={FISH_PALETTE} scale={scale} className={className} title={title} />;
}
