import { formatDateTime } from '@/lib/utils';
import type { AuditLogResponse, NotificationResponse } from '@/types/api';
import { action, link, records, type Column, type PageLoader } from '../ui-model';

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

export const notificationsPage: PageLoader = async workspace => {
  const api = workspace.api.notificationService;
  const count = await api.unreadCount();
  const columns: Column<NotificationResponse>[] = [
    { label: 'Notification', show: row => row.relatedEntityType === 'IT_REQUEST' && row.relatedEntityId
      ? link(row.title, `/requests/${row.relatedEntityId}`, row.message) : { text: row.title, secondary: row.message } },
    { label: 'Received', show: row => formatDateTime(row.createdAt) },
    { label: 'Status', show: row => row.read ? 'Read' : { actions: [action('Mark as read', () => workspace.run(() => api.markRead(row.id)))] } },
  ];
  return {
    title: 'Notifications', actions: [action('Mark all as read', () => workspace.run(() => api.markAllRead()), 'outline', !count)],
    table: records(columns, (_, page) => api.list(page), { poll: 30_000 }),
  };
};
