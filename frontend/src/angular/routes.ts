import { Component, inject } from '@angular/core';
import { RedirectCommand, Router, type ActivatedRouteSnapshot, type CanActivateFn, type Routes } from '@angular/router';
import { ApiClient } from './api/api-client';
import { Session } from './session';
import { ShellComponent } from './shell';
import { PageComponent } from './page';
import type { PageLoader } from './ui-model';
import { assetsPage, assetPage } from './pages/assets';
import { assignmentsPage, assignmentHistoryPage } from './pages/assignments';
import { employeesPage, employeePage, equipmentPage } from './pages/employees';
import { maintenancePage, repairPage } from './pages/maintenance';
import { licensesPage, licensePage } from './pages/licenses';
import { departmentsPage } from './pages/departments';
import { locationsPage } from './pages/locations';
import { dashboardPage } from './pages/dashboard';
import { reportsPage } from './pages/reports';
import { auditPage } from './pages/audit-log';
import { notificationsPage } from './pages/notifications';
import { requestsPage, requestPage } from './pages/requests';
import { offboardingHistoryPage, offboardingPage } from './pages/offboarding';
import { settingsPage } from './pages/settings';
import { planningPage } from './pages/planning';
import { planningRoles } from './api/planning-api';
import type { RoleName } from '@/types/api';

interface PageAccess { permission?: string; anyPermission?: string[]; roles?: RoleName[]; own?: 'profile' | 'asset' }
interface WorkspaceRoute extends PageAccess { path: string; load: PageLoader; poll?: number; reloadOnQuery?: boolean }

const workspaceRoutes: WorkspaceRoute[] = [
  { path: 'dashboard', permission: 'DASHBOARD_READ', load: dashboardPage, poll: 30_000 },
  { path: 'assets', permission: 'ASSET_READ', load: assetsPage },
  { path: 'assets/:id', permission: 'ASSET_READ', own: 'asset', load: assetPage },
  { path: 'employees', permission: 'EMPLOYEE_READ', load: employeesPage, reloadOnQuery: true },
  { path: 'employees/:id', permission: 'EMPLOYEE_READ', own: 'profile', load: employeePage, poll: 30_000 },
  { path: 'my-equipment', own: 'profile', load: equipmentPage },
  { path: 'assignments', permission: 'ASSIGNMENT_READ', load: assignmentsPage },
  { path: 'assignments/history', permission: 'ASSIGNMENT_READ', load: assignmentHistoryPage },
  { path: 'maintenance', permission: 'MAINTENANCE_READ', load: maintenancePage },
  { path: 'maintenance/:id', permission: 'MAINTENANCE_READ', load: repairPage },
  { path: 'licenses', permission: 'LICENSE_READ', load: licensesPage },
  { path: 'licenses/:id', permission: 'LICENSE_READ', load: licensePage },
  { path: 'departments', permission: 'DEPARTMENT_READ', load: departmentsPage },
  { path: 'locations', permission: 'LOCATION_READ', load: locationsPage },
  { path: 'reports', permission: 'REPORT_READ', load: reportsPage, reloadOnQuery: true },
  { path: 'resource-planning', roles: planningRoles, load: planningPage, reloadOnQuery: true, poll: 30_000 },
  { path: 'audit', permission: 'AUDIT_READ', load: auditPage },
  { path: 'settings', load: settingsPage },
  { path: 'notifications', load: notificationsPage },
  { path: 'requests', permission: 'REQUEST_READ', load: requestsPage },
  { path: 'requests/:id', permission: 'REQUEST_READ', load: requestPage, poll: 30_000 },
  { path: 'offboarding', permission: 'OFFBOARDING_QUEUE', load: offboardingPage, reloadOnQuery: true, poll: 30_000 },
  { path: 'offboarding/history', anyPermission: ['OFFBOARDING_MANAGE', 'OFFBOARDING_QUEUE'], load: offboardingHistoryPage,
    reloadOnQuery: true, poll: 30_000 },
];

export function allowed(access: PageAccess, session: Session, id?: string): boolean {
  if (access.roles && !access.roles.some(role => session.role(role))) return false;
  if (access.permission && session.has(access.permission)) return true;
  if (access.anyPermission?.some(permission => session.has(permission))) return true;
  if (!access.permission && !access.anyPermission && !access.own) return true;
  return session.role('EMPLOYEE') && (access.own === 'asset' || (access.own === 'profile' && (!id || id === session.user()?.employeeId)));
}

export async function findDestination(from: unknown, session: Session, client: ApiClient) {
  const fallback = session.defaultUrl();
  if (typeof from !== 'string' || !/^\/(?![/\\])/.test(from)) return fallback;
  const path = from.split(/[?#]/, 1)[0].slice(1);
  const fragments = path.split('/');
  const match = workspaceRoutes.find(route => {
    const parts = route.path.split('/');
    return parts.length === fragments.length && parts.every((part, index) => part === ':id' ? !!fragments[index] : part === fragments[index]);
  });
  const id = match?.path.endsWith('/:id') ? fragments.at(-1) : undefined;
  if (!match || !allowed(match, session, id)) return fallback;
  if (id && match.own === 'asset' && !session.has('ASSET_READ')) {
    try { await client.get('/assets/' + encodeURIComponent(id)); } catch { return fallback; }
  }
  return from;
}

const requireSession: CanActivateFn = async (_, state) => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.user() ? true : new RedirectCommand(router.parseUrl('/login'), { replaceUrl: true, state: { from: state.url } });
};
const signedOut: CanActivateFn = async () => {
  const session = inject(Session);
  const router = inject(Router);
  await session.restore();
  return session.user() ? router.parseUrl(session.defaultUrl()) : true;
};

function requireAccess(route: ActivatedRouteSnapshot) {
  const session = inject(Session);
  const router = inject(Router);
  return allowed(route.data as PageAccess, session, route.paramMap.get('id') ?? undefined)
    ? true : new RedirectCommand(router.parseUrl('/_access-restricted'), { skipLocationChange: true });
}

@Component({ template: `
  <h1 class="text-2xl font-semibold">Access restricted</h1>
  <div class="mt-4 rounded-lg border bg-card p-8 text-center">
    <h2 class="font-medium">Permission required</h2><p class="text-sm text-muted-foreground">Your account does not have access to this page.</p>
  </div>` })
class RestrictedPage {}

@Component({ template: `
  <h1 class="text-2xl font-semibold">Page not found</h1>
  <div class="mt-4 rounded-lg border bg-card p-8 text-center">
    <h2 class="font-medium">Unknown address</h2><p class="text-sm text-muted-foreground">Choose a page from the navigation.</p>
  </div>` })
class UnknownPage {}

export const routes: Routes = [
  { path: 'login', canActivate: [signedOut], loadComponent: () => import('./login').then(module => module.LoginComponent) },
  {
    path: '', component: ShellComponent, canActivate: [requireSession], children: [
      { path: '', pathMatch: 'full', canActivate: [() => inject(Router).parseUrl(inject(Session).defaultUrl())], component: UnknownPage },
      ...workspaceRoutes.map(({ path, ...data }) => ({ path, data, canActivate: [requireAccess], component: PageComponent })),
      { path: '_access-restricted', component: RestrictedPage },
      { path: '**', component: UnknownPage },
    ],
  },
];
