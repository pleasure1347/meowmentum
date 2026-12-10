/**
 * Coats and accessories for the companion cat (SPEC §4 商店), original pixel
 * art layered over the poses in catSprites.ts:
 * body → coat patches → neck → the pose's props → face → head.
 *
 * Coats recolor the palette and paint patches over fur pixels (a = orange
 * patch, b = black patch, j = the second eye of an odd-eyed cat).
 * Accessories use uppercase letters from ACCESSORY_PALETTE, plus o = outline.
 */
import type { CatId, Outfit } from '../../domain/shop';
import { POSES, withProps, type PoseName } from './catSprites';
import { CAT_PALETTE } from './sprites';

interface Patch {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** The character painted in. */
  to: string;
  /** Which characters it may replace (default: fur, highlight, stripe). */
  from?: string;
}

interface Coat {
  palette: Record<string, string>;
  patches: readonly Patch[];
}

const WHITE_FUR = { f: '#fbf6ee', h: '#ffffff', s: '#fbf6ee', w: '#fbf6ee' };
const PATCH_COLORS = { a: '#f2a65a', b: '#3a3246' };

export const COATS: Record<CatId, Coat> = {
  'cat-orange': { palette: {}, patches: [] },
  'cat-black': {
    palette: { o: '#140f1c', f: '#4f4561', h: '#6b5f80', s: '#3e354d', w: '#5d526f', e: '#f2d14b', p: '#e88aa3' },
    patches: [],
  },
  // White with black patches over one ear and the back, and a black tail.
  'cat-cow': {
    palette: { ...WHITE_FUR, ...PATCH_COLORS },
    patches: [
      { x0: 11, x1: 18, y0: 0, y1: 5, to: 'b' },
      { x0: 1, x1: 6, y0: 12, y1: 15, to: 'b' },
      { x0: 19, x1: 24, y0: 0, y1: 16, to: 'b' },
    ],
  },
  // Tortoiseshell and white: orange and black patches, an orange tail.
  'cat-calico': {
    palette: { ...WHITE_FUR, ...PATCH_COLORS },
    patches: [
      { x0: 0, x1: 7, y0: 0, y1: 5, to: 'a' },
      { x0: 12, x1: 18, y0: 0, y1: 4, to: 'b' },
      { x0: 13, x1: 18, y0: 11, y1: 15, to: 'a' },
      { x0: 1, x1: 5, y0: 13, y1: 15, to: 'b' },
      { x0: 19, x1: 24, y0: 0, y1: 16, to: 'a' },
    ],
  },
  // The clover-only cat: snow white, one blue eye and one gold.
  'cat-white': {
    palette: { f: '#f7f3f8', h: '#ffffff', s: '#e6ddee', w: '#ffffff', e: '#4d9de0', j: '#e7c440' },
    patches: [{ x0: 10, x1: 19, y0: 6, y1: 7, to: 'j', from: 'e' }],
  },
};

export const ACCESSORY_PALETTE: Record<string, string> = {
  Y: '#f5c84c', // gold
  Z: '#c8901e', // gold shade
  R: '#e24d8b', // gem
  P: '#f37ab0', // pink
  Q: '#c9568a', // pink shade
  K: '#e5533d', // red
  L: '#b8392b', // red shade
  W: '#fcefdc', // cream
  T: '#3fb6a8', // teal
  U: '#2a8478', // teal shade
  S: '#1c1726', // dark lens
  H: '#7d7394', // lens glint
  V: '#7c5ce0', // violet
  X: '#5a3fb8', // violet shade
  N: '#8a80a3', // headband
  M: '#a78bfa', // ear cups
  C: '#5fd38d', // clover
  D: '#2f8f5b', // clover shade
};

interface AccessoryArt {
  art: readonly string[];
  x: number;
  /** Rows from the top of the head; for neck items, from the pose's neck row. */
  y: number;
}

/** Placed on the 20-wide head every pose shares (ears at columns 2–5 and 14–17, eyes on rows 6–7). */
export const ACCESSORY_ART: Record<string, AccessoryArt> = {
  'acc-bow': { x: 12, y: 0, art: ['PP.PP', 'PPQPP', 'P.Q.P'] },
  'acc-flower': { x: 3, y: 0, art: ['.W.', 'WYW', '.WC'] },
  'acc-beanie': { x: 4, y: 0, art: ['.....WW.....', '...KKKKKK...', '.KKKKKKKKKK.', 'KKKKKKKKKKKK', 'LLLLLLLLLLLL'] },
  'acc-wizard': {
    x: 3,
    y: 0,
    art: ['........VV....', '.......VVV....', '......VVYVV...', '.....VVVVVVV..', 'XXXXXXXXXXXXXX'],
  },
  'acc-headphones': {
    x: 0,
    y: 1,
    art: [
      '.....NNNNNNNNNN.....',
      '...NN..........NN...',
      '..N..............N..',
      '.MM..............MM.',
      'MMM..............MMM',
      'MMM..............MMM',
      '.MM..............MM.',
    ],
  },
  'acc-crown': { x: 6, y: 0, art: ['Y..YY..Y', 'YY.YY.YY', 'YYYRRYYY', 'ZZZZZZZZ'] },
  'acc-clover-clip': { x: 13, y: 0, art: ['CC.CC', 'CCDCC', '.CDC.', 'CC.CC'] },
  'acc-glasses': {
    x: 0,
    y: 5,
    art: ['.ZZZZZZ......ZZZZZZ.', '.Z....ZZZZZZZZ....Z.', '.Z....Z......Z....Z.', '.ZZZZZZ......ZZZZZZ.'],
  },
  'acc-shades': { x: 0, y: 6, art: ['..SSSSSSSSSSSSSSSS..', '..SHSSS......SHSSS..', '...SSS........SSS...'] },
  'acc-bell': { x: 0, y: 0, art: ['...KKKKKKKKKKKKKK...', '.........YY.........', '.........ZZ.........'] },
  'acc-scarf': {
    x: 0,
    y: 0,
    art: ['..TTTTTTTTTTTTTTTT..', '..UUUUUUUUUUUUUUUU..', '.............TT.....', '.............TU.....', '.............UU.....'],
  },
  'acc-clover-cape': {
    x: 0,
    y: 0,
    art: ['..DDDDDDDDDDDDDDDD..', '.CCC.....CC.....CCC.', 'CCCC....CDDC....CCCC', 'CCD..............DCC', 'CDD..............DDC', 'CDD..............DDC', 'DD................DD'],
  },
};

export interface Look {
  cat: CatId;
  wear: Outfit['wear'];
}

export const PLAIN_LOOK: Look = { cat: 'cat-orange', wear: {} };

function paint(rows: readonly string[], patches: readonly Patch[]): string[] {
  if (patches.length === 0) return [...rows];
  return rows.map((row, y) =>
    [...row]
      .map((ch, x) => {
        for (const p of patches) {
          if (x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1 && (p.from ?? 'fhs').includes(ch)) return p.to;
        }
        return ch;
      })
      .join(''),
  );
}

function place(rows: string[], id: string | undefined, dy = 0): string[] {
  const a = id ? ACCESSORY_ART[id] : undefined;
  return a ? withProps(rows, [{ art: a.art, x: a.x, y: a.y + dy }]) : rows;
}

const cache = new Map<string, string[][]>();

/** A pose's idle frames for a given look, layered body → coat → neck → props → face → head. */
export function catFrames(poseName: PoseName, look: Look): string[][] {
  const key = `${poseName}|${look.cat}|${look.wear.head ?? ''}|${look.wear.neck ?? ''}|${look.wear.face ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pose = POSES[poseName];
  const coat = COATS[look.cat];
  const frames = pose.frames.map((body) => {
    let rows = paint(body, coat.patches);
    rows = place(rows, look.wear.neck, pose.neckY);
    rows = withProps(rows, pose.props);
    if (!pose.ownGlasses) rows = place(rows, look.wear.face);
    return place(rows, look.wear.head);
  });
  cache.set(key, frames);
  return frames;
}

/** Palette for a coat: the base cat colors, every accessory color, then the coat's own. */
export function catPalette(cat: CatId): Record<string, string> {
  return { ...CAT_PALETTE, ...ACCESSORY_PALETTE, ...COATS[cat].palette };
}

