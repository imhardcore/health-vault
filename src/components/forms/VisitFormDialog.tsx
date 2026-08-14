/**
 * 新增就诊安排（visits 域，独立于 records，不并入病历列表）。
 */
import { useState, type FormEvent } from 'react';
import { addRecord } from '../../domain/repositories/records';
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
  Switch,
  Textarea,
  pushToast,
} from '../ui';
import { fromLocalInput, reportWriteError, toLocalInput } from './helpers';

export interface VisitFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string | null;
}

export function VisitFormDialog({ open, onOpenChange, memberId }: VisitFormDialogProps) {
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => toLocalInput(Date.now() + 86_400_000));
  const [location, setLocation] = useState('');
  const [doctor, setDoctor] = useState('');
  const [note, setNote] = useState('');
  const [reminder, setReminder] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!memberId) return;
    if (!title.trim()) {
      setError('请填写就诊事项');
      return;
    }

    setBusy(true);
    try {
      await addRecord('visits', {
        memberId,
        scheduledAt: fromLocalInput(scheduledAt),
        state: 'pending',
        title: title.trim(),
        location: location.trim() || undefined,
        doctor: doctor.trim() || undefined,
        note: note.trim() || undefined,
        reminder: { enabled: reminder, leadMin: 60 },
      });
      pushToast({ variant: 'success', title: '已加入就诊安排' });
      setTitle('');
      setLocation('');
      setDoctor('');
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
          <DialogTitle>新增就诊安排</DialogTitle>
          <DialogDescription>提醒仅在本机触发，不产生任何服务端调用。</DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-3">
          <Field label="就诊事项" htmlFor="visit-title" required error={error ?? undefined}>
            <Input
              id="visit-title"
              value={title}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          </Field>

          <Field label="预约时间" htmlFor="visit-at" required>
            <Input
              id="visit-at"
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-space-3">
            <Field label="就诊地点" htmlFor="visit-loc">
              <Input id="visit-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
            </Field>
            <Field label="医生" htmlFor="visit-doc">
              <Input id="visit-doc" value={doctor} onChange={(e) => setDoctor(e.target.value)} />
            </Field>
          </div>

          <Field label="备注" htmlFor="visit-note">
            <Textarea id="visit-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>

          <div className="flex items-center justify-between rounded-sm border border-border px-space-3 py-space-2">
            <span className="text-sm text-fg-2">提前 1 小时提醒</span>
            <Switch checked={reminder} onCheckedChange={setReminder} aria-label="开启就诊提醒" />
          </div>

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
