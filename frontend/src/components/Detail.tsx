import type { ReactNode } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from './ui/Feedback';
import { extractErrorMessage } from '@/services/apiClient';
import { Card } from './ui/Card';

export function QueryContent<T>({ query, children }: {
  query: { data?: T; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <div role="status" aria-label="Loading"><TableSkeleton /></div>;
  if (query.isError) return <ErrorState message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />;
  return query.data === undefined ? null : children(query.data);
}

export function Details({ entries }: { entries: [string, ReactNode][] }) {
  return <Card className="p-5">
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{value == null || value === '' ? '—' : value}</dd>
      </div>)}
    </dl>
  </Card>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3"><h2 className="text-lg font-semibold tracking-tight">{title}</h2>{children}</section>;
}

export function SmallList({ items }: { items: { id: string; title: ReactNode; detail: ReactNode }[] }) {
  if (!items.length) return <EmptyState title="No activity" description="Activity will appear here as records are created." />;
  return <ul className="divide-y overflow-hidden rounded-lg border bg-card">
    {items.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
      <span className="font-medium">{item.title}</span><span className="text-muted-foreground">{item.detail}</span>
    </li>)}
  </ul>;
}
