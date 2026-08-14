/**
 * AttachmentManager（Module 3：OPFS 加密附件）。
 *
 * 上传：file input / 拖拽 -> addAttachment（内部 sha256 -> AES-GCM 加密 -> 写 OPFS 密文）
 *   -> 写 attachments 元数据 -> 把 id 回写 record.payload.attachmentIds（updateRecord 重加密）。
 * 列表/预览/下载：listAttachments 取元数据；readAttachment 解密出明文 -> Blob（图片走预览，其余下载）。
 * 删除：deleteAttachment(hard) 删 OPFS + 元数据，并解除 record 引用（updateRecord 移除该 id）。
 *
 * 附件随 Vault DEK 加密落 OPFS（STORAGE-DESIGN §3），仅文件名/类型/大小/sha256 等元数据明文索引。
 * 组件不碰 crypto / Dexie，全部经 domain repository。
 */
import { useCallback, useEffect, useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import {
  addAttachment,
  deleteAttachment,
  listAttachments,
  readAttachment,
} from '../../domain/repositories/attachments';
import type { AttachmentMeta } from '../../domain/types';
import { updateRecord } from '../../domain/repositories/records';
import { formatBytes } from '../../lib/format';
import { pushToast } from '../ui';
import { Button, Dialog, DialogContent, DialogTitle, Icon, SkeletonList } from '../ui';

interface PreviewState {
  url: string;
  meta: AttachmentMeta;
}

const IMAGE_MIME = /^image\//u;

export interface AttachmentManagerProps {
  recordId: string;
  memberId: string;
}

export function AttachmentManager({ recordId, memberId }: AttachmentManagerProps) {
  const [items, setItems] = useState<AttachmentMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listAttachments(memberId, recordId);
      setItems(list);
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '附件读取失败',
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [memberId, recordId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function syncAttachmentIds(next: AttachmentMeta[]): Promise<void> {
    await updateRecord('records', recordId, { attachmentIds: next.map((m) => m.id) });
  }

  async function ingest(files: FileList | File[]): Promise<void> {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading(true);
    try {
      const metas: AttachmentMeta[] = [];
      for (const file of list) {
        const buffer = await file.arrayBuffer();
        const plaintext = new Uint8Array(buffer);
        const meta = await addAttachment({
          memberId,
          recordId,
          filename: file.name,
          mime: file.type || 'application/octet-stream',
          plaintext,
        });
        metas.push(meta);
      }
      const next = [...items, ...metas];
      setItems(next);
      await syncAttachmentIds(next);
      pushToast({ variant: 'success', title: `已上传 ${metas.length} 个附件` });
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '附件上传失败',
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploading(false);
    }
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>): void {
    if (event.target.files) void ingest(event.target.files);
    event.target.value = '';
  }

  function onDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer.files) void ingest(event.dataTransfer.files);
  }

  async function handleDownload(meta: AttachmentMeta): Promise<void> {
    try {
      const { plaintext } = await readAttachment(meta.id);
      const blob = new Blob([new Uint8Array(plaintext)], {
        type: meta.mime || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = meta.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '下载失败',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function handlePreview(meta: AttachmentMeta): Promise<void> {
    if (!IMAGE_MIME.test(meta.mime)) {
      await handleDownload(meta);
      return;
    }
    try {
      const { plaintext } = await readAttachment(meta.id);
      const blob = new Blob([new Uint8Array(plaintext)], { type: meta.mime });
      setPreview({ url: URL.createObjectURL(blob), meta });
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '预览失败',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function handleRemove(meta: AttachmentMeta): Promise<void> {
    try {
      await deleteAttachment(meta.id, true);
      const next = items.filter((m) => m.id !== meta.id);
      setItems(next);
      await syncAttachmentIds(next);
      pushToast({ variant: 'success', title: '已删除附件' });
    } catch (err) {
      pushToast({
        variant: 'danger',
        title: '删除失败',
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }

  function closePreview(): void {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  return (
    <section className="rounded-md border border-border bg-surface">
      <div className="flex items-center justify-between gap-space-2 border-b border-border-soft px-space-4 py-space-3">
        <h2 className="flex items-center gap-space-2 text-sm font-medium">
          <Icon name="paperclip" size={16} className="text-meta" />
          附件
          {items.length > 0 ? (
            <span className="num text-xs text-meta">（{items.length}）</span>
          ) : null}
        </h2>
        <Button
          variant="soft"
          size="sm"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          <Icon name="upload" size={16} />
          添加附件
        </Button>
      </div>

      <input
        ref={fileRef}
        type="file"
        multiple
        className="sr-only"
        onChange={onInputChange}
        aria-hidden
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={[
          'm-space-3 rounded-sm border border-dashed transition-colors duration-fast ease-standard',
          dragOver ? 'border-accent bg-accent-soft/50' : 'border-border',
          uploading ? 'opacity-60' : '',
        ].join(' ')}
      >
        <p className="flex items-center justify-center gap-space-2 px-space-3 py-space-4 text-xs text-meta">
          <Icon name="upload" size={14} />
          点击「添加附件」或拖拽文件到此处（图片、PDF、检查报告等）
        </p>
      </div>

      <div className="px-space-3 pb-space-3">
        {loading ? (
          <SkeletonList rows={2} />
        ) : items.length === 0 ? (
          <p className="px-space-1 py-space-2 text-xs text-meta">还没有附件。</p>
        ) : (
          <ul className="flex flex-col gap-space-2">
            {items.map((meta) => (
              <li
                key={meta.id}
                className="flex items-center gap-space-3 rounded-sm border border-border-soft bg-surface-warm px-space-3 py-space-2"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface text-muted">
                  <Icon name="fileText" size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{meta.filename}</p>
                  <p className="num text-xs text-meta">
                    {formatBytes(meta.size)}
                    {IMAGE_MIME.test(meta.mime) ? ' · 图片' : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-space-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`预览 ${meta.filename}`}
                    onClick={() => void handlePreview(meta)}
                  >
                    <Icon name="eye" size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`下载 ${meta.filename}`}
                    onClick={() => void handleDownload(meta)}
                  >
                    <Icon name="download" size={16} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`删除 ${meta.filename}`}
                    onClick={() => void handleRemove(meta)}
                  >
                    <Icon name="trash2" size={16} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={preview !== null} onOpenChange={(open) => !open && closePreview()}>
        <DialogContent side="center" className="max-w-[min(560px,calc(100vw-32px))]">
          <DialogTitle className="pr-space-8">{preview?.meta.filename}</DialogTitle>
          {preview ? (
            <div className="mt-space-3 flex flex-col items-center gap-space-3">
              {/* eslint-disable-next-line jsx-a11y/img-redundant-alt */}
              <img
                src={preview.url}
                alt={preview.meta.filename}
                className="max-h-[70vh] w-auto rounded-sm border border-border"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleDownload(preview.meta)}
              >
                <Icon name="download" size={16} />
                下载原文件
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
