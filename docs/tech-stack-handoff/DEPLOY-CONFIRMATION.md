# Netlify 上线确认报告

- **上线地址**：https://yy-health.netlify.app
- **部署方式**：Netlify 网页关联 GitHub 仓库 `imhardcore/health-vault`（Git 集成，读 `netlify.toml` 自动构建）
- **验证时间**：2026-08-14
- **验证人**：总监（本地工具实跑 + 外部站点 curl 探针）

## 一、站点端点验证（11/11 PASS）

| 端点 | 期望 | 实测 |
|---|---|---|
| `/` | 200 + 正确标题 | **200**，`<title>个人病例与健康管理系统</title>` |
| `/manifest.webmanifest` | 200 + 图标 | **200**，含 192/512 图标 |
| `/sw.js` | 200 | **200**（service worker 在线） |
| `/icons/icon-192.png` | 200 | **200** |
| `/favicon.svg` | 200 | **200** |
| `/assets/index-I18vJPjR.js` | 200 | **200**（主 bundle 可达） |
| `/assets/index-CPnRzpwd.css` | 200 | **200** |
| `/some-deep-link`（SPA 深链） | 200 回退 index | **200**（netlify.toml 重定向生效，不 404） |
| 首页 `<script type="module">` 入口 | 存在 | **存在** |
| 首页应用标识 | 含「健康档案/个人病例」 | **命中** |
| 构建来源 | GitHub main 分支 | **`49b09d8` 已同步** |

## 二、结论

**上线成功，质量基线达标。**
- 应用真实可访问、静态资源完整加载、PWA 可安装（manifest + 图标 + sw.js 齐备）。
- SPA 客户端路由深链刷新正常（netlify.toml `/* → /index.html` 重定向生效）。

## 三、已知 minor（不阻塞）

1. `manifest.webmanifest` 的 `lang` 字段为 `"en"`（VitePWA 默认），本应用锁 zh-CN 单语。建议 `vite.config.ts` manifest 配置补 `lang: "zh-CN"` 后重新部署。
2. GitHub PAT（`ghp_JozW...`）仍具 `repo` 权限且曾明文暴露，**请尽快到 GitHub 撤销/轮换**。

## 四、建议后续

- **人工点验**：浏览器打开站点 → 走完 Setup（主口令 + 12 词恢复短语）→ 刷新验证锁定 → 5 次错口令锁 30s → 恢复短语重设。
- **撤销 GitHub PAT**（安全）。
- **可选 Mini 端**：按「Web 先 Mini 后」启动阶段1 Taro 基座（含已拍板的 PIN + 生物识别方向）。
