import type { CategoryMaintenanceSummary } from '@/types/api';
import { downloadBlob, formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { action, allOptions, labelOf, link, records, type PageLoader, type Section } from '../ui-model';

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
      { label: 'Employees', value: data.totalEmployees, icon: 'users' },
      { label: 'Active licenses', value: data.activeSoftwareLicenses, icon: 'key', detail: `${data.licensesNearingExpiration} expiring soon` },
      { label: 'Warranties expiring soon', value: data.warrantiesNearingExpiration, icon: 'history' },
    ],
    sections,
  };
};

const reportTypes = [
  { value: 'ASSET_BREAKDOWN', label: 'Asset breakdown' },
  { value: 'EXPIRING_WARRANTIES', label: 'Expiring warranties' },
  { value: 'EXPIRING_LICENSES', label: 'Expiring licenses' },
];
const windows = [7, 30, 60, 90];

export const reportsPage: PageLoader = async (workspace, _, params) => {
  const { router, api: { assetService, reportService } } = workspace;
  const category = params.get('category') || '';
  const departmentId = params.get('departmentId') || '';
  const requestedDays = Number(params.get('days'));
  const expirationDays = windows.includes(requestedDays) ? requestedDays : 30;
  const type = reportTypes.find(report => report.value === params.get('type'))?.value ?? reportTypes[0].value;
  const [report, categories, departments] = await Promise.all([
    reportService.getSummary({ category, departmentId, expirationDays }),
    assetService.getCategories(),
    workspace.session.has('DEPARTMENT_READ') ? allOptions(workspace.lookups.department) : null,
  ]);
  const set = (key: string) => (value: string) => {
    void router.navigate(['/reports'], { queryParams: { [key]: value || null }, queryParamsHandling: 'merge' });
  };
  const costs = report.maintenance.byCategory.map(cost => ({ ...cost, id: cost.category }));
  return {
    title: 'Reports', description: 'Review inventory value, upcoming expirations and repair costs.', sectionGrid: true,
    headerFilters: [{ label: 'CSV report', value: type, items: reportTypes, change: set('type') }],
    actions: [action('Export CSV', () => workspace.run(async () => {
      const blob = await reportService.exportCsv(type, expirationDays);
      downloadBlob(blob, `${type.toLowerCase().replaceAll('_', '-')}.csv`);
    }))],
    controls: [
      { label: 'Categories', value: category, allowEmpty: true, items: categories.map(row => ({ value: row.code, label: row.name })), change: set('category') },
      ...(departments ? [{ label: 'Departments', value: departmentId, allowEmpty: true, items: departments, change: set('departmentId') }] : []),
      { label: 'Expiration window', value: String(expirationDays), items: windows.map(days => ({ value: String(days), label: `Next ${days} days` })), change: set('days') },
    ],
    controlHelp: 'Category and department filters apply to asset purchase value. The date window applies to expiration counts and CSVs.',
    metrics: [
      { label: 'Asset purchase value', value: formatCurrency(report.totalAssetPurchaseValue) },
      { label: 'Warranties expiring', value: report.upcomingWarrantyExpirations },
      { label: 'Licenses expiring', value: report.upcomingLicenseExpirations },
      { label: 'Completed repair costs', value: formatCurrency(report.maintenance.totalCompletedCost) },
    ],
    sections: [
      { title: 'Assets by category', bars: report.assets.byCategory },
      { title: 'Assets by status', bars: report.assets.byStatus },
      { title: 'Assets by department', bars: report.assets.byDepartment },
      { title: 'Assets by location', bars: report.assets.byLocation },
      { title: 'Maintenance by status', bars: report.maintenance.byStatus },
      { title: 'Open maintenance by priority', bars: report.maintenance.openByPriority },
      { title: 'Software seats', bars: [
        { label: 'Allocated', count: report.licenses.allocatedSeats }, { label: 'Available', count: report.licenses.availableSeats },
      ] },
      { title: 'Maintenance costs by category', table: records<CategoryMaintenanceSummary & { id: string }>([
        { label: 'Category', show: row => row.category }, { label: 'Records', show: row => row.count }, { label: 'Total cost', show: row => formatCurrency(row.totalCost) },
      ], async () => ({ content: costs, page: 0, size: costs.length, totalPages: 0, totalElements: costs.length, first: true, last: true })) },
    ],
  };
};
