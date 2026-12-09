import { memo, type CSSProperties } from 'react';

interface PixelSpriteProps {
  rows: readonly string[];
  /** Character → fill (any CSS color, incl. `var(--x)`). Unmapped chars are skipped. */
  palette: Readonly<Record<string, string>>;
  /** Rendered size of one art pixel, in CSS px. */
  scale?: number;
  className?: string;
  style?: CSSProperties;
  /** Accessible name; omit for decorative sprites. */
  title?: string;
}

interface Run {
  x: number;
  y: number;
  w: number;
  fill: string;
}

function toRuns(rows: readonly string[], palette: Readonly<Record<string, string>>): Run[] {
  const runs: Run[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x] ?? '.';
      const fill = palette[ch];
      if (!fill) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && palette[row[x + w] ?? '.'] === fill) w++;
      runs.push({ x, y, w, fill });
      x += w;
    }
  });
  return runs;
}

/** Crisp pixel art as SVG: horizontal runs of the same fill become one rect. */
export const PixelSprite = memo(function PixelSprite({
  rows,
  palette,
  scale = 4,
  className,
  style,
  title,
}: PixelSpriteProps) {
  const width = Math.max(...rows.map((r) => r.length));
  const height = rows.length;
  const runs = toRuns(rows, palette);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width * scale}
      height={height * scale}
      shapeRendering="crispEdges"
      className={className}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      {runs.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
});
