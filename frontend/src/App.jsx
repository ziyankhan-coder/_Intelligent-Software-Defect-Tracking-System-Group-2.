import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { ProtectedRoute, PublicOnlyRoute, RoleRestrictedRoute, RootRedirect } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import CicdPage from './pages/CicdPage';
import BugDetailPage from './pages/BugDetailPage';
import DashboardPage from './pages/DashboardPage';
import IssuesPage from './pages/IssuesPage';
import KanbanBoardPage from './pages/KanbanBoardPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ReportBugPage from './pages/ReportBugPage';
import SprintPlanningPage from './pages/SprintPlanningPage';

const AnalyticsDashboard = lazy(() => import('./pages/AnalyticsDashboard'));

function AnalyticsPageFallback() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading analytics dashboard">
      <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-28 animate-pulse rounded-xl bg-slate-200" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="h-80 animate-pulse rounded-xl bg-slate-200 xl:col-span-5" />
        <div className="h-80 animate-pulse rounded-xl bg-slate-200 xl:col-span-7" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />

            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route
                path="/analytics"
                element={
                  <Suspense fallback={<AnalyticsPageFallback />}>
                    <AnalyticsDashboard />
                  </Suspense>
                }
              />
              <Route path="/issues" element={<IssuesPage />} />
              <Route path="/issues/:id" element={<BugDetailPage />} />
              <Route path="/bugs/:id" element={<BugDetailPage />} />
              <Route path="/backlog" element={<SprintPlanningPage />} />
              <Route path="/board" element={<KanbanBoardPage />} />
              <Route
                path="/cicd"
                element={
                  <RoleRestrictedRoute deny={['USER']}>
                    <CicdPage />
                  </RoleRestrictedRoute>
                }
              />
              <Route path="/report-bug" element={<ReportBugPage />} />
            </Route>

            <Route path="/" element={<RootRedirect />} />
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
