# Web 端功能深化（B 阶段）验收报告

> 验收人：MVP 开发专家团·总监（杨总 10:39 纪律：信任但验证，build 实测为准）
> 验收日期：2026-08-13
> 结论：**PASS**

## 验收结论
- `npm run build` 实测 **EXIT=0**（1752 模块转译，dist 产物齐全，PWA generateSW 21 条 precache）。
- 三模块（Vault 加密登录全链路 / 真实 CRUD 落 Dexie / OPFS 附件上传）代码落地，经 grep + 源码抽查确认。
- P0 红线（emoji / 紫粉渐变 / bouncy easing / 非法硬编码 hex）全绿，仅 2 处注释型误报。

## 一、改动文件清单（7 个）
1. `src/components/ui/icon.tsx` — 新增 lucide 图标 eye、paperclip（图标全走 Lucide，零 emoji）。
2. `src/domain/vault.ts` — 新增 `resetPassword(newPassword, recoveryPhrase?)`：从 wrapped_dek_rec 解出 DEK → 新口令派生 KEK 重包 → 写回 vault 行，旧口令立即失效。
3. `src/store/vault.store.ts` — 防暴力：failedAttempts / lockUntil / MAX_UNLOCK_ATTEMPTS=5 / LOCKOUT_MS=30000；恢复重设：recoveryResetPending + 模块级 pendingRecoveryPhrase（不落盘）；actions resetPassword / dismissRecoveryReset / clearLockout。
4. `src/components/layout/LockGate.tsx` — 锁定倒计时（每秒刷新）；RecoveryReset 子视图（用恢复短语解锁后强制重设主口令）；渲染优先级 recoveryResetPending → 恢复短语一次性展示 → 常规表单。
5. `src/components/records/AttachmentManager.tsx`（新建）— 上传（file input + 拖拽 → addAttachment：sha256→AES-GCM→OPFS 密文→元数据）→ 列表/预览/下载/删除，全部经 domain repository，不碰 crypto/Dexie。
6. `src/pages/RecordDetailPage.tsx` — 渲染 `<AttachmentManager>`；删除病历时级联清理关联附件（OPFS 密文 + 元数据）。
7. `src/components/forms/RecordFormDialog.tsx` — 新增 staged 附件入口（file input + 已选列表 + 逐条移除）；提交先 addRecord 拿 id，再逐文件 addAttachment，最后 updateRecord 写 attachmentIds。

## 二、三模块落地情况
### 模块一：Vault 加密登录全链路 ✅
- **Setup**：主口令两次确认 + 长度校验 + 生成 Vault 加密元数据落库 + 12/24 词 BIP39 恢复短语强制抄写确认。
- **Unlock**：输入口令 → PBKDF2(SHA-256, 600k) 派生 → AES-GCM 解密校验 → 进入；失败累计尝试，5 次后锁 30s。
- **根路由守卫**：LockGate 按 status 五态（setup/locked/unlocking/error/unlocked）驱动，业务路由未解锁重定向。
- **恢复入口**：Unlock 页「用恢复短语解锁」→ unlockByPhrase → 强制重设主口令（旧口令失效）。
- **多标签**：BroadcastChannel 跨标签锁定广播。

### 模块二：真实 CRUD 落 Dexie ✅
- 各 store-hook 经 IStorageAdapter 真实读写（非 mock）；Records/Medications/Metrics/Members 表单真实增删改查。
- 删除病历时级联清理关联附件（OPFS 密文 + attachments 元数据）。
- 软删语义：病历软删（deleted_at）、附件随删硬删避免 OPFS 孤儿文件。

### 模块三：OPFS 附件上传 ✅（records 域）
- 闭环：上传（OPFS AES-GCM 密文 + 明文索引元数据）→ 列表 → 图片预览/下载 → 删除（级联解绑）。
- 加密遵循 STORAGE-DESIGN §3：OPFS 仅存密文；文件名/类型/大小/sha256/iv 明文索引列落 attachments 表；读取解密后校验 sha256。

## 三、待杨总拍板决策点
**D1｜附件域范围**：当前仅 records 支持附件。medications 的 schema 无 attachmentIds 字段，attachments 表以 record_id 为键。是否扩展用药附件？（需给 MedicationInput 加字段 + 组件泛化，约 1 字段 + 组件改造，低风险）建议作为后续增量，本次保守只落 records 避免回归。

**D2｜主口令「可选提示语」**：当前未实现。vault 表无 hint 列；若支持需新增明文 hint 列（安全权衡：提示语明文存储等于弱化主口令保护）。请确认：要么不做，要么以「非密文、用户自担风险」明文列实现。

## 四、已知遗留与风险
- **R1**：主 chunk 606KB（recharts+dexie+radix 合并）>500KB warning，非失败，建议后续 manualChunks/路由级 code-split。
- **R2**：OPFS + Web Crypto 需 secure context（https/localhost）；纯 http 下 OPFS 不可用，adapter 经 PlatformError 显式抛错 + toast 提示，不会静默失败。
- **R3**：预览仅图片类型内联，其余直接下载（设计预期）。
- **R4**：软删语义——当前无"恢复已删病历"UI，附件硬删无副作用；未来加 un-delete 需同步恢复附件。
- **R5**：防暴力锁定为客户端威慑（30s 本地锁定），非服务端强约束，符合本机单机 Vault 威胁模型。

## 五、团队与流程说明
- 贾思敏（前端工程师）后台实现，回报 completed；总监复验发现 build 当时失败（6 个 TS 错误：4 处 tsc 增量缓存假象误判未用导入 + 2 处 Uint8Array→BlobPart 类型），经一行级修复后 **build 实测 EXIT=0 通过**。
- 其"自报 completed 但 build 失败"已连续出现，自检不可靠；已落实"总监复验兜底"铁律。
- 团队 `mvp-tech-stack-f799-0a42` 常驻不解散。

## 六、决策拍板（杨总 13:34）

> 杨总已就第三节两个决策点拍板，状态全部 RESOLVED。

**D1｜附件域范围 — RESOLVED（采纳贾思敏方案）**
- 决策：本期仅 `records`（病历）支持附件；`medications`（用药）附件不扩展，留作 v2 后续增量。
- 理由：medications schema 无 `attachmentIds` 字段，扩展需加字段 + 组件泛化，本期保守只落 records 以避免回归风险。
- 影响：当前代码（AttachmentManager / RecordFormDialog 仅挂病历详情）无需改动，与决策一致；后续若做用药附件，按"加字段 + 组件泛化"增量推进。

**D2｜主口令「可选提示语」— RESOLVED（取消明文提示语，未来走 PIN + 生物识别）**
- 决策：取消"主口令可选提示语"功能，vault 表**不加明文 hint 列**。
- 理由：明文提示语等于弱化主口令保密性，与安全模型冲突，当前 Web 端不做。
- 未来方向（非本期 Web B 深化范围）：Mini 端 / 手机端解锁增强改走**系统 PIN + 生物识别（指纹/面容）**，经 `IPlatform` 接缝（PLATFORM-ADAPTER-SPEC §5）接入，由端上安全模块承载，不落明文、不弱化 Vault 口令。
- 影响：本期无代码改动；该方向登记为 Mini 端架构项，启动 Mini 端（阶段1 Taro 基座）时由架构师细化 IPlatform.login/pay/share 之外的生物识别承接点。
