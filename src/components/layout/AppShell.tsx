/**
 * AppShell（FRONTEND-SPEC §3.3）：顶栏 + 侧栏（桌面） + 底栏（移动） + 内容区。
 * 同时挂载三个全局件：LockGate（锁屏）、Toaster（提示）、自动锁定监听。
 *
 * 本文件不 import react-router-dom：页面内容由 App.tsx 以 children 注入，
 * 导航一律经 IRouter adapter，Mini 端复用同一套布局语义。
 */
import { useEffect, type ReactNode } from 'react';
import { registerAutoLock, useVaultStore } from '../../store/vault.store';
import { syncUiAttributes } from '../../store/ui.store';
import { Toaster, TooltipProvider } from '../ui';
import { LockGate } from './LockGate';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { Topbar } from './Topbar';

export function AppShell({ children }: { children: ReactNode }) {
  const init = useVaultStore((s) => s.init);
  const status = useVaultStore((s) => s.status);

  useEffect(() => {
    syncUiAttributes();
    void init();
  }, [init]);

  useEffect(() => registerAutoLock(), []);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-[100dvh] bg-bg text-fg">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main
            // 未解锁时用 inert 语义屏蔽背景交互（LockGate 已是 modal，这里再兜一层）
            aria-hidden={status !== 'unlocked' ? true : undefined}
            className="min-w-0 flex-1 px-space-4 pb-[calc(var(--tabbar-h)+16px)] pt-space-4 lg:pb-space-8 lg:pt-space-6"
          >
            <div className="mx-auto w-full max-w-container">{children}</div>
          </main>
        </div>

        <TabBar />
      </div>

      <LockGate />
      <Toaster />
    </TooltipProvider>
  );
}
