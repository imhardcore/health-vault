/**
 * Topbar（原型 .topbar，FRONTEND-SPEC §4.3）。
 * 结构：TopbarContext（盾牌 + 日期 + 同步状态，独立按钮） | GlobalSearch | MemberMenu | 动作区。
 * 搜索态隐藏 context 用 data-search 属性 + CSS，不操作 DOM 树。
 */
import { useState } from 'react';
import { cn } from '../../lib/cn';
import { formatFullDate, relativeTimeLabel } from '../../lib/format';
import { useUiStore } from '../../store/ui.store';
import { useVaultStore } from '../../store/vault.store';
import { Button, Icon, Tooltip, TooltipContent, TooltipTrigger } from '../ui';
import { GlobalSearch } from './GlobalSearch';
import { MemberMenu } from './MemberMenu';

function TopbarContext({ lastSyncAt }: { lastSyncAt: number | null }) {
  const status = useVaultStore((s) => s.status);
  const locked = status !== 'unlocked';

  return (
    <button
      type="button"
      aria-label="当前成员档案上下文"
      className={cn(
        'hidden h-9 items-center gap-space-2 rounded-pill border border-border bg-surface px-space-3',
        'text-xs text-muted transition-colors duration-fast ease-standard hover:bg-surface-warm md:inline-flex',
      )}
    >
      <Icon name="shieldCheck" size={15} className={locked ? 'text-meta' : 'text-accent'} />
      <span className="text-fg-2">{formatFullDate(Date.now())}</span>
      <span
        aria-hidden
        className={cn('h-1.5 w-1.5 rounded-pill', locked ? 'bg-meta' : 'bg-success')}
      />
      <span className="num">{lastSyncAt ? relativeTimeLabel(lastSyncAt) : '本机存储'}</span>
    </button>
  );
}

export function Topbar() {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const status = useVaultStore((s) => s.status);
  const lock = useVaultStore((s) => s.lock);
  const [lastSyncAt] = useState<number | null>(null);

  return (
    <header
      data-search="off"
      className={cn(
        'sticky top-0 z-20 flex h-topbar-h items-center gap-space-3',
        'border-b border-border bg-surface/95 px-space-4 backdrop-blur',
      )}
    >
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-accent text-accent-on lg:hidden">
        <Icon name="shieldCheck" size={18} />
      </span>

      <TopbarContext lastSyncAt={lastSyncAt} />
      <GlobalSearch />

      <div className="flex shrink-0 items-center gap-space-2">
        <MemberMenu />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'}
              onClick={toggleTheme}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>切换主题</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="立即锁定保险库"
              disabled={status !== 'unlocked'}
              onClick={() => void lock()}
            >
              <Icon name="lock" size={18} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>锁定</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
