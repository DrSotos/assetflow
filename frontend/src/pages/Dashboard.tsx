import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Archive, Boxes, CalendarClock, ClipboardList, KeyRound, PackageCheck, Users, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Bars, Metrics } from '@/components/Analytics';
import { QueryContent, Section, SmallList } from '@/components/Detail';
import { options, PageHeader } from '@/components/Records';
import { Skeleton } from '@/components/ui/Feedback';
import { formatDate, formatDateTime } from '@/lib/utils';
import { dashboardService } from '@/services/domainServices';

const AssignmentTrend = lazy(() => import('@/components/AssignmentTrend'));

export function Dashboard() {
  const { hasPermission, user } = useAuth();
  const overview = useQuery({ queryKey: ['dashboard', 'overview'], queryFn: dashboardService.getOverview, refetchInterval: 30_000 });
  const assets = useQuery({ queryKey: ['dashboard', 'assets'], queryFn: dashboardService.getAssetStats });
  const assignments = useQuery({ queryKey: ['dashboard', 'assignments'], queryFn: dashboardService.getAssignmentStats });
  return <div className="space-y-6">
    <PageHeader title="Dashboard" description={`Welcome back, ${user?.username ?? 'user'}.`} />
    <QueryContent query={overview}>{data => <Metrics items={[
      { label: 'Total assets', value: data.totalAssets, icon: <Boxes size={17} /> },
      { label: 'Available assets', value: data.availableAssets, icon: <PackageCheck size={17} /> },
      { label: 'Assigned assets', value: data.assignedAssets, icon: <ClipboardList size={17} /> },
      { label: 'Assets under repair', value: data.inRepairAssets, icon: <Wrench size={17} />, detail: `${data.pendingMaintenanceRequests} pending requests` },
      { label: 'Overdue returns', value: hasPermission('ASSIGNMENT_READ')
        ? <Link className="text-primary hover:underline" to="/assignments?view=overdue" aria-label={`View ${data.overdueAssignments} overdue returns`}>{data.overdueAssignments}</Link>
        : data.overdueAssignments, icon: <CalendarClock size={17} /> },
      { label: 'Retired assets', value: data.retiredAssets, icon: <Archive size={17} /> },
      { label: 'Employees', value: data.totalEmployees, icon: <Users size={17} /> },
      { label: 'Active licenses', value: data.activeSoftwareLicenses, icon: <KeyRound size={17} />, detail: `${data.licensesNearingExpiration} expiring soon` },
      { label: 'Warranties expiring soon', value: data.warrantiesNearingExpiration, icon: <CalendarClock size={17} /> },
    ]} />}</QueryContent>
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Assets by category"><QueryContent query={assets}>{data => <Bars rows={data.byCategory} />}</QueryContent></Section>
      <Section title="Assets by status"><QueryContent query={assets}>{data => <Bars rows={data.byStatus.map(row => ({ ...row, label: options([row.label])[0].label }))} />}</QueryContent></Section>
    </div>
    <div className="min-w-0">
      <Section title="Monthly assignments"><QueryContent query={assignments}>{data =>
        <Suspense fallback={<Skeleton className="h-60" />}><AssignmentTrend rows={data.monthlyTrends} /></Suspense>}</QueryContent></Section>
    </div>
    <QueryContent query={overview}>{data => <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Recent assignments"><SmallList items={data.recentAssignments.map(row => ({
        id: row.id, title: <>{row.assetTag} · {row.employeeName}</>, detail: formatDate(row.assignmentDate),
      }))} /></Section>
      <Section title="Recent maintenance"><SmallList items={data.recentMaintenanceActivities.map(row => ({
        id: row.id, title: hasPermission('MAINTENANCE_READ') ? <Link className="text-primary hover:underline" to={`/maintenance/${row.id}`}>{row.issueTitle}</Link> : row.issueTitle,
        detail: formatDate(row.reportedDate),
      }))} /></Section>
      <Section title="Upcoming warranty expirations"><SmallList items={data.upcomingWarrantyExpirations.map(row => ({
        id: row.id, title: hasPermission('ASSET_READ') ? <Link className="text-primary hover:underline" to={`/assets/${row.id}`}>{row.assetTag} · {row.name}</Link> : row.name,
        detail: formatDate(row.warrantyExpirationDate),
      }))} /></Section>
      <Section title="Upcoming license expirations"><SmallList items={data.upcomingLicenseExpirations.map(row => ({
        id: row.id, title: hasPermission('LICENSE_READ') ? <Link className="text-primary hover:underline" to={`/licenses/${row.id}`}>{row.softwareName}</Link> : row.softwareName,
        detail: formatDate(row.expirationDate),
      }))} /></Section>
      {hasPermission('AUDIT_READ') && <Section title="Recent system activity"><SmallList items={data.recentSystemActivities.map(row => ({
        id: row.id, title: row.description, detail: formatDateTime(row.createdAt),
      }))} /></Section>}
    </div>}</QueryContent>
  </div>;
}
