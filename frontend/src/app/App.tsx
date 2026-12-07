import { lazy, Suspense, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { Shell } from './Shell';
import { ThemeProvider } from './ThemeContext';
import { ToastProvider } from './ToastContext';
import { PageHeader } from '@/components/Records';
import { EmptyState } from '@/components/ui/Feedback';
import { Assets, AssetDetail } from '@/pages/Assets';
import { Assignments } from '@/pages/Assignments';
import { Audit } from '@/pages/Audit';
import { Dashboard } from '@/pages/Dashboard';
import { Employees, EmployeeDetail } from '@/pages/Employees';
import { Licenses, LicenseDetail } from '@/pages/Licenses';
import { Maintenance, MaintenanceDetail } from '@/pages/Maintenance';
import { Notifications } from '@/pages/Notifications';
import { Departments, Locations } from '@/pages/Organization';
import { Reports } from '@/pages/Reports';
import { Settings } from '@/pages/Settings';

const Login = lazy(() => import('./Login'));

function LoadingSession() {
  return <div role="status" className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading your workspace…</div>;
}

export function App() {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  }));
  return <QueryClientProvider client={queryClient}><ThemeProvider><AuthProvider><ToastProvider><AppRoutes /></ToastProvider></AuthProvider></ThemeProvider></QueryClientProvider>;
}

function AppRoutes() {
  const auth = useAuth();
  const returnTo: unknown = useLocation().state?.from;
  const defaultPath = auth.hasPermission('DASHBOARD_READ') ? '/dashboard' : auth.hasRole('EMPLOYEE') ? '/my-equipment' : '/settings';
  const signInDestination = typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')
    ? returnTo : defaultPath;
  return <Routes>
    <Route path="/login" element={auth.isAuthenticated ? <Navigate to={signInDestination} replace /> : <Suspense fallback={<LoadingSession />}><Login /></Suspense>} />
    <Route element={<RequireSession />}>
      <Route index element={<Navigate to={defaultPath} replace />} />
      <Route path="/dashboard" element={<Allowed permission="DASHBOARD_READ"><Dashboard /></Allowed>} />
      <Route path="/assets" element={<Allowed permission="ASSET_READ"><Assets /></Allowed>} />
      <Route path="/assets/:id" element={<Allowed permission="ASSET_READ" ownAsset><AssetDetail /></Allowed>} />
      <Route path="/employees" element={<Allowed permission="EMPLOYEE_READ"><Employees /></Allowed>} />
      <Route path="/employees/:id" element={<Allowed permission="EMPLOYEE_READ" ownProfile><EmployeeDetail /></Allowed>} />
      <Route path="/my-equipment" element={<Allowed ownProfile><EmployeeDetail self /></Allowed>} />
      <Route path="/assignments" element={<Allowed permission="ASSIGNMENT_READ"><Assignments /></Allowed>} />
      <Route path="/assignments/history" element={<Allowed permission="ASSIGNMENT_READ"><Assignments key="history" history /></Allowed>} />
      <Route path="/maintenance" element={<Allowed permission="MAINTENANCE_READ"><Maintenance /></Allowed>} />
      <Route path="/maintenance/:id" element={<Allowed permission="MAINTENANCE_READ"><MaintenanceDetail /></Allowed>} />
      <Route path="/licenses" element={<Allowed permission="LICENSE_READ"><Licenses /></Allowed>} />
      <Route path="/licenses/:id" element={<Allowed permission="LICENSE_READ"><LicenseDetail /></Allowed>} />
      <Route path="/departments" element={<Allowed permission="DEPARTMENT_READ"><Departments /></Allowed>} />
      <Route path="/locations" element={<Allowed permission="LOCATION_READ"><Locations /></Allowed>} />
      <Route path="/reports" element={<Allowed permission="REPORT_READ"><Reports /></Allowed>} />
      <Route path="/audit" element={<Allowed permission="AUDIT_READ"><Audit /></Allowed>} />
      <Route path="/notifications" element={<Notifications />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="*" element={<><PageHeader title="Page not found" /><EmptyState title="Unknown address" description="Choose a page from the navigation." /></>} />
    </Route>
  </Routes>;
}

function RequireSession() {
  const { isLoading, isAuthenticated, signedOut } = useAuth();
  const location = useLocation();
  if (isLoading) return <LoadingSession />;
  if (!isAuthenticated) {
    const state = signedOut ? undefined : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Shell />;
}

function Allowed({ permission, ownProfile, ownAsset, children }: {
  permission?: string; ownProfile?: boolean; ownAsset?: boolean; children: ReactNode;
}) {
  const { hasPermission, hasRole, user } = useAuth();
  const { id } = useParams();
  if (permission && hasPermission(permission)) return children;
  if (hasRole('EMPLOYEE') && (ownAsset || (ownProfile && (!id || id === user?.employeeId)))) return children;
  return <><PageHeader title="Access restricted" /><EmptyState title="Permission required" description="Your account does not have access to this page." /></>;
}
