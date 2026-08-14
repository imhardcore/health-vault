/**
 * RouterBridge：把 React Router 的 navigate/location 注入 WebRouterAdapter。
 * 必须渲染在 <BrowserRouter> 之内、路由表之上（见 src/App.tsx）。
 * 组件自身不渲染任何 DOM，仅做接缝对接，Mini 端无此文件（Taro Router 直接可用）。
 */
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { webRouterAdapter } from './router.web';

export function RouterBridge(): null {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    webRouterAdapter.attach((to, options) => navigate(to, { replace: options?.replace === true }));
  }, [navigate]);

  useEffect(() => {
    webRouterAdapter.syncLocation(location.pathname, location.search);
  }, [location.pathname, location.search]);

  return null;
}
