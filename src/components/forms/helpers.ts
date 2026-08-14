/**
 * 表单公共工具：<input type="datetime-local"> 与 epoch 毫秒互转 + 写入错误提示。
 * 纯函数 + 一个 toast 适配，无平台 API 依赖。
 */
import { VAULT_ERROR_TEXT, VaultError } from '../../domain/errors';
import { pushToast } from '../ui';

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** epoch -> 'YYYY-MM-DDTHH:mm'（datetime-local 需要本地时区字符串，不能用 toISOString）。 */
export function toLocalInput(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getFullYear())}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 'YYYY-MM-DDTHH:mm' -> epoch；非法输入回落到当前时间。 */
export function fromLocalInput(value: string): number {
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) && ts > 0 ? ts : Date.now();
}

/**
 * 统一的写入失败提示：CONSENT_REQUIRED（AC-17）单独文案引导补授权，
 * 其余按 VaultError 码映射（FRONTEND-SPEC §6.3）。
 */
export function reportWriteError(err: unknown): void {
  if (err instanceof VaultError) {
    pushToast({
      variant: err.code === 'CONSENT_REQUIRED' ? 'warn' : 'danger',
      title: err.code === 'CONSENT_REQUIRED' ? '需要成员授权' : '保存失败',
      description:
        err.code === 'CONSENT_REQUIRED'
          ? '请先到「成员」页为该成员完成知情同意，再记录数据。'
          : VAULT_ERROR_TEXT[err.code],
    });
    return;
  }
  pushToast({
    variant: 'danger',
    title: '保存失败',
    description: err instanceof Error ? err.message : String(err),
  });
}
