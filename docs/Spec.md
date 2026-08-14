# Spec - 个人病例与健康管理系统 v1.0（MVP）

> 生成日期：2026-08-12
> 基于：PRD v0.1 + 架构文档 v1.0 + UIUX v1.0 + 开发计划(已决议项)
> 状态：**已确认**（杨总确认三文档 + 4 项 blocking 决议：R-01 用药提醒分阶段口径 / R-02 备份提入 MVP / 品牌色 teal #0d9488 / 适老化全采纳）
> 性质：**规格即契约**。后续设计细化、前端、后端(阶段3)、测试均以本文为唯一依据；与实现冲突时先改本文再改代码。

---

## 1. 产品定义
- **一句话描述**：本地优先、隐私自主、中文原生的家庭多档案健康档案 Web 应用（PWA），后期 Capacitor 复用同一套代码封装 iOS / 安卓。
- **目标用户**：
  - P0：35–50 岁家庭健康负责人（本人 / 配偶 / 子女），远程照看父母慢病、管理子女疫苗体检、自用记录指标。
  - P1：60+ 慢病老人（被照护方，大字号、强提醒需求）；医护（复诊查阅导出报告）。
- **核心问题**：家庭多成员健康数据无统一本地档案；病历 / 报告散落；用药靠记忆；慢病指标无趋势；隐私不愿上云。

## 2. MVP 范围（锁定——不在此列表的功能一律不做）

| 优先级 | 功能 | 验收标准摘要 | RICE |
|---|---|---|---|
| P0 | 家庭多档案（成员管理 + 一键切换 + 数据隔离） | 切换成员全站数据隔离；删除二次确认 | 10.0 |
| P0 | 病历与检查报告存档（图片/PDF/拍照 + 结构化字段 + 时间线） | 上传关联成员；必填校验；按时间倒序 | 4.3 |
| P0 | 用药提醒（**清单 + 尽力通知 + .ics 日历导出**，R-01 口径） | 今日清单可靠；.ics 导入系统日历可准时响；UI 如实说明边界 | 6.1 |
| P0 | 慢病指标记录（血压/血糖/体重/心率 + 趋势图 + 异常阈值） | 录入落库；趋势图绘制；超阈值标红 | 5.4 |
| P0 | 本地 AES-GCM 加密 Vault（主口令 + 恢复短语） | 明文零落盘；无口令不显数据；恢复短语可解锁 | — |
| P0 | 加密导出 / 导入备份（**M2.5，R-02 提入**） | 导出密文备份；清数据后导入完整恢复 | +3–5 人日 |
| P0 | 近期就诊安排管理（visits：医院/科室/医生/时间/状态，列表+添加+首页卡） | 录入落库；首页展示待就诊/已挂号；到点本机提醒（尽力，R-01 口径） | 4.0 |
| P1 | 挂号快捷入口（本地记录 + 官方渠道外链提示，复用就诊安排录入） | 不对接医院系统；如实说明边界 | 1.5 |
| P1 | 数据导出 PDF/CSV 给医生 | 不进 MVP | 2.4 |
| P1 | 异常双向推送家属 | 不进 MVP | 2.3 |
| P1 | 中文报告 OCR / 指标自动解析 | 不进 MVP | 1.0 |
| P1 | 多设备同步（BaaS，端到端加密） | 阶段3 | 1.1 |

## 3. 明确不做（Out-of-Scope — 锁定）
| 不做的功能 | 原因 | 何时考虑 |
|---|---|---|
| 云端同步 / 多设备共享 / 家庭成员各自登录 | MVP 验证产品，本地优先零成本 | 阶段3 |
| 账号体系 / 手机号 / 微信登录 / 找回密码 | 本地优先无"账号"概念 | 阶段3 |
| 可靠的到点用药提醒（Web 原生） | 无服务端推送，技术不可行 | 阶段4 |
| 生物解锁 / WebAuthn | 复杂度，非 MVP | 阶段2 |
| AI 诊断建议 / 指标判读 / OCR / 用药冲突检查 | 风险与范围 | v2 |
| 医生端 / 协作 / 第三方分享 | 范围蔓延 | v2 |
| 可穿戴直连（Web Bluetooth iOS 不可用） | 平台限制 | 后期 |
| 多语言 | MVP 锁 zh-CN | v2 |
| 在线对接医院挂号系统（实时号源 / 支付） | 本地优先无服务端，仅做记录+外链提示 | 阶段3+ |
| SQLite-WASM / Worker OPFS 同步句柄 / 多标签分布式锁 | 过早优化 | 按需 |

## 4. 技术架构（锁定 — 含版本锚定纪律）
- **版本锚定纪律（ADR-003 / §3.1）**：安装用 `npm i -E`（精确版本入 lockfile）；Spec 引用 lockfile 解析出的确切版本；跨主版本升级回 ADR 重新裁决；`node -v` / `.nvmrc` / Netlify `NODE_VERSION` 三处一致；`shadcn/ui` 记录 `components.json` + 引入清单。
- **选型（主版本线，确切版本 install 后回填）**：

| 层 | 选型 | 主版本 | 锁定原因 |
|---|---|---|---|
| 构建/框架 | Vite + React + TypeScript | Vite 7 / React 19 | 静态产物直发 Netlify；Capacitor `webDir: dist` 天然对齐 |
| PWA | vite-plugin-pwa | 1.3.x | generateSW + autoUpdate，零手写 SW |
| 移动壳(阶段4) | @capacitor/core/cli/ios/android | 7.x | 复用同一 `dist/` |
| 状态 | Zustand | 5.x | 只管全局态；列表走 Dexie liveQuery |
| 本地 DB | Dexie | 4.x | 类型化 schema / 复合索引 / 迁移 / liveQuery |
| 大文件 | OPFS(web) / @capacitor/filesystem(移动) | — | 报告不塞 IndexedDB |
| 图表 | Recharts | **3.x**（ADR-006，禁照搬 v2） | SVG / 声明式 / React19 兼容 |
| 校验 | Zod | 3 或 4（install 定，全项目不混用） | schema→类型单一来源 |
| 路由 | React Router | 7.x | 纯客户端 + Netlify SPA rewrite |
| 样式/Token | Tailwind + CSS Variables | 4.x | 令牌单一来源 |
| 组件 | shadcn/ui | 源码内置 | 无黑盒，默认配 Lucide |
| 图标 | **lucide-react**（精确版本，禁 `^`/禁 `import *`） | — | P0 锁定，禁 emoji |
| 加密 | 原生 Web Crypto | — | 无第三方库，无供应链风险 |
| 助记词 | @scure/bip39（仅词表编解码，派生走 Web Crypto；核验不通过则内置 2048 词表） | — | 恢复短语不手搓 |
| 托管 | Netlify 静态 | — | 免费 HTTPS（SW/Web Crypto 硬前提） |

## 5. API 端点清单（锁定）
> 本地优先 ⇒ MVP **无 HTTP API**。契约 = service 接口签名（见架构文档 §9.2，以下为锁定摘要）。阶段3 BaaS 同步 REST 草案见架构文档 §9.4（仅草案，非契约）。

| 模块 | 关键 service 接口 | 说明 |
|---|---|---|
| Vault | `setupVault` / `unlock` / `unlockWithRecovery` / `changePassphrase` / `regenerateRecoveryPhrase` | KEK/DEK 信封（ADR-004）；只返 `Result`，不抛裸异常 |
| 成员 | `listMembers` / `createMember(需 ConsentInput)` / `purgeMember`（合规硬删） | 无同意 → `E_CONSENT_REQUIRED` |
| 病历 | `listRecords` / `createRecord` / `attachFile`(压缩→加密→OPFS) / `openAttachment`(需 revoke) | 时间范围/分类走明文索引 |
| 检索 | `filterRecords({kind,from,to,memberId})` (L1 明文索引) / `buildSearchIndex(memberId)`(解锁后建内存索引) / `search(q)`(L2 内存模糊) / `clearSearchIndex()`(锁屏必调) | §6.1 分层检索；L2 索引禁持久化 |
| 用药 | `listActiveMedications` / `getDueDoses` / `markDose` / `materializeDoses` / `exportSchedule`(.ics) | R-01 兜底 |
| 指标 | `addMetric` / `listMetrics` / `getTrend`(超 5000 → `E_RANGE_TOO_LARGE`) | 单指标 + 时间窗取数 |
| 就诊 | `listVisits` / `createVisit` / `updateVisit` / `cancelVisit` / `getUpcoming` | 首页待就诊卡；到点本机提醒（尽力） |
| 备份 | `exportEncryptedBackup` / `importEncryptedBackup`(merge\|replace) | M2.5，密文备份 |
- **通用返回**：`Result<T> = {ok,data} | {ok:false,error:AppError}`；错误码见架构文档 §9.1（E_VAULT_LOCKED / E_BAD_PASSPHRASE / E_DECRYPT_FAILED / E_VALIDATION / E_QUOTA_EXCEEDED / E_FILE_TOO_LARGE / E_RANGE_TOO_LARGE / E_CONSENT_REQUIRED / E_PERMISSION_DENIED 等）。**禁止空 `catch {}`**。

## 6. 数据库表清单（锁定，Dexie v1 schema）
- `vault`(id, kdf, kdf_iterations, salts, dek_wrapped_pwd, dek_wrapped_recovery, verifier_ct, schema_version)
- `members`(id, relation, is_minor, consent_ack_at, guardian_ack_at, payload_ct, created/updated/deleted_at, rev)
- `records`(id, member_id, kind, occurred_at, has_attachment, payload_ct, timestamps, rev) — 索引 `[member_id+occurred_at]` / `[member_id+kind+occurred_at]`
  - **`kind` 枚举（锁定，5 类）**：`outpatient` 门诊 / `inpatient` 住院 / `lab` 检验 / `imaging` 影像 / **`prescription` 处方**（杨总决议新增第五类）。
  - **处方联动**：`prescription` 类记录详情页提供「据此建用药计划」入口 → 预填 `medications`（药名/剂量/频次由用户确认后写入，不自动解析）。
- `attachments`(id, record_id, member_id, mime, size_bytes, opfs_path, iv, ct_sha256, payload_ct, timestamps, rev)
- `medications`(id, member_id, status, start/end_at, payload_ct, timestamps, rev) — 索引 `[member_id+status]`
- `med_doses`(id, medication_id, member_id, scheduled_at, state, acted_at, payload_ct, rev) — 索引 `[member_id+scheduled_at]` / `[member_id+state+scheduled_at]`
- `metrics`(id, member_id, kind, measured_at, payload_ct, timestamps, rev) — 索引 `[member_id+kind+measured_at]`
- `visits`(id, member_id, scheduled_at, state, payload_ct, timestamps, rev) — 索引 `[member_id+scheduled_at]` / `[member_id+state+scheduled_at]`
  - **【隐私修正 · 总监裁决】** 原设计将 `hospital/dept/doctor/note` 作为明文列，违反 P0「PII 不落明文」——医院+科室足以反推病情。四字段**全部移入 `payload_ct` 密文载荷**，明文仅留 `scheduled_at`/`state`（非内容型元数据）。
- `app_meta`(key, value) — 非敏感：schema_version / persisted / last_backup_at
- **通用约定**：主键 `crypto.randomUUID()`；时间统一 epoch ms(UTC)；软删 `deleted_at`；硬删=物理删+OPFS remove；同步缝 `rev/updated_at/device_id/dirty` 现建；明文索引列 / 密文载荷(`payload_ct`) 二分（ADR-007）；内容字段不得 DB 查询，先索引收窄再内存过滤（≤5000 条）。

### 6.1 检索模型（锁定 · 杨总决议：筛选为主 + 模糊搜索增强）
磁盘全密文，密文不可直接检索。采用**分层检索**，二者并存、不二选一：

| 层 | 数据 | 存储形态 | 检索方式 | 性能 |
|---|---|---|---|---|
| L1 结构化筛选（主力） | `kind` / `occurred_at` / `member_id` / `state` / `has_attachment` | **明文索引列**（非内容型元数据，不含病情文本） | Dexie 复合索引直接查 | 零解密，p95 <50ms |
| L2 模糊搜索（增强） | 标题 / 医院 / 医生 / 诊断 / 药名 | **密文** `payload_ct`，磁盘永不落明文 | Vault 解锁后解密**当前成员**可搜字段 → 内存倒排索引 | 家庭级数百条，建索引 <100ms |

- **L2 生命周期铁律**：内存索引仅存在于已解锁会话；**锁屏 / 切成员 / 页面卸载即清空**（显式置空 + 不写入任何持久层）。禁止把 L2 索引写进 IndexedDB/localStorage/OPFS。
- **顶栏下拉规格**：面板顶部为 L1 类型快捷筛选（病历五类 + 用药 + 就诊），下方为 L2 实时模糊匹配结果（按类型分组，最多 8 条 + "查看全部"）。输入为空时只显示 L1 筛选与最近访问。
- **降级**：L2 建索引失败或数据量 >5000 条时，自动降级为纯 L1 筛选并提示，不阻塞主流程。

## 7. 页面清单（锁定）

| 页面 | 路由 | 核心组件 | 对应功能 | 设计 Token 主题 |
|---|---|---|---|---|
| Vault 解锁 | `/`(未解锁) | 口令输入 / 生物解锁 / 恢复短语入口 | 加密 Vault | 浅色（跟随系统）|
| 首页仪表盘 | `/`(已解锁) | 顶栏全局搜索 + 上传入口 / 快速操作 / 用药打卡卡(三态) / 近期就诊安排卡 / 挂号入口 / 病历时间线 3 条（**取消首页指标迷你卡，指标见趋势页**） | 总览 | 浅色 |
| 成员管理 | `/members` | 成员卡 / 添加(关系/生日/性别) / 切换 activeMemberId | 多档案 | 浅色 |
| 病历列表 | `/records` | 筛选 chips / 时间线 / FAB 上传 | 存档 | 浅色 |
| 病历详情 | `/records/:id` | 文件预览 / 元数据 / 编辑删除 | 存档 | 浅色 |
| 用药 | `/meds` | 今日时间线 / 全部药品 / 补药 / .ics 导出 | 提醒(R-01) | 浅色 |
| 指标趋势 | `/metrics` | 指标 chips / 区间切换 / Recharts 区间带 | 慢病趋势 | 浅色 |
| 设置 | `/settings` | 加密说明 / 持久化状态 / 备份导出导入 / 大字号开关 | 系统 | 浅色/暗色 |
| 安装引导 | 首屏 overlay | iOS/Android/桌面三套"添加到主屏幕"指引 | PWA | 浅色 |

- 导航：移动底部 TabBar 5（首页/病历/用药/指标/我的）；桌面左侧 Sidebar；顶栏常驻成员切换器 + `lock`/`shield-check` 加密态。
- 响应式断点 640/1024/1280/1600/2200；点击区 ≥44px；适老"大字号模式"全局 `+1` 档。
- **【满屏硬约束｜杨总决议 · 不可回退】** 桌面/2K 视图内容区**铺满可视面积**：`.app` 桌面态 `max-width:none;width:100%`，**禁止**设固定内容限宽（如 1200/1344/1080px）卡死版心。宽屏行长过长的问题**只能靠多列网格消化**（`home-grid`/`quick-actions`/`metric-grid` 在 ≥1600px、≥2200px 断点增列），**不得靠缩窄容器**。验收：2560×1440 下首页 5–6 列铺满、无大片空白边距。

## 8. 设计 Token（锁定）
- **品牌主色**：teal `#0d9488`（每屏 ≤2 处）；中性灰 `#f8fafc`/`#e2e8f0`；强调琥珀 `#f59e0b`（提醒/CTA）；语义绿=正常/红=异常/蓝=进行中。**规避紫→粉渐变**（P0-2）。
- **字体（杨总决议 · 首屏优先）**：拉丁/数字自托管 `Inter`（≈50KB，woff2）；**中文一律走系统字体栈**（`PingFang SC` / `Microsoft YaHei` / `Noto Sans CJK SC` 回退），**禁止打包任何中文字库**（全量 5–10MB，与"优先首屏速度"冲突）；`JetBrains Mono` 仅子集化用于化验数值 tabular 对齐。**禁止外链 Google Fonts 等 CDN**（零第三方运行时）。
- **图标库**：**Lucide (lucide-react)**，16/20/24px，`currentColor`，全项目唯一源；**禁 emoji 图标**（P0-1）。各页映射见 UIUX §5。
- **主题**：默认浅色 + 跟随系统，提供手动暗色（UIUX OPEN1，已采纳）。
- **令牌单一来源**：`src/design/tokens.css`（CSS 变量）→ Tailwind 全 `var()` 引用；组件禁裸 hex（唯一例外 `#fff`/`#000`）。机器可读 `docs/design-tokens.json` 供前端 import。
- **动效**：功能性为主，150ms 收敛，`prefers-reduced-motion` 全量降级；禁弹跳/弹性缓动 `cubic-bezier(0.68,-0.55,0.265,1.55)`（P0-3）。

## 9. 验收标准（锁定——QA 测试唯一依据，EARS 格式）

| 编号 | 功能 | EARS 验收标准 | 优先级 |
|---|---|---|---|
| AC-01 | 多档案 | 当 用户选择某成员时，系统**必须**将全站数据上下文切换为该成员 | P0 |
| AC-02 | 多档案 | 若 同设备存在多名成员，系统**必须**保证各成员数据相互不可见 | P0 |
| AC-03 | 多档案 | 当 用户删除成员时，系统**必须**二次确认并仅硬删该成员数据(密文行+OPFS) | P0 |
| AC-04 | 病历 | 当 用户上传图片/PDF/拍照时，系统**必须**加密存 OPFS 并关联成员 | P0 |
| AC-05 | 病历 | 若 用户未填必填项，系统**必须**阻止保存并提示 | P0 |
| AC-06 | 用药 | 当 用户打开应用，系统**必须**展示今日待服/逾期清单（可靠） | P0 |
| AC-07 | 用药 | 当 用户导出 .ics，系统**必须**生成可被系统日历导入并在设定时间提醒的文件 | P0 |
| AC-08 | 用药 | If 进程存活且已授权，系统**应该**通过本地通知提醒；UI**必须**按 `Notifier.capability()` 显示"尽力而为"文案 | P0 |
| AC-09 | 指标 | 当 用户录入并保存，系统**必须**写入当前成员指标库 | P0 |
| AC-10 | 指标 | 当 用户打开趋势图，系统**必须**按指标+时间范围绘制折线+正常区间带 | P0 |
| AC-11 | 指标 | If 指标超阈值，系统**必须**标红并提示 | P0 |
| AC-12 | 加密 | 系统**必须**将所有健康数据 AES-GCM 加密后写入，明文不得落盘 | P0 |
| AC-13 | 加密 | 当 用户未解锁，系统**必须**不展示任何健康数据 | P0 |
| AC-14 | 加密 | If 用户遗忘口令，系统**必须**凭恢复短语解锁且数据完整 | P0 |
| AC-15 | 备份(M2.5) | 当 用户导出备份，系统**必须**产出密文文件；清数据后导入**必须**完整恢复 | P0 |
| AC-16 | 隐私 | 系统**必须**保持零第三方出站请求（DevTools Network 验证） | P0 |
| AC-17 | 合规 | 当 创建他人(父母/子女)成员，系统**必须**记录知情同意，否则 `E_CONSENT_REQUIRED` | P0 |

## 10. 边界与约束
- **Netlify 静态**：无服务端运行时；SPA rewrite + `/assets/* → /404.html 404` 窄规则；`index.html`/`sw.js` 禁缓存；CSP `connect-src 'self'`（PII 不出设备的可验证保证）；`netlify.toml` 见架构文档 §6.1。
- **PWA / 浏览器**：Web Crypto/SW/OPFS 需 secure context（HTTPS/localhost）；iOS 通知需 16.4+ 且已加主屏 standalone 且仅 Safari；无 Background Sync；`Notification Triggers` 不可用（禁依赖）；多标签用 `BroadcastChannel` 广播上锁。
- **隐私合规**：禁 localStorage/sessionStorage 存 PII/密钥；零第三方运行时（无分析/APM/外链字体）；家庭成员 PII 需知情同意 + 硬删；医疗免责显著声明；中国大陆健康数据不出设备 = 最简合规姿态。
- **代码组织**：单文件 ≤300 行；入口 `<100` 行只装配；一个资源 = page+service+repository+schema 四件套；加密只在 `crypto/`；平台 API 只在 `platform/`；依赖只向下。
- **性能**：PWA 首屏 <3s；本地查询 p95 <200ms；单指标内存过滤 ≤5000 条。
- **首屏/离线优先级（杨总决议）**：**优先首屏速度**。Service Worker 只预缓存 app shell + tokens + 首屏路由（最小集），其余路由与资源运行时按需缓存（runtime caching），**不做全量离线预缓存**。离线能力后置补齐，不得为离线牺牲首屏。
- **组件策略（杨总决议）**：shadcn/ui 现成组件 + design-token 换皮，不做高度定制；不引入 Framer Motion，动效一律纯 CSS 150ms。
- **兼容性**：iOS Safari 最新2版 + Android Chrome + 微信内置浏览器最新版 + PWA 安装；后期 Capacitor。

## 11. 内嵌已知坑（从架构附录A 原样带入，Spec 验收项）
1. AES-GCM IV 绝不复用（每次 `getRandomValues(12B)`）。
2. AAD 参与字段(`id`/`member_id`)不可变更，否则旧密文解不开。
3. `URL.createObjectURL` 必须配对 `revokeObjectURL`。
4. 时间一律 epoch ms 落库，展示层 `Intl` 转；禁 `new Date(字符串)` 解析输入。
5. 加密列不做查询/排序，先索引收窄再内存过滤(≤5000)。
6. `QuotaExceededError` 部分实现静默，大写入前主动 `estimate()`。
7. `createSyncAccessHandle` 仅 Worker 且独占锁，MVP 不用。
8. SPA rewrite 把资源 404 变 HTML → 必须 `/assets/* → 404.html 404` 窄规则在 catch-all 前。
9. `index.html`/SW 脚本禁缓存，否则新部署+旧 SW = `unexpected token '<'`。
10. iOS 通知四前提(16.4+/加主屏/standalone/仅 Safari)缺一即无，UI 按 `capability()` 分支，禁写死"已开启"。
11. Dexie `upgrade()` 改加密载荷须解密→改→重加密，且迁移前强制导出备份。
12. 空 `catch {}` 一律不合格；每失败分支映射具体错误码。
13. Recharts 3.x ≠ 2.x，按 `.d.ts` 写；`react-is` 同主版本。
14. `lucide-react` 精确版本 + 具名 import；禁 `import *`。
15. 软删 ≠ 合规删除，用户删除意图走硬删。

## 12. 端到端验证步骤（Phase 放行判据，完整 20 步见架构文档 §15.2）
```bash
node -v && npm ci && npm run typecheck && npm run lint && npm run build && npx vite preview
```
核心断言（真机 + 桌面各一遍）：① 设口令+抄写恢复短语回填校验；② `persist()` 结果落 `app_meta`；③ 创建 3 成员(含 minor)无同意报 `E_CONSENT_REQUIRED`；④ 每成员录病历+照片+PDF+血压+药品全成功；⑤ DevTools 抽查 IndexedDB：`payload_ct` 为密文、明文列无 PII；⑥ Network 零第三方域；⑦ 关闭重开需口令、错口令不泄数据；⑧ 恢复短语解锁完整；⑨ 改口令毫秒级无重加密；⑩ 30MB 报 `E_FILE_TOO_LARGE`；⑪ 篡改密文字节报 `E_DECRYPT_FAILED` 不静默空；⑫ 断网全流程可用；⑬ iOS Safari 加主屏授权可弹通知、标签内不可；⑭ .ics 导入系统日历准时响；⑮ 硬删成员密文行+OPFS 消失；⑯ 清数据后导入备份完整恢复（M2.5 放行硬条件）；⑰ 老标签刷新无 `unexpected token '<'`；⑱ 单指标 6000 条大范围查询报 `E_RANGE_TOO_LARGE`。

## 13. 变更记录
| 日期 | 变更内容 | 原因 | 影响范围 |
|---|---|---|---|
| 2026-08-12 | v1.0 初版 Spec 锁定 | 三文档确认 + 4 项决议 | 全范围 |
| 2026-08-12 | R-01 用药提醒改分阶段口径；R-02 备份提入 MVP(M2.5)；品牌色定 teal #0d9488；适老化全采纳 | 杨总裁决 | PRD/UIUX/架构/计划同步 |
