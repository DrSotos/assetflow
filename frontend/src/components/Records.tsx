import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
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
  return <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div><h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>;
}

export function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <Button onClick={onClick}><Plus size={16} />{children}</Button>;
}

export function SearchBox({ value, onSearch, label = 'Search' }: { value: string; onSearch: (value: string) => void; label?: string }) {
  return <form className="flex items-center gap-2" onSubmit={event => {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('search')).trim());
  }}>
    <Input key={value} name="search" defaultValue={value} aria-label={label} placeholder={label} className="min-w-0 sm:w-56" />
    <Button type="submit" variant="outline" size="icon" aria-label={`Submit ${label.toLowerCase()}`}><Search size={16} /></Button>
  </form>;
}

export function Filter({ label, value, items, onChange, all = true }: {
  label: string; value: string; items: Option[]; onChange: (value: string) => void; all?: boolean;
}) {
  const id = useId();
  return <Select id={id} aria-label={label} value={value} onChange={event => onChange(event.target.value)} className="w-auto max-w-full">
    {all && <option value="">All {label.toLowerCase()}</option>}
    {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
  </Select>;
}

export type Column<T> = { label: string; render: (row: T) => ReactNode; sort?: string };

export function RecordTable<T extends { id: string }>({ columns, rows, sort, onSort }: {
  columns: Column<T>[]; rows: T[]; sort?: string; onSort?: (sort: string) => void;
}) {
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm">
    <thead className="border-y bg-muted/50 text-xs font-medium text-muted-foreground"><tr>{columns.map(column => {
      const sorted = sort?.split(',')[0] === column.sort && Boolean(column.sort);
      const descending = sorted && sort?.endsWith(',desc');
      return <th scope="col" key={column.label} className="whitespace-nowrap px-4 py-3"
        aria-sort={sorted ? descending ? 'descending' : 'ascending' : undefined}>
        {column.sort && onSort ? <button className="hover:text-foreground" onClick={() => onSort(`${column.sort},${sorted && !descending ? 'desc' : 'asc'}`)}>
          {column.label} <span aria-hidden="true">{sorted ? descending ? '↓' : '↑' : '↕'}</span>
        </button> : column.label}
      </th>;
    })}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.id} className="border-b last:border-b-0 hover:bg-muted/30">
      {columns.map(column => <td key={column.label} className="min-w-24 px-4 py-3 align-middle">{column.render(row)}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

export function Records<T extends { id: string }>({ query, columns, onPageChange, toolbar, sort, onSort }: {
  query: { data?: PageResponse<T>; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  columns: Column<T>[]; onPageChange: (page: number) => void; toolbar?: ReactNode;
  sort?: string; onSort?: (sort: string) => void;
}) {
  const { data } = query;
  return <Card className="min-w-0">
    {toolbar && <div className="flex flex-wrap items-center gap-2 p-4">{toolbar}</div>}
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
  label?: string; message?: string; destructive?: boolean; review?: boolean;
  validate?: (data: FormData) => EditorError | undefined;
};

export function EditorDialog({ editor, close, onSaved }: { editor: Editor; close: () => void; onSaved?: () => void }) {
  const id = useId();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [formError, setFormError] = useState<EditorError>();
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
  return <Modal open onClose={() => { if (!mutation.isPending) close(); }} title={editor.title} description={editor.message}>
    <form onSubmit={submit} onChange={() => { if (typeof formError === 'object') setFormError(undefined); }} className="space-y-4">
      <fieldset disabled={mutation.isPending} className={review ? 'hidden' : 'grid gap-4 sm:grid-cols-2'}>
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
          return <div key={field.name} className={field.type === 'textarea' || field.render ? 'sm:col-span-2' : undefined}>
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
      {review && <section aria-label="Review assignment" className="rounded-lg border p-4">
        <h3 className="mb-3 text-sm font-semibold">Review assignment</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">{review.values.map(([label, value]) => <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd>
        </div>)}</dl>
      </section>}
      {typeof formError === 'string' && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
      {mutation.isError && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{extractErrorMessage(mutation.error)}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>Cancel</Button>
        {review && <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => { mutation.reset(); setReview(undefined); }}>Back to edit</Button>}
        <Button type="submit" variant={editor.destructive ? 'destructive' : 'default'} disabled={mutation.isPending || fieldsBlocked}>
          {mutation.isPending ? 'Saving…' : editor.review && !review ? 'Review assignment' : editor.label ?? 'Save changes'}
        </Button>
      </div>
    </form>
  </Modal>;
}

export function useListState() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const onSearch = (value: string) => { setSearch(value); setPage(0); };
  return { page, setPage, search, onSearch };
}
