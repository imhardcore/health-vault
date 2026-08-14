# 拍照识别后端：混元视觉 → 腾讯云 OCR 可行性分析

> 生成日期：2026-08-14
> 背景：当前 `/api/analyze`（Netlify Function）调用腾讯混元视觉（hunyuan-vision）做"看图 → 抽结构化字段"。本分析评估替换为腾讯云 OCR 的可能性。
> 凭证：用户提供 `E:/Coding/SecretKey.csv`（格式 `SecretId,SecretKey`，SecretId 以 `AKID` 开头，确认为腾讯云 API 凭证，**未回显明文值、未入库**）。

---

## 1. 结论

- **可行**：腾讯云 OCR 用 `SecretId/SecretKey` + `TC3-HMAC-SHA256` 签名，HTTP 调用，`netlify/functions/analyze.ts` 内可实现（Node `crypto` 手写签名，或引 `tencentcloud-sdk-nodejs`）。密钥仅读环境变量，**绝不硬编码/进仓库**。
- **不要"裸换通用 OCR"**：腾讯云**通用文字识别**只输出"文字行+坐标"，非结构化；若直接替换，药盒/病历这类自由排版还得自己写解析规则，反而比混元更弱。
- **该换的是"智能结构化/文档抽取（多模态版）"**：这两款本身就是"OCR 检测 + 多模态大模型理解"，直接输出 key-value 结构化结果，且**明确覆盖医疗报告/诊断书/费用清单**，与混元视觉是同类能力，但在标准医疗单据上更准、更便宜（约 ¥0.015–0.05/次 vs 大模型调用）、延迟更低（200ms–1s）、有 SLA。
- **⚠️ 场景澄清修订（2026-08-14 12:33）**：用户明确现阶段仅识别「病例 / 处方 / 检查报告」三类，且**均为纸质打印成品或 PDF 图片文件（标准印刷体、版式稳定），无药盒 / 手写等非标拍照场景**。因此纯换腾讯云 OCR（智能结构化 / 文档抽取）即从「部分可行」升级为**完全可行且最优**，双引擎路由不再必要。三者均落到我们 schema 的 `record` 子类型：病例→`outpatient/inpatient`、处方→`prescription`、检查报告→`lab`/`imaging`（含数值可另抽 `metric`）。

---

## 2. 腾讯云 OCR 能力对照（2026-08 核实）

| 产品 | 输出形态 | 是否结构化 | 对医疗场景适配 | 备注 |
|------|----------|------------|----------------|------|
| 通用文字识别（印刷/手写） | 文字行 + 坐标 | ❌ 否 | 弱（只识字） | 不适合直接替换 |
| **智能结构化 OCR（高级版）** | key-value（多模态大模型构建） | ✅ 是 | ✅ 覆盖医疗报告 | 版式不固定/中英文混排友好 |
| **文档智能 / 文档抽取（多模态版）** | 结构化抽取（百亿参数多模态） | ✅ 是 | ✅ 医疗行业专属优化 | 垂直行业强化 |
| 票据单据识别（发票/运单） | 固定字段 | ✅ 是 | 费用清单类可用 | 版式固定 |
| Youtu-Parsing（优图医疗文档解析） | 检验报告+手写诊断+图表结构化 | ✅ 是 | ✅✅ 最强（检验报告/手写） | 第三方案例，非标准公有云 OCR 目录项 |

> 关键认知：腾讯云 OCR 的"智能结构化/文档抽取"**已内含多模态理解**，不是传统"只识字"OCR。混元视觉（hunyuan-vision）与它同类，差异在：OCR 结构化版对**标准医疗版式**做了专门训练且成本更低；混元对**任意零样本拍照**（如药盒）泛化更好。

---

## 3. 场景适配矩阵

| 识别实体 | 当前混元视觉 | 换腾讯云 OCR（智能结构化/文档抽取） | 建议 |
|----------|--------------|--------------------------------------|------|
| `record` — 检验报告(lab)/门诊(outpatient)/费用清单 | ✅ 理解力强 | ✅✅ 医疗版式专门优化，更准更便宜 | **走 OCR** |
| `metric` — 检验报告数值（血压/血糖等） | ✅ | ✅✅ 表格数值抽取稳定 | **走 OCR** |
| `medication` — 药盒拍照 | ✅ 零样本泛化好 | ⚠️ 药盒版式千变万化，通用 OCR 泛化弱；需自定义模板或仍走理解 | **保留混元**（或 HunyuanOCR） |

---

## 3.5 必须讲清的工程现实：OCR 输出 ≠ 我们 schema

腾讯云 OCR（即便智能结构化 / 文档抽取）识别出来的是**图片里的文字与键值对**（如「患者姓名：张三」「药品名称：阿莫西林」「用量：每次 2 片」），**不是**我们 `capture-mapping.ts` 期望的 `{ entity:'prescription', fields:{ name, dose, frequency, ... } }`。跨医院版式、字段命名不同，因此**无论如何都要有一层「映射」**把 OCR 结果对齐到我们的实体字段。这是换 OCR 后唯一真正的工程工作量，与"用不用 OCR"无关。

映射层三种实现（成本/泛化权衡）：

| 方式 | 做法 | 成本 | 泛化 | 适用 |
|------|------|------|------|------|
| A. OCR + 混元对齐（推荐） | 腾讯云 OCR 先抽文字（便宜准）→ 文字喂混元输出 `{entity, fields}` | 低（OCR 便宜 + 混元仅文本 token） | 强 | 全场景，最稳 |
| B. 纯腾讯云文档抽取多模态版 | 直接由腾讯云多模态理解输出结构化，再对齐 schema | 中（比 A 略贵但脱离混元） | 强 | 想完全脱离混元 |
| C. 纯规则/模板 | 按固定版式写字段规则 | 极低 | 弱（仅版式统一时） | 单据版式高度一致 |

> 方式 A 同时利用你给的腾讯云 key（OCR 预处理）与既有混元 key（字段对齐），整体比"纯混元看图"更便宜、更准（OCR 先校正印刷体文字）。方式 B 则彻底用腾讯云替代混元。

## 4. 推荐方案：纯腾讯云 OCR（+ 映射层）

标准纸质 / PDF 场景，腾讯云 OCR 印刷体准确率 98%+，版式稳定，直接替代混元视觉：

- **识别后端**：腾讯云「智能结构化（高级版）」或「文档抽取（多模态版）」，医疗版式专门优化，覆盖诊断书 / 处方 / 检验报告。
- **映射层**：按上表选 A（OCR+混元对齐，推荐）或 B（纯腾讯云文档抽取）。
- **输出契约不变**：`{ entity, confidence, fields }`，下游 `ExtractResultCard` + `capture-mapping.ts` **零改动**。
- **实体落点**：病例→`record(outpatient/inpatient)`、处方→`record(prescription)`、检查报告→`record(lab/imaging)`（报告内数值可另抽 `metric`）。
- **密钥**：腾讯云 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`（env，来自 `SecretKey.csv`）；若选方式 A 则混元 `HUNYUAN_API_KEY`（env）保留。

---

## 5. 改造要点（若执行）

1. **`netlify/functions/analyze.ts`**：新增腾讯云分支。
   - 端点 `ocr.tencentcloudapi.com`，Action 以腾讯云 OCR 文档为准（如 `RecognizeGeneralStructure` 高级版 / 文档抽取多模态版）；TC3 签名用 Node `crypto`。
   - 入参仍是 `{ image: dataURL, hint? }`，出参仍是 `{ entity, confidence, fields }`。
2. **环境变量**（Netlify 后台配置，不进仓库）：
   - `TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`（来自 `SecretKey.csv`）
   - `HUNYUAN_API_KEY`（保留，药盒分支用）
3. **复用**：`capture-mapping.ts` 字段映射、`ExtractResultCard` 确认 UI 完全复用，无需改动。
4. **依赖**：`tencentcloud-sdk-nodejs` 可选（也可纯 `fetch` + 手写 TC3 签名，减少包体）。

---

## 6. 成本 / 风险

- **成本**：OCR 结构化约 ¥0.015–0.05/次，远低于大模型调用；标准单据占比高时整体识别成本显著下降。
- **风险**：
  - 药盒等非标拍照 OCR 泛化弱 → 用双引擎路由规避。
  - 腾讯云 OCR 对"自由病历手写"弱于混元 → 手写病历建议仍走混元。
  - 需真机 + 真密钥联调（本环境无法跑）。

---

## 7. 安全须知（P0）

- `SecretKey.csv` 在本地 `E:/Coding/`，**未进入项目仓库**，合规。
- 密钥**仅**设为 Netlify 环境变量，**绝不**写入代码/`netlify.toml`/提交。
- 建议腾讯云控制台为该密钥**最小权限**（仅 `ocr:*`），并定期轮换。
- 本分析未回显任何明文密钥值。

---

## 8. 待杨总拍板（场景已澄清：标准纸质 / PDF）

1. **映射层方式**：A（腾讯云 OCR 预处理 + 混元字段对齐，推荐）还是 B（纯腾讯云文档抽取多模态版，完全脱离混元）？
2. 拍板后是否**立即改造** `netlify/functions/analyze.ts`（派前端按此 Spec 落地 / 或总监直接改）？
3. Netlify 环境变量怎么填——你贴 `TENCENT_SECRET_ID/KEY` 值，还是我给配置步骤你填？

> ✅ **已拍板（2026-08-14 12:37）**：选 **B（纯腾讯云文档抽取多模态版，脱离混元）+ 立即落地**。密钥来自 `E:/Coding/SecretKey.csv`。

## 9. 实施记录（2026-08-14）

- **改造文件**：`netlify/functions/analyze.ts`（整体重写，原混元视觉分支删除）。
- **识别后端**：腾讯云「文档抽取（多模态版）」`ExtractDocMulti`（域名 `ocr.tencentcloudapi.com`，Action=`ExtractDocMulti`，TC3-HMAC-SHA256 签名，纯 `fetch`+`node:crypto` 实现，未引第三方 SDK）。
- **映射层**：`StructuralList`(key-value)+`WordList`(全文) → `capture-mapping.ts` 认识的 `{entity:'record', fields:{subKind, drugName/spec/quantity/usage/testName/result/unit/refRange/labName/title/hospital/dept/doctor/diagnosis/note/occurredAt}}`；subKind 按关键词判别（处方/检验/影像/住院/门诊），字段用中文同义词词典 + **最长别名优先**匹配（修复「报告单位」误匹配 `unit` 的 bug）。
- **契约不变**：下游 `ExtractResultCard` + `capture-mapping.ts` **零改动**。
- **密钥**：仅 `process.env.TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`（来自 `SecretKey.csv`），绝不硬编码、绝不入库。
- **验证**：esbuild 转译 OK；mock 分支运行返回正确 record；映射层端到端（模拟腾讯云响应）处方/检验/门诊三类均正确（含 labName 修复回归）；`npm run build` EXIT=0（tsc 编译 `node:crypto` 无类型错，PWA 27 precache）；P0 emoji/hex 扫描干净；密钥未进仓库。
- **待办**：Netlify 后台配置 `TENCENT_SECRET_ID/KEY` 环境变量 + `commit/push` 触发重部署；真机拍照联调（需真密钥 + 真单据）。
