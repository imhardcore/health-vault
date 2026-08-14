/**
 * Label + Field（FRONTEND-SPEC §2.2 的 .field / .req / .help / .field-error 结构）。
 */
import * as LabelPrimitive from '@radix-ui/react-label';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const Label = forwardRef<
  ElementRef<typeof LabelPrimitive.Root>,
  ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & { required?: boolean }
>(function Label({ className, children, required, ...props }, ref) {
  return (
    <LabelPrimitive.Root
      ref={ref}
      className={cn('inline-flex items-center gap-1 text-sm font-medium text-fg-2', className)}
      {...props}
    >
      {children}
      {required ? (
        <span className="text-danger" aria-hidden>
          *
        </span>
      ) : null}
    </LabelPrimitive.Root>
  );
});

export interface FieldProps {
  label: string;
  htmlFor: string;
  required?: boolean;
  /** 辅助说明，渲染为 aria-describedby 目标 */
  help?: string;
  /** 错误文案，存在即进入错误态 */
  error?: string;
  className?: string;
  children: ReactNode;
}

/** 表单行容器：统一 label / 控件 / help / error 的间距与无障碍关联。 */
export function Field({ label, htmlFor, required, help, error, className, children }: FieldProps) {
  const helpId = help ? `${htmlFor}-help` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  return (
    <div className={cn('flex flex-col gap-space-2', className)} data-error={error ? '1' : undefined}>
      <Label htmlFor={htmlFor} required={required}>
        {label}
      </Label>
      {children}
      {help && !error ? (
        <p id={helpId} className="text-xs text-meta">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
