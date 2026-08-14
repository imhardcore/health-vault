/**
 * Vault 信封逻辑（STORAGE-DESIGN §1、§5.2）——跨端复用，零平台 API。
 *
 * 主口令 --PBKDF2--> KEK_pwd --AES-GCM--> [DEK 密文 A]
 * 恢复短语 --BIP39/HKDF--> KEK_rec --AES-GCM--> [DEK 密文 B]
 * DEK 仅驻内存（importKey extractable:false），锁定即丢引用；口令/短语任何时候都不落盘。
 * 所有密码学调用经 ICryptoProvider，所有读写经 IStorageAdapter。
 */
import { getCrypto, getStorage } from '../adapters';
import type { AeadResult, StoredRow } from '../adapters/types';
import { VaultError, toVaultError } from './errors';

export const VAULT_ID = 'local';
export const VAULT_SCHEMA_VERSION = 1;
/** OWASP 现行推荐值；实测过慢时下调，落库后按行内值解锁（STORAGE-DESIGN §1.2）。 */
export const KDF_ITERATIONS_BASELINE = 600_000;
export const KDF_ITERATIONS_FLOOR = 300_000;
const RECOVERY_INFO = 'health-vault/recovery-kek';
const RECOVERY_CHECK_PLAINTEXT = 'health-vault/recovery-check/v1';
const LOCK_CHANNEL = 'health-vault';

const utf8 = new TextEncoder();
const utf8Decode = new TextDecoder();

export interface VaultRow extends StoredRow {
  id: string;
  version: number;
  kdf_iterations: number;
  salt_pwd: Uint8Array;
  iv_pwd: Uint8Array;
  wrapped_dek_pwd: Uint8Array;
  salt_rec: Uint8Array;
  iv_rec: Uint8Array;
  wrapped_dek_rec: Uint8Array;
  recovery_check_iv: Uint8Array;
  recovery_check: Uint8Array;
  mnemonic_iv: Uint8Array;
  mnemonic_ct: Uint8Array;
  created_at: number;
}

/** 内存态 DEK：唯一副本，绝不写入任何持久化位置。 */
let dek: CryptoKey | null = null;

let channel: BroadcastChannel | null = null;
const lockListeners = new Set<() => void>();

function ensureChannel(): BroadcastChannel | null {
  if (channel) return channel;
  if (typeof BroadcastChannel === 'undefined') return null;
  channel = new BroadcastChannel(LOCK_CHANNEL);
  channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
    if (event.data?.type !== 'lock') return;
    dek = null;
    for (const listener of lockListeners) listener();
  };
  return channel;
}

/** 订阅「其它标签页触发的锁定」（STORAGE-DESIGN §6.2 W-12）。 */
export function onRemoteLock(cb: () => void): () => void {
  ensureChannel();
  lockListeners.add(cb);
  return () => {
    lockListeners.delete(cb);
  };
}

export function isUnlocked(): boolean {
  return dek !== null;
}

/** 供 repositories 使用；未解锁抛 LOCKED。 */
export function requireDek(): CryptoKey {
  if (!dek) throw new VaultError('LOCKED');
  return dek;
}

/** AAD = utf8(id) || utf8(member_id)，绑定不可变上下文（STORAGE-DESIGN §2.4）。 */
export function buildAad(id: string, memberIdValue: string): Uint8Array {
  const a = utf8.encode(id);
  const b = utf8.encode(memberIdValue);
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export async function encryptPayload(
  payload: unknown,
  aad: Uint8Array,
): Promise<AeadResult> {
  return getCrypto().aeadEncrypt(requireDek(), utf8.encode(JSON.stringify(payload)), aad);
}

export async function decryptPayload<T = unknown>(
  iv: Uint8Array,
  ciphertext: Uint8Array,
  aad: Uint8Array,
): Promise<T> {
  const bytes = await getCrypto().aeadDecrypt(requireDek(), iv, ciphertext, aad);
  return JSON.parse(utf8Decode.decode(bytes)) as T;
}

export async function loadVaultRow(): Promise<VaultRow | undefined> {
  return getStorage().get<VaultRow>('vault', VAULT_ID);
}

export async function hasVault(): Promise<boolean> {
  return (await loadVaultRow()) !== undefined;
}

/** 首次运行测速：若基线迭代预计超过 3s，退到下限 300000（STORAGE-DESIGN §1.2）。 */
async function measureIterations(): Promise<number> {
  const crypto = getCrypto();
  const probe = 50_000;
  const salt = crypto.randomBytes(16);
  const started = Date.now();
  await crypto.deriveKeyPbkdf2('kdf-calibration-probe', salt, probe);
  const elapsed = Math.max(1, Date.now() - started);
  const projected = (elapsed / probe) * KDF_ITERATIONS_BASELINE;
  return projected > 3000 ? KDF_ITERATIONS_FLOOR : KDF_ITERATIONS_BASELINE;
}

export async function setupVault(input: { password: string }): Promise<{ recoveryPhrase: string[] }> {
  const crypto = getCrypto();
  const storage = getStorage();
  try {
    if (await hasVault()) throw new VaultError('ALREADY_UNLOCKED', '保险库已存在，无需重复创建');

    const iterations = await measureIterations();
    const dekRaw = crypto.randomBytes(32);
    const saltPwd = crypto.randomBytes(16);
    const saltRec = crypto.randomBytes(16);

    const kekPwd = await crypto.deriveKeyPbkdf2(input.password, saltPwd, iterations);
    const wrappedPwd = await crypto.aeadEncrypt(kekPwd, dekRaw);

    const mnemonic = crypto.generateMnemonic(crypto.randomBytes(16));
    const seed = await crypto.mnemonicToSeed(mnemonic);
    const kekRec = await crypto.deriveKeyHkdf(seed, RECOVERY_INFO);
    const wrappedRec = await crypto.aeadEncrypt(kekRec, dekRaw);
    const check = await crypto.aeadEncrypt(kekRec, utf8.encode(RECOVERY_CHECK_PLAINTEXT));

    dek = await crypto.importAesKey(dekRaw);
    const mnemonicCt = await crypto.aeadEncrypt(dek, utf8.encode(mnemonic.join(' ')));
    dekRaw.fill(0);
    seed.fill(0);

    const row: VaultRow = {
      id: VAULT_ID,
      version: VAULT_SCHEMA_VERSION,
      kdf_iterations: iterations,
      salt_pwd: saltPwd,
      iv_pwd: wrappedPwd.iv,
      wrapped_dek_pwd: wrappedPwd.ciphertext,
      salt_rec: saltRec,
      iv_rec: wrappedRec.iv,
      wrapped_dek_rec: wrappedRec.ciphertext,
      recovery_check_iv: check.iv,
      recovery_check: check.ciphertext,
      mnemonic_iv: mnemonicCt.iv,
      mnemonic_ct: mnemonicCt.ciphertext,
      created_at: Date.now(),
    };
    await storage.put('vault', row);
    return { recoveryPhrase: mnemonic };
  } catch (err) {
    dek = null;
    throw toVaultError(err, 'data');
  }
}

export async function unlockVault(password: string): Promise<void> {
  const crypto = getCrypto();
  const row = await loadVaultRow();
  if (!row) throw new VaultError('VAULT_NOT_FOUND');
  try {
    const kek = await crypto.deriveKeyPbkdf2(password, row.salt_pwd, row.kdf_iterations);
    const raw = await crypto.aeadDecrypt(kek, row.iv_pwd, row.wrapped_dek_pwd);
    dek = await crypto.importAesKey(raw);
    raw.fill(0);
  } catch (err) {
    dek = null;
    throw toVaultError(err, 'unlock');
  }
}

export async function unlockWithRecoveryPhrase(words: string[]): Promise<void> {
  const crypto = getCrypto();
  const row = await loadVaultRow();
  if (!row) throw new VaultError('VAULT_NOT_FOUND');
  if (!crypto.validateMnemonic(words)) throw new VaultError('INVALID_RECOVERY_PHRASE');
  try {
    const seed = await crypto.mnemonicToSeed(words);
    const kek = await crypto.deriveKeyHkdf(seed, RECOVERY_INFO);
    seed.fill(0);
    const check = await crypto.aeadDecrypt(kek, row.recovery_check_iv, row.recovery_check);
    if (utf8Decode.decode(check) !== RECOVERY_CHECK_PLAINTEXT) {
      throw new VaultError('INVALID_RECOVERY_PHRASE');
    }
    const raw = await crypto.aeadDecrypt(kek, row.iv_rec, row.wrapped_dek_rec);
    dek = await crypto.importAesKey(raw);
    raw.fill(0);
  } catch (err) {
    dek = null;
    throw toVaultError(err, 'recovery');
  }
}

export async function lockVault(): Promise<void> {
  dek = null;
  ensureChannel()?.postMessage({ type: 'lock' });
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  const crypto = getCrypto();
  const storage = getStorage();
  const row = await loadVaultRow();
  if (!row) throw new VaultError('VAULT_NOT_FOUND');
  try {
    const oldKek = await crypto.deriveKeyPbkdf2(oldPassword, row.salt_pwd, row.kdf_iterations);
    const raw = await crypto.aeadDecrypt(oldKek, row.iv_pwd, row.wrapped_dek_pwd);

    // 仅换一层信封：业务密文（payload_ct / OPFS 文件）完全不动
    const saltPwd = crypto.randomBytes(16);
    const newKek = await crypto.deriveKeyPbkdf2(newPassword, saltPwd, row.kdf_iterations);
    const wrapped = await crypto.aeadEncrypt(newKek, raw);
    raw.fill(0);

    await storage.put('vault', {
      ...row,
      salt_pwd: saltPwd,
      iv_pwd: wrapped.iv,
      wrapped_dek_pwd: wrapped.ciphertext,
    } satisfies VaultRow);
  } catch (err) {
    throw toVaultError(err, 'unlock');
  }
}

export async function exportRecoveryPhrase(): Promise<string[]> {
  const row = await loadVaultRow();
  if (!row) throw new VaultError('VAULT_NOT_FOUND');
  if (!dek) throw new VaultError('LOCKED');
  try {
    const bytes = await getCrypto().aeadDecrypt(dek, row.mnemonic_iv, row.mnemonic_ct);
    return utf8Decode.decode(bytes).split(' ').filter(Boolean);
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

/**
 * 用恢复短语（已解锁态）重设主口令：从 wrapped_dek_rec 解出原始 DEK 字节，
 * 用新口令派生 KEK_pwd 重新包装并写回 vault 行。恢复路径（wrapped_dek_rec）不受影响，
 * 旧主口令立即失效。DEK 在内存中保持 non-extractable，原始字节仅在此函数作用域内短暂存在。
 */
export async function resetPassword(
  newPassword: string,
  recoveryPhrase?: string[],
): Promise<void> {
  const crypto = getCrypto();
  const storage = getStorage();
  const row = await loadVaultRow();
  if (!row) throw new VaultError('VAULT_NOT_FOUND');
  if (!recoveryPhrase || recoveryPhrase.length === 0) {
    throw new VaultError('LOCKED', '重设主口令需要恢复短语');
  }
  try {
    const seed = await crypto.mnemonicToSeed(recoveryPhrase);
    const kekRec = await crypto.deriveKeyHkdf(seed, RECOVERY_INFO);
    seed.fill(0);
    const raw = await crypto.aeadDecrypt(kekRec, row.iv_rec, row.wrapped_dek_rec);

    const saltPwd = crypto.randomBytes(16);
    const newKek = await crypto.deriveKeyPbkdf2(newPassword, saltPwd, row.kdf_iterations);
    const wrapped = await crypto.aeadEncrypt(newKek, raw);
    raw.fill(0);

    await storage.put('vault', {
      ...row,
      salt_pwd: saltPwd,
      iv_pwd: wrapped.iv,
      wrapped_dek_pwd: wrapped.ciphertext,
    } satisfies VaultRow);
  } catch (err) {
    throw toVaultError(err, 'unlock');
  }
}
