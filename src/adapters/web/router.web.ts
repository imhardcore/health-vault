/**
 * IRouter 的 Web 实现（PLATFORM-ADAPTER-SPEC §2.3 / FRONTEND-SPEC §3.1）。
 *
 * React Router 的 navigate/location 只能在组件树内取得，因此本 adapter 由
 * <RouterBridge/>（router-bridge.tsx）在运行时 attach 进来；domain/store 侧始终只见 IRouter。
 * Mini 端阶段 2 用 Taro Router 实现同一接口，RouteName 七值同构。
 */
import type { IRouter, NavigateOptions, RouteName, RouteSnapshot, Unsubscribe } from '../types';
import { RouterError } from '../types';

export type NavigateFn = (to: string, options?: { replace?: boolean }) => void;

/** RouteName -> 路径模板（与 App.tsx 的 <Route path> 一一对应）。 */
export const ROUTE_PATHS: Record<RouteName, string> = {
  home: '/',
  records: '/records',
  recordDetail: '/records/:id',
  meds: '/meds',
  metrics: '/metrics',
  members: '/members',
  settings: '/settings',
};

/**
 * 路径 -> RouteName。`/reports`、`/prescriptions` 是 records 域的过滤视图
 * （FRONTEND-SPEC §3.1「无独立 reports/prescriptions 路由」），统一归一到 records，
 * 保证 RouteName 严格保持七值、跨端同构。
 */
function matchRoute(pathname: string): RouteSnapshot {
  const path = pathname.replace(/\/+$/u, '') || '/';
  if (path === '/') return { name: 'home', params: {}, query: {} };
  const detail = /^\/records\/([^/]+)$/u.exec(path);
  if (detail?.[1]) return { name: 'recordDetail', params: { id: detail[1] }, query: {} };
  if (path === '/records' || path === '/reports' || path === '/prescriptions') {
    return { name: 'records', params: {}, query: {} };
  }
  if (path === '/meds') return { name: 'meds', params: {}, query: {} };
  if (path === '/metrics') return { name: 'metrics', params: {}, query: {} };
  if (path === '/members') return { name: 'members', params: {}, query: {} };
  if (path === '/settings') return { name: 'settings', params: {}, query: {} };
  return { name: 'home', params: {}, query: {} };
}

function buildPath(name: RouteName, options?: NavigateOptions): string {
  const template = ROUTE_PATHS[name];
  const path = template.replace(/:([A-Za-z0-9_]+)/gu, (_full, key: string) => {
    const value = options?.params?.[key];
    if (!value) throw new RouterError('ROUTE_NOT_FOUND', `路由 ${name} 缺少路径参数 ${key}`);
    return encodeURIComponent(value);
  });
  const query = options?.query;
  if (!query || Object.keys(query).length === 0) return path;
  return `${path}?${new URLSearchParams(query).toString()}`;
}

export class WebRouterAdapter implements IRouter {
  private navigateFn: NavigateFn | null = null;
  private snapshot: RouteSnapshot = { name: 'home', params: {}, query: {} };
  private readonly listeners = new Set<(route: { name: RouteName }) => void>();

  /** 由 <RouterBridge/> 在挂载时注入 React Router 的 navigate。 */
  attach(navigate: NavigateFn): void {
    this.navigateFn = navigate;
  }

  /** 由 <RouterBridge/> 在 location 变化时同步快照并广播。 */
  syncLocation(pathname: string, search: string): void {
    const matched = matchRoute(pathname);
    const query: Record<string, string> = {};
    new URLSearchParams(search).forEach((value, key) => {
      query[key] = value;
    });
    this.snapshot = { ...matched, query };
    for (const listener of this.listeners) listener({ name: this.snapshot.name });
  }

  navigate(name: RouteName, options?: NavigateOptions): void {
    if (!this.navigateFn) {
      throw new RouterError('NAVIGATION_BLOCKED', 'Router 尚未挂载（RouterBridge 未渲染）');
    }
    this.navigateFn(buildPath(name, options), { replace: options?.replace === true });
  }

  back(): void {
    if (typeof globalThis.history?.back !== 'function') {
      throw new RouterError('NAVIGATION_BLOCKED', 'history 不可用');
    }
    globalThis.history.back();
  }

  currentRoute(): RouteSnapshot {
    return { name: this.snapshot.name, params: { ...this.snapshot.params }, query: { ...this.snapshot.query } };
  }

  onRouteChange(cb: (route: { name: RouteName }) => void): Unsubscribe {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}

export const webRouterAdapter = new WebRouterAdapter();
