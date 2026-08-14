/**
 * TabBar（移动端 <1024px 底部导航）。触摸目标 ≥44px，安全区自适应。
 * aria-current="page" 标记当前项（原型 .tab :314）。
 */
import { useCurrentRoute, useNavigate } from '../../data/useRoute';
import { cn } from '../../lib/cn';
import { Icon } from '../ui';
import { NAV_ITEMS } from './nav-items';

export function TabBar() {
  const route = useCurrentRoute();
  const navigate = useNavigate();
  const items = NAV_ITEMS.filter((item) => item.tab);

  return (
    <nav
      aria-label="底部导航"
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 flex h-tabbar-h items-stretch',
        'border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden',
      )}
    >
      {items.map((item) => {
        const active = route.name === item.name;
        return (
          <button
            key={item.name}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => navigate(item.name)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center justify-center gap-1',
              'text-xs transition-colors duration-fast ease-standard',
              active ? 'text-accent' : 'text-muted',
            )}
          >
            <Icon name={item.icon} size={20} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
