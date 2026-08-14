/**
 * Vault Store 接线验证（真实 useVaultStore + 真实 domain/vault.ts）。
 * 重点验证：五态切换、错口令累计、满 5 次置 lockUntil(30s)、clearLockout 恢复。
 */
import { registerAdapters } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/index.ts';
import { WebCryptoProvider } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/adapters/web/crypto.web.ts';
import { useVaultStore } from 'C:/Users/imyan/WorkBuddy/个人病例与健康管理系统/src/store/vault.store.ts';

class MemStorage {
  private map = new Map<string, any>();
  async put(t: string, r: any) { this.map.set(`${t}:${r.id}`, r); }
  async get<T = any>(t: string, id: string) { return this.map.get(`${t}:${id}`) as T | undefined; }
  async query() { return []; }
  async remove(t: string, id: string) { this.map.delete(`${t}:${id}`); }
  subscribe() { return () => {}; }
  async writeFile() {}
  async readFile() { return new Uint8Array(); }
  async deleteFile() {}
  async transaction<T>(fn: (tx: any) => Promise<T>) { return fn(this); }
}

registerAdapters({ crypto: new WebCryptoProvider(), storage: new MemStorage() as any });

const results: { step: string; ok: boolean; detail: string }[] = [];
const rec = (step: string, ok: boolean, detail: string) => {
  results.push({ step, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${step} — ${detail}`);
};

async function main() {
  const s = () => useVaultStore.getState();
  const PASS = 'store-test-pass';
  const WRONG = 'bad';

  // 1. 首次 init → setup
  await s().init();
  rec('1.init 无库→setup 态', s().status === 'setup', `status=${s().status}`);

  // 2. setup → unlocked + 12 词短语（一次性短语在 setup 时捕获）
  await s().setup(PASS);
  const setupPhrase = s().recoveryPhrase!;
  rec('2.setup→unlocked', s().status === 'unlocked' && (setupPhrase?.length === 12),
    `status=${s().status}, phrase=${setupPhrase?.length}词`);

  // 3. lock → locked
  await s().lock();
  rec('3.lock→locked', s().status === 'locked' && s().failedAttempts === 0,
    `status=${s().status}, failedAttempts=${s().failedAttempts}`);

  // 4. 错口令 5 次 → 累计 + 第5次置 lockUntil
  for (let i = 1; i <= 5; i++) {
    await s().unlock(WRONG);
  }
  rec('4.错口令累计到 5', s().failedAttempts === 5, `failedAttempts=${s().failedAttempts}`);
  const locked = s().lockUntil !== null && s().lockUntil! > Date.now();
  rec('4b.满 5 次置 lockUntil(30s 窗口)', locked,
    `lockUntil=${s().lockUntil ? new Date(s().lockUntil!).toISOString() : 'null'}`);
  rec('4c.错误态不解锁', s().status === 'error', `status=${s().status}`);

  // 5. clearLockout → 归零
  s().clearLockout();
  rec('5.clearLockout 归零', s().failedAttempts === 0 && s().lockUntil === null,
    `failedAttempts=${s().failedAttempts}, lockUntil=${s().lockUntil}`);

  // 6. 清空后可正常解锁
  await s().unlock(PASS);
  rec('6.清空后正确口令解锁', s().status === 'unlocked', `status=${s().status}`);

  // 7. 恢复短语解锁 → recoveryResetPending 置位（用 setup 时捕获的短语）
  await s().lock();
  await s().unlockByPhrase(setupPhrase);
  rec('7.恢复短语解锁→recoveryResetPending', s().status === 'unlocked' && s().recoveryResetPending === true,
    `status=${s().status}, recoveryResetPending=${s().recoveryResetPending}`);

  // 8. resetPassword 重设后 pending 清除
  await s().resetPassword('brand-new-pass');
  rec('8.resetPassword 清 pending', s().recoveryResetPending === false && s().status === 'unlocked',
    `recoveryResetPending=${s().recoveryResetPending}, status=${s().status}`);

  const failed = results.filter((r) => !r.ok);
  console.log('\n========== Store 接线汇总 ==========');
  console.log(`步骤: ${results.length}, 通过: ${results.length - failed.length}, 失败: ${failed.length}`);
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch((e) => { console.error('异常:', e); process.exit(2); });
