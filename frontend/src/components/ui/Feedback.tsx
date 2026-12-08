import React from 'react';
import { AlertTriangle, Inbox, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

const badgeStyles: Record<string, string> = {
  AVAILABLE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  ASSIGNED: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  IN_REPAIR: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  RETIRED: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
  LOST: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
  ACTIVE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  INACTIVE: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
  ON_LEAVE: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  RETURNED: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
  TRANSFERRED: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
  REVOKED: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
  CANCELLED: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
  SCHEDULED: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  ACCESS_CUTOFF: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  PENDING: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  ACCEPTED: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  APPROVED: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  FULFILLED: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  REJECTED: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
  REPORTED: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
  IN_PROGRESS: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  COMPLETED: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  EXPIRED: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
  SUSPENDED: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  CRITICAL: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
  HIGH: 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30',
  MEDIUM: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  LOW: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20',
  NEW: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20',
  EXCELLENT: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/20',
  GOOD: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20',
  FAIR: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  DAMAGED: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
};

export function StatusBadge({ value, className }: { value: string; className?: string }) {
  const style =
    badgeStyles[value] || 'bg-secondary text-secondary-foreground border-border';
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        style,
        className
      )}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} />;
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/50 px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-muted p-3 text-muted-foreground">
        <Inbox className="h-6 w-6" />
      </div>
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center">
      <AlertTriangle className="mb-2 h-6 w-6 text-destructive" />
      <h4 className="text-sm font-semibold text-foreground">Unable to load data</h4>
      <p className="mt-1 max-w-md text-xs text-muted-foreground [overflow-wrap:anywhere]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  totalElements,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalElements === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-3 text-xs text-muted-foreground sm:px-4">
      <span>
        Page <strong className="text-foreground">{page + 1}</strong> of{' '}
        <strong className="text-foreground">{Math.max(1, totalPages)}</strong> ({totalElements} records)
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
