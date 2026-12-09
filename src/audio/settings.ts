import { useSyncExternalStore } from 'react';

/** Ambient sources. `custom` = the user's own imported file (kept on this device only). */
export const AMBIENT_SOURCES = ['lofi', 'rain', 'white', 'pink', 'brown', 'custom'] as const;
export type AmbientSource = (typeof AMBIENT_SOURCES)[number];

/** Per-device sound preferences (never synced). */
export interface SoundSettings {
  /** 8-bit sound effects. */
  sfx: boolean;
  ambient: AmbientSource;
  /** Ambient volume, 0–1. */
  volume: number;
  /** Start ambient sound when the desktop app opens (SPEC §8). */
  autoplay: boolean;
  /** "My music" link, opened in the browser. */
  musicUrl: string;
}

export const DEFAULT_SOUND: SoundSettings = { sfx: true, ambient: 'lofi', volume: 0.4, autoplay: true, musicUrl: '' };

const KEY = 'purrsist.sound';

/** Read untrusted stored JSON, falling back field by field. */
export function parseSoundSettings(raw: string | null): SoundSettings {
  let value: unknown;
  try {
    value = raw ? JSON.parse(raw) : {};
  } catch {
    value = {};
  }
  const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const volume = typeof v.volume === 'number' && Number.isFinite(v.volume) ? Math.min(1, Math.max(0, v.volume)) : DEFAULT_SOUND.volume;
  return {
    sfx: typeof v.sfx === 'boolean' ? v.sfx : DEFAULT_SOUND.sfx,
    ambient: AMBIENT_SOURCES.includes(v.ambient as AmbientSource) ? (v.ambient as AmbientSource) : DEFAULT_SOUND.ambient,
    volume,
    autoplay: typeof v.autoplay === 'boolean' ? v.autoplay : DEFAULT_SOUND.autoplay,
    musicUrl: typeof v.musicUrl === 'string' && /^https?:\/\//i.test(v.musicUrl) ? v.musicUrl : '',
  };
}

let current: SoundSettings | null = null;
const listeners = new Set<() => void>();

export function getSoundSettings(): SoundSettings {
  if (!current) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      // storage unavailable → defaults
    }
    current = parseSoundSettings(raw);
  }
  return current;
}

export function updateSoundSettings(patch: Partial<SoundSettings>) {
  current = parseSoundSettings(JSON.stringify({ ...getSoundSettings(), ...patch }));
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(subscribe, getSoundSettings, () => DEFAULT_SOUND);
}
