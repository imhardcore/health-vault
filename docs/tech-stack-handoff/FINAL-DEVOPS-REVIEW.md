# 最终 DevOps 部署就绪审核报告 — 个人病例与健康管理系统（Web 端）

- **审核人**：总监（子 agent 因 429 账户级限流失败，由总监实跑接管）
- **审核日期**：2026-08-14
- **范围**：构建可复现性、PWA 配置、静态部署就绪度、CI/CD 缺口、Capacitor 后续风险。

## 一、构建与 PWA
- `npm run build` → EXIT=0，产物可静态托管，无服务端依赖（Dexie/OPFS 本地优先）。✅
- vite-plugin-pwa：registerType=autoUpdate、generateSW、21 条 precache，`sw.js` + `registerSW.js` 生成。✅
- `build.target: es2020`、`sourcemap: true`（`vite.config.ts:55-58`）。

## 二、部署检查清单
| 项 | 状态 | 说明 |
|----|------|------|
| 静态产物完整（index.html / assets / manifest / sw） | ✅ | dist/ 齐全 |
| .gitignore 排除 dist / node_modules / .env / .vite | ✅ | 源基部署正确 |
| **netlify.toml** | ❌ 缺失 | 无 SPA 重定向（深链刷新 404）、无部署/header 配置 |
| **PWA manifest icons** | ❌ 空 | `vite.config.ts:27-40` 图标全注释 → 不可安装为 PWA |
| **favicon.svg** | ❌ 缺失 | `includeAssets` 引用 `public/favicon.svg`，但 `public/` 无文件 |
| CI/CD（.github/workflows） | ❌ 缺失 | 无自动 build/test |
| Capacitor 配置 | ℹ️ 预期缺失 | Mini 阶段后补 |
| HTTPS（生产） | ℹ️ 由 Netlify 提供 | SW 需 HTTPS |

## 三、风险与优先级
- **P0（部署阻断）**：无。应用可构建、可静态托管。
- **P1（首次正式发布前建议补齐）**：
  - 补 `netlify.toml`：`publish = "dist"`，SPA 重定向 `/* /index.html 200`，可选安全 header。
  - 补 PWA 图标 `/icons/icon-192.png` + `icon-512.png`（maskable），启用 `manifest.icons`；补 `favicon.svg`。
- **P2（优化）**：
  - manualChunks 拆分 vendor，消 606kB 告警。
  - 生产构建 `sourcemap: false`（可选）。
  - 接入 CI：build + 跑 `scripts/verify-*.ts`。

## 四、后续 Capacitor 风险（前瞻）
- **PWA 与 Capacitor 共存**：Capacitor 原生 webview 加载本地 bundle，PWA SW 在原生壳内通常禁用，需 stage 区分。
- **存储跨端**：Web 用 Dexie/OPFS；Mini 走 CloudBase。`IStorageAdapter` 已抽象，承接点明确（`platform.web.ts` 的 `TODO mini` 标注）。
- **密钥**：Web 端 Vault 内存派生；Mini 端解锁增强走系统 PIN + 生物识别（已拍板 D2），经 `IPlatform` 接缝。

## 五、结论
**基本就绪（可静态部署）**。无阻断项；P1 三项（netlify.toml / PWA 图标 / favicon）建议在首次正式发布前补齐。
