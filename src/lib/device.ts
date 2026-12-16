/**
 * Desktop = a fine pointer and not a phone or tablet. Phones never autoplay
 * sound (SPEC §8) or pop up the sleep card after check-in (SPEC §5).
 */
export function isDesktop(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(pointer: fine)').matches && !/iPhone|iPad|Android/i.test(navigator.userAgent);
}

/** Which install steps to show (the browsers differ in where "install" lives). */
export type InstallPlatform = 'ios' | 'android' | 'mac-safari' | 'firefox' | 'desktop';

export function installPlatform(userAgent: string, maxTouchPoints: number): InstallPlatform {
  const mac = /Macintosh/.test(userAgent);
  if (/iPhone|iPad|iPod/.test(userAgent) || (mac && maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  if (/Firefox\//.test(userAgent)) return 'firefox';
  if (mac && /Safari\//.test(userAgent) && !/Chrome\/|Chromium\/|Edg\//.test(userAgent)) return 'mac-safari';
  return 'desktop';
}

export const currentInstallPlatform = (): InstallPlatform =>
  typeof navigator === 'undefined' ? 'desktop' : installPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0);
