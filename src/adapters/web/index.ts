/**
 * Web 端 adapter 注册入口（PLATFORM-ADAPTER-SPEC §4 阶段 0 产出物 ④）。
 * 在 src/main.tsx 首屏渲染前调用一次；Mini 端阶段 2 提供同名的 registerMiniAdapters()。
 */
import { registerAdapters } from '../index';
import { webChart } from './chart.web';
import { webCryptoProvider } from './crypto.web';
import { webPlatform } from './platform.web';
import { webRouterAdapter } from './router.web';
import { webStorageAdapter } from './storage.web';

let registered = false;

export function registerWebAdapters(): void {
  if (registered) return;
  registerAdapters({
    storage: webStorageAdapter,
    crypto: webCryptoProvider,
    router: webRouterAdapter,
    chart: webChart,
    platform: webPlatform,
  });
  registered = true;
}

export { webChart, webCryptoProvider, webPlatform, webRouterAdapter, webStorageAdapter };
export { RouterBridge } from './router-bridge';
