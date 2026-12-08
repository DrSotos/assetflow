import type { AssetCondition, AssetResponse, AssetStatus, AssignmentResponse, MaintenanceResponse } from '@/types/api';
import { assetConditions, assetStatuses } from '@/lib/domain';
import { downloadBlob, formatCurrency, formatDate } from '@/lib/utils';
import type { AssetListParams, AssetPayload } from '../domain-api';
import { type Column, type Editor, type Field, type PageLoader, type Workspace, action, allOptions, badge, link,
  lookupField, numeric, optional, options, read, records } from '../ui-model';

export const assignmentColumns: Column<AssignmentResponse>[] = [
  { label: 'Asset', show: row => link(`${row.assetTag} · ${row.assetName}`, `/assets/${row.assetId}`) },
  { label: 'Employee', show: row => link(row.employeeName, `/employees/${row.employeeId}`) },
  { label: 'Assigned', compact: 'detail', show: row => formatDate(row.assignmentDate) },
  { label: 'Expected return', compact: 'detail', show: row => formatDate(row.expectedReturnDate) },
  { label: 'Returned', compact: 'detail', show: row => formatDate(row.actualReturnDate) },
  { label: 'Status', show: row => badge(row.status) },
];

export const maintenanceColumns: Column<MaintenanceResponse>[] = [
  { label: 'Issue', show: row => link(row.issueTitle, `/maintenance/${row.id}`) },
  { label: 'Asset', show: row => link(row.assetTag, `/assets/${row.assetId}`) },
  { label: 'Reported', compact: 'detail', show: row => formatDate(row.reportedDate) },
  { label: 'Priority', show: row => badge(row.priority) },
  { label: 'Status', show: row => badge(row.status) },
];

function assetEditor(workspace: Workspace, row?: AssetResponse): Editor {
  const api = workspace.api.assetService;
  const fields: Field[] = [
    { name: 'assetTag', label: 'Asset tag', required: true, value: row?.assetTag, maxLength: 50 },
    { name: 'name', label: 'Name', required: true, value: row?.name, maxLength: 150 },
    { name: 'categoryId', label: 'Category', required: true, value: row?.categoryId,
      loadItems: () => api.getCategories().then(rows => rows.map(item => ({ value: item.id, label: item.name }))) },
    { name: 'condition', label: 'Condition', required: true, value: row?.condition ?? 'GOOD', items: options(assetConditions) },
    { name: 'manufacturer', label: 'Manufacturer', required: true, value: row?.manufacturer, maxLength: 100 },
    { name: 'model', label: 'Model', required: true, value: row?.model, maxLength: 120 },
    { name: 'serialNumber', label: 'Serial number', value: row?.serialNumber, maxLength: 120 },
    { name: 'supplier', label: 'Supplier', value: row?.supplier, maxLength: 150 },
    { name: 'purchaseDate', label: 'Purchase date', type: 'date', value: row?.purchaseDate },
    { name: 'purchasePrice', label: 'Purchase price', type: 'number', min: 0, step: 0.01, value: row?.purchasePrice },
    { name: 'warrantyExpirationDate', label: 'Warranty expiration', type: 'date', value: row?.warrantyExpirationDate },
  ];
  if (workspace.session.has('LOCATION_READ')) fields.push(lookupField('locationId', 'Location', workspace.lookups.location, {
    initial: row?.locationId ? { value: row.locationId, label: row.locationName ?? row.locationId } : undefined,
  }));
  fields.push({ name: 'notes', label: 'Notes', type: 'textarea', value: row?.notes, maxLength: 5000 });

  return {
    title: row ? 'Edit asset' : 'Add asset', fields,
    validate: data => {
      const purchase = read(data, 'purchaseDate');
      const warranty = read(data, 'warrantyExpirationDate');
      if (purchase && warranty && warranty < purchase) {
        return { field: 'warrantyExpirationDate', message: 'Warranty expiration cannot be earlier than the purchase date.' };
      }
      return undefined;
    },
    submit: data => {
      const payload: AssetPayload = {
        assetTag: read(data, 'assetTag'), name: read(data, 'name'), categoryId: read(data, 'categoryId'),
        manufacturer: read(data, 'manufacturer'), model: read(data, 'model'), condition: read(data, 'condition') as AssetCondition,
        serialNumber: optional(data, 'serialNumber'), supplier: optional(data, 'supplier'), purchaseDate: optional(data, 'purchaseDate'),
        purchasePrice: numeric(data, 'purchasePrice'), warrantyExpirationDate: optional(data, 'warrantyExpirationDate'),
        locationId: workspace.session.has('LOCATION_READ') ? optional(data, 'locationId') : row?.locationId, notes: optional(data, 'notes'),
      };
      return row ? api.update(row.id, payload) : api.create(payload);
    },
  };
}

export const assetsPage: PageLoader = async workspace => {
  const { session, lookups, api: { assetService } } = workspace;
  const [categories, departments, locations] = await Promise.all([
    assetService.getCategories(),
    session.has('DEPARTMENT_READ') ? allOptions(lookups.department) : [],
    session.has('LOCATION_READ') ? allOptions(lookups.location) : [],
  ]);
  const pathname = (id: string) => `/assets/${id}` + (workspace.router.url.includes('?') ? '?' + workspace.router.url.split('?')[1] : '');
  const columns: Column<AssetResponse>[] = [
    { label: 'Asset name', sort: 'name', show: row => link(row.name, pathname(row.id)) },
    { label: 'Asset tag', sort: 'assetTag', show: row => row.assetTag },
    { label: 'Category', compact: 'detail', show: row => row.categoryName },
    { label: 'Manufacturer', sort: 'manufacturer', compact: 'detail', show: row => row.manufacturer },
    { label: 'Model', sort: 'model', compact: 'detail', show: row => row.model },
    { label: 'Status', sort: 'status', show: row => badge(row.status) },
    { label: 'Condition', sort: 'condition', compact: 'detail', show: row => badge(row.condition) },
    { label: 'Assigned to', compact: 'detail', show: row => row.currentEmployeeName ?? '—' },
    { label: 'Location', compact: 'detail', show: row => row.locationName ?? '—' },
    { label: 'Warranty', sort: 'warrantyExpirationDate', compact: 'detail', show: row => formatDate(row.warrantyExpirationDate) },
    { label: 'Actions', compact: 'wide-only', show: row => link('View', pathname(row.id), undefined, `View ${row.name}`) },
  ];
  const filters = [
    { name: 'category', label: 'Categories', items: categories.map(row => ({ value: row.code, label: row.name })) },
    { name: 'status', label: 'Statuses', items: options(assetStatuses) },
    { name: 'condition', label: 'Conditions', items: options(assetConditions) },
  ];
  if (session.has('DEPARTMENT_READ')) filters.push({ name: 'departmentId', label: 'Departments', items: departments });
  if (session.has('LOCATION_READ')) filters.push({ name: 'locationId', label: 'Locations', items: locations });
  const criteria = (values: Record<string, string>): AssetListParams => ({
    search: values['search'], sort: values['sort'] || 'name,asc', category: values['category'],
    status: assetStatuses.find(value => value === values['status']),
    condition: assetConditions.find(value => value === values['condition']),
    departmentId: values['departmentId'], locationId: values['locationId'],
  });
  const exportCsv = () => {
    const values = Object.fromEntries(new URLSearchParams(workspace.router.url.split('?')[1] || ''));
    return workspace.run(() => assetService.exportCsv(criteria(values)).then(blob => downloadBlob(blob, 'assets.csv')));
  };
  return {
    title: 'Assets', description: 'Manage equipment, ownership and warranty coverage.',
    actions: [
      ...(session.has('ASSET_EXPORT') ? [action('Export CSV', exportCsv)] : []),
      ...(session.has('ASSET_WRITE') ? [action('Add asset', () => workspace.edit(assetEditor(workspace)), 'primary')] : []),
    ],
    table: records(columns, (values, page) => assetService.list({ ...criteria(values), page }), {
      search: 'Search assets', filters, defaults: { sort: 'name,asc' }, routeState: true, columnSettings: ['Model', 'Warranty'],
    }),
  };
};

export const assetPage: PageLoader = async (workspace, id, params) => {
  const { api: { assetService }, session } = workspace;
  const row = await assetService.getById(id);
  const writable = session.has('ASSET_WRITE');
  const listUrl = session.has('ASSET_READ') ? '/assets' + (params.size ? '?' + params.toString() : '') : '/my-equipment';
  return {
    title: row.name, description: row.assetTag, back: { label: '← Back to equipment', to: listUrl },
    actions: [
      ...(writable ? [action('Edit asset', () => workspace.edit(assetEditor(workspace, row)))] : []),
      ...(writable && !['ASSIGNED', 'IN_REPAIR'].includes(row.status) ? [action('Change status', () => workspace.edit({
        title: 'Change asset status', fields: [
          { name: 'status', label: 'New status', items: options(['AVAILABLE', 'RETIRED', 'LOST'].filter(value => value !== row.status)), required: true },
          { name: 'reason', label: 'Reason', type: 'textarea', maxLength: 1000 },
        ], submit: data => assetService.updateStatus(id, read(data, 'status') as AssetStatus, optional(data, 'reason') ?? undefined),
      }))] : []),
      ...(session.has('ASSET_DELETE') ? [action('Delete', () => workspace.edit({
        title: 'Delete asset', message: `Permanently delete ${row.assetTag} · ${row.name}?`,
        fields: [], label: 'Delete asset', destructive: true, submit: () => assetService.remove(id),
        done: () => workspace.router.navigateByUrl('/assets'),
      }), 'danger')] : []),
    ],
    details: [
      ['Status', badge(row.status)], ['Condition', badge(row.condition)], ['Category', row.categoryName],
      ['Manufacturer', row.manufacturer], ['Model', row.model], ['Serial number', row.serialNumber],
      ['Location', row.locationName], ['Assigned to', row.currentEmployeeName], ['Supplier', row.supplier],
      ['Purchase date', formatDate(row.purchaseDate)], ['Purchase price', formatCurrency(row.purchasePrice)],
      ['Warranty expiration', formatDate(row.warrantyExpirationDate) + (row.warrantyExpired ? ' · Expired' : row.warrantyExpiringSoon ? ' · Expiring soon' : '')],
      ['Notes', row.notes],
    ],
    sections: [
      ...(session.has('ASSIGNMENT_READ') ? [{ title: 'Assignment history',
        table: records(assignmentColumns.slice(1), (_, page) => assetService.getAssignments(id, page)) }] : []),
      ...(session.has('MAINTENANCE_READ') ? [{ title: 'Maintenance history',
        table: records(maintenanceColumns.filter(column => column.label !== 'Asset'), (_, page) => assetService.getMaintenance(id, page)) }] : []),
    ],
  };
};
