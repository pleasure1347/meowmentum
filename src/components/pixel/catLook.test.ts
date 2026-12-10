import { describe, expect, it } from 'vitest';
import { CATALOG, type CatId, type Slot } from '../../domain/shop';
import { ACCESSORY_ART, catFrames, catPalette, COATS, PLAIN_LOOK } from './catLook';
import { CAT_SIT, POSES, type PoseName } from './catSprites';

const cats = CATALOG.filter((i) => i.kind === 'cat').map((i) => i.id as CatId);
const accessories = CATALOG.flatMap((i) => (i.kind === 'accessory' ? [i] : []));
const poses = Object.keys(POSES) as PoseName[];

describe('cat looks', () => {
  it('has a coat for every cat and art for every accessory', () => {
    expect(Object.keys(COATS).sort()).toEqual([...cats].sort());
    expect(Object.keys(ACCESSORY_ART).sort()).toEqual(accessories.map((a) => a.id).sort());
  });

  it('keeps the plain orange cat exactly as before', () => {
    expect(catFrames('sit', PLAIN_LOOK)).toEqual(CAT_SIT);
  });

  it.each(cats)('%s: every pose and accessory stays inside the frame, in palette colors', (cat) => {
    const palette = catPalette(cat);
    for (const pose of poses) {
      const [body] = POSES[pose].frames;
      for (const item of [undefined, ...accessories]) {
        const wear: Partial<Record<Slot, string>> = item ? { [item.slot]: item.id } : {};
        for (const frame of catFrames(pose, { cat, wear })) {
          expect(frame).toHaveLength(body!.length);
          for (const row of frame) {
            expect(row).toHaveLength(body![0]!.length);
            for (const ch of row) expect(ch === '.' || ch in palette).toBe(true);
          }
        }
      }
    }
  });

  it('wears every slot at once, and the reading glasses win over the face slot', () => {
    const wear = { head: 'acc-crown', neck: 'acc-scarf', face: 'acc-shades' };
    const [sit] = catFrames('sit', { cat: 'cat-orange', wear });
    const text = sit!.join('\n');
    for (const ch of ['Y', 'T', 'S']) expect(text).toContain(ch);
    const [read] = catFrames('read', { cat: 'cat-orange', wear });
    expect(read!.join('\n')).not.toContain('S');
    expect(read!.join('\n')).toContain('g');
  });

  it('gives the white cat odd eyes', () => {
    const [sit] = catFrames('sit', { cat: 'cat-white', wear: {} });
    expect(sit![6]!.slice(0, 10)).toContain('e');
    expect(sit![6]!.slice(10)).toContain('j');
  });
});
