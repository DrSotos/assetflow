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
  return <Card className="min-w-0 p-4 sm:p-5">
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="mt-1 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{value == null || value === '' ? '—' : value}</dd>
      </div>)}
    </dl>
  </Card>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 space-y-3"><h2 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h2>{children}</section>;
}

export function SmallList({ items }: { items: { id: string; title: ReactNode; detail: ReactNode }[] }) {
  if (!items.length) return <EmptyState title="No activity" description="Activity will appear here as records are created." />;
  return <ul className="divide-y overflow-hidden rounded-lg border bg-card">
    {items.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm [overflow-wrap:anywhere]">
      <span className="min-w-0 font-medium">{item.title}</span><span className="text-muted-foreground">{item.detail}</span>
    </li>)}
  </ul>;
}
