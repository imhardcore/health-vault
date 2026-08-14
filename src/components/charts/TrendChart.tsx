/**
 * TrendChart（FRONTEND-SPEC §4.1）——手写 SVG 趋势图。
 *
 * 坐标全部来自 `getChart().computeGeometry()`（IChart adapter 的纯计算），
 * 组件只负责把几何结果画成 SVG：Mini 端阶段 2 复用同一份 computeGeometry，
 * 仅把 <svg> 换成 <canvas>/taro 组件即可，几何算法零改动。
 *
 * 视觉全部用 CSS 变量（var(--accent)/var(--danger)…），暗色随 token 自动切换。
 * a11y：role="img" + aria-label 文本替代（原型 :2927）。
 */
import { useMemo } from 'react';
import { getChart } from '../../adapters';
import type { TrendSeries } from '../../adapters/types';
import { cn } from '../../lib/cn';
import { formatNumber } from '../../lib/format';

export interface TrendChartProps {
  /** 一条或两条序列（血压 = 收缩压 + 舒张压双线）。 */
  series: TrendSeries[];
  /** 正常参考区间，绘成半透明色带。 */
  band?: { from: number; to: number };
  /** 阈值线（虚线）。 */
  threshold?: number;
  /** X 轴日期标签（mono 字体，等分布点）。 */
  xLabels?: string[];
  ariaLabel: string;
  /** 首页 mini 图 320×140；metrics 大图 640×200。 */
  size?: 'mini' | 'large';
  /** 是否绘制 Y 轴首尾数值标签（mini 图默认关闭）。 */
  showYAxis?: boolean;
  className?: string;
}

const SIZES = {
  mini: { width: 320, height: 140 },
  large: { width: 640, height: 200 },
} as const;

/** 默认线色：主序列 accent，副序列 info（血压双线可区分）。 */
const LINE_COLORS = ['var(--accent)', 'var(--info)'] as const;

export function TrendChart({
  series,
  band,
  threshold,
  xLabels,
  ariaLabel,
  size = 'mini',
  showYAxis = size === 'large',
  className,
}: TrendChartProps) {
  const { width, height } = SIZES[size];

  const geometry = useMemo(
    () =>
      getChart().computeGeometry({ width, height, series, band, threshold, xLabels, ariaLabel }),
    [width, height, series, band, threshold, xLabels, ariaLabel],
  );

  // Y 轴首尾标签只用于展示，与 computeGeometry 采用同一取值集合
  const [minValue, maxValue] = useMemo(() => {
    const values: number[] = [];
    for (const s of series) for (const p of s.points) values.push(p.value);
    if (band) values.push(band.from, band.to);
    if (typeof threshold === 'number') values.push(threshold);
    if (values.length === 0) return [0, 0];
    return [Math.min(...values), Math.max(...values)];
  }, [series, band, threshold]);

  const hasData = series.some((s) => s.points.length > 0);
  const gridYs = [0.25, 0.5, 0.75].map((r) => 12 + r * (height - 34));
  const plotLeft = 10;
  const plotRight = width - 10;

  if (!hasData) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-sm border border-dashed border-border',
          'bg-surface-warm text-xs text-meta',
          className,
        )}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        暂无足够数据绘制趋势
      </div>
    );
  }

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('block h-auto w-full', className)}
    >
      {/* 正常区间色带 */}
      {geometry.bandRect ? (
        <rect
          x={geometry.bandRect.x}
          y={geometry.bandRect.y}
          width={geometry.bandRect.w}
          height={geometry.bandRect.h}
          fill="var(--success-soft)"
          opacity={0.75}
          rx={4}
        />
      ) : null}

      {/* 水平虚线网格 */}
      {gridYs.map((y) => (
        <line
          key={y}
          x1={plotLeft}
          x2={plotRight}
          y1={y}
          y2={y}
          stroke="var(--border)"
          strokeWidth={1}
          strokeDasharray="3 5"
        />
      ))}

      {/* 阈值线 */}
      {geometry.thresholdY !== null ? (
        <line
          x1={plotLeft}
          x2={plotRight}
          y1={geometry.thresholdY}
          y2={geometry.thresholdY}
          stroke="var(--warn)"
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
      ) : null}

      {/* 折线 */}
      {geometry.linePaths.map((d, index) =>
        d ? (
          <path
            key={`line-${String(index)}`}
            d={d}
            fill="none"
            stroke={series[index]?.colorVar ?? LINE_COLORS[index % LINE_COLORS.length]}
            strokeWidth={size === 'large' ? 2.25 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null,
      )}

      {/* 超范围读数红点 */}
      {geometry.dotBad.map((dot) => (
        <circle
          key={`${String(dot.x)}-${String(dot.y)}`}
          cx={dot.x}
          cy={dot.y}
          r={size === 'large' ? 4 : 3.2}
          fill="var(--danger)"
          stroke="var(--surface)"
          strokeWidth={1.5}
        />
      ))}

      {/* Y 轴首尾数值标签 */}
      {showYAxis ? (
        <>
          <text x={plotLeft} y={10} fill="var(--meta)" fontSize={10} fontFamily="var(--font-mono)">
            {formatNumber(maxValue)}
          </text>
          <text
            x={plotLeft}
            y={height - 26}
            fill="var(--meta)"
            fontSize={10}
            fontFamily="var(--font-mono)"
          >
            {formatNumber(minValue)}
          </text>
        </>
      ) : null}

      {/* X 轴日期（mono） */}
      {xLabels?.map((label, index) => {
        const count = xLabels.length;
        const step = count > 1 ? (plotRight - plotLeft) / (count - 1) : 0;
        const x = count > 1 ? plotLeft + index * step : (plotLeft + plotRight) / 2;
        const anchor = index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle';
        return (
          <text
            key={`${label}-${String(index)}`}
            x={x}
            y={height - 6}
            textAnchor={anchor}
            fill="var(--meta)"
            fontSize={10}
            fontFamily="var(--font-mono)"
          >
            {label}
          </text>
        );
      })}
    </svg>
  );
}

/** 图例（原型 .legend）：色块 + 名称，供 metrics 大图使用。 */
export function ChartLegend({ items }: { items: { label: string; colorVar: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-space-4">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-space-2 text-xs text-muted">
          <span
            aria-hidden
            className="inline-block h-[3px] w-4 rounded-pill"
            style={{ background: item.colorVar }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
