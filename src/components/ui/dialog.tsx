/**
 * Dialog + Sheet（FRONTEND-SPEC §2.3）。
 * 居中模态用于锁屏（不可外部关闭），底部抽屉用于「新增记录/用药」表单。
 * 遮罩 var(--scrim)，圆角 --radius-md/--radius-lg，动效 duration-base + ease-standard（无弹跳）。
 */
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef, type HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { Icon } from './icon';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogPortal = DialogPrimitive.Portal;

export const DialogOverlay = forwardRef<
  ElementRef<typeof DialogPrimitive.Overlay>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(function DialogOverlay({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        'fixed inset-0 z-40 bg-scrim',
        // 无第三方动画插件：用原生过渡表达进出场，杜绝弹跳缓动
        'transition-opacity duration-base ease-standard',
        className,
      )}
      {...props}
    />
  );
});

export interface DialogContentProps
  extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** bottom = 底部抽屉（移动端表单）；center = 居中模态 */
  side?: 'center' | 'bottom';
  /** 隐藏右上角关闭按钮（锁屏场景） */
  hideClose?: boolean;
}

export const DialogContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(function DialogContent({ className, children, side = 'center', hideClose = false, ...props }, ref) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'fixed z-50 border border-border bg-surface text-fg shadow-overlay',
          'transition-transform duration-base ease-standard',
          side === 'center' &&
            cn(
              'left-1/2 top-1/2 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2',
              'max-h-[calc(100dvh-64px)] overflow-y-auto rounded-lg p-space-6',
            ),
          side === 'bottom' &&
            cn(
              'inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-md p-space-4',
              'sm:left-1/2 sm:w-[min(560px,100vw)] sm:-translate-x-1/2',
            ),
          className,
        )}
        {...props}
      >
        {children}
        {hideClose ? null : (
          <DialogPrimitive.Close
            className={cn(
              'absolute right-space-3 top-space-3 inline-flex h-9 w-9 items-center justify-center',
              'rounded-pill text-muted transition-colors duration-fast ease-standard',
              'hover:bg-surface-warm hover:text-fg',
            )}
            aria-label="关闭"
          >
            <Icon name="x" size={18} />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-space-4 flex flex-col gap-space-1 pr-space-8', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('mt-space-6 flex flex-col-reverse gap-space-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export const DialogTitle = forwardRef<
  ElementRef<typeof DialogPrimitive.Title>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function DialogTitle({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Title
      ref={ref}
      className={cn('font-display text-xl font-semibold text-fg', className)}
      {...props}
    />
  );
});

export const DialogDescription = forwardRef<
  ElementRef<typeof DialogPrimitive.Description>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function DialogDescription({ className, ...props }, ref) {
  return (
    <DialogPrimitive.Description
      ref={ref}
      className={cn('text-sm leading-body text-muted', className)}
      {...props}
    />
  );
});

/** 底部抽屉别名（原型 .sheet）。 */
export function Sheet(props: ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}
export function SheetContent(props: DialogContentProps) {
  return <DialogContent side="bottom" {...props} />;
}
