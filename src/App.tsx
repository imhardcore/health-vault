/**
 * 路由表。路径与 IRouter 的 ROUTE_PATHS（src/adapters/web/router.web.ts）严格对齐：
 * home '/' · records '/records' · recordDetail '/records/:id' · meds '/meds'
 * · metrics '/metrics' · members '/members' · settings '/settings'。
 *
 * /reports、/prescriptions 是 records 域的过滤视图（无独立 RouteName，
 * matchRoute 已归一到 'records'）；/home、/medications 保留为历史路径重定向。
 *
 * 本文件与 RouterBridge 是全项目仅有的两处 react-router-dom 依赖，
 * 其余组件一律经 useNavigate/useCurrentRoute（IRouter adapter）。
 */
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RouterBridge } from './adapters/web';
import { AppShell } from './components/layout/AppShell';
import { Skeleton } from './components/ui';

const HomePage = lazy(() => import('./pages/HomePage'));
const MetricsPage = lazy(() => import('./pages/MetricsPage'));
const MembersPage = lazy(() => import('./pages/MembersPage'));
const RecordsPage = lazy(() => import('./pages/RecordsPage'));
const RecordDetailPage = lazy(() => import('./pages/RecordDetailPage'));
const MedicationsPage = lazy(() => import('./pages/MedicationsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
// 手机端拍照页：独立于 AppShell / LockGate，手机无 Vault（PHOTO-CAPTURE-SPEC §3.2）
const CapturePage = lazy(() => import('./pages/CapturePage'));

function RouteFallback() {
  return (
    <div className="flex flex-col gap-space-3" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/records" element={<RecordsPage />} />
      <Route path="/records/:id" element={<RecordDetailPage />} />
      <Route path="/meds" element={<MedicationsPage />} />
      <Route path="/metrics" element={<MetricsPage />} />
      <Route path="/members" element={<MembersPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      {/* records 域的过滤视图 */}
      <Route path="/reports" element={<ReportsPage />} />
      <Route path="/prescriptions" element={<PrescriptionsPage />} />
      {/* 历史路径重定向 */}
      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="/medications" element={<Navigate to="/meds" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <>
      <RouterBridge />
      <Routes>
        {/* 手机端拍照页：顶层独立路由，绝不被 LockGate 挡住 */}
        <Route
          path="/capture"
          element={
            <Suspense fallback={<RouteFallback />}>
              <CapturePage />
            </Suspense>
          }
        />
        {/* 其余页面包在 AppShell（含 LockGate 解锁模态）内 */}
        <Route
          path="/*"
          element={
            <AppShell>
              <Suspense fallback={<RouteFallback />}>
                <AppRoutes />
              </Suspense>
            </AppShell>
          }
        />
      </Routes>
    </>
  );
}
