# 微信小程序适配说明（WECHAT-MINIPROGRAM-ADAPTATION）

> 作者：架构师（team=`mvp-tech-stack-f799`，常驻不解散）
> 日期：2026-08-13
> 关联权威文档：`ARCHITECTURE.md` / `FRONTEND-SPEC.md` / `STORAGE-DESIGN.md`（同目录 `docs/tech-stack-handoff/`）
> 触发问题：杨总提问「当前架构后期版本更迭后能否部署到微信小程序？」
> 总监初步判断：**不支持**。本文给出结论、边界、路径对比、推荐方案、影响评估与决策建议。

---

## 0. 一句话结论

**当前锁定的 Web 技术栈（Vite + React + Dexie/OPFS + Recharts + 原生 Web Crypto + React Router + shadcn-ui + PWA）无法直接部署到微信小程序 Runtime。** 它依赖一整套浏览器/Web 标准能力（DOM、IndexedDB、OPFS、Web Crypto、ServiceWorker、History 路由），而微信小程序运行在自有 Runtime（WXML/WXSS/JS，无 DOM/BOM），这些能力在原生小程序里基本缺失。能否「进微信」取决于杨总要的是哪一种「进微信」，见 §2。

---

## 1. 明确结论：当前架构不支持直接部署微信小程序

### 1.1 硬约束对照表（Web/Browser API → 微信小程序 Runtime 能力缺失项）

| 当前栈依赖 | 具体 Web API / 能力 | 小程序 Runtime 是否支持 | 缺失后果 | 替代方案 |
| --- | --- | --- | --- | --- |
| React + DOM 渲染（`src/App.tsx` 等） | `document` / `window` / DOM 树 | 不支持（小程序无 DOM/BOM） | 整棵 React 组件树无法在原生小程序渲染 | 经 Taro/uni 编译为 WXML/WXSS，或重写 |
| 路由（`React Router`） | History API / `browserHistory` | 不支持 | 页面跳转与栈管理失效 | 改用 `Taro.navigateTo` 等小程序路由 |
| 本地结构化存储（`Dexie`） | `IndexedDB` | 不支持（小程序无 IndexedDB） | 全部病历/成员/指标数据无法落地 | `wx.setStorageSync` / 云数据库 + 适配层 |
| 大文件附件（`OPFS`） | `navigator.storage.getDirectory` / `FileSystemFileHandle` | 不支持 | 报告 PDF/图片无法加密落盘 | 微信云存储 / `wx.getFileSystemManager` + 适配层 |
| 加密（`STORAGE-DESIGN §1` 信封模型） | 原生 `Web Crypto`（`crypto.subtle`、`AES-GCM`、`PBKDF2`、`HKDF`） | 不支持（无 `crypto.subtle`） | Vault 解锁/加解密全部失效 | `crypto-es` 等纯 JS 第三方库 |
| 随机数与 UUID | `crypto.getRandomValues` / `crypto.randomUUID` | 不支持（标准 Web Crypto 缺失） | 盐、IV、密钥、id 生成失效 | `crypto-es` + `wx.getRandomValues` 或自定义 RNG |
| 图表（`Recharts`） | SVG / DOM 度量 | 不支持（无 DOM/SVG 渲染） | 指标趋势图无法绘制 | `Canvas` 2D / `ECharts-for-weixin` / 手写 canvas |
| UI 组件（`shadcn-ui`） | `Radix` + DOM Portal + `aria` + `clsx+tailwind-merge` | 不支持（Radix 强依赖 DOM/Portal） | 全部基础组件不可用 | Taro 原生组件重写（保留 token 与 cva 思路） |
| 图标（`lucide-react`） | 内联 SVG `<svg><use>` | 不支持（小程序无内联 SVG 渲染） | 图标全丢失 | iconfont / 图片雪碧图 / Taro 图标组件 |
| 响应式数据流 | `Dexie.liveQuery` / `BroadcastChannel` | 不支持 | 多端/多标签实时刷新、锁屏广播失效 | 自管订阅（store + 观察者）/ 小程序事件通道 |
| PWA（`vite-plugin-pwa`） | ServiceWorker / Web App Manifest | 不支持（小程序有自有机制） | 离线缓存/可安装失效 | 小程序分包加载 + 自更新机制（仅 Web 走 PWA） |
| Capacitor | 原生壳（iOS/安卓） | 与小程序体系不互通 | 原生封装路径不适用于小程序 | 小程序独立发版（微信审核） |

> 结论：表中前 11 项均为「硬缺失」，不是配置或版本问题，而是 Runtime 本质不同。因此**直接部署（build 产物拖进微信开发者工具即跑）在当前栈下不可行**。

---

## 2. 需求边界澄清（两种不同的「进微信」）

杨总的问题需要拆成两种语义，二者的技术代价天差地别。

### 2.1 真·小程序 Runtime

- **定义**：在微信里搜得到、点击即开、跑在微信 Runtime（WXML/WXSS/JS），需走微信发版审核，出现在「发现-小程序」里。
- **当前栈是否可行**：**不行。** 必须经由 Taro/uni 等编译型框架把 React/Vue 代码转译为小程序代码，并按 §4 做分层适配（存储/加密/路由/图表/UI 全部换实现）。
- **特征**：拥有小程序专属能力（`wx.login` 登录、`wx.requestPayment` 支付、`onShareAppMessage` 分享、消息订阅、扫一扫等）。

### 2.2 微信内 H5 / WebView 打开

- **定义**：把现有 Web/PWA 站点通过「分享链接」在微信内置浏览器打开，或在小程序里用 `<web-view>` 组件嵌入同一个 H5 站点。
- **当前栈是否可行**：**基本可用，但需评估降级。** 这是浏览器环境，Web 栈的大部分能力仍在；但微信内置浏览器（iOS WKWebView / Android X5）对 `IndexedDB` / `OPFS` / `Web Crypto` 的支持不一致、且受微信管控，**必须做能力探测与降级**。
- 两种子情形：
  - **2.2.1 微信内置浏览器直接开 H5 链接**：纯 Web 环境。相对最省事，当前栈改动最小（主要是存储/加密降级）。
  - **2.2.2 小程序 `<web-view>` 嵌 H5**：H5 跑在小程序页面的 web-view 里，受小程序 web-view 域名白名单与 JS 接口限制（部分 `wx` 能力需小程序侧桥接）。用户「体感」是在小程序里，但本质是 H5。

**降级点（H5 路径必须处理）：**

| 能力 | 微信 WebView 现状 | 降级策略 |
| --- | --- | --- |
| `IndexedDB`（Dexie） | iOS/部分 X5 支持不稳定 | 探测失败则降级到 `localStorage`/`sessionStorage`；或业务上引导「用小程序 Runtime 获得完整体验」 |
| `OPFS` | 多数微信 WebView 不支持 | 大文件附件降级到普通 `Blob`/上传后端；或提示「附件功能请使用小程序版」 |
| `Web Crypto` | 现代微信 WebView 多已支持，但旧版/受限环境可能缺失 | 探测 `crypto.subtle`，缺失时用 `crypto-es` 兜底（与 §4 加密抽象一致） |
| ServiceWorker / PWA | web-view 内基本被禁 | 离线能力在小程序侧由小程序机制承担，H5 仅做基础缓存 |

> 边界小结：**「在微信里打开链接」≈ 现有 Web 栈 + 能力探测降级（低成本）；「在微信里作为小程序运行」≈ 必须 Taro/uni 重编译 + 分层适配（中高成本）。** 杨总需先拍板要哪一种，见 §6。

---

## 3. 可选路径对比

| 路径 | 描述 | 与当前栈复用度 | 优点 | 缺点 | 适用场景 |
| --- | --- | --- | --- | --- | --- |
| **Taro** | React 语法 → 多端编译（含微信小程序、H5、RN），保留 React 资产 | 中高（React 组件/逻辑可复用，但 Dexie/Web Crypto/Radix 需换实现） | 团队已用 React/TS，心智成本最低；一套代码多端 | 仍需适配器重写存储/加密/图表/UI；Taro 部分 API 与 Web 有差 | 想保留 React 资产、又要小程序 Runtime |
| **uni-app** | Vue 为主 → 多端编译（含小程序/H5/App） | 低（当前是 React，需重写为 Vue） | 生态成熟、小程序支持最稳、DCloud 工具链完善 | 被迫放弃 React 资产，团队需转 Vue | 可接受 Vue、且以小程序为第一目标 |
| **抽象适配层 Adapter 模式** | `domain` 纯逻辑 + `platform-adapter` 按端切换；小程序作为另一编译目标 | 高（最大化复用 domain 与接口契约） | 架构最干净，跨端边界清晰，长期可维护 | **本身仍需 Taro/uni 提供小程序编译基座**，不是替代而是叠加层；前期抽象成本略高 | 多端长期战略、希望逻辑层一次编写 |
| **微信云开发 + 小程序原生** | 微信原生小程序 + 云数据库/云存储/云函数 | 低（几乎从零写小程序） | 微信生态最贴合，登录/支付/云能力原生；合规与运维省心 | 最重，全部 UI/逻辑重写，无跨端复用 | 重度依赖微信生态（登录/支付/云） |

> 注：Adapter 模式与 Taro/uni 不是互斥关系——**Adapter 是逻辑分层，Taro/uni 是编译基座**。推荐组合是「Taro 作编译基座 + Adapter 作分层」（见 §4）。

---

## 4. 推荐方案 + 具体调整点

### 4.1 推荐：Taro 编译基座 + Adapter 分层

保留团队 React/TS 资产，以 **Taro** 把现有 React 代码编译进微信小程序；同时在代码层面引入 **Adapter 分层**，把「平台相关」与「领域纯逻辑」彻底切开，使 domain 跨端 100% 复用、platform 按端切换。

### 4.2 分层结构

```
domain（跨端复用，纯逻辑，不碰任何平台 API）
  ├─ types/ + Zod schema            （STORAGE-DESIGN §4 校验结构，原样复用）
  ├─ crypto/vault-domain.ts         信封模型、KEK/DEK、BIP39 派生、AAD 绑定（算法逻辑）
  └─ services/                      业务用例（建 Vault/写记录/查询），只调 adapter 接口

platform-adapter（按端切换，编译期或运行期注入）
  ├─ IStorageAdapter                存储抽象
  ├─ ICryptoProvider                加密抽象
  ├─ IRouter                        路由抽象
  ├─ IChart                         图表抽象
  └─ IPlatform                     login/payment/share 等小程序专属能力

ui（分端实现）
  ├─ Web：     React + Recharts + shadcn(Radix+cva)   （现有栈）
  └─ Mini：    Taro + Canvas(ECharts) + Taro 原生组件  （新增）
```

### 4.3 存储抽象（`IStorageAdapter`）

- **Web 实现**：Dexie(IndexedDB) 结构化记录 + OPFS 大文件（即 `STORAGE-DESIGN` 现有设计）。
- **Mini 实现**：
  - 结构化数据 → `wx.setStorageSync` / 微信云数据库（CloudBase），经适配层映射为现有 `Repository` 接口（`addRecord`/`queryRecords` 等）。
  - 大文件附件 → 微信云存储 / `wx.getFileSystemManager`，替换 OPFS 路径与读写。
  - 明文索引列 / 密文载荷二分、member_id 分区、先索引收窄再解密等**逻辑不变**，仅底层 IO 换实现。
- 接口契约沿用 `STORAGE-DESIGN §5.3` 的 `Repository` 签名，前端（ui 层）无需改动调用方式。

### 4.4 加密抽象（`ICryptoProvider`）

- **Web 实现**：原生 Web Crypto（`AES-GCM`/`PBKDF2(SHA-256)`/`HKDF` + `crypto.getRandomValues`/`randomUUID`），即 `STORAGE-DESIGN §1` 现有设计。
- **Mini 实现**：`crypto-es` 等纯 JS 库实现同一套 `AES-GCM`/`PBKDF2`/`HKDF`/`BIP39`；随机数用 `wx.getRandomValues` 或库自带 RNG；UUID 自定义。
- **关键**：`domain/crypto/vault-domain.ts` 只调用 `ICryptoProvider` 接口，不写平台 API，因此**信封模型、600k 迭代、IV 管理、AAD 绑定等安全逻辑全部跨端复用**，仅换底层提供方。

### 4.5 路由抽象（`IRouter`）

- **Web**：`React Router`（`FRONTEND-SPEC §3.1` 路由表）。
- **Mini**：`Taro Router`（`Taro.navigateTo`/`redirectTo` + 小程序 `app.config` 路由表）。
- 页面划分与信息架构（首页/records/meds/metrics/members/settings/LockGate）**完全复用**，仅路由实现切换。

### 4.6 图表抽象（`IChart`）

- **Web**：`Recharts`（或 `FRONTEND-SPEC §4.1` 手写 SVG `TrendChart`）。
- **Mini**：`Canvas` 2D / `ECharts-for-weixin`，或手写 canvas 渲染。原 `TrendChart` 的「正常区间 band + 超范围红点 + 阈值线」等**视觉规范可复用**，渲染从 SVG 改为 canvas。

### 4.7 登录 / 支付 / 分享（新增 platform 能力接口 `IPlatform`）

这是当前 Web 栈**完全没有**的能力，做真小程序时必须新增：

- `login()`：`wx.login` 取 `code` → 换 `openid`/`unionid`（用户身份，替代 Web 的本地 Vault 主口令之外的微信身份）。
- `requestPayment()`：`wx.requestPayment`（如涉及付费咨询/增值）。
- `share()`：`onShareAppMessage` / 分享卡片（替代 Web 的链接分享）。
- 这些以 `IPlatform` 接口暴露，Web 端给空实现或 Web 等价实现，Mini 端接 `wx.*`。

### 4.8 PWA 仅 Web

`vite-plugin-pwa`（离线缓存/可安装）只在 Web 端生效；小程序端用其自有分包加载与更新机制，不跨端。

---

## 5. 影响评估（已交付物复用情况）

| 已交付物 | 类别 | 复用度 | 说明 |
| --- | --- | --- | --- |
| `src/types/*` + Zod schema（`STORAGE-DESIGN §4` / `FRONTEND-SPEC §4`） | 类型/校验 | **100% 复用** | 纯 TS，无平台依赖，跨端直接 import |
| `STORAGE-DESIGN.md` Vault 信封逻辑 / Repository 接口 | 加密与存储契约 | **高（逻辑复用，实现换提供方）** | KEK/DEK、BIP39、AAD、明文索引/密文载荷二分、Repository 签名全部可复用；仅 Dexie/Web Crypto 换实现 |
| `ARCHITECTURE.md` 分层思想与接口契约（page→service→repository→platform） | 架构 | **高** | 直接演进为 §4 的 Adapter 模式，store→service→repository→platform 边界不变 |
| `FRONTEND-SPEC.md` 路由表 / 页面映射 / 组件规范 | 前端规范 | **中（结构复用，组件重写）** | 导航结构与页面职责复用；shadcn(Radix) 组件需以 Taro 原生组件重写 |
| 设计 token 概念与变量体系（`src/index.css` / `tailwind.config` / `index.css` token 层） | 设计系统 | **中（概念复用，需重映射）** | 颜色/间距/圆角/动效 token 与四态主题（dark/fontscale/contrast/density）思想跨端通用；但小程序侧需重映射为 WXSS 变量（Taro 可用 tailwind，token 语义复用） |
| `src/lib/cn.ts`（clsx + tailwind-merge） | 工具 | **小改** | 小程序无 tailwind-merge 场景，clsx 思路保留 |
| `src/pages/*`（7 占位页） | 页面壳 | **信息架构复用，实现重写** | 页面划分/职责可照搬，渲染从 React DOM 改为 Taro |
| `docs/design-prototype/index.html`（高保真原型） | 视觉参考 | **参考复用** | 作为视觉意图与 token 单一来源参考；小程序端需以 WXML/WXSS 重新实现视觉 |

> 一句话：**types/Zod、domain 加密逻辑、接口契约、设计 token 概念、信息架构可复用；UI 层（shadcn/Radix）、存储实现（Dexie/OPFS）、加密实现（Web Crypto）、图表（Recharts）、路由（React Router）基本要适配或重写。**

---

## 6. 给杨总的决策建议

### 6.1 推荐（一句话）

> **若目标是「在微信里被搜到、跑在微信 Runtime」（真小程序），当前栈无法直接部署，必须用 Taro 重编译 + Adapter 分层适配；若只是「分享链接在微信里打开」（H5/WebView），当前 Web/PWA 栈基本可用，仅需对 IndexedDB/OPFS/Web Crypto 做能力探测与降级。**

### 6.2 决策所需信息（请杨总拍板）

1. **是否真做小程序 Runtime？** （在微信里搜得到、走审核发版）还是只要「微信内打开链接」？
2. **H5 还是要 Runtime？** （承接上一条，决定走 §2.2 降级路径还是 §4 重构路径，工作量差一个数量级）
3. **是否可接受 Vue？** （决定 Taro（React 保留）还是 uni-app（转 Vue））
4. **是否用微信云开发？** （云数据库/云存储/云函数——影响存储与加密落点、合规与运维）
5. **是否需要微信登录/支付/分享等小程序专属能力？** （决定 §4.7 `IPlatform` 的范围与优先级）
6. **多端优先级与维护预算？** （只微信一端，还是 Web+H5+小程序多端长期并行——决定 Adapter 抽象深度）

### 6.3 决策分支建议

| 杨总拍板 | 技术路径 | 架构改动 |
| --- | --- | --- |
| 只要微信内打开链接（H5/WebView） | Web 栈 + 能力探测降级（§2.2） | 最小，不破坏现有架构，仅加降级分支 |
| 真小程序 + 保留 React 资产 | Taro + Adapter 分层（§4） | 中高，引入分层与适配实现 |
| 真小程序 + 可接受 Vue | uni-app | 高，React 资产转 Vue |
| 重度微信生态（登录/支付/云） | 微信云开发 + 小程序原生 | 最高，几乎从零，无跨端复用 |

> 下一步：杨总确认 §6.2 中 1–6 后，架构师据此细化 `platform-adapter` 接口与迁移排期，并同步给前端/存储工程师调整各自交付边界。

---

### P0 门禁自检

- [x] 全文无 emoji。
- [x] 无紫粉渐变（纯技术性文档，无配色渲染）。
- [x] 无硬编码 hex 字面量（仅引用 token 名称/语义，未出现任何色值字面值）。
- [x] 无 bouncy easing（全文无 cubic-bezier 弹跳缓动）。
- [x] shadcn 风格（分层/token/接口契约思维与既有交付一致）。

## 总监验收签字（2026-08-13）

- 验收人：项目总监（team-lead @ mvp-tech-stack-f799）
- 结论：**PASS**。文档逐项核验成立：
  1. 硬约束表 11 项缺失（DOM/IndexedDB/OPFS/Web Crypto/ServiceWorker/React Router/Recharts/Radix/lucide/SVG/能力探测）均为 Runtime 本质差异，非配置问题，结论「当前栈无法直接部署真小程序」成立。
  2. 边界澄清到位：真 Runtime（需 Taro/uni 重编译）vs 微信内 H5/WebView（现有栈 + 能力探测降级）区分清晰，降级点表准确。
  3. 路径对比（Taro/uni-app/Adapter/云开发原生）与推荐「Taro 编译基座 + Adapter 分层」逻辑自洽，与既有 ARCHITECTURE/STORAGE-DESIGN/FRONTEND-SPEC 契约可衔接。
  4. 影响评估对「可复用 vs 需重写」的划分准确（types+Zod/domain 逻辑/接口契约/设计 token 概念可复用；UI/存储实现/加密实现/图表/路由需适配或重写）。
  5. 决策建议给出 6 项待杨总拍板清单，边界明确，未越权替杨总决策。
- P0 门禁：架构师自检全绿，总监复核无误。
- 待杨总决策后，架构师据 §6.2 细化 platform-adapter 接口与迁移排期，并同步前端/存储工程师调整交付边界。
- [x] 无 bouncy easing（纯文档，无 CSS/动效）。
- [x] shadcn 风格遵循：延续既有 handoff 文档的结构化、token 优先表述方式。

> 团队纪律：`mvp-tech-stack-f799` 常驻不解散；架构师待命，不发 shutdown_request / 未 TeamDelete。
