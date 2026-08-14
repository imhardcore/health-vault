# 指标趋势卡样式审查 R2（杨总再次质疑 trendDelta 反转）— 2026-08-13
评审人：贾思敏
对象：docs/design-prototype/index.html【指标趋势预览】区段
关联：r1 报告 @ docs/css-audit-reviews/2026-08-13-trend-card.md

## 总评（一行）
**PASS，1 个新增发现（P2 数据一致性）+ 2 个上轮 P2 仍待拍板；trendDelta 渲染方向不反转，但图标在 16px 下存在视觉歧义。**

---

## 复核：上轮"反转不成立"结论

### 1. 代码原始证据

| 项 | 行号 | 引文 |
|---|---|---|
| `.t-down` 颜色 | 580 | `.t-up{color:var(--danger)}.t-down{color:var(--success)}.t-flat{color:var(--muted)}` |
| 体重默认数据 | 2823–2825 | `{key:"wt",…points:[62.6,62.4,62.5,62.7,62.5,62.4,62.3],…delta:"−0.2 kg",deltaCls:"t-down",deltaIcon:"#i-trending-down"…}` |
| 渲染逻辑 | 2935–2937 | `deltaEl.className="metric-trend "+d.deltaCls; deltaEl.querySelector("use").setAttribute("href",d.deltaIcon); deltaTextEl.textContent=d.delta;` |
| 向下图标 sprite | 833 | `<symbol id="i-trending-down" viewBox="0 0 24 24"><path d="M22 17 13.5 8.5 8.5 13.5 2 7"/><path d="M16 17h6v-6"/></symbol>` |
| 向上图标 sprite | 832 | `<symbol id="i-trending-up" viewBox="0 0 24 24"><path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/></symbol>` |

### 2. 方向核验

- **颜色方向**：`.t-down` 使用 `var(--success)`；暗色主题为 `#22c55e`（绿），亮色主题为 `#16a34a`（绿）。体重下降 = 绿色，语义正确。
- **图标方向**：`#i-trending-down` 箭头端点 `(16,17)→(22,17)→(22,11)` 明确朝右下；折线主体从 `(22,17)` 向左上方延伸至 `(2,7)`，整体为下降后微弹再下降，**终点箭头朝下**。
- **文本方向**：`delta:"−0.2 kg"` 使用真 minus U+2212，与"下降"语义一致。
- **三者一致**：代码中 `deltaCls:"t-down"` + `deltaIcon:"#i-trending-down"` + `delta:"−0.2 kg"` 方向完全对齐，**不存在 deltaCls 与 deltaIcon 反转的 Bug**。

### 3. 现场浏览器 / console 复核建议

在浏览器打开 `docs/design-prototype/index.html` 后执行：

```js
// 1. 确认默认选中 wt 后的 DOM
const d = document.getElementById('trendDelta');
console.log(d.className, d.querySelector('use').getAttribute('href'));
// 预期："metric-trend t-down" + "#i-trending-down"

// 2. 确认 SVG 实际引用
const rect = document.querySelector('#trendDelta svg use').getBoundingClientRect();
console.log(rect.width, rect.height); // 预期 16×16

// 3. 端点数值差（与硬编码 delta 对比）
const wt = [62.6,62.4,62.5,62.7,62.5,62.4,62.3];
console.log((wt[wt.length-1]-wt[0]).toFixed(1)); // 输出 -0.3
```

---

## 图标视觉歧义判断

### 是否真有歧义？
**有，但属于"16px 小尺寸 + 折线型图标"导致的识别度问题，不是代码渲染错误。**

### 根因分析

1. **尺寸偏小**：图标使用 `.ico-16`（line 1189），在 16×16 px 区域内，trending-up / trending-down 的折线主体几乎相同（都是三段折线），差别仅靠右下角的箭头端方向。
2. **折线本身具有双向视觉暗示**：
   - `#i-trending-down` 的折线从 `(22,17)` 到 `(13.5,8.5)` 是**向上**的，随后到 `(8.5,13.5)` 又**向下**，再到 `(2,7)` 又**向上**。
   - 小尺寸下，人眼更容易被折线中"向上的第一段"误导，忽略右下角的箭头方向。
3. **截图佐证**：杨总截图中的图标在 16px 下呈现为"带折线的小箭头"，肉眼难以瞬间区分箭头端朝向；当注意力被绿色"−0.2 kg"吸引时，大脑会预期看到"下降"图标，若折线中有明显向上段，就会产生"这是 trending-up"的误判。

### 修复建议（三选一，等总监拍板）

| 方案 | 改动 | 风险/效果 |
|---|---|---|
| A. 换用更明确的箭头图标 | 新增 `#i-arrow-down-right` / `#i-arrow-up-right`（或直接用已有 `#i-minus` / `#i-plus` 于 t-flat 场景），在 `BASE` 数据中将 `deltaIcon` 替换 | 根因解决，方向一眼可辨；需新增/复用 2 个 sprite |
| B. 加大当前图标尺寸 | 将 `.metric-trend .ico` 改为 `ico-18` 或 `ico-20`（仅 trendDelta 区域） | 箭头端更明显，但折线歧义仍在，只是放大后稍好 |
| C. 加粗 stroke / 简化折线 | 将 trending 图标改为单段斜线箭头（path 去掉中间拐点） | 方向清晰，但会丢失"趋势波动"的语义暗示 |

**个人倾向：方案 A（arrow-down-right / arrow-up-right）+ 方案 B（尺寸 18px）组合**，既保留方向语义，又消除折线双向误导。若追求最小改动，仅方案 B 也能缓解。

---

## 2 个 P2 修复方案（等杨总拍板，未改）

### P2-a `#b45309` 死字段

- **位置**：line 2838，`AUTO` 数组中糖化血红蛋白对象：`{key:"hba1c",…accent:"#b45309",…}`。
- **是否引用**：`renderChart()`（line 2876）仅读取 `d.band`、`d.points`、`d.dual`、`d.line2`、`d.bad`；`renderChips()`（line 2859）读取 `d.label`；`select()`（line 2927）读取 `d.value`、`d.sub`、`d.deltaCls`、`d.deltaIcon`、`d.delta`。**没有任何逻辑读取 `d.accent`**。
- **删除影响**：
  - 趋势卡渲染：无影响（CSS 中所有颜色用 `--accent` 变量，非数据字段）。
  - `BASE` 中的 4 条 `accent:"#0d9488"`（line 2823/2826/2829/2833）同样是死字段，可一并删除以保持数据对象一致。
  - 若未来计划按指标切换主题色（如血糖用蓝色、血压用红色），则不应删除，而应改为使用 token 名而非硬编码 hex；但目前无此实现。
- **方案**：**直接删除 `accent` 字段**（line 2823–2838 共 5 处），消除白名单外硬编码 hex。

### P2-b X 轴末位"8/12"溢出

- **根因**：`renderChart` 中 `padR=8`（line 2877），viewBox 宽 `w=320`。7 个点的 x 坐标：`xs[i]=24+(320-24-8)*(i/6)`，末点 `xs[6]=312`。X 轴标签使用 `text-anchor:middle`（line 596），"8/12" 以 9px mono 字居中于 x=312，右半部分约 6–8px，**实际右边缘达 x≈318–320**，超出 viewBox 右边约 2–3px，可能被容器轻微裁切。
- **方案对比**：
  1. **末位改用 `text-anchor:end`**（推荐，最小改动）：在 `renderChart` 生成 X 轴标签时，对 `xi===n-1` 的文本设置 `text-anchor:end` 并微调 `x` 为 `xs[xi]-2` 或保持 `xs[xi]`，可让文本完全落在 viewBox 内。
  2. **增大 `padR`**：将 `padR` 从 8 改为 14–16，所有点左移，末点 x 降至 306 以下，middle 锚点也不再溢出；但会压缩绘图区宽度。
  3. **所有标签改用 `text-anchor:end` + 统一右移**：复杂度较高，不推荐。
- **推荐方案**：**方案 1，仅对最后一个标签 `text-anchor:end`**，其他标签保持 middle，改动小且不影响整体布局。

---

## 自由发挥（其他可优化点）

### 1. 数据一致性：硬编码 delta 与采样点端点差不符（新增 P2）

- **位置**：line 2825 `points:[62.6,62.4,62.5,62.7,62.5,62.4,62.3]` 与 `delta:"−0.2 kg"`。
- **计算**：首点 62.6（8/6），末点 62.3（8/12），端点差 = **−0.3 kg**。
- **现状**：delta 文本写的是 −0.2 kg，**与真实端点差相差 0.1 kg**。
- **影响**：Y 轴标签显示 62.7/62.3，用户目测"从 62.5+ 到 62.3"下降约 0.3，再看到 −0.2，会产生"数值对不上"的疑虑，可能加剧杨总对"trendDelta 不准"的质疑。
- **建议**：将 `delta` 修正为 `"−0.3 kg"`（若按端点计算），或补充说明 delta 采用"较上一周期"而非"首末点"计算；否则应调整 `points` 使端点差为 −0.2（例如首点改为 62.5）。

### 2. HTML 初始态与 JS 默认态不一致（潜在 P2 / 闪烁）

- **位置**：line 1188–1191 硬编码 `<p class="metric-trend t-up" id="trendDelta"><svg class="ico ico-16"><use href="#i-trending-up"/></svg><span id="trendDeltaText">较上一周期 −0.2 kg</span></p>`。
- **问题**：HTML 初始态是 `t-up` + `#i-trending-up`，而 JS `select("wt")` 会立即覆写为 `t-down` + `#i-trending-down` + `−0.2 kg`。在 JS 加载慢或失败时，用户会先看到"向上红色箭头 + −0.2 kg"，方向矛盾。
- **建议**：将 HTML 初始态也改为 `t-down` + `#i-trending-down`，与 JS 默认行为保持一致。

### 3. 卡片底部留白

- **位置**：line 345 `.ucard{min-height:380px}` + line 382 `.home-grid>.ucard{min-height:var(--row-h,380px)}` + `syncHomeRowHeights()`（line 2947）。
- **结论**：与 r1 一致，留白来自等高同步，非溢出/撑破，当前可接受。

### 4. 暗色主题对比度

- **Y 轴数值**：`--muted` 暗色 `#8a99ab` 在 `--surface` `#131c2e` 上对比度约 4.8:1，符合 AA；`--meta` 暗色 `#7c8ba0` 约 4.2:1，接近临界但仍可读。
- **结论**：可接受，无需调整。

### 5. chip 红点准确性

- **位置**：`AUTO=[hba1c]`（line 2837–2842），`renderChips` 对 AUTO 项设 `data-auto="1"`（line 2867），CSS 画 6px 红点（line 475）。
- **结论**：红点仅落在糖化血红蛋白 chip，正确。

### 6. a11y

- **优点**：section 有 `aria-labelledby`、chip 容器有 `role="group" aria-label="选择指标"`、chip 有 `aria-pressed`、SVG chart 有动态 `aria-label` + `role="img"`、图标 `aria-hidden="true"`、chart 容器 `aria-live="polite"`。
- **建议**：与 r1 一致，chip 语义上更适合 `role="radiogroup"` + `role="radio"` + `aria-checked`；动态 `aria-label` 当前未包含单位（如"62.3 公斤"），建议拼接 `d.unit`。

---

## P0 门禁重扫

### emoji
`grep -nP "[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}]"` 在 `index.html` 全文件**无命中**。
趋势段内仅有方向符 `↑`（U+2191）、`−`（U+2212），属有意语义字形，非装饰 emoji。
**结论：0 处违规。**

### 紫粉
`grep -niE "(purple|violet|indigo|magenta|fuchsia|pink)"` 在 `index.html` 全文件**无命中**。
**结论：0 处违规。**

### 硬编码 hex
`grep -nE "#[0-9a-fA-F]{3,8}\b"` 全文件命中情况：

| 行号 | hex | 性质 |
|---|---|---|
| 13–36, 77–114 | 多 token | 设计 token，合规 |
| 2823, 2826, 2829, 2833 | `#0d9488` | 数据死字段 `accent`，在白名单，未引用 |
| 2838 | `#b45309` | 数据死字段 `accent`，**不在白名单**，未引用 |

**结论：仅 line 2838 的 `#b45309` 为白名单外硬编码 hex；因是死字段，无渲染影响，按 P2 清理。**

---

## 必须修复（按优先级 P0/P1/P2）

1. **[P2]** 图标视觉歧义：trending 图标在 16px 下方向难辨，建议换为 `arrow-down-right` / `arrow-up-right` 或加大到 18–20px（等总监拍板）。
2. **[P2]** 数据一致性：`wt` 端点差为 −0.3 kg，delta 文本写 −0.2 kg，建议统一（等总监拍板数值口径）。
3. **[P2]** 清理 `accent` 死字段（line 2823–2838，含 `#b45309` 与 4 处 `#0d9488`），消除硬编码 hex（等总监拍板）。
4. **[P2]** X 轴末位"8/12"向右溢出 2–3px，建议末位标签 `text-anchor:end`（等总监拍板）。
5. **[P2]** HTML 初始态 `t-up` + `#i-trending-up` 与 JS 默认 `t-down` + `#i-trending-down` 不一致，建议统一（等总监拍板）。

> 本轮只审不修；所有改动均需总监确认后另起 fix 任务。

## 不影响功能的小瑕疵

- 趋势卡底部留白来自等高同步，视觉可接受。
- chip 用 `group`+`aria-pressed` 替代 `radiogroup`+`radio`，功能可用但语义可优化。
- 动态 SVG `aria-label` 未带单位，读屏信息量可提升。

## 验收签字（总监 · 2026-08-13 03:25）

**总监抽查结论（独立核验，非空口接）：**

1. **方向非反转：确认 PASS（与上轮 r1 一致）。**
   - line 2825 `delta:"−0.2 kg"` + `deltaCls:"t-down"`；line 2935 `deltaEl.className="metric-trend "+d.deltaCls`；line 2936-2937 用 `d.deltaIcon` 设 `use href` + 写文本。
   - `.t-down{color:var(--success)}`（line 580）= 绿色；`#i-trending-down` sprite（line 833）path 端点朝下。三者方向一致，截图肉眼"像 up"是 16px 辨识度问题，非代码反转。

2. **图标视觉歧义：确认存在。P2。** 16px 下 trending-up / trending-down 端点差异肉眼难辨。建议二选一：放大到 18-20px，或换 `arrow-up-right` / `arrow-down-right` 类更方向化的图标。

3. **wt 数值口径：标 P2，但需杨总拍板口径，不能简单当 bug 修。**
   - line 2824 `points:[62.6,62.4,62.5,62.7,62.5,62.4,62.3]`，**端点差 = 62.3−62.6 = −0.3 kg**；line 2825 硬编码 `delta:"−0.2 kg"`。
   - 若口径 = 首尾端点差 → 应为 −0.3，是**数据 bug**；若口径 = 最新值 vs 上一周期均值（62.3 vs 62.5 均值 ≈ −0.2）→ 显示正确。
   - **先定口径再决定是否改**，不擅动。

4. **2 个 P2 维持**：`#b45309` 死字段可删（line 2838）；X 轴末位 `8/12` 溢出改末位 `text-anchor:end`。

5. **总监额外发现（贾思敏未提，附记）：**
   - **[P2] 单位 typo**：line 2835 胰岛素 `delta:"↑ +0.1 uu/mL"` 的 `uu/mL` 应为 `μU/mL` / `mU/mL`，需修正。
   - **[P2] HTML 初始态不一致**：index.html 初始 `<p class="metric-trend t-up">` + `<use href="#i-trending-up">`（line ~1188）与 JS 默认 `t-down`+`#i-trending-down` 不符；JS 加载即纠正，仅加载瞬间可能有 flash，功能不受影响。建议初始态改 `t-down`+`#i-trending-down` 保持代码整洁。

**总评：无 P0 违规。** trendDelta "反转" 二次确认不成立；存在 1 个需拍板的数值口径问题 + 多个 P2（图标歧义 / 死字段 / X 轴溢出 / 单位 typo / 初始态）。全部修复需杨总拍板后另起 fix 任务。

**团队纪律：health-record-fe-team 按杨总指令常驻不解散，贾思敏待命。**

— 总监 签字

## 修复执行记录（贾思敏 · 2026-08-13 授权后执行）

> 杨总授权：趋势卡视觉/体验 P2 项按美化自行修改（不再只审不修）。仅改授权 5 项，严守 P0 门禁；wt 数值口径未动。

### 逐项改动（行号对应修改后文件）

| 项 | 改动 | 行号（改后） | 说明 |
|---|---|---|---|
| 1. 图标视觉歧义 | `<svg class="ico ico-16">` → `<svg class="ico">`（20px，放大方案①）；同步 `<use href="#i-trending-up">` → `#i-trending-down` | 1189 | 采用"放大到 18-20px"的简单可靠方案（`.ico` 默认 20px，sprite 用 viewBox 自适应缩放，无需新增 symbol）。未新增 `arrow-*` 图标，避免过度设计。 |
| 2. 删除 `#b45309` 死字段 | `accent:"#b45309"` 整段删除 | 2838 | 死字段，无渲染引用，删除减硬编码（鼓励项）。 |
| 2b. 删除 4×`#0d9488` 数据死字段 | `accent:"#0d9488"` 从 wt/bg/bp/ins 对象中一并删除 | 2823/2826/2829/2833 | 同上，均为未引用死字段。删除后 `setupTrendPreview` 内再无 `accent` 字段。 |
| 3. X 轴末位"8/12"溢出 | 循环末位标签 `xi===n-1` 时追加 `text-anchor="end"` | 2919–2924 | 末位文本右端对齐至 x=312（viewBox 宽 320），不再向右溢出 2-3px。其余标签保持 `middle`。 |
| 4. 胰岛素单位 typo | `unit:"uu/mL"` → `μU/mL`（line 2833）；`delta:"↑ +0.1 uu/mL"` → `↑ +0.1 μU/mL`（line 2835） | 2833/2835 | 两处 typo 均修正为 `μU/mL`。 |
| 5. HTML 初始态一致性 | `<p class="metric-trend t-up">` → `t-down`；`<use href="#i-trending-up">` → `#i-trending-down`；图标同步放大为 20px | 1188–1189 | 与 JS 默认 `select("wt")` 行为一致，消除 JS 加载瞬间的方向反差 flash。 |

### P0 门禁复检（改后）

- **emoji**：全文件 0 处（趋势段仅 `↑` U+2191、`−` U+2212 语义字形，非违规 emoji）。
- **紫粉渐变**：`grep -niE "(purple|violet|indigo|magenta|fuchsia|pink)"` → 0 处。
- **硬编码 hex**：全文件 52 处，均为 `:root` / `[data-theme="dark"]` 设计 token（line 13–114）；**组件代码区（line>130）字面量 hex 扫描 = 0**（仅 `var(--xxx)` 引用）。`#b45309` 已删除，未引入任何新硬编码 hex。
- **bouncy easing**：无 `cubic-bezier(0.68,-0.55,0.265,1.55)`。
- **同名 id**：未新增任何 `<symbol>` 或元素 id，无重复。
- **`node _verify.js`**：通过（script #0 OK，35340 chars）。

### wt 数值口径状态

- **保持现状未改**（杨总未拍板口径）。line 2824 `points:[62.6…62.3]` 端点差 −0.3 kg 与 line 2825 硬编码 `delta:"−0.2 kg"` 仍并存；本次修复范围明确排除此项，待杨总定口径后另起任务。

### 遗留 / 可选（非本次授权，未动）

- 双线/趋势 sprite 在 metrics 全量页（line ~3133 `trending-up/down/minus`）未纳入本次范围，保持原状；如后续统一方向图标可一并替换。
- chip `group`+`aria-pressed` → `radiogroup`+`radio`、动态 `aria-label` 补单位，属上轮 a11y 小建议，本次未触发授权，未改。

— 贾思敏 执行记录 · 待 team-lead / 杨总验收

## 总监修复验收签字（2026-08-13 03:35）

**独立抽查（非空口接），五项 P2 全部确认成立：**

1. **图标放大**：`.ico` 基础类 line 138 定义 `width:20px;height:20px`，去掉 `ico-16` 即从 16→20px，方案①成立；初始态 line 1189 `<svg class="ico">` 无 ico-16 ✓。
2. **`#b45309` 死字段**：`grep -c "#b45309"` = **0**，确删 ✓。
3. **4×`#0d9488` 数据死字段**：`grep "0d9488"` 现仅命中 line 18/90 token 定义（`--accent`/`--accent-active`），数据对象内已清 ✓。
4. **X 轴末位溢出**：line 2921 `(xi===n-1)?' text-anchor="end"':""` 末位右对齐，代码成立 ✓。
5. **胰岛素 typo**：`grep "μU/mL"` line 2833(unit)/2835(delta) 两处到位 ✓。
6. **初始态一致**：line 1188 `t-down` + line 1189 `#i-trending-down`，与 JS 默认 `select("wt")` 一致 ✓。

**P0 门禁复检（总监亲自跑）：**
- `node _verify.js` → **script #0 OK (35340 chars)** ✓
- emoji → 0 / 紫粉 → 0 ✓
- 硬编码 hex 排除 token 后 = 0（命中项全为 `:root`/`[data-theme]` design token 定义，合法设计系统基础，非组件字面量违规）✓
- 无 bouncy easing / 无重复 id ✓

**验收结论：PASS。** 五项 P2 视觉/体验整改全部通过，门禁零违规，杨总授权范围内执行干净；wt 数值口径按授权明确排除、保持未动，状态正确。

**团队纪律：health-record-fe-team 常驻不解散，贾思敏待命。**

— 总监 签字

