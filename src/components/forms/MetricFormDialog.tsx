/**
 * 记录指标读数（metrics 域）。血压走双值（systolic/diastolic），
 * 与 MetricInput 的 refine 校验一致：kind === 'bp' 时两值必填。
 */
import { useState, type FormEvent } from 'react';
import { addRecord } from '../../domain/repositories/records';
import type { MetricKindValue } from '../../domain/schemas';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  pushToast,
} from '../ui';
import { METRIC_META } from '../cards/MetricCard';
import { fromLocalInput, reportWriteError, toLocalInput } from './helpers';

const METRIC_KINDS = Object.keys(METRIC_META) as MetricKindValue[];

export interface MetricFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string | null;
  defaultKind?: MetricKindValue;
}

export function MetricFormDialog({
  open,
  onOpenChange,
  memberId,
  defaultKind = 'bp',
}: MetricFormDialogProps) {
  const [kind, setKind] = useState<MetricKindValue>(defaultKind);
  const [value, setValue] = useState('');
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [measuredAt, setMeasuredAt] = useState(() => toLocalInput(Date.now()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = METRIC_META[kind];
  const isBp = kind === 'bp';

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!memberId) return;

    const sys = Number(systolic);
    const dia = Number(diastolic);
    const single = Number(value);

    if (isBp && (!Number.isFinite(sys) || !Number.isFinite(dia) || !systolic || !diastolic)) {
      setError('请填写收缩压与舒张压');
      return;
    }
    if (!isBp && (!value || !Number.isFinite(single))) {
      setError('请填写有效的数值');
      return;
    }

    setBusy(true);
    try {
      await addRecord('metrics', {
        memberId,
        kind,
        measuredAt: fromLocalInput(measuredAt),
        value: isBp ? sys : single,
        systolic: isBp ? sys : undefined,
        diastolic: isBp ? dia : undefined,
        unit: meta.unit || undefined,
      });
      pushToast({ variant: 'success', title: '读数已记录' });
      setValue('');
      setSystolic('');
      setDiastolic('');
      setError(null);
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
          <DialogTitle>记录指标</DialogTitle>
          <DialogDescription>读数用于生成趋势图，超出正常区间会标红提示。</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-3">
          <Field label="指标类型" htmlFor="metric-kind" required>
            <Select value={kind} onValueChange={(next) => setKind(next as MetricKindValue)}>
              <SelectTrigger id="metric-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METRIC_KINDS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {METRIC_META[item].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {isBp ? (
            <div className="grid grid-cols-2 gap-space-3">
              <Field label="收缩压 (mmHg)" htmlFor="metric-sys" required error={error ?? undefined}>
                <Input
                  id="metric-sys"
                  inputMode="numeric"
                  value={systolic}
                  aria-invalid={error ? true : undefined}
                  onChange={(event) => {
                    setSystolic(event.target.value);
                    setError(null);
                  }}
                />
              </Field>
              <Field label="舒张压 (mmHg)" htmlFor="metric-dia" required>
                <Input
                  id="metric-dia"
                  inputMode="numeric"
                  value={diastolic}
                  onChange={(event) => {
                    setDiastolic(event.target.value);
                    setError(null);
                  }}
                />
              </Field>
            </div>
          ) : (
            <Field
              label={`读数${meta.unit ? ` (${meta.unit})` : ''}`}
              htmlFor="metric-value"
              required
              error={error ?? undefined}
            >
              <Input
                id="metric-value"
                inputMode="decimal"
                value={value}
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setValue(event.target.value);
                  setError(null);
                }}
              />
            </Field>
          )}

          <Field label="测量时间" htmlFor="metric-at" required>
            <Input
              id="metric-at"
              type="datetime-local"
              value={measuredAt}
              onChange={(event) => setMeasuredAt(event.target.value)}
            />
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
