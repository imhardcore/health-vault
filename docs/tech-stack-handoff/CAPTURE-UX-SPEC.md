# 拍照上传（本机直传）UI/UX 设计规范

> 编制：UI/UX 设计师 颜好看 ｜ 日期：2026-08-14 ｜ 版本 v1
> 上游：PHOTO-CAPTURE-SPEC.md（P2P 版）｜ UIUX.md（设计方向）｜ docs/design-tokens.json（Token 单一来源）
> 设计寄存器：**Product** ｜ 平台轴：**adaptive-pwa** ｜ 三轴刻度：VARIANCE 5 · MOTION 4 · DENSITY 4
> 范围：首页入口 + CaptureDialog「本机上传」 + 结果卡归档徽标 + /capture 超时兜底
> 本文档**只定义设计契约**，不含实现代码；前端按此实现，总监按 §9 验收。

---

## 0. P0 合规声明

| # | 规则 | 本规范落实 |
|---|------|-----------|
| 1 | 禁 emoji 作功能图标 | 全部图标走 `lucide-react`（经 `src/components/ui/icon.tsx` 的 `Icon` 出口），尺寸仅取 14/16/18/22px 既有档位。本文档 emoji 正则扫描 0 命中。 |
| 2 | 禁紫→粉渐变 | 无渐变。强调色仅 `--accent`（teal）纯色。 |
| 3 | 禁空洞占位 | 所有文案为可执行的具体指令（见 §6 文案表），无 "Welcome to" / "Lorem ipsum" / 无来源数字。 |
| 4 | 禁硬编码色值 | 一律用 Tailwind 语义类（`text-fg` / `text-muted` / `bg-surface-warm` / `border-border` / `bg-accent` …）。唯一例外：摄像头预览底衬允许 `bg-black/80`（既有 CapturePage 已用，视频容器需深底避免闪白）。 |
| 5 | 禁千篇一律 Hero | 无 Hero；入口是首页头部的功能按钮。 |

**设计取向**：本机上传是**主通道**，手机扫码降级为**备用通道**。所有文案与视觉层级都必须体现这个主次关系。

---

## 1. 首页「拍照上传」入口

### 1.1 位置与层级

放在 `HomePage` 现有 `<header>` 的按钮组内，与「记指标」「记一笔」并列。**从左到右顺序固定为**：

```
记指标(secondary)  →  拍照上传(secondary)  →  记一笔(primary)
```

层级判定理由（不得随意调整）：
- 一屏只允许**一个** primary。首页的主行动仍是「记一笔」（手动录入是保底路径，任何时候都可用）。
- 「拍照上传」是**加速通道**而非新主行动，用 `variant="secondary"`（1px 边框 + `bg-surface`），不与主 CTA 争夺注意力，符合"每屏 accent 可见使用 ≤2 处"。
- 位置紧贴 primary 左侧：视觉动线上先看到 primary，回扫时立刻发现更快的替代路径。

### 1.2 样式契约

| 项 | 桌面（≥640px） | 移动（<640px） |
|---|---|---|
| 组件 | `Button variant="secondary" size="sm"` | `Button variant="secondary" size="default"`（h-11 = 44px 触摸目标） |
| 图标 | `<Icon name="camera" size={16} />` 置于文字左侧 | `size={18}` |
| 文案 | `拍照上传` | `拍照上传` |
| 排列 | 沿用现有 `flex flex-wrap items-center gap-space-2` | 按钮组升级为 `grid w-full grid-cols-3 gap-space-2`，三按钮等宽全宽 |
| 禁用 | `disabled={!memberId}`（与同排按钮一致） | 同 |
| 焦点 | 继承 Button 的 `focus-visible` 焦点环（`shadow-focus`），禁止移除 | 同 |

规范类名（供实现对照，header 内按钮组容器）：
```
桌面：flex flex-wrap items-center gap-space-2
移动：sm:contents（<640px 时 grid grid-cols-3 gap-space-2 w-full）
```
实现可用 `className="grid w-full grid-cols-3 gap-space-2 sm:flex sm:w-auto sm:items-center"` 包住三个按钮，`size` 用 `size-sm sm:` 无法切换时，允许渲染两套（`sm:hidden` / `hidden sm:inline-flex`）或统一取 `size="default"`（桌面 44px 也可接受，视觉不违和）。**优先统一 `size="default"`，减少分支。**

### 1.3 文案规则

- 按钮字面**必须**是「拍照上传」。禁止用「扫一扫」（会被误解为扫码）、「上传照片」（丢失"拍"的语义）、「AI 识别」（暴露实现、不是用户目标）。
- 副说明不放按钮上，放弹窗描述（见 §2.2）。
- `RecordDetailPage` 现有的「手机拍照」入口**改名为「拍照上传」**，复用同一 `CaptureDialog`，默认落在「本机上传」标签页；保持全站同一功能同一名字。

---

## 2. CaptureDialog：双标签页结构

### 2.1 整体结构

`Dialog side="center"`（沿用），内部改为 Radix `Tabs`：

```
DialogHeader
  DialogTitle    拍照上传
  DialogDescription  用摄像头拍下病历、处方或检验单，识别后核对字段即可归档。
TabsList  [ 本机上传 (默认) | 手机扫码 ]
TabsContent value="local"   ← 本规范 §2.3
TabsContent value="qr"      ← 沿用现有二维码流程，仅改文案（§2.6）
```

- `TabsList` 用 `className="grid w-full grid-cols-2"`，两个 `TabsTrigger` 沿用组件默认 pill 态（`data-[state=active]:bg-surface`）。
- `TabsTrigger` 文案：`本机上传` / `手机扫码`；后者 trigger 下方（TabsContent 内首行）加 `Notice tone="info" icon="smartphone"`：「备用通道：需手机与电脑在同一网络。跨网易失败，优先用本机上传。」
- 默认 `defaultValue="local"`。
- **资源互斥**：切换到 `qr` 时必须停止本机摄像头轨道；切换到 `local` 时必须调 `captureStore.stop()` 销毁 peer。切页不得残留任何活动会话（老板反馈的卡死根因之一）。

### 2.2 标题与描述文案

| 元素 | 文案 |
|---|---|
| DialogTitle | `拍照上传` |
| DialogDescription | `用摄像头拍下病历、处方或检验单，识别后核对字段即可归档。` |

禁止出现「AI 智能识别，一键完成」这类营销腔；描述必须说清"拍什么 + 之后要做什么"。

### 2.3 「本机上传」标签页布局

垂直 `flex flex-col gap-space-4`，自上而下四块：

**① 预览区**
```
容器：relative w-full aspect-[4/3] overflow-hidden rounded-md border border-border bg-black/80
视频：h-full w-full object-cover （playsInline muted，aria-label="摄像头预览"）
冻结帧：拍摄后用 <img> 覆盖同区域（object-cover），保证"我拍到的就是要识别的"
```
- 取景辅助：容器内叠加 1 个居中矩形取景框 —— `absolute inset-space-4 rounded-sm border border-white/35`，不填充、不发光、无动画；用于提示"把单据放进框内"。禁止四角装饰线动画（AI 味）。
- 取景框下方 `absolute bottom-space-3 inset-x-space-3 text-center text-xs text-white/80`：`把单据放进框内，文字朝上、避免反光`。

**② 主操作**
```
Button variant="primary" block size="default" → <Icon name="camera" size={18} /> 拍摄
```

**③ 次操作行**（`flex items-center gap-space-2`）
```
Button variant="secondary" size="default" → <Icon name="image" size={18} /> 选择图片文件
Button variant="ghost" size="icon" aria-label="切换摄像头" → <Icon name="switchCamera" size={18} />   （仅当设备摄像头 >1 时渲染）
```
- 文件选择**不要**用 `label` 包 Button（Radix Slot + label 的键盘可达性不稳）。实现方式：隐藏 `<input type="file" accept="image/*" tabIndex={-1} className="sr-only" aria-hidden>`，由 Button 的 `onClick` 调 `inputRef.current.click()`。按钮本身是原生 button，天然键盘可达。
- 移动端（<640px）两个次操作换成 `grid grid-cols-2 gap-space-2`，均 44px 高。

**④ 隐私说明**
```
Notice tone="info" icon="shieldCheck"
```
文案二选一，**必须与实现一致**：
- 若本机上传也调 `addAttachment` 留原图（推荐）：`原图在本机加密留存；识别时仅上传一次用于提取字段，服务端不保存图片。`
- 若不落附件：`识别时仅上传一次用于提取字段，服务端不保存图片；本次原图不会留存。`

> 设计意见（advisory，需总监裁）：**建议本机上传同样 `addAttachment`**。手机扫码通道会留原始凭证、本机通道不留，会造成"同一功能两种结果"的信任落差，且病历场景"原始单据可回看"是核心价值。

### 2.4 状态机 UI（idle / capturing / analyzing / done / error）

本标签页使用**组件内局部状态** `localStatus: 'idle' | 'capturing' | 'analyzing' | 'done' | 'error'`。
**禁止复用** `captureStore.status` 的 `waiting/receiving`（那是 P2P 语义），两套状态混用是当前卡死的根因之一。

| 状态 | 进入条件 | 预览区 | 主按钮 | 辅助元素 | 无障碍 |
|---|---|---|---|---|---|
| **idle · initializing** | 打开标签页，`getUserMedia` 未 resolve | `Skeleton` 铺满容器 + 居中 `text-sm text-muted`「正在启动摄像头…」 | `disabled`，文字仍为「拍摄」 | 「选择图片文件」保持可用（不依赖摄像头） | 容器 `aria-busy` |
| **idle · ready** | 摄像头就绪 | 实时视频 + 取景框 | 可用 | 同上 | — |
| **idle · denied** | 权限被拒 / 无设备 | `EmptyState icon="cameraOff" title="无法使用摄像头" description="浏览器未授予摄像头权限，或此设备没有可用摄像头。可以直接选择已有照片。"` + `action` = 「选择图片文件」secondary | 隐藏拍摄按钮 | 追加 `Notice tone="warn"`：「在浏览器地址栏左侧的站点设置里允许摄像头后重试。」 | `role="status"` |
| **capturing** | 点「拍摄」后的抓帧瞬间 | 冻结帧立即替换视频；叠加一次 120ms 白色快门反馈（`bg-white/60` → `opacity-0`，`duration-fast ease-standard`）。`prefers-reduced-motion` 下**不播**白闪，直接换帧 | `loading` 态 | 无 | — |
| **analyzing** | 抓帧成功，`analyzeDirect` 进行中 | 冻结帧 + 全区遮罩 `absolute inset-0 bg-scrim flex flex-col items-center justify-center gap-space-2`，内含 `<Icon name="scan" size={22} className="text-accent" />` + `text-sm text-white`「正在识别…」+ `text-xs text-white/70`「通常 3–8 秒」 | `loading`，文字「识别中…」 | 遮罩下方 `Button variant="ghost" size="sm"` 「取消」（`x` 图标），点击 → 回 `idle · ready` 并中止请求 | 遮罩容器 `role="status" aria-live="polite"`；`scan` 图标只允许 `animate-pulse`，禁止旋转+缩放叠加 |
| **done** | 拿到 `result` | 保留冻结帧 | 隐藏 | `Notice tone="success" icon="checkCircle"`「识别完成，请核对字段。」 | `aria-live="polite"` |
| **error** | 抓帧失败 / 识别失败 / 超时 | 保留冻结帧（若有），否则回视频 | 隐藏 | `Notice tone="danger" icon="alertTriangle"` + 具体文案（§6.2）；下方 `flex gap-space-2`：`Button variant="secondary"` +`refresh`「重试识别」 / `Button variant="ghost"`「选择其他图片」 | `role="alert"` |

**转场规则**
- `done` 后 **300ms** 自动关闭 CaptureDialog 并打开 `ExtractResultCard`。禁止两层弹窗同时可见（Radix 叠加会抢焦点）。300ms 是让 success Notice 被看到的最短时长，不要更长。
- 全流程**任何 pending 态最长 20 秒**：`analyzing` 超过 20s 未返回 → 自动进入 `error`，文案见 §6.2「识别超时」。**禁止无限 spinner**（这是本次改造的硬性 UX 要求）。
- 状态切换不做位移动画，仅允许 `opacity` 过渡 `duration-base ease-standard`。

### 2.5 键盘与焦点

- 弹窗打开：焦点落在 `TabsTrigger[本机上传]`（Radix 默认行为，勿覆盖）。
- `Tab` 顺序：标签页 → 预览区（不可聚焦，`tabIndex` 不设）→ 拍摄 → 选择图片文件 → 切换摄像头 → 关闭。
- `Esc`：关闭弹窗，**必须**同时 `stream.getTracks().forEach(t => t.stop())` + `captureStore.stop()`；摄像头指示灯不熄灭属缺陷。
- 弹窗卸载/切换成员/切换标签页三个时机都要走同一套清理函数。

### 2.6 「手机扫码」标签页（仅文案与降级提示改动）

- 保留现有二维码 + `waiting/receiving/error/done` 展示。
- 顶部加降级提示（§2.1 已述）。
- `waiting` 文案从「请用手机扫码并拍照」改为：`请用手机扫码并拍照（需与电脑同一网络）`。
- `error`（含二维码过期、连接失败）文案追加一行 `text-xs text-meta`：`跨网络常见失败。可切到「本机上传」直接选图。`，并把「重新生成」旁加一个 `Button variant="ghost" size="sm"`「改用本机上传」→ 切标签页。

---

## 3. 结果卡「将归档至」徽标

### 3.1 位置

改造 `ExtractResultCard` 的 `DialogHeader`，三行结构：

```
第 1 行  DialogTitle：<Icon name={entityIcon} size={18} /> AI 识别结果
第 2 行  归档目标条：[将归档至：病例]  [置信度 87%]  [请确认类型(条件)]
第 3 行  DialogDescription：请核对并修正以下字段，确认后写入档案。
```

- 第 2 行容器：`flex flex-wrap items-center gap-space-2`。
- 桌面与移动同结构（徽标本身会自动换行），不做分支。
- **禁止**把归档徽标放到弹窗右上角（会与 Radix 关闭按钮 `absolute right-space-3 top-space-3` 抢位）。

### 3.2 样式

| 徽标 | 组件 | 图标 | 文案 |
|---|---|---|---|
| 归档目标 | `Badge variant="accent"` | 见 §3.3 映射 | `将归档至：病例` |
| 置信度 | `Badge variant="count"` | 无 | `置信度 87%`（等宽数字，`variant="count"` 已含 `font-mono tabular-nums`） |
| 低置信提醒（`confidence < 0.6`） | `Badge variant="warn" icon="alertTriangle"` | alertTriangle | `请确认类型` |

- 归档徽标是全卡**唯一** accent 元素（连同底部 primary 按钮共 2 处，正好卡在"每屏 ≤2"上限）。因此其它地方不得再用 accent 底色。
- 徽标内图标尺寸由 `Badge` 固定为 12px，不覆盖。
- 低置信度**不阻断**提交，只提醒。禁止用红色 danger（不是错误，是不确定）。

### 3.3 目标映射（唯一真源）

以 `entity` + `edited.subKind` 实时推导，与 `capture-mapping.ts` 的写库分支严格一一对应：

| entity | subKind | 徽标文案 | 图标 | 实际写入 |
|---|---|---|---|---|
| record | `outpatient` / `inpatient` / `imaging` | `将归档至：病例` | `fileText` | records（kind 同 subKind） |
| record | `prescription` | `将归档至：处方` | `clipboardList` | records（kind=prescription） |
| record | `lab` | `将归档至：检查报告` | `testTube` | records（kind=lab） |
| medication | — | `将归档至：用药计划` | `pill` | medications |
| metric | — | `将归档至：健康指标` | `activity` | metrics |

命名对齐首页卡片与导航既有措辞：首页用「近期病历 / 近期处方 / 检验报告」，此处「检查报告」按老板口径采用；**若总监要求全站统一，则改为「检验报告」并同步本表**（一处改，两处同步，不得只改一处）。

### 3.4 实时联动

- 徽标数据源必须是**受控编辑值** `edited.subKind`（回落 `outpatient`），不是 `result.fields.subKind`。用户改「记录类型」Select → 徽标同帧更新。
- 视觉更新：只允许 `transition-colors duration-fast`（150ms）；禁止缩放/弹跳/闪烁。
- 无障碍：第 2 行容器加 `aria-live="polite"`，切换后屏幕阅读器播报「将归档至：处方」。徽标不加 `role="status"`（避免与容器重复播报）。
- 底部主按钮文案由「确认写入」改为 **「确认归档」**，与徽标呼应；`loading` 时「归档中…」。次按钮保持「取消」ghost。
- 写入成功 toast 文案：`已归档至{目标}`（如 `已归档至处方`），替换现有「已写入档案 / 病历记录已保存」，让用户闭环确认去向。

---

## 4. `/capture` 手机端：超时兜底

### 4.1 状态机（修复"发送中"卡死）

```
idle(相机就绪) → sending → sent(收到桌面 ack) 
                    ↘ timeout（8s 未连上 / 15s 未收 ack）
                    ↘ error（明确失败）
```

**UX 契约（前端必须实现，否则本节 UI 无意义）**：
1. 只有收到桌面回发的 ack 才进入 `sent`。现状"`conn.on('open')` 即置成功"是**误报**——桌面可能根本没收到图。
2. `peer.connect` 后 **8 秒**未 `open` → `timeout`。
3. `conn.send` 后 **15 秒**未收 ack → `timeout`。
4. 任一 pending 态都要有**可见倒计时或最长时限说明**，禁止只转圈。

### 4.2 各态 UI

| 状态 | 主按钮 | 提示 |
|---|---|---|
| idle | `primary block` `<Icon name="camera" size={18} />` `拍照并发送` | 顶部说明见 §4.4 |
| sending | `primary block loading` 文案 `发送中…（最长 15 秒）` | `Notice tone="info" icon="clock"`：`正在连接电脑，请保持本页打开。` + `aria-live="polite"` |
| sent | `secondary block` `<Icon name="refresh" size={18} />` `再拍一张` | `Notice tone="success" icon="checkCircle"`：`电脑已收到，请在电脑上核对识别结果。` |
| timeout | 见下 | 见下 |
| error | `secondary block` `重试发送` | `Notice tone="danger" icon="alertTriangle"` + §6.3 文案 |

### 4.3 timeout 兜底区（本次核心新增）

结构（`flex flex-col gap-space-3`，替换主按钮区域）：

```
Notice tone="warn" icon="alertTriangle"
  连接超时，手机与电脑可能不在同一网络。请改用电脑端「拍照上传」直接选图。

grid grid-cols-2 gap-space-2
  Button variant="secondary" size="default"  <Icon name="refresh" size={18} />  重试发送
  Button variant="ghost" size="default" asChild → <a href="/">  <Icon name="home" size={18} />  返回首页

排障清单（rounded-sm border border-border bg-surface-warm p-space-3 text-xs text-muted）
  标题（text-fg，font-medium）：仍然失败可以这样处理
  ol（list-decimal pl-space-4 空间 gap-space-1）：
    1. 让手机连上电脑所在的同一个 Wi-Fi，然后重试。
    2. 关闭手机或电脑上的 VPN / 代理后重试。
    3. 直接在电脑上点「拍照上传」，用电脑摄像头或选择已有照片。
```

- 「返回首页」用 `<a href="/">`（本页在 Router 之外的独立路由，`useNavigate` 可能不可用；`asChild` 包原生锚点最稳），文字必须是「返回首页」。
- 两个按钮均 44px 高、`gap-space-2`（≥8px 间距）。
- timeout 区出现时，预览区**保留**冻结帧或实时画面（不清空），让用户知道照片还在、可重试。
- `Notice` 容器 `role="alert"`。

### 4.4 页面级调整

- 顶部副标题从「照片仅在设备间点对点传回桌面」改为：`备用通道：需与电脑同一网络。若长时间无响应，请在电脑上使用「拍照上传」。`（`text-xs text-muted`）
- 底部操作区 `sticky bottom-0` + `pb-[env(safe-area-inset-bottom)]` + `bg-bg/95 backdrop-blur-none`（不加毛玻璃，避免装饰性模糊）；单手可达。
- 缺 `session` 参数时：`EmptyState icon="scan" title="链接不完整" description="请重新从电脑扫码进入，或直接在电脑上使用「拍照上传」。"` + action = 「返回首页」ghost。

---

## 5. 三处的状态覆盖矩阵

| 场景 | Loading | Empty | Error | Populated | Edge |
|---|---|---|---|---|---|
| 首页入口 | 无（同步） | `!memberId` → disabled（tooltip「请先选择成员」） | 无 | 可点 | 长成员名不影响按钮 |
| CaptureDialog 本机上传 | initializing（Skeleton）/ analyzing（遮罩+文案） | denied（EmptyState + 选文件兜底） | 6 类错误文案（§6.2） | ready 实时预览 / done 冻结帧 | 超大图（>10MB）→ 提示压缩；非图片类型 → 提示；20s 超时 → error |
| 结果卡归档徽标 | 无（result 已就绪才渲染） | 无（必有目标，最差回落「病例」） | 低置信 → warn 徽标 | accent 徽标 + 置信度 | subKind 非法值回落 `outpatient` 并显示「请确认类型」 |
| /capture | sending（按钮 loading + 时限文案） | 缺 session → EmptyState | error / timeout 双分支 | sent 成功态 | 拍照后立即断网 → 15s 后 timeout，不卡死 |

图片预处理（影响错误文案，前端须实现）：类型 `image/*`；>10MB 拒绝并提示；长边超 1600px 自动降采样、JPEG 质量 0.85 后再送识别（控制 payload、避免函数超时）。

---

## 6. 文案表（zh-CN，逐字采用）

### 6.1 界面文案

| 位置 | 文案 |
|---|---|
| 首页按钮 | 拍照上传 |
| 弹窗标题 | 拍照上传 |
| 弹窗描述 | 用摄像头拍下病历、处方或检验单，识别后核对字段即可归档。 |
| 标签页 | 本机上传 / 手机扫码 |
| 扫码降级提示 | 备用通道：需手机与电脑在同一网络。跨网易失败，优先用本机上传。 |
| 取景提示 | 把单据放进框内，文字朝上、避免反光 |
| 主按钮 | 拍摄 |
| 次按钮 | 选择图片文件 |
| 切换摄像头（aria-label） | 切换摄像头 |
| 隐私说明 | 原图在本机加密留存；识别时仅上传一次用于提取字段，服务端不保存图片。 |
| 启动中 | 正在启动摄像头… |
| 识别中 | 正在识别…／通常 3–8 秒 |
| 识别完成 | 识别完成，请核对字段。 |
| 结果卡归档徽标 | 将归档至：病例／处方／检查报告／用药计划／健康指标 |
| 结果卡低置信 | 请确认类型 |
| 结果卡主按钮 | 确认归档 ／ 归档中… |
| 归档成功 toast | 已归档至处方（按目标替换） |

### 6.2 CaptureDialog 错误文案（错误因 → 用户文案，一一对应）

| 错误因 | 文案 | 主要恢复动作 |
|---|---|---|
| 权限被拒（NotAllowedError） | 浏览器未授予摄像头权限。在地址栏左侧的站点设置里允许后重试，或直接选择已有照片。 | 选择图片文件 |
| 无摄像头（NotFoundError） | 此设备没有可用摄像头。可以直接选择已有照片。 | 选择图片文件 |
| 设备被占用（NotReadableError） | 摄像头被其它程序占用，请关闭视频会议等程序后重试。 | 重试识别 |
| 抓帧失败 / 画面未就绪 | 画面还没准备好，请稍候再按拍摄。 | 拍摄 |
| 文件类型不符 | 只支持图片文件（JPG / PNG / HEIC）。 | 选择其他图片 |
| 文件过大（>10MB） | 图片超过 10MB，请换一张或用摄像头直接拍。 | 选择其他图片 |
| 识别服务返回非 2xx | 识别服务暂时不可用（错误码 {status}）。可稍后重试，或先手动「记一笔」。 | 重试识别 |
| 识别结果格式异常 | 这张图没能提取出有效信息，换个角度或光线再拍一张。 | 重试识别 |
| 识别超时（>20s） | 识别超时。可以重试，或先手动「记一笔」。 | 重试识别 |
| 无网络 | 当前没有网络连接，识别需要联网。原图已在本机保留，联网后可重试。 | 重试识别 |

文案规则：**一句说清发生了什么 + 一句说清怎么办**；禁止暴露 `Error.message` 原文、堆栈、`peerjs` 等技术词。

### 6.3 /capture 文案

| 状态 | 文案 |
|---|---|
| 副标题 | 备用通道：需与电脑同一网络。若长时间无响应，请在电脑上使用「拍照上传」。 |
| sending | 发送中…（最长 15 秒）／ 正在连接电脑，请保持本页打开。 |
| sent | 电脑已收到，请在电脑上核对识别结果。 |
| timeout | 连接超时，手机与电脑可能不在同一网络。请改用电脑端「拍照上传」直接选图。 |
| timeout 按钮 | 重试发送 ／ 返回首页 |
| 排障清单标题 | 仍然失败可以这样处理 |
| 缺 session | 链接不完整／请重新从电脑扫码进入，或直接在电脑上使用「拍照上传」。 |

---

## 7. 动效与无障碍

| 项 | 规范 |
|---|---|
| 时长 | 状态确认/颜色变化 `duration-fast`（150ms）；遮罩与透明度进出 `duration-base`（200ms）；快门白闪 120ms。上限 300ms。 |
| 缓动 | 一律 `ease-standard`，禁止弹跳类缓动。 |
| 允许的动效 | 透明度过渡、`animate-pulse`（Skeleton / scan 图标）、Radix 弹窗默认进出。 |
| 禁止 | 位移+缩放叠加、旋转装饰、进度条假进度、扫描线上下扫动、发光边框。 |
| reduced-motion | `prefers-reduced-motion: reduce` 时：不播快门白闪、不播 `animate-pulse`（换静态图标 + 文案）、弹窗直接显隐。 |
| 焦点可见 | 所有可交互元素保留 `focus-visible` 焦点环（Button 已内建），禁止 `outline: none` 无替代。 |
| aria-live | `analyzing` 遮罩、`done` 成功、归档徽标行、/capture 的 sending/timeout 均需 `aria-live="polite"`；error 用 `role="alert"`。 |
| 触摸目标 | 弹窗与 /capture 内所有按钮 ≥44×44px，相邻间距 ≥8px（`gap-space-2`）。 |
| 对比度 | 遮罩上文字用 `text-white`/`text-white/70` 于 `bg-scrim`（0.45/0.62 不透明度）之上，正文 ≥4.5:1；取景提示 `text-white/80` 仅作辅助文案（非关键信息，允许 3:1）。 |
| 颜色非唯一通道 | 归档徽标、状态提示一律「图标 + 文字」，不靠颜色单独传达。 |

---

## 8. 图标清单（Lucide）

**复用现有 `ICONS` 映射**：`camera` `upload` `scan` `refresh` `x` `checkCircle` `alertTriangle` `spinner` `smartphone` `shieldCheck` `clock` `home` `fileText` `clipboardList` `testTube` `pill` `activity` `paperclip` `chevronLeft`。

**需新增到 `src/components/ui/icon.tsx` 的 `ICONS`**（lucide 组件名 → key）：

| key | lucide 组件 | 用途 | 备注 |
|---|---|---|---|
| `image` | `Image as ImageIcon` | 「选择图片文件」按钮 | **必须 alias**，避免与全局 `Image` 冲突 |
| `cameraOff` | `CameraOff` | 摄像头不可用空态 | |
| `switchCamera` | `SwitchCamera` | 前后摄像头切换 | 多摄像头时才渲染 |

不新增其它图标；「返回首页」用既有 `home`，「识别中」用既有 `scan`。全项目图标源仍唯一为 lucide-react。

---

## 9. 验收清单（总监逐条勾）

设计一致性
- [ ] 首页按钮顺序为「记指标 / 拍照上传 / 记一笔」，仅「记一笔」为 primary。
- [ ] 首页按钮文案为「拍照上传」，图标 `camera`，`!memberId` 时禁用。
- [ ] RecordDetailPage 入口同名「拍照上传」，复用同一弹窗，默认「本机上传」。
- [ ] CaptureDialog 默认标签页为「本机上传」，「手机扫码」带跨网降级提示。
- [ ] 结果卡 header 第 2 行含 accent 归档徽标 + 等宽置信度徽标；主按钮为「确认归档」。
- [ ] 归档徽标随「记录类型」Select 同帧变化，五种目标文案与 §3.3 表一致。
- [ ] 归档成功 toast 为「已归档至{目标}」。

状态与健壮性
- [ ] 本机上传 5 态（idle/capturing/analyzing/done/error）全部可见，且 idle 含 initializing / ready / denied 三子态。
- [ ] `analyzing` 有「取消」出口；超过 20s 自动转 error，无无限 spinner。
- [ ] 权限被拒时给出「选择图片文件」兜底路径，功能不中断。
- [ ] `done` 后 300ms 关闭弹窗并打开结果卡，不出现双层弹窗。
- [ ] 切标签页 / Esc / 卸载三处都停摄像头轨道并销毁 peer（摄像头指示灯熄灭）。
- [ ] /capture 只在收到桌面 ack 后显示成功；8s / 15s 双超时生效。
- [ ] /capture timeout 区含 warn 提示 + 「重试发送」/「返回首页」+ 3 条排障清单。

Token 与红线
- [ ] 无 emoji（正则 `[\x{1F300}-\x{1F9FF}\x{2600}-\x{26FF}\x{2700}-\x{27BF}]` 扫描新增代码 0 命中）。
- [ ] 无硬编码 hex；颜色仅用语义类（`bg-black/80` `text-white*` 限于视频容器与遮罩之上）。
- [ ] 间距仅用 `space-1..12`；圆角仅 `rounded-sm/md/lg/pill`。
- [ ] 动效 ≤300ms、`ease-standard`、支持 `prefers-reduced-motion`。
- [ ] 所有按钮 ≥44px；焦点环未被移除；错误态 `role="alert"`、pending 态 `aria-live`。

## 10. 明确不做（防范围膨胀）

- 不做多张连拍/批量识别（v1 一次一张）。
- 不做图片裁剪/透视矫正/滤镜（只做降采样）。
- 不做识别结果的字段级高亮回链（点字段跳原图坐标）。
- 不做假进度条与百分比。
- 不改动 P2P 通道的底层实现，只加超时兜底与文案降级。

---

## 11. 实现前须先解决的阻塞项（给前端）

1. **`captureStore.analyzeDirect` 只有接口声明、没有实现**（`src/store/capture.store.ts` 的 `create()` 对象里只有 `start/stop/consume`）。按现状调用会抛 `is not a function`，本机上传第一步就崩。必须补实现：dataURL → （建议 `addAttachment` 留原图）→ `analyzeImage` → `set({ status:'done', result })`，失败 `set({ status:'error', error })`。
2. **识别请求需可中止**（`AbortController`），否则 `analyzing` 的「取消」按钮与 20s 超时无法真正生效。
3. **/capture 需要桌面回发 ack**（`conn.send({ type:'ack' })`），这是"发送中卡死"的正解；仅靠前端计时只能显示超时，不能确认成功。
4. **本机上传是否落 `addAttachment`** 需总监拍板（见 §2.3 advisory），文案随之二选一。
