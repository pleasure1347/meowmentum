import { useSyncExternalStore } from 'react';
import { audioGraph, unlockAudio } from './context';
import { LofiPlayer } from './lofi';
import { loadTrack } from './mediaStore';
import { noiseSamples } from './noise';
import { getSoundSettings, type AmbientSource } from './settings';

export interface AmbientState {
  playing: AmbientSource | null;
}

export type PlayResult = 'playing' | 'blocked' | 'no-file' | 'unsupported';

let state: AmbientState = { playing: null };
let stopCurrent: (() => void) | null = null;
const listeners = new Set<() => void>();
const setState = (next: AmbientState) => {
  state = next;
  listeners.forEach((l) => l());
};

/** Seconds of noise per loop: long enough that the repeat is not noticeable. */
const LOOP_SECONDS = { white: 6, pink: 8, brown: 8, rain: 12 } as const;
const buffers = new Map<string, AudioBuffer>();

function noiseBuffer(ctx: AudioContext, color: keyof typeof LOOP_SECONDS): AudioBuffer {
  let buffer = buffers.get(color);
  if (!buffer) {
    const data = noiseSamples(color, ctx.sampleRate * LOOP_SECONDS[color], ctx.sampleRate);
    buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    buffers.set(color, buffer);
  }
  return buffer;
}

export function setAmbientVolume(volume: number) {
  const g = audioGraph();
  if (g) g.ambient.gain.setTargetAtTime(volume, g.ctx.currentTime, 0.05);
  if (customElement) customElement.volume = volume;
}

let customElement: HTMLAudioElement | null = null;

/** Start a source (replacing what plays). Resolves `blocked` if the browser refuses autoplay. */
export async function playAmbient(source: AmbientSource): Promise<PlayResult> {
  const g = audioGraph();
  if (!g) return 'unsupported';
  stopAmbient();
  const { volume } = getSoundSettings();

  if (source === 'custom') {
    const track = await loadTrack();
    if (!track) return 'no-file';
    const url = URL.createObjectURL(track.blob);
    const el = new Audio(url);
    el.loop = true;
    el.volume = volume;
    try {
      await el.play();
    } catch {
      URL.revokeObjectURL(url);
      return 'blocked';
    }
    customElement = el;
    stopCurrent = () => {
      el.pause();
      URL.revokeObjectURL(url);
      customElement = null;
    };
    setState({ playing: source });
    return 'playing';
  }

  if (!(await unlockAudio())) return 'blocked';
  g.ambient.gain.cancelScheduledValues(g.ctx.currentTime);
  g.ambient.gain.setValueAtTime(0, g.ctx.currentTime);
  g.ambient.gain.linearRampToValueAtTime(volume, g.ctx.currentTime + 1.2);

  if (source === 'lofi') {
    const player = new LofiPlayer(g.ctx, g.ambient);
    player.start();
    stopCurrent = () => player.stop();
  } else {
    const src = g.ctx.createBufferSource();
    src.buffer = noiseBuffer(g.ctx, source);
    src.loop = true;
    src.connect(g.ambient);
    src.start();
    stopCurrent = () => {
      src.stop();
      src.disconnect();
    };
  }
  setState({ playing: source });
  return 'playing';
}

export function stopAmbient() {
  stopCurrent?.();
  stopCurrent = null;
  if (state.playing) setState({ playing: null });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Fires on every start, source switch and stop. Returns the unsubscribe function. */
export const onAmbientChange = subscribe;

export function useAmbient(): AmbientState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
