import { describe, expect, it } from 'vitest';
import { CAT_FISH, CAT_HAPPY, CAT_READ, CAT_SIT } from './catSprites';
import { CAT_PALETTE, TOMATO, TOMATO_PALETTE } from './sprites';

describe('companion cat sprites', () => {
  const poses = { CAT_SIT, CAT_HAPPY, CAT_READ, CAT_FISH };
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

  it('centers the book spine under the nose', () => {
    const [frame] = CAT_READ;
    for (const row of frame!.slice(12, 15)) expect(row.slice(9, 11)).toBe('oo');
  });
});
