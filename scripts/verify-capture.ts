/**
 * 拍照识别 → 写库 链路验证（真实 addRecord + 真实 buildRecordInput + 内存 Storage）。
 * 模拟「手机拍照 → /api/analyze 返回结构化结果 → 桌面 buildRecordInput → addRecord → 读回断言」。
 * 验证点：三种 entity（medication/metric/record）都能经真实 Zod schema 落库并正确解密回读。
 */
import { registerAdapters } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/index.ts';
import { WebCryptoProvider } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/web/crypto.web.ts';
import { useVaultStore } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/store/vault.store.ts';
import { buildRecordInput } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/domain/capture-mapping.ts';
import { addRecord, queryRecords } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/domain/repositories/records.ts';
import { addAttachment } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/domain/repositories/attachments.ts';
import { queryMembers } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/domain/repositories/members.ts';

/** 支持按索引查询的内存 Storage（覆盖 addRecord 的 query 读路径）。 */
class MemStorage {
  private tables = new Map<string, Map<string, any>>();
  private files = new Map<string, Uint8Array>();
  async put(t: string, r: any) {
    if (!this.tables.has(t)) this.tables.set(t, new Map());
    this.tables.get(t)!.set(r.id, r);
  }
  async get<T = any>(t: string, id: string): Promise<T | undefined> {
    return this.tables.get(t)?.get(id) as T | undefined;
  }
  async query(t: string, index?: string, cond?: { op: string; value: unknown }) {
    const rows = [...(this.tables.get(t)?.values() ?? [])];
    if (!cond) return rows;
    if (cond.op === '=') return rows.filter((r) => r[index as string] === cond.value);
    return rows;
  }
  async remove(t: string, id: string) { this.tables.get(t)?.delete(id); }
  subscribe() { return () => {}; }
  async writeFile(path: string, data: Uint8Array) { this.files.set(path, data); }
  async readFile(path: string) { return this.files.get(path) ?? new Uint8Array(); }
  async deleteFile(path: string) { this.files.delete(path); }
  async transaction<T>(fn: (tx: any) => Promise<T>) { return fn(this); }
}

registerAdapters({ crypto: new WebCryptoProvider(), storage: new MemStorage() as any });

const results: { step: string; ok: boolean; detail: string }[] = [];
const rec = (step: string, ok: boolean, detail: string) => {
  results.push({ step, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${step} — ${detail}`);
};

async function roundTrip(entity: 'medication' | 'metric' | 'record', fields: Record<string, unknown>, memberId: string) {
  const { domain, input } = buildRecordInput(entity, fields, memberId);
  const id = await addRecord(domain, input as any);
  const rows = await queryRecords({ domain, memberId, limit: 10 });
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error('写库后读回为空');
  return { domain, id, payload: row.payload as Record<string, unknown> };
}

async function main() {
  const s = () => useVaultStore.getState();
  await s().init();
  await s().setup('capture-test-pass');
  // ensureSelfMember 在 setup 内异步落库，currentMemberId 由 refreshMembers 异步回填；
  // 这里直接 queryMembers 取真实 id，避免依赖 store 的异步回填时机。
  const members = await queryMembers();
  const memberId = members[0]?.id ?? '';
  rec('setup→unlocked 且拿到 memberId', s().status === 'unlocked' && !!memberId, `memberId=${memberId}`);

  // 1. medication
  try {
    const f = { name: '阿莫西林', dose: '500mg', frequency: 'bid', startDate: '2026-08-10', route: 'oral', notes: '饭后服用' };
    const { domain, payload } = await roundTrip('medication', f, memberId);
    const ok = domain === 'medications' && payload.name === '阿莫西林' && payload.dose === '500mg'
      && payload.frequency === 'bid' && payload.route === 'oral' && payload.status === 'active'
      && typeof payload.startAt === 'number';
    rec('medication 写库+读回', ok, JSON.stringify(payload));
  } catch (e) { rec('medication 写库+读回', false, String(e)); }

  // 2. metric (bp)
  try {
    const f = { kind: 'bp', value: 128, measuredAt: new Date().toISOString(), systolic: 128, diastolic: 82, unit: 'mmHg' };
    const { domain, payload } = await roundTrip('metric', f, memberId);
    const ok = domain === 'metrics' && payload.kind === 'bp' && payload.value === 128
      && payload.systolic === 128 && payload.diastolic === 82 && payload.unit === 'mmHg';
    rec('metric(bp) 写库+读回', ok, JSON.stringify(payload));
  } catch (e) { rec('metric(bp) 写库+读回', false, String(e)); }

  // 3. metric 枚举非法回落 + name→kind
  try {
    const f = { name: '血压', value: 120, date: '2026-08-11' };
    const { domain, payload } = await roundTrip('metric', f, memberId);
    const ok = domain === 'metrics' && payload.kind === 'other' && payload.value === 120 && typeof payload.measuredAt === 'number';
    rec('metric 非法 kind 回落 other', ok, JSON.stringify(payload));
  } catch (e) { rec('metric 非法 kind 回落 other', false, String(e)); }

  // 4. record (outpatient)
  try {
    const f = { subKind: 'outpatient', title: '门诊复诊', date: '2026-08-12', hospital: '协和医院', doctor: '李医生', summary: '恢复良好' };
    const { domain, payload } = await roundTrip('record', f, memberId);
    const ok = domain === 'records' && payload.kind === 'outpatient' && payload.title === '门诊复诊'
      && payload.hospital === '协和医院' && payload.doctor === '李医生' && payload.note === '恢复良好';
    rec('record(outpatient) 写库+读回', ok, JSON.stringify(payload));
  } catch (e) { rec('record(outpatient) 写库+读回', false, String(e)); }

  // 5. record (lab) 含 result/refRange
  try {
    const f = { subKind: 'lab', testName: '血常规', date: '2026-08-13', result: '正常', unit: '项', refRange: '参考区间' };
    const { domain, payload } = await roundTrip('record', f, memberId);
    const ok = domain === 'records' && payload.kind === 'lab' && payload.testName === '血常规'
      && payload.result === '正常' && payload.refRange === '参考区间';
    rec('record(lab) 写库+读回', ok, JSON.stringify(payload));
  } catch (e) { rec('record(lab) 写库+读回', false, String(e)); }

  // 6. addAttachment 原始凭证加密落 OPFS（模拟拍照字节）
  try {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]); // 假 JPEG 头
    const att = await addAttachment({ memberId, recordId: null, filename: 'capture-x.jpg', mime: 'image/jpeg', plaintext: bytes });
    rec('addAttachment 加密落 OPFS 返回 id', !!att.id && att.size === bytes.length, `id=${att.id}, size=${att.size}`);
  } catch (e) { rec('addAttachment 加密落 OPFS 返回 id', false, String(e)); }

  const failed = results.filter((r) => !r.ok);
  console.log('\n========== 拍照识别→写库 链路汇总 ==========');
  console.log(`步骤: ${results.length}, 通过: ${results.length - failed.length}, 失败: ${failed.length}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => { console.error('异常:', e); process.exit(2); });
