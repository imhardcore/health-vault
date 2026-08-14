/**
 * MetricCard（原型「指标概览」）：主数值 + 单位 + 环比趋势 + 最近测量时间。
 * 指标元数据（单位 / 正常区间 / 中文名）集中在 METRIC_META，供首页、metrics 页与图表共用。
 */
import { cn } from '../../lib/cn';
import { formatNumber, relativeTimeLabel } from '../../lib/format';
import type { MetricKindValue, MetricPayload } from '../../domain/schemas';
import type { DecryptedRow } from '../../domain/types';
import { Icon, type IconName } from '../ui';

export interface MetricMeta {
  label: string;
  unit: string;
  icon: IconName;
  /** 正常参考区间（用于图表 band 与超范围红点判定）。 */
  band?: { from: number; to: number };
  /** 血压这类双值指标 */
  dual?: boolean;
}

export const METRIC_META: Record<MetricKindValue, MetricMeta> = {
  bp: { label: '血压', unit: 'mmHg', icon: 'heartPulse', band: { from: 60, to: 130 }, dual: true },
  glucose: { label: '血糖', unit: 'mmol/L', icon: 'droplet', band: { from: 3.9, to: 7.8 } },
  weight: { label: '体重', unit: 'kg', icon: 'weight' },
  hr: { label: '心率', unit: 'bpm', icon: 'activity', band: { from: 60, to: 100 } },
  spo2: { label: '血氧', unit: '%', icon: 'activity', band: { from: 95, to: 100 } },
  temp: { label: '体温', unit: '℃', icon: 'activity', band: { from: 36, to: 37.3 } },
  other: { label: '其它指标', unit: '', icon: 'activity' },
};

/** 单条读数是否超出正常区间（驱动图表红点与列表警示）。 */
export function isMetricAbnormal(row: DecryptedRow<MetricPayload>): boolean {
  const { band } = METRIC_META[row.payload.kind];
  if (!band) return false;
  const values =
    row.payload.kind === 'bp'
      ? [row.payload.systolic ?? row.payload.value, row.payload.diastolic ?? row.payload.value]
      : [row.payload.value];
  return values.some((v) => v < band.from || v > band.to);
}

/** 展示值：血压显示 120/80，其余显示单值。 */
export function readMetricDisplay(payload: MetricPayload): string {
  if (payload.kind === 'bp' && payload.systolic != null && payload.diastolic != null) {
    return `${formatNumber(payload.systolic, 0)}/${formatNumber(payload.diastolic, 0)}`;
  }
  return formatNumber(payload.value);
}

export interface MetricCardProps {
  kind: MetricKindValue;
  latest?: DecryptedRow<MetricPayload>;
  /** 与上一次读数的差值（正数=上升）。 */
  delta?: number | null;
  className?: string;
}

export function MetricCard({ kind, latest, delta, className }: MetricCardProps) {
  const meta = METRIC_META[kind];
  const abnormal = latest ? isMetricAbnormal(latest) : false;

  return (
    <div className={cn('flex items-center gap-space-3', className)}>
      <span
        className={cn(
          'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
          abnormal ? 'bg-danger-soft text-danger' : 'bg-accent-soft text-accent-active dark:text-accent',
        )}
      >
        <Icon name={meta.icon} size={18} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-space-2">
          <span className={cn('num text-2xl leading-tight', abnormal ? 'text-danger' : 'text-fg')}>
            {latest ? readMetricDisplay(latest.payload) : '—'}
          </span>
          <span className="text-xs text-meta">{latest?.payload.unit ?? meta.unit}</span>
          {typeof delta === 'number' && delta !== 0 ? (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-xs',
                delta > 0 ? 'text-warn' : 'text-success',
              )}
            >
              <Icon name={delta > 0 ? 'trendingUp' : 'trendingDown'} size={13} />
              <span className="num">{formatNumber(Math.abs(delta))}</span>
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs text-meta">
          {meta.label}
          {latest ? ` · ${relativeTimeLabel(latest.at)}` : ' · 暂无数据'}
        </p>
      </div>
    </div>
  );
}
