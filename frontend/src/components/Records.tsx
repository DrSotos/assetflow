import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { EmptyState, ErrorState, Pagination, TableSkeleton } from './ui/Feedback';
import { Input, Select, Textarea } from './ui/FormControls';
import { Modal } from './ui/Modal';
import { extractErrorMessage } from '@/services/apiClient';
import { useToast } from '@/app/ToastContext';
import type { PageResponse } from '@/types/api';

export type Option = { value: string; label: string };

export function options(values: readonly string[]): Option[] {
  return values.map(value => ({ value, label: value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) }));
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <header className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
    <div className="min-w-0 [overflow-wrap:anywhere]"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
  </header>;
}

export function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <Button onClick={onClick}><Plus size={16} />{children}</Button>;
}

export function SearchBox({ value, onSearch, label = 'Search' }: { value: string; onSearch: (value: string) => void; label?: string }) {
  return <form className="record-search flex w-full min-w-0 items-center gap-2 sm:w-auto" onSubmit={event => {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('search')).trim());
  }}>
    <Input key={value} name="search" defaultValue={value} aria-label={label} placeholder="Search" className="min-w-0 sm:w-56" />
    <Button type="submit" variant="outline" size="icon" className="shrink-0" aria-label={`Submit ${label.toLowerCase()}`}><Search size={16} /></Button>
  </form>;
}

export function Filter({ label, value, items, onChange, all = true }: {
  label: string; value: string; items: Option[]; onChange: (value: string) => void; all?: boolean;
}) {
  const id = useId();
  return <Select id={id} aria-label={label} value={value} onChange={event => onChange(event.target.value)} className="w-full sm:w-auto">
    {all && <option value="">All {label.toLowerCase()}</option>}
    {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
  </Select>;
}

export type Column<T> = {
  label: string;
  render: (row: T) => ReactNode;
  sort?: string;
  compact?: 'detail' | 'wide-only';
};

function RecordRow<T extends { id: string }>({ row, columns }: { row: T; columns: Column<T>[] }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const detailIds = columns.flatMap((column, index) => column.compact === 'detail' ? [`${id}-${index}`] : []);
  return <tr role="row" data-expanded={expanded}>
    {columns.map((column, index) => {
      const content = column.render(row);
      return <td role="cell" key={column.label} data-compact={column.compact}
        data-empty={content == null || content === false || undefined}
        id={column.compact === 'detail' ? `${id}-${index}` : undefined}>
        {index > 0 && <span aria-hidden="true" className="record-label">{column.label}</span>}
        <div className="min-w-0">{content}</div>
      </td>;
    })}
    {detailIds.length > 0 && <td role="cell" className="record-disclosure">
      <Button type="button" variant="ghost" size="sm" className="w-full justify-between px-1 text-primary"
        aria-expanded={expanded} aria-controls={detailIds.join(' ')} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Fewer details' : 'More details'}
        <ChevronDown size={16} aria-hidden="true" className={expanded ? 'rotate-180' : undefined} />
      </Button>
    </td>}
  </tr>;
}

export function RecordTable<T extends { id: string }>({ columns, rows, sort, onSort }: {
  columns: Column<T>[]; rows: T[]; sort?: string; onSort?: (sort: string) => void;
}) {
  const sortColumns = columns.filter(column => column.sort);
  const sortLabelId = useId();
  return <div className="record-layout">
    {onSort && <div className="record-sort">
      <label htmlFor={sortLabelId} className="shrink-0 text-xs font-medium text-muted-foreground">Sort by</label>
      <Select id={sortLabelId} aria-label="Sort records" value={sort ?? ''} onChange={event => onSort(event.target.value)}>
        {!sortColumns.some(column => column.sort === sort?.split(',')[0]) && <option value={sort ?? ''} disabled>Choose order</option>}
        {sortColumns.flatMap(column => [
          <option key={`${column.sort},asc`} value={`${column.sort},asc`} aria-label={`${column.label}, ascending`}>{column.label} ↑</option>,
          <option key={`${column.sort},desc`} value={`${column.sort},desc`} aria-label={`${column.label}, descending`}>{column.label} ↓</option>,
        ])}
      </Select>
    </div>}
    <div className="record-scroll">
      <table role="table" className="record-table w-full text-left text-sm">
        <thead role="rowgroup">
          <tr role="row">
            {columns.map(column => {
              const sorted = Boolean(column.sort && sort?.split(',')[0] === column.sort);
              const descending = sort?.endsWith(',desc');
              return <th role="columnheader" scope="col" key={column.label} data-compact={column.compact}
                aria-sort={sorted ? descending ? 'descending' : 'ascending' : undefined}>
                {column.sort && onSort ? <>
                  <button type="button" className="record-sort-button hover:text-foreground"
                    onClick={() => onSort(`${column.sort},${sorted && !descending ? 'desc' : 'asc'}`)}>
                    {column.label} <span aria-hidden="true">{sorted ? descending ? '?' : '?' : '?'}</span>
                  </button>
                  <span className="record-label">{column.label}</span>
                </> : column.label}
              </th>;
            })}
            {columns.some(column => column.compact === 'detail') &&
              <th role="columnheader" scope="col" className="record-disclosure">Details</th>}
          </tr>
        </thead>
        <tbody role="rowgroup">{rows.map(row => <RecordRow key={row.id} columns={columns} row={row} />)}</tbody>
      </table>
    </div>
  </div>;
}

export function Records<T extends { id: string }>({ query, columns, onPageChange, toolbar, filters, filterCount = 0, onClearFilters, sort, onSort }: {
  query: { data?: PageResponse<T>; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  columns: Column<T>[]; onPageChange: (page: number) => void; toolbar?: ReactNode; filters?: ReactNode;
  filterCount?: number; onClearFilters?: () => void; sort?: string; onSort?: (sort: string) => void;
}) {
  const { data } = query;
  const filterId = useId();
  const [showFilters, setShowFilters] = useState(false);
  return <Card className="min-w-0">
    {(toolbar || filters) && <div className="border-b p-3 sm:p-4">
      <div className="record-toolbar flex flex-wrap items-center gap-2">
        {toolbar}
        {filters && <Button type="button" variant="outline" aria-expanded={showFilters} aria-controls={filterId}
          className="xl:hidden" onClick={() => setShowFilters(!showFilters)}>
          <SlidersHorizontal size={16} aria-hidden="true" /> Filters{filterCount > 0 ? ` (${filterCount})` : ''}
        </Button>}
      </div>
      {filters && <div id={filterId} className={`record-filters mt-2 flex-wrap items-center gap-2 ${showFilters ? 'flex' : 'hidden xl:flex'}`}>
        {filters}
        {filterCount > 0 && onClearFilters &&
          <Button type="button" variant="ghost" onClick={onClearFilters}>Clear filters</Button>}
      </div>}
    </div>}
    {query.isPending && <div aria-label="Loading records" role="status"><TableSkeleton /></div>}
    {query.isError && <ErrorState message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />}
    {data && !query.isError && <>
      {data.content.length ? <RecordTable rows={data.content} columns={columns} sort={sort} onSort={onSort} />
        : <EmptyState title="No records found" description="Records that match your selection will appear here." />}
      <Pagination page={data.page} totalPages={data.totalPages} totalElements={data.totalElements} onPageChange={onPageChange} />
    </>}
  </Card>;
}

export type Field = {
  name: string; label: string; value?: string | number | null; required?: boolean;
  type?: 'text' | 'email' | 'password' | 'number' | 'date' | 'textarea' | 'checkbox';
  items?: Option[]; min?: number; max?: number; step?: number; minLength?: number; maxLength?: number;
  autoComplete?: string;
  loading?: boolean; error?: string; help?: string; waitForOptions?: boolean;
  render?: (id: string, setOptionsReady: (name: string, ready: boolean) => void) => ReactNode;
  renderGroup?: () => ReactNode;
};

export const read = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
export const optional = (data: FormData, key: string) => read(data, key) || null;
export const numeric = (data: FormData, key: string) => optional(data, key) === null ? null : Number(read(data, key));

type EditorError = string | { field: string; message: string };

export type Editor = {
  title: string; fields: Field[]; submit: (data: FormData) => Promise<unknown>;
  label?: string; message?: string; destructive?: boolean; review?: boolean; reviewTitle?: string;
  validate?: (data: FormData) => EditorError | undefined;
};

export function EditorDialog({ editor, close, onSaved }: { editor: Editor; close: () => void; onSaved?: () => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formError, setFormError] = useState<EditorError>();
  const formId = `${id}-form`;
  useEffect(() => {
    if (typeof formError === 'object') document.getElementById(`${id}-${formError.field}`)?.focus();
  }, [formError, id]);
  const [review, setReview] = useState<{ data: FormData; values: [string, string][] }>();
  const [readyOptions, setReadyOptions] = useState<Record<string, boolean>>({});
  const setOptionsReady = useCallback((name: string, ready: boolean) => {
    setReadyOptions(previous => previous[name] === ready ? previous : { ...previous, [name]: ready });
    if (!ready) setReview(undefined);
  }, []);
  const fieldsBlocked = editor.fields.some(field => field.loading || field.error || (field.waitForOptions && !readyOptions[field.name]));
  const mutation = useMutation({
    mutationFn: editor.submit,
    onSuccess: async () => {
      const refresh = queryClient.invalidateQueries();
      if (!onSaved) await refresh;
      close();
      onSaved?.();
      toast({ title: 'Changes saved', variant: 'success' });
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || fieldsBlocked) return;
    if (review) {
      mutation.mutate(review.data);
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    const error = editor.validate?.(data);
    setFormError(error);
    if (error) return;
    if (!editor.review) {
      mutation.mutate(data);
      return;
    }
    setReview({ data, values: editor.fields.map(field => {
      const control = form.elements.namedItem(field.name);
      const value = control instanceof HTMLSelectElement ? control.selectedOptions[0]?.textContent : read(data, field.name);
      return [field.label, read(data, field.name) ? value ?? '—' : '—'];
    }) });
  };
  return <Modal open onClose={() => { if (!mutation.isPending) close(); }} title={editor.title} description={editor.message} footer={
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
      <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>Cancel</Button>
      {review && <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => { mutation.reset(); setReview(undefined); }}>Back to edit</Button>}
      <Button type="submit" form={formId} className={review ? 'col-span-2' : undefined}
        variant={editor.destructive ? 'destructive' : 'default'} disabled={mutation.isPending || fieldsBlocked}>
        {mutation.isPending ? 'Saving…' : editor.review && !review ? (editor.reviewTitle ?? 'Review assignment') : editor.label ?? 'Save changes'}
      </Button>
    </div>
  }>
    <form id={formId} onSubmit={submit} onChange={() => { if (typeof formError === 'object') setFormError(undefined); }} className="space-y-4">
      <fieldset disabled={mutation.isPending} className={review ? 'hidden' : 'grid min-w-0 gap-4 sm:grid-cols-2'}>
        {editor.fields.map(field => {
          if (field.renderGroup) return <fieldset key={field.name} className="min-w-0 sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            {field.renderGroup()}
          </fieldset>;
          const fieldId = `${id}-${field.name}`;
          const validationError = typeof formError === 'object' && formError.field === field.name ? formError.message : undefined;
          const props = {
            id: fieldId, name: field.name, required: field.required, defaultValue: field.value ?? undefined,
            'aria-invalid': validationError ? true : undefined,
            'aria-describedby': validationError ? `${fieldId}-error` : undefined,
          };
          return <div key={field.name} className={`min-w-0 ${field.type === 'textarea' || field.render ? 'sm:col-span-2' : ''}`}>
            <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium">{field.label}</label>
            {field.render ? field.render(fieldId, setOptionsReady) : field.items ? <Select key={field.loading ? 'loading' : 'loaded'} {...props} disabled={field.loading || !!field.error}>
              <option value="">{field.loading ? 'Loading…' : field.required ? 'Select an option' : 'None'}</option>
              {field.items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select> : field.type === 'textarea' ? <Textarea {...props} maxLength={field.maxLength} />
              : field.type === 'checkbox' ? <input id={fieldId} name={field.name} type="checkbox" defaultChecked={field.value === 'true'} />
              : <Input {...props} type={field.type ?? 'text'} autoComplete={field.autoComplete ?? (field.type === 'password' ? 'new-password' : undefined)}
                min={field.min} max={field.max} step={field.step} minLength={field.minLength} maxLength={field.maxLength} />}
            {field.help && <p className="mt-1 text-xs text-muted-foreground">{field.help}</p>}
            {field.error && <p role="alert" className="mt-1 text-xs text-destructive">{field.error}</p>}
            {validationError && <p id={`${fieldId}-error`} role="alert" className="mt-1 text-xs text-destructive">{validationError}</p>}
          </div>;
        })}
      </fieldset>
      {review && <section aria-label={editor.reviewTitle ?? "Review assignment"} className="rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold">{editor.reviewTitle ?? "Review assignment"}</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">{review.values.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</dd>
        </div>)}</dl>
      </section>}
      {typeof formError === 'string' && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
      {mutation.isError && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{extractErrorMessage(mutation.error)}</p>}
    </form>
  </Modal>;
}

export function useListState() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const onSearch = (value: string) => { setSearch(value); setPage(0); };
  return { page, setPage, search, onSearch };
}
