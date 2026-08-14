/**
 * LockGate（FRONTEND-SPEC §4.6）——覆盖全站的解锁模态，显隐完全由 useVaultStore.status 驱动。
 *
 * 分态：setup（创建主口令 + 一次性展示恢复短语）/ locked（口令或恢复短语解锁）/
 * unlocking（PBKDF2 派生中，禁用输入）/ error（VaultError 码 -> field-error）/
 * recoveryReset（用恢复短语解锁后强制重设主口令）。
 * 本文件不 import 任何 crypto / Dexie，只消费 store 状态与错误码。
 */
import { useEffect, useState, type FormEvent } from 'react';
import { VAULT_ERROR_TEXT } from '../../domain/errors';
import { useVaultStore } from '../../store/vault.store';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  Icon,
  Input,
  Notice,
  Textarea,
} from '../ui';

const MIN_PASSWORD_LEN = 8;

export function LockGate() {
  const status = useVaultStore((s) => s.status);
  const error = useVaultStore((s) => s.error);
  const busy = useVaultStore((s) => s.busy);
  const recoveryPhrase = useVaultStore((s) => s.recoveryPhrase);
  const failedAttempts = useVaultStore((s) => s.failedAttempts);
  const lockUntil = useVaultStore((s) => s.lockUntil);
  const recoveryResetPending = useVaultStore((s) => s.recoveryResetPending);
  const setup = useVaultStore((s) => s.setup);
  const unlock = useVaultStore((s) => s.unlock);
  const unlockByPhrase = useVaultStore((s) => s.unlockByPhrase);
  const clearError = useVaultStore((s) => s.clearError);
  const clearRecoveryPhrase = useVaultStore((s) => s.clearRecoveryPhrase);
  const clearLockout = useVaultStore((s) => s.clearLockout);
  const dismissRecoveryReset = useVaultStore((s) => s.dismissRecoveryReset);

  const [isSetup, setIsSetup] = useState(status === 'setup');
  const [mode, setMode] = useState<'password' | 'phrase'>('password');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [selfName, setSelfName] = useState('我');
  const [phrase, setPhrase] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // 锁定倒计时：lockUntil 存在时每秒刷新，到期自动解除
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!lockUntil) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowTick(t);
      if (t >= lockUntil) {
        window.clearInterval(id);
        clearLockout();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [lockUntil, clearLockout]);
  const lockRemainingMs = lockUntil && lockUntil > nowTick ? lockUntil - nowTick : 0;
  const lockedOut = lockRemainingMs > 0;

  // status 在错误态不携带「原本是建库还是解锁」，这里记住最近一次确定态
  useEffect(() => {
    if (status === 'setup') setIsSetup(true);
    else if (status === 'locked' || status === 'unlocked') setIsSetup(false);
  }, [status]);

  // 解锁成功后清空敏感输入，避免残留在内存/DOM
  useEffect(() => {
    if (status === 'unlocked' && !recoveryResetPending) {
      setPassword('');
      setConfirm('');
      setPhrase('');
      setLocalError(null);
    }
  }, [status, recoveryResetPending]);

  const revealing = recoveryPhrase !== null;
  const open = status !== 'unlocked' || revealing || recoveryResetPending;
  const disabled = busy || status === 'unlocking' || lockedOut;
  const errorText = error ? VAULT_ERROR_TEXT[error.code] : null;

  function resetError(): void {
    setLocalError(null);
    if (status === 'error') clearError();
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (lockedOut) return;
    resetError();

    if (isSetup) {
      if (password.length < MIN_PASSWORD_LEN) {
        setLocalError(`主口令至少 ${String(MIN_PASSWORD_LEN)} 位`);
        return;
      }
      if (password !== confirm) {
        setLocalError('两次输入的主口令不一致');
        return;
      }
      await setup(password, selfName.trim() || '我');
      return;
    }

    if (mode === 'phrase') {
      const words = phrase.trim().split(/\s+/u).filter(Boolean);
      if (words.length !== 12 && words.length !== 24) {
        setLocalError('恢复短语应为 12 或 24 个单词');
        return;
      }
      await unlockByPhrase(words);
      return;
    }

    if (!password) {
      setLocalError('请输入主口令');
      return;
    }
    await unlock(password);
  }

  return (
    <Dialog open={open}>
      <DialogContent
        hideClose
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
        className="max-w-[26rem]"
      >
        {recoveryResetPending ? (
          <RecoveryReset
            onSkip={() => {
              dismissRecoveryReset();
              setPassword('');
              setPhrase('');
            }}
          />
        ) : revealing ? (
          <RecoveryReveal
            words={recoveryPhrase}
            copied={copied}
            onCopy={() => {
              void navigator.clipboard?.writeText(recoveryPhrase.join(' ')).then(() => {
                setCopied(true);
              });
            }}
            onDone={() => {
              setCopied(false);
              clearRecoveryPhrase();
            }}
          />
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-space-4">
            <div className="flex flex-col items-center gap-space-2 text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-pill bg-accent-soft text-accent-active dark:text-accent">
                <Icon name={isSetup ? 'shieldCheck' : 'lock'} size={22} />
              </span>
              <DialogTitle>{isSetup ? '创建你的健康保险库' : '解锁健康保险库'}</DialogTitle>
              <DialogDescription>
                {isSetup
                  ? '主口令用于派生本地加密密钥，不上传、不可找回，请务必牢记。'
                  : status === 'unlocking'
                    ? '正在派生密钥（PBKDF2 600,000 次迭代），请稍候…'
                    : '所有病历均以 AES-GCM 加密存储在本机。'}
              </DialogDescription>
            </div>

            {isSetup ? (
              <>
                <Field label="本人称呼" htmlFor="lock-self">
                  <Input
                    id="lock-self"
                    value={selfName}
                    disabled={disabled}
                    onChange={(event) => setSelfName(event.target.value)}
                  />
                </Field>
                <Field label="主口令" htmlFor="lock-pwd" required help="至少 8 位，建议含大小写与数字">
                  <Input
                    id="lock-pwd"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    disabled={disabled}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      resetError();
                    }}
                  />
                </Field>
                <Field label="确认主口令" htmlFor="lock-pwd2" required error={localError ?? undefined}>
                  <Input
                    id="lock-pwd2"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={localError ? true : undefined}
                    value={confirm}
                    disabled={disabled}
                    onChange={(event) => {
                      setConfirm(event.target.value);
                      resetError();
                    }}
                  />
                </Field>
              </>
            ) : mode === 'phrase' ? (
              <Field
                label="恢复短语"
                htmlFor="lock-phrase"
                required
                help="12 或 24 个单词，用空格分隔"
                error={localError ?? errorText ?? undefined}
              >
                <Textarea
                  id="lock-phrase"
                  rows={3}
                  autoComplete="off"
                  aria-invalid={(localError ?? errorText) ? true : undefined}
                  value={phrase}
                  disabled={disabled}
                  onChange={(event) => {
                    setPhrase(event.target.value);
                    resetError();
                  }}
                />
              </Field>
            ) : (
              <Field label="主口令" htmlFor="lock-pwd" required error={localError ?? errorText ?? undefined}>
                <Input
                  id="lock-pwd"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  aria-invalid={(localError ?? errorText) ? true : undefined}
                  value={password}
                  disabled={disabled}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    resetError();
                  }}
                />
              </Field>
            )}

            {lockedOut ? (
              <Notice tone="warn" icon="alertTriangle">
                尝试次数过多，请 {Math.ceil(lockRemainingMs / 1000)} 秒后再试。
              </Notice>
            ) : failedAttempts > 0 && !error ? (
              <Notice tone="warn" icon="alertTriangle">
                主口令不正确，还可尝试 {Math.max(0, 5 - failedAttempts)} 次后将暂时锁定。
              </Notice>
            ) : null}

            {isSetup ? (
              <Notice tone="warn" icon="keyRound">
                建库后会一次性展示恢复短语，它是忘记主口令时唯一的找回方式。
              </Notice>
            ) : null}

            {/* loading 只表示「正在派生密钥」，锁定倒计时期间仅禁用、不转圈（否则误导为处理中） */}
            <Button
              type="submit"
              variant="primary"
              block
              loading={busy || status === 'unlocking'}
              disabled={disabled}
            >
              {isSetup ? '创建保险库' : '解锁'}
            </Button>

            {!isSetup ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setMode(mode === 'password' ? 'phrase' : 'password');
                  resetError();
                }}
              >
                {mode === 'password' ? '忘记主口令？用恢复短语解锁' : '返回用主口令解锁'}
              </Button>
            ) : null}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** 一次性恢复短语展示：抄写确认后从内存清除。 */
function RecoveryReveal({
  words,
  copied,
  onCopy,
  onDone,
}: {
  words: string[];
  copied: boolean;
  onCopy: () => void;
  onDone: () => void;
}) {
  const [checked, setChecked] = useState(false);

  return (
    <div className="flex flex-col gap-space-4">
      <div className="flex flex-col items-center gap-space-2 text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-pill bg-warn-soft text-warn">
          <Icon name="keyRound" size={22} />
        </span>
        <DialogTitle>抄写你的恢复短语</DialogTitle>
        <DialogDescription>
          共 {words.length} 个单词，按顺序抄写并离线保存。此页关闭后不再展示。
        </DialogDescription>
      </div>

      <ol className="grid grid-cols-3 gap-space-2 rounded-sm border border-border bg-surface-warm p-space-3">
        {words.map((word, index) => (
          <li key={word + String(index)} className="num text-xs text-fg-2">
            <span className="mr-1 text-meta">{index + 1}.</span>
            {word}
          </li>
        ))}
      </ol>

      <div className="flex items-center gap-space-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCopy}>
          <Icon name={copied ? 'check' : 'download'} size={16} />
          {copied ? '已复制' : '复制到剪贴板'}
        </Button>
      </div>

      <label className="flex items-start gap-space-2 text-xs text-muted">
        <Checkbox
          checked={checked}
          onCheckedChange={(value) => setChecked(value === true)}
          aria-label="确认已抄写恢复短语"
          className="mt-0.5"
        />
        我已离线抄写并妥善保存，明白丢失后无法恢复数据。
      </label>

      <Button type="button" variant="primary" block disabled={!checked} onClick={onDone}>
        我已保存，进入应用
      </Button>
    </div>
  );
}

/** 用恢复短语解锁成功后强制重设主口令：旧主口令立即失效。 */
function RecoveryReset({ onSkip }: { onSkip: () => void }) {
  const resetPassword = useVaultStore((s) => s.resetPassword);
  const error = useVaultStore((s) => s.error);
  const busy = useVaultStore((s) => s.busy);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const errorText = error ? VAULT_ERROR_TEXT[error.code] : null;

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LEN) {
      setLocalError(`主口令至少 ${String(MIN_PASSWORD_LEN)} 位`);
      return;
    }
    if (password !== confirm) {
      setLocalError('两次输入的主口令不一致');
      return;
    }
    setLocalError(null);
    await resetPassword(password);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-space-4">
      <div className="flex flex-col items-center gap-space-2 text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-pill bg-accent-soft text-accent-active dark:text-accent">
          <Icon name="keyRound" size={22} />
        </span>
        <DialogTitle>设置新的主口令</DialogTitle>
        <DialogDescription>
          你已用恢复短语解锁。为安全起见，请设置一个新主口令取代旧口令；之后只能用新口令解锁。
        </DialogDescription>
      </div>

      <Field label="新主口令" htmlFor="reset-pwd" required error={localError ?? errorText ?? undefined}>
        <Input
          id="reset-pwd"
          type="password"
          autoComplete="new-password"
          autoFocus
          aria-invalid={(localError ?? errorText) ? true : undefined}
          value={password}
          disabled={busy}
          onChange={(event) => {
            setPassword(event.target.value);
            setLocalError(null);
          }}
        />
      </Field>

      <Field label="确认新主口令" htmlFor="reset-pwd2" required>
        <Input
          id="reset-pwd2"
          type="password"
          autoComplete="new-password"
          value={confirm}
          disabled={busy}
          onChange={(event) => {
            setConfirm(event.target.value);
            setLocalError(null);
          }}
        />
      </Field>

      <Button type="submit" variant="primary" block loading={busy} disabled={busy}>
        重设并进入
      </Button>

      <Button type="button" variant="link" size="sm" disabled={busy} onClick={onSkip}>
        暂不修改，直接进入
      </Button>
    </form>
  );
}
