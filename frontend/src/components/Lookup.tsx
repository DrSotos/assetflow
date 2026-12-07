import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { assetService, departmentService, employeeService, locationService, userService } from '@/services/domainServices';
import { extractErrorMessage } from '@/services/apiClient';
import type { AssetStatus, PageResponse } from '@/types/api';
import type { Field, Option } from './Records';
import { Button } from './ui/Button';
import { Input, Select } from './ui/FormControls';

type LookupPage = (search: string, page: number) => Promise<PageResponse<{ id: string; label: string }>>;
const SEARCH_DELAY_MS = 250;

export async function allOptions(load: LookupPage): Promise<Option[]> {
  const first = await load('', 0);
  const rows = [...first.content];
  for (let page = 1; page < first.totalPages; page++) rows.push(...(await load('', page)).content);
  return rows.map(row => ({ value: row.id, label: row.label }));
}

function display<T extends { id: string }>(result: PageResponse<T>, label: (row: T) => string): PageResponse<{ id: string; label: string }> {
  return { ...result, content: result.content.map(row => ({ id: row.id, label: label(row) })) };
}

function Lookup({ id, name, label, load, scope, initial, required, exclude }: {
  id: string; name: string; label: string; load: LookupPage; scope: string;
  initial?: Option; required?: boolean; exclude?: string;
}) {
  const [picked, setPicked] = useState(initial);
  const [search, setSearch] = useState('');
  const [{ search: appliedSearch, page }, setCriteria] = useState({ search: '', page: 0 });
  const searchTerm = search.trim();
  const waitingForSearch = searchTerm !== appliedSearch;
  useEffect(() => {
    if (!waitingForSearch) return;
    const timer = window.setTimeout(() => setCriteria({ search: searchTerm, page: 0 }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchTerm, waitingForSearch]);

  const query = useQuery({ queryKey: ['lookup', scope, page, appliedSearch], queryFn: () => load(appliedSearch, page) });
  const rows = waitingForSearch ? [] : query.data?.content ?? [];
  const items = rows.filter(row => row.id !== exclude).map(row => ({ value: row.id, label: row.label }));
  if (picked && !items.some(item => item.value === picked.value)) items.unshift(picked);
  return <div className="space-y-2">
    <Input id={`${id}-search`} aria-label={`Search ${label.toLowerCase()} options`} placeholder={`Search ${label.toLowerCase()}`} value={search}
      onChange={event => setSearch(event.target.value)} onKeyDown={event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (waitingForSearch && !event.nativeEvent.isComposing) setCriteria({ search: searchTerm, page: 0 });
      }} />
    <Select id={id} name={name} required={required} value={picked?.value ?? ''}
      onChange={event => setPicked(items.find(item => item.value === event.target.value))}>
      <option value="">{waitingForSearch || query.isPending ? 'Loading…' : required ? 'Select an option' : 'None'}</option>
      {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
    </Select>
    {!waitingForSearch && query.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(query.error)} <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>Retry</Button></p>}
    {!waitingForSearch && !!query.data && query.data.totalPages > 1 && <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setCriteria({ search: appliedSearch, page: page - 1 })}>Previous options</Button>
      <span>{page + 1} / {query.data.totalPages}</span>
      <Button type="button" size="sm" variant="outline" disabled={query.data.last} onClick={() => setCriteria({ search: appliedSearch, page: page + 1 })}>Next options</Button>
    </div>}
  </div>;
}

export function lookupField(name: string, label: string, scope: string, load: LookupPage, config: {
  required?: boolean; initial?: Option; exclude?: string;
} = {}): Field {
  return { name, label, render: id => <Lookup id={id} name={name} label={label} scope={scope} load={load} {...config} /> };
}

export function assetLookup(status?: AssetStatus) {
  return (search: string, page: number) => assetService.list({ search, page, status }).then(result => display(result, row => `${row.assetTag} · ${row.name}`));
}

export function employeeLookup(active = false) {
  return (search: string, page: number) => employeeService.list({ search, page, status: active ? 'ACTIVE' : undefined })
    .then(result => display(result, row => `${row.fullName} · ${row.employeeCode}`));
}

export const departmentLookup: LookupPage = (search, page) => departmentService.list({ search, page }).then(result => display(result, row => row.name));
export const locationLookup: LookupPage = (search, page) => locationService.list({ search, page }).then(result => display(result, row => row.name));
export const technicianLookup: LookupPage = (search, page) => userService.list({ search, page, role: 'IT_TECHNICIAN' }).then(result => display(result, row => row.username));
