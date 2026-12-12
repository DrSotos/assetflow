import { formatDate } from '@/lib/utils';
import type { DepartureType, OffboardingChecklist, OffboardingHistoryEntry } from '../api/offboarding-api';
import { action, badge, labelOf, link, records, type Action, type Column, type Detail, type PageLoader, type Section } from '../ui-model';
import { optional, read, type Editor } from '../forms/editor-model';
import type { Workspace } from '../workspace';
import { assignmentEditor } from './assignments';

const departureTypes = [
  { value: 'RESIGNATION', label: 'Resignation' }, { value: 'DISMISSAL', label: 'Dismissal' },
  { value: 'END_OF_CONTRACT', label: 'End of contract' }, { value: 'OTHER', label: 'Other' },
];

const historyAction: Action = { label: 'Completed / History', to: '/offboarding/history' };
const departureLabel = (type?: DepartureType) => type ? labelOf(type) : 'Not recorded';
const seesHrDetails = (workspace: Workspace) => workspace.session.role('HR_MANAGER') || workspace.session.role('SUPER_ADMIN');

function departureEditor(workspace: Workspace, employeeId: string): Editor {
  let outcome: OffboardingChecklist;
  return {
    title: 'Start offboarding', label: 'Schedule offboarding', review: true, reviewTitle: 'Review offboarding',
    fields: [
      { name: 'departureDate', label: 'Departure date', type: 'date', required: true },
      { name: 'departureType', label: 'Departure type', items: departureTypes, required: true },
      { name: 'notes', label: 'Departure notes', type: 'textarea', maxLength: 2000, help: 'Visible to HR managers and super admins.' },
    ],
    message: 'A departure date of today or earlier applies the access cutoff immediately.',
    submit: async data => {
      outcome = await workspace.api.offboardingService.start(employeeId, read(data, 'departureDate'),
        read(data, 'departureType') as DepartureType, optional(data, 'notes'));
    },
    successMessage: () => {
      if (outcome.status === 'COMPLETED') return 'Offboarding completed. There were no outstanding items. Find this departure in Completed / History.';
      if (outcome.status === 'IN_PROGRESS') return 'Access cutoff applied. Outstanding items remain open for IT. See the employee profile for progress.';
      return 'Offboarding scheduled. See the departure date on the employee profile. The record is open for IT.';
    },
  };
}

export function offboardingSections(workspace: Workspace, row: OffboardingChecklist, mayStart: boolean, queue = false, employeeCode = ''): Section[] {
  const manages = !queue && workspace.session.has('OFFBOARDING_MANAGE');
  const canStart = manages && mayStart && (!row.id || row.cancelledAt);
  const canCancel = manages && row.id && !row.cancelledAt && !row.cutoffAt && (row.departureDate ?? '') > row.businessDate;
  if (!row.id && !canStart) return [];

  const details: Detail[] = [];
  if (manages) details.push(
    ['Linked account', row.account ? `${row.account.username} (${row.account.enabled ? 'enabled' : 'disabled'})` : 'No linked account'],
    ['Account action', 'AssetFlow disables access on the departure date'],
  );
  if (row.id) {
    const status = row.status ?? (row.cancelledAt ? 'CANCELLED' : row.completedAt ? 'COMPLETED' : row.cutoffAt ? 'IN_PROGRESS' : 'SCHEDULED');
    details.push(['Departure date', formatDate(row.departureDate)], ['Offboarding status', badge(status)]);
    if (!queue && row.departureDetailsSupported && seesHrDetails(workspace)) {
      details.push(['Departure type', departureLabel(row.departureType)], ['Departure notes', row.notes ?? 'Not recorded']);
    }
  }

  const actions: Action[] = [];
  if (queue) actions.push({ label: 'View employee profile', to: '/employees/' + row.employeeId });
  const completed = row.status === 'COMPLETED' || !!row.completedAt;
  if (!queue && row.departureDetailsSupported && !(manages && completed)) {
    actions.push({ ...historyAction, to: '/offboarding/history?employeeId=' + row.employeeId });
  }
  if (!queue && manages && row.id && !row.cancelledAt && row.status !== 'CANCELLED') {
    if (completed) {
      actions.push({ label: 'View in history', to: '/offboarding/history?employeeId=' + row.employeeId });
    } else {
      const to = workspace.session.has('OFFBOARDING_QUEUE')
        ? '/offboarding?employeeId=' + row.employeeId
        : '/employees?workforce=ALL&openOffboarding=true&search=' + encodeURIComponent(employeeCode);
      actions.push({ label: 'View in queue', to });
    }
  }
  if (canStart) {
    if (row.departureDetailsSupported) {
      actions.push(action('Start offboarding', () => workspace.edit(departureEditor(workspace, row.employeeId)), 'primary'));
    } else {
      details.push(['Start offboarding', 'The offboarding service is updating. Refresh the profile before scheduling this departure.']);
    }
  }
  if (canCancel) actions.push(action('Cancel offboarding', () => workspace.edit({
    title: 'Cancel offboarding', fields: [], destructive: true, label: 'Cancel offboarding',
    message: 'Cancel the scheduled departure and access cutoff?',
    submit: () => workspace.api.offboardingService.cancel(row.employeeId, row.id!),
    successMessage: () => 'Offboarding canceled. Find this departure in Completed / History.',
  }), 'danger'));

  return [
    { title: queue ? row.employeeName : 'Offboarding', wide: queue, actions, details },
    {
      title: 'Outstanding equipment · IT', empty: 'No outstanding equipment.',
      list: row.equipment.map(item => {
        const assignment = { id: item.id, assetName: item.label, employeeId: row.employeeId, employeeName: row.employeeName };
        return {
          id: item.id, title: link(item.label, '/assets/' + item.resourceId),
          detail: workspace.session.has('EQUIPMENT_ASSIGN') ? { actions: [
            action('Return', () => workspace.edit(assignmentEditor(workspace, 'return', assignment))),
            action('Transfer', () => workspace.edit(assignmentEditor(workspace, 'transfer', assignment))),
          ] } : undefined,
        };
      }),
    },
    {
      title: 'Outstanding license seats · IT', empty: 'No outstanding license seats.',
      list: row.licenses.map(item => ({
        id: item.id, title: link(item.label, '/licenses/' + item.resourceId),
        detail: workspace.session.has('LICENSE_ALLOCATE') ? { actions: [action('Revoke seat', () => workspace.edit({
          title: 'Revoke seat', message: `Revoke ${item.label} access for ${row.employeeName}?`, fields: [],
          label: 'Revoke seat', destructive: true, submit: () => workspace.api.licenseService.revoke(item.resourceId, row.employeeId),
        }))] } : undefined,
      })),
    },
  ];
}

export const offboardingPage: PageLoader = async (workspace, _, params) => {
  const employeeId = params.get('employeeId');
  const queue = await workspace.api.offboardingService.queue();
  const rows = employeeId ? queue.filter(row => row.employeeId === employeeId) : queue;
  return {
    title: 'Offboarding queue', sectionGrid: true, description: 'Review equipment returns, transfers and license revocations.',
    actions: employeeId ? [
      { label: 'All open departures', to: '/offboarding' },
      { ...historyAction, to: '/offboarding/history?employeeId=' + encodeURIComponent(employeeId) },
    ] : [historyAction],
    sections: rows.flatMap(row => offboardingSections(workspace, row, false, true)),
    empty: rows.length ? undefined : 'No open offboarding',
    emptyDescription: employeeId ? 'This employee has no open departure. Check Completed / History or show all open departures.'
      : 'Scheduled departures and open obligations appear here. Start offboarding from the employee profile as HR or a super admin. Completed and canceled cases are in Completed / History.',
  };
};

export const offboardingHistoryPage: PageLoader = (workspace, _, params) => {
  const employeeId = params.get('employeeId') ?? undefined;
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const columns: Column<OffboardingHistoryEntry>[] = [
    { label: 'Employee', show: item => link(item.employeeName, '/employees/' + item.employeeId) },
    { label: 'Departure date', show: item => formatDate(item.departureDate) },
    { label: 'Status', show: item => badge(item.status) },
    { label: 'Closed', compact: 'detail', show: item => formatDate(item.closedAt) },
  ];
  if (seesHrDetails(workspace)) columns.push(
    { label: 'Departure type', compact: 'detail', show: item => departureLabel(item.departureType) },
    { label: 'Departure notes', compact: 'detail', show: item => item.notes ?? 'Not recorded' },
  );
  return {
    title: 'Completed / History',
    description: 'Review completed and canceled departures.',
    actions: [
      ...(workspace.session.has('OFFBOARDING_QUEUE') ? [{ label: 'Open offboarding queue', to: '/offboarding' }] : []),
      ...(employeeId ? [{ label: 'All departure history', to: '/offboarding/history' }] : []),
    ],
    table: records(columns, (_, page) => workspace.api.offboardingService.history(page,
      employeeId && uuid.test(employeeId) ? employeeId : undefined)),
  };
};
