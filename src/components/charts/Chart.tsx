import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useI18n } from '../../i18n';

/** Inner plot rectangle inside the SVG, in pixels. */
export interface Plot {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  outerWidth: number;
  outerHeight: number;
}

const MARGIN = { top: 10, right: 12, bottom: 26, left: 42 };

/** Plot area for a chart `outerWidth` wide; the x-axis label band is added below the plot. */
export function makePlot(outerWidth: number, plotHeight: number, margin = MARGIN): Plot {
  const width = Math.max(40, outerWidth - margin.left - margin.right);
  return {
    left: margin.left,
    top: margin.top,
    width,
    height: plotHeight,
    right: margin.left + width,
    bottom: margin.top + plotHeight,
    outerWidth,
    outerHeight: margin.top + plotHeight + margin.bottom,
  };
}

export interface Tick {
  pos: number;
  label: string;
}

export interface TipRow {
  value: string;
  label?: string;
  /** Line key beside the value: the data series, or the dashed goal line. */
  key?: 'series' | 'goal';
}

export interface Tip {
  title: string;
  rows: TipRow[];
}

/** Half-pixel offset so 1px lines land on whole device pixels. */
export const crisp = (v: number) => Math.round(v) + 0.5;

export interface ChartProps {
  plot: Plot;
  /** Accessible name (the chart's title). */
  label: string;
  /** Number of items the reader can step through. */
  count: number;
  /** Pixel x of item `i`, increasing with `i`: pointer snapping and the crosshair use it. */
  xOf: (i: number) => number;
  /** 2-D picking for scatter plots: the item nearest the pointer, or null when none is close. */
  pick?: (x: number, y: number) => number | null;
  /** Where the tooltip points for item `i`. */
  anchorOf: (i: number) => { x: number; y: number };
  tip: (i: number) => Tip;
  yTicks: readonly Tick[];
  xTicks: readonly Tick[];
  /** Vertical hairline on the active item (line charts). */
  crosshair?: boolean;
  /** Hover wash behind the active item (bar charts): its horizontal extent. */
  bandOf?: (i: number) => { x: number; width: number };
  /** Reference furniture drawn under the marks (goal lines, zero baseline). */
  under?: ReactNode;
  /** Direct labels drawn above the marks, so a bar never hides them. */
  over?: ReactNode;
  /** The data marks; `active` is the item under the pointer or keyboard cursor. */
  children: (active: number | null) => ReactNode;
  /** Color of the series marks, for the tooltip's line key. */
  seriesColor?: string;
}

function nearestByX(count: number, xOf: (i: number) => number, x: number): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  for (let i = 0; i < count; i++) {
    const d = Math.abs(xOf(i) - x);
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  }
  return best;
}

const tipText = (tip: Tip) => `${tip.title}: ${tip.rows.map((r) => (r.label ? `${r.label} ${r.value}` : r.value)).join(', ')}`;

function isFocusVisible(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Interactive SVG frame shared by every chart: hairline grid, axis labels,
 * pointer + keyboard cursor and the tooltip. Tooltips only enhance — each
 * chart's table view carries the same values.
 */
export function Chart({
  plot,
  label,
  count,
  xOf,
  pick,
  anchorOf,
  tip,
  yTicks,
  xTicks,
  crosshair,
  bandOf,
  under,
  over,
  children,
  seriesColor = 'var(--chart-series)',
}: ChartProps) {
  const { t } = useI18n();
  const [active, setActive] = useState<number | null>(null);
  const [viaKeys, setViaKeys] = useState(false);
  const [byTouch, setByTouch] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  // The range can shrink under the cursor; an index past the end means nothing is active.
  const current = active !== null && active < count ? active : null;

  // A tapped tooltip stays until the reader taps somewhere else.
  useEffect(() => {
    if (current === null || !byTouch) return;
    const onDown = (e: globalThis.PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [current, byTouch]);

  const fromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || count === 0) return;
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const next = pick ? pick(x, y) : x >= plot.left - 8 && x <= plot.right + 8 ? nearestByX(count, xOf, x) : null;
    setActive(next);
    setViaKeys(false);
    setByTouch(e.pointerType === 'touch');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (count === 0) return;
    const last = count - 1;
    let next: number | null;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = current === null ? last : Math.min(last, current + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current === null ? last : Math.max(0, current - 1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      case 'Escape':
        next = null;
        break;
      default:
        return;
    }
    e.preventDefault();
    setActive(next);
    setViaKeys(true);
  };

  const anchor = current !== null ? anchorOf(current) : null;
  const flip = anchor !== null && anchor.x > plot.left + plot.width / 2;
  const band = current !== null && bandOf ? bandOf(current) : null;

  return (
    <div
      ref={wrapRef}
      tabIndex={count > 0 ? 0 : -1}
      role="group"
      aria-label={`${label}. ${t('chart.keysHint')}`}
      className="relative"
      onKeyDown={onKeyDown}
      onFocus={(e) => {
        if (e.target !== e.currentTarget || current !== null || count === 0) return;
        if (!isFocusVisible(e.currentTarget)) return;
        setActive(count - 1);
        setViaKeys(true);
      }}
      onBlur={(e) => {
        if (wrapRef.current?.contains(e.relatedTarget as Node | null)) return;
        setActive(null);
        setViaKeys(false);
      }}
    >
      <svg
        ref={svgRef}
        width={plot.outerWidth}
        height={plot.outerHeight}
        viewBox={`0 0 ${plot.outerWidth} ${plot.outerHeight}`}
        aria-hidden="true"
        className="block select-none"
        style={{ touchAction: 'pan-y' }}
        onPointerMove={fromPointer}
        onPointerDown={fromPointer}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch') setActive(null);
        }}
      >
        {yTicks.map((tick) => (
          <line
            key={`g${tick.pos}`}
            x1={plot.left}
            x2={plot.right}
            y1={crisp(tick.pos)}
            y2={crisp(tick.pos)}
            stroke="var(--line)"
            strokeWidth={1}
          />
        ))}
        {yTicks.map((tick) => (
          <text key={`y${tick.pos}`} x={plot.left - 8} y={tick.pos} dy="0.32em" textAnchor="end" className="chart-tick">
            {tick.label}
          </text>
        ))}
        {xTicks.map((tick) => (
          <text
            key={`x${tick.pos}`}
            x={tick.pos}
            y={plot.bottom + 17}
            textAnchor={tick.pos - plot.left < 14 ? 'start' : plot.right - tick.pos < 14 ? 'end' : 'middle'}
            className="chart-tick"
          >
            {tick.label}
          </text>
        ))}
        {band ? (
          <rect x={band.x} y={plot.top} width={band.width} height={plot.height} rx={4} fill="var(--surface-3)" opacity={0.7} />
        ) : null}
        {under}
        {current !== null && crosshair ? (
          <line
            x1={crisp(xOf(current))}
            x2={crisp(xOf(current))}
            y1={plot.top}
            y2={plot.bottom}
            stroke="var(--ink-3)"
            strokeWidth={1}
          />
        ) : null}
        {children(current)}
        {over}
      </svg>
      {current !== null && anchor ? (
        <ChartTooltip
          tip={tip(current)}
          x={anchor.x}
          y={Math.min(Math.max(anchor.y, plot.top + 12), plot.bottom - 12)}
          flip={flip}
          seriesColor={seriesColor}
        />
      ) : null}
      <p className="sr-only" aria-live="polite">
        {viaKeys && current !== null ? tipText(tip(current)) : ''}
      </p>
    </div>
  );
}

function LineKey({ kind, seriesColor }: { kind: 'series' | 'goal'; seriesColor: string }) {
  return (
    <svg width={14} height={4} aria-hidden="true" className="shrink-0">
      <line
        x1={1}
        x2={13}
        y1={2}
        y2={2}
        strokeWidth={2}
        strokeLinecap="round"
        stroke={kind === 'series' ? seriesColor : 'var(--chart-goal)'}
        strokeDasharray={kind === 'goal' ? '3 3' : undefined}
      />
    </svg>
  );
}

/** Value first, label second: the reader already knows the series and wants the number. */
function ChartTooltip({ tip, x, y, flip, seriesColor }: { tip: Tip; x: number; y: number; flip: boolean; seriesColor: string }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-10 w-max max-w-[220px] rounded-lg border border-line-strong bg-surface px-2.5 py-2 text-[12px] leading-snug shadow-lg shadow-black/20"
      style={{ transform: `translate(${x}px, ${y}px) translate(${flip ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}
    >
      <p className="text-ink-3">{tip.title}</p>
      {tip.rows.map((row, i) => (
        <p key={i} className="mt-1 flex items-center gap-1.5">
          {row.key ? <LineKey kind={row.key} seriesColor={seriesColor} /> : null}
          <span className="font-semibold tabular-nums text-ink">{row.value}</span>
          {row.label ? <span className="text-ink-2">{row.label}</span> : null}
        </p>
      ))}
    </div>
  );
}
