/**
 * Toast（Radix，FRONTEND-SPEC §2.7）。
 * 配色复用 --success-soft / --danger-soft 浅底 + 对应前景；图标 lucide，无 emoji。
 * 提供极简 useToast()：全局单例订阅，避免引入额外状态库依赖。
 */
import * as ToastPrimitive from '@radix-ui/react-toast';
import {
  forwardRef,
  useCallback,
  useEffect,
  useState,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from 'react';
import { cn } from '../../lib/cn';
import { Icon, type IconName } from './icon';

export type ToastVariant = 'default' | 'success' | 'danger' | 'warn';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
let seq = 0;

function emit(): void {
  for (const listener of listeners) listener(items);
}

/** 命令式推送（可在非组件上下文调用，如错误边界）。 */
export function pushToast(input: Omit<ToastItem, 'id'>): string {
  seq += 1;
  const id = `toast-${seq}`;
  items = [...items, { id, duration: 4000, variant: 'default', ...input }];
  emit();
  return id;
}

export function dismissToast(id: string): void {
  items = items.filter((t) => t.id !== id);
  emit();
}

export function useToast() {
  const [list, setList] = useState<ToastItem[]>(items);
  useEffect(() => {
    listeners.add(setList);
    return () => {
      listeners.delete(setList);
    };
  }, []);
  const toast = useCallback((input: Omit<ToastItem, 'id'>) => pushToast(input), []);
  return { toasts: list, toast, dismiss: dismissToast };
}

const VARIANT_CLASS: Record<ToastVariant, string> = {
  default: 'border-border bg-surface text-fg',
  success: 'border-success/30 bg-success-soft text-success',
  danger: 'border-danger/30 bg-danger-soft text-danger',
  warn: 'border-warn/30 bg-warn-soft text-warn',
};

const VARIANT_ICON: Record<ToastVariant, IconName> = {
  default: 'circle',
  success: 'checkCircle',
  danger: 'alertTriangle',
  warn: 'bell',
};

export const ToastViewport = forwardRef<
  ElementRef<typeof ToastPrimitive.Viewport>,
  ComponentPropsWithoutRef<typeof ToastPrimitive.Viewport>
>(function ToastViewport({ className, ...props }, ref) {
  return (
    <ToastPrimitive.Viewport
      ref={ref}
      className={cn(
        'fixed bottom-0 right-0 z-[60] flex w-full max-w-[420px] flex-col gap-space-2 p-space-4',
        'outline-none',
        className,
      )}
      {...props}
    />
  );
});

/** 挂在 AppShell 根部一次即可。 */
export function Toaster() {
  const { toasts, dismiss } = useToast();
  return (
    <ToastPrimitive.Provider swipeDirection="right">
      {toasts.map((item) => {
        const variant = item.variant ?? 'default';
        return (
          <ToastPrimitive.Root
            key={item.id}
            duration={item.duration}
            onOpenChange={(open) => {
              if (!open) dismiss(item.id);
            }}
            className={cn(
              'flex items-start gap-space-3 rounded-md border p-space-3 shadow-overlay',
              'transition-opacity duration-base ease-standard',
              VARIANT_CLASS[variant],
            )}
          >
            <Icon name={VARIANT_ICON[variant]} size={18} className="mt-[2px] shrink-0" />
            <div className="min-w-0 flex-1">
              <ToastPrimitive.Title className="text-sm font-medium">{item.title}</ToastPrimitive.Title>
              {item.description ? (
                <ToastPrimitive.Description className="mt-[2px] text-xs opacity-80">
                  {item.description}
                </ToastPrimitive.Description>
              ) : null}
            </div>
            <ToastPrimitive.Close
              aria-label="关闭提示"
              className="shrink-0 rounded-pill p-space-1 opacity-70 transition-opacity duration-fast ease-standard hover:opacity-100"
            >
              <Icon name="x" size={14} />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        );
      })}
      <ToastViewport />
    </ToastPrimitive.Provider>
  );
}
