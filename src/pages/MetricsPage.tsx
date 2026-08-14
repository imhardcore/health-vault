/**
 * MetricsPage（/metrics）——指标趋势。
 * MetricChips（aria-pressed 单选，异常读数带红点）+ TrendChart 大图（640×200）+ 图例 + 读数列表。
 * chip 红点语义：该指标存在超出正常区间的读数（FRONTEND-SPEC §4.5）。
 */
import { useMemo, useState } from 'react';
import { METRIC_META, MetricCard, isMetricAbnormal, readMetricDisplay } from '../components/cards/MetricCard';
import { ChartLegend, TrendChart } from '../components/charts/TrendChart';
import { buildMetricSeries, computeDelta } from '../components/charts/metric-series';
import { MetricFormDialog } from '../components/forms/MetricFormDialog';
import { Badge, Button, Chip, Chips, EmptyState, Icon, SkeletonList } from '../components/ui';
import { useCurrentMemberId, useLiveRecords } from '../data/useLiveRecords';
import type { MetricKindValue, MetricPayload } from '../domain/schemas';
import { formatDateTime } from '../lib/format';

const ALL_KINDS = Object.keys(METRIC_META) as MetricKindValue[];

export default function MetricsPage() {
  const memberId = useCurrentMemberId();
  const { data, loading, error } = useLiveRecords<MetricPayload>('metrics', memberId);
  const [kind, setKind] = useState<MetricKindValue>('bp');
  const [creating, setCreating] = useState(false);

  /** 每个指标的读数数量与是否含异常（驱动 chip 计数与红点） */
  const stats = useMemo(() => {
    const map = new Map<MetricKindValue, { count: number; abnormal: boolean }>();
    for (const row of data) {
      const prev = map.get(row.payload.kind) ?? { count: 0, abnormal: false };
      map.set(row.payload.kind, {
        count: prev.count + 1,
        abnormal: prev.abnormal || isMetricAbnormal(row),
      });
    }
    return map;
  }, [data]);

  const visibleKinds = useMemo(() => {
    const present = ALL_KINDS.filter((item) => (stats.get(item)?.count ?? 0) > 0);
    return present.length > 0 ? present : (['bp', 'glucose', 'weight'] as MetricKindValue[]);
  }, [stats]);

  const activeKind = visibleKinds.includes(kind) ? kind : (visibleKinds[0] ?? 'bp');
  const meta = METRIC_META[activeKind];
  const chart = useMemo(() => buildMetricSeries(data, activeKind, 12), [data, activeKind]);
  const latest = useMemo(() => data.find((row) => row.payload.kind === activeKind), [data, activeKind]);
  const delta = useMemo(() => computeDelta(data, activeKind), [data, activeKind]);
  const rows = useMemo(
    () => data.filter((row) => row.payload.kind === activeKind).slice(0, 20),
    [data, activeKind],
  );

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex flex-wrap items-center gap-space-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium text-fg">指标趋势</h1>
          <p className="text-sm text-muted">血压、血糖等慢病指标的长期变化</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
          <Icon name="plus" size={16} />
          记录读数
        </Button>
      </header>

      <Chips label="指标类型">
        {visibleKinds.map((item) => {
          const stat = stats.get(item);
          return (
            <Chip
              key={item}
              selected={item === activeKind}
              auto={stat?.abnormal ?? false}
              count={stat?.count}
              onClick={() => setKind(item)}
            >
              {METRIC_META[item].label}
            </Chip>
          );
        })}
      </Chips>

      <section className="flex flex-col gap-space-4 rounded-md border border-border bg-surface p-space-4">
        {loading ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <EmptyState
            tone="danger"
            icon="alertTriangle"
            title="指标读取失败"
            description="解密数据时出错，请重新解锁后再试。"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-space-3">
              <MetricCard kind={activeKind} latest={latest} delta={delta} />
              {meta.band ? (
                <Badge variant="ok" icon="shieldCheck">
                  正常区间 {meta.band.from}–{meta.band.to} {meta.unit}
                </Badge>
              ) : null}
            </div>

            <TrendChart
              size="large"
              series={chart.series}
              band={chart.band}
              xLabels={chart.xLabels}
              ariaLabel={chart.ariaLabel}
            />

            <ChartLegend
              items={
                meta.dual
                  ? [
                      { label: '收缩压', colorVar: 'var(--accent)' },
                      { label: '舒张压', colorVar: 'var(--info)' },
                      { label: '正常区间', colorVar: 'var(--success-soft)' },
                    ]
                  : [
                      { label: meta.label, colorVar: 'var(--accent)' },
                      { label: '正常区间', colorVar: 'var(--success-soft)' },
                    ]
              }
            />
          </>
        )}
      </section>

      <section className="rounded-md border border-border bg-surface">
        <h2 className="border-b border-border-soft px-space-4 py-space-3 text-sm font-medium">
          历史读数
        </h2>
        {rows.length === 0 ? (
          <EmptyState
            icon="activity"
            title="还没有读数"
            description="记录第一条读数后即可查看趋势变化。"
            action={
              <Button variant="soft" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
                <Icon name="plus" size={16} />
                记录读数
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border-soft">
            {rows.map((row) => {
              const abnormal = isMetricAbnormal(row);
              return (
                <li key={row.id} className="flex items-center gap-space-3 px-space-4 py-space-3">
                  <span className="num min-w-[5rem] text-sm text-fg">
                    {readMetricDisplay(row.payload)}
                  </span>
                  <span className="text-xs text-meta">{row.payload.unit ?? meta.unit}</span>
                  <span className="num min-w-0 flex-1 truncate text-right text-xs text-meta">
                    {formatDateTime(row.at)}
                  </span>
                  {abnormal ? (
                    <Badge variant="bad" icon="alertTriangle">
                      超范围
                    </Badge>
                  ) : (
                    <Badge variant="ok" icon="check">
                      正常
                    </Badge>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <MetricFormDialog
        open={creating}
        onOpenChange={setCreating}
        memberId={memberId}
        defaultKind={activeKind}
      />
    </div>
  );
}
