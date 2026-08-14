/**
 * 纯函数格式化工具（无平台依赖，Mini 端阶段 2 可整文件复用）。
 * 只做「数值/时间 -> 展示字符串」，不含任何业务判断与 DOM 访问。
 */

export const DAY_MS = 86_400_000;

const pad2 = (n: number): string => String(n).padStart(2, '0');
const WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/** 当天 00:00 的时间戳。 */
export function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** 2024-08-12 */
export function formatYmd(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 8/12（图表 X 轴、列表次要信息） */
export function formatMd(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 08:00 */
export function formatHm(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 8/12 08:00 */
export function formatDateTime(ts: number): string {
  return `${formatMd(ts)} ${formatHm(ts)}`;
}

/** 2024年8月12日 周一（顶栏日期） */
export function formatFullDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEK_CN[d.getDay()]}`;
}

/** 以「自然日」为单位的差值：目标日 - 基准日。 */
export function dayDiff(target: number, base: number = Date.now()): number {
  return Math.round((startOfDay(target) - startOfDay(base)) / DAY_MS);
}

/** 今天 / 明天 / 昨天 / 3 天后 / 3 天前 / 8/12（超过 7 天回落到日期） */
export function relativeDayLabel(ts: number, now: number = Date.now()): string {
  const diff = dayDiff(ts, now);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  if (diff > 1 && diff <= 7) return `${diff} 天后`;
  if (diff < -1 && diff >= -7) return `${-diff} 天前`;
  return formatMd(ts);
}

/** 刚刚 / 5 分钟前 / 3 小时前 / 8/12（同步时间戳展示） */
export function relativeTimeLabel(ts: number, now: number = Date.now()): string {
  const delta = now - ts;
  if (delta < 60_000) return '刚刚';
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} 分钟前`;
  if (delta < DAY_MS) return `${Math.floor(delta / 3_600_000)} 小时前`;
  return formatMd(ts);
}

/** 文件体积（附件列表）。 */
export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

/** 数值保留有效位，去掉多余的 .0（指标展示）。 */
export function formatNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  const fixed = value.toFixed(digits);
  return fixed.replace(/\.0+$/u, '');
}
