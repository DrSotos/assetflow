import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Details, QueryContent } from '@/components/Detail';
import { assetLookup, lookupField, technicianLookup } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, numeric, optional, options, read, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Feedback';
import { assetConditions, maintenancePriorities, maintenanceStatuses } from '@/lib/domain';
import { formatCurrency, formatDate } from '@/lib/utils';
import { maintenanceService } from '@/services/domainServices';
import type { AssetCondition, MaintenancePriority, MaintenanceResponse, MaintenanceStatus } from '@/types/api';
import { maintenanceColumns } from './Assets';

function useMaintenanceEditor(row?: MaintenanceResponse): Editor {
  const { user, hasPermission } = useAuth();
  const fields: Field[] = [
    { name: 'issueTitle', label: 'Issue title', required: true, value: row?.issueTitle, maxLength: 200 },
    { name: 'priority', label: 'Priority', required: true, items: options(maintenancePriorities), value: row?.priority ?? 'MEDIUM' },
    { name: 'issueDescription', label: 'Description', required: true, value: row?.issueDescription, type: 'textarea', maxLength: 5000 },
    { name: 'repairProvider', label: 'Repair provider', value: row?.repairProvider, maxLength: 150 },
    { name: 'repairCost', label: 'Repair cost', value: row?.repairCost, type: 'number', min: 0, step: 0.01 },
  ];
  if (!row) {
    fields.unshift(lookupField('assetId', 'Asset', 'assets', assetLookup(), { required: true }));
    fields.push({ name: 'reportedDate', label: 'Reported date', type: 'date' });
  } else {
    fields.push({ name: 'startDate', label: 'Start date', value: row.startDate, type: 'date' });
    fields.push({ name: 'resolutionNotes', label: 'Resolution notes', value: row.resolutionNotes, type: 'textarea', maxLength: 5000 });
  }
  if (hasPermission('MAINTENANCE_ASSIGN')) fields.push(lookupField('assignedTechnicianId', 'Technician', 'technicians', technicianLookup, {
    initial: row?.assignedTechnicianId ? { value: row.assignedTechnicianId, label: row.assignedTechnicianUsername ?? row.assignedTechnicianId } : undefined,
  }));
  else if (user) {
    const technicians = [{ value: user.id, label: `Assign to me (${user.username})` }];
    if (row?.assignedTechnicianId && row.assignedTechnicianId !== user.id) {
      technicians.unshift({ value: row.assignedTechnicianId, label: row.assignedTechnicianUsername ?? row.assignedTechnicianId });
    }
    fields.push({ name: 'assignedTechnicianId', label: 'Technician', value: row?.assignedTechnicianId, items: technicians });
  }
  return { title: row ? 'Edit maintenance record' : 'Report maintenance issue', fields, submit: data => {
    const common = {
      issueTitle: read(data, 'issueTitle'), issueDescription: read(data, 'issueDescription'), priority: read(data, 'priority') as MaintenancePriority,
      assignedTechnicianId: optional(data, 'assignedTechnicianId'), repairProvider: optional(data, 'repairProvider'), repairCost: numeric(data, 'repairCost'),
    };
    return row ? maintenanceService.update(row.id, {
      ...common, startDate: optional(data, 'startDate'), resolutionNotes: optional(data, 'resolutionNotes'),
    }) : maintenanceService.create({ ...common, assetId: read(data, 'assetId'), reportedDate: optional(data, 'reportedDate') ?? undefined });
  } };
}

export function Maintenance() {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<MaintenanceStatus | ''>('');
  const [priority, setPriority] = useState<MaintenancePriority | ''>('');
  const [creating, setCreating] = useState(false);
  const editor = useMaintenanceEditor();
  const query = useQuery({ queryKey: ['maintenance', page, status, priority], queryFn: () => maintenanceService.list({ page, status, priority }) });
  return <>
    <PageHeader title="Maintenance" description="Track repair requests, progress and costs." actions={hasPermission('MAINTENANCE_WRITE') &&
      <AddButton onClick={() => setCreating(true)}>Report issue</AddButton>} />
    <Records query={query} columns={maintenanceColumns} onPageChange={setPage}
      filterCount={[status, priority].filter(Boolean).length} onClearFilters={() => { setStatus(''); setPriority(''); setPage(0); }} filters={<>
      <Filter label="Statuses" value={status} items={options(maintenanceStatuses)} onChange={value => { setStatus(value as MaintenanceStatus | ''); setPage(0); }} />
      <Filter label="Priorities" value={priority} items={options(maintenancePriorities)} onChange={value => { setPriority(value as MaintenancePriority | ''); setPage(0); }} />
    </>} />
    {creating && <EditorDialog editor={editor} close={() => setCreating(false)} />}
  </>;
}

export function MaintenanceDetail() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['maintenance', id], queryFn: () => maintenanceService.getById(id) });
  return <QueryContent query={query}>{row => <MaintenanceRecord key={id} row={row} />}</QueryContent>;
}

function MaintenanceRecord({ row }: { row: MaintenanceResponse }) {
  const { user, hasPermission } = useAuth();
  const [action, setAction] = useState<Editor>();
  const edit = useMaintenanceEditor(row);
  const open = ['REPORTED', 'IN_PROGRESS'].includes(row.status);
  const canEdit = open && hasPermission('MAINTENANCE_ASSIGN');
  const canProgress = open && hasPermission('MAINTENANCE_PROGRESS')
    && (hasPermission('MAINTENANCE_READ_ALL') || row.assignedTechnicianId === user?.id);
  const changeStatus = (status: MaintenanceStatus, title: string, message: string): Editor => ({
    title, message, label: title, fields: [], destructive: status === 'CANCELLED', submit: () => maintenanceService.updateStatus(row.id, status),
  });
  const complete: Editor = {
    title: 'Complete repair', label: 'Complete repair', fields: [
      { name: 'completionDate', label: 'Completion date', type: 'date' },
      { name: 'postRepairCondition', label: 'Post-repair condition', items: options(assetConditions), required: true },
      { name: 'repairCost', label: 'Repair cost', type: 'number', min: 0, step: 0.01, value: row.repairCost },
      { name: 'resolutionNotes', label: 'Resolution notes', type: 'textarea', maxLength: 5000, value: row.resolutionNotes },
    ],
    submit: data => maintenanceService.complete(row.id, {
      completionDate: optional(data, 'completionDate') ?? undefined, repairCost: numeric(data, 'repairCost'),
      postRepairCondition: read(data, 'postRepairCondition') as AssetCondition, resolutionNotes: optional(data, 'resolutionNotes'),
    }),
  };
  return <div className="space-y-6">
    <Link className="text-sm text-primary hover:underline" to="/maintenance">← Back to maintenance</Link>
    <PageHeader title={row.issueTitle} actions={<>
      {canEdit && <Button variant="outline" onClick={() => setAction(edit)}>Edit issue</Button>}
      {canProgress && <>
      {row.status === 'REPORTED' && <Button variant="outline" onClick={() => setAction(changeStatus('IN_PROGRESS', 'Start repair', 'Move this issue to in progress?'))}>Start repair</Button>}
      <Button variant="outline" onClick={() => setAction(changeStatus('CANCELLED', 'Cancel repair', 'Close this issue as cancelled?'))}>Cancel repair</Button>
      <Button onClick={() => setAction(complete)}>Complete repair</Button>
      </>}
    </>} />
    <Details entries={[
      ['Asset', <Link className="text-primary hover:underline" to={`/assets/${row.assetId}`}>{row.assetTag} · {row.assetName}</Link>],
      ['Status', <StatusBadge value={row.status} />], ['Priority', <StatusBadge value={row.priority} />],
      ['Technician', row.assignedTechnicianUsername], ['Reported by', row.reportedByUsername], ['Reported', formatDate(row.reportedDate)],
      ['Started', formatDate(row.startDate)], ['Completed', formatDate(row.completionDate)], ['Repair provider', row.repairProvider],
      ['Repair cost', formatCurrency(row.repairCost)], ['Post-repair condition', row.postRepairCondition], ['Description', row.issueDescription],
      ['Resolution', row.resolutionNotes],
    ]} />
    {action && <EditorDialog editor={action} close={() => setAction(undefined)} />}
  </div>;
}
