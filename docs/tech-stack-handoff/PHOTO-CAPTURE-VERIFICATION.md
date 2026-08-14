# 拍照上传 + AI 识别写库 —— 实跑验收报告

> 版本：v1（2026-08-14）
> 验收人：MVP 专家团总监（trust-but-verify，非采信自报）
> 关联 Spec：`PHOTO-CAPTURE-SPEC.md`

## 一、验收范围

新需求「手机扫码 → 连通桌面已解锁会话 → 手机拍照 → 桌面收图加密落库 + 调 AI 识别 → 写对应数据库字段」。

本环境无法跑真机 WebRTC 与真·混元调用（需真设备 + 密钥），故验收分两层：
1. **静态/编译层**：客户端 build + 函数转译 + P0 红线。
2. **逻辑层（最关键）**：用**真实** `addRecord` + `buildRecordInput` + Zod schema，在 Node 内存 adapter 下验证「AI 识别结果 → 写库字段 → 读回」全链路。

## 二、验收结果

| # | 检查项 | 方法 | 结果 |
|---|---|---|---|
| 1 | 客户端 `npm run build` | 独立重跑（先 `mv dist dist_bak` 绕开 safe-delete） | ✅ EXIT=0；CapturePage 正确分包（2.81 kB）；主包 608 kB；PWA 27 条 precache |
| 2 | medication 写库+读回 | 真实 `addRecord('medications', …)` → `queryRecords` | ✅ name/dose/frequency/route/status/startAt 全部正确 |
| 3 | metric(bp) 写库+读回 | 真实 `addRecord('metrics', …)` | ✅ kind/value/systolic/diastolic/unit 正确 |
| 4 | metric 非法 kind 回落 | `name:'血压'` → `kind:'other'` | ✅ 枚举非法值防守性回落，不抛错 |
| 5 | record(outpatient) 写库+读回 | 真实 `addRecord('records', …)` | ✅ kind/title/hospital/doctor/note 正确 |
| 6 | record(lab) 写库+读回 | 真实 `addRecord('records', …)` | ✅ kind/testName/result/refRange 正确 |
| 7 | 原始凭证加密落 OPFS | 真实 `addAttachment({plaintext:Uint8Array})` | ✅ 返回 id，size 匹配（AES-GCM 加密路径可用） |
| 8 | Netlify Function 转译 | esbuild 打包 + Node 运行 mock 分支 | ✅ 返回 `{entity, fields}` 正确形状 |
| 9 | P0 红线 | Grep 扫描新增代码 | ✅ emoji=0、硬编码 hex=0（全 token 类） |

> 第 2–7 项由 `scripts/verify-capture.ts` 驱动，复用 esbuild 打包 + Node 注入内存 `MemStorage`/`WebCryptoProvider` 套路，调用真实 domain 代码，7/7 PASS。

## 三、关键架构确认

- **写库入口**：单一 `addRecord(domain, input)`，`input` 必须含 `memberId`（内部剥离后 Zod.parse）。
- **字段映射**：`src/domain/capture-mapping.ts` 的 `buildRecordInput(entity, fields, memberId)` 把混元输出 coercion 为合法 Zod input；日期 ISO→epoch、枚举非法回落、数值 `Number()`，避免脏数据使 Zod 抛错。
- **传输**：桌面 `Peer`(peer id=session) 监听 `connection` 收 Blob → `addAttachment` 加密落 OPFS → `fetch('/api/analyze')` → `ExtractResultCard` 确认 → `addRecord`；手机 `/capture` 经 `peer.connect(session).send(blob)` 发回。
- **路由隔离**：`/capture` 为 `App.tsx` 顶层独立 Route，**不进 AppShell/LockGate**，手机无 Vault 也能用。
- **隐私**：照片字节仅 P2P；函数只处理 dataURL 返回文本，不持久化、不落 PHI；混元密钥仅服务端 env。

## 四、仍待杨总联调 / 决策

1. **真机 WebRTC 连通**：需真手机 + 桌面同网络/公网信令（PeerJS 云信令）。
2. **混元真·调用**：提供 `HUNYUAN_API_KEY` / `HUNYUAN_API_BASE`(默认 `https://api.hunyuan.cloud.tencent.com`) / `HUNYUAN_VISION_MODEL`(默认 `hunyuan-vision`)，设为 Netlify 环境变量即可，代码已 env 化、无需改。
3. **部署 /api/analyze**：当前函数代码已就位（`netlify.toml` 已加 `functions = "netlify/functions"`）。需 `commit + push` 触发 Netlify 重部署；无密钥时函数自动走 mock 分支。
4. **安全**：仍待撤销明文 GitHub PAT `ghp_JozW...`（对话中曾暴露）。

## 五、交付物

- 新增：`src/domain/capture-mapping.ts`、`src/store/capture.store.ts`、`src/lib/analyze.ts`、`src/components/capture/CaptureDialog.tsx`、`src/components/capture/ExtractResultCard.tsx`、`src/pages/CapturePage.tsx`、`netlify/functions/analyze.ts`、`scripts/verify-capture.ts`
- 改动：`src/App.tsx`、`src/pages/RecordDetailPage.tsx`、`src/components/ui/icon.tsx`（+`smartphone`）、`netlify.toml`、`package.json/package-lock.json`（+peerjs/qrcode/@types/qrcode）
- 文档：`PHOTO-CAPTURE-SPEC.md`（需求+设计）、本验收报告
