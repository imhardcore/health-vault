# 个人病例与健康管理系统

面向个人与家庭的病例与健康档案管理 Web 应用（PWA，本地优先、端到端加密）。所有病历、检查报告、处方、用药与指标数据默认只存在本机，离线可用，健康隐私不出设备。

> 已上线：`https://yy-health.netlify.app`

## 功能特性

- **家庭多成员管理**：本人 / 父母 / 子女等多档案切换，单设备单 Vault、按成员分区加密。
- **五类健康档案**：病历（门诊 / 住院 / 影像）、检查报告（检验）、处方、用药、慢病指标，统一时间线归档。
- **拍照上传 + OCR 自动归档**：首页「拍照上传」支持本机直传与手机扫码（WebRTC P2P）两种采集路径；腾讯云 OCR 文档抽取自动识别纸质 / PDF 单据，结构化字段后自动归类写库（门诊 / 住院 / 影像 / 处方 / 检验），原图加密留存 OPFS 作为原始凭证。
- **加密 Vault**：首次运行设主口令，PBKDF2 派生密钥经 AES-GCM 信封加密落盘；支持一次性恢复短语（12 / 24 词）找回，口令永不落明文。
- **用药今日清单**：首页聚合当日用药安排与近期就诊提醒。
- **慢病指标趋势图**：血压 / 血糖 / 体重 / 心率等指标录入与趋势可视化（Recharts）。
- **PWA 离线**：可安装、可离线访问，Service Worker 预缓存核心资源。

## 技术栈

| 层 | 选型 |
|---|---|
| 构建 / 框架 | Vite + React + TypeScript |
| PWA | vite-plugin-pwa（generateSW + autoUpdate） |
| 状态管理 | Zustand + Dexie liveQuery |
| 本地数据库 | Dexie（IndexedDB） |
| 大文件 | OPFS（加密附件） |
| 图表 | Recharts |
| 校验 | Zod（前后端共享 schema） |
| 路由 | React Router |
| 样式 / 令牌 | Tailwind + CSS 变量（设计令牌单一来源） |
| 组件 | shadcn-ui（Radix + Tailwind + Lucide） |
| 图标 | Lucide（lucide-react） |
| 加密 | 原生 Web Crypto（AES-GCM + PBKDF2） |
| OCR 后端 | 腾讯云文档抽取（ExtractDocMulti），经服务端函数桥接、密钥 env 化 |
| 部署 | Netlify 静态托管 + 边缘函数 |

## 目录结构

```
src/
  adapters/      平台抽象层：IStorageAdapter / ICryptoProvider / IRouter / IChart / IPlatform 接口 + Web 实现
  domain/        纯业务逻辑：vault（加密）、schemas（Zod）、repositories（数据访问）
  store/         Zustand 全局态（vault / ui / capture）
  components/    ui（基础组件）/ layout（布局）/ cards / forms / charts / capture / records
  pages/         9 个页面：首页 / 病历 / 处方 / 检查报告 / 用药 / 指标 / 成员 / 设置 / 拍照
  data/          liveQuery 数据钩子与路由钩子
  lib/           cn / format / analyze（OCR 调用）等工具
  design/        tokens.css（CSS 变量单一来源）
```

设备能力（相机 / 通知 / 文件 / 路由 / 图表 / 存储 / 加密）全部走 `adapters/` 接口，Web 用浏览器等价物、未来小程序端用 Taro + 适配器切换实现，核心逻辑与平台无关。

## 本地运行

```bash
npm install      # 安装依赖
npm run dev      # 启动本地开发（Vite 前端 + 本地 OCR 服务）
```

环境变量：OCR 密钥（如 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`）仅在部署侧服务端配置，本地开发可用 mock 模式，密钥不进仓库、不进前端。

## 构建与部署

```bash
npm run build    # 类型检查 + 构建，产物输出到 dist/
npm run preview  # 本地预览构建产物
```

部署：推送到仓库后由 **Netlify 自动构建**（构建命令 `npm run build`，发布目录 `dist/`）。线上地址 `https://yy-health.netlify.app`。

## 文档导航

- [开发计划](docs/开发计划.md)
- [PRD](docs/PRD.md)
- [Spec](docs/Spec.md)
- [UIUX 设计](docs/UIUX.md)
- [架构文档](docs/架构文档.md)
- [技术栈交接文档](docs/tech-stack-handoff/)（微信小程序适配、平台适配层、拍照上传、OCR 切换等阶段报告）

## 隐私说明

应用默认本地优先存储，健康数据加密后仅存于本机；跨端同步、云备份为后续阶段规划。请勿在代码或提交中写入任何密钥、主口令或恢复短语。
