/**
 * Input / Textarea（FRONTEND-SPEC §2.2）。
 * 错误态经 aria-invalid 驱动（data 属性不额外造），焦点环走全局 :focus-visible token。
 */
import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

const fieldBase = cn(
  'w-full rounded-sm border border-border bg-surface px-space-3 text-sm text-fg',
  'placeholder:text-meta',
  'transition-colors duration-fast ease-standard',
  'hover:border-accent/50',
  'focus-visible:border-accent focus-visible:outline-none',
  'disabled:cursor-not-allowed disabled:bg-surface-warm disabled:text-muted',
  'aria-[invalid=true]:border-danger',
);

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, type = 'text', ...props },
  ref,
) {
  return <input ref={ref} type={type} className={cn(fieldBase, 'h-11', className)} {...props} />;
});

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, rows = 4, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(fieldBase, 'min-h-[88px] resize-y py-space-2 leading-body', className)}
      {...props}
    />
  );
});
