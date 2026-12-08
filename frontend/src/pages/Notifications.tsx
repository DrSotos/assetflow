import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/app/ToastContext';
import { PageHeader, Records, type Column } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { formatDateTime } from '@/lib/utils';
import { extractErrorMessage } from '@/services/apiClient';
import { notificationService } from '@/services/domainServices';
import type { NotificationResponse } from '@/types/api';

export function Notifications() {
  const [page, setPage] = useState(0);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const query = useQuery({ queryKey: ['notifications', page], queryFn: () => notificationService.list(page), refetchInterval: 30_000 });
  const unread = useQuery({ queryKey: ['notifications', 'unread'], queryFn: notificationService.unreadCount });
  const mark = useMutation({
    mutationFn: async (id?: string) => {
      if (id) await notificationService.markRead(id);
      else await notificationService.markAllRead();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: error => toast({ title: 'Unable to update notifications', description: extractErrorMessage(error), variant: 'error' }),
  });
  const columns: Column<NotificationResponse>[] = [
    { label: 'Notification', render: row => <><p className={row.read ? '' : 'font-semibold'}>{row.relatedEntityType === 'IT_REQUEST' && row.relatedEntityId
      ? <Link className="text-primary hover:underline" to={`/requests/${row.relatedEntityId}`}>{row.title}</Link> : row.title}</p><p className="text-muted-foreground">{row.message}</p></> },
    { label: 'Received', render: row => formatDateTime(row.createdAt) },
    { label: 'Status', render: row => row.read ? 'Read' : <Button size="sm" variant="outline" disabled={mark.isPending} onClick={() => mark.mutate(row.id)}>Mark as read</Button> },
  ];
  return <>
    <PageHeader title="Notifications" actions={<Button variant="outline" disabled={!unread.data || mark.isPending} onClick={() => mark.mutate(undefined)}>Mark all as read</Button>} />
    <Records query={query} columns={columns} onPageChange={setPage} />
  </>;
}
