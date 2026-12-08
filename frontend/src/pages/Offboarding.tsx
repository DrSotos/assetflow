import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Details, QueryContent, Section } from '@/components/Detail';
import { EditorDialog, PageHeader, read, type Editor } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { EmptyState, StatusBadge } from '@/components/ui/Feedback';
import { formatDate } from '@/lib/utils';
import { licenseService, offboardingService, type OffboardingChecklist } from '@/services/domainServices';
import { assignmentEditor } from './Assignments';

export function useOffboarding(employeeId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['offboarding', employeeId],
    queryFn: () => offboardingService.review(employeeId),
    enabled,
    refetchInterval: 30_000,
  });
}

export function OffboardingProfile({ checklist, mayStart }: { checklist: OffboardingChecklist; mayStart: boolean }) {
  const { hasPermission } = useAuth();
  const [editor, setEditor] = useState<Editor>();
  const manages = hasPermission('OFFBOARDING_MANAGE');
  const canStart = manages && mayStart && (!checklist.id || checklist.cancelledAt);
  const canCancel = manages && checklist.id && !checklist.cancelledAt && !checklist.cutoffAt
    && checklist.departureDate! > checklist.businessDate;
  if (!checklist.id && !canStart) return null;
  return <Section title="Offboarding">
    {manages && <Details entries={[
      ['Linked account', checklist.account ? `${checklist.account.username} (${checklist.account.enabled ? 'enabled' : 'disabled'})` : 'No linked account'],
      ['Account action', 'AssetFlow disables access on the departure date'],
    ]} />}
    <Checklist row={checklist} setEditor={setEditor} />
    <div className="flex flex-wrap gap-2">
      {canStart && <Button onClick={() => setEditor({
        title: 'Start offboarding', label: 'Schedule offboarding', review: true, reviewTitle: 'Review offboarding',
        fields: [{ name: 'departureDate', label: 'Departure date', type: 'date', required: true }],
        message: 'A departure date of today or earlier applies the access cutoff immediately.',
        submit: data => offboardingService.start(checklist.employeeId, read(data, 'departureDate')),
      })}>Start offboarding</Button>}
      {canCancel && <Button variant="outline" onClick={() => setEditor({
        title: 'Cancel offboarding', fields: [], destructive: true, label: 'Cancel offboarding',
        message: 'Cancel the scheduled departure and access cutoff?',
        submit: () => offboardingService.cancel(checklist.employeeId, checklist.id!),
      })}>Cancel offboarding</Button>}
    </div>
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </Section>;
}

function Checklist({ row, setEditor }: { row: OffboardingChecklist; setEditor: (editor: Editor) => void }) {
  const { hasPermission } = useAuth();
  const status = row.cancelledAt ? 'CANCELLED' : row.completedAt ? 'COMPLETED'
    : row.cutoffAt ? 'ACCESS_CUTOFF' : row.id ? 'SCHEDULED' : 'REVIEW';
  return <div className="space-y-3">
    {row.id && <Details entries={[
      ['Departure date', formatDate(row.departureDate)],
      ['Offboarding status', <StatusBadge value={status} />],
    ]} />}
    <h3 className="text-sm font-semibold">Outstanding equipment · IT</h3>
    {row.equipment.length ? <ul className="divide-y rounded-lg border bg-card">
      {row.equipment.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm [overflow-wrap:anywhere]">
        <Link className="text-primary hover:underline" to={`/assets/${item.resourceId}`}>{item.label}</Link>
        {hasPermission('EQUIPMENT_ASSIGN') && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditor(assignmentEditor('return', {
            id: item.id, assetName: item.label, employeeId: row.employeeId, employeeName: row.employeeName,
          }))}>Return</Button>
          <Button size="sm" variant="outline" onClick={() => setEditor(assignmentEditor('transfer', {
            id: item.id, assetName: item.label, employeeId: row.employeeId, employeeName: row.employeeName,
          }))}>Transfer</Button>
        </div>}
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">No outstanding equipment.</p>}
    <h3 className="text-sm font-semibold">Outstanding license seats · IT</h3>
    {row.licenses.length ? <ul className="divide-y rounded-lg border bg-card">
      {row.licenses.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm [overflow-wrap:anywhere]">
        <Link className="text-primary hover:underline" to={`/licenses/${item.resourceId}`}>{item.label}</Link>
        {hasPermission('LICENSE_ALLOCATE') && <Button size="sm" variant="outline" onClick={() => setEditor({
          title: 'Revoke seat', message: `Revoke ${item.label} access for ${row.employeeName}?`, fields: [],
          label: 'Revoke seat', destructive: true, submit: () => licenseService.revoke(item.resourceId, row.employeeId),
        })}>Revoke seat</Button>}
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">No outstanding license seats.</p>}
  </div>;
}

export function OffboardingQueue() {
  const [editor, setEditor] = useState<Editor>();
  const query = useQuery({ queryKey: ['offboarding', 'queue'], queryFn: offboardingService.queue, refetchInterval: 30_000 });
  return <div className="space-y-6">
    <PageHeader title="Offboarding queue" description="Review equipment returns, transfers and license revocations." />
    <QueryContent query={query}>{rows => rows.length ? rows.map(row => <Section key={row.id} title={row.employeeName}>
      <Link className="text-sm text-primary hover:underline" to={`/employees/${row.employeeId}`}>View employee profile</Link>
      <Checklist row={row} setEditor={setEditor} />
    </Section>) : <EmptyState title="No open offboarding" description="Scheduled departures and open obligations will appear here." />}</QueryContent>
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </div>;
}
