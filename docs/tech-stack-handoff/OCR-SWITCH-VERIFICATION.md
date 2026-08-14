# 拍照识别后端：混元视觉 → 腾讯云 OCR 验收报告

> 生成日期：2026-08-14
> 依据：`docs/tech-stack-handoff/OCR-SWITCH-FEASIBILITY.md`（杨总 2026-08-14 12:37 拍板 **B 方案：纯腾讯云文档抽取多模态版 + 立即落地**）
> 验证方式：总监独立重跑（trust-but-verify，非自报）

---

## 1. 改造内容

| 项 | 内容 |
|----|------|
| 文件 | `netlify/functions/analyze.ts`（整体重写，删除原混元视觉分支） |
| 识别后端 | 腾讯云「文档抽取（多模态版）」`ExtractDocMulti`（域名 `ocr.tencentcloudapi.com`，Action=`ExtractDocMulti`，Version=`2018-11-19`） |
| 签名 | TC3-HMAC-SHA256，纯 `fetch` + `node:crypto` 手写，**未引第三方 SDK**（轻量、无包体膨胀） |
| 映射层 | `StructuralList`(key-value) + `WordList`(全文) → `capture-mapping.ts` 认识的 `{entity:'record', fields:{subKind, drugName/spec/quantity/usage/testName/result/unit/refRange/labName/title/hospital/dept/doctor/diagnosis/note/occurredAt}}` |
| subKind 判别 | 关键词：处方→`prescription`、检验/报告单→`lab`、影像/CT/MRI→`imaging`、出院/住院→`inpatient`、门诊/诊断/病历→`outpatient` |
| 范围 | 杨总明确现阶段仅「病例/处方/检查报告」（标准纸质/PDF）→ 全部落 record 子类型，真实路径统一输出 `entity:'record'` |
| 契约 | 入参 `{image:dataURL, hint?}` / 出参 `{entity, confidence, fields, raw?}` **不变** → 下游 `ExtractResultCard` + `capture-mapping.ts` **零改动** |
| 密钥 | 仅 `process.env.TENCENT_SECRET_ID` / `process.env.TENCENT_SECRET_KEY`（来自 `E:/Coding/SecretKey.csv`），**绝不硬编码、绝不入库** |
| 兜底 | 无密钥或 `USE_MOCK==='1'` 返回确定性 mock（便于无密钥冒烟） |

---

## 2. 验证证据（2/2 PASS）

| # | 检查 | 结果 |
|---|------|------|
| 1 | esbuild 转译 `analyze.ts` | ✅ 8.0kb，语法/类型解析 OK |
| 2 | mock 分支运行（无密钥） | ✅ 返回 `{entity:'record', confidence:0.9, fields:{subKind:'outpatient',...}}` |
| 3 | 映射层端到端（模拟腾讯云响应） | ✅ 处方/检验/门诊三类 subKind + 字段全部正确 |
| 4 | `npm run build` | ✅ EXIT=0（tsc 编译 `node:crypto` 无类型错，PWA 27 precache） |
| 5 | P0 红线：emoji / 硬编码 hex | ✅ 新增代码 0 命中 |
| 6 | 密钥安全 | ✅ 仅读 env 未硬编码；项目目录无 `SecretKey.csv`；git 未跟踪密钥 |

**映射层三类实测输出**：
- 处方 → `subKind:'prescription'`, `drugName:'阿莫西林胶囊'`, `spec:'0.25g'`, `usage:'口服 一次2粒 一日3次'`, `hospital:'北京协和医院'`, `doctor:'李医生'`
- 检验 → `subKind:'lab'`, `testName:'空腹血糖'`, `result:'5.8'`, `unit:'mmol/L'`, `refRange:'3.9-6.1'`, `labName:'协和检验科'`
- 门诊 → `subKind:'outpatient'`, `diagnosis:'急性上呼吸道感染'`, `hospital:'市第一人民医院'`, `dept:'呼吸内科'`, `doctor:'王医生'`, `occurredAt:'2026-08-10'`

---

## 3. 修复的 Bug（验证中发现）

- **「报告单位」误匹配 `unit`**：原匹配逻辑取"首个包含别名"，`报告单位`.includes('单位')=true 导致 `unit` 被错误填成检验机构名、`labName` 漏填。改为**最长别名优先**（`报告单位` 长度 3 > `单位` 长度 2）→ 正确归 `labName`，`unit='mmol/L'`。已回归验证。

---

## 4. 待办（非阻塞）

1. **Netlify 环境变量**：后台配置 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`（值来自 `SecretKey.csv`），代码已 env 化无需改。
2. **重部署**：`commit + push` 触发 Netlify 重部署，使 `/api/analyze` 上线腾讯云 OCR。
3. **真机联调**：需真密钥 + 真单据（标准纸质/PDF 拍照）验证线上识别精度；本环境仅验证转译/映射/mock。
