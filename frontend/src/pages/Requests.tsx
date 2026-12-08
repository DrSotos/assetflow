import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Details, QueryContent } from '@/components/Detail';
import { assetLookup, availableLicenseLookup, lookupField } from '@/components/Lookup';
import { EditorDialog, Filter, PageHeader, Records, optional, options, read, type Column, type Editor } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Feedback';
import { formatDate } from '@/lib/utils';
import { requestService, type ItRequest, type ItRequestStatus, type ResourceKind } from '@/services/domainServices';
import type { AssetResponse } from '@/types/api';

const statuses: ItRequestStatus[] = ['PENDING', 'ACCEPTED', 'APPROVED', 'REJECTED', 'FULFILLED'];

export function ReportProblemButton({ assets }: { assets: AssetResponse[] }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const submit = async (data: FormData) => {
    const created = await requestService.report({
      assetId: read(data, 'assetId'), title: read(data, 'title'), description: read(data, 'description'),
    });
    navigate(`/requests/${created.id}`);
  };
  return <>
    <Button variant="outline" disabled={!assets.length} onClick={() => setOpen(true)}>Report a problem</Button>
    {open && <EditorDialog close={() => setOpen(false)} editor={{
      title: 'Report a problem', label: 'Submit report',
      fields: [
        { name: 'assetId', label: 'Assigned equipment', required: true,
          items: assets.map(asset => ({ value: asset.id, label: `${asset.assetTag} · ${asset.name}` })) },
        { name: 'title', label: 'Problem title', required: true, maxLength: 200 },
        { name: 'description', label: 'Describe the problem', required: true, type: 'textarea', maxLength: 5000 },
      ], submit,
    }} />}
  </>;
}

export function RequestResourceButton() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return <>
    <Button onClick={() => setOpen(true)}>Request equipment or software</Button>
    {open && <EditorDialog close={() => setOpen(false)} editor={{
      title: 'Request equipment or software', label: 'Submit request',
      fields: [
        { name: 'kind', label: 'Request type', required: true, items: options(['EQUIPMENT', 'SOFTWARE']) },
        { name: 'title', label: 'What do you need?', required: true, maxLength: 200 },
        { name: 'description', label: 'Reason and requirements', required: true, type: 'textarea', maxLength: 5000 },
      ],
      submit: async data => {
        const created = await requestService.resource({
          kind: read(data, 'kind') as ResourceKind,
          title: read(data, 'title'), description: read(data, 'description'),
        });
        navigate(`/requests/${created.id}`);
      },
    }} />}
  </>;
}

const kindLabels = { PROBLEM: 'Equipment problem', EQUIPMENT: 'Equipment request', SOFTWARE: 'Software request' };

export function Requests() {
  const { hasPermission } = useAuth();
  const triage = hasPermission('REQUEST_TRIAGE');
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<ItRequestStatus | ''>('');
  const query = useQuery({ queryKey: ['requests', page, status], queryFn: () => requestService.list(page, status),
    refetchInterval: 30_000 });
  const columns: Column<ItRequest>[] = [
    { label: 'Request', render: row => <Link className="font-medium text-primary hover:underline" to={`/requests/${row.id}`}>{row.title}</Link> },
    ...(triage ? [{ label: 'Employee', render: (row: ItRequest) => row.employeeName }] : []),
    { label: 'Type', render: row => kindLabels[row.kind] },
    { label: 'Status', render: row => <StatusBadge value={row.status} /> },
    { label: 'Repair progress', render: row => row.maintenanceStatus ? <StatusBadge value={row.maintenanceStatus} /> : '—' },
    { label: 'Submitted', render: row => formatDate(row.createdAt) },
  ];
  return <>
    <PageHeader title={triage ? 'IT requests' : 'My requests'}
      actions={hasPermission('REQUEST_SUBMIT') && <RequestResourceButton />} />
    <Records query={query} columns={columns} onPageChange={setPage} toolbar={
      <Filter label="Request status" value={status} items={options(statuses)}
        onChange={value => { setStatus(value as ItRequestStatus | ''); setPage(0); }} />
    } />
  </>;
}

export function RequestDetail() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['requests', id], queryFn: () => requestService.get(id), refetchInterval: 30_000 });
  return <QueryContent query={query}>{row => <RequestRecord key={id} row={row} />}</QueryContent>;
}

function RequestRecord({ row }: { row: ItRequest }) {
  const { hasPermission } = useAuth();
  const [editor, setEditor] = useState<Editor>();
  const triage = hasPermission('REQUEST_TRIAGE');
  const problem = row.kind === 'PROBLEM';
  const equipment = row.kind === 'EQUIPMENT';
  const mayFulfill = triage && row.status === 'APPROVED'
    && hasPermission(equipment ? 'EQUIPMENT_ASSIGN' : 'LICENSE_ALLOCATE');
  const acceptLabel = problem ? 'Accept report' : 'Approve request';
  const rejectLabel = problem ? 'Reject report' : 'Reject request';
  function decision(accepted: boolean): Editor {
    const title = accepted ? acceptLabel : rejectLabel;
    return {
      title, label: title, destructive: !accepted,
      message: accepted
        ? (problem ? 'Accept this report and open a maintenance ticket?' : 'Approve the request for fulfillment?')
        : undefined,
      fields: accepted && problem ? [] : [{ name: 'reason', label: 'Reason', required: true, type: 'textarea', maxLength: 1000 }],
      submit: data => requestService.decide(row.id, accepted, optional(data, 'reason')),
    };
  }
  const fulfillment: Editor = {
    title: 'Fulfill request', label: equipment ? 'Assign equipment' : 'Allocate seat', review: true, reviewTitle: 'Review fulfillment',
    fields: [
      lookupField('resourceId', equipment ? 'Available asset' : 'Available license seat',
        equipment ? 'available-assets' : 'available-license-seats',
        equipment ? assetLookup('AVAILABLE') : availableLicenseLookup, { required: true, waitForOptions: true }),
      ...(equipment ? [{ name: 'expectedReturnDate', label: 'Expected return date', type: 'date' as const }] : []),
      { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 },
    ],
    submit: data => requestService.fulfill(row.id, {
      resourceId: read(data, 'resourceId'), expectedReturnDate: optional(data, 'expectedReturnDate'), notes: optional(data, 'notes'),
    }),
  };
  return <div className="space-y-6">
    <Link className="text-sm text-primary hover:underline" to="/requests">Back to requests</Link>
    <PageHeader title={row.title} description={kindLabels[row.kind]} actions={<>
      {triage && row.status === 'PENDING' && <>
        {!problem && <Link className="inline-flex h-9 items-center rounded-md border bg-card px-4 text-sm font-medium hover:bg-muted"
          to={equipment ? '/assets?status=AVAILABLE' : '/licenses?available=true'}>Check availability</Link>}
        <Button variant="outline" onClick={() => setEditor(decision(false))}>{rejectLabel}</Button>
        <Button onClick={() => setEditor(decision(true))}>{acceptLabel}</Button>
      </>}
      {mayFulfill && <Button onClick={() => setEditor(fulfillment)}>Fulfill request</Button>}
    </>} />
    <Details entries={[
      ['Status', <StatusBadge value={row.status} />], ['Submitted', formatDate(row.createdAt)],
      ['Employee', row.employeeName],
      ['Equipment', row.assetId && triage ? <Link className="text-primary hover:underline" to={`/assets/${row.assetId}`}>{row.assetTag}</Link> : row.assetTag],
      ['Description', row.description], ['Decision reason', row.decisionReason],
      ...(row.fulfilledWith ? [['Fulfilled with', row.fulfilledWith] as [string, string]] : []),
      ...(row.maintenanceStatus ? [['Repair progress', <StatusBadge value={row.maintenanceStatus} />] as [string, React.ReactNode]] : []),
      ...(row.maintenanceId && hasPermission('MAINTENANCE_READ_ALL')
        ? [['Maintenance', <Link className="text-primary hover:underline" to={`/maintenance/${row.maintenanceId}`}>View maintenance ticket</Link>] as [string, React.ReactNode]] : []),
    ]} />
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </div>;
}
