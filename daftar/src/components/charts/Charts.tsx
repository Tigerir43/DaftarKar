/**
 * Lightweight SVG charts (no chart library → small bundle, full RTL control).
 * Specs: bars ≤ 24px with 4px rounded data-ends from a single baseline, 2px gap between
 * adjacent bars, 2px lines, 10% area wash, hairline recessive grid, legend for ≥ 2 series,
 * hover tooltips on every mark. Time flows right → left to match RTL reading.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney, formatMoneyCompact } from '@/lib/money';
import { formatPercent } from '@/lib/digits';
import { niceTicks, useWidth } from './useSize';

export interface Series {
  key: string;
  name: string;
  color: string;
}

export function Legend({ series, className }: { series: Series[]; className?: string }) {
  if (series.length < 2) return null;
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted', className)}>
      {series.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 90), width - 90);
  return (
    <div className="pointer-events-none absolute z-10 min-w-40 -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop" style={{ left, top: y - 8 }} role="tooltip">
      {children}
    </div>
  );
}

function TipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-0.5">
      <span className="inline-flex items-center gap-1.5 text-fg-muted">
        <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
        {label}
      </span>
      <span className="num font-semibold text-fg">{value}</span>
    </div>
  );
}

const PAD = { top: 12, bottom: 28, start: 64, end: 8 };

export interface BarDatum {
  key: string;
  label: string;
  values: Record<string, number>;
  tooltipTitle?: string;
}

export function BarChart({ data, series, height = 240, ariaLabel, format = formatMoney }: { data: BarDatum[]; series: Series[]; height?: number; ariaLabel: string; format?: (n: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0)));
  const ticks = niceTicks(max || 1);
  const top = ticks[ticks.length - 1];
  const innerW = Math.max(0, width - PAD.start - PAD.end);
  const innerH = height - PAD.top - PAD.bottom;
  const band = data.length ? innerW / data.length : 0;
  const barW = Math.max(3, Math.min(24, (band * 0.7 - (series.length - 1) * 2) / series.length));
  const groupW = barW * series.length + (series.length - 1) * 2;
  // RTL: first datum at the right edge
  const bandX = (i: number) => PAD.end + innerW - (i + 1) * band;
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 56))));

  return (
    <div ref={ref} className="relative w-full select-none" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.end} x2={PAD.end + innerW} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeWidth={1} />
              <text x={width - 4} y={y(t)} dy="0.32em" direction="rtl" textAnchor="start" className="fill-fg-subtle text-[10px]">
                {formatMoneyCompact(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x0 = bandX(i) + (band - groupW) / 2;
            return (
              <g key={d.key}>
                {hover === i && <rect x={bandX(i)} y={PAD.top} width={band} height={innerH} fill="var(--surface-2)" rx={6} />}
                {series.map((s, si) => {
                  const v = d.values[s.key] ?? 0;
                  const h = Math.max(0, y(0) - y(v));
                  const x = x0 + (series.length - 1 - si) * (barW + 2);
                  const r = Math.min(4, h, barW / 2);
                  if (h <= 0) return null;
                  return <path key={s.key} d={roundedTop(x, y(v), barW, h, r)} fill={s.color} />;
                })}
                {i % labelEvery === 0 && (
                  <text x={bandX(i) + band / 2} y={height - 8} textAnchor="middle" className="fill-fg-subtle text-[10px]">
                    {d.label}
                  </text>
                )}
                <rect x={bandX(i)} y={PAD.top} width={band} height={innerH + PAD.bottom} fill="transparent" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} />
              </g>
            );
          })}
        </svg>
      )}
      {hover != null && data[hover] && (
        <Tip x={bandX(hover) + band / 2} y={y(Math.max(...series.map((s) => data[hover].values[s.key] ?? 0)))} width={width}>
          <div className="mb-1 font-semibold">{data[hover].tooltipTitle ?? data[hover].label}</div>
          {series.map((s) => (
            <TipRow key={s.key} color={s.color} label={s.name} value={format(data[hover].values[s.key] ?? 0)} />
          ))}
        </Tip>
      )}
    </div>
  );
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

export interface LinePoint {
  key: string;
  label: string;
  value: number;
}

export function AreaChart({ data, color = 'var(--series-1)', height = 220, ariaLabel, name }: { data: LinePoint[]; color?: string; height?: number; ariaLabel: string; name: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => d.value);
  const minV = Math.min(0, ...values);
  const maxV = Math.max(0, ...values);
  const ticksPos = niceTicks(maxV || 1);
  const ticksNeg = minV < 0 ? niceTicks(-minV).slice(1).map((t) => -t) : [];
  const top = ticksPos[ticksPos.length - 1];
  const bottom = ticksNeg.length ? ticksNeg[ticksNeg.length - 1] : 0;
  const innerW = Math.max(0, width - PAD.start - PAD.end);
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.end + innerW - (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v: number) => PAD.top + ((top - v) / (top - bottom || 1)) * innerH;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ');
  const area = data.length ? `${line} L${x(data.length - 1)},${y(Math.max(bottom, 0))} L${x(0)},${y(Math.max(bottom, 0))} Z` : '';
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 64))));

  function onMove(clientX: number, rect: DOMRect) {
    if (!data.length) return;
    const px = clientX - rect.left;
    const ratio = (PAD.end + innerW - px) / (innerW || 1);
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(ratio * (data.length - 1)))));
  }

  return (
    <div
      ref={ref}
      className="relative w-full select-none"
      onMouseMove={(e) => onMove(e.clientX, e.currentTarget.getBoundingClientRect())}
      onTouchMove={(e) => onMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setHover(null)}
    >
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block overflow-visible">
          {[...ticksNeg.reverse(), ...ticksPos].map((t) => (
            <g key={t}>
              <line x1={PAD.end} x2={PAD.end + innerW} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={width - 4} y={y(t)} dy="0.32em" direction="rtl" textAnchor="start" className="fill-fg-subtle text-[10px]">
                {formatMoneyCompact(t)}
              </text>
            </g>
          ))}
          <path d={area} fill={color} opacity={0.1} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d.key} x={x(i)} y={height - 8} textAnchor="middle" className="fill-fg-subtle text-[10px]">
                {d.label}
              </text>
            ) : null,
          )}
          {data.length > 0 && <circle cx={x(data.length - 1)} cy={y(data[data.length - 1].value)} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />}
          {hover != null && data[hover] && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--border-strong)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(data[hover].value)} r={5} fill={color} stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {hover != null && data[hover] && (
        <Tip x={x(hover)} y={y(data[hover].value)} width={width}>
          <div className="mb-1 font-semibold">{data[hover].label}</div>
          <TipRow color={color} label={name} value={formatMoney(data[hover].value)} />
        </Tip>
      )}
    </div>
  );
}

export interface Slice {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Donut + value legend (visible labels provide identity beyond colour). Folds beyond `maxSlices` into «سایر». */
export function DonutChart({ data, ariaLabel, centerLabel, maxSlices = 7, size = 168 }: { data: Slice[]; ariaLabel: string; centerLabel?: string; maxSlices?: number; size?: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const slices = useMemo(() => {
    const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    if (sorted.length <= maxSlices) return sorted;
    const head = sorted.slice(0, maxSlices - 1);
    const rest = sorted.slice(maxSlices - 1).reduce((s, d) => s + d.value, 0);
    return [...head, { key: '__other', label: 'سایر', value: rest, color: '#94a3b8' }];
  }, [data, maxSlices]);
  const total = slices.reduce((s, d) => s + d.value, 0);
  const r = size / 2;
  const inner = r * 0.64;
  let angle = -Math.PI / 2;
  const gap = slices.length > 1 ? 0.012 : 0;
  const arcs = slices.map((s) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const a0 = angle + gap;
    const a1 = angle + sweep - gap;
    angle += sweep;
    return { ...s, d: arcPath(r, r, r, inner, a0, Math.max(a0, a1)) };
  });
  const active = slices.find((s) => s.key === hover);
  return (
    <div className="@container">
    <div className="flex flex-col items-center gap-4 @md:flex-row @md:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={ariaLabel}>
          {total === 0 ? (
            <circle cx={r} cy={r} r={(r + inner) / 2} fill="none" stroke="var(--surface-3)" strokeWidth={r - inner} />
          ) : (
            arcs.map((a) => (
              <path key={a.key} d={a.d} fill={a.color} opacity={hover && hover !== a.key ? 0.35 : 1} onMouseEnter={() => setHover(a.key)} onMouseLeave={() => setHover(null)} className="transition-opacity" />
            ))
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[0.7rem] text-fg-subtle">{active ? active.label : (centerLabel ?? 'جمع')}</div>
            <div className="num text-sm font-bold">{formatMoneyCompact(active ? active.value : total)}</div>
            {active && <div className="num text-[0.7rem] text-fg-subtle">{formatPercent((active.value / total) * 100)}</div>}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.key} className={cn('flex items-center gap-2 rounded-lg px-1.5 py-0.5', hover === s.key && 'bg-surface-2')} onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-fg-muted">{s.label}</span>
            <span className="num text-xs text-fg-subtle">{formatPercent((s.value / total) * 100)}</span>
            <span className="num font-medium">{formatMoneyCompact(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
    </div>
  );
}

function arcPath(cx: number, cy: number, r: number, ir: number, a0: number, a1: number) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const p = (rad: number, a: number) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
  if (a1 - a0 >= Math.PI * 2 - 0.001) {
    return `M${p(r, 0)} A${r},${r} 0 1 1 ${p(r, Math.PI)} A${r},${r} 0 1 1 ${p(r, 0)} M${p(ir, 0)} A${ir},${ir} 0 1 0 ${p(ir, Math.PI)} A${ir},${ir} 0 1 0 ${p(ir, 0)} Z`;
  }
  return `M${p(r, a0)} A${r},${r} 0 ${large} 1 ${p(r, a1)} L${p(ir, a1)} A${ir},${ir} 0 ${large} 0 ${p(ir, a0)} Z`;
}

/** Ranked horizontal bars (one hue), value at the bar end. */
export function RankBars({ items, format = formatMoney, color = 'var(--series-1)', empty }: { items: { key: string; label: ReactNode; value: number; hint?: ReactNode }[]; format?: (n: number) => string; color?: string; empty?: ReactNode }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <>{empty}</>;
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.key}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-fg-muted">{it.label}</span>
            <span className="num shrink-0 font-medium">{format(it.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full" style={{ width: `${(it.value / max) * 100}%`, background: color }} />
          </div>
          {it.hint && <div className="mt-0.5 text-xs text-fg-subtle">{it.hint}</div>}
        </li>
      ))}
    </ul>
  );
}
