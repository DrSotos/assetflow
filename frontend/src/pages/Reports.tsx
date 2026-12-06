import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useToast } from '@/app/ToastContext';
import { Bars, Metrics } from '@/components/Analytics';
import { QueryContent, Section } from '@/components/Detail';
import { allOptions, departmentLookup } from '@/components/Lookup';
import { Filter, PageHeader, RecordTable } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { downloadBlob, formatCurrency } from '@/lib/utils';
import { extractErrorMessage } from '@/services/apiClient';
import { assetService, reportService } from '@/services/domainServices';

const reportTypes = [
  { value: 'ASSET_BREAKDOWN', label: 'Asset breakdown' },
  { value: 'EXPIRING_WARRANTIES', label: 'Expiring warranties' },
  { value: 'EXPIRING_LICENSES', label: 'Expiring licenses' },
];

export function Reports() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const [category, setCategory] = useState('');
  const [departmentId, setDepartment] = useState('');
  const [expirationDays, setExpirationDays] = useState(30);
  const [type, setType] = useState(reportTypes[0].value);
  const params = { category, departmentId, expirationDays };
  const query = useQuery({ queryKey: ['reports', params], queryFn: () => reportService.getSummary(params) });
  const categories = useQuery({ queryKey: ['asset-categories'], queryFn: assetService.getCategories });
  const departments = useQuery({ queryKey: ['departments', 'options'], queryFn: () => allOptions(departmentLookup), enabled: hasPermission('DEPARTMENT_READ') });
  const csv = useMutation({ mutationFn: ({ reportType, days }: { reportType: string; days: number }) => reportService.exportCsv(reportType, days),
    onSuccess: (blob, { reportType }) => downloadBlob(blob, `${reportType.toLowerCase().replaceAll('_', '-')}.csv`),
    onError: error => toast({ title: 'Export failed', description: extractErrorMessage(error), variant: 'error' }) });
  return <div className="space-y-6">
    <PageHeader title="Reports" description="Review inventory value, upcoming expirations and repair costs." actions={<>
      <Filter label="CSV report" all={false} value={type} items={reportTypes} onChange={setType} />
      <Button variant="outline" disabled={csv.isPending} onClick={() => csv.mutate({ reportType: type, days: expirationDays })}><Download size={16} /> Export CSV</Button>
    </>} />
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2">
        <Filter label="Categories" value={category} items={(categories.data ?? []).map(row => ({ value: row.code, label: row.name }))} onChange={setCategory} />
        {departments.data && <Filter label="Departments" value={departmentId} items={departments.data} onChange={setDepartment} />}
        <Filter label="Expiration window" value={String(expirationDays)} all={false}
          items={[7, 30, 60, 90].map(days => ({ value: String(days), label: `Next ${days} days` }))}
          onChange={days => setExpirationDays(Number(days))} />
      </div>
      <p className="text-xs text-muted-foreground">Category and department filters apply to asset purchase value. The date window applies to expiration counts and CSVs.</p>
    </Card>
    <QueryContent query={query}>{report => <>
      <Metrics items={[
        { label: 'Asset purchase value', value: formatCurrency(report.totalAssetPurchaseValue) },
        { label: 'Warranties expiring', value: report.upcomingWarrantyExpirations },
        { label: 'Licenses expiring', value: report.upcomingLicenseExpirations },
        { label: 'Completed repair costs', value: formatCurrency(report.maintenance.totalCompletedCost) },
      ]} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Assets by category"><Bars rows={report.assets.byCategory} /></Section>
        <Section title="Assets by status"><Bars rows={report.assets.byStatus} /></Section>
        <Section title="Assets by department"><Bars rows={report.assets.byDepartment} /></Section>
        <Section title="Assets by location"><Bars rows={report.assets.byLocation} /></Section>
        <Section title="Maintenance by status"><Bars rows={report.maintenance.byStatus} /></Section>
        <Section title="Open maintenance by priority"><Bars rows={report.maintenance.openByPriority} /></Section>
        <Section title="Software seats"><Bars rows={[
          { label: 'Allocated', count: report.licenses.allocatedSeats }, { label: 'Available', count: report.licenses.availableSeats },
        ]} /></Section>
        <Section title="Maintenance costs by category"><Card><RecordTable rows={report.maintenance.byCategory.map(row => ({ ...row, id: row.category }))} columns={[
          { label: 'Category', render: row => row.category }, { label: 'Records', render: row => row.count }, { label: 'Total cost', render: row => formatCurrency(row.totalCost) },
        ]} /></Card></Section>
      </div>
    </>}</QueryContent>
  </div>;
}
