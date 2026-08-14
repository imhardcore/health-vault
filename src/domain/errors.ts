/**
 * Vault 状态与错误（STORAGE-DESIGN §5.1，跨端稳定契约）。
 *
 * 映射纪律（PLATFORM-ADAPTER-SPEC §2.6）：adapter 抛 StorageError/CryptoError，
 * domain 层在此统一翻译成 VaultError，UI/Store 只认 VaultErrorCode。
 */
import { CryptoError, StorageError } from '../adapters/types';

export type VaultStatus = 'setup' | 'locked' | 'unlocking' | 'unlocked' | 'error';

export type VaultErrorCode =
  | 'WRONG_PASSWORD'
  | 'VAULT_NOT_FOUND'
  | 'VAULT_CORRUPTED'
  | 'INVALID_RECOVERY_PHRASE'
  | 'ALREADY_UNLOCKED'
  | 'LOCKED'
  | 'DECRYPT_FAILED'
  | 'CONSENT_REQUIRED';

export class VaultError extends Error {
  code: VaultErrorCode;
  constructor(code: VaultErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'VaultError';
    this.code = code;
  }
}

/** 面向用户的中文文案（FRONTEND-SPEC §6.3 的 UI 映射）。 */
export const VAULT_ERROR_TEXT: Record<VaultErrorCode, string> = {
  WRONG_PASSWORD: '主口令不正确，请重试',
  VAULT_NOT_FOUND: '尚未创建保险库，请先设置主口令',
  VAULT_CORRUPTED: '保险库数据损坏，请用恢复短语找回',
  INVALID_RECOVERY_PHRASE: '恢复短语不正确，请检查词序与拼写',
  ALREADY_UNLOCKED: '保险库已解锁',
  LOCKED: '保险库已锁定，请先解锁',
  DECRYPT_FAILED: '数据解密失败，请重新解锁后再试',
  CONSENT_REQUIRED: '该成员尚未完成知情同意，请先补授权',
};

/**
 * adapter 异常 -> VaultError。
 * @param context 解锁流程传 'unlock'（解密失败即口令错误），其余传 'data'。
 */
export function toVaultError(err: unknown, context: 'unlock' | 'recovery' | 'data'): VaultError {
  if (err instanceof VaultError) return err;

  if (err instanceof CryptoError) {
    if (err.code === 'DECRYPT_FAILED') {
      if (context === 'unlock') return new VaultError('WRONG_PASSWORD');
      if (context === 'recovery') return new VaultError('INVALID_RECOVERY_PHRASE');
      return new VaultError('DECRYPT_FAILED', err.message);
    }
    if (err.code === 'INVALID_MNEMONIC') return new VaultError('INVALID_RECOVERY_PHRASE');
    return new VaultError('VAULT_CORRUPTED', err.message);
  }

  if (err instanceof StorageError) {
    if (err.code === 'NOT_FOUND') return new VaultError('VAULT_NOT_FOUND', err.message);
    return new VaultError('VAULT_CORRUPTED', err.message);
  }

  return new VaultError('VAULT_CORRUPTED', err instanceof Error ? err.message : String(err));
}
