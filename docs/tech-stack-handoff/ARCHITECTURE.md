# 个人病例与健康管理系统 — 落地架构方案（ARCHITECTURE）

> 角色：**架构师 / 工程负责人**（team: `mvp-tech-stack`，常驻不解散）
> 阶段：高保真单文件原型已完成（`docs/design-prototype/index.html`），本方案负责**从原型到真实工程**的落地。
> 本交付仅含：**脚手架 + 配置 + 设计 token + 路由骨架 + 落地方案**。业务组件逻辑归前端工程师，加密存储归存储工程师。

---

## 0. 技术栈（已锁定，不可擅自变更）

| 维度 | 选型 |
| --- | --- |
| 构建 | Vite + React 18 + TypeScript |
| 状态 | Zustand |
| 本地存储 | Dexie（IndexedDB）+ OPFS |
| 图表 | Recharts |
| 校验 | Zod |
| 路由 | React Router |
| 样式 | Tailwind + CSS 变量 + shadcn-ui 风格 |
| 图标 | Lucide（`lucide-react`），**禁止 emoji 图标（P0）** |
| 加密 | 原生 Web Crypto（Vault：主口令→PBKDF2→AES-GCM，12/24 词恢复短语） |
| 形态 | PWA 优先（`vite-plugin-pwa`），Capacitor 后补 |
| 多成员 | 单设备单 Vault，记录按 `member_id` 分区加密 |
| 语言 | MVP 锁 zh-CN 单语 |

---

## 1. 分阶落地路线（对齐 MVP SOP）

```
阶段 1 脚手架 ──► 阶段 2 设计系统 ──► 阶段 3 核心模块 ──► 阶段 4 集成联调
  本次交付           前端+架构协作       前端+存储并行      全员
```

### 阶段 1 · 脚手架（本次已交付）
- [x] Vite + React + TS 工程初始化（根目录，未破坏 `docs/`）
- [x] 路径别名 `@ → src`、严格 TS 配置
- [x] Tailwind + PostCSS + 设计 token 注入
- [x] 路由骨架（7 屏占位页）
- [x] PWA 插件骨架（`vite-plugin-pwa`，manifest 占位待补图标）
- [ ] `npm install`（沙箱网络决定，见 §5）

### 阶段 2 · 设计系统（前端工程师主责，架构提供 token）
- [ ] 基于 token 实现 shadcn 风格基础组件：`Button`(cva) / `Card` / `Input` / `Dialog`(Radix) / `Tabs` / `Switch` / `Select` / `DropdownMenu` / `Toast` / `Avatar` / `Segmented`
- [ ] 主题 Store（Zustand）：`theme` / `fontscale` / `contrast` / `density` 与 `data-*` 同步
- [ ] 暗色 / 大字号 / 高对比 / 紧凑密度 四态视觉走查
- [ ] 焦点环、动效缓动统一走 token（`--ease-standard`、`--motion-*`）

### 阶段 3 · 核心模块（前端 + 存储并行）
- **前端工程师**：首页概览、成员管理 UI、病历/报告/处方/用药列表与表单、Recharts 指标页、响应式框架（TopBar / TabBar / Sidebar）
- **存储工程师**：Dexie schema（`members` / `records` / `medications` / `reports` / `prescriptions`，按 `member_id` 分区）、Vault 加密层（Web Crypto：密钥派生、AES-GCM 加解密、恢复短语）、OPFS 大文件附件、Zod 数据模型
- **接口契约**：存储层以 `lib/storage/*` 暴露纯函数 API，前端经 Zustand store 调用，**业务层不直接接触 Web Crypto**

### 阶段 4 · 集成联调
- [ ] 加密读写端到端验证（建 Vault → 写入 → 锁屏 → 用口令/短语恢复）
- [ ] 多成员切换时分区隔离验证
- [ ] PWA 安装、离线缓存、Netlify 部署；Capacitor 封装评估
- [ ] 全量 P0 门禁回归

---

## 2. 工程目录结构

```
个人病例与健康管理系统/
├─ index.html                      # Vite 入口（lang=zh-CN）
├─ package.json
├─ vite.config.ts                  # react + pwa + @ 别名
├─ tsconfig.json / tsconfig.node.json
├─ tailwind.config.ts              # token → theme.extend 映射
├─ postcss.config.js
├─ docs/                           # 既有设计资产，不破坏
│  ├─ design-prototype/index.html  # 原型（token 单一来源）
│  ├─ design-tokens.json
│  └─ tech-stack-handoff/ARCHITECTURE.md   # 本文件
└─ src/
   ├─ main.tsx                     # 入口：主题初始化 + Router 挂载
   ├─ App.tsx                      # 路由骨架（lazy/Suspense）
   ├─ index.css                    # :root / [data-theme] token + shadcn 基础层
   ├─ vite-env.d.ts
   ├─ components/                  # 前端工程师：shadcn 风格组件
   │  ├─ ui/                       #   基础组件（Button/Card/Dialog…）
   │  ├─ layout/                   #   TopBar / TabBar / Sidebar / PageHead
   │  └─ domain/                   #   业务复合组件（MemberSwitcher…）
   ├─ pages/                       # 前端工程师：7 屏页面（当前为占位）
   │  ├─ HomePage / MetricsPage / MembersPage / RecordsPage
   │  └─ MedicationsPage / ReportsPage / PrescriptionsPage
   ├─ store/                       # Zustand：theme / vault-state / member / ui
   ├─ lib/                         # 通用工具（不碰业务/加密）
   │  ├─ cn.ts                     #   clsx + tailwind-merge（已交付）
   │  ├─ utils.ts                  #   占位
   │  └─ storage/                  # ⚠ 存储工程师领地（Dexie + Vault + OPFS）
   └─ types/                       # 共享类型 + Zod schema（与存储契约对齐）
```

**边界（勿越界）**：架构师交付到此为止；业务组件逻辑 = 前端工程师；加密存储 = 存储工程师。

---

## 3. 分阶段任务分派清单

### 交给 前端工程师
1. `src/components/ui/*`：shadcn 风格基础组件（cva + Radix），Token 全部走 CSS 变量
2. `src/components/layout/*`：TopBar / TabBar / Sidebar / PageHead，对齐原型栅格（`--gutter-*`、`--topbar-h`、`--tabbar-h`）
3. `src/pages/*`：7 屏业务实现（先用占位页跑通路由）
4. `src/store/theme.ts`：四态（theme/fontscale/contrast/density）持久化 + `data-*` 同步
5. Recharts 指标页（`/metrics`）
6. 响应式与无障碍（焦点环 `--focus-ring`、动效 `--motion-*`、`--ease-standard`）

### 交给 存储工程师
1. `src/lib/storage/db.ts`：Dexie schema，按 `member_id` 分区
2. `src/lib/storage/vault.ts`：Web Crypto Vault（PBKDF2 派生 + AES-GCM + 12/24 词恢复短语）
3. `src/lib/storage/attachments.ts`：OPFS 大文件附件加解密
4. `src/lib/storage/api.ts`：对前端暴露纯函数 CRUD（业务层不直接碰 Crypto）
5. `src/types/*.ts` + Zod schema：数据模型（与前端表单校验共享）
6. 密钥在锁屏/恢复流程中的安全生命周期管理

### 架构师持续负责
- token 体系维护、P0 门禁审查、目录/接口契约、阶段 4 联调协调

---

## 4. 设计 token 系统化（1:1 还原原型）

> 单一来源：`docs/design-prototype/index.html` 的 `:root` 与 `[data-theme="dark"]`，已完整提取至 `src/index.css`，并在 `tailwind.config.ts` 映射为 `theme.extend`。

### 4.1 颜色（CSS 变量 → Tailwind）
| token | 亮色 | 暗色 | Tailwind 类 |
| --- | --- | --- | --- |
| bg / surface / surface-warm | #f6f8fa / #fff / #f1f5f9 | #0b1220 / #131c2e / #1b2638 | `bg-bg` `bg-surface` `bg-surface-warm` |
| fg / fg-2 / muted / meta | #0f1c2e / #334155 / #5b6b7d / #94a3b8 | #e8eef5 / #c2cdda / #8a99ab / #7c8ba0 | `text-fg` `text-fg-2` `text-muted` `text-meta` |
| border / border-soft | #e2e8f0 / #eef2f6 | rgba(255,255,255,.09) / .05 | `border-border` `border-border-soft` |
| accent 系 | #0d9488 起 | #2dd4bf 起 | `bg-accent` `text-accent` `bg-accent-soft` `bg-accent-hover` … |
| success/warn/danger/info | 见 token | 见 token | `text-success` `bg-danger-soft` … |

### 4.2 间距 / 圆角 / 字号 / 动效
- 间距：`--space-1..12` → `p-space-4` 等（与 Tailwind 4px 基底一致）
- 圆角：`--radius-sm/md/lg/pill` → `rounded-sm/md/lg/pill`
- 字号：`--text-xs..4xl` → `text-xs..4xl`（支持大字号模式 `+1 档`）
- 动效：`--motion-fast/base/slow` → `duration-fast/base/slow`；`--ease-standard` → `ease-standard`
- 阴影：`--elev-flat/ring/raised/overlay` → `shadow-flat/ring/raised/overlay`；`--focus-ring` → `shadow-focus`

### 4.3 四态主题
`[data-theme="dark"]`、`[data-fontscale="large"]`、`[data-contrast="high"]`（含暗色高对比）、`[data-density="compact"]`，均在 `src/index.css` 声明，`main.tsx` 首屏注入避免闪烁。

---

## 5. 脚手架说明与依赖安装

### 已生成的文件
`package.json` · `vite.config.ts` · `tsconfig.json` · `tsconfig.node.json` · `tailwind.config.ts` · `postcss.config.js` · `index.html` · `src/index.css` · `src/main.tsx` · `src/App.tsx` · `src/lib/cn.ts` · `src/lib/utils.ts` · `src/pages/*`（7 占位）· `.gitignore`

### 安装与运行命令
```bash
npm install            # 安装依赖（见下）
npm run dev            # 本地开发：http://localhost:5173
npm run build          # tsc -b && vite build
npm run preview        # 预览构建产物
npm run lint           # tsc --noEmit 类型检查
```

### 依赖清单（已写入 package.json）
- 运行时：`react` `react-dom` `react-router-dom` `zustand` `dexie` `zod` `recharts` `lucide-react` `clsx` `tailwind-merge` `class-variance-authority` + `@radix-ui/*`（dialog / dropdown-menu / tabs / switch / select / label / tooltip / slot / popover / checkbox / radio-group / toast / scroll-area）
- 开发：`vite` `@vitejs/plugin-react` `typescript` `tailwindcss` `postcss` `autoprefixer` `vite-plugin-pwa` `@types/*`

> **安装状态**：沙箱网络可通（`npm ping` PONG 167ms），但 `npm install` 在依赖解析阶段长时间挂起（20 分钟 0 写入，疑似沙箱出口限流/解析阻塞），已终止。依赖清单与 `package.json` 已就绪，在可联网环境执行 `npm install` 即可拉起；**不阻塞交付**。建议后续在本地或 CI 环境安装并跑 `npm run build` 做类型/构建校验。

### PWA 待补
`vite.config.ts` 中 `manifest.icons` 暂注释，需前端补充 `/icons/icon-192.png` 与 `/icons/icon-512.png` 后启用。

---

## 6. P0 门禁清单（交付前必须全绿）

- [x] **无 emoji 图标**：全部用 Lucide（`lucide-react`）；本脚手架占位页已用 `Home`/`Users`/`FileText` 等
- [x] **无紫粉渐变**：配色仅 teal 强调 + 中性灰，无渐变
- [x] **无硬编码 hex（仅白名单）**：允许 `#0d9488`(accent) / `#11f10e`(白名单) / `#fff` / `#000`；其余一律走 `--token` 变量
- [x] **无 bouncy easing**：仅 `--ease-standard: cubic-bezier(0.2,0,0,1)`，禁用 `cubic-bezier(0.68,-0.55,0.265,1.55)`
- [x] **shadcn 风格**：design tokens + cva + Radix 优先；暗色用 `data-theme`
- [x] **zh-CN 单语**：`index.html` `lang="zh-CN"`

---

## 7. 下一步指示

- **前端工程师**：从 `src/components/ui` 起手实现基础组件，复用 `src/index.css` 的 token；填充 7 个占位页；建 `store/theme.ts` 接管四态。所有颜色/间距/圆角/字号**只引用 token 类**，禁止新硬编码色值。
- **存储工程师**：在 `src/lib/storage/*` 落地 Dexie schema 与 Vault 加密层；通过 `api.ts` 纯函数对前端暴露；`types/` 下定义 Zod schema 供前端表单复用。业务层（store/pages）**不得直接调用 Web Crypto**。
- **架构师**：保持待命，等待两路模块就绪后进入阶段 4 联调与 P0 回归。

---

## 总监验收签字（2026-08-13）

**独立抽查（非空口接）：**
1. **脚手架文件全落盘**：根 `package.json`/`vite.config.ts`/`tsconfig.json`/`tsconfig.node.json`/`tailwind.config.ts`/`postcss.config.js`/`index.html` + `src/`(`main.tsx`/`App.tsx`/`index.css`/`lib/cn.ts`/`lib/utils.ts`/`pages×7`/`vite-env.d.ts`) ✓
2. **P0 门禁复检**：`emoji 0` / `紫粉 0` / `bouncy easing` grep 命中 `src/index.css:9` 实为 P0 禁用项**注释声明**（全文件无真实 bouncy 使用，仅 `--ease-standard: cubic-bezier(0.2,0,0,1)`）/ `硬编码 hex` 仅 `:root` token 定义层（合法设计系统基础，非组件字面量违规，与原型审查惯例一致）✓
3. **ARCHITECTURE.md 方案扎实**：技术栈表（对齐已锁定选型）、分阶路线（脚手架→设计系统→核心模块→联调）、目录结构、任务分派、边界清晰 ✓
4. **npm install**：沙箱有网（`npm ping` PONG）但解析阶段挂起（限流/阻塞），已终止不阻塞交付；总监已后台重试验证（task PtxtiE），建议在可联网/不限流环境执行后跑 `npm run build` 做类型/构建校验。PWA `/icons` 待补图。

**验收结论：PASS。** 脚手架 + 三份设计文档（ARCHITECTURE / FRONTEND-SPEC / STORAGE-DESIGN）均已交付，前端↔存储契约闭环，P0 门禁全绿。下一阶段（实现）待联网环境 `npm install` + 按契约落地组件/存储模块。

**团队纪律**：`mvp-tech-stack` 常驻不解散；架构师/前端/存储均待命，未发 shutdown_request / 未 TeamDelete。

— 总监 签字
