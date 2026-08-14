/**
 * Chip / Chips / Segmented（FRONTEND-SPEC §2.5）。
 * 单选语义用 aria-pressed（原型一致）；AUTO 异常红点用 CSS ::after + data-auto，禁止 emoji 圆点。
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  selected?: boolean;
  /** 右上角红点：AUTO 追加的异常指示（原型 data-auto="1"） */
  auto?: boolean;
  /** 计数后缀 */
  count?: number;
}

export function Chip({ className, selected = false, auto = false, count, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-auto={auto ? '1' : undefined}
      className={cn(
        'relative inline-flex h-9 shrink-0 items-center gap-space-1 rounded-pill border px-space-3',
        'text-sm transition-colors duration-fast ease-standard',
        selected
          ? 'border-accent bg-accent text-accent-on'
          : 'border-border bg-surface text-fg-2 hover:border-accent/50 hover:text-fg',
        // 红点：绝对定位伪元素 + 表面色描边，暗色下同样浮起
        auto &&
          "after:absolute after:right-[6px] after:top-[6px] after:h-[6px] after:w-[6px] after:rounded-pill after:bg-danger after:shadow-[0_0_0_2px_var(--surface)] after:content-['']",
        className,
      )}
      {...props}
    >
      {children}
      {typeof count === 'number' ? (
        <span className="font-mono text-xs tabular-nums opacity-75">{count}</span>
      ) : null}
    </button>
  );
}

/** 横向滚动的 chip 组容器（role=group + aria-label）。 */
export function Chips({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex items-center gap-space-2 overflow-x-auto pb-space-1',
        '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/** 分段控件（原型 .segmented）：pill 轨道 + 选中滑块，单选 aria-pressed。 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-space-1 rounded-pill border border-border bg-surface-warm p-space-1',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-8 rounded-pill px-space-3 text-sm transition-colors duration-fast ease-standard',
              active ? 'bg-surface text-fg shadow-ring' : 'text-muted hover:text-fg',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
