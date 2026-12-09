import { PixelSprite } from './PixelSprite';
import { TOMATO, TOMATO_PALETTE } from './sprites';

/** Pixel tomato for the pomodoro timer. Decorative unless given a title. */
export function Tomato({ scale = 2, className, title }: { scale?: number; className?: string; title?: string }) {
  return <PixelSprite rows={TOMATO} palette={TOMATO_PALETTE} scale={scale} className={className} title={title} />;
}
