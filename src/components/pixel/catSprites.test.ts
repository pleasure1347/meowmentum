import { describe, expect, it } from 'vitest';
import { CAT_BADGE, CAT_FISH, CAT_HAPPY, CAT_READ, CAT_SIT } from './catSprites';
import { CAT_PALETTE, MEDAL, MEDAL_GOLD, MEDAL_LOCKED, TOMATO, TOMATO_PALETTE } from './sprites';

describe('companion cat sprites', () => {
  const poses = { CAT_SIT, CAT_HAPPY, CAT_READ, CAT_FISH, CAT_BADGE };
  it.each(Object.entries(poses))('%s: every frame is 25×17 and uses only palette colors', (_name, frames) => {
    for (const frame of frames) {
      expect(frame).toHaveLength(17);
      for (const row of frame) {
        expect(row).toHaveLength(25);
        for (const ch of row) expect(ch === '.' || ch in CAT_PALETTE).toBe(true);
      }
    }
  });
  it('draws the tomato 10×10 from its own palette', () => {
    expect(TOMATO).toHaveLength(10);
    for (const row of TOMATO) {
      expect(row).toHaveLength(10);
      for (const ch of row) expect(ch === '.' || ch in TOMATO_PALETTE).toBe(true);
    }
  });

  it('draws the medal 11×12, every slot covered gold or locked', () => {
    expect(MEDAL).toHaveLength(12);
    for (const row of MEDAL) {
      expect(row).toHaveLength(11);
      for (const ch of row) {
        if (ch === '.') continue;
        expect(ch in MEDAL_LOCKED).toBe(true);
        expect(ch in MEDAL_GOLD || ch === 'r' || ch === 'q').toBe(true);
      }
    }
  });

  it('centers the book spine under the nose', () => {
    const [frame] = CAT_READ;
    for (const row of frame!.slice(12, 15)) expect(row.slice(9, 11)).toBe('oo');
  });
});
