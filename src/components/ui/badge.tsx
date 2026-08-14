/**
 * Badge / Tag / Status（FRONTEND-SPEC §2.6）。
 * 原型 .tag/.tag-ok/.tag-bad/.tag-accent 与 .status-* 的 token 化；
 * 状态一律「图标 + 文字」，不靠颜色单独传达（WCAG 1.4.1）。
 */
import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { Icon, type IconName } from './icon';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-pill px-space-2 py-[2px] text-xs font-medium leading-tight',
  {
    variants: {
      variant: {
        default: 'bg-surface-warm text-fg-2',
        ok: 'bg-success-soft text-success',
        bad: 'bg-danger-soft text-danger',
        warn: 'bg-warn-soft text-warn',
        info: 'bg-info-soft text-info',
        accent: 'bg-accent-soft text-accent-active dark:text-accent',
        outline: 'border border-border bg-transparent text-muted',
        /** 计数 pill：等宽数字（原型 .ucard-count） */
        count: 'bg-surface-warm font-mono tabular-nums text-muted',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  icon?: IconName;
}

export function Badge({ className, variant, icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {icon ? <Icon name={icon} size={12} /> : null}
      {children}
    </span>
  );
}

const STATUS_MAP = {
  done: { icon: 'checkCircle' as IconName, className: 'text-success', text: '已完成' },
  todo: { icon: 'circle' as IconName, className: 'text-muted', text: '待处理' },
  late: { icon: 'alertTriangle' as IconName, className: 'text-danger', text: '已逾期' },
  upcoming: { icon: 'clock' as IconName, className: 'text-info', text: '即将开始' },
} as const;

export type StatusKind = keyof typeof STATUS_MAP;

/** 行内状态（原型 .status-done/.status-late/.status-todo）：图标 + 文字。 */
export function Status({
  kind,
  label,
  className,
}: {
  kind: StatusKind;
  label?: string;
  className?: string;
}) {
  const conf = STATUS_MAP[kind];
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', conf.className, className)}>
      <Icon name={conf.icon} size={14} />
      {label ?? conf.text}
    </span>
  );
}
