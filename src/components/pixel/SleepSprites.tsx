import { MOON, MOON_PALETTE, STAR, STAR_LIT, STAR_OFF } from './sprites';
import { PixelSprite } from './PixelSprite';

/** Pixel crescent moon for sleep. Decorative unless given a title. */
export function Moon({ scale = 2, className, title }: { scale?: number; className?: string; title?: string }) {
  return <PixelSprite rows={MOON} palette={MOON_PALETTE} scale={scale} className={className} title={title} />;
}

/** One rating star, lit or not. Decorative: the rating's meaning lives on its control. */
export function Star({ lit, scale = 2, className }: { lit: boolean; scale?: number; className?: string }) {
  return <PixelSprite rows={STAR} palette={lit ? STAR_LIT : STAR_OFF} scale={scale} className={className} />;
}
