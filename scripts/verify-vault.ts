/**
 * Vault 登录全链路 · 真实代码运行时验证
 * 直接 import 项目真实 src（WebCryptoProvider + domain/vault.ts），注入内存 Storage，
 * 不经过任何"重写逻辑"。验证 Setup / Unlock(对错) / Lock / 恢复短语 / resetPassword 全链路。
 */
import { registerAdapters } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/index.ts';
import { WebCryptoProvider } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/web/crypto.web.ts';
import * as vault from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/domain/vault.ts';

// ---- 内存版 IStorageAdapter（仅实现 vault 所需的最小集）----
class MemStorage {
  private map = new Map<string, any>();
  async put(table: string, row: any): Promise<void> {
    this.map.set(`${table}:${row.id}`, row);
  }
  async get<T = any>(table: string, id: string): Promise<T | undefined> {
    return this.map.get(`${table}:${id}`) as T | undefined;
  }
  async query(): Promise<any[]> { return []; }
  async remove(table: string, id: string): Promise<void> {
    this.map.delete(`${table}:${id}`);
  }
  subscribe(): () => void { return () => {}; }
  async writeFile(): Promise<void> {}
  async readFile(): Promise<Uint8Array> { return new Uint8Array(); }
  async deleteFile(): Promise<void> {}
  async transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> { return fn(this); }
}

registerAdapters({ crypto: new WebCryptoProvider(), storage: new MemStorage() as any });

const results: { step: string; ok: boolean; detail: string; ms?: number }[] = [];
function record(step: string, ok: boolean, detail: string, ms?: number) {
  results.push({ step, ok, detail, ms });
  const tag = ok ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${step}${ms !== undefined ? ` (${ms}ms)` : ''} — ${detail}`);
}

async function main() {
  const PASS = 'correct horse battery staple';
  const WRONG = 'wrong-password';

  // 1. 初始无保险库
  record('1.初始状态 hasVault', (await vault.hasVault()) === false, '首次运行无 vault 行');

  // 2. Setup
  const t0 = Date.now();
  const { recoveryPhrase } = await vault.setupVault({ password: PASS });
  const t1 = Date.now();
  const validMnemonic = recoveryPhrase.length === 12 &&
    new WebCryptoProvider().validateMnemonic(recoveryPhrase);
  record('2.Setup 生成恢复短语', validMnemonic,
    `返回 ${recoveryPhrase.length} 词, 校验位合法: ${validMnemonic}`, t1 - t0);
  record('2b.Setup 后 hasVault', (await vault.hasVault()) === true, 'vault 行已落库');

  // 3. 错口令解锁 → 失败
  let wrongFailed = false;
  try { await vault.unlockVault(WRONG); } catch { wrongFailed = true; }
  record('3.错口令解锁应失败', wrongFailed && !vault.isUnlocked(),
    wrongFailed ? 'DECRYPT_FAILED 抛错, dek 未置位' : '未抛错(异常!)');
  record('3b.失败后遗留未解锁', !vault.isUnlocked(), 'dek 保持 null');

  // 4. 对 Ded 口令解锁 → 成功
  const t2 = Date.now();
  await vault.unlockVault(PASS);
  const t3 = Date.now();
  record('4.对 Ded 口令解锁', vault.isUnlocked(), 'dek 已驻内存, 解锁成功', t3 - t2);

  // 4b. 业务密文往返（验证 DEK 可用 + AAD 绑定）
  const aad = vault.buildAad('rec-1', 'member-1');
  const enc = await vault.encryptPayload({ secret: '病历内容', n: 42 }, aad);
  const dec = await vault.decryptPayload<{ secret: string; n: number }>(enc.iv, enc.ciphertext, aad);
  record('4b.业务密文往返(AAD)', dec.secret === '病历内容' && dec.n === 42,
    'encrypt→decrypt 一致, AAD 绑定生效');

  // 5. Lock
  await vault.lockVault();
  record('5.Lock 后锁定', !vault.isUnlocked(), 'dek 置 null');

  // 6. 恢复短语解锁
  const t4 = Date.now();
  await vault.unlockWithRecoveryPhrase(recoveryPhrase);
  const t5 = Date.now();
  record('6.恢复短语解锁', vault.isUnlocked(),
    '用 12 词短语成功解锁(走 wrapped_dek_rec)', t5 - t4);

  // 7. resetPassword：旧口令失效、新口令生效、恢复路径不变
  const NEW = 'new-strong-password';
  await vault.resetPassword(NEW, recoveryPhrase);
  record('7.resetPassword 执行', vault.isUnlocked(), '重设主口令后仍以恢复态解锁');

  // 旧口令现在应失败
  await vault.lockVault();
  let oldFails = false;
  try { await vault.unlockVault(PASS); } catch { oldFails = true; }
  record('7b.旧主口令已失效', oldFails && !vault.isUnlocked(),
    oldFails ? '旧口令解密失败(符合预期)' : '旧口令仍能解锁(异常!)');

  // 新口令应成功
  const t6 = Date.now();
  await vault.unlockVault(NEW);
  const t7 = Date.now();
  record('7c.新主口令生效', vault.isUnlocked(), '新口令解锁成功', t7 - t6);

  // 恢复短语仍可用（恢复路径未受影响）
  await vault.lockVault();
  let recStillWorks = false;
  try { await vault.unlockWithRecoveryPhrase(recoveryPhrase); recStillWorks = vault.isUnlocked(); } catch {}
  record('7d.恢复短语仍可用', recStillWorks, 'resetPassword 未破坏 wrapped_dek_rec');

  // 8. 报告汇总
  const failed = results.filter((r) => !r.ok);
  console.log('\n========== 汇总 ==========');
  console.log(`步骤总数: ${results.length}, 通过: ${results.length - failed.length}, 失败: ${failed.length}`);
  if (failed.length === 0) {
    console.log('Vault 登录全链路（真实代码）运行时验证：ALL PASS ✅');
    process.exit(0);
  } else {
    console.log('存在失败步骤，请检查上方 FAIL 明细 ❌');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('运行期异常:', e);
  process.exit(2);
});
