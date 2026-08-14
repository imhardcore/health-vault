/**
 * 附件 Repository（STORAGE-DESIGN §3）。
 *
 * OPFS 只存**密文字节**（整文件单 IV 的 AES-GCM）；可查询元数据全部以明文索引列
 * 落在 attachments 表（ADR-007 二分）。写入前算明文 SHA-256，读取解密后比对，
 * 校验不过一律报错，不返回半截数据。
 */
import { getCrypto, getStorage } from '../../adapters';
import { PlatformError } from '../../adapters/types';
import type { StoredRow } from '../../adapters/types';
import { ATTACHMENT_DIR, DEVICE_ID } from '../constants';
import { VaultError, toVaultError } from '../errors';
import type { AddAttachmentInput, AttachmentMeta } from '../types';
import { buildAad, requireDek } from '../vault';

function attachmentPath(id: string): string {
  return `${ATTACHMENT_DIR}/${id}.enc`;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 明文 SHA-256。走 ICryptoProvider 的可选扩展；平台未实现时显式失败，
 * 绝不静默跳过完整性校验（宁可不让写，也不能写下无法验证的附件）。
 */
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const crypto = getCrypto();
  if (!crypto.digestSha256) {
    throw new PlatformError('UNSUPPORTED', '当前平台的 ICryptoProvider 未实现 digestSha256');
  }
  return toHex(await crypto.digestSha256(bytes));
}

function toMeta(row: StoredRow): AttachmentMeta {
  const recordId = row.record_id;
  return {
    id: row.id,
    memberId: String(row.member_id ?? ''),
    recordId: typeof recordId === 'string' ? recordId : null,
    filename: String(row.filename ?? ''),
    mime: String(row.mime ?? 'application/octet-stream'),
    size: Number(row.size ?? 0),
    opfsPath: String(row.opfs_path ?? ''),
    iv: row.iv as Uint8Array,
    sha256: String(row.sha256 ?? ''),
    updatedAt: Number(row.updated_at ?? 0),
  };
}

/** 写入：sha256(明文) -> AES-GCM 加密 -> OPFS 写密文 -> attachments 落元数据。 */
export async function addAttachment(input: AddAttachmentInput): Promise<AttachmentMeta> {
  const dek = requireDek();
  const crypto = getCrypto();
  const storage = getStorage();

  const id = crypto.randomUUID();
  const path = attachmentPath(id);
  const now = Date.now();

  let written = false;
  try {
    const sha256 = await sha256Hex(input.plaintext);
    const sealed = await crypto.aeadEncrypt(dek, input.plaintext, buildAad(id, input.memberId));

    await storage.writeFile(path, sealed.ciphertext);
    written = true;

    const row: StoredRow = {
      id,
      member_id: input.memberId,
      record_id: input.recordId ?? null,
      filename: input.filename,
      mime: input.mime,
      size: input.plaintext.byteLength,
      opfs_path: path,
      iv: sealed.iv,
      sha256,
      rev: 1,
      updated_at: now,
      deleted_at: null,
      device_id: DEVICE_ID,
      dirty: 1,
    };
    await storage.put('attachments', row);
    return toMeta(row);
  } catch (err) {
    // 元数据落库失败时回滚已写的密文，避免 OPFS 留孤儿文件占配额
    if (written) {
      await storage.deleteFile(path).catch(() => undefined);
    }
    if (err instanceof PlatformError) throw err;
    throw toVaultError(err, 'data');
  }
}

/** 读取：OPFS 读密文 -> 解密 -> 校验 sha256 -> 返回元数据 + 明文。 */
export async function readAttachment(
  id: string,
): Promise<{ meta: AttachmentMeta; plaintext: Uint8Array }> {
  const dek = requireDek();
  const storage = getStorage();
  const row = await storage.get('attachments', id);
  if (!row || row.deleted_at != null) {
    throw new VaultError('VAULT_CORRUPTED', '附件不存在或已删除');
  }

  const meta = toMeta(row);
  try {
    const ciphertext = await storage.readFile(meta.opfsPath);
    const plaintext = await getCrypto().aeadDecrypt(
      dek,
      meta.iv,
      ciphertext,
      buildAad(meta.id, meta.memberId),
    );
    const actual = await sha256Hex(plaintext);
    if (actual !== meta.sha256) {
      throw new VaultError('DECRYPT_FAILED', '附件完整性校验失败（SHA-256 不匹配）');
    }
    return { meta, plaintext };
  } catch (err) {
    if (err instanceof PlatformError) throw err;
    throw toVaultError(err, 'data');
  }
}

/** 删除：hard=true 物理删元数据 + OPFS 密文；否则软删（文件保留待同步侧决策）。 */
export async function deleteAttachment(id: string, hard = false): Promise<void> {
  const storage = getStorage();
  const row = await storage.get('attachments', id);
  if (!row) return;

  if (hard) {
    await storage.deleteFile(String(row.opfs_path ?? attachmentPath(id)));
    await storage.remove('attachments', id);
    return;
  }
  await storage.put('attachments', {
    ...row,
    deleted_at: Date.now(),
    rev: Number(row.rev ?? 0) + 1,
    updated_at: Date.now(),
    dirty: 1,
  });
}

/** 列出某成员（可选限定某条病历）的在册附件，按更新时间倒序。 */
export async function listAttachments(
  memberId: string,
  recordId?: string,
): Promise<AttachmentMeta[]> {
  const rows = await getStorage().query('attachments', 'member_id', {
    op: '=',
    value: memberId,
  });
  return rows
    .filter((row) => row.deleted_at == null)
    .filter((row) => (recordId ? row.record_id === recordId : true))
    .map(toMeta)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 删除病历时级联清理其附件（STORAGE-DESIGN §3.3）。 */
export async function deleteAttachmentsOfRecord(recordId: string, hard = false): Promise<void> {
  const rows = await getStorage().query('attachments', 'record_id', {
    op: '=',
    value: recordId,
  });
  for (const row of rows) {
    await deleteAttachment(row.id, hard);
  }
}
