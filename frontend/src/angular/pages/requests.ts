import type { AssetResponse } from '@/types/api';
import { formatDate } from '@/lib/utils';
import type { ItRequest, ItRequestStatus, ResourceKind } from '../api/request-api';
import { action, badge, link, options, records, type Action, type Column, type Detail, type PageLoader } from '../ui-model';
import { lookupField, optional, read, type Editor } from '../forms/editor-model';
import type { Workspace } from '../workspace';

const nextAction: Record<ItRequestStatus, string> = {
  PENDING: 'IT reviews the submission and records a decision.',
  ACCEPTED: 'IT tracks the reported problem in maintenance. See repair progress below.',
  APPROVED: 'Delivery is pending with IT.',
  REJECTED: 'IT declined this submission. Review the decision reason. No delivery or repair is pending.',
  FULFILLED: 'IT completed delivery. No further action is required.',
};

const kindLabels = { PROBLEM: 'Equipment problem', EQUIPMENT: 'Equipment request', SOFTWARE: 'Software request' };

export const reportProblem = (workspace: Workspace, assets: AssetResponse[]) => action('Report a problem', () => {
  let id = '';
  workspace.edit({
    title: 'Report a problem', label: 'Submit report',
    fields: [
      { name: 'assetId', label: 'Assigned equipment', required: true,
        items: assets.map(asset => ({ value: asset.id, label: `${asset.assetTag} · ${asset.name}` })) },
      { name: 'title', label: 'Problem title', required: true, maxLength: 200 },
      { name: 'description', label: 'Describe the problem', required: true, type: 'textarea', maxLength: 5000 },
    ],
    submit: async data => {
      const row = await workspace.api.requestService.report({
        assetId: read(data, 'assetId'), title: read(data, 'title'), description: read(data, 'description'),
      });
      id = row.id;
    },
    done: () => workspace.router.navigateByUrl('/requests/' + id),
  });
}, 'outline', !assets.length);

export const requestResource = (workspace: Workspace) => action('Request equipment or software', () => {
  let id = '';
  workspace.edit({
    title: 'Request equipment or software', label: 'Submit request',
    fields: [
      { name: 'kind', label: 'Request type', required: true, items: options(['EQUIPMENT', 'SOFTWARE']) },
      { name: 'title', label: 'What do you need?', required: true, maxLength: 200 },
      { name: 'description', label: 'Reason and requirements', required: true, type: 'textarea', maxLength: 5000 },
    ],
    submit: async data => {
      const row = await workspace.api.requestService.resource({
        kind: read(data, 'kind') as ResourceKind, title: read(data, 'title'), description: read(data, 'description'),
      });
      id = row.id;
    },
    done: () => workspace.router.navigateByUrl('/requests/' + id),
  });
}, 'primary');

export const requestsPage: PageLoader = workspace => {
  const triage = workspace.session.has('REQUEST_TRIAGE');
  const columns: Column<ItRequest>[] = [
    { label: 'Request', show: row => link(row.title, '/requests/' + row.id) },
    ...(triage ? [{ label: 'Employee', show: (row: ItRequest) => row.employeeName }] : []),
    { label: 'Type', show: row => kindLabels[row.kind] },
    { label: 'Status', show: row => badge(row.status) },
    { label: 'Repair progress', show: row => row.maintenanceStatus ? badge(row.maintenanceStatus) : '—' },
    { label: 'Submitted', show: row => formatDate(row.createdAt) },
  ];
  return {
    description: triage ? 'Review new requests and deliver approved equipment or software.' : 'Track decisions, repairs and deliveries.',
    title: triage ? 'IT requests' : 'My requests',
    actions: workspace.session.has('REQUEST_SUBMIT') ? [requestResource(workspace)] : [],
    table: records(columns, (query, page) => workspace.api.requestService.list(page, query['status'] as ItRequestStatus | ''), {
      filters: [{ name: 'status', label: 'Request status', items: options(['PENDING', 'ACCEPTED', 'APPROVED', 'REJECTED', 'FULFILLED']) }],
      routeState: true, poll: 30_000,
    }),
  };
};

export const requestPage: PageLoader = async (workspace, id) => {
  const { session, lookups, api: { requestService } } = workspace;
  const row = await requestService.get(id);
  const triage = session.has('REQUEST_TRIAGE');
  const problem = row.kind === 'PROBLEM';
  const equipment = row.kind === 'EQUIPMENT';
  const mayFulfill = triage && row.status === 'APPROVED' && session.has(equipment ? 'EQUIPMENT_ASSIGN' : 'LICENSE_ALLOCATE');
  const acceptLabel = problem ? 'Accept report' : 'Approve request';
  const rejectLabel = problem ? 'Reject report' : 'Reject request';
  function decision(accepted: boolean): Editor {
    const title = accepted ? acceptLabel : rejectLabel;
    return {
      title, label: title, destructive: !accepted,
      message: accepted ? (problem ? 'Accept this report and open a maintenance ticket?' : 'Approve the request for fulfillment?') : undefined,
      fields: accepted && problem ? [] : [{ name: 'reason', label: 'Reason', required: true, type: 'textarea', maxLength: 1000 }],
      submit: data => requestService.decide(id, accepted, optional(data, 'reason')),
    };
  }
  const actions: Action[] = [];
  if (triage && row.status === 'PENDING') {
    if (!problem) actions.push({ label: 'Check availability', to: equipment ? '/assets?status=AVAILABLE' : '/licenses?available=true' });
    actions.push(action(rejectLabel, () => workspace.edit(decision(false)), 'danger'), action(acceptLabel, () => workspace.edit(decision(true)), 'primary'));
  }
  if (mayFulfill) actions.push(action('Fulfill request', () => workspace.edit({
    title: 'Fulfill request', label: equipment ? 'Assign equipment' : 'Allocate seat', review: true, reviewTitle: 'Review fulfillment',
    fields: [
      lookupField('resourceId', equipment ? 'Available asset' : 'Available license seat',
        equipment ? lookups.asset('AVAILABLE') : lookups.availableLicense, { required: true, waitForOptions: true }),
      ...(equipment ? [{ name: 'expectedReturnDate', label: 'Expected return date', type: 'date' as const }] : []),
      { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 },
    ],
    submit: data => requestService.fulfill(id, {
      resourceId: read(data, 'resourceId'), expectedReturnDate: optional(data, 'expectedReturnDate'), notes: optional(data, 'notes'),
    }),
  }), 'primary'));
  const details: Detail[] = [
    ['Submitted', formatDate(row.createdAt)], ['Employee', row.employeeName],
    ['Equipment', row.assetId && triage ? link(row.assetTag, '/assets/' + row.assetId) : row.assetTag],
    ['Description', row.description], ['Decision reason', row.decisionReason],
  ];
  if (row.fulfilledWith) details.push(['Fulfilled with', row.fulfilledWith]);
  if (row.maintenanceStatus) details.push(['Repair progress', badge(row.maintenanceStatus)]);
  if (row.maintenanceId && session.has('MAINTENANCE_READ_ALL')) details.push(['Maintenance',
    link('View maintenance ticket', '/maintenance/' + row.maintenanceId)]);
  return {
    title: row.title, description: kindLabels[row.kind],
    guidance: {
      status: row.status,
      title: 'Next action',
      message: row.status === 'APPROVED'
        ? nextAction.APPROVED + (equipment ? ' IT must assign equipment.' : ' IT must allocate a software seat.')
        : nextAction[row.status],
    },
    back: { label: 'Back to requests', to: '/requests' }, actions, details };
};
