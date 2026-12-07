import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader, Records, SearchBox, read, useListState, type Column } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { Modal } from '@/components/ui/Modal';
import { Details } from '@/components/Detail';
import { formatDateTime } from '@/lib/utils';
import { auditLogService } from '@/services/domainServices';
import type { AuditLogResponse } from '@/types/api';

export function Audit() {
  const state = useListState();
  const [filters, setFilters] = useState({ actionType: '', entityType: '' });
  const [selected, setSelected] = useState<AuditLogResponse>();
  const params = { page: state.page, search: state.search, ...filters };
  const query = useQuery({ queryKey: ['audit', params], queryFn: () => auditLogService.list(params) });
  const columns: Column<AuditLogResponse>[] = [
    { label: 'Time', render: row => formatDateTime(row.createdAt) },
    { label: 'Actor', render: row => row.actorUsername ?? 'System' },
    { label: 'Event', render: row => <Button size="sm" variant="ghost" className="h-auto whitespace-normal px-0 text-left text-primary" onClick={() => setSelected(row)}>{row.description}</Button> },
    { label: 'Entity', render: row => row.entityType },
  ];
  return <>
    <PageHeader title="Audit log" description="Review recorded changes and system activity." />
    <Records query={query} columns={columns} onPageChange={state.setPage}
      toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search audit log" />}
      filterCount={[filters.actionType, filters.entityType].filter(Boolean).length} filters={
      <form className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setFilters({ actionType: read(data, 'actionType').toUpperCase(), entityType: read(data, 'entityType').toUpperCase() });
        state.setPage(0);
      }}>
        <Input name="actionType" aria-label="Action type" placeholder="Action type" className="flex-1 basis-28 sm:w-36 sm:flex-none" />
        <Input name="entityType" aria-label="Entity type" placeholder="Entity type" className="flex-1 basis-28 sm:w-36 sm:flex-none" />
        <Button type="submit" variant="outline">Apply filters</Button>
      </form>
    } />
    {selected && <Modal open onClose={() => setSelected(undefined)} title="Audit event" maxWidth="2xl">
      <Details entries={[
        ['Actor', selected.actorUsername], ['Time', formatDateTime(selected.createdAt)], ['Action', selected.actionType],
        ['Entity', selected.entityType], ['Entity ID', selected.entityId], ['IP address', selected.ipAddress], ['Description', selected.description],
      ]} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{([['Before', selected.oldValues], ['After', selected.newValues]] as const).map(([label, values]) =>
        <div key={label} className="min-w-0"><h3 className="mb-1 text-sm font-medium">{label}</h3>
          <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-xs [overflow-wrap:anywhere]">{values ? JSON.stringify(values, null, 2) : '—'}</pre>
        </div>)}</div>
    </Modal>}
  </>;
}
