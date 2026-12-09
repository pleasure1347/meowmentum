import { describe, expect, it } from 'vitest';
import { lofiBar, midiToHz, PROGRESSIONS } from './lofiScore';
import { noiseSamples, rng } from './noise';
import { DEFAULT_SOUND, parseSoundSettings } from './settings';

describe('parseSoundSettings', () => {
  it('defaults to effects on, lofi at 40%, autoplay on', () => {
    expect(parseSoundSettings(null)).toEqual(DEFAULT_SOUND);
    expect(DEFAULT_SOUND).toMatchObject({ sfx: true, ambient: 'lofi', volume: 0.4, autoplay: true });
  });
  it('keeps valid fields and repairs bad ones', () => {
    const s = parseSoundSettings(JSON.stringify({ sfx: false, ambient: 'disco', volume: 7, musicUrl: 'javascript:alert(1)' }));
    expect(s).toEqual({ ...DEFAULT_SOUND, sfx: false, volume: 1 });
    expect(parseSoundSettings('{not json').ambient).toBe('lofi');
    expect(parseSoundSettings(JSON.stringify({ musicUrl: 'https://example.com/list' })).musicUrl).toBe('https://example.com/list');
  });
});

/** Mean absolute sample-to-sample change: high for bright noise, low for dark. */
const roughness = (x: Float32Array) => {
  let sum = 0;
  for (let i = 1; i < x.length; i++) sum += Math.abs((x[i] ?? 0) - (x[i - 1] ?? 0));
  return sum / x.length;
};
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);

describe('noiseSamples', () => {
  const RATE = 8000;
  it('is deterministic for a seed and stays in range', () => {
    const a = noiseSamples('pink', RATE, RATE, rng(1));
    const b = noiseSamples('pink', RATE, RATE, rng(1));
    expect(a).toEqual(b);
    for (const color of ['white', 'pink', 'brown', 'rain'] as const) {
      const x = noiseSamples(color, RATE, RATE, rng(2));
      expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
      expect(rms(x)).toBeGreaterThan(0.01);
    }
  });
  it('gets darker from white to pink to brown', () => {
    const rel = (c: 'white' | 'pink' | 'brown') => {
      const x = noiseSamples(c, RATE * 2, RATE, rng(5));
      return roughness(x) / rms(x);
    };
    expect(rel('white')).toBeGreaterThan(rel('pink'));
    expect(rel('pink')).toBeGreaterThan(rel('brown'));
  });
  it('loops without a jump at the seam', () => {
    const x = noiseSamples('brown', RATE * 2, RATE, rng(9));
    const seam = Math.abs((x[x.length - 1] ?? 0) - (x[0] ?? 0));
    expect(seam).toBeLessThan(roughness(x) * 4);
  });
});

describe('lofiBar', () => {
  const prog = PROGRESSIONS[0]!;
  it('plays the bar’s chord, a bass root, kicks on 1 and 3, snares on 2 and 4', () => {
    const events = lofiBar(1, prog, rng(4));
    const keys = events.find((e) => e.voice === 'keys' && e.beat === 0);
    expect(keys?.notes).toEqual(prog[1]);
    expect(events.find((e) => e.voice === 'bass' && e.beat === 0)?.notes).toEqual([Math.min(...prog[1]!) - 12]);
    expect(events.filter((e) => e.voice === 'kick').map((e) => e.beat)).toEqual(expect.arrayContaining([0, 2]));
    expect(events.filter((e) => e.voice === 'snare').map((e) => e.beat)).toEqual([1, 3]);
  });
  it('keeps every event inside the bar and cycles the progression', () => {
    for (let bar = 0; bar < 16; bar++) {
      for (const e of lofiBar(bar, prog, rng(bar))) {
        expect(e.beat).toBeGreaterThanOrEqual(0);
        expect(e.beat).toBeLessThan(4);
      }
    }
    expect(lofiBar(4, prog, rng(1))[0]?.notes).toEqual(prog[0]);
  });
  it('tunes A4 to 440 Hz', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });
});
