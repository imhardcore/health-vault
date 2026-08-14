/**
 * 新增病历/报告/处方（records 域）。
 * 提交链路：表单 -> addRecord('records', …) -> Zod.parse -> AES-GCM 加密 -> Dexie 落库
 * -> liveQuery 触发 useLiveRecords 重查。组件不碰 crypto/Dexie。
 */
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { addAttachment } from '../../domain/repositories/attachments';
import { addRecord, updateRecord } from '../../domain/repositories/records';
import type { RecordPayload } from '../../domain/schemas';
import { formatBytes } from '../../lib/format';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Icon,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  pushToast,
} from '../ui';
import { RECORD_KIND_META } from '../cards/RecordRow';
import { fromLocalInput, reportWriteError, toLocalInput } from './helpers';

type Kind = RecordPayload['kind'];

const KINDS: Kind[] = ['outpatient', 'inpatient', 'imaging', 'lab', 'prescription'];

export interface RecordFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string | null;
  defaultKind?: Kind;
}

export function RecordFormDialog({
  open,
  onOpenChange,
  memberId,
  defaultKind = 'outpatient',
}: RecordFormDialogProps) {
  const [kind, setKind] = useState<Kind>(defaultKind);
  const [occurredAt, setOccurredAt] = useState(() => toLocalInput(Date.now()));
  const [title, setTitle] = useState('');
  const [result, setResult] = useState('');
  const [unit, setUnit] = useState('');
  const [refRange, setRefRange] = useState('');
  const [hospital, setHospital] = useState('');
  const [doctor, setDoctor] = useState('');
  const [usage, setUsage] = useState('');
  const [note, setNote] = useState('');
  const [staged, setStaged] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset(): void {
    setTitle('');
    setResult('');
    setUnit('');
    setRefRange('');
    setHospital('');
    setDoctor('');
    setUsage('');
    setNote('');
    setStaged([]);
    setError(null);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!memberId) return;
    if (!title.trim()) {
      setError(kind === 'lab' ? '请填写检验项目名称' : kind === 'prescription' ? '请填写药品名称' : '请填写标题');
      return;
    }

    const at = fromLocalInput(occurredAt);
    const base = { memberId, occurredAt: at, note: note.trim() || undefined };
    const payload =
      kind === 'lab'
        ? {
            ...base,
            kind,
            testName: title.trim(),
            result: result.trim() || '—',
            unit: unit.trim() || undefined,
            refRange: refRange.trim() || undefined,
            labName: hospital.trim() || undefined,
          }
        : kind === 'prescription'
          ? {
              ...base,
              kind,
              drugName: title.trim(),
              spec: unit.trim() || undefined,
              usage: usage.trim() || undefined,
              doctor: doctor.trim() || undefined,
              hospital: hospital.trim() || undefined,
            }
          : {
              ...base,
              kind,
              title: title.trim(),
              hospital: hospital.trim() || undefined,
              doctor: doctor.trim() || undefined,
            };

    setBusy(true);
    try {
      const newId = await addRecord('records', payload);
      // 创建后把暂存附件加密写入 OPFS，并把 id 回写 record.attachmentIds（STORAGE-DESIGN §3）
      const attachmentIds: string[] = [];
      for (const file of staged) {
        try {
          const buffer = await file.arrayBuffer();
          const meta = await addAttachment({
            memberId,
            recordId: newId,
            filename: file.name,
            mime: file.type || 'application/octet-stream',
            plaintext: new Uint8Array(buffer),
          });
          attachmentIds.push(meta.id);
        } catch (attachErr) {
          pushToast({
            variant: 'danger',
            title: '附件写入失败',
            description: attachErr instanceof Error ? attachErr.message : String(attachErr),
          });
        }
      }
      if (attachmentIds.length > 0) {
        await updateRecord('records', newId, { attachmentIds });
      }
      pushToast({ variant: 'success', title: '已保存', description: '记录已加密写入本机' });
      reset();
      onOpenChange(false);
    } catch (err) {
      reportWriteError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent side="bottom" className="sm:rounded-lg">
        <DialogHeader>
          <DialogTitle>新增记录</DialogTitle>
          <DialogDescription>内容将以 AES-GCM 加密后写入本机，不上传云端。</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-3">
          <Field label="记录类型" htmlFor="rec-kind" required>
            <Select value={kind} onValueChange={(value) => setKind(value as Kind)}>
              <SelectTrigger id="rec-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {RECORD_KIND_META[item].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field
            label={kind === 'lab' ? '检验项目' : kind === 'prescription' ? '药品名称' : '标题'}
            htmlFor="rec-title"
            required
            error={error ?? undefined}
          >
            <Input
              id="rec-title"
              value={title}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          </Field>

          <Field label="发生时间" htmlFor="rec-at" required>
            <Input
              id="rec-at"
              type="datetime-local"
              value={occurredAt}
              onChange={(event) => setOccurredAt(event.target.value)}
            />
          </Field>

          {kind === 'lab' ? (
            <div className="grid grid-cols-2 gap-space-3">
              <Field label="结果值" htmlFor="rec-result">
                <Input id="rec-result" value={result} onChange={(e) => setResult(e.target.value)} />
              </Field>
              <Field label="单位" htmlFor="rec-unit">
                <Input id="rec-unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
              </Field>
              <Field label="参考范围" htmlFor="rec-ref">
                <Input id="rec-ref" value={refRange} onChange={(e) => setRefRange(e.target.value)} />
              </Field>
              <Field label="检验机构" htmlFor="rec-lab">
                <Input id="rec-lab" value={hospital} onChange={(e) => setHospital(e.target.value)} />
              </Field>
            </div>
          ) : kind === 'prescription' ? (
            <div className="grid grid-cols-2 gap-space-3">
              <Field label="规格" htmlFor="rec-spec">
                <Input id="rec-spec" value={unit} onChange={(e) => setUnit(e.target.value)} />
              </Field>
              <Field label="用法用量" htmlFor="rec-usage">
                <Input id="rec-usage" value={usage} onChange={(e) => setUsage(e.target.value)} />
              </Field>
              <Field label="开方医院" htmlFor="rec-hos">
                <Input id="rec-hos" value={hospital} onChange={(e) => setHospital(e.target.value)} />
              </Field>
              <Field label="医生" htmlFor="rec-doc">
                <Input id="rec-doc" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-space-3">
              <Field label="医院" htmlFor="rec-hos">
                <Input id="rec-hos" value={hospital} onChange={(e) => setHospital(e.target.value)} />
              </Field>
              <Field label="医生" htmlFor="rec-doc">
                <Input id="rec-doc" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
              </Field>
            </div>
          )}

          <Field label="备注" htmlFor="rec-note">
            <Textarea id="rec-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>

          <Field label="附件" htmlFor="rec-files" help="图片、PDF、检查报告等，创建后将以 AES-GCM 加密写入本机">
            <input
              ref={fileRef}
              id="rec-files"
              type="file"
              multiple
              className="sr-only"
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                if (event.target.files) {
                  setStaged((prev) => [...prev, ...Array.from(event.target.files ?? [])]);
                }
                event.target.value = '';
              }}
              aria-hidden
            />
            <div className="flex flex-col gap-space-2">
              <div className="flex items-center gap-space-2">
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Icon name="paperclip" size={16} />
                  选择附件
                </Button>
                {staged.length > 0 ? (
                  <span className="num text-xs text-meta">已选 {staged.length} 个文件</span>
                ) : null}
              </div>
              {staged.length > 0 ? (
                <ul className="flex flex-col gap-space-1">
                  {staged.map((file, index) => (
                    <li
                      key={`${file.name}-${String(index)}`}
                      className="flex items-center gap-space-2 rounded-sm border border-border-soft bg-surface-warm px-space-3 py-space-2 text-sm"
                    >
                      <span className="truncate text-fg-2">{file.name}</span>
                      <span className="num shrink-0 text-xs text-meta">{formatBytes(file.size)}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={busy}
                        aria-label={`移除 ${file.name}`}
                        onClick={() => setStaged((prev) => prev.filter((_, i) => i !== index))}
                      >
                        <Icon name="x" size={16} />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Field>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" loading={busy} disabled={busy || !memberId}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
