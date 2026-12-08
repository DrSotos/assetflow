import type { AssetCondition, MaintenancePriority, MaintenanceResponse, MaintenanceStatus } from '@/types/api';
import { assetConditions, maintenancePriorities, maintenanceStatuses } from '@/lib/domain';
import { formatCurrency, formatDate } from '@/lib/utils';
import { action, badge, link, options, records, type PageLoader, type Column } from '../ui-model';
import { lookupField, numeric, optional, read, type Editor, type Field } from '../forms/editor-model';
import type { Workspace } from '../workspace';

export const maintenanceColumns: Column<MaintenanceResponse>[] = [
  { label: 'Issue', show: row => link(row.issueTitle, `/maintenance/${row.id}`) },
  { label: 'Asset', show: row => link(row.assetTag, `/assets/${row.assetId}`) },
  { label: 'Reported', compact: 'detail', show: row => formatDate(row.reportedDate) },
  { label: 'Priority', show: row => badge(row.priority) },
  { label: 'Status', show: row => badge(row.status) },
];

function maintenanceEditor(workspace: Workspace, row?: MaintenanceResponse): Editor {
  const { session, lookups, api: { maintenanceService } } = workspace;
  const user = session.user();
  const fields: Field[] = [
    { name: 'issueTitle', label: 'Issue title', required: true, value: row?.issueTitle, maxLength: 200 },
    { name: 'priority', label: 'Priority', required: true, items: options(maintenancePriorities), value: row?.priority ?? 'MEDIUM' },
    { name: 'issueDescription', label: 'Description', required: true, value: row?.issueDescription, type: 'textarea', maxLength: 5000 },
    { name: 'repairProvider', label: 'Repair provider', value: row?.repairProvider, maxLength: 150 },
    { name: 'repairCost', label: 'Repair cost', value: row?.repairCost, type: 'number', min: 0, step: 0.01 },
  ];
  if (!row) {
    fields.unshift(lookupField('assetId', 'Asset', lookups.asset(), { required: true }));
    fields.push({ name: 'reportedDate', label: 'Reported date', type: 'date' });
  } else {
    fields.push({ name: 'startDate', label: 'Start date', value: row.startDate, type: 'date' },
      { name: 'resolutionNotes', label: 'Resolution notes', value: row.resolutionNotes, type: 'textarea', maxLength: 5000 });
  }
  if (session.has('MAINTENANCE_ASSIGN')) fields.push(lookupField('assignedTechnicianId', 'Technician', lookups.technician, {
    initial: row?.assignedTechnicianId ? { value: row.assignedTechnicianId, label: row.assignedTechnicianUsername ?? row.assignedTechnicianId } : undefined,
  }));
  else if (user) fields.push({ name: 'assignedTechnicianId', label: 'Technician', value: row?.assignedTechnicianId,
    items: [{ value: user.id, label: `Assign to me (${user.username})` }] });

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

export const maintenancePage: PageLoader = workspace => ({
  title: 'Maintenance', description: 'Track repair requests, progress and costs.',
  actions: workspace.session.has('MAINTENANCE_WRITE') ? [action('Report issue', () => workspace.edit(maintenanceEditor(workspace)), 'primary')] : [],
  table: records(maintenanceColumns, (query, page) => workspace.api.maintenanceService.list({
    page, status: query['status'] as MaintenanceStatus | '', priority: query['priority'] as MaintenancePriority | '',
  }), { filters: [
    { name: 'status', label: 'Statuses', items: options(maintenanceStatuses) },
    { name: 'priority', label: 'Priorities', items: options(maintenancePriorities) },
  ] }),
});

export const repairPage: PageLoader = async (workspace, id) => {
  const { session, api: { maintenanceService } } = workspace;
  const row = await maintenanceService.getById(id);
  const open = ['REPORTED', 'IN_PROGRESS'].includes(row.status);
  const canEdit = open && session.has('MAINTENANCE_ASSIGN');
  const canProgress = open && session.has('MAINTENANCE_PROGRESS')
    && (session.has('MAINTENANCE_READ_ALL') || row.assignedTechnicianId === session.user()?.id);
  const changeStatus = (status: MaintenanceStatus, title: string, message: string) => action(title, () => workspace.edit({
    title, message, label: title, fields: [], destructive: status === 'CANCELLED', submit: () => maintenanceService.updateStatus(id, status),
  }));
  const complete = action('Complete repair', () => workspace.edit({
    title: 'Complete repair', label: 'Complete repair', fields: [
      { name: 'completionDate', label: 'Completion date', type: 'date' },
      { name: 'postRepairCondition', label: 'Post-repair condition', items: options(assetConditions), required: true },
      { name: 'repairCost', label: 'Repair cost', type: 'number', min: 0, step: 0.01, value: row.repairCost },
      { name: 'resolutionNotes', label: 'Resolution notes', type: 'textarea', maxLength: 5000, value: row.resolutionNotes },
    ],
    submit: data => maintenanceService.complete(id, {
      completionDate: optional(data, 'completionDate') ?? undefined, repairCost: numeric(data, 'repairCost'),
      postRepairCondition: read(data, 'postRepairCondition') as AssetCondition, resolutionNotes: optional(data, 'resolutionNotes'),
    }),
  }), 'primary');
  return {
    title: row.issueTitle, back: { label: '← Back to maintenance', to: '/maintenance' },
    actions: [
      ...(canEdit ? [action('Edit issue', () => workspace.edit(maintenanceEditor(workspace, row)))] : []),
      ...(canProgress && row.status === 'REPORTED' ? [changeStatus('IN_PROGRESS', 'Start repair', 'Move this issue to in progress?')] : []),
      ...(canProgress ? [changeStatus('CANCELLED', 'Cancel repair', 'Close this issue as cancelled?'), complete] : []),
    ],
    details: [
      ['Asset', link(`${row.assetTag} · ${row.assetName}`, `/assets/${row.assetId}`)],
      ['Status', badge(row.status)], ['Priority', badge(row.priority)],
      ['Technician', row.assignedTechnicianUsername], ['Reported by', row.reportedByUsername], ['Reported', formatDate(row.reportedDate)],
      ['Started', formatDate(row.startDate)], ['Completed', formatDate(row.completionDate)], ['Repair provider', row.repairProvider],
      ['Repair cost', formatCurrency(row.repairCost)], ['Post-repair condition', row.postRepairCondition], ['Description', row.issueDescription],
      ['Resolution', row.resolutionNotes],
    ],
  };
};
