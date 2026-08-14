# Platform-Adapter 接口规范与 Web→Mini 迁移排期（PLATFORM-ADAPTER-SPEC）

> 作者：架构师（team=`mvp-tech-stack-f799`，常驻不解散）
> 日期：2026-08-13
> 关联：`WECHAT-MINIPROGRAM-ADAPTATION.md`（§4 推荐方案）、`STORAGE-DESIGN.md`（§5 接口签名）、`FRONTEND-SPEC.md`（§6 契约）、`ARCHITECTURE.md`、`MEMORY.md`「微信小程序端决策」
> 性质：**纯设计文档**。仅给出接口签名草案、分层契约与排期，**不含任何实现代码**（无函数体、无业务逻辑）。
> 决策依据（杨总 2026-08-13 拍板）：① 真·小程序 Runtime 全功能（非 H5/WebView 降级）；② Taro 编译基座 + Adapter 分层；③ Web 端先落地，小程序端后做。

---

## 0. 设计目标与原则

- **domain 跨端复用**：类型/Zod、Vault 信封逻辑、Repository/Vault 模块公开签名、`useVaultStore`/`useLiveRecords` 契约、设计 token 语义全部跨端不变。
- **platform 按端切换**：所有「碰平台能力」的代码收敛到 5 个 adapter 接口之后，Web 与 Mini 各提供一套实现。
- **零重复**：Web 端 adapter 实现是对既有 Dexie/Web Crypto/React Router/Recharts 的薄封装；Mini 端 adapter 是新实现。domain 层不感知差异。
- **契约承接**：STORAGE-DESIGN §5 的 `Repository`/`Vault` 公开签名与 FRONTEND-SPEC §6 的 store/hook 形状，是跨平台稳定契约，本规范不改动它们，只在它们「内部」注入 adapter。

---

## 1. 分层与依赖方向

```
UI 层（分端）
  Web:  React + shadcn(Radix) + Recharts + lucide-react
  Mini: Taro 组件 + Canvas(ECharts) + iconfont
      │ 仅消费，不直接碰平台
      ▼
Store / Hook 层（跨端，形状不变）
  useVaultStore{status,currentMemberId,members,error,busy}
  useLiveRecords(domain, memberId){data,loading,error}
      │ 仅消费，不直接碰平台
      ▼
Domain 服务层（跨端，纯逻辑）
  vault.ts（信封/KEK/DEK/BIP39/AAD）   repositories/*.ts（先索引收窄再解密）
      │ 只依赖下方 adapter 接口（不写平台 API）
      ▼
Platform-Adapter 层（按端切换，本规范定义）
  IStorageAdapter  ICryptoProvider  IRouter  IChart  IPlatform
      │
      ├─ Web 实现：Dexie+OPFS / Web Crypto / React Router / Recharts / 空 IPlatform
      └─ Mini 实现：wx storage+云 / crypto-es / Taro Router / Canvas / wx.login·pay·share
```

> 依赖方向严格单向：UI → Store → Domain → Adapter → 平台。domain 与 adapter 之间以**依赖注入**解耦（Web/Mini 在启动期各自 `registerAdapters()`）。

---

## 2. 五个 Adapter 接口（TypeScript 签名草案）

> 仅签名（方法名 / 参数 / 返回 / 异常）。不写实现。复用 STORAGE-DESIGN §5 既有类型（`VaultStatus`/`VaultErrorCode`/`VaultError`/`RecordDomain`/`QueryFilter`/`AddAttachmentInput`/`AttachmentMeta`/`AeadResult`）与 FRONTEND-SPEC §6 契约。

### 2.0 共享基础类型

```ts
// 卸载订阅句柄（各 adapter 的 subscribe/onX 统一返回）
export type Unsubscribe = () => void;

// 承接 STORAGE-DESIGN §2.2 的 8 张表
export type StorageTable =
  | 'vault' | 'members' | 'records' | 'visits'
  | 'medications' | 'med_doses' | 'metrics' | 'attachments';

// 原始行（明文索引列 + payload_ct 等，未解密的业务对象在 domain 层 parse）
export interface StoredRow {
  id: string;
  [field: string]: unknown;
}

// 承接 STORAGE-DESIGN §5.3 QueryFilter 的索引范围（domain 层已收窄后下传）
export interface QueryRange {
  op: '=' | '>' | '>=' | '<' | '<=' | 'between';
  value?: unknown;
  from?: unknown;
  to?: unknown;
}
```

### 2.1 IStorageAdapter（承接 Repository 底层 IO）

承接 `STORAGE-DESIGN §2/§3` 的 Dexie 表读写、索引查询、`liveQuery` 订阅、OPFS 大文件。

```ts
export interface IStorageAdapter {
  // 单行写入（承接 Dexie put；Repository 已先加密 payload_ct）
  put(table: StorageTable, row: StoredRow): Promise<void>;

  // 单行读取（承接 Repository 解密前的取行）
  get<T extends StoredRow = StoredRow>(table: StorageTable, id: string): Promise<T | undefined>;

  // 索引范围查询（承接 Repository「先索引收窄」；不含密文解密）
  query(table: StorageTable, index: string, range?: QueryRange): Promise<StoredRow[]>;

  // 物理删除（软删由 domain/Repository 层以 deleted_at 实现）
  remove(table: StorageTable, id: string): Promise<void>;

  // 变更订阅（承接 Dexie.liveQuery，驱动 useLiveRecords 的 data 刷新）
  subscribe(table: StorageTable, onChange: (rows: StoredRow[]) => void): Unsubscribe;

  // 大文件写入（承接 OPFS addAttachment；path 即 STORAGE-DESIGN 的 opfs_path）
  writeFile(path: string, bytes: Uint8Array): Promise<void>;

  // 大文件读取（承接 OPFS readAttachment）
  readFile(path: string): Promise<Uint8Array>;

  // 大文件删除（承接 OPFS deleteAttachment）
  deleteFile(path: string): Promise<void>;

  // 批量事务（承接 Dexie transaction；fn 内复用同一 adapter 实例）
  transaction<T>(fn: (tx: IStorageAdapter) => Promise<T>): Promise<T>;
}
```

异常：`StorageError`（见 §2.6），码 `NOT_FOUND` / `QUOTA_EXCEEDED` / `IO_ERROR` / `TX_CONFLICT`。

#### 2.1.1 Mini 实现说明（云开发落点，杨总 2026-08-13 09:31 拍板）

Mini 端 `IStorageAdapter` 落点 = **微信云开发（CloudBase）**：云数据库（集合）+ 云存储 + 云函数。与 Web 端 Local-first（Dexie+OPFS）经本接口统一，两端调用 shape 不变。

- **云数据库集合**（承接 `STORAGE-DESIGN §2` 的 8 表，集合名 ↔ 表名一一映射）：

  | 集合名 | 对应表 | 关键字段（明文索引列 + payload_ct 等） |
  | --- | --- | --- |
  | `vault` | vault | id / member_id / kms_ct / created_at |
  | `members` | members | id / name / relation / created_at |
  | `records` | records | id / member_id / kind / payload_ct / idx_date / deleted_at |
  | `visits` | visits | id / member_id / payload_ct / idx_date |
  | `medications` | medications | id / member_id / payload_ct / idx_date |
  | `med_doses` | med_doses | id / medication_id / payload_ct / idx_time |
  | `metrics` | metrics | id / member_id / payload_ct / idx_date |
  | `attachments` | attachments | id / record_id / cloud_key(原 opfs_path) / meta_ct |

- **云存储**（承接 OPFS 大文件）：报告 PDF / 检验图片上传至云存储桶，集合中 `cloud_key` 字段存云存储 fileID；`writeFile`/`readFile`/`deleteFile` 映射为云存储上传/下载/删除。
- **云函数承接点**：Vault 恢复短语二次校验、配额/权限控制在云函数侧做服务端校验；**加密仍在客户端 `crypto-es` 完成，主密钥/DEK 不下云**，云函数不持有明文密钥。
- **订阅**：`subscribe` 经云数据库实时推送（watch）驱动 `useLiveRecords` 刷新（替代 Dexie.liveQuery）。

### 2.2 ICryptoProvider（承接 Vault 与 aead 的密码学原语）

承接 `STORAGE-DESIGN §1.2/§1.3/§1.4` 的 `AES-GCM`/`PBKDF2(SHA-256)`/`HKDF(SHA-256)`/`BIP39`/`crypto.getRandomValues`/`crypto.randomUUID`。domain 的 `vault` 模块只调本接口，不写平台 API。

```ts
export interface ICryptoProvider {
  // 随机数（承接 crypto.getRandomValues；盐/IV/熵来源）
  randomBytes(length: number): Uint8Array;

  // UUID（承接 crypto.randomUUID；主键 id）
  randomUUID(): string;

  // 对称加密（承接 STORAGE-DESIGN §1.3 aeadEncrypt，AES-GCM，12 字节随机 IV）
  aeadEncrypt(key: CryptoKey, plaintext: Uint8Array, aad?: Uint8Array): Promise<AeadResult>;

  // 对称解密（承接 aeadDecrypt；aad 须与加密时一致）
  aeadDecrypt(key: CryptoKey, iv: Uint8Array, ciphertext: Uint8Array, aad?: Uint8Array): Promise<Uint8Array>;

  // 口令派生 KEK（承接 PBKDF2(SHA-256, salt, N)；N=600000 基线）
  deriveKeyPbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey>;

  // 恢复短语派生 KEK（承接 HKDF-SHA256(seed, info)；info="health-vault/recovery-kek"）
  deriveKeyHkdf(seed: Uint8Array, info: string): Promise<CryptoKey>;

  // 导入原始 AES 密钥（承接 importKey('raw', bits, {extractable:false})）
  importAesKey(raw: Uint8Array): Promise<CryptoKey>;

  // 恢复短语 → 种子（承接 BIP39 PBKDF2(mnemonic,"mnemonic"+passphrase,2048,SHA-512)）
  mnemonicToSeed(words: string[]): Promise<Uint8Array>;

  // 生成恢复短语（承接 BIP39：熵→校验位→11bit 分组→2048 词表；12/24 词）
  generateMnemonic(entropy: Uint8Array): string[];

  // 校验恢复短语（承接 BIP39 校验位；失败早返回）
  validateMnemonic(words: string[]): boolean;
}
```

异常：`CryptoError`（见 §2.6），码 `DERIVE_FAILED` / `DECRYPT_FAILED` / `INVALID_MNEMONIC` / `RNG_UNAVAILABLE`。domain 的 `vault.ts` 将 `CryptoError`/`StorageError` 映射为既有 `VaultError`（`WRONG_PASSWORD`/`DECRYPT_FAILED`/`INVALID_RECOVERY_PHRASE`/`VAULT_CORRUPTED` 等，`STORAGE-DESIGN §5.1`）。

### 2.3 IRouter（承接导航）

承接 `FRONTEND-SPEC §3.1` 路由表（`/`、`/records`、`/records/:id`、`/meds`、`/metrics`、`/members`、`/settings`、全局 `LockGate`/`GlobalSearch`）。Web 用 React Router，Mini 用 Taro Router。

```ts
// 与 FRONTEND-SPEC §3.1 路径一一对应（Mini 在 app.config 声明同构路由）
export type RouteName =
  | 'home' | 'records' | 'recordDetail'
  | 'meds' | 'metrics' | 'members' | 'settings';

export interface NavigateOptions {
  replace?: boolean;
  params?: Record<string, string>;   // 路径参数（如 recordId）
  query?: Record<string, string>;    // 查询串
}

export interface IRouter {
  // 跳转（承接 React Router navigate / Taro navigateTo）
  navigate(name: RouteName, options?: NavigateOptions): void;

  // 返回（承接 React Router navigate(-1) / Taro.navigateBack）
  back(): void;

  // 当前路由快照（承接 useLocation 供 layout/高亮）
  currentRoute(): { name: RouteName; params: Record<string, string>; query: Record<string, string> };

  // 路由变化订阅（承接 useLocation 副作用；驱动 TabBar aria-current）
  onRouteChange(cb: (route: { name: RouteName }) => void): Unsubscribe;
}
```

异常：`RouterError`（见 §2.6），码 `ROUTE_NOT_FOUND` / `NAVIGATION_BLOCKED`。

### 2.4 IChart（承接 TrendChart）

承接 `FRONTEND-SPEC §4.1` 趋势图规范（正常区间 band + 超范围红点 + 阈值线 + X 轴 mono 日期 + `role="img"`/`aria-label`）。几何计算跨端共用；渲染按端切换（Web: SVG/Recharts，Mini: Canvas/ECharts）。

```ts
export interface TrendPoint { x: number; value: number; bad?: boolean; }
export interface TrendSeries { points: TrendPoint[]; colorVar?: string; }
export interface TrendChartSpec {
  width: number; height: number;            // viewBox（首页 320×140 / metrics 640×200）
  series: TrendSeries[];                    // 单线或双线（血压）
  band?: { from: number; to: number };      // 正常区间矩形
  threshold?: number;                       // 阈值线
  xLabels?: string[];                       // X 轴日期（mono）
  ariaLabel: string;                        // role="img" 文本替代
}

// 跨端共用的几何结果（不依赖平台，纯计算）
export interface TrendGeometry {
  linePaths: string[];       // 各序列 SVG path（Mini 侧可转 canvas 指令）
  bandRect: { x: number; y: number; w: number; h: number } | null;
  thresholdY: number | null;
  dotBad: { x: number; y: number }[];
}

export interface IChartRenderer {
  drawTrend(spec: TrendChartSpec): void;     // 实际绘制到平台画布/容器
  clear(): void;
}

export interface IChart {
  // 纯几何计算（承接 FRONTEND-SPEC §4.1 useTrendGeometry，跨端共用）
  computeGeometry(spec: TrendChartSpec): TrendGeometry;
  // 取得绑定到具体画布/容器的渲染器（Web: SVG 节点；Mini: Canvas 2D）
  createRenderer(target: ChartTarget): IChartRenderer;
}

export type ChartTarget = 'svg' | 'canvas';
```

异常：`ChartError`（见 §2.6），码 `INVALID_SPEC` / `RENDER_FAILED`。

### 2.5 IPlatform（新增小程序专属能力）

当前 Web 栈**无此层**；真小程序需 `wx.login`/`wx.requestPayment`/`onShareAppMessage`。Web 端提供等价空实现或 Web 替代（如复制链接代替分享卡片）。

```ts
export interface WeChatLoginResult { code: string; openid?: string; unionid?: string; }
export interface PaymentParams {
  timeStamp: string; nonceStr: string; package: string;
  signType: string; paySign: string;          // 由后端（云函数）下发
}
export interface SharePayload { title: string; path: string; imageUrl?: string; }

export interface IPlatform {
  readonly platform: 'web' | 'mini';

  // 登录（承接 wx.login → code；Web 端返回空/匿名标识）
  login(): Promise<WeChatLoginResult>;

  // 支付（承接 wx.requestPayment；params 由后端/云函数下发）
  requestPayment(params: PaymentParams): Promise<void>;

  // 配置分享（承接 onShareAppMessage）
  configureShare(payload: SharePayload): void;

  // 分享触发订阅（承接小程序分享卡片点击）
  onShare(cb: (payload: SharePayload) => void): Unsubscribe;

  // 通用能力（Web 给等价实现；Mini 接 wx.*）
  clipboard?: { write(text: string): Promise<void> };
}
```

异常：`PlatformError`（见 §2.6），码 `LOGIN_FAILED` / `PAY_CANCELLED` / `PAY_FAILED` / `SHARE_DENIED` / `UNSUPPORTED`。

### 2.6 共享异常类型

```ts
export type StorageErrorCode = 'NOT_FOUND' | 'QUOTA_EXCEEDED' | 'IO_ERROR' | 'TX_CONFLICT';
export class StorageError extends Error { code: StorageErrorCode; constructor(code: StorageErrorCode, message?: string); }

export type CryptoErrorCode = 'DERIVE_FAILED' | 'DECRYPT_FAILED' | 'INVALID_MNEMONIC' | 'RNG_UNAVAILABLE';
export class CryptoError extends Error { code: CryptoErrorCode; constructor(code: CryptoErrorCode, message?: string); }

export type RouterErrorCode = 'ROUTE_NOT_FOUND' | 'NAVIGATION_BLOCKED';
export class RouterError extends Error { code: RouterErrorCode; constructor(code: RouterErrorCode, message?: string); }

export type ChartErrorCode = 'INVALID_SPEC' | 'RENDER_FAILED';
export class ChartError extends Error { code: ChartErrorCode; constructor(code: ChartErrorCode, message?: string); }

export type PlatformErrorCode = 'LOGIN_FAILED' | 'PAY_CANCELLED' | 'PAY_FAILED' | 'SHARE_DENIED' | 'UNSUPPORTED';
export class PlatformError extends Error { code: PlatformErrorCode; constructor(code: PlatformErrorCode, message?: string); }
```

> 映射纪律：adapter 抛上述 `*Error`；**domain 层（vault.ts / repositories）将其翻译为既有 `VaultError`（STORAGE-DESIGN §5.1）**，保证 UI/Store 契约（`FRONTEND-SPEC §6.3` 的 `WRONG_PASSWORD`/`DECRYPT_FAILED`/`CONSENT_REQUIRED`）在两端完全一致。

---

## 3. 与既有契约的承接关系

| 既有契约（来源） | 跨端稳定性 | 本规范的承接方式 |
| --- | --- | --- |
| `Repository` 签名：`addRecord`/`queryRecords`/`updateRecord`/`deleteRecord`（STORAGE-DESIGN §5.3） | **完全不变** | 公开签名跨端复用；其内部由「直接调 Dexie/Web Crypto」改为「调 `IStorageAdapter`/`ICryptoProvider`」。UI/Store 无感。 |
| `Vault` 签名：`setupVault`/`unlockVault`/`unlockWithRecoveryPhrase`/`lockVault`/`changePassword`/`exportRecoveryPhrase`/`isUnlocked`（§5.2） | **完全不变** | 信封逻辑跨端复用；内部 `crypto.subtle` 调用替换为 `ICryptoProvider`。`VaultError` 码不变。 |
| `useVaultStore{status,currentMemberId,members,error,busy}` + 动作（FRONTEND-SPEC §6.1） | **形状不变** | Mini 沿用同一 hook 形状；`unlock` 等动作仍调 domain `unlockVault`，底层走 Mini 的 `ICryptoProvider`/`IStorageAdapter`。 |
| `useLiveRecords(domain, memberId){data,loading,error}`（§6.2） | **形状不变** | Mini 沿用同一 hook 形状；内部 `Dexie.liveQuery` 替换为 `IStorageAdapter.subscribe`。`RecordDomain` 四值（`records/visits/medications/metrics`）不变。 |
| `VaultError → UI` 映射（§6.3） | **不变** | adapter 异常统一翻译为 `VaultError`，映射表两端通用。 |
| `Zod` schema（STORAGE-DESIGN §4） | **完全不变** | 直接跨端 import，无平台依赖。 |
| 路由表/页面 IA（FRONTEND-SPEC §3） | **不变** | `RouteName` 七值同构；Mini 在 `app.config` 声明相同页面。 |

> 结论：**对 UI/前端工程师而言，Mini 端的调用方式与 Web 端完全一致**，差异全部封在 adapter 实现内。

---

## 4. Web → Mini 迁移排期

原则：Web 先行落地（杨总决策③）；在 Web 阶段即预埋 adapter 接缝，使 domain 从一开始就平台无关，Mini 阶段只补实现、不复用重写 domain。

### 阶段 0 · Web 端落地（现有栈，优先）

| 项 | 内容 |
| --- | --- |
| 目标 | 按 `ARCHITECTURE.md` 阶段 2–4 完成 Web 端 MVP（设计系统 / 核心模块 / 联调），并**在 domain 层预埋 adapter 接缝** |
| 产出物 | ① 可 `npm run build` 的 Web 应用（PWA）；② 实现 `IStorageAdapter`(Dexie+OPFS)、`ICryptoProvider`(Web Crypto)、`IRouter`(React Router)、`IChart`(Recharts/手写 SVG) 的 **Web 实现**（薄封装既有代码）；③ `IPlatform` 的 **Web 空实现**（platform='web'，login 返回匿名、share 降级为复制链接）；④ `registerAdapters()` 注入点 |
| 依赖 | 解除沙箱 `npm install` 阻塞（需联网/不限流或国内镜像 `npmmirror`，见 MEMORY.md 环境阻塞） |
| 准入 | 脚手架已就绪（`ARCHITECTURE.md` 阶段 1 已交付） |
| 准出 | Web 端全功能跑通 + P0 门禁绿 + domain 层零直接平台 API 调用（grep 验证仅经 adapter） |

### 阶段 1 · 引入 Taro 编译基座

| 项 | 内容 |
| --- | --- |
| 目标 | 建立可编译进微信小程序的 Taro 工程，复用同一 `src/` domain 与 store |
| 产出物 | ① Taro 工程配置（多端 target：mini + 可选 h5）；② `app.config` 声明与 §3 同构的 7 路由；③ 设计 token 重映射为 WXSS 变量（颜色/间距/圆角/动效值 + 四态主题，复用语义）；④ 构建两条流水线（Web / Mini） |
| 依赖 | 阶段 0 的 domain（已平台无关）、token 语义定义 |
| 准入 | 阶段 0 准出 |
| 准出 | Taro 工程可编译出小程序包（空壳页面通过微信开发者工具预览），token 在真机/模拟器正确呈现四态 |

### 阶段 2 · Adapter 实现（Mini）

| 项 | 内容 |
| --- | --- |
| 目标 | 补齐 5 个 adapter 的 Mini 实现，domain 零改动 |
| 产出物 | ① `IStorageAdapter`(Mini)：微信云开发（CloudBase 云数据库集合 + 云存储 + 云函数，映射 STORAGE-DESIGN §2 表与 OPFS 路径，详见 §2.1.1）；② `ICryptoProvider`(Mini)：`crypto-es`（AES-GCM/PBKDF2/HKDF/BIP39）+ `wx.getRandomValues` 兜底；③ `IRouter`(Mini)：Taro Router；④ `IChart`(Mini)：Canvas 2D / ECharts-for-weixin（复用 `computeGeometry`）；⑤ `IPlatform`(Mini)：`wx.login`/`wx.requestPayment`/`onShareAppMessage`；⑥ Mini 版 `registerAdapters()` |
| 依赖 | 阶段 1 的 Taro 基座 + 阶段 0 的 adapter 接口定义（本规范 §2） |
| 准入 | 阶段 1 准出 |
| 准出 | Mini 端 Vault 建库/解锁/读写/附件 端到端跑通（加密语义与 Web 一致，可互认 DEK 密文） |

### 阶段 3 · Mini 页面映射

| 项 | 内容 |
| --- | --- |
| 目标 | 将 7 页面 + `LockGate` + `GlobalSearch` 落地为 Taro 页面/组件，UI 层重写（shadcn→Taro 原生） |
| 产出物 | ① `ui/`：Taro 原生基础组件（Button/Card/Dialog/Switch/...）复用 token 与 cva 思路；② 7 页面 + `LockGate` + `GlobalSearch` 的 Taro 实现；③ 图标：lucide-react → iconfont/图片；④ Zustand store + `useVaultStore`/`useLiveRecords` 沿用（形状不变） |
| 依赖 | 阶段 2 的 Mini adapter + 阶段 0 的页面 IA/组件规范（FRONTEND-SPEC §2/§3） |
| 准入 | 阶段 2 准出 |
| 准出 | Mini 端全页面可导航、视觉与 Web 对齐（四态主题一致）、a11y 角色保留 |

### 阶段 4 · 联调与发布

| 项 | 内容 |
| --- | --- |
| 目标 | 跨端一致性校验与小程序发版 |
| 产出物 | ① 两端数据互通验证（同一 Vault 在 Web/Mini 互解锁）；② P0 门禁回归（两端）；③ 小程序提审素材与隐私协议；④ 上线与监控 |
| 依赖 | 阶段 3 全部页面 |
| 准入 | 阶段 3 准出 |
| 准出 | 小程序审核通过、生产可用 |

### 依赖关系图

```
阶段0 Web落地 ──► 阶段1 Taro基座 ──► 阶段2 Adapter(Mini) ──► 阶段3 页面映射 ──► 阶段4 联调发布
   │                  │                    │
   └─ adapter 接口定义(本规范§2) 同时被 0/2 使用
   └─ domain 平台无关化在阶段0完成，1/2/3 直接受益
```

---

## 5. 复用边界标注（直接复用 vs 重写）

| 现有交付物 | 类别 | 处置 | 说明 |
| --- | --- | --- | --- |
| `src/types/*` + Zod schema（STORAGE-DESIGN §4 / FRONTEND-SPEC §4） | 类型/校验 | **直接复用（零改）** | 纯 TS，无平台依赖 |
| `vault.ts` 信封逻辑（KEK/DEK/BIP39/AAD/明文索引·密文载荷二分） | 加密逻辑 | **直接复用（仅内部改调 ICryptoProvider）** | 算法与字段语义不变 |
| `repositories/*.ts` 公开签名（STORAGE-DESIGN §5.3） | 存储契约 | **直接复用（仅内部改调 IStorageAdapter）** | 对外 API 不变 |
| `Vault` 模块公开签名（§5.2）+ `VaultError` | 加密契约 | **直接复用** | 异常码与 UI 映射不变 |
| `useVaultStore` / `useLiveRecords` 形状（FRONTEND-SPEC §6） | Store/Hook 契约 | **直接复用（形状不变）** | Mini 沿用同形状，底层走 Mini adapter |
| 设计 token 语义（颜色/间距/圆角/动效值 + 四态主题） | 设计系统 | **直接复用（语义/值不变，仅重映射为 WXSS 变量）** | 概念与取值跨端通用 |
| 路由表 / 页面 IA（FRONTEND-SPEC §3） | 前端规范 | **直接复用（结构不变）** | `RouteName` 七值同构 |
| `ARCHITECTURE.md` 分层与接口契约 | 架构 | **直接复用（演进为 Adapter 分层）** | 边界一致 |
| UI 组件（shadcn / Radix + cva） | UI 层 | **重写（Mini 用 Taro 原生组件）** | Radix 强依赖 DOM/Portal |
| 存储实现（Dexie + OPFS） | 存储 | **重写（Mini 端落点=微信云开发 CloudBase 云数据库+云存储，经 IStorageAdapter 统一）** | 经 IStorageAdapter 接口 |
| 加密实现（原生 Web Crypto） | 加密 | **重写（Mini 用 crypto-es）** | 经 ICryptoProvider 接口 |
| 图表实现（Recharts / 手写 SVG） | 图表 | **重写渲染（Mini 用 Canvas/ECharts）** | 几何计算 `computeGeometry` 复用 |
| 路由实现（React Router） | 路由 | **重写（Mini 用 Taro Router）** | 经 IRouter 接口 |
| 图标（lucide-react 内联 SVG） | 图标 | **重写（Mini 用 iconfont/图片）** | API 概念可复用 |
| PWA（`vite-plugin-pwa`） | 形态 | **仅 Web；Mini 不适配** | 小程序自有分包/更新机制 |

---

## 6. 风险与开放问题

1. **环境阻塞**（高优先）：沙箱 `npm install` 解析挂起，依赖未装；需联网/不限流或国内镜像才能 build 校验（MEMORY.md）。阶段 0 的准出依赖此解除。
2. **Mini 端加密语义一致性**：`crypto-es` 与 Web Crypto 的 `AES-GCM`/`PBKDF2`/`HKDF` 参数（IV 长度、tag、迭代次数 600000）必须逐一对齐，否则两端 Vault 互不可认——阶段 2 准出须做互认验证。
3. **云开发选型（已决策 = 微信云开发 CloudBase）**：杨总 2026-08-13 09:31 拍板 Mini 端 `IStorageAdapter` 落点 = 云数据库 + 云存储 + 云函数（详见 §2.1.1）。新增风险：云函数冷启动延迟、云开发配额/计费、隐私合规（健康数据上云需合规说明）、跨端数据一致性（Web 本地 Dexie 与 Mini 云开发当前为独立 Vault，暂不做实时跨端同步，阶段 4 联调时再定互通策略）。
4. **小程序包体积**：OPFS 大附件在 Mini 走云存储，避免主包/分包体积超限（2MB 主包、20MB 分包）。
5. **`IPlatform` 范围**：当前仅 login/pay/share；若后续要消息订阅、扫一扫等，可在此接口增量扩展，不影响其余四接口。

---

### P0 门禁自检

- [x] 全文无 emoji。
- [x] 无紫粉渐变（纯技术性文档，无配色渲染）。
- [x] 无硬编码 hex 字面量（仅引用 token 名称/语义，未出现任何色值字面值）。
- [x] 无 bouncy easing（纯文档，无 CSS/动效）。
- [x] shadcn 风格遵循：延续 handoff 文档的结构化、token 优先表述；仅签名草案，无实现代码。

> 团队纪律：`mvp-tech-stack-f799` 常驻不解散；架构师待命，不发 shutdown_request / 未 TeamDelete。

## 总监验收签字（2026-08-13）

- 验收人：项目总监（team-lead @ mvp-tech-stack-f799）
- 结论：**PASS**。文档逐项核验成立：
  1. 5 个 adapter 接口均给出**完整 TS 签名草案**（非空壳）：IStorageAdapter(9 方法，承接 Repository 底层 IO/OPFS)、ICryptoProvider(11 方法，承接 Vault+aead 原语)、IRouter(4 方法，承接七路由)、IChart(computeGeometry 跨端共用 + createRenderer 渲染切换)、IPlatform(4 方法 + clipboard，新增 wx.login/pay/share) + 5 类共享异常类型。
  2. **契约承接表（§3）准确**：Repository/Vault/useVaultStore/useLiveRecords/VaultError→UI/Zod/路由 IA 跨端形状不变的论断成立，与 STORAGE-DESIGN §5 / FRONTEND-SPEC §6 既有契约一致；差异确全封在 adapter 实现内。
  3. **Web→Mini 五阶段排期（§4）合理**：阶段0 Web落地预埋接缝→1 Taro基座→2 Adapter(Mini)→3 页面映射→4 联调发布，每阶段含产出物/依赖/准入准出，与杨总「Web 先落地」决策对齐。
  4. **复用边界（§5）标注准确**：types+Zod/domain加密/Repository+Vault签名/Store-Hook形状/token语义/路由IA 直接复用；UI/存储/加密/图表/路由实现/图标 重写，PWA 仅 Web。
  5. **风险识别（§6）到位**：npm install 阻塞、Mini 加密互认、云开发选型待确认、包体积、IPlatform 扩展——均已标注责任与触发时机。
- P0 门禁：架构师自检全绿（无 emoji/无紫粉/无硬编码 hex/无 bouncy easing/shadcn 风格），总监复核无误。
- 待解除：沙箱 npm install 阻塞（阶段0 准出的硬依赖）。镜像重试(task 6CnltC)进行中，结果回传后推进 Web 端落地。

## 云开发选型更新（2026-08-13 09:31，杨总拍板）

- 杨总两项拍板：① Mini 端用微信云开发（CloudBase）；② 需要完整微信小程序功能（与既有「真·Runtime 全功能」决策一致）。
- 本次更新（由总监补位完成：架构师 agent 标记 completed 但文档编辑未生效，已透明核查并补做）：
  - §2.1 新增「2.1.1 Mini 实现说明」：云数据库 8 集合 ↔ `STORAGE-DESIGN §2` 八表映射、云存储承接 OPFS、云函数承接点（加密仍在客户端 `crypto-es`，密钥不下云）、`subscribe` 经云数据库实时推送。
  - §4 阶段2 产出物落点明确为云开发（与 §2.1.1 一致）。
  - §5 复用边界存储行改为「Mini 端落点=微信云开发 CloudBase」。
  - §6 风险第3项标记「已决策=微信云开发」，补充云函数冷启动/配额/隐私合规/跨端一致性新风险。
- 决策已同步固化至 MEMORY.md「微信小程序端决策」段。
- P0 门禁复核：无 emoji/紫粉/硬编码 hex/bouncy easing，仍全绿。
