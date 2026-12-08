import { signal } from '@angular/core';
import type { LicenseAssignmentResponse, LicenseStatus, LicenseType, SoftwareLicenseResponse } from '@/types/api';
import { licenseStatuses, licenseTypes } from '@/lib/domain';
import { formatCurrency, formatDate } from '@/lib/utils';
import { action, badge, link, options, records, type Column, type PageLoader } from '../ui-model';
import { lookupField, numeric, optional, read, type Editor, type Field } from '../forms/editor-model';
import type { Workspace } from '../workspace';

function licenseEditor(workspace: Workspace, row?: SoftwareLicenseResponse): Editor {
  const fields: Field[] = [
    { name: 'softwareName', label: 'Software', value: row?.softwareName, required: true, maxLength: 150 },
    { name: 'softwareVendor', label: 'Vendor', value: row?.softwareVendor, required: true, maxLength: 150 },
    { name: 'licenseKey', label: row ? 'Replacement key' : 'License key', masked: true, autoComplete: 'off', maxLength: 500,
      help: row ? 'Leave blank to keep the current key.' : undefined },
    { name: 'licenseType', label: 'License type', value: row?.licenseType ?? 'SUBSCRIPTION', items: options(licenseTypes), required: true },
    { name: 'totalPurchasedSeats', label: 'Purchased seats', value: row?.totalPurchasedSeats ?? 1, type: 'number', min: Math.max(1, row?.allocatedSeats ?? 0), step: 1, required: true },
    { name: 'status', label: 'Status', value: row?.status ?? 'ACTIVE', items: options(licenseStatuses), required: true },
    { name: 'purchaseDate', label: 'Purchase date', value: row?.purchaseDate, type: 'date', required: true },
    { name: 'expirationDate', label: 'Expiration date', value: row?.expirationDate, type: 'date' },
    { name: 'renewalCost', label: 'Renewal cost', value: row?.renewalCost, type: 'number', min: 0, step: 0.01 },
    { name: 'notes', label: 'Notes', value: row?.notes, type: 'textarea', maxLength: 5000 },
  ];
  return { title: row ? 'Edit license' : 'Add license', fields, submit: data => {
    const payload = {
      softwareName: read(data, 'softwareName'), softwareVendor: read(data, 'softwareVendor'), licenseKey: optional(data, 'licenseKey'),
      licenseType: read(data, 'licenseType') as LicenseType, totalPurchasedSeats: Number(read(data, 'totalPurchasedSeats')),
      status: read(data, 'status') as LicenseStatus, purchaseDate: read(data, 'purchaseDate'), expirationDate: optional(data, 'expirationDate'),
      renewalCost: numeric(data, 'renewalCost'), notes: optional(data, 'notes'),
    };
    return row ? workspace.api.licenseService.update(row.id, payload) : workspace.api.licenseService.create(payload);
  } };
}

const licenseColumns: Column<SoftwareLicenseResponse>[] = [
  { label: 'Software', show: row => link(row.softwareName, `/licenses/${row.id}`, row.softwareVendor) },
  { label: 'Type', compact: 'detail', show: row => options([row.licenseType])[0].label },
  { label: 'Status', show: row => badge(row.status) },
  { label: 'Total seats', compact: 'detail', show: row => row.totalPurchasedSeats },
  { label: 'Allocated seats', compact: 'detail', show: row => row.allocatedSeats },
  { label: 'Available seats', show: row => ({ text: row.availableSeats, secondary: row.lowSeats ? 'Low seats' : undefined }) },
  { label: 'Expiration', show: row => ({ text: formatDate(row.expirationDate), secondary: row.expiringSoon ? 'Expiring soon' : undefined }) },
];

export const licensesPage: PageLoader = workspace => ({
  title: 'Software licenses', description: 'Track subscriptions, seat allocations and renewals.',
  actions: workspace.session.has('LICENSE_WRITE') ? [action('Add license', () => workspace.edit(licenseEditor(workspace)), 'primary')] : [],
  table: records(licenseColumns, (query, page) => workspace.api.licenseService.list({
    page, search: query.search, status: query['status'] as LicenseStatus | '', licenseType: query['licenseType'] as LicenseType | '',
    available: query['available'] === 'true' || undefined,
  }), {
    search: 'Search licenses', routeState: true,
    filters: [
      { name: 'available', label: 'Seat availability', items: [{ value: 'true', label: 'Available seats' }] },
      { name: 'status', label: 'Statuses', items: options(licenseStatuses) },
      { name: 'licenseType', label: 'License types', items: options(licenseTypes) },
    ],
  }),
});

export const licensePage: PageLoader = async (workspace, id) => {
  const { session, api: { licenseService } } = workspace;
  const row = await licenseService.getById(id);
  const writable = session.has('LICENSE_ALLOCATE');
  const revealed = signal(false);
  const columns: Column<LicenseAssignmentResponse>[] = [
    { label: 'Employee', show: item => session.has('EMPLOYEE_READ') ? link(item.employeeName, `/employees/${item.employeeId}`) : item.employeeName },
    { label: 'Assigned', show: item => formatDate(item.assignedAt) },
    { label: 'Revoked', show: item => formatDate(item.revokedAt) },
    { label: 'Status', show: item => badge(item.status) },
    { label: 'Notes', show: item => item.notes ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', show: item => item.status !== 'ACTIVE' ? null : { actions: [
    action('Revoke seat', () => workspace.edit({
      title: 'Revoke seat', message: `Revoke ${row.softwareName} access for ${item.employeeName}?`,
      fields: [], destructive: true, label: 'Revoke seat', submit: () => licenseService.revoke(id, item.employeeId),
    })),
  ] } });
  const allocate = action('Allocate seat', () => workspace.edit({
    title: 'Allocate license seat', label: 'Allocate seat',
    fields: [lookupField('employeeId', 'Employee', (search, page) => licenseService.getEligibleEmployees(id, search, page),
      { required: true, waitForOptions: true }),
      { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 }],
    submit: data => licenseService.assign(id, read(data, 'employeeId'), optional(data, 'notes') ?? undefined),
  }), 'primary');
  return {
    title: row.softwareName, description: row.softwareVendor, back: { label: '← Back to licenses', to: '/licenses' },
    actions: [
      ...(session.has('LICENSE_WRITE') ? [action('Edit license', () => workspace.edit(licenseEditor(workspace, row)))] : []),
      ...(writable && session.has('EMPLOYEE_READ') && row.status === 'ACTIVE' && row.availableSeats > 0 ? [allocate] : []),
    ],
    details: [
      ['Status', badge(row.status)], ['Type', options([row.licenseType])[0].label],
      ['Seat allocation', `${row.allocatedSeats} allocated · ${row.availableSeats} available`],
      ['Purchase date', formatDate(row.purchaseDate)], ['Expiration', formatDate(row.expirationDate)], ['Renewal cost', formatCurrency(row.renewalCost)],
      ['License key', { code: true, text: () => revealed() && row.licenseKey ? row.licenseKey : row.maskedLicenseKey ?? '—',
        actions: () => row.licenseKey ? [action(revealed() ? 'Hide key' : 'Reveal key', () => revealed.update(value => !value))] : [] }],
      ['Notes', row.notes],
    ],
    sections: [{ title: 'Seat allocations', table: records(columns, (_, page) => licenseService.getAssignments(id, page)) }],
  };
};
