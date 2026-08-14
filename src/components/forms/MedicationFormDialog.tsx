/**
 * 新增用药计划（medications 域）。频次/给药途径取 Zod 枚举，避免与 schema 漂移。
 */
import { useState, type FormEvent } from 'react';
import { addRecord } from '../../domain/repositories/records';
import type { MedicationPayload } from '../../domain/schemas';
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
  Textarea,
  pushToast,
} from '../ui';
import { MED_FREQUENCY_TEXT, MED_ROUTE_TEXT } from '../cards/MedRow';
import { fromLocalInput, reportWriteError, toLocalInput } from './helpers';

type Frequency = MedicationPayload['frequency'];
type Route = NonNullable<MedicationPayload['route']>;

export interface MedicationFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string | null;
}

export function MedicationFormDialog({ open, onOpenChange, memberId }: MedicationFormDialogProps) {
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [unit, setUnit] = useState('mg');
  const [frequency, setFrequency] = useState<Frequency>('bid');
  const [route, setRoute] = useState<Route>('oral');
  const [startAt, setStartAt] = useState(() => toLocalInput(Date.now()));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!memberId) return;
    if (!name.trim()) {
      setError('请填写药品名称');
      return;
    }
    if (!dose.trim()) {
      setError('请填写单次剂量');
      return;
    }

    setBusy(true);
    try {
      await addRecord('medications', {
        memberId,
        status: 'active',
        startAt: fromLocalInput(startAt),
        name: name.trim(),
        dose: dose.trim(),
        unit: unit.trim() || undefined,
        frequency,
        route,
        note: note.trim() || undefined,
      });
      pushToast({ variant: 'success', title: '已加入用药计划' });
      setName('');
      setDose('');
      setNote('');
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
          <DialogTitle>新增用药</DialogTitle>
          <DialogDescription>用药方案与备注同样加密存储，仅本机可解密。</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-3">
          <Field label="药品名称" htmlFor="med-name" required error={error ?? undefined}>
            <Input
              id="med-name"
              value={name}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
          </Field>

          <div className="grid grid-cols-2 gap-space-3">
            <Field label="单次剂量" htmlFor="med-dose" required>
              <Input id="med-dose" value={dose} onChange={(e) => setDose(e.target.value)} />
            </Field>
            <Field label="单位" htmlFor="med-unit">
              <Input id="med-unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-space-3">
            <Field label="服用频次" htmlFor="med-freq" required>
              <Select value={frequency} onValueChange={(value) => setFrequency(value as Frequency)}>
                <SelectTrigger id="med-freq">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MED_FREQUENCY_TEXT).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="给药途径" htmlFor="med-route">
              <Select value={route} onValueChange={(value) => setRoute(value as Route)}>
                <SelectTrigger id="med-route">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MED_ROUTE_TEXT).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field label="开始时间" htmlFor="med-start" required>
            <Input
              id="med-start"
              type="datetime-local"
              value={startAt}
              onChange={(event) => setStartAt(event.target.value)}
            />
          </Field>

          <Field label="备注" htmlFor="med-note">
            <Textarea id="med-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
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
