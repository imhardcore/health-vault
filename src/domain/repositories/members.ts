/**
 * 成员 Repository（STORAGE-DESIGN §2.2 members 表 / §6.1 MemberSummary）。
 *
 * 明文索引列：id / display_name / relationship / consent_at（切换器与 AC-17 判定所需）。
 * 密文载荷：出生日期、性别、备注等敏感字段，走 payload_ct。
 * 读摘要（getMember / listMembers / subscribeMembers）**不需要 DEK**，因此锁定态下
 * 也能渲染成员切换器；读详情 / 写入才要求已解锁。
 */
import { z } from 'zod';
import { getCrypto, getStorage } from '../../adapters';
import type { StoredRow, Unsubscribe } from '../../adapters/types';
import { DEVICE_ID } from '../constants';
import { VaultError, toVaultError } from '../errors';
import { MemberPayload, Relationship } from '../schemas';
import type { MemberPayloadValue } from '../schemas';
import type { MemberSummary } from '../types';
import { buildAad, decryptPayload, encryptPayload, requireDek } from '../vault';

/** 成员详情 = 明文摘要 + 解密后的载荷。 */
export interface MemberDetail extends MemberSummary {
  payload: MemberPayloadValue;
}

const MemberIndexInput = z.object({
  displayName: z.string().min(1, '成员名称不能为空').max(40),
  relationship: Relationship,
  consentAt: z.number().int().positive().nullable().default(null),
});

export type AddMemberInput = z.input<typeof MemberIndexInput> & { payload?: unknown };
export type UpdateMemberInput = Partial<z.input<typeof MemberIndexInput>> & { payload?: unknown };

/**
 * members 表没有独立的 member_id 列（成员即分区本身），
 * 故 AAD 取 utf8(id) || utf8(id)，与其它表保持「绑定不可变上下文」的同一规则。
 */
function memberAad(id: string): Uint8Array {
  return buildAad(id, id);
}

function toSummary(row: StoredRow): MemberSummary {
  const relationship = Relationship.safeParse(row.relationship);
  if (!relationship.success) {
    throw new VaultError('VAULT_CORRUPTED', `成员 ${row.id} 的 relationship 非法`);
  }
  const consentAt = row.consent_at;
  return {
    id: row.id,
    displayName: String(row.display_name ?? ''),
    relationship: relationship.data,
    consentAt: typeof consentAt === 'number' ? consentAt : null,
  };
}

/** 排序：本人置顶，其余按名称本地化排序，保证切换器顺序稳定。 */
function sortMembers(list: MemberSummary[]): MemberSummary[] {
  return [...list].sort((a, b) => {
    if (a.relationship === 'self' && b.relationship !== 'self') return -1;
    if (b.relationship === 'self' && a.relationship !== 'self') return 1;
    return a.displayName.localeCompare(b.displayName, 'zh-Hans-CN');
  });
}

function alive(row: StoredRow): boolean {
  return row.deleted_at == null;
}

/** 读单个成员摘要（AC-17 同意校验的数据源）；不存在或已软删返回 undefined。 */
export async function getMember(id: string): Promise<MemberSummary | undefined> {
  const row = await getStorage().get('members', id);
  if (!row || !alive(row)) return undefined;
  return toSummary(row);
}

/** 读全部在册成员摘要（锁定态可用）；命名与 queryRecords 对齐。 */
export async function queryMembers(): Promise<MemberSummary[]> {
  const rows = await getStorage().query('members', 'id');
  return sortMembers(rows.filter(alive).map(toSummary));
}

/** 订阅成员表变更（承接 liveQuery），供 useVaultStore.refreshMembers 使用。 */
export function subscribeMembers(onChange: (members: MemberSummary[]) => void): Unsubscribe {
  return getStorage().subscribe('members', (rows) => {
    try {
      onChange(sortMembers(rows.filter(alive).map(toSummary)));
    } catch {
      // 单行损坏不应打断订阅流；错误留给显式读取路径暴露
      onChange([]);
    }
  });
}

/** 读成员详情（需已解锁）。 */
export async function getMemberDetail(id: string): Promise<MemberDetail | undefined> {
  requireDek();
  const row = await getStorage().get('members', id);
  if (!row || !alive(row)) return undefined;
  try {
    const payload = await decryptPayload<unknown>(
      row.iv as Uint8Array,
      row.payload_ct as Uint8Array,
      memberAad(row.id),
    );
    return { ...toSummary(row), payload: MemberPayload.parse(payload) };
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

/** 新建成员；返回新 id。非本人成员的 consentAt 缺省为 null，由 UI 引导补授权（AC-17）。 */
export async function addMember(input: AddMemberInput): Promise<string> {
  requireDek();
  const index = MemberIndexInput.parse(input);
  const payload = MemberPayload.parse(input.payload ?? {});
  const id = getCrypto().randomUUID();
  const now = Date.now();
  try {
    const sealed = await encryptPayload(payload, memberAad(id));
    await getStorage().put('members', {
      id,
      display_name: index.displayName,
      relationship: index.relationship,
      consent_at: index.consentAt,
      payload_ct: sealed.ciphertext,
      iv: sealed.iv,
      rev: 1,
      updated_at: now,
      deleted_at: null,
      device_id: DEVICE_ID,
      dirty: 1,
    });
    return id;
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

/** 局部更新成员：明文列直接改，载荷合并后重加密（id/AAD 不变）。 */
export async function updateMember(id: string, patch: UpdateMemberInput): Promise<void> {
  requireDek();
  const storage = getStorage();
  const row = await storage.get('members', id);
  if (!row || !alive(row)) throw new VaultError('VAULT_CORRUPTED', '成员不存在');

  const current = toSummary(row);
  const index = MemberIndexInput.parse({
    displayName: patch.displayName ?? current.displayName,
    relationship: patch.relationship ?? current.relationship,
    consentAt: patch.consentAt === undefined ? current.consentAt : patch.consentAt,
  });

  try {
    const aad = memberAad(id);
    const existing = await decryptPayload<unknown>(
      row.iv as Uint8Array,
      row.payload_ct as Uint8Array,
      aad,
    );
    const merged = MemberPayload.parse({
      ...MemberPayload.parse(existing),
      ...((patch.payload as Record<string, unknown> | undefined) ?? {}),
    });
    const sealed = await encryptPayload(merged, aad);
    await storage.put('members', {
      ...row,
      display_name: index.displayName,
      relationship: index.relationship,
      consent_at: index.consentAt,
      payload_ct: sealed.ciphertext,
      iv: sealed.iv,
      rev: Number(row.rev ?? 0) + 1,
      updated_at: Date.now(),
      dirty: 1,
    });
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

/**
 * 写入 consent_at（AC-17 知情同意）。
 * 只动明文索引列、不触密文，因此不要求解锁——补授权可在解锁前完成。
 */
async function writeConsent(id: string, consentAt: number | null): Promise<void> {
  const storage = getStorage();
  const row = await storage.get('members', id);
  if (!row || !alive(row)) throw new VaultError('VAULT_CORRUPTED', '成员不存在');
  await storage.put('members', {
    ...row,
    consent_at: consentAt,
    rev: Number(row.rev ?? 0) + 1,
    updated_at: Date.now(),
    dirty: 1,
  });
}

/** 记录他人 PII 的知情同意时间（AC-17），解除该成员的 CONSENT_REQUIRED 阻断。 */
export async function grantConsent(id: string, consentAt: number = Date.now()): Promise<void> {
  await writeConsent(id, consentAt);
}

/** 撤回知情同意：此后写入该成员记录会再次抛 CONSENT_REQUIRED。 */
export async function revokeConsent(id: string): Promise<void> {
  await writeConsent(id, null);
}

/** 删除成员：默认软删；hard=true 物理删（其名下记录与附件由调用方级联处理）。 */
export async function deleteMember(id: string, hard = false): Promise<void> {
  const storage = getStorage();
  if (hard) {
    await storage.remove('members', id);
    return;
  }
  const row = await storage.get('members', id);
  if (!row) return;
  await storage.put('members', {
    ...row,
    deleted_at: Date.now(),
    rev: Number(row.rev ?? 0) + 1,
    updated_at: Date.now(),
    dirty: 1,
  });
}

/**
 * 建库后确保存在「本人」成员并返回其 id（setup 流程调用，幂等）。
 * 本人对自己的数据天然知情，consent_at 直接置当前时间。
 */
export async function ensureSelfMember(displayName = '我'): Promise<string> {
  const existing = (await queryMembers()).find((m) => m.relationship === 'self');
  if (existing) return existing.id;
  return addMember({ displayName, relationship: 'self', consentAt: Date.now() });
}

/** 供 UI 判断是否需要先补授权再写入（与 addRecord 的 CONSENT_REQUIRED 同一判据）。 */
export function needsConsent(member: MemberSummary): boolean {
  return member.relationship !== 'self' && member.consentAt === null;
}
