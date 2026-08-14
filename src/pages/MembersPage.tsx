/**
 * MembersPage（/members）——家庭成员管理。
 * 关键合规点 AC-17：为非本人成员记录数据前必须完成知情同意（members.consent_at）。
 * 未授权成员在此页显式提示并提供「补授权」，而不是做成全局锁屏态。
 */
import { useState, type FormEvent } from 'react';
import { reportWriteError } from '../components/forms/helpers';
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Icon,
  Input,
  Notice,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  pushToast,
} from '../components/ui';
import type { RelationshipValue } from '../domain/schemas';
import { useVaultStore } from '../store/vault.store';

const RELATIONS: { value: RelationshipValue; label: string }[] = [
  { value: 'parent', label: '父母' },
  { value: 'child', label: '子女' },
  { value: 'spouse', label: '配偶' },
  { value: 'other', label: '其他' },
];

const RELATION_TEXT: Record<RelationshipValue, string> = {
  self: '本人',
  parent: '父母',
  child: '子女',
  spouse: '配偶',
  other: '其他',
};

export default function MembersPage() {
  const members = useVaultStore((s) => s.members);
  const currentMemberId = useVaultStore((s) => s.currentMemberId);
  const switchMember = useVaultStore((s) => s.switchMember);
  const addMember = useVaultStore((s) => s.addMember);
  const grantConsent = useVaultStore((s) => s.grantConsent);
  const busy = useVaultStore((s) => s.busy);

  const [open, setOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState<RelationshipValue>('parent');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!displayName.trim()) {
      setError('请填写成员称呼');
      return;
    }
    try {
      const id = await addMember({
        displayName: displayName.trim(),
        relationship,
        consentAt: consent ? Date.now() : null,
      });
      pushToast({ variant: 'success', title: '已添加成员' });
      switchMember(id);
      setDisplayName('');
      setConsent(false);
      setError(null);
      setOpen(false);
    } catch (err) {
      reportWriteError(err);
    }
  }

  async function handleGrant(id: string): Promise<void> {
    try {
      await grantConsent(id);
      pushToast({ variant: 'success', title: '已记录知情同意' });
    } catch (err) {
      reportWriteError(err);
    }
  }

  return (
    <div className="flex flex-col gap-space-4">
      <header className="flex flex-wrap items-center gap-space-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-medium text-fg">家庭成员</h1>
          <p className="text-sm text-muted">每位成员的数据相互隔离，切换后各页面只显示该成员记录</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Icon name="userPlus" size={16} />
          添加成员
        </Button>
      </header>

      <Notice tone="info" icon="shieldCheck">
        为他人记录健康数据前需取得本人知情同意；未授权成员的写入会被系统拒绝（AC-17）。
      </Notice>

      {members.length === 0 ? (
        <EmptyState
          icon="users"
          title="还没有成员档案"
          description="解锁后会自动创建「本人」档案，也可在此添加家人。"
        />
      ) : (
        <ul className="grid grid-cols-1 gap-space-3 md:grid-cols-2">
          {members.map((member) => {
            const active = member.id === currentMemberId;
            const needConsent = member.relationship !== 'self' && member.consentAt === null;
            return (
              <li
                key={member.id}
                className={[
                  'flex items-center gap-space-3 rounded-md border bg-surface p-space-4',
                  'transition-colors duration-fast ease-standard',
                  active ? 'border-accent' : 'border-border hover:border-accent/50',
                ].join(' ')}
              >
                <Avatar name={member.displayName} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-space-2">
                    <span className="truncate text-sm font-medium text-fg">{member.displayName}</span>
                    <Badge variant="outline">{RELATION_TEXT[member.relationship]}</Badge>
                    {active ? <Badge variant="accent">当前</Badge> : null}
                  </div>
                  <p className="mt-1 text-xs text-meta">
                    {member.relationship === 'self'
                      ? '本人档案，默认已授权'
                      : needConsent
                        ? '尚未完成知情同意，暂不可写入记录'
                        : '已完成知情同意'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-space-2">
                  {needConsent ? (
                    <Button variant="soft" size="sm" onClick={() => void handleGrant(member.id)}>
                      <Icon name="shieldCheck" size={16} />
                      补授权
                    </Button>
                  ) : null}
                  {active ? null : (
                    <Button variant="secondary" size="sm" onClick={() => switchMember(member.id)}>
                      切换
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent side="bottom" className="sm:rounded-lg">
          <DialogHeader>
            <DialogTitle>添加家庭成员</DialogTitle>
            <DialogDescription>成员称呼与关系保存在明文索引列，其余资料加密存储。</DialogDescription>
          </DialogHeader>

          <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-3">
            <Field label="成员称呼" htmlFor="member-name" required error={error ?? undefined}>
              <Input
                id="member-name"
                value={displayName}
                aria-invalid={error ? true : undefined}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setError(null);
                }}
              />
            </Field>

            <Field label="与本人关系" htmlFor="member-rel" required>
              <Select
                value={relationship}
                onValueChange={(value) => setRelationship(value as RelationshipValue)}
              >
                <SelectTrigger id="member-rel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RELATIONS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <label className="flex items-start gap-space-2 rounded-sm border border-border p-space-3 text-xs text-muted">
              <Checkbox
                checked={consent}
                onCheckedChange={(value) => setConsent(value === true)}
                aria-label="确认已取得该成员知情同意"
                className="mt-0.5"
              />
              我已取得该成员（或其监护人）的知情同意，可代为记录健康数据。
            </label>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" loading={busy} disabled={busy}>
                添加
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
