/**
 * UCard（原型 .ucard，FRONTEND-SPEC §2.4）——首页等高网格的单元卡。
 * 结构：头部（图标 + 标题 + 计数徽标 + 右侧动作） / 主体（滚动区） / 底部（查看全部）。
 */
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Badge, Icon, type IconName } from '../ui';

export interface UCardProps {
  title: string;
  icon: IconName;
  /** 头部右上角计数（如「3 项」）。 */
  count?: number;
  /** 头部右侧动作区（图标按钮等）。 */
  action?: ReactNode;
  /** 底部区域（通常是「查看全部」链接按钮）。 */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function UCard({ title, icon, count, action, footer, children, className }: UCardProps) {
  return (
    <section
      className={cn(
        'flex min-h-0 flex-col rounded-md border border-border bg-surface',
        'transition-colors duration-fast ease-standard',
        className,
      )}
    >
      <header className="flex items-center gap-space-2 border-b border-border-soft px-space-4 py-space-3">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-accent-soft text-accent-active dark:text-accent">
          <Icon name={icon} size={16} />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{title}</h2>
        {typeof count === 'number' && count > 0 ? (
          <Badge variant="count">{count}</Badge>
        ) : null}
        {action}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-space-4 py-space-3">{children}</div>

      {footer ? (
        <footer className="border-t border-border-soft px-space-2 py-space-2">{footer}</footer>
      ) : null}
    </section>
  );
}
