# 拍照上传 + AI 识别录入 功能 Spec / 设计文档

> 版本：v1（2026-08-14）
> 决策锁定：WebRTC 点对点连通 + 拍照后 AI 识别写库字段 + 腾讯混元视觉（Netlify Function 桥接、密钥服务端）
> 作者：MVP 专家团总监

## 一、需求与已拍板决策

| 项 | 决策 |
|---|---|
| 跨端连通方式 | WebRTC 点对点（PeerJS 免费云信令）；手机作桌面已解锁会话的「远程摄像头」 |
| 照片去向 | 拍照 → AI 识别 → 提取结构化信息 → 写入对应数据库字段（medications / metrics / records） |
| AI 后端 | 腾讯混元视觉（hunyuan-vision 类），经新增 Netlify Function 桥接，密钥服务端保管 |
| 隐私/架构约束 | Local-first 不变：照片字节仅经 P2P 直传桌面，桌面用现有 `addAttachment` 加密落 OPFS；函数只过「识别结果文本」，不持久化图片、不落 PHI 云端 |

## 二、端到端流程（sequence）

```
桌面(已解锁 Vault)               手机(扫码)                   Netlify Function           混元视觉 API
─────────────────               ───────────                 ─────────────────          ─────────────
RecordDetailPage
  └ 点「手机拍照」
       ├ 生成 session=uuid
       ├ 建 Peer(id=session) ──┐
       └ 渲染二维码
          (yy-health.app/capture?session=uuid)
                                        │ 扫码打开 /capture?session
                                        ├ getUserMedia(后置摄像头)
                                        ├ 拍照 → blob
                                        └ peer.connect(session).send(blob) ──┐
       ◄── 收到 blob ───────────────────────────────────────────────────┘
       ├ addAttachment(原图加密落 OPFS)        // 原始凭证
       ├ POST /api/analyze {image:dataURL} ──────────►  fetch 混元 ───────► 识别
       │                                          ◄── {entity,fields} ──┘
       └ 弹出「AI 识别结果」确认卡
            └ 用户确认/编辑 → 写库(addMedication/addMetric/...)
```

## 三、架构与新增模块

### 3.1 桌面端（Web 端，需改）
- **`CaptureSession`**（新模块，如 `src/domain/capture-session.ts` 或 `src/store/capture.store.ts`）
  - `start(recordId, memberId)`：生成 `session = crypto.randomUUID()`；用该值作 PeerJS peer id；监听 `call` 事件，校验 `call.metadata.session === session` 后 `answer`；建立 `DataConnection` 收 `blob`。
  - 收图后：① 调现有 `addAttachment(recordId, memberId, file)` 把原图加密落 OPFS（留原始凭证）；② 把图片转 dataURL，`fetch('/api/analyze', {image})` 得结构化 JSON；③ 触发确认 UI。
  - TTL：超过 5 分钟未连接或一次成功捕获后 `peer.destroy()`，防止 QR 被复用。
- **`RecordDetailPage`**：新增「手机拍照」按钮 → 打开 `CaptureSession` → 渲染二维码（用 `qrcode` 库画到 `<canvas>`）。
- **字段映射确认 UI**（新组件，如 `src/components/capture/ExtractResultCard.tsx`）：展示 `{entity, fields}`，按 entity 渲染 medications/metrics/records 对应字段、可编辑；确认后调现有 repository 写入（同 `memberId`）。
  - 写库走 **`addRecord(domain, { memberId, ...coercedFields })`**（见 §4，`memberId` 取 `useVaultStore.getState().currentMemberId`）。

### 3.2 手机端（`/capture` 轻页面，新路由）
- 路由 `src/pages/CapturePage.tsx`（或并入 `App.tsx` 路由表），**无需 Vault 登录**，仅作摄像头。
- 读取 `?session=` → `getUserMedia({video:{facingMode:'environment'}})` → 实时预览 → 拍照 `canvas.toBlob` → `new Peer()` → `peer.connect(session).on('open', () => conn.send(blob))` 经 **DataConnection** 发回桌面（发静止照片用 DataConnection，非 `peer.call` 媒体流）。
- UI 走 token、用 Lucide 图标，遵循 P0 红线。

### 3.3 Netlify Function（新，`netlify/functions/analyze.ts`）
- Netlify Functions v2 格式：`export default async (request: Request, context) => Response`。
- 入参（JSON）：`{ image: string /* dataURL base64 */, hint?: "medication"|"metric"|"record" }`。
- 处理：用原生 `fetch` 调混元视觉 API；系统提示强制输出**严格 JSON**；解析为 `{ entity, confidence, fields }`；做防御性解析（容错、截断推理）。
- 出参（JSON）：`{ entity, confidence, fields, raw? }`。
- **不持久化图片、不记录 PHI**；仅返回文本结果。
- 密钥：读 `process.env.HUNYUAN_API_KEY` / `HUNYUAN_API_BASE`（默认腾讯云端点）/ `HUNYUAN_VISION_MODEL`（默认 `hunyuan-vision`）。**密钥绝不进仓库/前端**。

### 3.4 依赖
- 客户端：`peerjs`、`qrcode`（均 npm 安装；安装需用 `dangerouslyDisableSandbox:true` 绕过 safe-delete）。
- 函数端：无额外依赖，原生 `fetch`。

### 3.5 netlify.toml 变更
- 增加 `functions = "netlify/functions"`，保留现有 `publish`/`redirects`/`headers`。

## 四、字段映射（函数输出 → 写库，以真实 schema 为准）

> 经 grep `src/domain/schemas.ts` 与 `src/domain/repositories/records.ts` 核对，真实接口为
> **单一入口** `addRecord(domain: RecordDomain, input: unknown): Promise<string>`
> （`RecordDomain = 'visits'|'medications'|'records'|'metrics'`），**input 必须含 `memberId`**
> （函数内部剥离后做 Zod.parse）。字段名以 Zod 为准，与下文一一对应。

函数统一输出 `{ entity, confidence, fields }`，桌面 `src/domain/capture-mapping.ts` 的
`buildRecordInput(entity, fields, memberId)` 负责把 `fields` coercion 成合法 Zod input：

- **medication**（domain `'medications'`）→ `MedicationInput`：
  `name:string, dose:string, frequency:'qd'|'bid'|'tid'|'qn'|'weekly'|'asneeded'|'other',
   startAt:epochMs, endAt?:epochMs, route?:'oral'|'iv'|'im'|'sc'|'topical'|'other',
   unit?, note?, status?:'active'(默认)`
  → fields 映射：`name→name, dosage→dose, frequency→frequency, route→route,
    startDate→startAt(ISO→epoch), endDate→endAt(ISO→epoch), notes→note`；
    frequency/route 非法值回落 `'other'`，`startAt` 必填（缺省用 Date.now()）。

- **metric**（domain `'metrics'`）→ `MetricInput`：
  `kind:'bp'|'glucose'|'weight'|'hr'|'spo2'|'temp'|'other', measuredAt:epochMs,
   value:number, systolic?, diastolic?, unit?, note?`
  → fields 映射：`name→kind(非法回落 'other'), value→value, unit→unit,
    date→measuredAt(ISO→epoch), refRange→note`；`bp` 时取 `systolic/diastolic`。

- **record**（domain `'records'`，discriminatedUnion by `kind`）→ 按 fields.subKind 分支：
  - `outpatient|inpatient|imaging`（RecordBaseInput）：`kind, occurredAt:epochMs, title:string,
    hospital?, dept?, doctor?, diagnosis?, note?, attachmentIds?`
  - `prescription`（PrescriptionInput）：`kind:'prescription', occurredAt, drugName, spec?, quantity?, usage?, doctor?, hospital?, note?`
  - `lab`（LabInput）：`kind:'lab', occurredAt, testName, result:string|number, unit?, refRange?, labName?, note?`
  → fields 映射：`category→subKind, date→occurredAt(ISO→epoch), title→title,
    hospital→hospital, doctor→doctor, summary→note/diagnosis`；
    `attachmentIds` 由桌面在 `addAttachment` 后回填。

> 写库走 `addRecord(domain, { memberId, ...coercedFields })`；confirm 卡按 entity 渲染可编辑字段。
> `buildRecordInput` 必须对所有字段做防御性 coercion（日期 ISO→epoch、枚举非法回落、数值 `Number()`），
> 避免函数返回的脏数据导致 Zod 抛错。

## 五、安全模型

1. **会话一次性**：`session = crypto.randomUUID()` 兼作 PeerJS peer id；QR 含此值；TTL 5 分钟或一次成功即销毁。
2. **传输加密**：WebRTC 默认 DTLS-SRTP 加密；桌面收图后再用 Vault DEK（AES-GCM）加密落 OPFS（复用 `addAttachment`）。
3. **照片不出云端**：照片字节仅桌面↔手机 P2P；Netlify Function 仅接收用于识别的 dataURL、返回文本，不存储。
4. **密钥隔离**：混元密钥仅在 Netlify 服务端环境变量；函数源码不硬编码；前端永不接触。
5. **同域调用**：`/api/analyze` 与站点同域（yy-health.netlify.app），无跨域。

## 六、验收标准

- [ ] `npm run build` EXIT=0；客户端 + 函数均编译通过。
- [ ] RecordDetailPage 出现「手机拍照」入口并渲染二维码。
- [ ] `/capture?session=` 打开摄像头、拍照、经 PeerJS 发回桌面。
- [ ] 桌面收到图 → 原图加密落 OPFS（AttachmentManager 可见）+ 调 `/api/analyze` → 弹出识别结果确认卡 → 确认后写对应表。
- [ ] 无 P0 红线违反（emoji/紫粉/bouncy/硬编码 hex）。
- [ ] 总监实跑回归：CaptureSession 收图→addAttachment→字段映射→写库逻辑（可用 mock 函数验证全链路；真·混元调用需密钥）。

## 七、待杨总提供（硬阻塞）

- **腾讯混元视觉 API 密钥 + 端点 + 鉴权方式**：部署的 Netlify Function **无法复用** WorkBuddy 已连的混元 MCP（MCP 仅在本会话内可用，不能进生产站点）。需杨总提供：
  - `HUNYUAN_API_KEY`（及 secretId/secretKey 若走签名鉴权）
  - `HUNYUAN_API_BASE`（默认 `https://api.hunyuan.cloud.tencent.com`）
  - 确切模型名（默认 `hunyuan-vision`）与鉴权头格式（Bearer / Wsse）
- 提供后设为 Netlify 环境变量即可，无需改代码（已 env 化）。
- 在拿到密钥前，客户端与函数骨架可先行实现并用 mock 验证；真·混元联调待密钥到位。
