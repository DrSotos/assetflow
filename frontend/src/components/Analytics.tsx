import type { ReactNode } from 'react';
import { Card } from './ui/Card';
import { EmptyState } from './ui/Feedback';
import type { LabelCount } from '@/types/api';

export function Metrics({ items }: { items: { label: string; value: ReactNode; icon?: ReactNode; detail?: string }[] }) {
  return <dl className="grid gap-3 min-[400px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
    {items.map(item => <Card className="min-w-0 p-3 [overflow-wrap:anywhere] sm:p-4" key={item.label}>
      <dt className="flex items-start justify-between gap-2 text-sm font-medium text-muted-foreground">
        <span className="min-w-0">{item.label}</span>
        {item.icon && <span aria-hidden="true" className="shrink-0 rounded-lg bg-primary/10 p-1.5 text-primary">{item.icon}</span>}
      </dt>
      <dd className="mt-2 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{item.value}</dd>
      {item.detail && <dd className="mt-1 text-xs text-muted-foreground">{item.detail}</dd>}
    </Card>)}
  </dl>;
}

export function Bars({ rows }: { rows: LabelCount[] }) {
  if (!rows.length) return <EmptyState title="No data available" description="Counts will appear as records are created." />;
  const maximum = Math.max(1, ...rows.map(row => row.count));
  return <Card className="p-4"><ul className="space-y-3">
    {rows.map(row => <li key={row.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2 text-sm sm:gap-3">
      <span className="[overflow-wrap:anywhere]">{row.label}</span>
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${100 * row.count / maximum}%` }} />
      </div>
      <span className="min-w-6 text-right font-medium tabular-nums">{row.count.toLocaleString()}</span>
    </li>)}
  </ul></Card>;
}
