import { formatDate, formatDateTime } from '@/lib/utils';
import { labelOf, link, type PageLoader, type Section } from '../ui-model';

export const dashboardPage: PageLoader = async workspace => {
  const { session, api: { dashboardService } } = workspace;
  const [data, assets, assignments] = await Promise.all([
    dashboardService.getOverview(), dashboardService.getAssetStats(), dashboardService.getAssignmentStats(),
  ]);
  const sections: Section[] = [
    { title: 'Assets by category', bars: assets.byCategory },
    { title: 'Assets by status', bars: assets.byStatus.map(row => ({ ...row, label: labelOf(row.label) })) },
    { title: 'Monthly assignments', trend: assignments.monthlyTrends, wide: true },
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
  return {
    title: 'Dashboard', description: `Welcome back, ${session.user()?.username ?? 'user'}.`, sectionGrid: true,
    metrics: [
      { label: 'Total assets', value: data.totalAssets, icon: 'boxes' },
      { label: 'Available assets', value: data.availableAssets, icon: 'boxes' },
      { label: 'Assigned assets', value: data.assignedAssets, icon: 'clipboard' },
      { label: 'Assets under repair', value: data.inRepairAssets, icon: 'repair', detail: `${data.pendingMaintenanceRequests} pending requests` },
      { label: 'Overdue returns', value: session.has('ASSIGNMENT_READ')
        ? link(String(data.overdueAssignments), '/assignments?view=overdue', undefined, `View ${data.overdueAssignments} overdue returns`)
        : data.overdueAssignments, icon: 'history' },
      { label: 'Retired assets', value: data.retiredAssets, icon: 'boxes' },
      ...(session.has('EMPLOYEE_READ') && data.currentWorkforce != null ? [
        { label: 'Current workforce', value: link(String(data.currentWorkforce), '/employees?workforce=CURRENT', undefined,
          `View ${data.currentWorkforce} current employees`), icon: 'users' },
      ] : []),
      ...(session.has('EMPLOYEE_READ') && data.activeEmployees != null ? [
        { label: 'Active employees', value: link(String(data.activeEmployees), '/employees?workforce=ACTIVE', undefined,
          `View ${data.activeEmployees} active employees`), icon: 'users' },
      ] : []),
      ...(session.has('EMPLOYEE_READ') && data.employeesOnLeave != null ? [
        { label: 'On leave', value: link(String(data.employeesOnLeave), '/employees?workforce=ON_LEAVE', undefined,
          `View ${data.employeesOnLeave} employees on leave`), icon: 'users' },
      ] : []),
      ...(session.has('EMPLOYEE_READ') && data.inactiveEmployees != null ? [
        { label: 'Inactive / History', value: link(String(data.inactiveEmployees), '/employees?workforce=INACTIVE', undefined,
          `View ${data.inactiveEmployees} inactive employees`), icon: 'history' },
      ] : []),
      ...(data.openOffboardings != null && (session.has('OFFBOARDING_MANAGE') || session.has('OFFBOARDING_QUEUE')) ? [
        { label: 'Offboarding in progress', value: link(String(data.openOffboardings), '/employees?workforce=ALL&openOffboarding=true', undefined,
          `View ${data.openOffboardings} open departures`), detail: 'Includes scheduled departures', icon: 'clipboard' },
      ] : []),
      { label: 'Active licenses', value: data.activeSoftwareLicenses, icon: 'key', detail: `${data.licensesNearingExpiration} expiring soon` },
      { label: 'Warranties expiring soon', value: data.warrantiesNearingExpiration, icon: 'history' },
    ],
    sections,
  };
};
