/**
 * Desktop = a fine pointer and not a phone or tablet. Phones never autoplay
 * sound (SPEC §8) or pop up the sleep card after check-in (SPEC §5).
 */
export function isDesktop(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: fine)').matches && !/iPhone|iPad|Android/i.test(navigator.userAgent);
}
