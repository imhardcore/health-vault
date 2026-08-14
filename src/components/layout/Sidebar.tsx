/**
 * Sidebar（桌面 ≥1024px）：主导航 + 保险库状态。
 * 跳转经 IRouter adapter（useNavigate），不 import react-router-dom；
 * aria-current="page" 手动维护（NavLink 不可用时的等价语义）。
 */
import { useCurrentRoute, useNavigate } from '../../data/useRoute';
import { cn } from '../../lib/cn';
import { useVaultStore } from '../../store/vault.store';
import { Button, Icon } from '../ui';
import { NAV_ITEMS } from './nav-items';

export function Sidebar() {
  const route = useCurrentRoute();
  const navigate = useNavigate();
  const status = useVaultStore((s) => s.status);
  const lock = useVaultStore((s) => s.lock);

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface lg:flex">
      <div className="flex h-topbar-h items-center gap-space-2 border-b border-border px-space-4">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-sm bg-accent text-accent-on">
          <Icon name="shieldCheck" size={18} />
        </span>
        <span className="text-sm font-medium tracking-tight">健康档案</span>
      </div>

      <nav aria-label="主导航" className="flex-1 overflow-y-auto p-space-3">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = route.name === item.name;
            return (
              <li key={item.name}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(item.name)}
                  className={cn(
                    'flex h-11 w-full items-center gap-space-3 rounded-sm px-space-3 text-sm',
                    'transition-colors duration-fast ease-standard',
                    active
                      ? 'bg-accent-soft text-accent-active dark:text-accent'
                      : 'text-fg-2 hover:bg-surface-warm hover:text-fg',
                  )}
                >
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-border p-space-3">
        <Button
          variant="ghost"
          size="sm"
          block
          onClick={() => void lock()}
          disabled={status !== 'unlocked'}
          className="justify-start"
        >
          <Icon name="lock" size={16} />
          锁定保险库
        </Button>
        <p className="mt-space-2 px-space-3 text-xs text-meta">数据仅存本机 · 端到端加密</p>
      </div>
    </aside>
  );
}
