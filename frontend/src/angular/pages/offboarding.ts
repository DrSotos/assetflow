import { formatDate } from '@/lib/utils';
import type { OffboardingChecklist } from '../api/offboarding-api';
import { action, badge, link, type Action, type Detail, type PageLoader, type Section } from '../ui-model';
import { read } from '../forms/editor-model';
import type { Workspace } from '../workspace';
import { assignmentEditor } from './assignments';

export function offboardingSections(workspace: Workspace, row: OffboardingChecklist, mayStart: boolean, queue = false): Section[] {
  const manages = !queue && workspace.session.has('OFFBOARDING_MANAGE');
  const canStart = manages && mayStart && (!row.id || row.cancelledAt);
  const canCancel = manages && row.id && !row.cancelledAt && !row.cutoffAt && (row.departureDate ?? '') > row.businessDate;
  if (!row.id && !canStart) return [];

  const status = row.cancelledAt ? 'CANCELLED' : row.completedAt ? 'COMPLETED' : row.cutoffAt ? 'ACCESS_CUTOFF' : 'SCHEDULED';
  const details: Detail[] = [];
  if (manages) details.push(
    ['Linked account', row.account ? `${row.account.username} (${row.account.enabled ? 'enabled' : 'disabled'})` : 'No linked account'],
    ['Account action', 'AssetFlow disables access on the departure date'],
  );
  if (row.id) details.push(['Departure date', formatDate(row.departureDate)], ['Offboarding status', badge(status)]);

  const actions: Action[] = [];
  if (queue) actions.push({ label: 'View employee profile', to: '/employees/' + row.employeeId });
  if (canStart) actions.push(action('Start offboarding', () => workspace.edit({
    title: 'Start offboarding', label: 'Schedule offboarding', review: true, reviewTitle: 'Review offboarding',
    fields: [{ name: 'departureDate', label: 'Departure date', type: 'date', required: true }],
    message: 'A departure date of today or earlier applies the access cutoff immediately.',
    submit: data => workspace.api.offboardingService.start(row.employeeId, read(data, 'departureDate')),
  }), 'primary'));
  if (canCancel) actions.push(action('Cancel offboarding', () => workspace.edit({
    title: 'Cancel offboarding', fields: [], destructive: true, label: 'Cancel offboarding',
    message: 'Cancel the scheduled departure and access cutoff?',
    submit: () => workspace.api.offboardingService.cancel(row.employeeId, row.id!),
  })));

  return [
    { title: queue ? row.employeeName : 'Offboarding', actions, details },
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

export const offboardingPage: PageLoader = async workspace => {
  const rows = await workspace.api.offboardingService.queue();
  return {
    title: 'Offboarding queue', description: 'Review equipment returns, transfers and license revocations.',
    sections: rows.flatMap(row => offboardingSections(workspace, row, false, true)),
    empty: rows.length ? undefined : 'No open offboarding',
    emptyDescription: 'Scheduled departures and open obligations will appear here.',
  };
};
