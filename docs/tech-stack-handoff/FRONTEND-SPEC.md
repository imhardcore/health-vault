# FRONTEND-SPEC.md — 前端实现规范（个人病例与健康管理系统）

> 受众：接手真实前端实现的工程师（Vite + React + TS / Tailwind + CSS 变量 / shadcn-ui / Zustand / React Router / Recharts / lucide-react）
> 来源：高保真原型 `docs/design-prototype/index.html` + 设计 token `docs/design-tokens.json`
> 性质：纯规范文档（本轮不写业务组件、不建脚手架、不碰加密存储）
> 门禁（P0）：无 emoji 图标；无紫粉渐变；无硬编码 hex（token 白名单内的 `--xxx` 取值除外）；无 bouncy easing；shadcn 风格（tokens + cva + Radix）。

---

## 0. 全局约束（P0 红线）

| 红线 | 说明 |
|------|------|
| 无 emoji | 所有图标仅用 `lucide-react`（原型用 `<svg><use href="#i-*"/></svg>` 雪碧图，id 与 lucide 名称 1:1 对应，见附录 A）。按钮/状态/提示一律文字或 Lucide。 |
| 无紫粉 | 品牌色锁定 teal `--accent #0d9488`（亮）/ `#2dd4bf`（暗）。禁止任何 purple/pink 渐变。 |
| 无硬编码 hex | 组件内禁止写 `#0d9488` 等字面值；一律引用 `var(--xxx)`。仅 `:root` token 层与 `tailwind.config` 内允许写 token 白名单取值。 |
| 无 bouncy easing | 过渡统一 `var(--ease-standard)` = `cubic-bezier(.2,0,0,1)`（即 ease-out 标准曲线）。禁止 `back`/`elastic`/`spring`。 |
| shadcn 风格 | 原语用 Radix + cva 变体；token 走 CSS 变量；`cn()` 合并 className。 |

---

## 1. 设计 token 规范

### 1.1 映射原则

原型 `:root` 是"产品语义 token"（teal 系、surface/border/meta 等）。shadcn 默认是"组件语义 token"（primary/background/foreground/muted/border/ring 等）。映射关系：**原型 token = shadcn token 的语义重命名**，一一对应，颜色值不变（保持 hex，仅集中在 token 层）。

### 1.2 Token 映射表（亮色，暗色见 1.3）

| 原型 var | 语义 | shadcn 语义 token | 取值（白名单） |
|----------|------|-------------------|----------------|
| `--bg` | 页面底色 | `--background` | `#f6f8fa` |
| `--surface` | 卡片/面板底 | `--card` / `--popover` | `#ffffff` |
| `--surface-warm` | 暖灰 hover/底 | `--muted` | `#f1f5f9` |
| `--fg` | 主文字 | `--foreground` | `#0f1c2e` |
| `--fg-2` | 次级文字 | `--foreground-secondary`* | `#334155` |
| `--muted` | 辅助文字 | `--muted-foreground` | `#5b6b7d` |
| `--meta` | 最弱说明文字 | `--meta`* | `#94a3b8` |
| `--border` | 边框 | `--border` | `#e2e8f0` |
| `--border-soft` | 细分隔线 | `--border-soft`* | `#eef2f6` |
| `--accent` | 品牌色 | `--primary` | `#0d9488` |
| `--accent-on` | 品牌色上文字 | `--primary-foreground` | `#ffffff` |
| `--accent-hover` | 品牌 hover | `--primary-hover`* | `#0f766e` |
| `--accent-active` | 品牌 active | `--primary-active`* | `#115e59` |
| `--accent-soft` | 品牌浅底（chip/tag 选中态底） | `--primary-soft`* | `#ccfbf1` |
| `--success` | 成功 | `--success` | `#16a34a` |
| `--success-soft` | 成功浅底 | `--success-soft` | `#dcfce7` |
| `--danger` | 危险/逾期 | `--danger` | `#dc2626` |
| `--danger-soft` | 危险浅底 | `--danger-soft` | `#fee2e2` |
| `--danger-on` | 危险底上文字 | `--danger-foreground`* | `#ffffff` |
| `--warn` | 提醒 | `--warning`* | `#d97706` |
| `--warn-soft` | 提醒浅底 | `--warning-soft`* | `#fef3c7` |
| `--info` | 信息 | `--info`* | `#2563eb` |
| `--info-soft` | 信息浅底 | `--info-soft`* | `#dbeafe` |
| `--focus-ring` | 聚焦环（box-shadow） | `--ring`（box-shadow 形态） | `0 0 0 3px rgba(13,148,136,.35)` |
| `--radius-sm/md/lg/pill` | 圆角 | `--radius-sm/md/lg` + `--radius-pill`* | `8/12/16/9999px` |
| `--space-1..12` | 间距 | Tailwind `spacing` 扩展 | `4..48px` |
| `--text-xs..4xl` | 字号 | Tailwind `fontSize` 扩展 | `12..40px` |
| `--motion-fast/base/slow` | 过渡时长 | Tailwind `transitionDuration` 扩展 | `150/200/300ms` |
| `--ease-standard` | 标准曲线 | Tailwind `transitionTimingFunction.ease` | `cubic-bezier(.2,0,0,1)` |
| `--topbar-h` / `--tabbar-h` | 顶/底栏高 | `--topbar-h` / `--tabbar-h`* | `56 / 64px` |
| `--shadow-flat/ring/raised/overlay` | 阴影 | Tailwind `boxShadow` 扩展 | 见 1.4 |
| `--scrim-light/dark` | 遮罩 | `--scrim`* | `rgba(15,28,46,.45)` / `rgba(3,7,18,.62)` |
| `--font-display/body/mono` | 字体 | Tailwind `fontFamily` 扩展 | Inter, Noto Sans SC / JetBrains Mono |

> 标 `*` 为 shadcn 默认未提供的 token，需在 `globals.css` 与 `tailwind.config` 中显式补充（仍是白名单 hex，合规）。

### 1.3 暗色（`[data-theme="dark"]`）

原型已内置暗色覆盖：surface `#131c2e`、bg `#0b1220`、accent `#2dd4bf`、accent-on `#042f2a`、border `rgba(255,255,255,.09)`、focus-ring `rgba(45,212,191,.40)`，以及 `--danger #f87171` / `--success #22c55e` 等。实现方式：组件只引用 `var(--xxx)`，**暗色只需在 `[data-theme="dark"]` 块覆写同一组变量**，组件样式零改动。另有适老化 `[data-font="large"]`（`--text-*` 整体 +1 档）与高对比 `[data-contrast="high"]`（覆写 `--fg/--fg-2/--muted/--meta`），均走变量层，不进组件。

### 1.4 Tailwind theme 配置草案

```ts
// tailwind.config.ts（节选）
import type { Config } from "tailwindcss";

export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        "foreground-secondary": "var(--foreground-secondary)",
        card: "var(--card)",
        popover: "var(--popover)",
        muted: { DEFAULT: "var(--muted)", foreground: "var(--muted-foreground)" },
        meta: "var(--meta)",
        border: "var(--border)",
        "border-soft": "var(--border-soft)",
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
          hover: "var(--primary-hover)",
          active: "var(--primary-active)",
          soft: "var(--primary-soft)",
        },
        success: { DEFAULT: "var(--success)", soft: "var(--success-soft)" },
        danger: { DEFAULT: "var(--danger)", soft: "var(--danger-soft)", foreground: "var(--danger-foreground)" },
        warning: { DEFAULT: "var(--warning)", soft: "var(--warning-soft)" },
        info: { DEFAULT: "var(--info)", soft: "var(--info-soft)" },
        ring: "var(--ring)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        pill: "var(--radius-pill)",
      },
      spacing: {
        "1": "var(--space-1)", "2": "var(--space-2)", "3": "var(--space-3)",
        "4": "var(--space-4)", "5": "var(--space-5)", "6": "var(--space-6)",
        "8": "var(--space-8)", "10": "var(--space-10)", "12": "var(--space-12)",
        topbar: "var(--topbar-h)", tabbar: "var(--tabbar-h)",
      },
      fontSize: {
        xs: ["var(--text-xs)", { lineHeight: "1.4" }],
        sm: ["var(--text-sm)", { lineHeight: "1.5" }],
        base: ["var(--text-base)", { lineHeight: "1.6" }],
        lg: ["var(--text-lg)"],
        xl: ["var(--text-xl)"],
        "2xl": ["var(--text-2xl)"],
        "3xl": ["var(--text-3xl)"],
        "4xl": ["var(--text-4xl)"],
      },
      fontFamily: {
        display: "var(--font-display)", body: "var(--font-body)", mono: "var(--font-mono)",
      },
      transitionDuration: {
        fast: "var(--motion-fast)", base: "var(--motion-base)", slow: "var(--motion-slow)",
      },
      transitionTimingFunction: { standard: "var(--ease-standard)" },
      boxShadow: {
        flat: "var(--shadow-flat)",
        ring: "var(--shadow-ring)",
        raised: "var(--shadow-raised)",
        overlay: "var(--shadow-overlay)",
      },
    },
  },
  plugins: [],
} satisfies Config;
```

> 注意：暗色下的 `--shadow-overlay` 需用 `0 12px 40px rgba(0,0,0,.55)`（原型已给），随主题变量切换，无需 `dark:` 前缀。

### 1.5 token 落点分工

- `src/styles/tokens.css`：`::root` / `[data-theme="dark"]` / `[data-font="large"]` / `[data-contrast="high"]` 四组变量（**唯一允许写 hex 的地方**）。
- `src/styles/globals.css`：`@layer base` 内 `:focus-visible { box-shadow: var(--ring); }`、body 字体、`scrollbar` 配色等（原型 `:focus-visible` / `::-webkit-scrollbar-thumb` 已定义）。
- 组件层：只消费 `bg-card text-foreground border-border` 等语义类，**绝不出现 hex**。

---

## 2. 组件原语清单（基于 shadcn 风格）

> 逐一对标原型已有实现（给出 class/结构参考），并标注真实组件化注意项。

### 2.1 Button
- 原型参考：`.btn`（`:409`），变体 `.btn-primary/.btn-secondary/.btn-ghost/.btn-danger`（`:415-422`），尺寸 `.btn-sm`（`:424`，min-h 36）。圆角用 `--radius-sm`（8px，非 pill）。icon-btn 为 pill 圆形（`.icon-btn` `:254`，44px 方/圆混用）。
- shadcn 实现：`components/ui/button.tsx`，`cva` 变体 `variant: primary|secondary|ghost|danger`，`size: default|sm|icon`。
- 注意项：
  - `primary` 用 `bg-primary hover:bg-primary-hover active:bg-primary-active text-primary-foreground`，禁用写死 hover 色。
  - 过渡用 `transition-colors duration-fast ease-standard`（统一时长/曲线）。
  - `icon-btn` 单独抽 `Button size="icon"`；原型里 `is-ok` 用 `text-success` 态（加密盾牌），不是新变体，用 `className` 覆盖即可。

### 2.2 Input / Textarea / Select
- 原型参考：`.input/.select/.textarea`（`:499-503`），`:focus-visible` 描边 `--accent` + `--focus-ring`；`.field label/.req/.help/.field-error`（`:495-534`）；日期 `::-webkit-calendar-picker-indicator` 暗色 `invert(1)`（`:528`）。
- shadcn 实现：`components/ui/input.tsx`、`textarea.tsx`、`select.tsx`（Radix Select）。
- 注意项：
  - `Select` 用 Radix，原生 `.select` 箭头是内联 svg data-uri（`:520`），真实实现改用 Lucide `ChevronDown` 伪元素或 `select.tsx` 自带。
  - `.field-error .input` 红边框 -> 给 Input 加 `aria-invalid` + `data-error` 态，`cva` 扩展 `error` 变体（border-danger）。
  - 密码/解锁输入（vault）属安全输入，归存储工程师约定字段，前端只接 `aria-invalid` 与错误态。

### 2.3 Dialog / Sheet（底部抽屉）
- 原型参考：`.sheet`（底部抽屉，`data-open="sheetRecord"/"sheetMed"`，见 `:965/:1024`）、`.dropdown`（成员切换 `:977`，`role="menu"`）、`.search-panel`（`:432`，absolute 浮层）、`.vault`（锁屏 `:2769` 起，`is-open` 遮罩）。
- shadcn 实现：`components/ui/dialog.tsx`（Radix Dialog）—— vault 锁屏用 `Dialog` 或 `AlertDialog`；底部抽屉用 `sheet.tsx`（Radix Dialog + side=bottom）；成员下拉用 `dropdown-menu.tsx`（Radix DropdownMenu，自带 `role=menu/menuitemradio`）。
- 注意项：
  - 原型 `.vault` 是**全屏模态**（解锁前不可关闭），用 `Dialog` 且 `onInteractOutside`/`onEscapeKeyDown` 阻止关闭。
  - 抽屉圆角 `var(--radius-md)`，遮罩 `var(--scrim)`。
  - 搜索面板位置 `absolute top:100%` + `width:min(680px,...)`（`:432-435`），真实用 `Command`（cmdk）居中 Popover 更稳，但注意隐私约束（见 4.4）。

### 2.4 Card / UCard（单元卡）
- 原型参考：`.card/.card-pad/.card-link`（`:336-341`）；`.ucard`（`:345`，含 `.ucard-head/.ucard-sub/.ucard-count/.ucard-body/.ucard-foot` 与 `.ucard-empty`）。`box-shadow: var(--elev-raised)`，min-height 380（`:345`）。
- shadcn 实现：`components/ui/card.tsx`（Card/CardHeader/CardContent/CardFooter）。`UCard` 作为**业务复合组件** `components/cards/UCard.tsx`，内部复用 Card 原语 + 自定义 head/body/foot 插槽。
- 注意项：
  - `ucard-body` 可滚动 `overflow:auto` + 自定义滚动条（`:360-364`） -> 抽 `ScrollArea`（Radix）或保留原生 + 滚动条 CSS。
  - `ucard-count` 用 `--font-mono` + 椭圆 pill（`:354`） -> 独立 `Badge variant="count"`。
  - `ucard-link:hover` 描边变 accent（`:341`） -> `Card` 加 `hover:border-primary` 交互态（注意仅链接卡有，业务卡不一定）。

### 2.5 Chip（指标选择 / 筛选）
- 原型参考：`.chip`（`:466`，`aria-pressed`，选中态 `bg-accent` + `color-accent-on`）；`.chips` 横向滚动容器（`:463`，`role="group" aria-label="选择指标"`）；`data-auto="1"` 红点 `::after`（`:475`，AUTO 异常追加指示）。
- shadcn 实现：无原生 chip；用 `components/ui/toggle-group.tsx`（Radix ToggleGroup，`type="single"`）封装，或直接 `toggle.tsx`。分组容器套 `ToggleGroup` 即可获得 `role=group`。
- 注意项：
  - 红点**必须用 CSS `::after` + `data-auto` 属性**实现（`:474-475`），**禁止替换为 emoji 圆点**。暗色下 `box-shadow: 0 0 0 2px var(--surface)` 让红点浮起，保留。
  - `chip .cnt`（`:472`，计数 `.opacity-.75`）保留为可选子节点。
  - `segmented` 控件（`.segmented` `:165`，review-bar 用 `aria-pressed`）同属 ToggleGroup 风格，但视觉为 pill 轨道 + 滑块白底；可另建 `Segmented` 组件（Radix ToggleGroup + `data-state` 样式）。

### 2.6 Badge / Tag / Status
- 原型参考：`.tag/.tag-ok/.tag-bad/.tag-accent`（`:477-484`，浅底 pill 文字）；`.status/.status-done/.status-late/.status-todo`（`:486-489`，带 Lucide 图标的行内状态）。
- shadcn 实现：`components/ui/badge.tsx`（`cva` 变体 `default|ok|bad|accent|soft`）。`status-*` 作为带图标的 Badge 复用，图标用 lucide-react。
- 注意项：
  - `tag-accent` 暗色需 `color: var(--accent)`（`:484` 特例覆盖 `accent-active`） -> Badge `accent` 变体加 `[data-theme=dark]:text-primary`。
  - `status-late` 用 `text-danger`（`:489`），逾期用药行 `.med-row.is-late` 还有 `inset 3px 0 0 var(--danger)` 左边条（`:565`，暗色转 `background:transparent` `:566`） -> 该态在 MedRow 组件实现，不进 Badge。

### 2.7 Toast
- 原型参考：原型未显式出现 toast 组件（反馈走 `.notice.notice-soft` 内联 `:598`）。但上传/标记完成/锁屏等动作需轻提示。
- shadcn 实现：`components/ui/toast.tsx` 或 `sonner`。统一走 `useToast()`。
- 注意项：toast 配色复用 `--success-soft/--danger-soft` 浅底 + 对应前景；图标 Lucide，无 emoji。

### 2.8 派生原语（一并纳入 ui 层）
- **Switch**：`.switch[aria-checked]`（`:540-546`，设置页 font/density/contrast） -> `components/ui/switch.tsx`（Radix Switch）。
- **Avatar**：`.avatar/.avatar-lg`（`:250-252`） -> `components/ui/avatar.tsx`（首字母占位，无图片源）。
- **Segmented**：见 2.5（review-bar）。
- **Notice**：`.notice.notice-soft`（`:598`） -> `components/ui/notice.tsx`（info/warn 软提示，可加 `notice-amber` 变体如 `:1067`）。
- **Search/Command**：`.top-search` + `.search-panel`（`:259`/`:432`） -> `components/ui/command.tsx`（cmdk）+ Popover；注意隐私约束（见 4.4）。
- **Tabs**：`.tab`（底栏 `role` 用 `aria-current`）与 meds 内 `role="tab" aria-selected`（`:1741`）两处语义不同——底栏是导航（走 Router `NavLink` `aria-current="page"`），meds 内是视图切换（走 Radix Tabs `role=tab` + `data-tabpanel hidden`）。

---

## 3. 页面映射（React 路由 + 组件拆分）

### 3.1 路由表（React Router v6）

| 路径 | 页面组件 | 原型 `data-screen` | 说明 |
|------|----------|--------------------|------|
| `/` | `HomePage` | `home` | 首页等高清网格 |
| `/records` | `RecordsPage` | `records` | 病历与报告列表（筛选 + 搜索） |
| `/records/:id` | `RecordDetailPage` | `record-detail` | 病历详情 |
| `/meds` | `MedsPage` | `meds` | 用药提醒（tabs：今日/全部/补药） |
| `/metrics` | `MetricsPage` | `metrics` | 指标趋势（chip 选择 + 大图） |
| `/members` | `MembersPage` | `members` | 家庭成员 |
| `/settings` | `SettingsPage` | `settings` | 我的（主题/字号/密度/对比/锁） |
| （全局） | `LockGate` | `vault` | 解锁模态，覆盖全站 |
| （全局） | `GlobalSearch` | `search-panel` | 顶栏搜索浮层 |

> 原型导航（`.side-link` `:903-918` / `.tab` `:2225-2233`）：home / records / meds / metrics / members / settings。无独立 reports、prescriptions 路由——它们与 records 共用 `records` 列表，按 `data-type`（out/in/lab/img/rx）与筛选 chip 区分；`reports`/`prescriptions` 作为 records 的过滤视图或后续路由扩展，**不在本轮强制**。

### 3.2 文件建议路径

```
src/
  styles/        tokens.css  globals.css
  lib/           utils.ts(cn)  tokens.ts(类型)  icons.ts(lucide 映射)
  components/
    ui/          button input textarea select dialog sheet dropdown-menu
                 card badge toggle-group switch avatar notice command tabs toast scroll-area
    layout/      AppShell Sidebar Topbar TabBar MemberMenu GlobalSearch LockGate
    cards/       UCard MetricCard TrendChart RecordRow MedRow NoticeBar EmptyState
    charts/      TrendChart.tsx (手写 SVG，见 4.1)
  features/
    home/        HomePage.tsx  useHomeData.ts
    records/     RecordsPage.tsx  RecordDetailPage.tsx  RecordFilters.tsx  RecordList.tsx
    meds/        MedsPage.tsx  MedTabs.tsx  MedRow.tsx
    metrics/     MetricsPage.tsx  MetricChips.tsx  TrendChart.tsx
    members/     MembersPage.tsx  MemberMenu.tsx
    settings/    SettingsPage.tsx  AppearanceSettings.tsx
  store/         ui.store.ts (theme/font/density/contrast 外观态)  <- Zustand（前端自有）
                 vault.store.ts (useVaultStore: status/currentMemberId/members/error/busy)  <- 存储层提供，前端仅消费
  data/          useLiveRecords.ts (记录/用药/指标取数 hook)  <- 存储层提供，前端仅消费
  routes.tsx
```

### 3.3 HomePage 组件树草图

```
<AppShell>                       // 顶栏 + 侧栏(桌面) + 底栏(移动) + <Outlet/>
  <Topbar>                       // .topbar: topbar-context + member-btn + GlobalSearch + top-actions
    <TopbarContext/>             // 日期 + 同步状态（:926）
    <MemberMenu/>                // member-btn + dropdown（:936/:977）
    <GlobalSearch/>              // top-search + search-panel（:940）
  </Topbar>
  <HomePage>                     // .screen[data-screen=home]
    <section.home-grid>          // 等高网格（syncHomeRowHeights，见 4.2）
      <UCard title="今日用药">    // .ucard（:1016）+ MedRow ×3 + NoticeBar
      <UCard title="近期就诊安排"> // 日历卡
      <UCard title="指标概览">     // MetricCard + TrendChart(viewBox 320×140) + MetricChips
      <UCard title="近期病历">     // RecordRow ×4 + 「查看全部」
      <UCard title="检验报告">     // RecordRow(lab) ×3
      <UCard title="近期处方">     // RecordRow(rx) ×3
    </section>
  </HomePage>
</AppShell>
```

### 3.4 其它页面要点
- **RecordsPage**：`.rec-toolbar`（搜索 + 图标按钮 `:385`）、`.chips` 类型筛选（out/in/lab/img/rx）、`rec-grid`（`:374`）。列表项 `RecordRow`（`role=button` 整行可点，`data-type` 决定图标/标签）。
- **MedsPage**：`Segmented`/Tabs（`role=tab` `:1741`）切换 今日/全部/补药；`MedRow` 含 `med-time`(mono) + `status` + 标记完成按钮；`is-late` 左边条。
- **MetricsPage**：`MetricChips`（`aria-pressed` 单选）+ `TrendChart`（viewBox 640×200，双线 + 正常区间 band + 超范围红点，`:1953`）+ `legend`（`:627`）。与首页 mini 图共用 `TrendChart` 组件，仅 viewBox/数据点不同。
- **MembersPage**：成员列表 + 切换；`MemberMenu` 复用到顶栏。
- **SettingsPage**：`Switch` 组（字号/密度/对比）+ 主题切换 + 成员入口 + 锁屏入口；均受 `ui.store` 控制并写 `data-*` 到 `<html>`。

---

## 4. 已知实现点标注（技术注意项）

### 4.1 趋势卡 SVG 折线（手写 vs Recharts）
- 原型结构：`viewBox="0 0 320 140"`（首页 mini `:1182`；metrics 大图 `640×200` `:1953`），元素类 `g-band`(正常区间矩形) / `g-grid`(虚线网格) / `g-line`(主序列 polyline) / `g-line-2`(副序列，血压双线) / `g-dot` / `g-dot-bad`(超范围红点) / `g-axis` / `g-axis-x`(X 轴日期，mono 字体) / `g-thr`(阈值线)。样式全部走 CSS 类（`:587-596`、`:617-627`），故 **暗色随变量自动生效**。
- 坐标算法：原型 `renderChart()`（`:2876-2928`）手算 `xs/ys/bandY`，含双线各自 min/max 归一化（避免 NaN）、`bad` 索引决定红点。
- 真实组件化建议：
  - **保留手写 SVG**，封装为 `<TrendChart data={...} viewBox="320 140|640 200" dual? />`（放 `components/charts`）。理由：Recharts 难以直接表达「正常区间 band + 超范围红点 + 阈值线 + y 轴首尾数值标签 + X 轴 mono 日期」这套定制视觉，且组件靠 CSS 类驱动主题，Recharts 需额外注入 `stroke="var(--accent)"` 等。
  - 抽象坐标工具 `useTrendGeometry(points, {w,h,pad})` 返回 `line/line2/band/dots` 的 SVG path 字符串；`bad` 数组驱动 `g-dot-bad`。
  - **仅当** metrics 页需要 hover tooltip / 缩放交互时，才考虑 Recharts 作为可选项；首页 mini 图一律手写（轻量、SSR 友好）。
  - 无障碍：`role="img"` + 动态 `aria-label`（原型 `:2927` 已写「X 轴为 8/6 至 8/12」），保留。

### 4.2 等高网格 syncHomeRowHeights
- 原型逻辑（`:2950-2983`）：仅 `min-width:900px` 生效；取首行 4 卡 + 次行 3 卡（`home-grid` + `home-rec-grid` 子元素，排除 `.span-full`），测 `getBoundingClientRect().height` 取最大值 -> 写 `document.documentElement.style.setProperty("--row-h", max+"px")`；`.home-grid > .ucard`（`:382`）`min-height:var(--row-h,380px)` 继承。监听 `ResizeObserver`（观察每个卡）+ `window resize`（passive）。
- 真实组件化建议：
  - 抽 **自定义 hook `useEqualRowHeight(gridRef, {minWidth:900, min:120})`**：在 `useLayoutEffect` 内 `recalc()`，用 `ResizeObserver` 观察卡片节点；卸载时 `ro.disconnect()`。
  - 用 `useRef` 拿 grid 与子卡，避免直接 `document.querySelector`（React 下不稳妥）。
  - 移动端（<900px）不写 `--row-h`（原型 `matchMedia` 守卫 `:2951`），卡片自然高度。
  - 注意 React 重渲染导致卡片尺寸变化会触发 RO -> 形成闭环，`recalc` 内只写 max 值、加 `Math.round` 收敛即可。

### 4.3 顶栏 context（日期 + 同步状态，成员 btn 独立）
- 原型结构（`:926-939`）：`topbar-context`（按钮，`aria-label="当前成员档案上下文"`：ctx-icon 盾牌 + ctx-today 日期 + ctx-dot + ctx-sync 上次同步时间） -> 与 `member-btn`（头像 + chevron-down，`aria-expanded`/`aria-haspopup`）**两个独立按钮**，中间插 `top-search`。移动端搜索态 `.is-search` 隐藏 context（`:802`）。
- 真实组件化建议：
  - `TopbarContext` 与 `MemberMenu` 拆成两个组件，互不嵌套；同步状态/当前成员来自 `useVaultStore`（`currentMemberId` + 同步时间戳字段），**不进 `ui.store`**；`ui.store` 仅持有外观态（主题/字号/密度/对比）。
  - `member-btn` 用 Radix DropdownMenu（自带 `aria-expanded`/`haspopup`/`role=menu`）；原型手写 `dd-item role="menuitemradio" aria-checked`（`:979`） -> DropdownMenuRadioItem。
  - 搜索态隐藏 context 用 `data-search` 属性 + CSS（不靠 class 操作 DOM 树）。

### 4.4 隐私相关的搜索面板
- 原型 `.search-panel`（`:432`）与 `sp-foot` 注明：「类型筛选基于明文索引（零解密）；关键词模糊匹配标题/医院/医生（解锁后建内存索引，锁屏即清空）」（`:959`）。
- 真实组件化注意：
  - 搜索结果 `aria-live="polite"`（`:958`）保留。
  - **列表数据走 `useLiveRecords(domain, memberId)`**（见 §6.2），不自行查库/解密；结果集再在前端做明文关键词/类型过滤。
  - 内存索引由存储层在解锁后提供，前端只渲染，不持久化查询；`status !== 'unlocked'`（含 `locked`/`setup`/`unlocking`/`error`）时清空结果 state。

### 4.5 chip 红点（AUTO 异常追加指示）
- 见 2.5：`chip[data-auto="1"]::after` 红点（`:474-475`）。语义 = 该指标有系统自动追加的异常读数。真实用 `data-auto` 属性 + CSS，不替换 emoji；`MetricChips` 选中态 `aria-pressed` 与红点并存。

### 4.6 锁屏（vault / LockGate）
- 原型 `vault`（`:2769` 起）`is-open` 遮罩 + `#vaultForm` 提交解锁；错误态 `field-error`；`data-lock`/`data-unlock` 触发。
- 真实组件化（严格消费 `useVaultStore`，见 §6.1）：
  - 全屏模态用 Radix Dialog 且阻止 `onInteractOutside`/`onEscapeKeyDown` 关闭；显隐由 `useVaultStore.status` 驱动，不自管 `is-open` class。分态：`setup` -> 创建主口令 + 一次性展示恢复短语；`locked` -> 解锁表单；`unlocking` -> PBKDF2 进度（禁用输入）；`error` -> 展示 `VaultError` 错误态。**无 `consent` 全局态**（未同意走 §6.3 的 per-record 引导）。
  - 提交调用 `unlock(pwd)` / `unlockByPhrase(phrase)`；`busy` 驱动按钮禁用 + 输入禁用。
  - 错误态由 `error`（承载 `VaultError` 码）映射到 `.field-error` + `aria-invalid`（WRONG_PASSWORD 等，见 §6.3）。
  - **加密/校验逻辑归存储层**，前端只接 store 状态与错误码，不 import 任何 crypto/HTTP/Dexie。

---

## 5. a11y 清单（真实组件须保留）

| 原型实现 | 位置 | 真实组件保留要点 |
|----------|------|------------------|
| `aria-label` 纯图标按钮 | `topbar-context`(:926) / `icon-btn`(:963-972) / `top-search-input`(:942) / `member-btn`(:936) | 所有 icon-only 按钮/输入必须带 `aria-label`；Lucide 图标 `aria-hidden`。 |
| `aria-pressed` | `chip`(:471) / `segmented`(:172) / `sp-chip`(:448) | ToggleGroup/Toggle 自动带；保持单选语义。 |
| `aria-expanded` + `aria-haspopup` | `member-btn`(:936) | DropdownMenu 自动管理。 |
| `role="menu"` + `aria-labelledby` | `dropdown`(:977) | 成员下拉容器。 |
| `role="menuitemradio"` + `aria-checked` | `dd-item`(:979) | DropdownMenuRadioItem。 |
| `role="group"` + `aria-label` | `chips`(:1177/:1922) / `sp-filters`(:948) | 指标/筛选分组。 |
| `aria-live="polite"` | `searchResults`(:958) | 搜索结果动态播报。 |
| `role="search"` | `top-search`(:940) | 搜索区语义。 |
| `aria-current="page"` | `side-link`(:206) / `tab`(:314) | 当前导航高亮（NavLink 自动）。 |
| `role="tab"` + `aria-selected` | meds tabs(:1741) | Radix Tabs 自动；配 `data-tabpanel hidden`（`:3033`）。 |
| `svg role="img"` + `aria-label` | `trend-svg`(:1182) / `chart`(:1953) | 图表需文本替代描述。 |
| `:focus-visible` 环 | `:133` | 全局 `box-shadow: var(--ring)`；组件不覆盖。 |
| 装饰图标 `aria-hidden` | 所有 `<use href="#i-*">` | Lucide `<Icon aria-hidden />`。 |
| `aria-invalid` / `.field-error` | `:531` | 表单错误态关联。 |

> 额外：颜色对比已满足 WCAG AA（fg `#0f1c2e` on bg `#f6f8fa`）；高对比模式 `[data-contrast="high"]`（`:113`）保留。禁止用颜色单独传达状态（status 已带 Lucide 图标 + 文字，符合）。

---

## 6. 与存储层消费契约（依据 STORAGE-DESIGN.md 第 6 节）

前端只消费、不实现加密/HTTP。数据流向：组件 -> `useVaultStore` / `useLiveRecords`（store 层） -> service -> repository（Dexie liveQuery + 解密）。

### 6.1 useVaultStore（锁屏 / 成员）
- 状态： `{ status, currentMemberId, members, error, busy }`
  - `status`：驱动 `LockGate` 显隐与全局可交互态。**权威取值（STORAGE-DESIGN.md §5.1/§6.1）：`setup | locked | unlocking | unlocked | error`**，无 `consent` 全局态。
    - `setup`：无 Vault（首次初始化）-> `LockGate` 走「创建主口令 + 一次性展示恢复短语」流程。
    - `locked`：Vault 已存在未解锁 -> 显示解锁表单（密码 / 恢复短语）。
    - `unlocking`：PBKDF2 派生中 -> 展示进度，禁用输入（`busy` 亦可用于此）。
    - `unlocked`：已解锁 -> 正常渲染各页。
    - `error`：携带 `VaultError` 码（见 6.3）-> 错误态。
  - `consent` 澄清：**「未同意」不是全局 Vault 状态**。他人成员未知情同意时，由 `addRecord` 抛 `VaultError(CONSENT_REQUIRED)`（AC-17）；成员级同意时间戳 `consent_at` 在 `members` 表。UI 据此引导补授权，不新增全局 consent 态。
  - `currentMemberId` / `members`：驱动 `MemberMenu`、顶栏头像、各页取数的 member 维度。
  - `error`：承载 `VaultError` 码，映射到 UI 错误态（见 6.3）。
  - `busy`：解锁提交中的 loading 态（禁用按钮 + 禁用输入），与 `unlocking` 配合。
- 动作（仅调用，不实现）： `unlock(pwd)` / `unlockByPhrase(phrase)` / `lock()` / `switchMember(id)` / `refreshMembers()`。

### 6.2 useLiveRecords(domain, memberId)
- 记录/用药/指标/就诊读取统一走此 hook，返回 `{ data, loading, error }`；内部 Dexie liveQuery + 解密，**先索引收窄再解密**（前端不碰 SQL/crypto）。
- `domain` **权威取值（STORAGE-DESIGN.md §5.3），与 Dexie 表一一对应，hook 调用必须与之完全一致**：
  - `'records'`     病历报告（records 表；内部按 `payload.kind` 细分 `lab/prescription/outpatient/inpatient/imaging`）
  - `'visits'`      就诊安排（visits 表）——独立 domain，建议保留为独立功能（首页「近期就诊安排」卡 + 可能的就诊页），**不要并入 records**
  - `'medications'` 用药计划（medications 表；`med_doses` 经 `medicationId` 展开，非独立 domain）
  - `'metrics'`     慢病指标（metrics 表）
- `memberId` 取自 `useVaultStore.currentMemberId`。
- **`RecordDomain`（表级 4 值）与 `RecordType`（产品口径 5 值：`visit/medication/lab/prescription/metric`，见 §4）必须区分，勿混用**：RecordsPage 的筛选 chip（`data-type` = out/in/lab/img/rx）是对 `records` 域内 `payload.kind` 的过滤，不是切换 domain。
- 页面取数约定：
  - RecordsPage / RecordDetailPage -> `useLiveRecords('records', memberId)`（再按 `payload.kind` 前端过滤）
  - MedsPage（路由名 `meds`）-> `useLiveRecords('medications', memberId)`
  - MetricsPage -> `useLiveRecords('metrics', memberId)`
  - HomePage「近期就诊安排」卡 -> `useLiveRecords('visits', memberId)`
  - HomePage 其余卡（用药/报告/处方）-> 同源 `medications` / `records` / `metrics` 的子集（按首页所需类型/时间窗取）
- 状态处理： `loading` -> Skeleton；`error` -> 复用 §2.7 Toast + 空态 `EmptyState`；`status !== 'unlocked'` 时本 hook 不应被调用（由 `LockGate` 拦截）。

### 6.3 VaultError -> UI 映射
| 码 | UI 表现 |
|----|---------|
| WRONG_PASSWORD | 解锁表单 `.field-error`（红框 + 文案），输入框 `aria-invalid` |
| DECRYPT_FAILED | 列表/详情错误态 Toast + `EmptyState`（不泄露明文） |
| CONSENT_REQUIRED | 写他人成员记录时抛（AC-17）；UI 引导该成员补授权（`members.consent_at`），非全局锁屏态 |
| （其他） | 通用错误 Toast + 重试 |

### 6.4 边界红线
- 组件禁止 `import` crypto / fetch / Dexie；一律经 store 层。
- 搜索：明文/内存索引由存储层在解锁后提供，前端只渲染 `useLiveRecords`/索引结果，`aria-live` 保留，锁屏即清空。
- 加密状态（AES-GCM）、同步时间戳归存储层；前端只消费 `status`/`error` 与同步字段。

---

## 附录 A：原型图标雪碧图 -> lucide-react 映射

原型用 `<svg class="ico"><use href="#i-*"/></svg>`；真实实现删除雪碧图，改用 `lucide-react` 同名组件：

| 原型 id | lucide-react | 原型 id | lucide-react |
|---------|--------------|---------|--------------|
| i-home | `Home` | i-shield-check | `ShieldCheck` |
| i-file-text | `FileText` | i-search | `Search` |
| i-pill | `Pill` | i-more-horizontal | `MoreHorizontal` |
| i-activity | `Activity` | i-pencil | `Pencil` |
| i-user | `User` | i-trash-2 | `Trash2` |
| i-users | `Users` | i-x | `X` |
| i-plus | `Plus` | i-sun | `Sun` |
| i-minus | `Minus` | i-moon | `Moon` |
| i-bell | `Bell` | i-type | `Type` |
| i-lock | `Lock` | i-fingerprint | `Fingerprint` |
| i-calendar | `Calendar` | i-key-round | `KeyRound` |
| i-upload | `Upload` | i-stethoscope | `Stethoscope` |
| i-download | `Download` | i-bed-double | `BedDouble` |
| i-camera | `Camera` | i-test-tube | `TestTube` |
| i-check | `Check` | i-scan | `Scan` |
| i-check-circle | `CheckCircle` | i-heart-pulse | `HeartPulse` |
| i-circle | `Circle` | i-droplet | `Droplet` |
| i-alert-triangle | `AlertTriangle` | i-weight | `Weight` |
| i-chevron-down | `ChevronDown` | i-database | `Database` |
| i-chevron-left | `ChevronLeft` | i-refresh | `Refresh` |
| i-chevron-right | `ChevronRight` | i-building-2 | `Building2` |
| i-filter | `Filter` | i-flask-conical | `FlaskConical` |
| i-trending-up | `TrendingUp` | i-calendar-plus | `CalendarPlus` |
| i-trending-down | `TrendingDown` | i-tag | `Tag` |
| i-clipboard-list | `ClipboardList` | i-map-pin | `MapPin` |
| i-user-plus | `UserPlus` | i-bell-ring | `BellRing` |
| i-plus-circle | `PlusCircle` | i-calendar-clock | `CalendarClock` |
| i-hospital | `Hospital` | i-file-plus | `FilePlus` |
| i-clock | `Clock` | i-calendar-check | `CalendarCheck` |

> 统一封装 `components/ui/Icon.tsx`：`icon="ShieldCheck"` 形式或按需 import；尺寸走 `ico`/`ico-16`（16px）约定类。

---

## 附录 B：与上下游的交接边界

- **架构师**：脚手架、路由表、Zustand store 骨架、shadcn `ui/` 初始化由此规范驱动（tokens.css / tailwind.config 见 §1）。
- **存储工程师**：提供 `useVaultStore`（§6.1：`status/currentMemberId/members/error/busy` + `unlock/unlockByPhrase/lock/switchMember/refreshMembers`）与 `useLiveRecords(domain, memberId)`（§6.2：`{data,loading,error}`，内部 Dexie liveQuery + 解密、先索引收窄再解密）；错误用 `VaultError` 码（WRONG_PASSWORD / DECRYPT_FAILED / CONSENT_REQUIRED）。前端只消费、不 import crypto/HTTP/Dexie（§6.4）。
- **前端（本轮）**：仅产出本规范；下一步可据 §2/§3 落地 `ui/` 原语与页面壳（待架构师脚手架就绪）。
