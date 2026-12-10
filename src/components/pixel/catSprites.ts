/**
 * Companion cat poses (original pixel art), palette = CAT_PALETTE in sprites.ts.
 * o = outline, f = fur, h = fur highlight, s = stripe, w = white,
 * p = pink, e = eye. '.' is transparent. Each pose lists its idle frames.
 * Focus props: g = glasses, c = page, l = text line, k = cover, x / y = fish.
 */

import { CAT_SLEEPING } from './sprites';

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
// Seven columns, like the curled tail: a wider frame would shift the cat as the frames swap.
const TAIL_FLAT = ['ooooooo', 'offfsfo', 'oo...o.'];

/** Paint `art` over `rows` with its top-left corner at (x, y); '.' in `art` keeps what is below. */
function overlay(rows: string[], art: string[], x: number, y: number): string[] {
  return rows.map((row, r) => {
    const patch = art[r - y];
    if (patch === undefined) return row;
    const cells = [...row];
    [...patch].forEach((ch, i) => {
      if (ch !== '.') cells[x + i] = ch;
    });
    return cells.join('');
  });
}

/** Eyes looking down at a book: only the lower eye row is drawn. */
const DOWN: [string, string] = ['offfffffff', 'offeefffff'];

/** Big round glasses over both eyes (rows 5–8), with a bridge across the nose. */
const GLASSES = [
  '.gggggg......gggggg.',
  '.g....gggggggg....g.',
  '.g....g......g....g.',
  '.gggggg......gggggg.',
];

/** One row of an open book: a 7-wide left page and right page around a 2-wide spine. */
const pages = (left: string, right: string) => `.o${left}oo${right}o.`;

/** An open book held in both paws (rows 11–16): paws on the edge, pages, text, cover, outline. */
const BOOK = [
  '.ooowwoooooooowwooo.',
  pages('ccccccc', 'ccccccc'),
  pages('llllllc', 'cllllll'),
  pages('cllllcc', 'cclllll'),
  '.okkkkkkkkkkkkkkkko.',
  '.oooooooooooooooooo.',
];

/** A small dried fish, head left (7×3). */
const FISH_MINI = ['.xxxx.x', 'xeyyyxx', '.xxxx.x'];

/** Something a pose holds or wears over the body (book, fish, medal…), drawn above neck accessories. */
export interface Prop {
  art: readonly string[];
  x: number;
  y: number;
}

/**
 * A pose: idle body frames, the props drawn over them, the row where the neck
 * starts (for collars and scarves), and whether it already wears glasses.
 */
export interface Pose {
  frames: readonly (readonly string[])[];
  props: readonly Prop[];
  neckY: number;
  ownGlasses?: boolean;
}

export const withProps = (rows: readonly string[], props: readonly Prop[]): string[] =>
  props.reduce((acc, p) => overlay(acc, [...p.art], p.x, p.y), [...rows]);

const SIT_POSE: Pose = { frames: [withTail(sitting(OPEN, MOUTH), TAIL_CURL), withTail(sitting(SHUT, MOUTH), TAIL_CURL)], props: [], neckY: 10 };
const HAPPY_POSE: Pose = {
  frames: [withTail(sitting(HAPPY_EYES, SMILE), TAIL_CURL), withTail(sitting(HAPPY_EYES, SMILE), TAIL_FLAT)],
  props: [],
  neckY: 10,
};
/** Focusing: glasses on, nose in a book; the tail sways now and then. */
const READ_POSE: Pose = {
  frames: [withTail(sitting(DOWN, MOUTH), TAIL_CURL), withTail(sitting(DOWN, MOUTH), TAIL_FLAT)],
  props: [
    { art: GLASSES, x: 0, y: 5 },
    { art: BOOK, x: 0, y: 11 },
  ],
  neckY: 10,
  ownGlasses: true,
};
/** A pomodoro done: the cat brings a fish in its mouth. */
const FISH_POSE: Pose = { frames: [withTail(sitting(HAPPY_EYES, MOUTH), TAIL_CURL)], props: [{ art: FISH_MINI, x: 7, y: 10 }], neckY: 10 };

/**
 * A gold medal held up in both paws (rows 9–15): ribbon from the neck, the
 * coin on the chest, a white paw gripping each side.
 */
const MEDAL_HELD = [
  '....rr..qq....',
  '....rr..qq....',
  '....uuuuuu....',
  '...umnnmmmu...',
  'owwunmmmmmuwwo',
  'owwummmmmduwwo',
  '.oo.ummddu.oo.',
];

/** A milestone reached: the cat shows off its medal (SPEC §7). */
const BADGE_POSE: Pose = {
  frames: [withTail(sitting(HAPPY_EYES, SMILE), TAIL_CURL), withTail(sitting(HAPPY_EYES, SMILE), TAIL_FLAT)],
  props: [{ art: MEDAL_HELD, x: 3, y: 9 }],
  neckY: 10,
};

/** Asleep: the loaf (20×16, no tail); its chin sits a row higher than the sitting cat's. */
const SLEEP_POSE: Pose = { frames: [CAT_SLEEPING], props: [], neckY: 9 };

export type PoseName = 'sit' | 'happy' | 'read' | 'fish' | 'badge' | 'sleep';
export const POSES: Record<PoseName, Pose> = {
  sit: SIT_POSE,
  happy: HAPPY_POSE,
  read: READ_POSE,
  fish: FISH_POSE,
  badge: BADGE_POSE,
  sleep: SLEEP_POSE,
};

/** The orange cat with its props, frame by frame. */
const plain = (pose: Pose) => pose.frames.map((f) => withProps(f, pose.props));
export const CAT_SIT = plain(SIT_POSE);
export const CAT_HAPPY = plain(HAPPY_POSE);
export const CAT_READ = plain(READ_POSE);
export const CAT_FISH = plain(FISH_POSE);
export const CAT_BADGE = plain(BADGE_POSE);
