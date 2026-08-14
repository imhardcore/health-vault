/**
 * useVaultStore（STORAGE-DESIGN §6.1 / FRONTEND-SPEC §6.1）。
 *
 * 只做「状态编排」：解锁流程、成员订阅、锁定广播落到 UI 状态；
 * 加解密与存储全部由 domain 层完成，本文件不 import Dexie / Web Crypto。
 * status 权威五态：setup | locked | unlocking | unlocked | error（无全局 consent 态）。
 */
import { create } from 'zustand';
import type { Unsubscribe } from '../adapters/types';
import { VaultError, type VaultStatus } from '../domain/errors';
import {
  addMember as addMemberRepo,
  ensureSelfMember,
  grantConsent as grantConsentRepo,
  queryMembers,
  subscribeMembers,
  type AddMemberInput,
} from '../domain/repositories/members';
import type { MemberSummary } from '../domain/types';
import {
  hasVault,
  lockVault,
  onRemoteLock,
  resetPassword as resetPasswordDomain,
  setupVault,
  unlockVault,
  unlockWithRecoveryPhrase,
} from '../domain/vault';

const MEMBER_KEY = 'current-member-id';
/** 页面隐藏超过该时长自动锁定（STORAGE-DESIGN §1.5）。 */
export const AUTO_LOCK_MS = 5 * 60 * 1000;

/** 防暴力：连续错误尝试达到上限后锁定输入一段时间（客户端威慑，非服务端强约束）。 */
const MAX_UNLOCK_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

interface VaultState {
  status: VaultStatus;
  currentMemberId: string | null;
  members: MemberSummary[];
  error: VaultError | null;
  busy: boolean;
  /** 首次建库返回的一次性恢复短语，展示确认后必须调 clearRecoveryPhrase 清空。 */
  recoveryPhrase: string[] | null;
  /** 解锁失败累计次数（WRONG_PASSWORD / INVALID_RECOVERY_PHRASE）。 */
  failedAttempts: number;
  /** 锁定截止时间戳（ms）；为 null 表示未锁定。 */
  lockUntil: number | null;
  /** 用恢复短语解锁后，要求先重设主口令再进入应用。 */
  recoveryResetPending: boolean;

  init: () => Promise<void>;
  setup: (password: string, selfName?: string) => Promise<void>;
  clearRecoveryPhrase: () => void;
  unlock: (password: string) => Promise<void>;
  unlockByPhrase: (words: string[]) => Promise<void>;
  resetPassword: (password: string) => Promise<void>;
  dismissRecoveryReset: () => void;
  lock: () => Promise<void>;
  switchMember: (id: string) => void;
  refreshMembers: () => void;
  addMember: (input: AddMemberInput) => Promise<string>;
  grantConsent: (id: string) => Promise<void>;
  clearError: () => void;
  clearLockout: () => void;
}

/** 用恢复短语解锁后暂存，供 resetPassword 重包 DEK 使用（不落盘、不进 React 状态）。 */
let pendingRecoveryPhrase: string[] | null = null;

let membersUnsub: Unsubscribe | null = null;
let remoteLockUnsub: Unsubscribe | null = null;

function toVaultErrorState(err: unknown): VaultError {
  return err instanceof VaultError ? err : new VaultError('VAULT_CORRUPTED', String(err));
}

/** 解锁失败累计：达到上限则进入锁定窗口，期间禁止再次尝试（防暴力）。 */
function registerFailedAttempt(
  set: (partial: Partial<VaultState>) => void,
  get: () => VaultState,
): void {
  const next = get().failedAttempts + 1;
  const lockUntil = next >= MAX_UNLOCK_ATTEMPTS ? Date.now() + LOCKOUT_MS : get().lockUntil;
  set({ failedAttempts: next, lockUntil });
}

export const useVaultStore = create<VaultState>((set, get) => ({
  status: 'locked',
  currentMemberId: null,
  members: [],
  error: null,
  busy: false,
  recoveryPhrase: null,
  failedAttempts: 0,
  lockUntil: null,
  recoveryResetPending: false,

  async init() {
    if (!remoteLockUnsub) {
      // 其它标签页锁定 -> 本标签同步上锁并清空成员（W-12）
      remoteLockUnsub = onRemoteLock(() => {
        membersUnsub?.();
        membersUnsub = null;
        pendingRecoveryPhrase = null;
        set({
          status: 'locked',
          members: [],
          error: null,
          busy: false,
          recoveryPhrase: null,
          recoveryResetPending: false,
          failedAttempts: 0,
          lockUntil: null,
        });
      });
    }
    try {
      set({ status: (await hasVault()) ? 'locked' : 'setup', error: null });
    } catch (err) {
      set({ status: 'error', error: toVaultErrorState(err) });
    }
  },

  async setup(password, selfName = '本人') {
    set({ busy: true, error: null });
    try {
      const { recoveryPhrase } = await setupVault({ password });
      await ensureSelfMember(selfName);
      set({
        status: 'unlocked',
        busy: false,
        recoveryPhrase,
        failedAttempts: 0,
        lockUntil: null,
        recoveryResetPending: false,
      });
      get().refreshMembers();
    } catch (err) {
      set({ status: 'error', busy: false, error: toVaultErrorState(err) });
    }
  },

  clearRecoveryPhrase() {
    set({ recoveryPhrase: null });
  },

  async unlock(password) {
    set({ status: 'unlocking', busy: true, error: null });
    try {
      await unlockVault(password);
      set({ status: 'unlocked', busy: false, failedAttempts: 0, lockUntil: null });
      get().refreshMembers();
    } catch (err) {
      const ve = toVaultErrorState(err);
      if (ve.code === 'WRONG_PASSWORD') registerFailedAttempt(set, get);
      set({ status: 'error', busy: false, error: ve });
    }
  },

  async unlockByPhrase(words) {
    set({ status: 'unlocking', busy: true, error: null });
    try {
      await unlockWithRecoveryPhrase(words);
      // 用恢复短语解锁后强制重设主口令，旧口令立即失效
      pendingRecoveryPhrase = words;
      set({
        status: 'unlocked',
        busy: false,
        failedAttempts: 0,
        lockUntil: null,
        recoveryResetPending: true,
      });
      get().refreshMembers();
    } catch (err) {
      const ve = toVaultErrorState(err);
      if (ve.code === 'INVALID_RECOVERY_PHRASE') registerFailedAttempt(set, get);
      set({ status: 'error', busy: false, error: ve });
    }
  },

  async resetPassword(password) {
    set({ busy: true, error: null });
    try {
      await resetPasswordDomain(password, pendingRecoveryPhrase ?? undefined);
      pendingRecoveryPhrase = null;
      set({ busy: false, recoveryResetPending: false, failedAttempts: 0, lockUntil: null });
    } catch (err) {
      set({ busy: false, error: toVaultErrorState(err) });
    }
  },

  async lock() {
    membersUnsub?.();
    membersUnsub = null;
    pendingRecoveryPhrase = null;
    await lockVault();
    set({
      status: 'locked',
      members: [],
      error: null,
      busy: false,
      recoveryPhrase: null,
      recoveryResetPending: false,
      failedAttempts: 0,
      lockUntil: null,
    });
  },

  switchMember(id) {
    set({ currentMemberId: id });
    try {
      localStorage.setItem(MEMBER_KEY, id);
    } catch {
      // 隐私模式下 localStorage 可能不可写：仅影响记忆上次成员，不影响功能
    }
  },

  refreshMembers() {
    membersUnsub?.();
    const applyMembers = (members: MemberSummary[]) => {
      const stored = (() => {
        try {
          return localStorage.getItem(MEMBER_KEY);
        } catch {
          return null;
        }
      })();
      const current = get().currentMemberId ?? stored;
      const valid = members.some((m) => m.id === current) ? current : (members[0]?.id ?? null);
      set({ members, currentMemberId: valid });
    };

    // 先取一次快照（liveQuery 首帧前避免空列表闪烁），再挂订阅
    void queryMembers().then(applyMembers).catch(() => undefined);
    membersUnsub = subscribeMembers(applyMembers);
  },

  async addMember(input) {
    set({ busy: true, error: null });
    try {
      const id = await addMemberRepo(input);
      set({ busy: false });
      return id;
    } catch (err) {
      set({ busy: false, error: toVaultErrorState(err) });
      throw err;
    }
  },

  async grantConsent(id) {
    try {
      await grantConsentRepo(id);
    } catch (err) {
      set({ error: toVaultErrorState(err) });
      throw err;
    }
  },

  clearError() {
    set({ error: null, status: get().status === 'error' ? 'locked' : get().status });
  },

  clearLockout() {
    set({ failedAttempts: 0, lockUntil: null });
  },

  dismissRecoveryReset() {
    pendingRecoveryPhrase = null;
    set({ recoveryResetPending: false });
  },
}));

/** 注册「隐藏超时自动锁定」，返回清理函数（在 AppShell 挂载时调用）。 */
export function registerAutoLock(timeoutMs: number = AUTO_LOCK_MS): Unsubscribe {
  if (typeof document === 'undefined') return () => undefined;
  let timer: number | null = null;

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      timer = window.setTimeout(() => {
        if (useVaultStore.getState().status === 'unlocked') void useVaultStore.getState().lock();
      }, timeoutMs);
    } else if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    if (timer !== null) window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
