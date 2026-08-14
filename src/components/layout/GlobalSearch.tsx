/**
 * GlobalSearch（原型 .top-search + .search-panel，FRONTEND-SPEC §4.4）。
 *
 * 隐私纪律：类型筛选走明文索引（零解密）；关键词只在 useLiveRecords 已解密的
 * 内存结果里模糊匹配，不落任何持久化索引；status !== 'unlocked' 立即清空结果。
 */
import { useMemo, useState } from 'react';
import { useLiveRecords } from '../../data/useLiveRecords';
import { useNavigate } from '../../data/useRoute';
import type { RecordPayload } from '../../domain/schemas';
import { useVaultStore } from '../../store/vault.store';
import {
  Chip,
  Chips,
  Icon,
  Input,
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '../ui';
import { RECORD_KIND_META, readRecordMeta, readRecordTitle, RecordRow } from '../cards/RecordRow';

type KindFilter = RecordPayload['kind'] | 'all';

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'outpatient', label: RECORD_KIND_META.outpatient.label },
  { value: 'inpatient', label: RECORD_KIND_META.inpatient.label },
  { value: 'lab', label: RECORD_KIND_META.lab.label },
  { value: 'imaging', label: RECORD_KIND_META.imaging.label },
  { value: 'prescription', label: RECORD_KIND_META.prescription.label },
];

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');

  const status = useVaultStore((s) => s.status);
  const memberId = useVaultStore((s) => s.currentMemberId);
  const navigate = useNavigate();
  const { data } = useLiveRecords<RecordPayload>('records', memberId);

  const results = useMemo(() => {
    if (status !== 'unlocked') return [];
    const kw = keyword.trim().toLowerCase();
    return data
      .filter((row) => (kind === 'all' ? true : row.payload.kind === kind))
      .filter((row) => {
        if (!kw) return true;
        const haystack = [readRecordTitle(row.payload), ...readRecordMeta(row.payload)]
          .join(' ')
          .toLowerCase();
        return haystack.includes(kw);
      })
      .slice(0, 12);
  }, [data, keyword, kind, status]);

  return (
    <div role="search" className="min-w-0 flex-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <div className="relative">
            <Icon
              name="search"
              size={16}
              className="pointer-events-none absolute left-space-3 top-1/2 -translate-y-1/2 text-meta"
            />
            <Input
              aria-label="搜索病历、检验报告与处方"
              placeholder="搜索标题 / 医院 / 医生"
              value={keyword}
              disabled={status !== 'unlocked'}
              onFocus={() => setOpen(true)}
              onChange={(event) => {
                setKeyword(event.target.value);
                setOpen(true);
              }}
              className="h-9 pl-space-8"
            />
          </div>
        </PopoverAnchor>

        <PopoverContent
          align="start"
          sideOffset={8}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="w-[min(680px,calc(100vw-2rem))] p-space-3"
        >
          <Chips label="记录类型筛选" className="mb-space-3">
            {KIND_FILTERS.map((item) => (
              <Chip
                key={item.value}
                selected={kind === item.value}
                onClick={() => setKind(item.value)}
              >
                {item.label}
              </Chip>
            ))}
          </Chips>

          <div aria-live="polite" className="max-h-[46vh] overflow-y-auto">
            {results.length === 0 ? (
              <p className="px-space-2 py-space-4 text-center text-xs text-meta">
                {keyword ? '没有匹配的记录' : '输入关键词开始搜索'}
              </p>
            ) : (
              <ul className="flex flex-col">
                {results.map((row) => (
                  <li key={row.id}>
                    <RecordRow
                      row={row}
                      onOpen={(id) => {
                        setOpen(false);
                        navigate('recordDetail', { params: { id } });
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="mt-space-2 border-t border-border-soft pt-space-2 text-xs text-meta">
            类型筛选基于明文索引（零解密）；关键词仅在解锁后的内存结果中匹配，锁屏即清空。
          </p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
