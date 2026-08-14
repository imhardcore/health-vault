/**
 * MedRow（FRONTEND-SPEC §3.4）——用药行：时间(mono) + 名称/剂量 + 状态 + 标记完成。
 * 逾期态 is-late 用左侧色条（不靠颜色单独传达状态，status 组件带图标 + 文字）。
 */
import { cn } from '../../lib/cn';
import { formatHm } from '../../lib/format';
import type { MedicationPayload } from '../../domain/schemas';
import type { DecryptedRow } from '../../domain/types';
import { Button, Icon, Status, type StatusKind } from '../ui';

export const MED_FREQUENCY_TEXT: Record<MedicationPayload['frequency'], string> = {
  qd: '每日 1 次',
  bid: '每日 2 次',
  tid: '每日 3 次',
  qn: '每晚 1 次',
  weekly: '每周 1 次',
  asneeded: '按需',
  other: '其它频次',
};

export const MED_ROUTE_TEXT: Record<NonNullable<MedicationPayload['route']>, string> = {
  oral: '口服',
  iv: '静脉',
  im: '肌注',
  sc: '皮下',
  topical: '外用',
  other: '其它',
};

export interface MedRowProps {
  row: DecryptedRow<MedicationPayload>;
  /** 该行今日应服时刻（无排程时用 start_at 的时刻）。 */
  scheduledAt?: number;
  status?: StatusKind;
  onToggleDone?: (id: string) => void;
  className?: string;
}

export function MedRow({ row, scheduledAt, status = 'todo', onToggleDone, className }: MedRowProps) {
  const med = row.payload;
  const time = formatHm(scheduledAt ?? row.at);
  const late = status === 'late';

  return (
    <div
      className={cn(
        'relative flex items-center gap-space-3 rounded-sm px-space-2 py-space-2',
        'transition-colors duration-fast ease-standard hover:bg-surface-warm',
        // 逾期左侧色条（原型 .is-late）
        late &&
          "before:absolute before:left-0 before:top-space-2 before:bottom-space-2 before:w-[3px] before:rounded-pill before:bg-danger before:content-['']",
        className,
      )}
    >
      <span className="num w-11 shrink-0 text-sm text-fg-2">{time}</span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-fg">{med.name}</span>
        <span className="mt-0.5 block truncate text-xs text-meta">
          {[med.dose + (med.unit ?? ''), MED_FREQUENCY_TEXT[med.frequency], med.route ? MED_ROUTE_TEXT[med.route] : null]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>

      <Status kind={status} className="shrink-0" />

      {onToggleDone ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={status === 'done' ? `撤销 ${med.name} 的服药记录` : `标记 ${med.name} 已服用`}
          onClick={() => onToggleDone(row.id)}
          className="shrink-0"
        >
          <Icon name={status === 'done' ? 'checkCircle' : 'circle'} size={18} />
        </Button>
      ) : null}
    </div>
  );
}
