import { lazy, Suspense, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, skipToken, useQuery } from '@tanstack/react-query';
import { matchRoutes, Navigate, parsePath, Route, Routes, useLocation, useParams } from 'react-router-dom';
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
import { OffboardingQueue } from '@/pages/Offboarding';
import { Notifications } from '@/pages/Notifications';
import { Departments, Locations } from '@/pages/Organization';
import { RequestDetail, Requests } from '@/pages/Requests';
import { Reports } from '@/pages/Reports';
import { Settings } from '@/pages/Settings';
import { assetService } from '@/services/domainServices';

const Login = lazy(() => import('./Login'));

type PageAccess = { permission?: string; ownProfile?: boolean; ownAsset?: boolean };

const protectedPages: { path: string; access?: PageAccess; element: ReactNode }[] = [
  { path: '/dashboard', access: { permission: 'DASHBOARD_READ' }, element: <Dashboard /> },
  { path: '/assets', access: { permission: 'ASSET_READ' }, element: <Assets /> },
  { path: '/assets/:id', access: { permission: 'ASSET_READ', ownAsset: true }, element: <AssetDetail /> },
  { path: '/employees', access: { permission: 'EMPLOYEE_READ' }, element: <Employees /> },
  { path: '/employees/:id', access: { permission: 'EMPLOYEE_READ', ownProfile: true }, element: <EmployeeDetail /> },
  { path: '/my-equipment', access: { ownProfile: true }, element: <EmployeeDetail self /> },
  { path: '/assignments', access: { permission: 'ASSIGNMENT_READ' }, element: <Assignments /> },
  { path: '/assignments/history', access: { permission: 'ASSIGNMENT_READ' }, element: <Assignments key="history" history /> },
  { path: '/requests', access: { permission: 'REQUEST_READ' }, element: <Requests /> },
  { path: '/requests/:id', access: { permission: 'REQUEST_READ' }, element: <RequestDetail /> },
  { path: '/offboarding', access: { permission: 'OFFBOARDING_QUEUE' }, element: <OffboardingQueue /> },
  { path: '/maintenance', access: { permission: 'MAINTENANCE_READ' }, element: <Maintenance /> },
  { path: '/maintenance/:id', access: { permission: 'MAINTENANCE_READ' }, element: <MaintenanceDetail /> },
  { path: '/licenses', access: { permission: 'LICENSE_READ' }, element: <Licenses /> },
  { path: '/licenses/:id', access: { permission: 'LICENSE_READ' }, element: <LicenseDetail /> },
  { path: '/departments', access: { permission: 'DEPARTMENT_READ' }, element: <Departments /> },
  { path: '/locations', access: { permission: 'LOCATION_READ' }, element: <Locations /> },
  { path: '/reports', access: { permission: 'REPORT_READ' }, element: <Reports /> },
  { path: '/audit', access: { permission: 'AUDIT_READ' }, element: <Audit /> },
  { path: '/notifications', element: <Notifications /> },
  { path: '/settings', element: <Settings /> },
];

function canOpenPage(access: PageAccess | undefined, auth: ReturnType<typeof useAuth>, id?: string) {
  if (!access || (access.permission && auth.hasPermission(access.permission))) return true;
  return auth.hasRole('EMPLOYEE') && (access.ownAsset || (access.ownProfile && (!id || id === auth.user?.employeeId)));
}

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
  const defaultPath = auth.hasPermission('DASHBOARD_READ') ? '/dashboard' : auth.hasRole('EMPLOYEE') ? '/my-equipment' : '/settings';
  return <Routes>
    <Route path="/login" element={auth.isAuthenticated ? <SignInRedirect defaultPath={defaultPath} /> : <Suspense fallback={<LoadingSession />}><Login /></Suspense>} />
    <Route element={<RequireSession />}>
      <Route index element={<Navigate to={defaultPath} replace />} />
      {protectedPages.map(({ path, access, element }) =>
        <Route key={path} path={path} element={<Allowed access={access}>{element}</Allowed>} />)}
      <Route path="*" element={<><PageHeader title="Page not found" /><EmptyState title="Unknown address" description="Choose a page from the navigation." /></>} />
    </Route>
  </Routes>;
}

function SignInRedirect({ defaultPath }: { defaultPath: string }) {
  const auth = useAuth();
  const returnTo: unknown = useLocation().state?.from;
  const path = typeof returnTo === 'string' && /^\/(?![/\\])/.test(returnTo) ? returnTo : undefined;
  const pathname = path ? parsePath(path).pathname : undefined;
  const match = pathname ? matchRoutes(protectedPages, pathname)?.[0] : undefined;
  const allowed = match && canOpenPage(match.route.access, auth, match.params.id);
  const ownAssetId = allowed && match.route.access?.ownAsset && !auth.hasPermission('ASSET_READ')
    ? match.params.id : undefined;
  const asset = useQuery({
    queryKey: ['asset', ownAssetId],
    queryFn: ownAssetId ? () => assetService.getById(ownAssetId) : skipToken,
  });
  if (ownAssetId && asset.isPending) return <LoadingSession />;
  return <Navigate to={path && allowed && (!ownAssetId || asset.isSuccess) ? path : defaultPath} replace />;
}

function RequireSession() {
  const { isLoading, isAuthenticated, signedOut } = useAuth();
  const location = useLocation();
  if (isLoading) return <LoadingSession />;
  if (!isAuthenticated) {
    const state = signedOut ? undefined : { from: location.pathname + location.search + location.hash };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Shell />;
}

function Allowed({ access, children }: { access?: PageAccess; children: ReactNode }) {
  const auth = useAuth();
  const { id } = useParams();
  if (canOpenPage(access, auth, id)) return children;
  return <><PageHeader title="Access restricted" /><EmptyState title="Permission required" description="Your account does not have access to this page." /></>;
}
