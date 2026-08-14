import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * cn：shadcn 标准工具，合并 clsx 条件类名并去重 Tailwind 冲突类。
 * 组件层统一使用 cn 组合 token 类（如 "bg-surface text-fg"）。
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
