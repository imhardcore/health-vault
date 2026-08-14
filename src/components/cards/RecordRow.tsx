/**
 * RecordRow（FRONTEND-SPEC §3.4）——病历/报告/处方列表行。
 * 整行 role="button" 可点，data-type 决定图标与标签；类型来自 payload.kind（records 域内细分），
 * 不是 RecordDomain（表级四值），二者严禁混用。
 */
import { cn } from '../../lib/cn';
import { formatMd } from '../../lib/format';
import type { RecordPayload } from '../../domain/schemas';
import type { DecryptedRow } from '../../domain/types';
import { Icon, type IconName } from '../ui';

/** records 域内的产品口径类型（原型 chip：out/in/lab/img/rx）。 */
export type RecordKind = RecordPayload['kind'];

export const RECORD_KIND_META: Record<
  RecordKind,
  { label: string; icon: IconName; chip: string }
> = {
  outpatient: { label: '门诊', icon: 'stethoscope', chip: 'out' },
  inpatient: { label: '住院', icon: 'bedDouble', chip: 'in' },
  lab: { label: '检验', icon: 'testTube', chip: 'lab' },
  imaging: { label: '影像', icon: 'scan', chip: 'img' },
  prescription: { label: '处方', icon: 'pill', chip: 'rx' },
};

/** 不同 kind 的载荷字段不同，这里统一抽出「标题 / 副信息」。 */
export function readRecordTitle(payload: RecordPayload): string {
  if (payload.kind === 'lab') return payload.testName;
  if (payload.kind === 'prescription') return payload.drugName;
  return payload.title;
}

export function readRecordMeta(payload: RecordPayload): string[] {
  const parts: string[] = [];
  if (payload.kind === 'lab') {
    parts.push(`${String(payload.result)}${payload.unit ?? ''}`);
    if (payload.refRange) parts.push(`参考 ${payload.refRange}`);
    if (payload.labName) parts.push(payload.labName);
    return parts;
  }
  if (payload.kind === 'prescription') {
    if (payload.spec) parts.push(payload.spec);
    if (payload.usage) parts.push(payload.usage);
    if (payload.hospital) parts.push(payload.hospital);
    return parts;
  }
  if (payload.hospital) parts.push(payload.hospital);
  if (payload.dept) parts.push(payload.dept);
  if (payload.doctor) parts.push(payload.doctor);
  return parts;
}

export interface RecordRowProps {
  row: DecryptedRow<RecordPayload>;
  onOpen?: (id: string) => void;
  className?: string;
}

export function RecordRow({ row, onOpen, className }: RecordRowProps) {
  const meta = RECORD_KIND_META[row.payload.kind];
  const title = readRecordTitle(row.payload);
  const subs = readRecordMeta(row.payload);

  return (
    <div
      role="button"
      tabIndex={0}
      data-type={meta.chip}
      aria-label={`${meta.label} ${title}`}
      onClick={() => onOpen?.(row.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen?.(row.id);
        }
      }}
      className={cn(
        'flex w-full cursor-pointer items-center gap-space-3 rounded-sm px-space-2 py-space-2',
        'text-left transition-colors duration-fast ease-standard hover:bg-surface-warm',
        className,
      )}
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface-warm text-muted">
        <Icon name={meta.icon} size={16} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-space-2">
          <span className="truncate text-sm text-fg">{title}</span>
          <span className="shrink-0 rounded-pill bg-surface-warm px-space-2 text-xs text-meta">
            {meta.label}
          </span>
        </span>
        {subs.length > 0 ? (
          <span className="mt-0.5 block truncate text-xs text-meta">{subs.join(' · ')}</span>
        ) : null}
      </span>

      <span className="num shrink-0 text-xs text-meta">{formatMd(row.at)}</span>
      <Icon name="chevronRight" size={16} className="shrink-0 text-meta" />
    </div>
  );
}
