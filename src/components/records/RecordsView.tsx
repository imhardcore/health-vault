/**
 * RecordsView——RecordsPage / ReportsPage / PrescriptionsPage 三个页面的共享视图。
 *
 * 三者同属 records 域（RecordDomain 四值之一），只是 payload.kind 过滤条件不同：
 * /reports = lab，/prescriptions = prescription，/records = 全部 + chip 手动筛选。
 * 路由层面 `/reports`、`/prescriptions` 已被 IRouter 归一到 RouteName='records'。
 */
import { useMemo, useState } from 'react';
import { useCurrentMemberId, useLiveRecords } from '../../data/useLiveRecords';
import { useNavigate } from '../../data/useRoute';
import type { RecordPayload } from '../../domain/schemas';
import {
  Button,
  EmptyState,
  Chip,
  Chips,
  Icon,
  Input,
  SkeletonList,
} from '../ui';
import { RECORD_KIND_META, readRecordMeta, readRecordTitle, RecordRow } from '../cards/RecordRow';
import { RecordFormDialog } from '../forms/RecordFormDialog';

type Kind = RecordPayload['kind'];
type KindFilter = Kind | 'all';

const FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'outpatient', label: '门诊' },
  { value: 'inpatient', label: '住院' },
  { value: 'lab', label: '检验' },
  { value: 'imaging', label: '影像' },
  { value: 'prescription', label: '处方' },
];

export interface RecordsViewProps {
  title: string;
  description: string;
  /** 固定类型时隐藏筛选 chips（报告页 / 处方页） */
  fixedKind?: Kind;
  /** 初始选中的筛选 chip（来自 /records?type=lab 这类查询参数） */
  initialKind?: KindFilter;
}

export function RecordsView({ title, description, fixedKind, initialKind = 'all' }: RecordsViewProps) {
  const memberId = useCurrentMemberId();
  const navigate = useNavigate();
  const { data, loading, error } = useLiveRecords<RecordPayload>('records', memberId);

  const [keyword, setKeyword] = useState('');
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [creating, setCreating] = useState(false);

  const rows = useMemo(() => {
    const active: KindFilter = fixedKind ?? kind;
    const kw = keyword.trim().toLowerCase();
    return data
      .filter((row) => (active === 'all' ? true : row.payload.kind === active))
      .filter((row) => {
        if (!kw) return true;
        return [readRecordTitle(row.payload), ...readRecordMeta(row.payload)]
          .join(' ')
          .toLowerCase()
          .includes(kw);
      });
  }, [data, fixedKind, kind, keyword]);

  const counts = useMemo(() => {
    const map = new Map<KindFilter, number>([['all', data.length]]);
    for (const row of data) {
      map.set(row.payload.kind, (map.get(row.payload.kind) ?? 0) + 1);
    }
    return map;
  }, [data]);

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex flex-wrap items-center gap-space-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium text-fg">{title}</h1>
          <p className="text-sm text-muted">{description}</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
          <Icon name="plus" size={16} />
          新增记录
        </Button>
      </header>

      <div className="flex flex-col gap-space-3 rounded-md border border-border bg-surface p-space-3">
        <div className="relative">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-space-3 top-1/2 -translate-y-1/2 text-meta"
          />
          <Input
            aria-label="在当前列表中搜索"
            placeholder="搜索标题 / 医院 / 医生"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            className="h-10 pl-space-8"
          />
        </div>

        {fixedKind ? null : (
          <Chips label="记录类型筛选">
            {FILTERS.map((item) => (
              <Chip
                key={item.value}
                selected={kind === item.value}
                count={counts.get(item.value) ?? 0}
                onClick={() => setKind(item.value)}
              >
                {item.label}
              </Chip>
            ))}
          </Chips>
        )}
      </div>

      <section className="rounded-md border border-border bg-surface p-space-2">
        {loading ? (
          <SkeletonList rows={5} className="p-space-2" />
        ) : error ? (
          <EmptyState
            tone="danger"
            icon="alertTriangle"
            title="记录读取失败"
            description="解密当前成员的数据时出错，请重新解锁后再试。"
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={fixedKind ? RECORD_KIND_META[fixedKind].icon : 'clipboardList'}
            title={keyword ? '没有匹配的记录' : '还没有记录'}
            description={
              keyword ? '换个关键词试试，或清空搜索框。' : '点击右上角「新增记录」录入第一条病历。'
            }
            action={
              keyword ? null : (
                <Button variant="soft" size="sm" onClick={() => setCreating(true)} disabled={!memberId}>
                  <Icon name="filePlus" size={16} />
                  新增记录
                </Button>
              )
            }
          />
        ) : (
          <ul className="flex flex-col">
            {rows.map((row) => (
              <li key={row.id}>
                <RecordRow
                  row={row}
                  onOpen={(id) => navigate('recordDetail', { params: { id } })}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <RecordFormDialog
        open={creating}
        onOpenChange={setCreating}
        memberId={memberId}
        defaultKind={fixedKind ?? 'outpatient'}
      />
    </div>
  );
}
