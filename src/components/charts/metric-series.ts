/**
 * 指标读数 -> TrendChart 序列（首页 mini 图与 metrics 大图共用）。
 * 纯函数：输入解密后的行，输出 IChart 契约的 TrendSeries，不触碰任何平台 API。
 */
import type { TrendSeries } from '../../adapters/types';
import type { MetricKindValue, MetricPayload } from '../../domain/schemas';
import type { DecryptedRow } from '../../domain/types';
import { formatMd } from '../../lib/format';
import { METRIC_META, isMetricAbnormal } from '../cards/MetricCard';

export interface MetricSeriesResult {
  series: TrendSeries[];
  xLabels: string[];
  band?: { from: number; to: number };
  ariaLabel: string;
  /** 时间升序的原始行，供列表与环比计算复用 */
  ordered: DecryptedRow<MetricPayload>[];
}

/**
 * @param rows  useLiveRecords 返回的 metrics 行（时间倒序）
 * @param kind  指标类型
 * @param limit 取最近 N 个读数
 */
export function buildMetricSeries(
  rows: DecryptedRow<MetricPayload>[],
  kind: MetricKindValue,
  limit = 7,
): MetricSeriesResult {
  const meta = METRIC_META[kind];
  const ordered = rows
    .filter((row) => row.payload.kind === kind)
    .slice(0, limit)
    .reverse();

  const primary: TrendSeries = {
    points: ordered.map((row) => ({
      x: row.at,
      value: kind === 'bp' ? (row.payload.systolic ?? row.payload.value) : row.payload.value,
      bad: isMetricAbnormal(row),
    })),
    colorVar: 'var(--accent)',
  };

  const series: TrendSeries[] = [primary];
  if (meta.dual) {
    series.push({
      points: ordered.map((row) => ({
        x: row.at,
        value: row.payload.diastolic ?? row.payload.value,
        bad: isMetricAbnormal(row),
      })),
      colorVar: 'var(--info)',
    });
  }

  const xLabels = ordered.map((row) => formatMd(row.at));
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const ariaLabel =
    ordered.length === 0
      ? `${meta.label}趋势图，暂无数据`
      : `${meta.label}趋势图，X 轴为 ${formatMd(first?.at ?? 0)} 至 ${formatMd(last?.at ?? 0)}，共 ${String(ordered.length)} 个读数`;

  return { series, xLabels, band: meta.band, ariaLabel, ordered };
}

/** 最近两次读数的差值（正数=上升），不足两次返回 null。 */
export function computeDelta(rows: DecryptedRow<MetricPayload>[], kind: MetricKindValue): number | null {
  const list = rows.filter((row) => row.payload.kind === kind);
  const latest = list[0];
  const previous = list[1];
  if (!latest || !previous) return null;
  const read = (row: DecryptedRow<MetricPayload>): number =>
    kind === 'bp' ? (row.payload.systolic ?? row.payload.value) : row.payload.value;
  return Number((read(latest) - read(previous)).toFixed(2));
}
