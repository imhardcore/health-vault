/**
 * 反馈类原语：Avatar / Notice / Skeleton / EmptyState / Separator
 * （FRONTEND-SPEC §2.8 派生原语 + §6.2 loading/error 状态处理）。
 */
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { Icon, type IconName } from './icon';

/* ---------------- Avatar：首字母占位，无图片源 ---------------- */

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const initial = name.trim().slice(0, 1) || '?';
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-pill',
        'bg-accent-soft font-medium text-accent-active dark:text-accent',
        size === 'sm' && 'h-7 w-7 text-xs',
        size === 'md' && 'h-9 w-9 text-sm',
        size === 'lg' && 'h-12 w-12 text-lg',
        className,
      )}
    >
      {initial}
    </span>
  );
}

/* ---------------- Notice：软提示条 ---------------- */

const NOTICE_STYLE = {
  info: { wrap: 'border-info/25 bg-info-soft text-info', icon: 'bell' as IconName },
  warn: { wrap: 'border-warn/25 bg-warn-soft text-warn', icon: 'alertTriangle' as IconName },
  success: { wrap: 'border-success/25 bg-success-soft text-success', icon: 'checkCircle' as IconName },
  danger: { wrap: 'border-danger/25 bg-danger-soft text-danger', icon: 'alertTriangle' as IconName },
} as const;

export function Notice({
  tone = 'info',
  icon,
  children,
  className,
  action,
}: {
  tone?: keyof typeof NOTICE_STYLE;
  icon?: IconName;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const conf = NOTICE_STYLE[tone];
  return (
    <div
      className={cn(
        'flex items-center gap-space-2 rounded-sm border px-space-3 py-space-2 text-xs',
        conf.wrap,
        className,
      )}
    >
      <Icon name={icon ?? conf.icon} size={14} className="shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

/* ---------------- Skeleton：加载骨架 ---------------- */

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn('animate-pulse rounded-sm bg-surface-warm', className)}
      {...props}
    />
  );
}

/** 列表骨架：n 行等高占位。 */
export function SkeletonList({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-space-2', className)} aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full" />
      ))}
    </div>
  );
}

/* ---------------- EmptyState：空态 / 错误态 ---------------- */

export function EmptyState({
  icon = 'clipboardList',
  title,
  description,
  action,
  tone = 'muted',
  className,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: 'muted' | 'danger';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-space-2 px-space-4 py-space-8 text-center',
        className,
      )}
    >
      <span
        className={cn(
          'inline-flex h-12 w-12 items-center justify-center rounded-pill',
          tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-surface-warm text-meta',
        )}
      >
        <Icon name={icon} size={22} />
      </span>
      <p className={cn('text-sm font-medium', tone === 'danger' ? 'text-danger' : 'text-fg-2')}>
        {title}
      </p>
      {description ? <p className="max-w-[42ch] text-xs text-meta">{description}</p> : null}
      {action ? <div className="mt-space-2">{action}</div> : null}
    </div>
  );
}

/* ---------------- Separator ---------------- */

export function Separator({ className }: { className?: string }) {
  return <div role="separator" className={cn('h-px w-full bg-border-soft', className)} />;
}
