/**
 * 拍照识别 → 写库 字段映射（PHOTO-CAPTURE-SPEC §4）。
 *
 * 函数统一输出 { entity, confidence, fields }，本模块把 `fields` 按 entity
 * coercion 成合法 Zod input，再交给 `addRecord(domain, { memberId, ... })`。
 * 所有字段均做防御性 coercion（日期 ISO→epoch、枚举非法回落、数值 Number()），
 * 避免函数返回的脏数据使 Zod.parse 抛错。
 *
 * 注意：本模块只产出「纯对象」，不接触仓库；实际写库在 ExtractResultCard 调用 addRecord。
 */
import type { RecordDomain } from './types';

export type CaptureEntity = 'medication' | 'metric' | 'record';

export interface AnalyzeResult {
  entity: CaptureEntity;
  confidence: number;
  fields: Record<string, unknown>;
  raw?: string;
}

const MED_FREQUENCIES = ['qd', 'bid', 'tid', 'qn', 'weekly', 'asneeded', 'other'] as const;
const MED_ROUTES = ['oral', 'iv', 'im', 'sc', 'topical', 'other'] as const;
const METRIC_KINDS = ['bp', 'glucose', 'weight', 'hr', 'spo2', 'temp', 'other'] as const;
const RECORD_SUBKINDS = ['outpatient', 'inpatient', 'imaging', 'prescription', 'lab'] as const;

function str(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v.trim();
  if (v == null) return fallback;
  return String(v);
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** ISO 字符串 / 本地 'YYYY-MM-DDTHH:mm' / 数字 epoch → epoch 毫秒；非法回落 fallback。 */
function toEpoch(v: unknown, fallback: number = Date.now()): number {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.floor(v);
  if (typeof v === 'string' && v.length > 0) {
    const t = Date.parse(v);
    if (Number.isFinite(t) && t > 0) return t;
  }
  return fallback;
}

function oneOf<T extends readonly string[]>(
  v: unknown,
  allowed: T,
  fallback: T[number],
): T[number] {
  const s = str(v);
  return (allowed as readonly string[]).includes(s) ? (s as T[number]) : fallback;
}

type Fields = Record<string, unknown>;

function buildMedication(f: Fields, memberId: string): Record<string, unknown> {
  const frequency = oneOf(f.frequency ?? f.freq, MED_FREQUENCIES, 'other');
  const rawRoute = str(f.route);
  const route = rawRoute ? oneOf(f.route, MED_ROUTES, 'other') : undefined;
  const startAt = toEpoch(f.startAt ?? f.startDate, Date.now());
  const endRaw = f.endAt ?? f.endDate;
  const endAt = endRaw != null && endRaw !== '' ? toEpoch(endRaw) : undefined;
  const noteRaw = f.note ?? f.notes;
  const note = noteRaw != null && noteRaw !== '' ? str(noteRaw) : undefined;

  return {
    memberId,
    name: str(f.name, '未命名药品'),
    dose: str(f.dose ?? f.dosage, ''),
    unit: f.unit ? str(f.unit) : undefined,
    frequency,
    route,
    startAt,
    endAt,
    note,
    status: 'active',
  };
}

function buildMetric(f: Fields, memberId: string): Record<string, unknown> {
  const kind = oneOf(f.kind ?? f.name, METRIC_KINDS, 'other');
  const isBp = kind === 'bp';
  const measuredAt = toEpoch(f.measuredAt ?? f.date, Date.now());
  const value = isBp
    ? num(f.value ?? f.systolic, 0)
    : num(f.value, 0);
  const noteRaw = f.note ?? f.refRange;
  const note = noteRaw != null && noteRaw !== '' ? str(noteRaw) : undefined;

  return {
    memberId,
    kind,
    measuredAt,
    value,
    systolic: isBp ? num(f.systolic, 0) : undefined,
    diastolic: isBp ? num(f.diastolic, 0) : undefined,
    unit: f.unit ? str(f.unit) : undefined,
    note,
  };
}

function buildRecord(f: Fields, memberId: string): Record<string, unknown> {
  const subKind = oneOf(f.subKind ?? f.category, RECORD_SUBKINDS, 'outpatient');
  const occurredAt = toEpoch(f.occurredAt ?? f.date, Date.now());
  const hospital = f.hospital ? str(f.hospital) : undefined;
  const doctor = f.doctor ? str(f.doctor) : undefined;
  const noteRaw = f.note ?? f.summary;
  const note = noteRaw != null && noteRaw !== '' ? str(noteRaw) : undefined;

  if (subKind === 'prescription') {
    return {
      memberId,
      kind: 'prescription',
      occurredAt,
      drugName: str(f.drugName ?? f.title, '未命名药品'),
      spec: f.spec ? str(f.spec) : undefined,
      quantity: f.quantity ? str(f.quantity) : undefined,
      usage: f.usage ? str(f.usage) : undefined,
      doctor,
      hospital,
      note,
    };
  }

  if (subKind === 'lab') {
    const resultRaw = f.result;
    return {
      memberId,
      kind: 'lab',
      occurredAt,
      testName: str(f.testName ?? f.title, '未命名检验'),
      result: typeof resultRaw === 'number' ? resultRaw : str(resultRaw, ''),
      unit: f.unit ? str(f.unit) : undefined,
      refRange: f.refRange ? str(f.refRange) : undefined,
      labName: f.labName ? str(f.labName) : undefined,
      note,
    };
  }

  // outpatient | inpatient | imaging
  return {
    memberId,
    kind: subKind,
    occurredAt,
    title: str(f.title, '未命名记录'),
    hospital,
    dept: f.dept ? str(f.dept) : undefined,
    doctor,
    diagnosis: f.diagnosis ? str(f.diagnosis) : undefined,
    note,
  };
}

export interface BuildResult {
  domain: RecordDomain;
  input: Record<string, unknown>;
}

/**
 * 把识别结果 coercion 成合法写库 input。
 * 返回 { domain, input }，调用方执行 `addRecord(domain, input)`。
 * input 已含 memberId（addRecord 内部剥离后做 Zod.parse）。
 */
export function buildRecordInput(
  entity: CaptureEntity,
  fields: Fields,
  memberId: string,
): BuildResult {
  switch (entity) {
    case 'medication':
      return { domain: 'medications', input: buildMedication(fields, memberId) };
    case 'metric':
      return { domain: 'metrics', input: buildMetric(fields, memberId) };
    case 'record':
    default:
      return { domain: 'records', input: buildRecord(fields, memberId) };
  }
}

/** entity → 表级 domain（供调用方在写库前做判断，如是否回填 attachmentIds）。 */
export function domainForEntity(entity: CaptureEntity): RecordDomain {
  if (entity === 'medication') return 'medications';
  if (entity === 'metric') return 'metrics';
  return 'records';
}
