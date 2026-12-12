import { formatDate, formatDateTime } from '@/lib/utils';
import { assignmentEditor } from './assignments';
import { action, labelOf, link, type PageLoader, type Section } from '../ui-model';

export const dashboardPage: PageLoader = async workspace => {
  const { session, api: { dashboardService } } = workspace;
  const [data, assets, assignments] = await Promise.all([
    dashboardService.getOverview(), dashboardService.getAssetStats(), dashboardService.getAssignmentStats(),
  ]);
  const sections: Section[] = [
    { title: 'Assets by category', bars: assets.byCategory },
    { title: 'Recent assignments', list: data.recentAssignments.map(row => ({
      id: row.id, title: `${row.assetTag} · ${row.employeeName}`, detail: formatDate(row.assignmentDate),
    })) },
    { title: 'Recent maintenance', list: data.recentMaintenanceActivities.map(row => ({
      id: row.id, title: session.has('MAINTENANCE_READ') ? link(row.issueTitle, `/maintenance/${row.id}`) : row.issueTitle,
      detail: formatDate(row.reportedDate),
    })) },
    { title: 'Upcoming warranty expirations', list: data.upcomingWarrantyExpirations.map(row => ({
      id: row.id, title: session.has('ASSET_READ') ? link(`${row.assetTag} · ${row.name}`, `/assets/${row.id}`) : row.name,
      detail: formatDate(row.warrantyExpirationDate),
    })) },
    { title: 'Upcoming license expirations', list: data.upcomingLicenseExpirations.map(row => ({
      id: row.id, title: session.has('LICENSE_READ') ? link(row.softwareName, `/licenses/${row.id}`) : row.softwareName,
      detail: formatDate(row.expirationDate),
    })) },
  ];
  if (session.has('AUDIT_READ')) sections.push({ title: 'Recent system activity', list: data.recentSystemActivities.map(row => ({
    id: row.id, title: row.description, detail: formatDateTime(row.createdAt),
  })) });
  const colors: Record<string, string> = {
    AVAILABLE: '#0ca58a', ASSIGNED: '#4274ed', IN_REPAIR: '#e69b35', RETIRED: '#8797ac', LOST: '#d75876',
  };
  const stockLink = (count: number, status?: string) => session.has('ASSET_READ')
    ? link(String(count), '/assets' + (status ? '?status=' + status : ''), undefined,
      status ? `View ${count} ${count === 1 ? 'asset' : 'assets'} · ${labelOf(status)}` : 'View all assets')
    : count;
  return {
    title: 'Dashboard', description: `Welcome back, ${session.user()?.username ?? 'user'}.`, sectionGrid: true,
    actions: [
      ...(session.has('REQUEST_TRIAGE') && session.has('REQUEST_READ')
        ? [{ label: 'Pending requests', to: '/requests?status=PENDING' }] : []),
      ...(session.has('EQUIPMENT_ASSIGN') && session.has('ASSIGNMENT_READ')
        ? [action('Assign equipment', () => workspace.edit(assignmentEditor(workspace, 'assign')), 'primary')] : []),
    ],
    overview: {
      total: stockLink(assets.totalAssets),
      stock: assets.byStatus.map(row => ({
        label: labelOf(row.label), color: colors[row.label] ?? '#9266cc',
        count: row.count, value: stockLink(row.count, row.label),
      })),
      trend: assignments.monthlyTrends,
      people: [
        ...(session.has('EMPLOYEE_READ') && data.currentWorkforce != null ? [
          { label: 'Current workforce', value: link(String(data.currentWorkforce), '/employees?workforce=CURRENT', undefined,
            `View ${data.currentWorkforce} current employee${data.currentWorkforce === 1 ? '' : 's'}`), icon: 'users' },
        ] : []),
        ...(session.has('EMPLOYEE_READ') && data.activeEmployees != null ? [
          { label: 'Active employees', value: link(String(data.activeEmployees), '/employees?workforce=ACTIVE', undefined,
            `View ${data.activeEmployees} active employee${data.activeEmployees === 1 ? '' : 's'}`), icon: 'users' },
        ] : []),
        ...(session.has('EMPLOYEE_READ') && data.employeesOnLeave != null ? [
          { label: 'On leave', value: link(String(data.employeesOnLeave), '/employees?workforce=ON_LEAVE', undefined,
            `View ${data.employeesOnLeave} employee${data.employeesOnLeave === 1 ? '' : 's'} on leave`), icon: 'users' },
        ] : []),
        ...(session.has('EMPLOYEE_READ') && data.inactiveEmployees != null ? [
          { label: 'Inactive / History', value: link(String(data.inactiveEmployees), '/employees?workforce=INACTIVE', undefined,
            `View ${data.inactiveEmployees} inactive employee${data.inactiveEmployees === 1 ? '' : 's'}`), icon: 'history' },
        ] : []),
        ...(data.openOffboardings != null && (session.has('OFFBOARDING_MANAGE') || session.has('OFFBOARDING_QUEUE')) ? [
          { label: 'Offboarding in progress', value: link(String(data.openOffboardings), '/employees?workforce=ALL&openOffboarding=true', undefined,
            `View ${data.openOffboardings} open departure${data.openOffboardings === 1 ? '' : 's'}`), detail: 'Until their effective date, scheduled departures count in both Current workforce and open offboarding.', icon: 'clipboard' },
        ] : []),
      ],
      followUp: [
        { label: 'Assets under repair', value: stockLink(data.inRepairAssets, 'IN_REPAIR'), icon: 'repair', detail: `${data.pendingMaintenanceRequests} pending requests` },
        { label: 'Overdue returns', value: session.has('ASSIGNMENT_READ')
          ? link(String(data.overdueAssignments), '/assignments?view=overdue', undefined, `View ${data.overdueAssignments} overdue return${data.overdueAssignments === 1 ? '' : 's'}`)
          : data.overdueAssignments, icon: 'history' },
        { label: 'Active licenses', value: data.activeSoftwareLicenses, icon: 'key', detail: `${data.licensesNearingExpiration} expiring soon` },
        { label: 'Warranties expiring soon', value: data.warrantiesNearingExpiration, icon: 'history' },
      ],
    },
    sections,
  };
};
