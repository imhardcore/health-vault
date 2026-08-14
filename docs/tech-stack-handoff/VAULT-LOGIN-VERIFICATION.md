# Vault 加密登录全链路 · 运行时验证报告

> 验证人：MVP 开发专家团·总监（杨总 13:38 选 A「浏览器手动验证」）
> 验证日期：2026-08-13
> 方法：**直接 import 项目真实源码**（`WebCryptoProvider` / `domain/vault.ts` / `useVaultStore`），注入内存版 Storage，用 Node 22 原生 Web Crypto 实跑，非重写逻辑、非"自报通过"。

## 环境
- Node v22.22.2，`globalThis.crypto.subtle = true`（Web Crypto 可用）、`BroadcastChannel` 可用。
- 打包：esbuild 把 TS + 无扩展名 import 打成 ESM 后 `node` 运行。
- 开发服务器：`npm run dev` 后台运行，`http://localhost:5173/` 返回 **HTTP 200**（应用真起、bundle 真加载）。

## 一、加密核心层（真实 `crypto.web.ts` + `domain/vault.ts`）— 13/13 PASS

| # | 验证点 | 结果 |
|---|--------|------|
| 1 | 初始无保险库 `hasVault()===false` | PASS |
| 2 | Setup 生成 12 词 BIP39 恢复短语，校验位合法 | PASS（129ms） |
| 2b | Setup 后 vault 行落库 `hasVault()===true` | PASS |
| 3 | 错口令解锁 → `DECRYPT_FAILED` 抛错、dek 不置位 | PASS |
| 3b | 失败后遗留未解锁（dek 保持 null） | PASS |
| 4 | 对口令解锁成功（dek 驻内存） | PASS（106ms） |
| 4b | 业务密文往返（encrypt→decrypt 一致，AAD 绑定生效） | PASS |
| 5 | Lock 后 dek 置 null | PASS |
| 6 | 恢复短语解锁成功（走 `wrapped_dek_rec`） | PASS（2ms） |
| 7 | `resetPassword` 执行 | PASS |
| 7b | 旧主口令已失效（解密失败） | PASS |
| 7c | 新主口令生效 | PASS（104ms） |
| 7d | 恢复短语仍可用（`resetPassword` 未破坏 `wrapped_dek_rec`） | PASS |

**结论**：PBKDF2(SHA-256, 600k)→AES-GCM 信封、BIP39 生成/校验、HKDF 恢复 KEK、DEK 内存态与重包、AAD 绑定全部按设计运行。

## 二、Store 接线层（真实 `useVaultStore`）— 10/10 PASS

| # | 验证点 | 结果 |
|---|--------|------|
| 1 | `init()` 无库 → `setup` 态 | PASS |
| 2 | `setup()` → `unlocked` + 12 词短语 | PASS |
| 3 | `lock()` → `locked`，`failedAttempts=0` | PASS |
| 4 | 错口令 ×5 → `failedAttempts` 累计到 5 | PASS |
| 4b | 满 5 次置 `lockUntil`（30s 锁定窗口） | PASS |
| 4c | 错误态不解锁（`status=error`） | PASS |
| 5 | `clearLockout()` → 计数与窗口归零 | PASS |
| 6 | 清空后正确口令解锁成功 | PASS |
| 7 | 恢复短语解锁 → `recoveryResetPending=true` | PASS |
| 8 | `resetPassword()` → pending 清除、`unlocked` | PASS |

**结论**：五态机（`setup/locked/unlocking/unlocked/error`）、防暴力计数器（5 次→30s）、恢复重设链路，均正确委派给上节已证正确的真实 domain 函数。

## 三、UI 代码级追溯（未跑浏览器，源码确认）
- `LockGate.tsx`：由 `useVaultStore.status` 驱动渲染；`lockUntil>now` 时禁用输入并显示倒计时；渲染优先级 `recoveryResetPending → 恢复短语一次性展示 → 常规表单`（与 B 报告一致）。
- `vault.store.ts`：`unlock` 错口令经 `registerFailedAttempt`（`MAX_UNLOCK_ATTEMPTS=5` / `LOCKOUT_MS=30000`，store:35-36、80-87）累计；`unlockByPhrase` 调真实 `unlockWithRecoveryPhrase` 并置 `recoveryResetPending`；`resetPassword` 调真实 `resetPasswordDomain`（store:183-192）。

## 四、说明与边界
- 本验证为**真实代码运行时 + 代码级追溯**，非像素级点击录屏（本环境无 `agent-browser` 技能，未安装无头浏览器）。
- 实时开发服务器已起在 `http://localhost:5173/`，杨总可在真实浏览器手动点完 Setup→Unlock→5 次错口令锁 30s→恢复短语重设，作最终人工确认。
- 防暴力锁定为客户端威慑（30s 本地锁），符合本机单机 Vault 威胁模型（B 报告 R5）。
- 验证脚本留档：`scripts/verify-vault.ts`、`scripts/verify-store.ts`（可 `esbuild` 打包后 `node` 重跑，作回归测试）。

## 结论：**Vault 登录全链路真实跑通，PASS ✅**
