import type { ReactNode } from 'react';
import { Card } from './ui/Card';
import { EmptyState } from './ui/Feedback';
import type { LabelCount } from '@/types/api';

export function Metrics({ items }: { items: { label: string; value: ReactNode; icon?: ReactNode; detail?: string }[] }) {
  return <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {items.map(item => <Card className="relative p-4" key={item.label}>
      {item.icon && <div className="absolute right-4 top-4 rounded-lg bg-primary/10 p-2 text-primary">{item.icon}</div>}
      <dt className="pr-10 text-sm font-medium text-muted-foreground">{item.label}</dt>
      <dd className="mt-2 text-3xl font-semibold tabular-nums tracking-tight">{item.value}</dd>
      {item.detail && <dd className="mt-1 text-xs text-muted-foreground">{item.detail}</dd>}
    </Card>)}
  </dl>;
}

export function Bars({ rows }: { rows: LabelCount[] }) {
  if (!rows.length) return <EmptyState title="No data available" description="Counts will appear as records are created." />;
  const maximum = Math.max(1, ...rows.map(row => row.count));
  return <Card className="p-4"><ul className="space-y-3">
    {rows.map(row => <li key={row.label} className="grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-3 text-sm">
      <span className="break-words">{row.label}</span>
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${100 * row.count / maximum}%` }} />
      </div>
      <span className="min-w-6 text-right font-medium tabular-nums">{row.count.toLocaleString()}</span>
    </li>)}
  </ul></Card>;
}
