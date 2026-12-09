/**
 * Companion cat poses (original pixel art), palette = CAT_PALETTE in sprites.ts.
 * o = outline, f = fur, h = fur highlight, s = stripe, w = white,
 * p = pink, e = eye. '.' is transparent. Each pose lists its idle frames.
 */

const mirror = (half: string[]) => half.map((row) => row + [...row].reverse().join(''));

/** Front-facing sitting cat, 20 wide, from its left half; `eyes` = the two eye rows. */
function sitting(eyes: [string, string], mouth: string): string[] {
  return mirror([
    '...o......',
    '..ofo.....',
    '..ofpo....',
    '.ofppfoooo',
    '.offfffffs',
    'offffffsff',
    eyes[0],
    eyes[1],
    'ofhfffffww',
    mouth,
    '.ooffwwwww',
    '..offfwwww',
    '.offffwwww',
    '.offsffwww',
    '.offfsfwww',
    '.owwofowww',
    '..oooooooo',
  ]);
}

const OPEN: [string, string] = ['offeefffff', 'offeefffff'];
const SHUT: [string, string] = ['offfffffff', 'offeeeffff'];
const HAPPY_EYES: [string, string] = ['offfefffff', 'offefeffff'];
const MOUTH = '.offfwwwwp';
const SMILE = '.offfwowwp';

/** Overlays a tail from column 18 of a 20-wide sitting cat (pieces from the bottom row up); every frame ends up 25 wide. */
function withTail(rows: string[], tail: string[]): string[] {
  return rows.map((row, y) => {
    const piece = tail[rows.length - 1 - y];
    return (piece ? row.slice(0, 18) + piece : row).padEnd(25, '.');
  });
}

/** Tail lying along the ground, tip curled up / tip down (a lazy wag). */
const TAIL_CURL = ['ooooooo', 'offfffo', 'oo..ofo', 'o...oo.'];
const TAIL_FLAT = ['oooooooo', 'offffsfo', 'oo....o.'];

/** Idle frames per pose; the UI cycles them. */
export const CAT_SIT = [withTail(sitting(OPEN, MOUTH), TAIL_CURL), withTail(sitting(SHUT, MOUTH), TAIL_CURL)];
export const CAT_HAPPY = [withTail(sitting(HAPPY_EYES, SMILE), TAIL_CURL), withTail(sitting(HAPPY_EYES, SMILE), TAIL_FLAT)];
