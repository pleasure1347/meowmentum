import { useMemo } from 'react';
import { CLOVER, CLOVER_LEAVES } from './sprites';
import { PixelSprite } from './PixelSprite';

interface CloverProps {
  /** How many leaves are lit, 0–4 (clockwise from the top). Default: all. */
  lit?: number;
  scale?: number;
  className?: string;
  title?: string;
}

/** The brand four-leaf clover; doubles as the daily progress meter. */
export function Clover({ lit = 4, scale = 2, className, title }: CloverProps) {
  const palette = useMemo(() => {
    const p: Record<string, string> = {
      x: 'var(--clover-deep)',
      s: 'var(--clover-deep)',
    };
    CLOVER_LEAVES.forEach((leaf, i) => {
      p[leaf] = i < lit ? 'var(--clover)' : 'var(--clover-off)';
    });
    return p;
  }, [lit]);
  return <PixelSprite rows={CLOVER} palette={palette} scale={scale} className={className} title={title} />;
}
