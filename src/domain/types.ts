/**
 * domain 公共类型（STORAGE-DESIGN §3.2 / §5.3，跨端复用，无平台依赖）。
 */
import type {
  MedicationPayload,
  MetricPayload,
  RecordPayload,
  RelationshipValue,
  VisitPayload,
} from './schemas';

/** 表级领域，与 Dexie 表一一对应（FRONTEND-SPEC §6.2 权威四值）。 */
export type RecordDomain = 'visits' | 'medications' | 'records' | 'metrics';

export const RECORD_DOMAINS: readonly RecordDomain[] = [
  'records',
  'visits',
  'medications',
  'metrics',
];

export interface QueryFilter {
  memberId: string;
  domain: RecordDomain;
  fromAt?: number;
  toAt?: number;
  state?: string;
  kind?: string;
  limit?: number;
}

/** 查询默认上限（STORAGE-DESIGN §2.4「先索引收窄再解密，≤5000 条」）。 */
export const QUERY_LIMIT_DEFAULT = 5000;

/**
 * 解密后的统一行形状。明文索引列归一到 `at`（各表分别来自
 * occurred_at / scheduled_at / start_at / measured_at），便于列表排序与跨域合并。
 */
export interface DecryptedRow<P = unknown> {
  id: string;
  memberId: string;
  domain: RecordDomain;
  at: number;
  kind: string | null;
  state: string | null;
  updatedAt: number;
  payload: P;
}

export type RecordRow = DecryptedRow<RecordPayload>;
export type VisitRow = DecryptedRow<VisitPayload>;
export type MedicationRow = DecryptedRow<MedicationPayload>;
export type MetricRow = DecryptedRow<MetricPayload>;

/** 成员摘要：仅展示所需明文（STORAGE-DESIGN §6.1）。 */
export interface MemberSummary {
  id: string;
  displayName: string;
  relationship: RelationshipValue;
  consentAt: number | null;
}

/* ---------------- 附件（STORAGE-DESIGN §3.2） ---------------- */

export interface AddAttachmentInput {
  memberId: string;
  recordId?: string | null;
  filename: string;
  mime: string;
  plaintext: Uint8Array;
}

export interface AttachmentMeta {
  id: string;
  memberId: string;
  recordId: string | null;
  filename: string;
  mime: string;
  size: number;
  opfsPath: string;
  iv: Uint8Array;
  sha256: string;
  updatedAt: number;
}
