import type { AssetCondition, AssignmentResponse } from '@/types/api';
import { assetConditions } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { action, badge, link, options, records, type Column, type PageLoader } from '../ui-model';
import { lookupField, optional, read, type Editor, type Field } from '../forms/editor-model';
import type { Workspace } from '../workspace';

export const assignmentColumns: Column<AssignmentResponse>[] = [
  { label: 'Asset', show: row => link(`${row.assetTag} · ${row.assetName}`, `/assets/${row.assetId}`) },
  { label: 'Employee', show: row => link(row.employeeName, `/employees/${row.employeeId}`) },
  { label: 'Assigned', compact: 'detail', show: row => formatDate(row.assignmentDate) },
  { label: 'Expected return', compact: 'detail', show: row => formatDate(row.expectedReturnDate) },
  { label: 'Returned', compact: 'detail', show: row => formatDate(row.actualReturnDate) },
  { label: 'Status', show: row => badge(row.status) },
];

const lists = { active: 'listActive', overdue: 'listOverdue', history: 'listHistory', all: 'listAll' } as const;

export function assignmentEditor(workspace: Workspace, type: 'assign' | 'return' | 'transfer',
  row?: Pick<AssignmentResponse, 'id' | 'assetName' | 'employeeId' | 'employeeName'> & { assetTag?: string }): Editor {
  const api = workspace.api.assignmentService;
  const employee = lookupField(type === 'transfer' ? 'targetEmployeeId' : 'employeeId', type === 'transfer' ? 'New employee' : 'Employee',
    workspace.lookups.employee(true), { required: true, exclude: row?.employeeId, waitForOptions: true });
  const expected: Field = { name: 'expectedReturnDate', label: 'Expected return date', type: 'date' };
  const notes: Field = { name: 'assignmentNotes', label: 'Assignment notes', type: 'textarea', maxLength: 2000 };
  const returnNotes: Field = { name: 'returnNotes', label: 'Return notes', type: 'textarea', maxLength: 2000 };
  const condition: Field = { name: 'returnCondition', label: 'Return condition', items: options(assetConditions) };
  const message = row ? [row.assetTag, row.assetName, row.employeeName].filter(Boolean).join(' · ') : undefined;

  if (type === 'return' && row) return {
    title: 'Return equipment', message, label: 'Confirm return',
    fields: [{ name: 'actualReturnDate', label: 'Return date', type: 'date' }, { ...condition, required: true }, returnNotes],
    submit: data => api.returnAsset(row.id, {
      actualReturnDate: optional(data, 'actualReturnDate') ?? undefined,
      returnCondition: read(data, 'returnCondition') as AssetCondition, returnNotes: optional(data, 'returnNotes'),
    }),
  };
  if (type === 'transfer' && row) return {
    title: 'Transfer equipment', message, label: 'Confirm transfer',
    fields: [employee, { name: 'transferDate', label: 'Transfer date', type: 'date' }, expected, condition, returnNotes, notes],
    submit: data => api.transfer(row.id, {
      targetEmployeeId: read(data, 'targetEmployeeId'), transferDate: optional(data, 'transferDate') ?? undefined,
      expectedReturnDate: optional(data, 'expectedReturnDate'), returnCondition: (optional(data, 'returnCondition') as AssetCondition | null) ?? undefined,
      returnNotes: optional(data, 'returnNotes'), assignmentNotes: optional(data, 'assignmentNotes'),
    }),
  };
  return {
    title: 'Assign equipment', label: 'Assign equipment', review: true,
    fields: [lookupField('assetId', 'Available asset', workspace.lookups.asset('AVAILABLE'), { required: true, waitForOptions: true }),
      employee, { name: 'assignmentDate', label: 'Assignment date', type: 'date' }, expected, notes],
    validate: data => {
      const start = read(data, 'assignmentDate');
      const end = read(data, 'expectedReturnDate');
      return start && end && end < start ? 'The expected return date must be on or after the assignment date.' : undefined;
    },
    submit: data => api.assign({
      assetId: read(data, 'assetId'), employeeId: read(data, 'employeeId'),
      assignmentDate: optional(data, 'assignmentDate') ?? undefined,
      expectedReturnDate: optional(data, 'expectedReturnDate'), assignmentNotes: optional(data, 'assignmentNotes'),
    }),
  };
}

function assignedList(history: boolean): PageLoader {
  return workspace => {
    const { api: { assignmentService }, session } = workspace;
    const writable = session.has('EQUIPMENT_ASSIGN');
    const columns = [...assignmentColumns];
    if (writable && !history) columns.push({ label: 'Actions', show: row => row.status !== 'ACTIVE' ? null : { actions: [
      action('Return', () => workspace.edit(assignmentEditor(workspace, 'return', row))),
      action('Transfer', () => workspace.edit(assignmentEditor(workspace, 'transfer', row))),
      ...(row.expectedReturnDate ? [action('Extend due date', () => workspace.edit({
        title: 'Extend return date', label: 'Save new return date', message: `Current return date: ${formatDate(row.expectedReturnDate)}`,
        fields: [
          { name: 'expectedReturnDate', label: 'New return date', type: 'date', required: true },
          { name: 'reason', label: 'Reason for extension', type: 'textarea', required: true, maxLength: 2000 },
        ],
        submit: data => assignmentService.extend(row.id, read(data, 'expectedReturnDate'), read(data, 'reason')),
      }))] : []),
    ] } });
    return {
      title: history ? 'Assignment history' : 'Assignments',
      description: history ? 'Review returned and transferred equipment.' : 'Issue, return and transfer equipment.',
      actions: [
        history ? { label: 'Active assignments', to: '/assignments' } : { label: 'View history', to: '/assignments/history' },
        ...(!history && writable ? [action('Assign equipment', () => workspace.edit(assignmentEditor(workspace, 'assign')), 'primary')] : []),
      ],
      table: records(columns, (query, page) => {
        const mode = history ? 'history' : query['view'] as keyof typeof lists;
        return assignmentService[lists[mode] ?? 'listActive'](page);
      }, history ? {} : {
        routeState: true, defaults: { view: 'active' }, poll: 30_000,
        filters: [{ name: 'view', label: 'Assignment view', mandatory: true, items: [
          { value: 'active', label: 'Active assignments' }, { value: 'overdue', label: 'Overdue' },
          { value: 'history', label: 'History' }, { value: 'all', label: 'All assignments' },
        ] }],
      }),
    };
  };
}

export const assignmentsPage = assignedList(false);
export const assignmentHistoryPage = assignedList(true);
