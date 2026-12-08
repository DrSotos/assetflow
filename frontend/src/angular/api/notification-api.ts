import type { NotificationResponse, PageResponse } from '@/types/api';
import type { ApiClient } from './api-client';

export function createNotificationService(client: ApiClient) {
  return {
    list: (page = 0, size = 15) =>
      client.get<PageResponse<NotificationResponse>>('/notifications', { params: { page, size } }).then((r) => r.data),
    unreadCount: () => client.get<{ unreadCount: number }>('/notifications/unread-count').then((r) => r.data.unreadCount),
    markRead: (id: string) => client.patch<NotificationResponse>(`/notifications/${id}/read`).then((r) => r.data),
    markAllRead: () => client.patch('/notifications/read-all').then((r) => r.data),
  };
}
