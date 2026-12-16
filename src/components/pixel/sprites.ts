/**
 * Original pixel art, drawn as character grids. Each character is a palette
 * slot; '.' is transparent. Keep sprites here so they can be reviewed as text.
 */

const mirror = (half: string[]) => half.map((row) => row + [...row].reverse().join(''));

/**
 * Four-leaf clover, 15×15. Leaves are separate slots so each can light up on
 * its own: a = top, b = right, c = bottom, d = left (clockwise), x = heart,
 * s = stem.
 */
export const CLOVER = [
  '...............',
  '.....aa.aa.....',
  '....aaaaaaa....',
  '....aaaaaaa....',
  '..dd.aaaaa.bb..',
  '.dddd.aaa.bbbb.',
  '.ddddd.a.bbbbb.',
  '..dddddxbbbbb..',
  '.ddddd.csbbbbb.',
  '.dddd.cccsbbbb.',
  '..dd.cccccsbb..',
  '....cccccccs...',
  '....ccccccc.s..',
  '.....cc.cc...s.',
  '..............s',
];

export const CLOVER_LEAVES = ['a', 'b', 'c', 'd'] as const;

/**
 * Sleeping orange tabby loaf, 20×16, mirrored from its left half.
 * o = outline, f = fur, h = fur highlight, s = stripe, w = white,
 * p = pink (ears, nose), e = closed eye.
 */
export const CAT_SLEEPING = mirror([
  '...o......',
  '..ofo.....',
  '..ofpo....',
  '.ofppfoooo',
  '.offfffffs',
  'offffffsff',
  'offeffefff',
  'offfeefffw',
  'ofhfffffwp',
  '.offffwwww',
  '.offffffff',
  'offsffhfff',
  'offfsfffff',
  'offffsffff',
  'offfwwwfff',
  '.ooooooooo',
]);

export const CAT_PALETTE: Record<string, string> = {
  o: '#2e1f3d',
  f: '#f2a65a',
  h: '#f9c98e',
  s: '#d47d38',
  w: '#fcefdc',
  p: '#f29bb2',
  e: '#2e1f3d',
  // Focus props: g = glasses, c = book page, l = text line, k = book cover,
  // x / y = the little fish (outline / body).
  g: '#6d4fd8',
  c: '#fff6e5',
  l: '#b9a7d6',
  k: '#8b5cf6',
  x: '#7a4521',
  y: '#e3a15c',
  // Milestone medal: u = rim, m = gold, n = shine, d = shade; r / q = ribbon (light / shade).
  u: '#9a6a12',
  m: '#f5c84c',
  n: '#fde68a',
  d: '#d9a52e',
  r: '#a78bfa',
  q: '#7c5ce0',
};

/**
 * Milestone medal for the achievement wall, 11×12: a ribbon V over a gold
 * coin. r / q = ribbon (light / shade, one pair per track), u = rim,
 * m = gold, n = shine, d = shade.
 */
export const MEDAL = [
  'rrr.....qqq',
  '.rrr...qqq.',
  '..rrr.qqq..',
  '...rrqqq...',
  '...uuuuu...',
  '..umnnmmu..',
  '.umnmmmmdu.',
  '.unmmmmmdu.',
  '.ummmmmmdu.',
  '.ummmmmddu.',
  '..umddddu..',
  '...uuuuu...',
];

export const MEDAL_GOLD: Record<string, string> = { u: '#9a6a12', m: '#f5c84c', n: '#fde68a', d: '#d9a52e' };
/** A medal not earned yet: the same shape in the surface grays. */
export const MEDAL_LOCKED: Record<string, string> = {
  r: 'var(--line-strong)',
  q: 'var(--line-strong)',
  u: 'var(--line-strong)',
  m: 'var(--surface-3)',
  n: 'var(--surface-3)',
  d: 'var(--surface-3)',
};

/**
 * Dried fish (小鱼干), 14×7, head left. o = outline, f = body,
 * h = highlight, s = belly shade, e = eye.
 */
export const FISH = [
  '....ooooo....o',
  '..oohhhhhoo.of',
  '.ofeffffffoofo',
  'offfffffffffo.',
  '.offffffffoofo',
  '..oosssssoo.of',
  '....ooooo....o',
];

export const FISH_PALETTE: Record<string, string> = {
  o: '#7a4521',
  f: '#e3a15c',
  h: '#f6cf93',
  s: '#c07a3a',
  e: '#2e1f3d',
};

/** Rating star, 9×9. o = outline, y = fill, h = highlight. */
export const STAR = [
  '....o....',
  '...oyo...',
  'oooyhyooo',
  'oyhhyyyyo',
  '.oyyyyyo.',
  '..oyyyo..',
  '.oyyoyyo.',
  '.oyo.oyo.',
  '.oo...oo.',
];

export const STAR_LIT: Record<string, string> = { o: '#9a6a12', y: '#f5c84c', h: '#fde68a' };
export const STAR_OFF: Record<string, string> = { o: 'var(--line-strong)', y: 'var(--clover-off)', h: 'var(--clover-off)' };

/** Crescent moon, 10×10, opening to the right. o = outline, m = face, h = highlight. */
export const MOON = [
  '...oooo...',
  '..ohmmmo..',
  '.ohmmoo...',
  '.ommo.....',
  'ohmmo.....',
  'ommmo.....',
  '.ommo.....',
  '.ommmoo...',
  '..ommmmo..',
  '...oooo...',
];

export const MOON_PALETTE: Record<string, string> = { o: '#8a6d1f', m: '#f3d98b', h: '#fff4cf' };

/**
 * Tomato for the pomodoro, 10×10. o = outline, r = red, h = highlight,
 * s = shade, g = leaf, d = stem.
 */
export const TOMATO = [
  '....dd....',
  '..gg.dgg..',
  '.ooggggoo.',
  'orrrggrrro',
  'orhhrrrrro',
  'orhrrrrrro',
  'orrrrrrrro',
  'orrrrrrrso',
  '.orrrrrso.',
  '..oooooo..',
];

export const TOMATO_PALETTE: Record<string, string> = {
  o: '#7a2a2a',
  r: '#e5533d',
  h: '#ff9f87',
  s: '#b8392b',
  g: '#5fb86b',
  d: '#3a7d44',
};

/** Pixel heart, 7×6: pops up when you pet the cat. o = outline, r = fill, h = highlight. */
export const HEART = [
  '.oo.oo.',
  'ohrorro',
  'orrrrro',
  '.orrro.',
  '..oro..',
  '...o...',
];

export const HEART_PALETTE: Record<string, string> = {
  o: '#7a1f3d',
  r: '#f2607f',
  h: '#ffc2d0',
};
