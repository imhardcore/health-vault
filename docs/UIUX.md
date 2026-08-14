# 个人病例与健康管理系统 — UI/UX 设计方向（Phase 1）

> 编制：UI/UX 设计师 颜好看 ｜ 日期：2026-08-12 ｜ 状态：方向待总监确认（verdict: pass）
> 配套：开发计划.md（架构师 高见远，Phase 0 已通过）｜ 设计寄存器：**Product**（app UI / 工具型）
> 平台轴：**adaptive**（PWA 优先 web，后期 Capacitor 封装 iOS/Android，同一套代码）
> 三轴刻度：`DESIGN_VARIANCE=5`（克制、可预测网格） · `MOTION_INTENSITY=4`（功能性微动效） · `VISUAL_DENSITY=4`（日常应用密度，适老留白）

---

## 0. P0 绝对规则合规声明（设计层）

| # | 规则 | 本方案落实 |
|---|------|-----------|
| 1 | 禁 emoji 作功能图标 | **锁定 Lucide（lucide-react）** 一套 SVG 线框图标库（MIT、树摇、React 一等支持），全项目唯一图标源。尺寸 16/20/24px，统一 `currentColor`。shadcn/ui 默认即配 Lucide，天然一致。 |
| 2 | 禁紫色→粉色渐变 | 主色为**冷静医疗蓝绿（teal/blue）**。明确规避 `#7C3AED / #A855F7 / #9333EA / #EC4899` 及任意紫→粉渐变。渐变仅允许同色系深浅（如 `--accent` → `--accent-hover`）。 |
| 3 | 禁空洞占位文案 | 全部用真实功能文案（如"今日 3 项用药 · 已完成 1""用主口令解锁本地加密档案"）。无 "Welcome to" / "Lorem ipsum"。 |
| 4 | 禁硬编码颜色 | 所有颜色经 Design Token（CSS 变量）引用，唯一例外 `#fff`/`#000` 局部。单一来源 `src/design/tokens.css`。 |
| 5 | 禁千篇一律 Hero | 无营销落地页 Hero。首页即**真实仪表盘**（今日用药打卡 + 近期指标趋势 + 最近病历时间线）。 |

> emoji 正则 `[\x{1F300}-\x{1F9FF}\x{2600}-\x{26FF}\x{2700}-\x{27BF}]` 扫描本方案产物：0 命中。

---

## 1. 竞品调研与设计趋势（联网，5+ 竞品）

| 竞品 | 类型 | 可借鉴设计点 | 规避 |
|------|------|--------------|------|
| **Apple Health** | 系统级健康聚合 | 极简仪表盘、负空间留白、数据墨水比（去非数据元素）、渐进披露、5 秒一瞥、颜色作数据通道、大数值标题+直接标注；iOS 26.4 改版强调"看即懂"清晰面板分组（睡眠/活动/心脏/营养/心理）、显著变化才告警——适老友好 | 不照搬其强依赖系统生态的 widget 思路（我们本地优先 PWA） |
| **MyTherapy** | 用药提醒+测量+症状日记 | 用药"已服/漏服"打卡、连续 streak 激励、补药提醒、多成员（家人）、测量与提醒同屏、PDF 健康报告给医生、月历总览、暗色模式、ISO 27001/13485 认证、隐私优先本地通知（无需联网） | — |
| **丁香医生** | 中文健康工具 | 绿色=健康基调、闹钟式用药提醒、家庭成员模块（老人/小孩）、底部 4 标签清晰、隐私手势锁 | 其问诊/商城内容不在 MVP 范围 |
| **腾讯健康 / 平安好医生** | 互联网医疗 | 底部导航（医疗/健康/我的）、大卡片式病历上传（适老防误触）、端到端加密信任标识、ISO27001 | 三栏+商城过重，MVP 不需 |
| **Google Fit / 可穿戴** | 健身健康 | 一瞥式 UI、实时生命体征、跨平台一致 IA | 依赖 Google 账号体系，不取 |

**2026 健康 App 设计趋势提炼**
1. 一瞥式（glanceable）：关键状态首屏直给，无需交互即可读。
2. 趋势可视化优先于原始数字（longitudinal trend > 当前值）。
3. 渐进披露：默认给模式+当前值+对比，点按展开细节。
4. 可达性目标 AAA（7:1 正文对比）、触摸 ≥44px、字号可调、色彩非唯一指示、VoiceOver/TalkBack。
5. 冷静蓝绿配色，红仅用于警示/错误，暖琥珀仅用于 CTA/提醒。
6. 隐私"可见信任"：加密标识、主口令/生物解锁流程。
7. 打卡激励（streak/微动效）提升用药依从性。
8. 暗色模式 + 本地通知（离线可用）。

---

## 2. 设计语言与对标

- **寄存器**：Product —— 设计服务产品，标杆"赢得熟悉感"（Linear / Notion / Stripe 用户觉得可信）。
- **对标组合**：**Linear/Stripe 的克制 + Apple Health 的数据极简 + MyTherapy 的功能清晰**。
- **风格方向关键词**：克制、可信赖、临床清晰、镇定、低噪声。
- **物理对象参照**（字体/质感来源）：医院导诊牌 + 实验室仪器读数 + 处方笺 —— 非杂志、非炫技。
- **色彩策略**：着色中性色（70–90%）+ 单一品牌强调色 teal（≤10%，每屏 ≤2 处可见使用）+ 功能性语义色（success/warn/danger，0–5%）。
- **动效策略**：功能性为主，150ms 收敛，无装饰性动画，全量 `prefers-reduced-motion`。
- **图片策略**：以数据可视化、图标、UI 元素替代照片（产品寄存器）。报告缩略图=真实 PDF/影像预览。

---

## 3. 配色方向（Design Token，四层架构）

**基调**：冷静医疗蓝绿（teal/blue）+ 中性灰 + 暖琥珀（仅 CTA/提醒高亮）。红仅用于警示/漏服/错误。

### 浅色主题（默认，管理/家人日常使用）

```css
:root {
  /* A1-identity */
  --bg: #f6f8fa;
  --surface: #ffffff;
  --fg: #0f1c2e;
  --muted: #5b6b7d;
  --border: #e2e8f0;
  --accent: #0d9488;            /* 品牌 teal，禁用 indigo 默认色 */
  --font-display: "Inter", "Noto Sans SC", -apple-system, sans-serif;
  --font-body: "Inter", "Noto Sans SC", -apple-system, sans-serif;

  /* B-slot */
  --surface-warm: #f1f5f9;
  --fg-2: #334155;
  --meta: #94a3b8;
  --border-soft: #eef2f6;
  --accent-soft: #ccfbf1;

  /* A2 */
  --accent-on: #ffffff;
  --accent-hover: #0f766e;
  --accent-active: #115e59;
  --success: #16a34a;   --success-soft: #dcfce7;
  --warn: #d97706;      --warn-soft: #fef3c7;
  --danger: #dc2626;    --danger-soft: #fee2e2;
  --font-mono: "JetBrains Mono", "Fira Code", monospace;

  /* Elevation */
  --elev-flat: none;
  --elev-ring: 0 0 0 1px var(--border);
  --elev-raised: 0 1px 2px rgba(15,28,46,.04), 0 4px 12px rgba(15,28,46,.06);

  /* Focus & Motion */
  --focus-ring: 0 0 0 3px rgba(13,148,136,.35);
  --motion-fast: 150ms; --motion-base: 200ms; --motion-slow: 300ms;
  --ease-standard: cubic-bezier(.2,0,.0,1);

  /* Radius / Space / Type / Layout */
  --radius-sm: 8px; --radius-md: 12px; --radius-lg: 16px; --radius-pill: 9999px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;
  --text-xs: 12px; --text-sm: 14px; --text-base: 16px; --text-lg: 18px;
  --text-xl: 20px; --text-2xl: 24px; --text-3xl: 32px; --text-4xl: 40px;
  --container-max: 1200px;
  --gutter-mobile: 12px; --gutter-tablet: 16px; --gutter-desktop: 24px;
  --section-y-phone: 32px; --section-y-tablet: 48px; --section-y-desktop: 80px;
}
```

### 深色主题（跟随系统 / 手动切换）

```css
[data-theme="dark"] {
  --bg: #0b1220; --surface: #131c2e; --fg: #e8eef5; --muted: #8a99ab; --border: rgba(255,255,255,.09);
  --accent: #2dd4bf;                 /* 暗色提亮保对比 */
  --surface-warm: #1b2638; --fg-2: #c2cdda; --meta: #5b6b7d; --border-soft: rgba(255,255,255,.05);
  --accent-soft: #0f3b38; --accent-on: #042f2a; --accent-hover: #14b8a6; --accent-active: #0d9488;
  --success: #22c55e; --warn: #f59e0b; --danger: #f87171;
  --elev-ring: 0 0 0 1px rgba(255,255,255,.08);
  --elev-raised: 0 0 24px rgba(13,148,136,.10);
  --focus-ring: 0 0 0 3px rgba(45,212,191,.40);
}
```

**规则**：每屏 `--accent` 可见使用 ≤2 处（如"今日待办主按钮"+"选中态"）；语义色按含义使用（绿=正常/达标，琥珀=补药/提醒，红=漏服/异常/错误）。

---

## 4. 字体方向

- **品牌声音词**：冷静、临床、可信赖、镇定 → 物理对象：处方笺 + 仪器读数。
- **字体栈**（避开反射拒绝列表；产品寄存器禁衬线）：
  - `--font-display` / `--font-body`：`"Inter", "Noto Sans SC", -apple-system, sans-serif`（拉丁/数字用 Inter，中文 Noto Sans SC；Inter 仅作正文字体，不声称"高级展示体"）。
  - `--font-mono`：`"JetBrains Mono", "Fira Code", monospace` —— 专用于化验值、血压/血糖数值、`tabular-nums` 对齐，不计入展示字体。
- **字号层级**：12 / 14 / 16 / 18 / 20 / 24 / 32 / 40px（正文基准 16px，适老模式可 +2px）。
- **字距**：正文 `0`；小字(≤13px) `0.01–0.02em`；ALL CAPS（如标签）`≥0.06em`；标题(≥32px) `-0.01em`。
- **字重**：Read 400（正文）/ Emphasize 510（小标题）/ Announce 590（大标题、主 CTA）。
- 最多 2 种字体配对（display+body，等宽不算）；正文行高 1.5–1.7，标题 1.1–1.3。

---

## 5. 图标系统（锁定标注）

- **库**：`lucide-react`（已锁定，见开发计划 3.6）。MIT、SVG 线框、树摇、React 一等。`<Icon size={20} className="text-[var(--fg-2)]" />` 统一 `currentColor`。
- **尺寸**：行内 16px / 按钮内 20px / 独立图标 24px。全项目一致。
- **唯一性**：全项目唯一图标源，**禁止 emoji 图标**（P0）。
- **各页关键图标映射**（语义明确，非 emoji）：

| 场景 | Lucide 图标 |
|------|-------------|
| 首页 / 仪表盘 | `home` |
| 病历与报告 | `file-text` |
| 用药提醒 | `pill` |
| 指标趋势 | `activity` / `line-chart` |
| 成员 | `user` / `users` |
| 添加 | `plus` |
| 设置 | `settings` |
| 搜索 | `search` |
| 上传（拍照/PDF） | `upload` / `camera` |
| 编辑 / 删除 | `pencil` / `trash-2` |
| 提醒 | `bell` |
| 趋势升降 | `trending-up` / `trending-down` |
| 加密 / 解锁 | `lock` / `shield-check` |
| 日历 / 日期 | `calendar` |
| 更多 / 展开 | `more-horizontal` / `chevron-down` |
| 返回 | `chevron-left` |
| 已完成 | `check` / `check-circle` |
| 警告 / 异常 | `alert-triangle` |
| 分类筛选 | `filter` / `tag` |

---

## 6. 风格与组件基调

- **卡片**：1px `--border` + 中等圆角 `--radius-md`(12px) + 默认无阴影（用 border 区分层级）；hover 时 `border-color: var(--accent)` 而非左侧彩条（规避 AI 模板味）。禁止 `border-left` 彩色强调（P0 绝对禁令）。
- **按钮**：Primary（`--accent` 底 + `--accent-on` 字）/ Secondary（透明 + 1px border + `--accent` 字）/ Ghost（极淡底 + `--fg` 字）/ Pill（圆角）。必须覆盖状态：Default / Hover / Focus(`--focus-ring`) / Active / Disabled / Loading(skeleton/spinner) / Error / Empty / Success。
- **三大信息模式**：
  - 时间线（病历，按日期倒序、类型图标）
  - 列表+打卡（用药，今日时间线 + 全部药品卡）
  - 图表（指标，Recharts area/line + 正常区间带）
- **触摸**：最小点击区 44×44px，按钮间距 ≥8px。
- **间距**：仅 4px 网格（4/8/12/16/20/24/32/40/48）。
- **可达性**：`:focus-visible` 3px ring；`prefers-reduced-motion` 全量降级；色彩非唯一指示（图标+文字+色）。

---

## 7. 信息架构与关键页面布局

**全局导航**
- 移动（PWA）：底部 TabBar 5 项 —— `首页 / 病历 / 用药 / 指标 / 我的`（图标+文字，≤5 符合认知负荷）。
- 桌面/平板：左侧 Sidebar 同结构；顶栏常驻**成员切换器**。
- 顶栏（全端）：`[成员头像+名 ▾]`（左） · `[lock 加密态][settings]`（右）。

### 7.1 首页（Dashboard，真实仪表盘，非 Hero）
路由：`/` ｜ 布局：单列纵向分区（移动）/ 三栏卡片网格（桌面）

```
┌─[妈妈 ▾]──────────────────[lock][settings]─┐
│ 今日用药                              3项·完成1 │
│ ┌──────────────────────────────────────────┐ │
│ │ ✓ 阿莫西林 08:00 已服          [查看]     │ │
│ │ ○ 二甲双胍 13:00 待服   [标记完成]        │ │
│ │ ⚠ 缬沙坦 19:00 逾期        [标记+原因]   │ │
│ └──────────────────────────────────────────┘ │
│ 近期指标                                        │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│ │ 血压      │ │ 血糖      │ │ 体重      │      │
│ │ 128/82 ▲ │ │ 6.1 ▬    │ │ 64.2 ▼   │      │
│ │ 7日 mini  │ │ 7日 mini  │ │ 7日 mini  │      │
│ └──────────┘ └──────────┘ └──────────┘      │
│ 最近病历 (时间线 3 条)                          │
│  08-10 [检验] 血常规 · 市医院      [预览]     │
│  07-22 [门诊] 复诊记录 · 中心医院    [预览]   │
│  06-01 [影像] 胸部CT · 影像科      [预览]   │
└──────────[首页][病历][用药+][指标][我的]──────┘
```
核心组件：用药打卡卡（已服/待服/逾期三态）、指标迷你卡（大数值+趋势箭头+mini 图）、病历时间线条。交互：标记完成→本地写入+streak+；点指标卡→跳指标页；点病历→详情。响应式：桌面三栏并排，移动单列。

### 7.2 成员切换 / 管理
路由：`/members` ｜ 入口：顶栏下拉 或 "我的"页
- 卡片列表：本人（你）/ 妈妈 / 爸爸 / 儿子（头像+关系标签+各成员记录数）。
- `+ 添加成员`：关系（本人/父母/子女/其他）、姓名、生日、性别。
- 切换即改全局 `activeMemberId`（Zustand），全站数据按 `member_id` 分区（与加密 Vault 一致）。

### 7.3 病历与报告（列表 + 详情）
路由：`/records` · `/records/:id` ｜ 布局：筛选 chips + 时间线列表
- 顶：`[成员] [search] [filter chips: 全部/门诊/住院/检验/影像]`。
- 列表（倒序时间线）：每条 = 类型图标 + 标题 + 医院/日期 + 报告缩略图（从 OPFS 读密文预览）。
- FAB `+`：上传（拍照 `camera` / 选 PDF `upload`），落 OPFS 加密。
- 详情：文件预览 + 元数据（医院、科室、医生、日期、类型、备注）+ 编辑/删除（删除含确认，防误删）。
- 状态矩阵：Loading（缩略图骨架）/ Empty（"还没有病历，点 + 上传第一份"）/ Error（解密失败提示+重试）/ Populated / Edge（超长文件名省略号）。

### 7.4 用药提醒
路由：`/meds` ｜ 布局：今日时间线 + 全部药品
- Tabs：`今日 / 全部药品 / 补药`。
- 今日时间线（按提醒时间）：每条药 = 时间 + 药名 + 剂量 + 状态（已服✓ / 待服○ / 逾期⚠）+ `[标记]`。
- 全部药品：卡（药名、剂量、频次、剩余量进度条、下次提醒）。
- 补药提醒：剩余 ≤阈值时琥珀警示 + 补药入口。
- FAB `+ 添加药品`：药名、剂量、频次（每日N次/每X小时/特定星期）、提醒时间、剩余量。
- 状态：漏服→红；标记→本地写+微动效反馈（遵守 reduced-motion）。

### 7.5 指标趋势
路由：`/metrics` ｜ 布局：指标 chips + 区间切换 + 图表
- 顶：`[成员] [指标 chips: 血压/血糖/体重/心率]`。
- 区间：`7天 / 30天 / 90天`（Recharts 受控）。
- 图表：area/line + **正常区间带**（normal-range band，用 `--success-soft` 底纹），最新值大数值 + 趋势箭头（与区间对比）。
- `+ 录入一条`：数值 / 日期时间（快捷表单，校验范围，如收缩压 60–260）。
- 图表色：指标线用 `--accent`，区间带 `--success-soft`，异常点 `--danger`。色彩非唯一（点+标签+数值）。

### 7.6 Vault 解锁（首启 / 回到前台超时）
- 居中卡片：`lock` 图标 + "用主口令解锁本地加密档案" + 口令输入框 + `[生物解锁]`（若设备支持）+ "忘记口令？用恢复短语"。
- 说明小字（真实功能，非营销）："所有健康数据经 AES-GCM 本地加密，密钥永不离开本设备，不上传任何服务器。"
- 错误态：口令错误 → 红框 + "主口令不正确，还可尝试 N 次"。

---

## 8. 可达性与隐私信任 UI

- **可达性**：目标 WCAG AA，关键内容（剂量、提醒、异常）冲刺 AAA(7:1)；正文 ≥16px（适老 +2px 开关）；触摸 ≥44px；`:focus-visible` 全交互元素；VoiceOver/TalkBack 标签；`prefers-reduced-motion` 降级；色彩非唯一指示。
- **隐私信任（可见）**：顶栏常驻 `lock`/`shield-check` 加密态标识；设置页展示加密方式（Web Crypto AES-GCM + PBKDF2）；Vault 解锁流程即信任触点；首次添加家庭成员时轻量"授权/同意"提示（他人 PII）。

---

## 9. 设计系统落地约定（交接前端）

- **单一来源**：`src/design/tokens.css`（上文 CSS 变量）→ Tailwind `theme.extend` 全部 `var(--*)` 引用，禁止在组件写裸 hex（唯一例外 `#fff`/`#000`）。
- **图标**：`lucide-react` 统一导入，封装 `<Icon name size>` 组件固定 16/20/24。
- **组件**：沿用 `shadcn/ui`（Radix + Tailwind + Lucide），全部套 Token；新增组件（打卡卡/时间线/迷你指标卡）遵守 §6 基调。
- **图表**：Recharts 系列色绑定 `--accent`/`--success`/`--danger`，区间带 `--success-soft`。
- **机器可读**：随附 `docs/design-tokens.json`（前端 `import` 引用，反 AI 模板味从设计落到代码）。
- **响应式**：移动优先，断点 640/1024/1280；导航移动底部 TabBar、桌面左侧 Sidebar。

---

## 10. 下一步 / OPEN 项

- 待总监确认本方向 → 进入 Spec → 设计细化（高保真/Figma 或代码组件）→ 并行开发 + 自检。
- **OPEN（建议，待拍板）**：
  1. 主题默认：建议**浅色 + 跟随系统**，提供手动切换暗色（低成本，MyTherapy 用户强烈诉求）。
  2. 适老化：建议提供"大字号模式"开关（全局 `--text-*` +1 档），契合家庭多档案含老人。
  3. 首页指标卡默认可选指标（血压/血糖/体重/心率），MVP 固定四项即可。
