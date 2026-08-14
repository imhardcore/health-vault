/**
 * useEqualRowHeight（FRONTEND-SPEC §4.2，原型 syncHomeRowHeights :2950-2983）。
 *
 * 仅在 ≥minWidth 生效：量取网格内所有卡片高度取最大值，写到 --row-h，
 * 由 .home-grid > section 的 min-height 继承，实现等高网格。
 * 用 ResizeObserver 观察卡片；只写整数最大值，避免 RO -> 重排 -> RO 的闭环抖动。
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

export interface EqualRowHeightOptions {
  /** 低于该宽度不启用（移动端卡片自然高度） */
  minWidth?: number;
  /** 最小行高兜底 */
  min?: number;
  /** 排除的子元素选择器（跨行大卡） */
  excludeSelector?: string;
}

export function useEqualRowHeight(
  gridRef: RefObject<HTMLElement | null>,
  { minWidth = 900, min = 120, excludeSelector = '[data-span="full"]' }: EqualRowHeightOptions = {},
): void {
  const lastRef = useRef(0);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || typeof window === 'undefined') return;

    const media = window.matchMedia(`(min-width: ${String(minWidth)}px)`);

    const recalc = (): void => {
      if (!media.matches) {
        document.documentElement.style.removeProperty('--row-h');
        lastRef.current = 0;
        return;
      }
      const cards = Array.from(grid.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement && !node.matches(excludeSelector),
      );
      if (cards.length === 0) return;

      // 先清除上一轮写入，避免把「被撑高的结果」当成自然高度累积
      document.documentElement.style.removeProperty('--row-h');
      let max = min;
      for (const card of cards) max = Math.max(max, card.getBoundingClientRect().height);
      const next = Math.round(max);
      if (next === lastRef.current) return;
      lastRef.current = next;
      document.documentElement.style.setProperty('--row-h', `${String(next)}px`);
    };

    recalc();

    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(recalc);
    });
    for (const card of Array.from(grid.children)) observer.observe(card);

    const onResize = () => {
      window.requestAnimationFrame(recalc);
    };
    window.addEventListener('resize', onResize, { passive: true });
    media.addEventListener('change', onResize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      media.removeEventListener('change', onResize);
      document.documentElement.style.removeProperty('--row-h');
    };
  }, [gridRef, minWidth, min, excludeSelector]);

  // 卸载兜底：路由切走时不要把 --row-h 留给其它页面
  useEffect(
    () => () => {
      document.documentElement.style.removeProperty('--row-h');
    },
    [],
  );
}
