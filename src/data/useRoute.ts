/**
 * 路由消费 hook：UI 只经 IRouter（adapter）读写路由，不直接 import react-router-dom。
 * 这样 Mini 端阶段 2 换成 Taro Router 时，layout/pages 一行不改。
 * 唯一允许 import react-router-dom 的位置：src/App.tsx（路由表）与 RouterBridge（接缝）。
 */
import { useCallback, useEffect, useState } from 'react';
import { getRouter } from '../adapters';
import type { NavigateOptions, RouteName, RouteSnapshot } from '../adapters/types';

/** 当前路由快照（name + params + query），随 RouterBridge 的 syncLocation 更新。 */
export function useCurrentRoute(): RouteSnapshot {
  const [route, setRoute] = useState<RouteSnapshot>(() => getRouter().currentRoute());

  useEffect(() => {
    const router = getRouter();
    // 订阅建立前可能已发生过一次跳转，先补一次快照
    setRoute(router.currentRoute());
    return router.onRouteChange(() => setRoute(router.currentRoute()));
  }, []);

  return route;
}

/** 语义化跳转：navigate('records', { query: { type: 'lab' } })。 */
export function useNavigate(): (name: RouteName, options?: NavigateOptions) => void {
  return useCallback((name: RouteName, options?: NavigateOptions) => {
    getRouter().navigate(name, options);
  }, []);
}

/** 返回上一页（详情页顶栏返回按钮）。 */
export function useBack(): () => void {
  return useCallback(() => getRouter().back(), []);
}
