import { useEffect, useLayoutEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { assetService, departmentService, employeeService, locationService, maintenanceService, licenseService } from '@/services/domainServices';
import { extractErrorMessage } from '@/services/apiClient';
import type { AssetStatus, PageResponse } from '@/types/api';
import type { Field, Option } from './Records';
import { Button } from './ui/Button';
import { Input, Select } from './ui/FormControls';

type LookupPage = (search: string, page: number) => Promise<PageResponse<{ id: string; label: string }>>;
type LookupCriteria = { search: string; page: number };
type LookupChoice = { option: Option; source?: LookupCriteria };
const SEARCH_DELAY_MS = 250;
const lookupKey = (scope: string, { page, search }: LookupCriteria) => ['lookup', scope, page, search];

export async function allOptions(load: LookupPage): Promise<Option[]> {
  const first = await load('', 0);
  const rows = [...first.content];
  for (let page = 1; page < first.totalPages; page++) rows.push(...(await load('', page)).content);
  return rows.map(row => ({ value: row.id, label: row.label }));
}

function display<T extends { id: string }>(result: PageResponse<T>, label: (row: T) => string): PageResponse<{ id: string; label: string }> {
  return { ...result, content: result.content.map(row => ({ id: row.id, label: label(row) })) };
}

function Lookup({ id, name, label, load, scope, initial, required, exclude, waitForOptions, setOptionsReady }: {
  id: string; name: string; label: string; load: LookupPage; scope: string;
  initial?: Option; required?: boolean; exclude?: string; waitForOptions?: boolean;
  setOptionsReady: (name: string, ready: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<LookupChoice | undefined>(initial ? { option: initial } : undefined);
  const [search, setSearch] = useState('');
  const [criteria, setCriteria] = useState<LookupCriteria>({ search: '', page: 0 });
  const { search: appliedSearch, page } = criteria;
  const searchTerm = search.trim();
  const waitingForSearch = searchTerm !== appliedSearch;
  useEffect(() => {
    if (!waitingForSearch) return;
    const timer = window.setTimeout(() => setCriteria({ search: searchTerm, page: 0 }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchTerm, waitingForSearch]);

  const query = useQuery({
    queryKey: lookupKey(scope, criteria), queryFn: () => load(appliedSearch, page),
    refetchOnMount: waitForOptions ? 'always' : true,
    refetchOnWindowFocus: waitForOptions ? 'always' : true,
  });
  const loading = waitingForSearch || query.isPending || (waitForOptions && (query.isFetching || query.isPaused));
  const blocked = Boolean(waitForOptions && (loading || query.isError));
  const rows = loading || blocked ? [] : query.data?.content ?? [];
  const items = rows.filter(row => row.id !== exclude).map(row => ({ value: row.id, label: row.label }));
  const pickedIsVisible = items.some(item => item.value === picked?.option.value);
  const source = picked?.source;
  const pickedFromCurrentPage = source?.page === page && source.search === appliedSearch;
  const pickedInvalid = Boolean(waitForOptions && source && !pickedIsVisible && (
    pickedFromCurrentPage ? !blocked : queryClient.getQueryState(lookupKey(scope, source))?.isInvalidated
  ));
  useLayoutEffect(() => {
    if (pickedInvalid) setPicked(undefined);
    if (waitForOptions) setOptionsReady(name, !blocked && !pickedInvalid);
  }, [blocked, name, pickedInvalid, setOptionsReady, waitForOptions]);

  const selection = blocked || pickedInvalid ? undefined : picked?.option;
  if (selection && !pickedIsVisible) items.unshift(selection);
  return <div className="space-y-2">
    <Input id={`${id}-search`} aria-label={`Search ${label.toLowerCase()} options`} placeholder={`Search ${label.toLowerCase()}`} value={search}
      onChange={event => setSearch(event.target.value)} onKeyDown={event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (waitingForSearch && !event.nativeEvent.isComposing) setCriteria({ search: searchTerm, page: 0 });
      }} />
    <Select id={id} name={name} required={required} disabled={blocked} aria-busy={loading || undefined} value={selection?.value ?? ''}
      onChange={event => {
        const option = items.find(item => item.value === event.target.value);
        setPicked(option ? { option, source: criteria } : undefined);
      }}>
      <option value="">{loading ? 'Loading…' : required ? 'Select an option' : 'None'}</option>
      {items.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
    </Select>
    {!waitingForSearch && query.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(query.error)} <Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>Retry</Button></p>}
    {!loading && !blocked && !!query.data && query.data.totalPages > 1 && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setCriteria({ search: appliedSearch, page: page - 1 })}>Previous options</Button>
      <span>{page + 1} / {query.data.totalPages}</span>
      <Button type="button" size="sm" variant="outline" disabled={query.data.last} onClick={() => setCriteria({ search: appliedSearch, page: page + 1 })}>Next options</Button>
    </div>}
  </div>;
}

export function lookupField(name: string, label: string, scope: string, load: LookupPage, config: {
  required?: boolean; initial?: Option; exclude?: string; waitForOptions?: boolean;
} = {}): Field {
  return { name, label, waitForOptions: config.waitForOptions,
    render: (id, setOptionsReady) => <Lookup id={id} name={name} label={label} scope={scope} load={load} setOptionsReady={setOptionsReady} {...config} /> };
}

export function assetLookup(status?: AssetStatus) {
  return (search: string, page: number) => assetService.list({ search, page, status }).then(result => display(result, row => `${row.assetTag} · ${row.name}`));
}

export function employeeLookup(active = false) {
  return (search: string, page: number) => employeeService.list({ search, page, status: active ? 'ACTIVE' : undefined, assignable: active || undefined })
    .then(result => display(result, row => `${row.fullName} · ${row.employeeCode}`));
}

export const availableLicenseLookup: LookupPage = (search, page) =>
  licenseService.list({ search, page, available: true }).then(result =>
    display(result, row => `${row.softwareName} (${row.availableSeats} available)`));

export const departmentLookup: LookupPage = (search, page) => departmentService.list({ search, page }).then(result => display(result, row => row.name));
export const locationLookup: LookupPage = (search, page) => locationService.list({ search, page }).then(result => display(result, row => row.name));
export const technicianLookup: LookupPage = (search, page) => maintenanceService.technicians(search, page).then(result => display(result, row => row.username));
