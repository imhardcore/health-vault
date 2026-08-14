/**
 * HomePage（FRONTEND-SPEC §3.3）——等高网格首页。
 * 六张 UCard：今日用药 / 近期就诊安排 / 指标概览 / 近期病历 / 检查报告 / 近期处方。
 * 全部数据经 useLiveRecords（domain 四值），不在页面里查库或解密。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { TrendChart } from '../components/charts/TrendChart';
import { buildMetricSeries, computeDelta } from '../components/charts/metric-series';
import { MedRow } from '../components/cards/MedRow';
import { METRIC_META, MetricCard } from '../components/cards/MetricCard';
import { RecordRow } from '../components/cards/RecordRow';
import { UCard } from '../components/cards/UCard';
import { MedicationFormDialog } from '../components/forms/MedicationFormDialog';
import { MetricFormDialog } from '../components/forms/MetricFormDialog';
import { RecordFormDialog } from '../components/forms/RecordFormDialog';
import { VisitFormDialog } from '../components/forms/VisitFormDialog';
import { useEqualRowHeight } from '../components/layout/useEqualRowHeight';
import { CaptureDialog } from '../components/capture/CaptureDialog';
import { ExtractResultCard } from '../components/capture/ExtractResultCard';
import { Button, Chip, Chips, EmptyState, Icon, Notice, SkeletonList, Status } from '../components/ui';
import { useCaptureStore } from '../store/capture.store';
import { useCurrentMemberId, useLiveRecords } from '../data/useLiveRecords';
import { useNavigate } from '../data/useRoute';
import type {
  MedicationPayload,
  MetricKindValue,
  MetricPayload,
  RecordPayload,
  VisitPayload,
} from '../domain/schemas';
import { DAY_MS, formatDateTime, relativeDayLabel, startOfDay } from '../lib/format';

const CARD_CLASS = 'xl:min-h-[var(--row-h,320px)]';

export default function HomePage() {
  const memberId = useCurrentMemberId();
  const navigate = useNavigate();
  const gridRef = useRef<HTMLDivElement>(null);
  useEqualRowHeight(gridRef);

  const meds = useLiveRecords<MedicationPayload>('medications', memberId, { state: 'active' });
  const visits = useLiveRecords<VisitPayload>('visits', memberId);
  const records = useLiveRecords<RecordPayload>('records', memberId);
  const metrics = useLiveRecords<MetricPayload>('metrics', memberId);

  const [metricKind, setMetricKind] = useState<MetricKindValue>('bp');
  const [dialog, setDialog] = useState<'record' | 'med' | 'metric' | 'visit' | null>(null);

  // 拍照上传：CaptureDialog（本机上传）与识别结果确认卡 ExtractResultCard 的协同
  const [captureOpen, setCaptureOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const captureStatus = useCaptureStore((s) => s.status);
  const captureResult = useCaptureStore((s) => s.result);

  useEffect(() => {
    if (captureStatus === 'done' && captureResult) {
      setCaptureOpen(false);
      setResultOpen(true);
    }
  }, [captureStatus, captureResult]);

  const upcomingVisits = useMemo(() => {
    const from = startOfDay(Date.now());
    return visits.data.filter((row) => row.at >= from).sort((a, b) => a.at - b.at).slice(0, 4);
  }, [visits.data]);

  const clinicalRecords = useMemo(
    () => records.data.filter((row) => row.payload.kind !== 'lab' && row.payload.kind !== 'prescription').slice(0, 4),
    [records.data],
  );
  const labRecords = useMemo(
    () => records.data.filter((row) => row.payload.kind === 'lab').slice(0, 3),
    [records.data],
  );
  const rxRecords = useMemo(
    () => records.data.filter((row) => row.payload.kind === 'prescription').slice(0, 3),
    [records.data],
  );

  const metricKinds = useMemo(() => {
    const present = new Set(metrics.data.map((row) => row.payload.kind));
    const list = [...present];
    return list.length > 0 ? list : (['bp'] as MetricKindValue[]);
  }, [metrics.data]);

  const activeKind = metricKinds.includes(metricKind) ? metricKind : (metricKinds[0] ?? 'bp');
  const chart = useMemo(
    () => buildMetricSeries(metrics.data, activeKind),
    [metrics.data, activeKind],
  );
  const latestMetric = useMemo(
    () => metrics.data.find((row) => row.payload.kind === activeKind),
    [metrics.data, activeKind],
  );
  const delta = useMemo(() => computeDelta(metrics.data, activeKind), [metrics.data, activeKind]);

  const todayMeds = meds.data.slice(0, 4);

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex flex-wrap items-center gap-space-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium text-fg">今日概览</h1>
          <p className="text-sm text-muted">用药、就诊与关键指标一屏掌握</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setDialog('metric')} disabled={!memberId}>
          <Icon name="activity" size={16} />
          记指标
        </Button>
        <Button variant="primary" size="sm" onClick={() => setDialog('record')} disabled={!memberId}>
          <Icon name="filePlus" size={16} />
          记一笔
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setCaptureOpen(true)} disabled={!memberId}>
          <Icon name="camera" size={16} />
          拍照上传
        </Button>
      </header>

      <div
        ref={gridRef}
        className="grid grid-cols-1 gap-space-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {/* 今日用药 */}
        <UCard
          title="今日用药"
          icon="pill"
          count={meds.data.length}
          className={CARD_CLASS}
          action={
            <Button variant="ghost" size="icon-sm" aria-label="新增用药" onClick={() => setDialog('med')}>
              <Icon name="plus" size={16} />
            </Button>
          }
          footer={
            <Button variant="link" size="sm" block onClick={() => navigate('meds')}>
              查看全部用药
            </Button>
          }
        >
          {meds.loading ? (
            <SkeletonList rows={3} />
          ) : todayMeds.length === 0 ? (
            <EmptyState icon="pill" title="今天没有用药安排" description="添加用药计划后会在此提醒。" />
          ) : (
            <div className="flex flex-col gap-1">
              {todayMeds.map((row) => (
                <MedRow key={row.id} row={row} status="todo" />
              ))}
              <Notice tone="info" icon="bellRing" className="mt-space-2">
                用药提醒仅在本机触发，锁屏后不展示任何明文内容。
              </Notice>
            </div>
          )}
        </UCard>

        {/* 近期就诊安排 */}
        <UCard
          title="近期就诊安排"
          icon="calendarClock"
          count={upcomingVisits.length}
          className={CARD_CLASS}
          action={
            <Button variant="ghost" size="icon-sm" aria-label="新增就诊安排" onClick={() => setDialog('visit')}>
              <Icon name="plus" size={16} />
            </Button>
          }
        >
          {visits.loading ? (
            <SkeletonList rows={3} />
          ) : upcomingVisits.length === 0 ? (
            <EmptyState icon="calendarPlus" title="暂无就诊安排" description="添加后可在就诊前 1 小时提醒。" />
          ) : (
            <ul className="flex flex-col gap-space-2">
              {upcomingVisits.map((row) => {
                const soon = row.at - Date.now() < DAY_MS;
                return (
                  <li
                    key={row.id}
                    className="flex items-center gap-space-3 rounded-sm px-space-2 py-space-2 hover:bg-surface-warm"
                  >
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface-warm text-muted">
                      <Icon name="hospital" size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-fg">{row.payload.title}</span>
                      <span className="num mt-0.5 block truncate text-xs text-meta">
                        {formatDateTime(row.at)}
                        {row.payload.location ? ` · ${row.payload.location}` : ''}
                      </span>
                    </span>
                    <Status
                      kind={soon ? 'upcoming' : 'todo'}
                      label={relativeDayLabel(row.at)}
                      className="shrink-0"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </UCard>

        {/* 指标概览 */}
        <UCard
          title="指标概览"
          icon="activity"
          className={CARD_CLASS}
          footer={
            <Button variant="link" size="sm" block onClick={() => navigate('metrics')}>
              查看完整趋势
            </Button>
          }
        >
          {metrics.loading ? (
            <SkeletonList rows={3} />
          ) : (
            <div className="flex flex-col gap-space-3">
              <MetricCard kind={activeKind} latest={latestMetric} delta={delta} />
              <TrendChart
                size="mini"
                series={chart.series}
                band={chart.band}
                xLabels={chart.xLabels}
                ariaLabel={chart.ariaLabel}
              />
              <Chips label="指标类型">
                {metricKinds.map((kind) => (
                  <Chip
                    key={kind}
                    selected={kind === activeKind}
                    onClick={() => setMetricKind(kind)}
                  >
                    {METRIC_META[kind].label}
                  </Chip>
                ))}
              </Chips>
            </div>
          )}
        </UCard>

        {/* 近期病历 */}
        <UCard
          title="近期病历"
          icon="fileText"
          count={clinicalRecords.length}
          className={CARD_CLASS}
          footer={
            <Button variant="link" size="sm" block onClick={() => navigate('records')}>
              查看全部病历
            </Button>
          }
        >
          {records.loading ? (
            <SkeletonList rows={3} />
          ) : clinicalRecords.length === 0 ? (
            <EmptyState icon="stethoscope" title="暂无门诊/住院记录" />
          ) : (
            <ul className="flex flex-col">
              {clinicalRecords.map((row) => (
                <li key={row.id}>
                  <RecordRow row={row} onOpen={(id) => navigate('recordDetail', { params: { id } })} />
                </li>
              ))}
            </ul>
          )}
        </UCard>

        {/* 检查报告 */}
        <UCard
          title="检查报告"
          icon="testTube"
          count={labRecords.length}
          className={CARD_CLASS}
          footer={
            <Button
              variant="link"
              size="sm"
              block
              onClick={() => navigate('records', { query: { type: 'lab' } })}
            >
              查看全部报告
            </Button>
          }
        >
          {records.loading ? (
            <SkeletonList rows={3} />
          ) : labRecords.length === 0 ? (
            <EmptyState icon="flaskConical" title="暂无检查报告" />
          ) : (
            <ul className="flex flex-col">
              {labRecords.map((row) => (
                <li key={row.id}>
                  <RecordRow row={row} onOpen={(id) => navigate('recordDetail', { params: { id } })} />
                </li>
              ))}
            </ul>
          )}
        </UCard>

        {/* 近期处方 */}
        <UCard
          title="近期处方"
          icon="clipboardList"
          count={rxRecords.length}
          className={CARD_CLASS}
          footer={
            <Button
              variant="link"
              size="sm"
              block
              onClick={() => navigate('records', { query: { type: 'prescription' } })}
            >
              查看全部处方
            </Button>
          }
        >
          {records.loading ? (
            <SkeletonList rows={3} />
          ) : rxRecords.length === 0 ? (
            <EmptyState icon="pill" title="暂无处方记录" />
          ) : (
            <ul className="flex flex-col">
              {rxRecords.map((row) => (
                <li key={row.id}>
                  <RecordRow row={row} onOpen={(id) => navigate('recordDetail', { params: { id } })} />
                </li>
              ))}
            </ul>
          )}
        </UCard>
      </div>

      <RecordFormDialog
        open={dialog === 'record'}
        onOpenChange={(open) => setDialog(open ? 'record' : null)}
        memberId={memberId}
      />
      <MedicationFormDialog
        open={dialog === 'med'}
        onOpenChange={(open) => setDialog(open ? 'med' : null)}
        memberId={memberId}
      />
      <MetricFormDialog
        open={dialog === 'metric'}
        onOpenChange={(open) => setDialog(open ? 'metric' : null)}
        memberId={memberId}
        defaultKind={activeKind}
      />
      <VisitFormDialog
        open={dialog === 'visit'}
        onOpenChange={(open) => setDialog(open ? 'visit' : null)}
        memberId={memberId}
      />

      <CaptureDialog
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        recordId={null}
        memberId={memberId}
        defaultTab="local"
      />
      <ExtractResultCard
        open={resultOpen}
        onOpenChange={setResultOpen}
        memberId={memberId ?? ''}
      />
    </div>
  );
}
