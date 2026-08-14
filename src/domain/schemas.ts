/**
 * Zod schema（STORAGE-DESIGN §4，跨端直接复用，无平台依赖）。
 * 写入路径：UI 提交 -> Zod.parse -> 加密落库；读取路径：解密 -> Zod.parse -> typed 对象。
 */
import { z } from 'zod';

export const memberId = z.string().uuid();
export const epochMs = z.number().int().positive();

/* ---------------- 成员 ---------------- */
export const Relationship = z.enum(['self', 'parent', 'child', 'spouse', 'other']);
export const MemberPayload = z.object({
  birthDate: z.string().optional(),
  gender: z.enum(['male', 'female', 'other', 'unknown']).default('unknown'),
  note: z.string().optional(),
});

/* ---------------- 就诊安排 visits ---------------- */
export const VisitState = z.enum(['pending', 'done', 'cancelled', 'missed']);
export const VisitInput = z.object({
  scheduledAt: epochMs,
  state: VisitState.default('pending'),
  title: z.string().min(1),
  location: z.string().optional(),
  doctor: z.string().optional(),
  note: z.string().optional(),
  reminder: z
    .object({ enabled: z.boolean(), leadMin: z.number().int().nonnegative() })
    .optional(),
});

/* ---------------- 用药 medications ---------------- */
export const MedStatus = z.enum(['active', 'paused', 'ended']);
export const MedFrequency = z.enum(['qd', 'bid', 'tid', 'qn', 'weekly', 'asneeded', 'other']);
export const MedRoute = z.enum(['oral', 'iv', 'im', 'sc', 'topical', 'other']);
export const MedicationInput = z.object({
  status: MedStatus.default('active'),
  startAt: epochMs,
  endAt: epochMs.optional(),
  name: z.string().min(1),
  dose: z.string().min(1),
  unit: z.string().optional(),
  frequency: MedFrequency,
  route: MedRoute.optional(),
  note: z.string().optional(),
});

/* ---------------- 剂量打卡 med_doses ---------------- */
export const DoseState = z.enum(['due', 'taken', 'skipped', 'overdue']);
export const MedDoseInput = z.object({
  medicationId: z.string().uuid(),
  scheduledAt: epochMs,
  state: DoseState.default('due'),
  actedAt: epochMs.nullable().default(null),
  note: z.string().optional(),
});

/* ---------------- 病历 records ---------------- */
export const LabInput = z.object({
  kind: z.literal('lab'),
  occurredAt: epochMs,
  testName: z.string().min(1),
  result: z.union([z.string(), z.number()]),
  unit: z.string().optional(),
  refRange: z.string().optional(),
  labName: z.string().optional(),
  note: z.string().optional(),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

export const PrescriptionInput = z.object({
  kind: z.literal('prescription'),
  occurredAt: epochMs,
  drugName: z.string().min(1),
  spec: z.string().optional(),
  quantity: z.string().optional(),
  usage: z.string().optional(),
  doctor: z.string().optional(),
  hospital: z.string().optional(),
  note: z.string().optional(),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

export const RecordBaseInput = z.object({
  kind: z.enum(['outpatient', 'inpatient', 'imaging']),
  occurredAt: epochMs,
  title: z.string().min(1),
  hospital: z.string().optional(),
  dept: z.string().optional(),
  doctor: z.string().optional(),
  diagnosis: z.string().optional(),
  note: z.string().optional(),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

export const RecordInput = z.discriminatedUnion('kind', [
  LabInput,
  PrescriptionInput,
  RecordBaseInput,
]);

/* ---------------- 指标 metrics ---------------- */
export const MetricKind = z.enum(['bp', 'glucose', 'weight', 'hr', 'spo2', 'temp', 'other']);
export const MetricInput = z
  .object({
    kind: MetricKind,
    measuredAt: epochMs,
    value: z.number(),
    systolic: z.number().optional(),
    diastolic: z.number().optional(),
    unit: z.string().optional(),
    note: z.string().optional(),
  })
  .refine((d) => d.kind !== 'bp' || (d.systolic != null && d.diastolic != null), {
    message: 'bp 类型需提供 systolic/diastolic',
  });

/** 产品口径的记录类型（5 值），与表级 RecordDomain（4 值）区分。 */
export const RecordType = z.enum(['visit', 'medication', 'lab', 'prescription', 'metric']);

/* ---------------- 推导类型 ---------------- */
export type RelationshipValue = z.infer<typeof Relationship>;
export type MemberPayloadValue = z.infer<typeof MemberPayload>;
export type VisitPayload = z.infer<typeof VisitInput>;
export type MedicationPayload = z.infer<typeof MedicationInput>;
export type MedDosePayload = z.infer<typeof MedDoseInput>;
export type RecordPayload = z.infer<typeof RecordInput>;
export type LabPayload = z.infer<typeof LabInput>;
export type PrescriptionPayload = z.infer<typeof PrescriptionInput>;
export type MetricPayload = z.infer<typeof MetricInput>;
export type MetricKindValue = z.infer<typeof MetricKind>;
export type RecordKindValue = RecordPayload['kind'];
export type VisitStateValue = z.infer<typeof VisitState>;
export type MedStatusValue = z.infer<typeof MedStatus>;
