import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { useToast } from '@/app/ToastContext';
import { Details, QueryContent, Section } from '@/components/Detail';
import { allOptions, departmentLookup, locationLookup, lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, SearchBox, numeric, optional, options, read, useListState, type Column, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Feedback';
import { assetConditions, assetStatuses } from '@/lib/domain';
import { downloadBlob, formatCurrency, formatDate } from '@/lib/utils';
import { extractErrorMessage } from '@/services/apiClient';
import { assetService, type AssetPayload } from '@/services/domainServices';
import type { AssetCondition, AssetResponse, AssetStatus, AssignmentResponse, MaintenanceResponse } from '@/types/api';

function useAssetEditor(row?: AssetResponse) {
  const { hasPermission } = useAuth();
  const categories = useQuery({ queryKey: ['asset-categories'], queryFn: assetService.getCategories });
  const fields: Field[] = [
    { name: 'assetTag', label: 'Asset tag', required: true, value: row?.assetTag, maxLength: 50 },
    { name: 'name', label: 'Name', required: true, value: row?.name, maxLength: 150 },
    { name: 'categoryId', label: 'Category', required: true, value: row?.categoryId, loading: categories.isPending,
      error: categories.isError ? extractErrorMessage(categories.error) : undefined,
      items: categories.data?.map(item => ({ value: item.id, label: item.name })) ?? [] },
    { name: 'condition', label: 'Condition', required: true, value: row?.condition ?? 'GOOD', items: options(assetConditions) },
    { name: 'manufacturer', label: 'Manufacturer', required: true, value: row?.manufacturer, maxLength: 100 },
    { name: 'model', label: 'Model', required: true, value: row?.model, maxLength: 120 },
    { name: 'serialNumber', label: 'Serial number', value: row?.serialNumber, maxLength: 120 },
    { name: 'supplier', label: 'Supplier', value: row?.supplier, maxLength: 150 },
    { name: 'purchaseDate', label: 'Purchase date', type: 'date', value: row?.purchaseDate },
    { name: 'purchasePrice', label: 'Purchase price', type: 'number', min: 0, step: 0.01, value: row?.purchasePrice },
    { name: 'warrantyExpirationDate', label: 'Warranty expiration', type: 'date', value: row?.warrantyExpirationDate },
  ];
  if (hasPermission('LOCATION_READ')) fields.push(lookupField('locationId', 'Location', 'locations', locationLookup, {
    initial: row?.locationId ? { value: row.locationId, label: row.locationName ?? row.locationId } : undefined,
  }));
  fields.push({ name: 'notes', label: 'Notes', type: 'textarea', value: row?.notes, maxLength: 5000 });

  return { categories, editor: {
    title: row ? 'Edit asset' : 'Add asset', fields,
    validate: data => {
      const purchase = read(data, 'purchaseDate');
      const warranty = read(data, 'warrantyExpirationDate');
      if (purchase && warranty && warranty < purchase) {
        return { field: 'warrantyExpirationDate', message: 'Warranty expiration cannot be earlier than the purchase date.' };
      }
    },
    submit: (data: FormData) => {
      const payload: AssetPayload = {
        assetTag: read(data, 'assetTag'), name: read(data, 'name'), categoryId: read(data, 'categoryId'),
        manufacturer: read(data, 'manufacturer'), model: read(data, 'model'), condition: read(data, 'condition') as AssetCondition,
        serialNumber: optional(data, 'serialNumber'), supplier: optional(data, 'supplier'), purchaseDate: optional(data, 'purchaseDate'),
        purchasePrice: numeric(data, 'purchasePrice'), warrantyExpirationDate: optional(data, 'warrantyExpirationDate'),
        locationId: data.has('locationId') ? optional(data, 'locationId') : row?.locationId, notes: optional(data, 'notes'),
      };
      return row ? assetService.update(row.id, payload) : assetService.create(payload);
    },
  } satisfies Editor };
}

const assetColumns = (refreshingStatus: boolean): Column<AssetResponse>[] => [
  { label: 'Asset name', sort: 'name', render: row => <Link className="font-medium text-primary hover:underline" to={`/assets/${row.id}`}>{row.name}</Link> },
  { label: 'Asset tag', sort: 'assetTag', render: row => row.assetTag },
  { label: 'Category', compact: 'detail', render: row => row.categoryName },
  { label: 'Manufacturer', sort: 'manufacturer', compact: 'detail', render: row => row.manufacturer },
  { label: 'Model', sort: 'model', compact: 'detail', render: row => row.model },
  { label: 'Status', sort: 'status', render: row => <AssetStatusDisplay value={row.status} refreshing={refreshingStatus} /> },
  { label: 'Condition', sort: 'condition', compact: 'detail', render: row => <StatusBadge value={row.condition} /> },
  { label: 'Assigned to', compact: 'detail', render: row => row.currentEmployeeName ?? '—' },
  { label: 'Location', compact: 'detail', render: row => row.locationName ?? '—' },
  { label: 'Warranty', sort: 'warrantyExpirationDate', compact: 'detail', render: row => formatDate(row.warrantyExpirationDate) },
];

function AssetStatusDisplay({ value, refreshing }: { value: AssetStatus; refreshing: boolean }) {
  return refreshing ? <span role="status" className="text-muted-foreground">Updating status…</span> : <StatusBadge value={value} />;
}

export function Assets() {
  const { hasPermission } = useAuth();
  const state = useListState();
  const [sort, setSort] = useState('name,asc');
  const [status, setStatus] = useState<AssetStatus | ''>('');
  const [condition, setCondition] = useState<AssetCondition | ''>('');
  const [category, setCategory] = useState('');
  const [departmentId, setDepartment] = useState('');
  const [locationId, setLocation] = useState('');
  const [hidden, setHidden] = useState<string[]>(['Model', 'Warranty']);
  const [creating, setCreating] = useState(false);
  const { categories, editor } = useAssetEditor();
  const departments = useQuery({ queryKey: ['departments', 'options'], queryFn: () => allOptions(departmentLookup), enabled: hasPermission('DEPARTMENT_READ') });
  const locations = useQuery({ queryKey: ['locations', 'options'], queryFn: () => allOptions(locationLookup), enabled: hasPermission('LOCATION_READ') });
  const filters = { search: state.search, status, condition, category, departmentId, locationId, sort };
  const filterCount = [status, condition, category, departmentId, locationId].filter(Boolean).length;
  const query = useQuery({ queryKey: ['assets', state.page, filters], queryFn: () => assetService.list({ ...filters, page: state.page }) });
  const columns = assetColumns(query.isFetching || query.isPaused);
  const { toast } = useToast();
  const csv = useMutation({ mutationFn: () => assetService.exportCsv(filters), onSuccess: blob => downloadBlob(blob, 'assets.csv'),
    onError: error => toast({ title: 'Export failed', description: extractErrorMessage(error), variant: 'error' }) });
  return <>
    <PageHeader title="Assets" description="Manage equipment, ownership and warranty coverage." actions={<>
      {hasPermission('ASSET_EXPORT') && <Button variant="outline" disabled={csv.isPending} onClick={() => csv.mutate()}><Download size={16} /> Export CSV</Button>}
      {hasPermission('ASSET_WRITE') && <AddButton onClick={() => setCreating(true)}>Add asset</AddButton>}
    </>} />
    <Records query={query} columns={[...columns.filter(column => !hidden.includes(column.label)), {
      label: 'Actions', compact: 'wide-only', render: row => <Link className="text-sm font-medium text-primary hover:underline" aria-label={`View ${row.name}`} to={`/assets/${row.id}`}>View</Link>,
    }]} sort={sort}
      onSort={value => { setSort(value); state.setPage(0); }} onPageChange={state.setPage}
      toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search assets" />}
      filterCount={filterCount} onClearFilters={() => {
        setStatus(''); setCondition(''); setCategory(''); setDepartment(''); setLocation(''); state.setPage(0);
      }} filters={<>
        <Filter label="Categories" value={category} items={(categories.data ?? []).map(row => ({ value: row.code, label: row.name }))}
          onChange={value => { setCategory(value); state.setPage(0); }} />
        <Filter label="Statuses" value={status} items={options(assetStatuses)} onChange={value => { setStatus(value as AssetStatus | ''); state.setPage(0); }} />
        <Filter label="Conditions" value={condition} items={options(assetConditions)} onChange={value => { setCondition(value as AssetCondition | ''); state.setPage(0); }} />
        {departments.data && <Filter label="Departments" value={departmentId} items={departments.data} onChange={value => { setDepartment(value); state.setPage(0); }} />}
        {locations.data && <Filter label="Locations" value={locationId} items={locations.data} onChange={value => { setLocation(value); state.setPage(0); }} />}
        <details className="relative w-full sm:w-auto">
          <summary className="cursor-pointer rounded-md border px-3 py-2 text-sm">Columns</summary>
          <div className="mt-1 min-w-36 space-y-2 rounded-md border bg-card p-3 xl:absolute xl:right-0 xl:z-10 xl:shadow-lg">
            {columns.slice(1).map(column => <label key={column.label} className="flex items-center gap-2 whitespace-nowrap text-sm">
              <input type="checkbox" checked={!hidden.includes(column.label)} onChange={event => {
                const visible = event.target.checked;
                setHidden(previous => visible ? previous.filter(label => label !== column.label) : [...previous, column.label]);
              }} />{column.label}
            </label>)}
          </div>
        </details>
      </>} />
    {creating && <EditorDialog editor={editor} close={() => setCreating(false)} />}
  </>;
}

export const assignmentColumns: Column<AssignmentResponse>[] = [
  { label: 'Asset', render: row => <Link className="font-medium text-primary hover:underline" to={`/assets/${row.assetId}`}>{row.assetTag} · {row.assetName}</Link> },
  { label: 'Employee', render: row => <Link className="text-primary hover:underline" to={`/employees/${row.employeeId}`}>{row.employeeName}</Link> },
  { label: 'Assigned', compact: 'detail', render: row => formatDate(row.assignmentDate) },
  { label: 'Expected return', compact: 'detail', render: row => formatDate(row.expectedReturnDate) },
  { label: 'Returned', compact: 'detail', render: row => formatDate(row.actualReturnDate) },
  { label: 'Status', render: row => <StatusBadge value={row.status} /> },
];

export const maintenanceColumns: Column<MaintenanceResponse>[] = [
  { label: 'Issue', render: row => <Link className="font-medium text-primary hover:underline" to={`/maintenance/${row.id}`}>{row.issueTitle}</Link> },
  { label: 'Asset', render: row => <Link className="text-primary hover:underline" to={`/assets/${row.assetId}`}>{row.assetTag}</Link> },
  { label: 'Reported', compact: 'detail', render: row => formatDate(row.reportedDate) },
  { label: 'Priority', render: row => <StatusBadge value={row.priority} /> },
  { label: 'Status', render: row => <StatusBadge value={row.status} /> },
];

export function AssetDetail() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['asset', id], queryFn: () => assetService.getById(id) });
  return <QueryContent query={query}>{row => <AssetRecord key={id} row={row} refreshingStatus={query.isFetching || query.isPaused} />}</QueryContent>;
}

function AssetRecord({ row, refreshingStatus }: { row: AssetResponse; refreshingStatus: boolean }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [action, setAction] = useState<'edit' | 'status' | 'delete'>();
  const [assignPage, setAssignPage] = useState(0);
  const [repairPage, setRepairPage] = useState(0);
  const { editor } = useAssetEditor(row);
  const assignments = useQuery({ queryKey: ['asset', row.id, 'assignments', assignPage], queryFn: () => assetService.getAssignments(row.id, assignPage), enabled: auth.hasPermission('ASSIGNMENT_READ') });
  const maintenance = useQuery({ queryKey: ['asset', row.id, 'maintenance', repairPage], queryFn: () => assetService.getMaintenance(row.id, repairPage), enabled: auth.hasPermission('MAINTENANCE_READ') });
  const canChangeStatus = !refreshingStatus && !['ASSIGNED', 'IN_REPAIR'].includes(row.status);
  const statusEditor: Editor = { title: 'Change asset status', fields: [
    { name: 'status', label: 'New status', items: options(['AVAILABLE', 'RETIRED', 'LOST'].filter(value => value !== row.status)), required: true },
    { name: 'reason', label: 'Reason', type: 'textarea', maxLength: 1000 },
  ], submit: data => assetService.updateStatus(row.id, read(data, 'status') as AssetStatus, optional(data, 'reason') ?? undefined) };
  const deleteEditor: Editor = { title: 'Delete asset', message: `Permanently delete ${row.assetTag} · ${row.name}?`,
    fields: [], label: 'Delete asset', destructive: true, submit: () => assetService.remove(row.id) };
  return <div className="space-y-6">
    <Link className="text-sm text-primary hover:underline" to={auth.hasPermission('ASSET_READ') ? '/assets' : '/my-equipment'}>← Back to equipment</Link>
    <PageHeader title={row.name} description={row.assetTag} actions={<>
      {auth.hasPermission('ASSET_WRITE') && <Button variant="outline" onClick={() => setAction('edit')}>Edit asset</Button>}
      {auth.hasPermission('ASSET_WRITE') && canChangeStatus && <Button variant="outline" onClick={() => setAction('status')}>Change status</Button>}
      {auth.hasPermission('ASSET_DELETE') && <Button variant="destructive" onClick={() => setAction('delete')}>Delete</Button>}
    </>} />
    <Details entries={[
      ['Status', <AssetStatusDisplay value={row.status} refreshing={refreshingStatus} />], ['Condition', <StatusBadge value={row.condition} />], ['Category', row.categoryName],
      ['Manufacturer', row.manufacturer], ['Model', row.model], ['Serial number', row.serialNumber],
      ['Location', row.locationName], ['Assigned to', row.currentEmployeeName], ['Supplier', row.supplier],
      ['Purchase date', formatDate(row.purchaseDate)], ['Purchase price', formatCurrency(row.purchasePrice)],
      ['Warranty expiration', <>{formatDate(row.warrantyExpirationDate)}{row.warrantyExpired ? ' · Expired' : row.warrantyExpiringSoon ? ' · Expiring soon' : ''}</>],
      ['Notes', row.notes],
    ]} />
    {auth.hasPermission('ASSIGNMENT_READ') && <Section title="Assignment history"><Records query={assignments} columns={assignmentColumns.slice(1)} onPageChange={setAssignPage} /></Section>}
    {auth.hasPermission('MAINTENANCE_READ') && <Section title="Maintenance history"><Records query={maintenance} columns={maintenanceColumns.filter(column => column.label !== 'Asset')} onPageChange={setRepairPage} /></Section>}
    {action && <EditorDialog editor={action === 'edit' ? editor : action === 'status' ? statusEditor : deleteEditor}
      close={() => setAction(undefined)} onSaved={action === 'delete' ? () => navigate('/assets') : undefined} />}
  </div>;
}
