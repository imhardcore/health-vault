/**
 * ExtractResultCard（PHOTO-CAPTURE-SPEC §3.1 / §4）。
 * 展示 { entity, fields } 可编辑表单，按 entity 渲染对应字段；确认时调用
 * addRecord(domain, buildRecordInput(entity, edited, memberId)) 写库（同 memberId），
 * record 类回填 attachmentIds。写失败经 reportWriteError 提示。
 */
import { useEffect, useState } from 'react';
import {
  Badge,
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
  type IconName,
} from '../ui';
import { pushToast } from '../ui';
import { reportWriteError } from '../forms/helpers';
import { addRecord } from '../../domain/repositories/records';
import { buildRecordInput, type CaptureEntity } from '../../domain/capture-mapping';
import { useCaptureStore } from '../../store/capture.store';
import { useVaultStore } from '../../store/vault.store';
import { toLocalInput } from '../forms/helpers';

type Fields = Record<string, unknown>;

const ENTITY_LABEL: Record<CaptureEntity, string> = {
  medication: '用药',
  metric: '指标',
  record: '病历',
};

const FREQUENCY_OPTS: { value: string; label: string }[] = [
  { value: 'qd', label: '每日一次 (qd)' },
  { value: 'bid', label: '每日两次 (bid)' },
  { value: 'tid', label: '每日三次 (tid)' },
  { value: 'qn', label: '每晚一次 (qn)' },
  { value: 'weekly', label: '每周 (weekly)' },
  { value: 'asneeded', label: '按需 (asneeded)' },
  { value: 'other', label: '其他 (other)' },
];

const ROUTE_OPTS: { value: string; label: string }[] = [
  { value: 'oral', label: '口服 (oral)' },
  { value: 'iv', label: '静脉注射 (iv)' },
  { value: 'im', label: '肌肉注射 (im)' },
  { value: 'sc', label: '皮下 (sc)' },
  { value: 'topical', label: '外用 (topical)' },
  { value: 'other', label: '其他 (other)' },
];

const METRIC_KIND_OPTS: { value: string; label: string }[] = [
  { value: 'bp', label: '血压 (bp)' },
  { value: 'glucose', label: '血糖 (glucose)' },
  { value: 'weight', label: '体重 (weight)' },
  { value: 'hr', label: '心率 (hr)' },
  { value: 'spo2', label: '血氧 (spo2)' },
  { value: 'temp', label: '体温 (temp)' },
  { value: 'other', label: '其他 (other)' },
];

const RECORD_SUBKIND_OPTS: { value: string; label: string }[] = [
  { value: 'outpatient', label: '门诊 (outpatient)' },
  { value: 'inpatient', label: '住院 (inpatient)' },
  { value: 'imaging', label: '影像 (imaging)' },
  { value: 'prescription', label: '处方 (prescription)' },
  { value: 'lab', label: '检验 (lab)' },
];

function toLocal(v: unknown): string {
  if (typeof v === 'number' && v > 0) return toLocalInput(v);
  if (typeof v === 'string' && v) {
    const t = Date.parse(v);
    if (Number.isFinite(t) && t > 0) return toLocalInput(t);
  }
  return toLocalInput(Date.now());
}

function str(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v;
  if (v == null) return fallback;
  return String(v);
}

/** 结果将归档到的分类标签（徽标用）。record 类按 subKind 细分，其余按 entity。 */
const ARCHIVE_LABEL: Record<string, string> = {
  medication: '用药',
  metric: '指标',
  outpatient: '病例',
  inpatient: '病例',
  imaging: '病例',
  prescription: '处方',
  lab: '检查报告',
};

const ARCHIVE_ICON: Record<string, IconName> = {
  medication: 'pill',
  metric: 'activity',
  outpatient: 'fileText',
  inpatient: 'fileText',
  imaging: 'fileText',
  prescription: 'clipboardList',
  lab: 'flaskConical',
};

function archiveBadge(entity: CaptureEntity, subKind: string): { label: string; icon: IconName } {
  const key = entity === 'record' ? subKind : entity;
  return { label: ARCHIVE_LABEL[key] ?? '记录', icon: ARCHIVE_ICON[key] ?? 'fileText' };
}

interface ExtractResultCardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string;
}

export function ExtractResultCard({
  open,
  onOpenChange,
  memberId,
}: ExtractResultCardProps) {
  const result = useCaptureStore((s) => s.result);
  const attachmentId = useCaptureStore((s) => s.attachmentId);
  const [edited, setEdited] = useState<Fields>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (result) setEdited({ ...result.fields });
  }, [result]);

  function setField(key: string, value: unknown): void {
    setEdited((prev) => ({ ...prev, [key]: value }));
  }

  async function handleConfirm(): Promise<void> {
    if (!result) return;
    const id = memberId || useVaultStore.getState().currentMemberId || '';
    if (!id) {
      pushToast({ variant: 'danger', title: '无法写入', description: '当前会话缺少成员标识' });
      return;
    }
    const entity = result.entity;
    const { domain, input } = buildRecordInput(entity, edited, id);
    // record 类写库时回填原始凭证附件
    if (domain === 'records' && attachmentId) {
      (input as Fields).attachmentIds = [attachmentId];
    }

    setSubmitting(true);
    try {
      await addRecord(domain, input);
      pushToast({
        variant: 'success',
        title: '已写入档案',
        description: `${ENTITY_LABEL[entity]}记录已保存`,
      });
      onOpenChange(false);
      useCaptureStore.getState().consume();
    } catch (err) {
      reportWriteError(err);
    } finally {
      setSubmitting(false);
    }
  }

  function handleCancel(): void {
    onOpenChange(false);
    useCaptureStore.getState().consume();
  }

  if (!result) return null;

  const entity = result.entity;
  const subKind = str(edited.subKind ?? edited.category, 'outpatient');
  // 随 subKind 实时变化（用户在下方「记录类型」选择时会触发重渲染）
  const { label: archiveLabel, icon: archiveIcon } = archiveBadge(entity, subKind);

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? onOpenChange(true) : handleCancel())}>
      <DialogContent side="center">
        <DialogHeader>
          <DialogTitle>
            <span className="inline-flex items-center gap-space-2">
              <Icon name={entity === 'medication' ? 'pill' : entity === 'metric' ? 'activity' : 'fileText'} size={18} />
              AI 识别结果 · {ENTITY_LABEL[entity]}
            </span>
          </DialogTitle>
          <DialogDescription>
            请核对并修正以下字段，确认后写入档案。置信度 {Math.round((result.confidence ?? 0) * 100)}%。
          </DialogDescription>
        </DialogHeader>

        <div className="mb-space-4">
          <Badge variant="accent" icon={archiveIcon}>
            将归档至：{archiveLabel}
          </Badge>
        </div>

        <div className="flex flex-col gap-space-4">
          {/* 用药 */}
          {entity === 'medication' && (
            <>
              <Field label="药品名称" htmlFor="cap-name" required>
                <Input id="cap-name" value={str(edited.name)} onChange={(e) => setField('name', e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-space-3">
                <Field label="剂量" htmlFor="cap-dose" required>
                  <Input id="cap-dose" value={str(edited.dose ?? edited.dosage)} onChange={(e) => setField('dose', e.target.value)} />
                </Field>
                <Field label="单位" htmlFor="cap-unit">
                  <Input id="cap-unit" value={str(edited.unit)} onChange={(e) => setField('unit', e.target.value)} placeholder="如 mg" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-space-3">
                <Field label="频次" htmlFor="cap-freq">
                  <Select value={str(edited.frequency)} onValueChange={(v) => setField('frequency', v)}>
                    <SelectTrigger id="cap-freq">
                      <SelectValue placeholder="选择频次" />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_OPTS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="给药途径" htmlFor="cap-route">
                  <Select value={str(edited.route)} onValueChange={(v) => setField('route', v)}>
                    <SelectTrigger id="cap-route">
                      <SelectValue placeholder="选择途径" />
                    </SelectTrigger>
                    <SelectContent>
                      {ROUTE_OPTS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-space-3">
                <Field label="开始时间" htmlFor="cap-start">
                  <Input id="cap-start" type="datetime-local" value={toLocal(edited.startAt ?? edited.startDate)} onChange={(e) => setField('startAt', e.target.value)} />
                </Field>
                <Field label="结束时间" htmlFor="cap-end">
                  <Input id="cap-end" type="datetime-local" value={toLocal(edited.endAt ?? edited.endDate)} onChange={(e) => setField('endAt', e.target.value)} />
                </Field>
              </div>
              <Field label="备注" htmlFor="cap-note">
                <Textarea id="cap-note" value={str(edited.note ?? edited.notes)} onChange={(e) => setField('note', e.target.value)} />
              </Field>
            </>
          )}

          {/* 指标 */}
          {entity === 'metric' && (
            <>
              <Field label="指标类型" htmlFor="cap-mkind">
                <Select value={str(edited.kind ?? edited.name)} onValueChange={(v) => setField('kind', v)}>
                  <SelectTrigger id="cap-mkind">
                    <SelectValue placeholder="选择类型" />
                  </SelectTrigger>
                  <SelectContent>
                    {METRIC_KIND_OPTS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="测量时间" htmlFor="cap-mat">
                <Input id="cap-mat" type="datetime-local" value={toLocal(edited.measuredAt ?? edited.date)} onChange={(e) => setField('measuredAt', e.target.value)} />
              </Field>
              {subKind === 'bp' || str(edited.kind) === 'bp' ? (
                <div className="grid grid-cols-2 gap-space-3">
                  <Field label="收缩压" htmlFor="cap-sys">
                    <Input id="cap-sys" type="number" value={str(edited.systolic)} onChange={(e) => setField('systolic', e.target.value)} />
                  </Field>
                  <Field label="舒张压" htmlFor="cap-dia">
                    <Input id="cap-dia" type="number" value={str(edited.diastolic)} onChange={(e) => setField('diastolic', e.target.value)} />
                  </Field>
                </div>
              ) : (
                <Field label="数值" htmlFor="cap-val">
                  <Input id="cap-val" type="number" step="any" value={str(edited.value)} onChange={(e) => setField('value', e.target.value)} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-space-3">
                <Field label="单位" htmlFor="cap-munit">
                  <Input id="cap-munit" value={str(edited.unit)} onChange={(e) => setField('unit', e.target.value)} placeholder="如 mmHg" />
                </Field>
                <Field label="参考范围" htmlFor="cap-ref">
                  <Input id="cap-ref" value={str(edited.refRange)} onChange={(e) => setField('refRange', e.target.value)} />
                </Field>
              </div>
            </>
          )}

          {/* 病历 */}
          {entity === 'record' && (
            <>
              <Field label="记录类型" htmlFor="cap-sub">
                <Select value={subKind} onValueChange={(v) => setField('subKind', v)}>
                  <SelectTrigger id="cap-sub">
                    <SelectValue placeholder="选择类型" />
                  </SelectTrigger>
                  <SelectContent>
                    {RECORD_SUBKIND_OPTS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="标题" htmlFor="cap-title" required>
                <Input id="cap-title" value={str(edited.title)} onChange={(e) => setField('title', e.target.value)} />
              </Field>
              <Field label="发生时间" htmlFor="cap-occ">
                <Input id="cap-occ" type="datetime-local" value={toLocal(edited.occurredAt ?? edited.date)} onChange={(e) => setField('occurredAt', e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-space-3">
                <Field label="医院" htmlFor="cap-hosp">
                  <Input id="cap-hosp" value={str(edited.hospital)} onChange={(e) => setField('hospital', e.target.value)} />
                </Field>
                <Field label="医生" htmlFor="cap-doc">
                  <Input id="cap-doc" value={str(edited.doctor)} onChange={(e) => setField('doctor', e.target.value)} />
                </Field>
              </div>

              {subKind === 'lab' && (
                <div className="grid grid-cols-2 gap-space-3">
                  <Field label="检验项目" htmlFor="cap-test">
                    <Input id="cap-test" value={str(edited.testName)} onChange={(e) => setField('testName', e.target.value)} />
                  </Field>
                  <Field label="结果" htmlFor="cap-res">
                    <Input id="cap-res" value={str(edited.result)} onChange={(e) => setField('result', e.target.value)} />
                  </Field>
                </div>
              )}

              {subKind === 'prescription' && (
                <div className="grid grid-cols-2 gap-space-3">
                  <Field label="药品名称" htmlFor="cap-dn">
                    <Input id="cap-dn" value={str(edited.drugName)} onChange={(e) => setField('drugName', e.target.value)} />
                  </Field>
                  <Field label="规格" htmlFor="cap-spec">
                    <Input id="cap-spec" value={str(edited.spec)} onChange={(e) => setField('spec', e.target.value)} />
                  </Field>
                </div>
              )}

              {subKind === 'outpatient' || subKind === 'inpatient' || subKind === 'imaging' ? (
                <Field label="科室" htmlFor="cap-dept">
                  <Input id="cap-dept" value={str(edited.dept)} onChange={(e) => setField('dept', e.target.value)} />
                </Field>
              ) : null}

              <Field label="诊断 / 摘要" htmlFor="cap-sum">
                <Textarea id="cap-sum" value={str(edited.diagnosis ?? edited.summary ?? edited.note)} onChange={(e) => setField('note', e.target.value)} />
              </Field>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={handleCancel} disabled={submitting}>
            取消
          </Button>
          <Button variant="primary" onClick={() => void handleConfirm()} loading={submitting}>
            确认写入
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
