/**
 * Renders the install / home-screen icons from the same pixel grid as the
 * in-app clover (src/components/pixel/sprites.ts), so the art stays drawn in
 * code. Writes PNGs into public/. Run with `npm run icons`.
 *
 * Every art pixel becomes a solid `scale`×`scale` block, and the purple glow
 * behind the clover is stepped on the same grid, so the icon is pixel art too.
 */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { CLOVER } from '../src/components/pixel/sprites.ts';

type Rgb = readonly [number, number, number];

const rgb = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

// Dark-theme tokens from src/index.css.
const PAGE = rgb('#0c0914');
const LEAF = rgb('#5fd38d');
const DEEP = rgb('#2f8f5b');
const SPRITE: Record<string, Rgb> = { a: LEAF, b: LEAF, c: LEAF, d: LEAF, x: DEEP, s: DEEP };

/** Accent violet (#8b5cf6) over the page color, strongest in the middle. */
const GLOW: { within: number; color: Rgb }[] = [
  { within: 0.55, color: rgb('#201638') },
  { within: 0.72, color: rgb('#1a122d') },
  { within: 0.88, color: rgb('#150f24') },
  { within: 1.05, color: rgb('#100c1c') },
];

interface Icon {
  file: string;
  size: number;
  /** Output pixels per art pixel. */
  scale: number;
}

const ICONS: Icon[] = [
  { file: 'pwa-512.png', size: 512, scale: 24 },
  { file: 'pwa-192.png', size: 192, scale: 9 },
  // Maskable: the clover must stay inside the central 80% circle.
  { file: 'pwa-maskable-512.png', size: 512, scale: 18 },
  { file: 'apple-touch-icon.png', size: 180, scale: 8 },
];

function render({ size, scale }: Icon): Buffer {
  const art = CLOVER.length;
  const offset = Math.floor((size - art * scale) / 2);
  const half = size / 2;
  const pixels = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Snap to the art grid, anchored at the clover.
      const gx = Math.floor((x - offset) / scale);
      const gy = Math.floor((y - offset) / scale);
      let color = SPRITE[CLOVER[gy]?.[gx] ?? '.'];
      if (!color) {
        const cx = offset + (gx + 0.5) * scale - half;
        const cy = offset + (gy + 0.5) * scale - half;
        const distance = Math.hypot(cx, cy) / half;
        color = GLOW.find((g) => distance < g.within)?.color ?? PAGE;
      }
      pixels.set(color, (y * size + x) * 3);
    }
  }
  return encodePng(size, pixels);
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Minimal 8-bit RGB PNG: one IDAT, filter type 0 on every row. */
function encodePng(size: number, pixels: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // color type: RGB
  const stride = size * 3;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const icon of ICONS) {
  const png = render(icon);
  writeFileSync(new URL(`../public/${icon.file}`, import.meta.url), png);
  console.log(`public/${icon.file}  ${icon.size}×${icon.size}  ${png.length} bytes`);
}
