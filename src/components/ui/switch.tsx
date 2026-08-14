/**
 * Switch（Radix，FRONTEND-SPEC §2.8）——设置页 字号/密度/对比/主题 开关。
 * 轨道 44×24，滑块位移用 transform + duration-fast，无弹跳缓动。
 */
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';
import { cn } from '../../lib/cn';

export const Switch = forwardRef<
  ElementRef<typeof SwitchPrimitive.Root>,
  ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(function Switch({ className, ...props }, ref) {
  return (
    <SwitchPrimitive.Root
      ref={ref}
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 items-center rounded-pill border border-border p-[2px]',
        'transition-colors duration-fast ease-standard',
        'data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        'data-[state=unchecked]:bg-surface-warm',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'pointer-events-none block h-[18px] w-[18px] rounded-pill bg-surface shadow-ring',
          'transition-transform duration-fast ease-standard',
          'data-[state=checked]:translate-x-[20px] data-[state=unchecked]:translate-x-0',
        )}
      />
    </SwitchPrimitive.Root>
  );
});
