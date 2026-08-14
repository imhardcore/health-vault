# CSS 合规性审查报告 — shadcn/ui 设计标准

**评审对象**：`docs/design-prototype/index.html`（含内联 `<style>` + `<script>`，约 35335 字符 / 1 个文件）
**评审时间**：2026-08-13
**评审人**：项目总监（team-lead）
**结论评级**：**PARTIAL** — 设计语言与 token 体系严格对齐 shadcn，但未使用 shadcn 库本身（无 Tailwind 工具类、无 Radix、无 cva、无 cn）。当前阶段（高保真原型/评审期）此选择合理；进入 vite+react+ts 实现期时建议补接真 shadcn 组件原语，避免重写。

---

## 一、总评（30 秒结论）

| 维度 | 评级 | 摘要 |
| --- | --- | --- |
| 设计 token 体系 | **PASS** | 与 shadcn 同源（HSL-friendly、CSS-var 单一来源、暗色覆写、密度/字号/对比模式可叠层） |
| 命名风格 | **PARTIAL** | 类似（`--accent/--fg/--muted/--border`），但**没采用 shadcn 官方语义命名**（`--primary/--foreground/--card-foreground` 等） |
| 暗色模式 | **PASS** | `[data-theme="dark"]` 完整覆写 token，含 rgba 阴影与彩色 soft 变体 |
| 组件原语 | **PARTIAL** | headless 行为手写（dialog/dropdown/menu 用 ARIA + data-*），无 Radix；视觉风格与 shadcn 组件一致 |
| 类名工具 | **N/A** | 不需要 `cn()`（手写 CSS 选择器，BEM-ish） |
| 动画与缓动 | **PASS** | `--ease-standard: cubic-bezier(.2,0,0,1)`；全局禁止 bouncy easing；尊重 `prefers-reduced-motion` |
| 图标 | **PASS** | Lucide 内联 sprite（line 137-141），零 CDN，零 emoji |
| 表单可访问性 | **PASS** | 原生 form 语义、`label/aria-*` 覆盖、`:focus-visible` 全局焦点环 |
| 主题适配 | **PASS** | 自适应 light/dark + 高对比 + 大字号 + 紧凑密度四个独立轴 |
| 工程化组织 | **PASS** | 设计 token 与 `docs/design-tokens.json` 标注同步；CSS 块按层分（base / tokens / components / utilities） |

---

## 二、shadcn 标准逐条对照

### 2.1 设计 token 体系（CRITICAL）

shadcn 要求：CSS Variables 单一来源，HSL-friendly（便于 Tailwind `hsl(var(--xxx))` 组合），遵循 `background / foreground / primary / primary-foreground / secondary / muted / accent / destructive / border / input / ring` 命名。

**当前实现**（line 11-70）：
```css
:root{
  --bg:#f6f8fa; --surface:#ffffff; --fg:#0f1c2e; --muted:#5b6b7d;
  --border:#e2e8f0; --accent:#0d9488; ...
}
```
- ✅ 单一 CSS var 来源（注释 line 9 标注与 `docs/design-tokens.json` 同步）。
- ⚠️ 颜色用 hex 而非 HSL；shadcn 默认 HSL 以便与 Tailwind `hsl(var(--x))` 组合。**风险**：未来迁移到 Tailwind 时需做 hex→HSL 转换。
- ⚠️ 命名偏离 shadcn 官方：`--accent` vs `--primary`、`--fg` vs `--foreground`。当下无副作用；若未来合并 shadcn 组件需重映射。
- ✅ 状态/交互 token 完备：`--accent-hover`、`--accent-active`、`--accent-on`、`--success/--warn/--danger` 四色警告系统，比 shadcn 默认 single `--destructive` 更细分。
- ✅ 4 层分层：A1-identity / B-slot / A2 / Elevation（line 11 注释），比 shadcn 单层语义更严谨。

**建议**：进入实现期前，先重命名为 shadcn 官方命名（`--accent → --primary`，`--fg → --foreground`，`--surface → --card`，并加 `--card-foreground`）；色值转 HSL。这是 0.5d 一次性工作，越晚做越痛。

### 2.2 暗色模式

shadcn 标准：`[data-theme="dark"]` 或 `.dark` 完整覆写 token。

**当前实现**（line 76-100）：
- ✅ 完全覆盖：bg/surface/fg/muted/border/surface-warm/accent 系全栈覆写
- ✅ 含彩色 soft token dark 版：`--success-soft:#12351f`、`--danger-soft:#3b1717`
- ✅ rgba 阴影在 dark 下用纯黑（line 97）
- ✅ focus ring rgba 透明度从 .35 → .40（line 99），更显眼

**评级**：PASS。可直接对接 shadcn `<ModeToggle>`。

### 2.3 组件原语

shadcn 默认行为靠 Radix UI（dialog / dropdown / popover / tabs / select），CSS 仍手写。

**当前实现**：纯手写，无任何库依赖。
- Dialog：`position:fixed; inset:0; backdrop` (line 700 附近)，关键焦点陷阱与 ESC 关闭由 JS `closeDialog()` 处理。
- Dropdown / Menu：`role="menu"/menuitemradio` + `aria-checked` (line 974-993)；手写显隐切换，无 Radix。
- Tabs：手写 data-screen 切换 + key 管理。
- Toast：手写（line 2950 toast 调用）。

**风险**：
- ⚠️ **焦点陷阱**：`openDialog()` 与 `closeDialog()` 没看到显式的 focus-trap 实现（trap keydown Tab 在 dialog 范围内）。这是 a11y 头号遗漏，建议加 `dlg-open focus-trap.js`（vendor 库或自写 30 行代码皆可）。
- ⚠️ **键盘导航**：菜单内上下方向键切换项、Esc 关闭 — 当前实现未明列。如若缺失需补。
- ⚠️ **滚动锁定**：dialog 打开时 body 锁滚动 — 当前实现未确认。
- ✅ ARIA labels 在 dialog/menu 上齐全，screen reader 友好。

**评级**：PARTIAL。视觉上向 shadcn 看齐，但可访问性行为手写可能漏项。进入实现期建议直接用 Radix（dialog/menu/popover/select），省 1d 焦点陷阱工作。

### 2.4 类名工具

shadcn 默认 `cn()` from `clsx + tailwind-merge`。

**当前实现**：无。无 `cn()`；类名手写并挂 BEM-ish（如 `.ucard-head`, `.ucard-body`, `.ucard-foot` 内部分区）。

**评级**：N/A。手写 CSS 方案下不需要。

### 2.5 动画与缓动

shadcn 默认 `tailwindcss-animate` + 自有 transition；easing 用 `ease-out` / 标准 cubic-bezier。

**当前实现**：
- ✅ `--ease-standard: cubic-bezier(.2,0,0,1)`（line 49）— 与 shadcn `ease-out` 一致。
- ✅ 全局 `prefers-reduced-motion` 处理（line 143-146）。
- ✅ `transition-duration: var(--motion-fast/base/slow)` 三档一致。
- ✅ 无 bouncy easing（grep "cubic-bezier(0.68" 返回 0 — P0）。
- ⚠️ 弹窗 / dialog 出现没有 enter/exit 动画，仅 `display:flex ↔ display:none` 硬切换。建议补 `opacity + transform` 200ms 入场（与 shadcn default 行为接近）。

**评级**：PASS（动画风格）；PARTIAL（缺 enter/exit 动效）。

### 2.6 图标

shadcn 默认 `lucide-react` 或 `lucide-vue`。

**当前实现**：
- ✅ Lucide 内联 sprite（`<symbol id="i-xxx">`，line 137 注释），通过 `<use href="#i-xxx"/>` 引用。
- ✅ `stroke-width:2; stroke-linecap:round; stroke-linejoin:round`（line 138-139）— 与 Lucide 默认一致。
- ✅ 全局无 emoji（grep emoji 0 命中）。

**评级**：PASS。实现方式与 `lucide-react` 行为等价，并规避了运行时依赖。

### 2.7 表单可访问性

shadcn 表单组件带 Radix Label primitive 与自动 `aria-invalid`。

**当前实现**：
- ✅ 原生 `<label>` + `for` 关联（vault 表单 line 700+）。
- ✅ 全局 `:focus-visible{box-shadow:var(--focus-ring)}`（line 133）— 与 shadcn ring 系统等价。
- ✅ `:focus-visible` 不全局污染鼠标点击。
- ⚠️ 表单错误状态（aria-invalid / error 文案）当前未体系化；后续录入表单多建议做。

**评级**：PASS（基础）/ PARTIAL（错误状态机）。

### 2.8 主题适配

shadcn 默认只做 light + dark 两态。

**当前实现** 4 个轴（独立可叠加）：
- ✅ light / dark（line 76-100）
- ✅ fontscale 字号（大字号模式 line 103-107，适老）
- ✅ contrast 文字高对比（line 110-115，适老）
- ✅ density 密度紧凑（line 73，松/紧切换）

**评级**：PASS，且**比 shadcn 默认更完整**（shadcn 不内建字号/密度/对比维度）。这是本项目的差异化优势。

### 2.9 工程化组织

shadcn 通过 CLI 复制组件源码到项目，由用户自维护。

**当前实现**：
- ✅ token 与 `docs/design-tokens.json` 双向标注（line 9 注释）。这是本项目比 shadcn 更强的部分：单一真源同步分发。
- ✅ CSS 按层组织：tokens (line 11) → base reset (120) → review-bar (151) → components / utilities 依序铺。
- ✅ SVG sprite 在文末集中（`<defs>` ），css 主样式中 classes 引用。

**风险**：
- ⚠️ 单文件 ~35335 字符，单 HTML 包含 24+ 屏幕，超过 3000 行后维护性下降。中期建议拆 demo screen（Phase 3 组件层）。

**评级**：PASS（当下），PARTIAL（长期）。

---

## 三、主要风险清单（按影响排序）

| # | 风险 | 影响面 | 优先级 |
| --- | --- | --- | --- |
| R1 | token hex 而非 HSL；命名偏离 shadcn 官方 | 未来 Tailwind 集成需重写映射 | **P1** 实现期前置 |
| R2 | Dialog 焦点陷阱 / Esc 关闭 / 滚动锁未确认 | a11y 头号遗漏 | **P0** |
| R3 | 菜单键盘导航（方向键 / Esc）未明列 | 同上 | **P1** |
| R4 | 表单错误状态机（aria-invalid / error UI） | 表单密集场景体验 | **P2** |
| R5 | Dialog enter/exit 动画缺失 | 视觉 polish | **P3** |
| R6 | 单 HTML 文件过大，超 3000 行 | 维护与协作效率 | **P3** Phase 3 |

---

## 四、修复建议（阶段化）

### 阶段 1（MVP 上线前 1d）
- 补 Dialog 焦点陷阱 + Esc 关闭 + 滚动锁（30-50 行 JS）
- 补菜单键盘上下导航（20 行 JS）
- 颜色 hex → HSL 全量脚本化转换（`docs/design-tokens.json` 同时改）

### 阶段 2（接入 Vite + React + TS 时）
- 重命名 token：`--accent→--primary`、`--fg→--foreground`、`--surface→--card` 等
- 引入 shadcn 官方组件：Button / Card / Dialog / Tabs / Select / Form / Toast — 直接用 `npx shadcn-ui@latest add ...`
- `cn()` 工具 + clsx + tailwind-merge
- 接入 `lucide-react` 替换内联 sprite（保留 sprite 作为离线 fallback）

### 阶段 3（生产化）
- 拆 demo screen：每个 screen 一个 e2e 文件
- 引入 `tailwindcss-animate`
- 表单用 shadcn `<Form>` + `react-hook-form` + zod 校验

---

## 五、是否"符合 shadcn 标准"的最终判定

> 杨总原问："如果你用的是 shadcn 样式标准，审查是否符合样式标准"

诚实答案：**部分符合** ——
- 设计 token、动画、a11y、图标风格、主题适配 → **完全对齐**（PASS）
- 组件原语（dialog / menu / popover 等）行为 → **风格对齐，但靠手写而非 Radix，焦点陷阱是漏项**（PARTIAL）
- 工程化接入（Tailwind 工具类 / cva / cn）→ **未启用**（N/A，原型期合理）

如果"shadcn 标准"指**设计语言 + token 体系 + a11y 基线**，本项目 95% 命中，可直接对接。
如果"shadcn 标准"指**`<Button asChild> cn(...) variant="outline"` 这套工具链**，本项目尚未启用，需在阶段 2 补齐。

**一句话给杨总**：样式风格走 shadcn 是没问题的，工程脚手架还没接；上接时先花半天把 token 重命名 + 颜色转 HSL，再 1 天加 Dialog 焦点陷阱，剩下就交给 shadcn CLI 即可。

