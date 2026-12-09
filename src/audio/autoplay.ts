import { onAmbientChange, playAmbient } from './ambient';
import { unlockAudio } from './context';
import { getSoundSettings } from './settings';

/** Desktop = a fine pointer and not a phone/tablet: phones never autoplay (SPEC §8). */
export function isDesktop(): boolean {
  return window.matchMedia('(pointer: fine)').matches && !/iPhone|iPad|Android/i.test(navigator.userAgent);
}

let pending = false;

/**
 * Call once at launch. Plays the chosen ambient sound on desktop if allowed;
 * when the browser blocks autoplay, it waits for the check-in click instead.
 * Any first click also wakes the audio engine so effects can play.
 */
export function startAutoplay() {
  window.addEventListener('pointerdown', () => void unlockAudio(), { once: true, capture: true });
  const settings = getSoundSettings();
  if (!settings.autoplay || !isDesktop()) return;
  // Once anything plays or stops, the user has taken over the player, so the
  // check-in fallback must not restart or override their choice.
  let touched = false;
  const unsubscribe = onAmbientChange(() => {
    touched = true;
    pending = false;
    unsubscribe();
  });
  void playAmbient(settings.ambient).then((result) => {
    pending = result === 'blocked' && !touched;
  });
}

/** Called from the check-in click: the fallback start for blocked autoplay. */
export function resumePendingAutoplay() {
  if (!pending) return;
  pending = false;
  void playAmbient(getSoundSettings().ambient);
}
