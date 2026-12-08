import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Details, QueryContent, Section } from '@/components/Detail';
import { lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, SearchBox, numeric, optional, options, read, useListState, type Column, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/FormControls';
import { licenseStatuses, licenseTypes } from '@/lib/domain';
import { formatCurrency, formatDate } from '@/lib/utils';
import { licenseService } from '@/services/domainServices';
import type { LicenseAssignmentResponse, LicenseStatus, LicenseType, SoftwareLicenseResponse } from '@/types/api';

function licenseEditor(row?: SoftwareLicenseResponse): Editor {
  const canMaskText = CSS.supports('-webkit-text-security', 'disc');
  const fields: Field[] = [
    { name: 'softwareName', label: 'Software', value: row?.softwareName, required: true, maxLength: 150 },
    { name: 'softwareVendor', label: 'Vendor', value: row?.softwareVendor, required: true, maxLength: 150 },
    { name: 'licenseKey', label: row ? 'Replacement key' : 'License key',
      help: row ? 'Leave blank to keep the current key.' : undefined,
      render: id => <Input id={id} name="licenseKey" type={canMaskText ? 'text' : 'password'} maxLength={500}
        autoComplete="off" spellCheck={false} autoCapitalize="none" className="[-webkit-text-security:disc]" /> },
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
    return row ? licenseService.update(row.id, payload) : licenseService.create(payload);
  } };
}

const licenseColumns: Column<SoftwareLicenseResponse>[] = [
  { label: 'Software', render: row => <><Link className="font-medium text-primary hover:underline" to={`/licenses/${row.id}`}>{row.softwareName}</Link><div className="text-xs text-muted-foreground">{row.softwareVendor}</div></> },
  { label: 'Type', compact: 'detail', render: row => options([row.licenseType])[0].label },
  { label: 'Status', render: row => <StatusBadge value={row.status} /> },
  { label: 'Total seats', compact: 'detail', render: row => row.totalPurchasedSeats },
  { label: 'Allocated seats', compact: 'detail', render: row => row.allocatedSeats },
  { label: 'Available seats', render: row => <>{row.availableSeats}{row.lowSeats && <div className="text-xs font-medium text-amber-700 dark:text-amber-400">Low seats</div>}</> },
  { label: 'Expiration', render: row => <>{formatDate(row.expirationDate)}{row.expiringSoon && <div className="text-xs text-muted-foreground">Expiring soon</div>}</> },
];

export function Licenses() {
  const { hasPermission } = useAuth();
  const state = useListState();
  const [status, setStatus] = useState<LicenseStatus | ''>('');
  const [type, setType] = useState<LicenseType | ''>('');
  const [creating, setCreating] = useState(false);
  const [routeParams, setRouteParams] = useSearchParams();
  const available = routeParams.get('available') === 'true';
  const params = { page: state.page, search: state.search, status, licenseType: type, available: available || undefined };
  const query = useQuery({ queryKey: ['licenses', params], queryFn: () => licenseService.list(params) });
  return <>
    <PageHeader title="Software licenses" description="Track subscriptions, seat allocations and renewals."
      actions={hasPermission('LICENSE_WRITE') && <AddButton onClick={() => setCreating(true)}>Add license</AddButton>} />
    <Records query={query} columns={licenseColumns} onPageChange={state.setPage}
      toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search licenses" />}
      filterCount={[status, type, available].filter(Boolean).length}
      onClearFilters={() => { setStatus(''); setType(''); setRouteParams({}); state.setPage(0); }} filters={<>
      <Filter label="Seat availability" value={available ? 'available' : ''} items={[{ value: 'available', label: 'Available seats' }]}
        onChange={value => { setRouteParams(value ? { available: 'true' } : {}); state.setPage(0); }} />
      <Filter label="Statuses" value={status} items={options(licenseStatuses)} onChange={value => { setStatus(value as LicenseStatus | ''); state.setPage(0); }} />
      <Filter label="License types" value={type} items={options(licenseTypes)} onChange={value => { setType(value as LicenseType | ''); state.setPage(0); }} />
    </>} />
    {creating && <EditorDialog editor={licenseEditor()} close={() => setCreating(false)} />}
  </>;
}

export function LicenseDetail() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['license', id], queryFn: () => licenseService.getById(id) });
  return <QueryContent query={query}>{row => <LicenseRecord key={id} row={row} />}</QueryContent>;
}

function LicenseRecord({ row }: { row: SoftwareLicenseResponse }) {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<Editor>();
  const [showKey, setShowKey] = useState(false);
  const writable = hasPermission('LICENSE_ALLOCATE');
  const assignments = useQuery({ queryKey: ['license', row.id, 'allocations', page], queryFn: () => licenseService.getAssignments(row.id, page) });
  const columns: Column<LicenseAssignmentResponse>[] = [
    { label: 'Employee', render: allocation => hasPermission('EMPLOYEE_READ') ? <Link className="text-primary hover:underline" to={`/employees/${allocation.employeeId}`}>{allocation.employeeName}</Link> : allocation.employeeName },
    { label: 'Assigned', render: allocation => formatDate(allocation.assignedAt) },
    { label: 'Revoked', render: allocation => formatDate(allocation.revokedAt) },
    { label: 'Status', render: allocation => <StatusBadge value={allocation.status} /> },
    { label: 'Notes', render: allocation => allocation.notes ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', render: allocation => allocation.status === 'ACTIVE' && <Button size="sm" variant="outline" onClick={() => setEditor({
    title: 'Revoke seat', message: `Revoke ${row.softwareName} access for ${allocation.employeeName}?`, fields: [], destructive: true, label: 'Revoke seat',
    submit: () => licenseService.revoke(row.id, allocation.employeeId),
  })}>Revoke seat</Button> });
  const allocate: Editor = {
    title: 'Allocate license seat', label: 'Allocate seat',
    fields: [lookupField('employeeId', 'Employee', `license-eligible-employees:${row.id}`,
      (search, page) => licenseService.getEligibleEmployees(row.id, search, page), { required: true, waitForOptions: true }),
      { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 }],
    submit: data => licenseService.assign(row.id, read(data, 'employeeId'), optional(data, 'notes') ?? undefined),
  };
  return <div className="space-y-6">
    <Link className="text-sm text-primary hover:underline" to="/licenses">← Back to licenses</Link>
    <PageHeader title={row.softwareName} description={row.softwareVendor} actions={<>
      {hasPermission('LICENSE_WRITE') && <Button variant="outline" onClick={() => setEditor(licenseEditor(row))}>Edit license</Button>}
      {writable && hasPermission('EMPLOYEE_READ') && row.status === 'ACTIVE' && row.availableSeats > 0 &&
        <Button onClick={() => setEditor(allocate)}>Allocate seat</Button>}
    </>} />
    <Details entries={[
      ['Status', <StatusBadge value={row.status} />], ['Type', options([row.licenseType])[0].label],
      ['Seat allocation', `${row.allocatedSeats} allocated · ${row.availableSeats} available`],
      ['Purchase date', formatDate(row.purchaseDate)], ['Expiration', formatDate(row.expirationDate)], ['Renewal cost', formatCurrency(row.renewalCost)],
      ['License key', <span className="flex flex-wrap items-center gap-2"><code className="break-all">{showKey && row.licenseKey ? row.licenseKey : row.maskedLicenseKey ?? '—'}</code>
        {row.licenseKey && <Button size="sm" variant="outline" onClick={() => setShowKey(!showKey)}>{showKey ? 'Hide key' : 'Reveal key'}</Button>}</span>],
      ['Notes', row.notes],
    ]} />
    <Section title="Seat allocations"><Records query={assignments} columns={columns} onPageChange={setPage} /></Section>
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </div>;
}
