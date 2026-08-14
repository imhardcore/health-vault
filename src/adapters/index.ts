/**
 * Adapter 依赖注入容器（PLATFORM-ADAPTER-SPEC §1「依赖方向严格单向」）。
 *
 * 启动期由各端调用 registerAdapters()：
 *   Web  -> src/adapters/web/index.ts  registerWebAdapters()
 *   Mini -> 阶段 2 新增 registerMiniAdapters()（Taro + 云开发）
 * domain / store / UI 一律经 getStorage()/getCrypto()/... 取实现，禁止直接 import 平台库。
 */
import type { IChart, ICryptoProvider, IPlatform, IRouter, IStorageAdapter } from './types';

export interface AdapterRegistry {
  storage: IStorageAdapter;
  crypto: ICryptoProvider;
  router: IRouter;
  chart: IChart;
  platform: IPlatform;
}

const registry: Partial<AdapterRegistry> = {};

/** 注册（可分批调用，后注册覆盖先注册）。 */
export function registerAdapters(next: Partial<AdapterRegistry>): void {
  Object.assign(registry, next);
}

/** 仅供测试/热重载使用：清空注册表。 */
export function resetAdapters(): void {
  for (const key of Object.keys(registry) as (keyof AdapterRegistry)[]) {
    delete registry[key];
  }
}

function require$<K extends keyof AdapterRegistry>(key: K): AdapterRegistry[K] {
  const value = registry[key];
  if (!value) {
    throw new Error(
      `Adapter "${key}" 未注册：请在应用启动期调用 registerAdapters()（Web 端见 src/adapters/web/index.ts）。`,
    );
  }
  return value as AdapterRegistry[K];
}

export const getStorage = (): IStorageAdapter => require$('storage');
export const getCrypto = (): ICryptoProvider => require$('crypto');
export const getRouter = (): IRouter => require$('router');
export const getChart = (): IChart => require$('chart');
export const getPlatform = (): IPlatform => require$('platform');

/** 只读探测：某个 adapter 是否已注册（UI 兜底渲染用，不抛错）。 */
export function hasAdapter(key: keyof AdapterRegistry): boolean {
  return Boolean(registry[key]);
}

export * from './types';
