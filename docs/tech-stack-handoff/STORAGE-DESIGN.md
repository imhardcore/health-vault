# 本地优先加密存储设计 · STORAGE-DESIGN

> 作者：存储工程师（team=mvp-tech-stack，常驻）
> 日期：2026-08-13
> 状态：**纯设计文档 + TS 接口，本轮不实现**（等架构师脚手架就绪后由后续指令实现）
> 关联权威文档：`docs/架构文档.md`（§3.4 / §5.2 KEK-DEK 信封，ADR-004）、`docs/Spec.md`（ADR-007 明文索引列/密文载荷二分）、`docs/开发计划.md`（§3 技术战略）

## 0. 设计边界与约定

- 存储形态：本地优先。MVP 用 Dexie(IndexedDB) 存结构化记录 + OPFS 存报告大文件（PDF/图片），全部 AES-GCM 加密落盘；阶段3 抽象 `repositories/` 层接 BaaS 做跨设备同步（后端阶段3 再定，优先国内合规 CloudBase / PocketBase）。
- 加密模型：采用**信封模型（KEK/DEK）**，非「口令直接派生数据密钥」。理由见架构文档 §5.2 / ADR-004：改口令无需全量重加密；主口令与恢复短语是两条通往同一 DEK 的路径。
- 多成员：单设备单 Vault，记录以 `member_id` 分区**统一加密**；`member_id` 作为不透明标识以明文存于索引列，便于按成员收窄查询而不解密。
- 所有密码学原语必须且只用 Web Crypto 标准 API：`AES-GCM`、`PBKDF2`（HMAC-SHA256）、`HKDF`（SHA-256，仅用于恢复短语派生命名密钥，属标准 KDF，非弱算法/自创）。禁止任何第三方加密库、禁止自创算法。
- 明文索引列 / 密文载荷（`payload_ct`）二分（ADR-007）：内容型字段（医院、科室、医生、诊断、药名、剂量、指标数值、文件原名等）一律进密文；非内容的查询/排序元数据（member_id、类型、时间、状态）留明文索引列。
- 记录类型与本仓库表模型的映射（对齐 Spec）：

| 任务简述的「记录类型」 | 落库表 | 说明 |
|---|---|---|
| 就诊(visit) | `visits` | 就诊/复查安排，明文索引 `scheduled_at`/`state` |
| 用药(medication) | `medications` + `med_doses` | 用药计划与剂量打卡，明文索引 `status`/`scheduled_at` |
| 检验(lab) | `records`(kind=lab) | 检验记录，与处方/门诊/住院/影像同表 |
| 处方(prescription) | `records`(kind=prescription) | 处方记录，可联动建用药计划 |
| 指标(metric) | `metrics` | 慢病指标，明文索引 `kind`/`measured_at` |

## 1. Vault 加密架构

### 1.1 信封模型总览

```
主口令  ──PBKDF2(SHA-256, salt_pwd, N)──► KEK_pwd ──AES-GCM──► [DEK 密文 A]
                                                            ┌─► DEK (AES-256, 随机生成, 仅存内存)
恢复短语 ──BIP39 派生 seed─HKDF(SHA-256)──► KEK_rec ──AES-GCM──► [DEK 密文 B]

DEK 用于加解密所有业务记录与附件密文（payload_ct / OPFS 文件）。
```

- `KEK_pwd`：日常解锁路径。
- `KEK_rec`：恢复短语路径，与主口令等价（都能解出同一份 DEK）。
- 改口令 = 用新 KEK 重新包一次 DEK（毫秒级），**不动任何业务密文**。
- 阶段4 生物解锁 = 再加一条「被平台密钥包装的 DEK」（密文 C），架构不变。

### 1.2 密钥派生参数

| 项 | 值 | 说明 |
|---|---|---|
| 哈希算法 | SHA-256 | Web Crypto `PBKDF2` 用 HMAC-SHA256 |
| 迭代次数 N | **600,000**（基线）；首次设置测速若超时（>3s）可下调，下限 **300,000**，实测值落库 + UI 明示 | OWASP Password Storage Cheat Sheet 现行推荐 PBKDF2-HMAC-SHA256=600,000 |
| 迭代次数落库 | `vault.kdf_iterations` | 未来上调不破坏老 Vault（按行内值解锁） |
| 盐 | 每条路径独立 **16 字节**，`crypto.getRandomValues` 生成 | `salt_pwd` 与 `salt_rec` 各自随机 |
| PBKDF2 输出 | 32 字节 → `AES-256` 密钥（KEK） | `importKey('raw', bits, {extractable:false})` |
| DEK | AES-256-GCM，**随机 32 字节**，`crypto.getRandomValues` 生成 | `importKey(extractable:false)`，只存内存，绝不下持久化 |
| 恢复密钥派生 | BIP39 seed(64B) → `HKDF-SHA256(seed, info="health-vault/recovery-kek", 32B)` | 标准 KDF，非自创 |

### 1.3 AES-GCM 加解密工具接口（IV 管理 / AAD）

```ts
// crypto/aead.ts —— 仅签名，不实现

export interface AeadResult {
  iv: Uint8Array;        // 12 字节随机 IV
  ciphertext: Uint8Array; // Web Crypto 输出已含 16 字节 GCM tag
}

/**
 * AES-GCM 加密。每次调用内部用 crypto.getRandomValues 生成新的 12 字节 IV。
 * aad 绑定不可变上下文（记录 id + member_id），参与认证；明文/密文均不泄露 aad。
 * 严禁复用 IV（GCM IV 复用 = 灾难性密钥泄露，列为内嵌坑）。
 */
export function aeadEncrypt(
  key: CryptoKey,
  plaintext: Uint8Array,
  aad?: Uint8Array,
): Promise<AeadResult>;

/**
 * AES-GCM 解密。aad 必须与加密时完全一致，否则抛 VaultError(DECRYPT_FAILED)。
 */
export function aeadDecrypt(
  key: CryptoKey,
  iv: Uint8Array,
  ciphertext: Uint8Array,
  aad?: Uint8Array,
): Promise<Uint8Array>;
```

- IV：每次写生成新 12 字节随机值，与密文一起落库（或文件头）。
- AAD：`id` 与 `member_id` 参与认证且**不可变更**，变更将导致旧密文解不开（见 Spec 备注）。

### 1.4 恢复短语（BIP39 风格）

- 词数：12 词（熵 128bit）或 24 词（熵 256bit）。首次设主口令时生成，用户自行保管，**应用永不主动展示第二次以外的机会**（见 §1.5 的 `mnemonic_ct` 例外）。
- 熵来源：`crypto.getRandomValues(16 或 32 字节)`。
- 生成流程：
  1. 取熵 `E`（16/32B）；
  2. BIP39 校验位 = SHA-256(E) 前 `len(E)/32` 位，拼到熵后；
  3. 按 11 bit 分组映射到 2048 词标准英文词表（词表为静态数据，非算法），得 12/24 词；
  4. 规范化（NFKD、小写、trim）后按 BIP39 `PBKDF2(mnemonic, "mnemonic"+可选 passphrase, 2048, SHA-512)` 派生 64B seed；
  5. `KEK_rec = HKDF-SHA256(seed, info="health-vault/recovery-kek")`，用其 AES-GCM 包装 DEK 得「DEK 密文 B」；
  6. 写入 `recovery_check = aeadEncrypt(KEK_rec, 常量串)`，用于恢复时校验短语正确性（无需落盘明文短语）。
- 恢复流程：用户输入 12/24 词 → 规范化 → BIP39 校验位校验（失败早返回友好错误）→ 派生 seed → HKDF → KEK_rec → 解出 `recovery_check` 比对 → 成功则把 DEK 载入内存、状态置为 unlocked；失败抛 `VaultError(INVALID_RECOVERY_PHRASE)`。

### 1.5 主口令不落盘 / 内存管理 / 解锁锁定策略

- 主口令与恢复短语：仅在解锁瞬间用于派生 KEK，用完即丢弃引用，**任何持久化位置（IndexedDB / OPFS / localStorage / sessionStorage）都不得写入**。
- DEK：`importKey(extractable:false)` 仅驻内存；锁定即把内存引用置 `null`，由 GC 回收（无法强制清零 `CryptoKey`，故靠引用丢弃 + 不落盘）。
- 解锁策略：
  - 首次运行 `setupVault` 建 Vault；之后 `unlockVault(password)` / `unlockWithRecoveryPhrase(words)`。
  - 解锁态由 Zustand `useVaultStore.status` 表征（`locked|unlocking|unlocked|error`）。
  - 自动锁定：可选 `visibilitychange` 隐藏超过阈值（默认可配置，如 5 分钟）或手动 `lockVault`；多标签页经 `BroadcastChannel` 广播锁定，所有标签同步上锁（架构文档 W-12）。
- 恢复短语的「再次导出」：Vault 行内存 `mnemonic_ct = aeadEncrypt(DEK, mnemonic 原文)`（受 DEK 保护，等同数据密文强度）。已解锁时 `exportRecoveryPhrase()` 用内存 DEK 解密返回词数组；未解锁不可读。

## 2. Dexie schema 设计

### 2.1 数据库名 / 版本

- 数据库名：`health-vault`（单设备单库，单 Vault）。
- 版本：`1`（预留 `upgrade` 钩子给阶段3 同步缝扩展；schema 变更走 Dexie 版本迁移）。

### 2.2 表清单与字段

> 约定：主键 `id = crypto.randomUUID()`；时间统一 epoch ms(UTC)；软删 `deleted_at`；硬删=物理删 + OPFS remove；同步缝 `rev`/`updated_at`/`device_id`/`dirty` 现建（阶段3 启用）。

**`vault`（密钥库，单行）**
| 字段 | 类型 | 说明 |
|---|---|---|
| version | number | schema 版本 |
| kdf_iterations | number | 实测迭代值（基线 600000） |
| salt_pwd | Uint8Array(16) | 主口令派生盐 |
| wrapped_dek_pwd | Uint8Array | KEK_pwd 包装的 DEK |
| salt_rec | Uint8Array(16) | 恢复短语派生盐 |
| wrapped_dek_rec | Uint8Array | KEK_rec 包装的 DEK |
| recovery_check | Uint8Array | 恢复短语校验密文 |
| mnemonic_ct | Uint8Array | DEK 加密的恢复短语（再次导出用） |
| created_at | number | 建库时间 |

**`members`（成员，明文索引列 + 密文载荷）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文 | PK |
| display_name | string | 明文 | 切换器需展示（接受元数据暴露，本地单设备） |
| relationship | enum(self/parent/child/spouse/other) | 明文 | 非敏感 |
| consent_at | number \| null | 明文 | 他人 PII 知情同意时间（AC-17） |
| payload_ct | Uint8Array | 密文 | DOB/性别/备注等敏感字段 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

**`records`（病历：outpatient/inpatient/lab/imaging/prescription）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| member_id | string | 明文+AAD | 分区键 |
| kind | enum(outpatient/inpatient/lab/imaging/prescription) | 明文 | 类型筛选 |
| occurred_at | number | 明文 | 时间线排序 |
| payload_ct | Uint8Array | 密文 | 医院/科室/医生/诊断/备注/附件引用 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

**`visits`（就诊安排）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| member_id | string | 明文+AAD | 分区键 |
| scheduled_at | number | 明文 | 排序/提醒 |
| state | enum(pending/done/cancelled/missed) | 明文 | 状态筛选 |
| payload_ct | Uint8Array | 密文 | 标题/地点/医生/备注/提醒配置 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

**`medications`（用药计划）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| member_id | string | 明文+AAD | 分区键 |
| status | enum(active/paused/ended) | 明文 | 筛选 |
| start_at / end_at | number | 明文 | 时间窗 |
| payload_ct | Uint8Array | 密文 | 药名/剂量/频次/途径/备注 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

**`med_doses`（剂量打卡）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| medication_id | string | 明文 | FK |
| member_id | string | 明文+AAD | 分区键 |
| scheduled_at | number | 明文 | 排序 |
| state | enum(due/taken/skipped/overdue) | 明文 | 状态 |
| acted_at | number \| null | 明文 | 打卡时间 |
| payload_ct | Uint8Array | 密文 | 备注 |
| rev / updated_at / device_id / dirty | — | 明文 | 同步缝 |

**`metrics`（慢病指标）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| member_id | string | 明文+AAD | 分区键 |
| kind | enum(bp/glucose/weight/hr/spo2/temp/other) | 明文 | 趋势图取数 |
| measured_at | number | 明文 | 时间窗 |
| payload_ct | Uint8Array | 密文 | 数值/单位/备注 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

**`attachments`（附件元数据）**
| 字段 | 类型 | 明文/密文 | 说明 |
|---|---|---|---|
| id | string | 明文+AAD | PK |
| member_id | string | 明文+AAD | 分区键 |
| record_id | string \| null | 明文 | 关联病历（可空） |
| filename | string | 明文 | 原名（非内容核心，本地可用） |
| mime | string | 明文 | 类型 |
| size | number | 明文 | 字节 |
| opfs_path | string | 明文 | OPFS 密文路径 |
| iv | Uint8Array(12) | 明文 | 文件加密 IV |
| sha256 | string | 明文 | 明文哈希，解密后校验完整性 |
| rev / updated_at / deleted_at / device_id / dirty | — | 明文 | 同步缝 |

### 2.3 索引

```
vault:        '&id'  (单行)
members:      'id, relationship, deleted_at, rev'
records:      'id, member_id, [member_id+kind+occurred_at], deleted_at, rev'
visits:       'id, member_id, [member_id+scheduled_at], [member_id+state+scheduled_at], deleted_at, rev'
medications:  'id, member_id, [member_id+status], deleted_at, rev'
med_doses:    'id, medication_id, member_id, [member_id+scheduled_at], [member_id+state+scheduled_at], rev'
metrics:      'id, member_id, [member_id+kind+measured_at], deleted_at, rev'
attachments:  'id, member_id, record_id, deleted_at, rev'
```

- 复合索引 `[member_id+kind+occurred_at]`、`[member_id+kind+measured_at]`：先按成员收窄、再按类型/时间排序，是 MVP 最热路径。
- 软删 `deleted_at` 进索引，便于同步时标记删除。

### 2.4 member_id 分区加密方案

- **记录级加密**（整条 `payload_ct` 加密），而非字段级：IV/GCM tag 开销低、实现简单；查询用明文索引列先收窄，再内存解密过滤（Spec §「先索引收窄再解密」，≤5000 条）。
- 每条记录加密时 `aad = utf8(id) || utf8(member_id)`，绑定身份与分区，防篡改。
- 查询解密流程（Repository 层）：
  1. UI 传过滤条件（domain + memberId + 时间窗/状态）；
  2. Dexie `where` 走明文复合索引，缩小候选集（索引不触密文）；
  3. 对候选逐行 `aeadDecrypt(DEK, iv, payload_ct, aad)`；
  4. 解密后 `Zod.parse` 得 typed 对象；若还需模糊匹配（L2 搜索）在内存倒排后过滤；
  5. 返回 `DecryptedRecord[]`。
- 写流程：`aeadEncrypt(DEK, utf8(JSON(payload)), aad)` → 得 `{iv, ciphertext}` → Dexie 事务写入索引列 + `payload_ct`。

## 3. OPFS 文件存储

### 3.1 路径约定

- OPFS 根目录：`health-vault/<vaultId>/`，单 Vault 时 `<vaultId>` 取本机常量（如 `'local'` 或设备标识）。
- 附件密文：`health-vault/<vaultId>/attachments/<attachmentId>.enc`。
- 文件写入用 OPFS `FileSystemFileHandle.createWritable()`；大文件也可走 `navigator.storage.getDirectory()` + `getFileHandle`。

### 3.2 存取接口（仅签名）

```ts
export interface AddAttachmentInput {
  memberId: string;
  recordId?: string | null;
  filename: string;
  mime: string;
  plaintext: Uint8Array; // 原始文件字节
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

// 写入：先算 sha256(plaintext) → AES-GCM 加密(DEK, 新 IV) → OPFS 写密文 → Dexie attachments.add(meta)
export function addAttachment(input: AddAttachmentInput): Promise<AttachmentMeta>;

// 读取：OPFS 读密文 → aeadDecrypt(DEK) → 校验 sha256 → 返回 meta + 明文
export function readAttachment(id: string): Promise<{ meta: AttachmentMeta; plaintext: Uint8Array }>;

// 删除：OPFS remove + Dexie 软删/硬删
export function deleteAttachment(id: string, hard?: boolean): Promise<void>;
```

### 3.3 与 Dexie 元数据关联

- OPFS 只存**密文字节**；所有可查询元数据（member_id / record_id / filename / mime / iv / sha256）在 `attachments` 表以明文索引列存储（符合 ADR-007 二分）。
- `record.payload_ct` 内以 `attachmentIds: string[]` 引用附件，解密后可知归属；删除病历时级联 `deleteAttachment`。
- 整文件单 IV/单文件 AES-GCM（架构文档 §：大文件单 IV）；超大文件（>数十 MB）分块加密留作阶段优化，MVP 不做。

## 4. Zod schema（各记录类型校验结构）

> 以下 schema 校验「写入前的明文载荷」（`payload_ct` 内的对象，或含少量明文索引字段）。UI 提交 → `Zod.parse` → 加密落库。所有时间字段为 epoch ms。

```ts
import { z } from 'zod';

// ---- 共用基 ----
export const memberId = z.string().uuid();
export const epochMs = z.number().int().positive();

// ---- 就诊安排 visit（visits 表）----
export const VisitState = z.enum(['pending', 'done', 'cancelled', 'missed']);
export const VisitInput = z.object({
  scheduledAt: epochMs,                       // 明文索引
  state: VisitState.default('pending'),        // 明文索引
  title: z.string().min(1),                    // 密文
  location: z.string().optional(),             // 密文
  doctor: z.string().optional(),               // 密文
  note: z.string().optional(),                 // 密文
  reminder: z.object({ enabled: z.boolean(), leadMin: z.number().int().nonnegative() }).optional(),
});

// ---- 用药 medication（medications 表）----
export const MedStatus = z.enum(['active', 'paused', 'ended']);
export const MedFrequency = z.enum(['qd', 'bid', 'tid', 'qn', 'weekly', 'asneeded', 'other']);
export const MedRoute = z.enum(['oral', 'iv', 'im', 'sc', 'topical', 'other']);
export const MedicationInput = z.object({
  status: MedStatus.default('active'),         // 明文索引
  startAt: epochMs,                            // 明文
  endAt: epochMs.optional(),                   // 明文
  name: z.string().min(1),                     // 密文
  dose: z.string().min(1),                     // 密文，如 "5mg"
  unit: z.string().optional(),
  frequency: MedFrequency,                      // 密文
  route: MedRoute.optional(),
  note: z.string().optional(),
});

// ---- 检验 lab（records.kind='lab'）----
export const LabInput = z.object({
  kind: z.literal('lab'),                       // 明文索引
  occurredAt: epochMs,                          // 明文索引
  testName: z.string().min(1),
  result: z.union([z.string(), z.number()]),
  unit: z.string().optional(),
  refRange: z.string().optional(),
  labName: z.string().optional(),
  note: z.string().optional(),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

// ---- 处方 prescription（records.kind='prescription'）----
export const PrescriptionInput = z.object({
  kind: z.literal('prescription'),              // 明文索引
  occurredAt: epochMs,                          // 明文索引
  drugName: z.string().min(1),
  spec: z.string().optional(),                  // 规格
  quantity: z.string().optional(),
  usage: z.string().optional(),                // 用法
  doctor: z.string().optional(),
  hospital: z.string().optional(),
  note: z.string().optional(),
  attachmentIds: z.array(z.string().uuid()).optional(),
});

// ---- 指标 metric（metrics 表）----
export const MetricKind = z.enum(['bp', 'glucose', 'weight', 'hr', 'spo2', 'temp', 'other']);
export const MetricInput = z.object({
  kind: MetricKind,                             // 明文索引
  measuredAt: epochMs,                          // 明文索引
  value: z.number(),                            // 单值指标（密文载荷）
  systolic: z.number().optional(),              // bp 专用
  diastolic: z.number().optional(),             // bp 专用
  unit: z.string().optional(),
  note: z.string().optional(),
}).refine(
  (d) => d.kind !== 'bp' || (d.systolic != null && d.diastolic != null),
  { message: 'bp 类型需提供 systolic/diastolic' },
);

// 病历其余 kind（outpatient/inpatient/imaging）复用下方通用结构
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

export const RecordInput = z.discriminatedUnion('kind', [LabInput, PrescriptionInput, RecordBaseInput]);
// 记录「类型」枚举（对应任务简述的五类；落库表映射见 §2.2，与表级 RecordDomain 区分）
export const RecordType = z.enum(['visit', 'medication', 'lab', 'prescription', 'metric']);
```

## 5. TS 类型与模块接口（仅签名与职责）

### 5.1 错误与状态类型

```ts
export type VaultStatus =
  | 'setup'      // 无 Vault：首次运行，需创建主口令并一次性展示恢复短语
  | 'locked'     // Vault 已存在，待输入主口令/恢复短语解锁
  | 'unlocking'  // 解锁进行中（PBKDF2 派生，UI 显示进度）
  | 'unlocked'   // 已解锁，DEK 驻内存
  | 'error';     // 解锁/操作出错，详情见 error 字段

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
  constructor(code: VaultErrorCode, message?: string);
}
```

### 5.2 Vault 模块函数签名（`src/crypto/vault.ts`）

```ts
// 首次运行建 Vault，返回一次性恢复短语供 UI 展示
export function setupVault(input: { password: string }): Promise<{ recoveryPhrase: string[] }>;

// 主口令解锁：派生 KEK_pwd → 解出 DEK 载入内存
export function unlockVault(password: string): Promise<void>;

// 恢复短语解锁：校验位 → 派生 KEK_rec → 解出 DEK
export function unlockWithRecoveryPhrase(words: string[]): Promise<void>;

// 锁定：丢弃内存 DEK 引用，广播多标签上锁
export function lockVault(): Promise<void>;

// 改口令：仅用新 KEK 重包 DEK，不重加密业务数据
export function changePassword(oldPassword: string, newPassword: string): Promise<void>;

// 已解锁时导出恢复短语（解密 mnemonic_ct）；未解锁抛 LOCKED
export function exportRecoveryPhrase(): Promise<string[]>;

// 当前是否已解锁（内存持有 DEK）
export function isUnlocked(): boolean;
```

### 5.3 记录 Repository 接口（`src/repositories/*.ts`，解密在读取侧）

```ts
// 表级领域（与 Dexie 表一一对应）；records 内部再按 payload.kind 细分
export type RecordDomain = 'visits' | 'medications' | 'records' | 'metrics';
// - visits:       就诊安排（visits 表）
// - medications:  用药计划（medications 表；其 med_doses 经 medicationId 展开，非独立领域）
// - records:      病历报告（records 表，kind ∈ lab/prescription/outpatient/inpatient/imaging）
// - metrics:      慢病指标（metrics 表）

export interface QueryFilter {
  memberId: string;
  domain: RecordDomain;
  fromAt?: number;
  toAt?: number;
  state?: string;     // visits/med_doses 状态过滤
  kind?: string;      // records/metrics 类型过滤
  limit?: number;     // 默认 ≤5000
}

// 写入：Zod 校验 → 加密 payload_ct → Dexie 事务；返回新 id
export function addRecord(domain: RecordDomain, input: unknown): Promise<string>;

// 查询：明文索引收窄 → 逐行解密 → Zod.parse → 返回 typed
export function queryRecords(filter: QueryFilter): Promise<unknown[]>;

// 局部更新：重加密 payload_ct（id/member_id/AAD 不变）
export function updateRecord(domain: RecordDomain, id: string, patch: unknown): Promise<void>;

// 删除：hard=true 物理删 + OPFS remove；否则软删 deleted_at（默认）
export function deleteRecord(domain: RecordDomain, id: string, hard?: boolean): Promise<void>;

// 附件（见 §3.2）
export function addAttachment(input: AddAttachmentInput): Promise<AttachmentMeta>;
export function readAttachment(id: string): Promise<{ meta: AttachmentMeta; plaintext: Uint8Array }>;
export function deleteAttachment(id: string, hard?: boolean): Promise<void>;
```

> 实现提示（非本轮范围）：Repository 内部调用 `src/crypto/vault` 的 `aeadEncrypt/aeadDecrypt` 与内存 DEK；切勿在 Repository 直接碰 HTTP/UI 对象（依赖方向 page→service→repository/platform）。

## 6. 与前端数据流（Zustand）

### 6.1 Store 设计（`src/stores/vaultStore.ts`）

```ts
interface VaultStore {
  status: VaultStatus;            // setup|locked|unlocking|unlocked|error
  currentMemberId: string | null;
  members: MemberSummary[];       // 仅展示所需明文（id/display_name/relationship）
  error: VaultError | null;
  busy: boolean;

  unlock: (password: string) => Promise<void>;
  unlockByPhrase: (words: string[]) => Promise<void>;
  lock: () => Promise<void>;
  switchMember: (id: string) => void;
  refreshMembers: () => void;     // 订阅 Dexie liveQuery
}

// 注意：status 不含 `consent` 态。他人成员未知情同意不是全局 Vault 状态，
// 而是在写入该成员记录时由 addRecord 抛 VaultError(CONSENT_REQUIRED)（AC-17）；
// 成员级的 consent_at 由 members 表明文承载，UI 据此引导补授权。
// 首次运行（无 Vault）status='setup'，UI 展示「创建主口令 + 一次性恢复短语」流程，
// 之后置为 'unlocked'；已存在 Vault 未解锁为 'locked'。
```

### 6.2 调用约定 / 异步加载 / 错误态

- **解锁**：页面调用 `vaultStore.unlock(pwd)` → `unlockVault` → 成功置 `status='unlocked'`、`refreshMembers()` 经 `Dexie.liveQuery` 订阅成员；失败置 `error=VaultError(WRONG_PASSWORD)` 并 `status='error'`，UI 行内提示。
- **记录加载**：组件用 Repository 封装的 `useLiveRecords(domain, memberId)` hook，内部 `Dexie.liveQuery` → `queryRecords` 解密 → 暴露 `{ data, loading, error }`；先索引收窄再解密，避免一次性全量解密。
- **写入/更新**：表单提交 → `Zod.parse`（前端即时校验）→ `addRecord/updateRecord` → liveQuery 自动刷新 UI。
- **锁定广播**：`lockVault` 经 `BroadcastChannel('health-vault')` 发 `lock`，其余标签监听后置 `status='locked'`、清空 `members`，防止多标签各持 DEK（W-12）。
- **错误态**：解密失败（`DECRYPT_FAILED`）进入错误边界/Toast，不静默吞掉；他人成员缺知情同意时 `addRecord` 抛 `CONSENT_REQUIRED`（AC-17），UI 引导补授权。
- **自动锁定**：`visibilitychange` 隐藏超阈值（可配置）→ 调 `lock()`。

## 7. 阶段3 同步缝（前瞻，非本轮实现）

- `repositories/` 已留 `rev/updated_at/device_id/dirty` 字段；阶段3 以「配置级替换」接入 BaaS（CloudBase/PocketBase），客户端加密后再传，服务端永见不到明文。
- 同步冲突以 `rev`/最后写胜或按成员合并，具体策略阶段3 定。

## 8. 开放问题 / 待架构师确认

1. `<vaultId>` 在单 Vault 下是否固定为常量 `'local'`，还是用设备指纹派生（影响 OPFS 路径与跨端迁移）？
2. `members.display_name` 当前明文（切换器需要）；是否改为「密文 + 解锁后解密展示」以进一步收敛元数据暴露？需权衡首屏体验。
3. 恢复短语「再次导出」采用 `mnemonic_ct`（DEK 加密）方案是否通过安全评审？
4. 超大附件（>数十 MB）分块加密策略是否纳入 MVP，还是阶段优化？
5. 自动锁定默认阈值（建议 5 分钟）与是否默认开启，等 UX 决议。

---

### P0 门禁自检

- [x] 密码学仅用 Web Crypto 标准：`AES-GCM` / `PBKDF2(SHA-256)` / `HKDF(SHA-256)`（标准 KDF），无自创/弱算法。
- [x] 全文无 emoji。
- [x] 本文档为纯技术设计，不涉配色（无紫粉）。
- [x] 无硬编码 hex 字面量（除品牌 token 不在本文档出现）。
- [x] 不含任何 CSS/动效（无 bouncy easing）。
- [x] 本轮仅设计文档 + TS 接口签名，未实现任何逻辑、未触碰 UI/组件（归前端工程师）。
