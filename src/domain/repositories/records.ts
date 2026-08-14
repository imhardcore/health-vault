/**
 * 记录 Repository（STORAGE-DESIGN §5.3）——公开签名跨端不变，内部只调 adapter。
 * 读路径：明文索引收窄 -> 逐行解密 -> Zod.parse；写路径：Zod.parse -> 加密 -> 落库。
 */
import { getCrypto, getStorage } from '../../adapters';
import type { StorageTable, StoredRow } from '../../adapters/types';
import { DEVICE_ID } from '../constants';
import { VaultError, toVaultError } from '../errors';
import { MedicationInput, MetricInput, RecordInput, VisitInput } from '../schemas';
import type { DecryptedRow, QueryFilter, RecordDomain } from '../types';
import { QUERY_LIMIT_DEFAULT } from '../types';
import { buildAad, decryptPayload, encryptPayload, requireDek } from '../vault';
import { getMember } from './members';

interface DomainMeta {
  table: StorageTable;
  /** 明文时间索引列名 */
  at: string;
  /** 明文类型列名（无则 null） */
  kind: string | null;
  /** 明文状态列名（无则 null） */
  state: string | null;
  parse(input: unknown): Record<string, unknown>;
  /** 从解析后的载荷提取全部明文索引列 */
  columns(payload: Record<string, unknown>): Record<string, unknown>;
}

const META: Record<RecordDomain, DomainMeta> = {
  records: {
    table: 'records',
    at: 'occurred_at',
    kind: 'kind',
    state: null,
    parse: (input) => RecordInput.parse(input) as unknown as Record<string, unknown>,
    columns: (p) => ({ kind: p.kind, occurred_at: p.occurredAt }),
  },
  visits: {
    table: 'visits',
    at: 'scheduled_at',
    kind: null,
    state: 'state',
    parse: (input) => VisitInput.parse(input) as unknown as Record<string, unknown>,
    columns: (p) => ({ scheduled_at: p.scheduledAt, state: p.state }),
  },
  medications: {
    table: 'medications',
    at: 'start_at',
    kind: null,
    state: 'status',
    parse: (input) => MedicationInput.parse(input) as unknown as Record<string, unknown>,
    columns: (p) => ({ status: p.status, start_at: p.startAt, end_at: p.endAt ?? null }),
  },
  metrics: {
    table: 'metrics',
    at: 'measured_at',
    kind: 'kind',
    state: null,
    parse: (input) => MetricInput.parse(input) as unknown as Record<string, unknown>,
    columns: (p) => ({ kind: p.kind, measured_at: p.measuredAt }),
  },
};

function readMemberId(input: unknown): string {
  const value = (input as { memberId?: unknown } | null)?.memberId;
  if (typeof value !== 'string' || value.length === 0) {
    throw new VaultError('VAULT_CORRUPTED', 'addRecord 需要 memberId 字段');
  }
  return value;
}

/** AC-17：为非本人成员写记录前必须已知情同意。 */
async function assertConsent(memberIdValue: string): Promise<void> {
  const member = await getMember(memberIdValue);
  if (!member) throw new VaultError('VAULT_CORRUPTED', '成员不存在');
  if (member.relationship !== 'self' && member.consentAt === null) {
    throw new VaultError('CONSENT_REQUIRED');
  }
}

async function toDecrypted(
  domain: RecordDomain,
  row: StoredRow,
): Promise<DecryptedRow<Record<string, unknown>>> {
  const meta = META[domain];
  const memberIdValue = String(row.member_id ?? '');
  const payload = await decryptPayload<Record<string, unknown>>(
    row.iv as Uint8Array,
    row.payload_ct as Uint8Array,
    buildAad(row.id, memberIdValue),
  );
  return {
    id: row.id,
    memberId: memberIdValue,
    domain,
    at: Number(row[meta.at] ?? 0),
    kind: meta.kind ? String(row[meta.kind] ?? '') : null,
    state: meta.state ? String(row[meta.state] ?? '') : null,
    updatedAt: Number(row.updated_at ?? 0),
    payload,
  };
}

export async function addRecord(domain: RecordDomain, input: unknown): Promise<string> {
  requireDek();
  const meta = META[domain];
  const memberIdValue = readMemberId(input);
  await assertConsent(memberIdValue);

  const { memberId: _omit, ...rest } = input as Record<string, unknown>;
  void _omit;
  const payload = meta.parse(rest);
  const id = getCrypto().randomUUID();
  const now = Date.now();

  try {
    const sealed = await encryptPayload(payload, buildAad(id, memberIdValue));
    await getStorage().put(meta.table, {
      id,
      member_id: memberIdValue,
      ...meta.columns(payload),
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

export async function queryRecords(
  filter: QueryFilter,
): Promise<DecryptedRow<Record<string, unknown>>[]> {
  requireDek();
  const meta = META[filter.domain];
  try {
    // 先按 member_id 明文索引收窄（不触密文），再在明文列上过滤，最后才逐行解密
    const rows = await getStorage().query(meta.table, 'member_id', {
      op: '=',
      value: filter.memberId,
    });

    const narrowed = rows
      .filter((row) => row.deleted_at == null)
      .filter((row) => {
        const at = Number(row[meta.at] ?? 0);
        if (filter.fromAt !== undefined && at < filter.fromAt) return false;
        if (filter.toAt !== undefined && at > filter.toAt) return false;
        if (filter.kind && meta.kind && row[meta.kind] !== filter.kind) return false;
        if (filter.state && meta.state && row[meta.state] !== filter.state) return false;
        return true;
      })
      .sort((a, b) => Number(b[meta.at] ?? 0) - Number(a[meta.at] ?? 0))
      .slice(0, filter.limit ?? QUERY_LIMIT_DEFAULT);

    const result: DecryptedRow<Record<string, unknown>>[] = [];
    for (const row of narrowed) result.push(await toDecrypted(filter.domain, row));
    return result;
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

export async function getRecord(
  domain: RecordDomain,
  id: string,
): Promise<DecryptedRow<Record<string, unknown>> | undefined> {
  requireDek();
  const row = await getStorage().get(META[domain].table, id);
  if (!row) return undefined;
  try {
    return await toDecrypted(domain, row);
  } catch (err) {
    throw toVaultError(err, 'data');
  }
}

export async function updateRecord(
  domain: RecordDomain,
  id: string,
  patch: unknown,
): Promise<void> {
  requireDek();
  const meta = META[domain];
  const storage = getStorage();
  const row = await storage.get(meta.table, id);
  if (!row) throw new VaultError('VAULT_CORRUPTED', '记录不存在');

  const memberIdValue = String(row.member_id ?? '');
  const aad = buildAad(id, memberIdValue);
  try {
    const current = await decryptPayload<Record<string, unknown>>(
      row.iv as Uint8Array,
      row.payload_ct as Uint8Array,
      aad,
    );
    // id / member_id / AAD 不可变，仅重加密载荷
    const merged = meta.parse({ ...current, ...(patch as Record<string, unknown>) });
    const sealed = await encryptPayload(merged, aad);
    await storage.put(meta.table, {
      ...row,
      ...meta.columns(merged),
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

export async function deleteRecord(
  domain: RecordDomain,
  id: string,
  hard = false,
): Promise<void> {
  const meta = META[domain];
  const storage = getStorage();
  if (hard) {
    await storage.remove(meta.table, id);
    return;
  }
  const row = await storage.get(meta.table, id);
  if (!row) return;
  await storage.put(meta.table, {
    ...row,
    deleted_at: Date.now(),
    rev: Number(row.rev ?? 0) + 1,
    updated_at: Date.now(),
    dirty: 1,
  });
}

/** 表级变更订阅（承接 Dexie.liveQuery），供 useLiveRecords 使用。 */
export function subscribeDomain(domain: RecordDomain, onChange: () => void): () => void {
  return getStorage().subscribe(META[domain].table, () => onChange());
}
