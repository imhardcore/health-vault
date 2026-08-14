/**
 * Button（FRONTEND-SPEC §2.1）。
 * 变体对齐原型 .btn-primary/.btn-secondary/.btn-ghost/.btn-danger；圆角 --radius-sm（非 pill），
 * icon 尺寸走 pill 圆形（原型 .icon-btn，44px 触摸目标）。过渡统一 duration-fast + ease-standard。
 */
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { Icon } from './icon';

export const buttonVariants = cva(
  cn(
    'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap',
    'font-body font-medium leading-tight',
    'transition-colors duration-fast ease-standard',
    'disabled:pointer-events-none disabled:opacity-50',
  ),
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-on hover:bg-accent-hover active:bg-accent-active',
        secondary:
          'border border-border bg-surface text-fg hover:bg-surface-warm active:bg-surface-warm',
        ghost: 'bg-transparent text-fg-2 hover:bg-surface-warm hover:text-fg',
        danger: 'bg-danger text-danger-on hover:opacity-90 active:opacity-80',
        soft: 'bg-accent-soft text-accent-active hover:bg-accent-soft/80',
        link: 'bg-transparent text-accent underline-offset-4 hover:underline',
      },
      size: {
        // 44px 触摸目标（WCAG 2.5.5）
        default: 'h-11 rounded-sm px-space-4 text-sm',
        sm: 'h-9 rounded-sm px-space-3 text-sm',
        lg: 'h-12 rounded-sm px-space-5 text-base',
        icon: 'h-11 w-11 rounded-pill p-0',
        'icon-sm': 'h-9 w-9 rounded-pill p-0',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'default', block: false },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** 提交中：显示 spinner 并禁用，保留原有子节点宽度。 */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, block, asChild = false, loading = false, disabled, children, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      ref={ref}
      className={cn(buttonVariants({ variant, size, block }), className)}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {/* asChild 时 Slot 只接受单一子节点，故 spinner 仅在原生 button 下渲染 */}
      {loading && !asChild ? <Icon name="spinner" size={16} className="animate-spin" /> : null}
      {children}
    </Comp>
  );
});
