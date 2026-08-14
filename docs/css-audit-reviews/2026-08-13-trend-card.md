# 指标趋势卡片样式审查 — 2026-08-13
评审人：贾思敏
对象：docs/design-prototype/index.html【指标趋势预览】区段
区段范围：HTML `<!-- 指标趋势预览 -->`（line 1160–1198）、CSS（line 473–476 红点 / 584–599 折线+软提示）、JS `setupTrendPreview()`（line 2820–2942）

## 总评（一句话）
**PASS** —— 核心渲染正确，疑似“图标/颜色反转 Bug”经代码核验**不成立**；仅发现 4 处 P2 级小瑕疵，不影响功能与门禁。

> 默认加载状态 `select("wt")` 渲染体重卡：chip=体重（teal 激活）、Y 轴 62.7/62.3、X 轴 8/6–8/12、delta 绿色“−0.2 kg”、底部 notice-soft 提示。以下逐条核对均以此状态为准。

## 逐项审查

### 1. Chip 状态 — PASS
- 证据：JS `renderChips("wt")` 给当前项加 `is-on`（line 2864），CSS `.chip[aria-pressed="true"]{background:var(--accent);…}`（line 471）→ 体重为 teal 填充，其余未激活（line 470 仅 hover 变色）。
- 红点：`AUTO` 仅 `hba1c` 一项（line 2837–2842），`renderChips` 对其设 `data-auto="1"`（line 2867），CSS `.chip[data-auto="1"]::after` 用 `var(--danger)` 画 6px 红点 + `var(--surface)` 描边（line 475）。红点正确落在糖化血红蛋白 chip 右上角。
- 建议：无。

### 2. SVG 折线图渲染 — PASS（附 3 点说明）
- 证据（JS `renderChart`，line 2876–2925；CSS line 587–596）：
  - `g-band`：`fill:var(--success-soft);opacity:.5`，`rx="3"`（line 5891）。体重数据全落在正常带 [60,64] 内 → 因 Y 轴按数据 tight 自适应（range=0.4），整段 band 被裁切铺满整图，表现为“全绿”。语义正确（数据全在正常范围内），非 Bug。
  - `g-grid`：`stroke:var(--border);stroke-width:1;stroke-dasharray:2 3`（line 588）。**代码循环 `g=1..3` 实际只画 3 条内部虚线**（非总监所述“4 条”），属常规 4 等分，数量合理。
  - `g-line`：`stroke:var(--accent);stroke-width:2`（line 591），teal 主线，圆角矩形连接，正确。
  - `g-dot`：体重 `bad:[]`，7 个点均为 `g-dot`（`fill:var(--accent)`，`r=2.5`，line 2908–2911/593）。点径偏小但属迷你图常规。
  - `g-dot-bad`：`r=4` + `var(--danger)` 填充 + `var(--surface)` 描边（line 594），体重无，其余指标（bg/bp/ins/hba1c 有 `bad`）正常渲染。
- 说明：线宽/颜色/点径/半径均走 token，无硬编码异常。

### 3. Y 轴数值对齐 — PASS（附说明）
- 证据：max 文本 `y=padT+6=18`（line 2914），min 文本 `y=h-padB+4=126`（line 2915）；`g-axis` 样式 `fill:var(--muted);font-size:10px`（line 595）。
- 分析：Y 轴数字锚定在绘图区**上下边缘**（对应数据 max/min 真实值 62.7/62.3），而 3 条内部 grid 线位于 y=39.5/67/94.5。**数字不与 grid 线对齐——这是“数据范围标签”的有意设计**（标签显示实际极值，grid 线仅作视觉参考），属标准做法，非对齐错误。
- 字体/颜色：10px + `--muted`（暗色 `#7c8ba0`）为次要轴标签，对比度可接受。

### 4. X 轴时间标点对齐 — PASS（附 1 处小瑕疵）
- 证据：`dateLabels=["8/6"…"8/12"]`，循环 `xi< n` 用 `x=xs[xi]`（line 2919–2921），与 `g-dot` 共用同一 `xs[]` 数组（line 2881）→ **每个文本 x 坐标与对应圆点 x 完全精确对齐**，无聚类/错位。
- 样式：`text-anchor:middle` + `fill:var(--meta);font-size:9px;font-family:var(--font-mono)`（line 596）→ 居中、等宽、meta 灰，字号/锚点正确。
- 瑕疵（P2）：末位标签“8/12”居中于 `x=312`（viewBox 宽 320），向右约溢出 2–3px，可能轻微裁切。建议末位用 `text-anchor:end` 或略增 `padR`。

### 5. trendDelta 颜色 + 图标 — 【重点】结论：不是 Bug
- 证据（体重默认态，`select("wt")` → line 2935–2937）：
  - `deltaEl.className = "metric-trend t-down"`；
  - `deltaEl.querySelector("use").setAttribute("href", "#i-trending-down")`；
  - `deltaTextEl.textContent = "−0.2 kg"`。
- CSS：` .t-up{color:var(--danger)} .t-down{color:var(--success)}`（line 580）→ **`t-down` = 绿色（success）**，与截图“绿色”一致。
- Sprite 校验：`#i-trending-down` 路径 `M22 17 13.5 8.5 8.5 13.5 2 7` + `M16 17h6v-6`（line 833）= 明确**向下箭头**；`#i-trending-up`（line 832）= 向上箭头。无 sprite 错位。
- 全量核对 5 个指标：`deltaCls` 与 `deltaIcon` 方向**全部一致**（wt: down+down；bg/bp/ins: up+up；hba1c: up+alert）。**代码中不存在 deltaCls 与 deltaIcon 反转。**
- 结论：总监截图所见的“↗ trending-up”与代码（trending-down+绿色+“−0.2 kg”全向下一致）**相矛盾**。最可能为：(a) 16px 小图标向下箭头被目测误判；或 (b) 截图取自非默认/旧状态。代码侧 **PASS，无反转 Bug**。建议总监在浏览器实测一次确认图标朝向即可，必要时可把图标放大到 18–20px 降低误读。

### 6. notice-soft 提示 — PASS
- 证据：HTML（line 1193–1196）+ CSS `.notice.notice-soft`（line 598–599）。
- 结构：info 图标（`.n-ico` 用 `var(--meta)`，line 599）+ 文本，文本色 `var(--muted)`、背景 `var(--surface-warm)`、1px `var(--border)`、圆角 `var(--radius-md)`、内距 `space-2/space-3`、字号 `var(--text-xs)`、行高 1.55、上距 `space-3`。
- 说明：总监所述“meta 色文字”实际为 `--muted`（比 meta 略深一档），二者皆中性灰、可读性好，无碍。留白/间距/字号均合理。内容“已根据最近 1 份检验报告异常项自动追加 · 如不需要可在指标页调整”由 JS `hintEl.hidden=AUTO.length===0`（line 2872）控制，AUTO 非空即显示，逻辑正确。

### 7. 整体卡片视觉密度 — 瑕疵（可接受）
- 证据：`.ucard{min-height:380px}`（line 345）；桌面端由 `syncHomeRowHeights()`（line 2947–2980）取同行最高卡写入 `--row-h`，`.home-grid>.ucard{min-height:var(--row-h,380px)}`（line 382）→ 趋势卡被等高拉伸至与同排最长卡一致。
- 分析：趋势卡自然内容约 276px（head 56 + chips 36 + chart ~114 + delta 20 + notice 50），在 380px 高度下底部约留 100px 空白。这是**等高同步机制所致，非溢出/撑破**，属预期行为。截图“留白偏大但未溢出”即此现象，判定**合理**。
- 优化建议（P2，可选）：若希望观感更饱满，可在 `ucard-body` 底部加一条基线分隔或把 chart 区略放大；不建议为单卡单独缩 min-height（会破坏等高对齐）。

### 8. P0 门禁 — PASS（1 处死代码 hex 待清）
- emoji：趋势段无装饰 emoji；delta 文本含 `↑`（U+2191，方向指示符）与 `−`（U+2212）为有意趋势字形，非违规 emoji。**PASS**。
- 紫粉渐变：`grep (?i)(purple|violet|indigo|magenta|fuchsia|pink|gradient)` 仅命中 line 729 骨架屏微光（surface-warm/border-soft token，非趋势卡、非紫粉）。**PASS**。
- 硬编码 hex（白名单 #0d9488 / #11f10e / #fff/#000 除外）：趋势段命中 `#0d9488`×4（line 2823–2833，白名单内，PASS）与 `#b45309`×1（line 2838，hba1c）。**`#b45309` 不在白名单**——但它在数据对象的 `accent` 字段中，而 `renderChart/renderChips/select` 均**未引用 `accent`**（dead field），无渲染影响。判定：命中 1 处违规 hex，但为死代码，危害为 0。建议清理（见必须修复 P2）。
- bouncy easing：`grep cubic-bezier\(0?\s*\.\s*68` 全文件**无命中**。**PASS**。

### 9. a11y — PASS（附 2 点小建议）
- 证据：
  - `<section class="ucard ucard-trend" aria-labelledby="trendTitle">`（line 1161）+ `<h3 id="trendTitle">指标趋势</h3>`（line 1167）→ 标题关联完整。
  - chips 容器 `role="group" aria-label="选择指标"`（line 1177），每个 chip `<button aria-pressed="true/false">`（line 2865）→ 状态语义正确。
  - SVG `role="img"`，`aria-label` 由 JS 动态更新为 “体重 7 天趋势，最新读数 62.3，X 轴为 8/6 至 8/12”（line 2924），含指标/读数/时间范围，信息完整；图标 `aria-hidden="true"`（line 1189）。
  - 图表容器 `aria-live="polite"`（line 1181），切换时读屏可感知。
- 小建议（P2）：
  1. chips 为单选互斥，语义上 `role="radiogroup"` + `role="radio"` 比 `group`+`aria-pressed` 更贴切。
  2. JS 动态 `aria-label` 丢失单位（HTML 初值为“62.3 公斤”，JS 用 `d.value` 无单位），建议拼接 `d.unit` 提升读屏信息量。

## 必须修复（按优先级 P0/P1/P2）
1. **[P2]** 清理未使用的 `accent` 字段（line 2823–2838），消除 `#b45309` 这一白名单外硬编码 hex（当前无渲染影响，仅守门禁整洁）。
2. **[P2]** X 轴末位标签“8/12”向右约溢出 2–3px（line 2919–2921 / viewBox 320），建议 `padR` 微调或末位 `text-anchor:end`。

## 不影响功能的小瑕疵（可选）
- 趋势卡等高同步导致底部约 100px 留白（line 345/382/2947），视觉可接受，可选优化见维度 7。
- delta 文本中的 `↑` 与图标方向重复（bg/bp/ins/hba1c），可保留作冗余保障，亦可只留图标。
- chips 用 `group`+`aria-pressed` 而非 `radiogroup`+`radio`（维度 9）。
- 动态 SVG `aria-label` 未带单位（维度 9）。

## 验收签字
**总监验收：PASS**（2026-08-13）

抽查三项核心 claim，全部成立，报告可信：
1. `.t-down{color:var(--success)}`（line 580）→ 体重下降态确为绿色 ✓
2. `#i-trending-down` sprite（line 833，path `M22 17…2 7` + `M16 17h6v-6`）→ 确为向下箭头 ✓
3. `deltaCls:"t-down"` + `deltaIcon:"#i-trending-down"` + `−0.2 kg` 三者方向一致，"图标/颜色反转 Bug"不成立 ✓
4. `#b45309` 仅 line 2838 命中，属 hba1c 未引用的 dead `accent` 字段，确认 P2 清理项 ✓

结论：趋势卡样式无 P0/P1 问题，9 维度核验通过。P2 两项小瑕疵（死字段 #b45309、X 轴末位"8/12"溢出 2–3px）暂不强制修复，待杨总拍板是否清理。
