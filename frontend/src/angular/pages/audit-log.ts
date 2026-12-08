import { formatDateTime } from '@/lib/utils';
import type { AuditLogResponse } from '@/types/api';
import { action, records, type Column, type PageLoader } from '../ui-model';

export const auditPage: PageLoader = workspace => {
  const columns: Column<AuditLogResponse>[] = [
    { label: 'Time', show: row => formatDateTime(row.createdAt) },
    { label: 'Actor', show: row => row.actorUsername ?? 'System' },
    { label: 'Event', show: row => ({ actions: [action(row.description, () => workspace.audit.set({
      title: 'Audit event', before: row.oldValues, after: row.newValues,
      details: [
        ['Actor', row.actorUsername], ['Time', formatDateTime(row.createdAt)], ['Action', row.actionType],
        ['Entity', row.entityType], ['Entity ID', row.entityId], ['IP address', row.ipAddress], ['Description', row.description],
      ],
    }), 'link')] }) },
    { label: 'Entity', show: row => row.entityType },
  ];
  return {
    title: 'Audit log', description: 'Review recorded changes and system activity.',
    table: records(columns, (query, page) => workspace.api.auditLogService.list({
      page, search: query.search, actionType: query['actionType'], entityType: query['entityType'],
    }), { search: 'Search audit log', manualFilters: ['actionType', 'entityType'] }),
  };
};
