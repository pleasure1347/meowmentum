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
