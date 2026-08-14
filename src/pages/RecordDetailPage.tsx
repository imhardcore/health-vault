/**
 * RecordDetailPage（/records/:id）——单条病历详情。
 * 取数走 getRecord('records', id)（domain repository），解锁态变化时重取；
 * 删除走软删 deleteRecord，liveQuery 会自动刷新列表页。
 */
import { useCallback, useEffect, useState } from 'react';
import { reportWriteError } from '../components/forms/helpers';
import { RECORD_KIND_META, readRecordMeta, readRecordTitle } from '../components/cards/RecordRow';
import { CaptureDialog } from '../components/capture/CaptureDialog';
import { ExtractResultCard } from '../components/capture/ExtractResultCard';
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  Skeleton,
  pushToast,
} from '../components/ui';
import { AttachmentManager } from '../components/records/AttachmentManager';
import { useBack, useCurrentRoute } from '../data/useRoute';
import { deleteAttachmentsOfRecord } from '../domain/repositories/attachments';
import { deleteRecord, getRecord } from '../domain/repositories/records';
import type { RecordPayload } from '../domain/schemas';
import type { DecryptedRow } from '../domain/types';
import { formatDateTime } from '../lib/format';
import { useCaptureStore } from '../store/capture.store';
import { useVaultStore } from '../store/vault.store';

export default function RecordDetailPage() {
  const route = useCurrentRoute();
  const back = useBack();
  const status = useVaultStore((s) => s.status);
  const id = route.params.id ?? '';

  const [row, setRow] = useState<DecryptedRow<RecordPayload> | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  // 拍照录入弹窗与识别结果确认弹窗的协同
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

  const load = useCallback(async () => {
    if (!id || status !== 'unlocked') return;
    setLoading(true);
    try {
      const found = await getRecord('records', id);
      setRow((found as DecryptedRow<RecordPayload> | undefined) ?? null);
      setMissing(!found);
    } catch (err) {
      reportWriteError(err);
      setMissing(true);
    } finally {
      setLoading(false);
    }
  }, [id, status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(): Promise<void> {
    try {
      await deleteRecord('records', id);
      // 级联清理关联附件：OPFS 密文 + attachments 元数据（STORAGE-DESIGN §3.3），
      // 失败不阻断删除（记录已软删，孤儿文件由清理任务兜底）。
      await deleteAttachmentsOfRecord(id, true).catch(() => undefined);
      pushToast({ variant: 'success', title: '已删除', description: '记录及关联附件已清理' });
      back();
    } catch (err) {
      reportWriteError(err);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-space-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (missing || !row) {
    return (
      <EmptyState
        tone="danger"
        icon="alertTriangle"
        title="记录不存在或已删除"
        action={
          <Button variant="secondary" size="sm" onClick={back}>
            返回列表
          </Button>
        }
      />
    );
  }

  const meta = RECORD_KIND_META[row.payload.kind];
  const details = readRecordMeta(row.payload);

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex items-center gap-space-3">
        <Button variant="ghost" size="icon-sm" aria-label="返回" onClick={back}>
          <Icon name="chevronLeft" size={18} />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-medium text-fg">{readRecordTitle(row.payload)}</h1>
          <p className="num text-sm text-muted">{formatDateTime(row.at)}</p>
        </div>
        <Button
          variant="soft"
          size="sm"
          onClick={() => {
            useCaptureStore.getState().start(id, row.memberId);
            setCaptureOpen(true);
          }}
        >
          <Icon name="camera" size={16} />
          手机拍照
        </Button>
        <Badge variant="outline" icon={meta.icon}>
          {meta.label}
        </Badge>
      </header>

      <section className="rounded-md border border-border bg-surface">
        <h2 className="border-b border-border-soft px-space-4 py-space-3 text-sm font-medium">
          记录详情
        </h2>
        <dl className="divide-y divide-border-soft">
          {details.length === 0 ? (
            <p className="px-space-4 py-space-3 text-sm text-meta">该记录没有填写附加信息。</p>
          ) : (
            details.map((item, index) => (
              <div key={`${item}-${String(index)}`} className="px-space-4 py-space-3 text-sm text-fg-2">
                {item}
              </div>
            ))
          )}
          {row.payload.note ? (
            <div className="px-space-4 py-space-3">
              <dt className="text-xs text-meta">备注</dt>
              <dd className="mt-1 whitespace-pre-wrap text-sm text-fg-2">{row.payload.note}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <AttachmentManager recordId={id} memberId={row.memberId} />

      <div className="flex justify-end">
        <Button variant="danger" size="sm" onClick={() => void handleDelete()}>
          <Icon name="trash2" size={16} />
          删除记录
        </Button>
      </div>

      <CaptureDialog
        open={captureOpen}
        onOpenChange={setCaptureOpen}
        recordId={id}
        memberId={row.memberId}
        defaultTab="qr"
      />
      <ExtractResultCard
        open={resultOpen}
        onOpenChange={setResultOpen}
        memberId={row.memberId}
      />
    </div>
  );
}
