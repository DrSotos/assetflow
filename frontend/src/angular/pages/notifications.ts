import { formatDateTime } from '@/lib/utils';
import type { NotificationResponse } from '@/types/api';
import { action, link, records, type Column, type PageLoader } from '../ui-model';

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
