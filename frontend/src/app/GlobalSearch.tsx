import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { QueryContent } from '@/components/Detail';
import { SearchBox } from '@/components/Records';
import { Modal } from '@/components/ui/Modal';
import { assetService, employeeService, licenseService } from '@/services/domainServices';

export function GlobalSearch({ close }: { close: () => void }) {
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState('');
  return <Modal open onClose={close} title="Search workspace" focusFieldOnTouch>
    <div className="space-y-4">
      <SearchBox value={search} onSearch={setSearch} label="Search workspace" />
      {search && <>
        {hasPermission('ASSET_READ') && <SearchResults title="Assets" term={search} path="/assets" run={() => assetService.list({ search, size: 5 })
          .then(page => page.content.map(row => ({ id: row.id, name: `${row.assetTag} · ${row.name}` })))} close={close} />}
        {hasPermission('EMPLOYEE_READ') && <SearchResults title="Employees" term={search} path="/employees" run={() => employeeService.list({ search, size: 5 })
          .then(page => page.content.map(row => ({ id: row.id, name: row.fullName })))} close={close} />}
        {hasPermission('LICENSE_READ') && <SearchResults title="Software licenses" term={search} path="/licenses" run={() => licenseService.list({ search, size: 5 })
          .then(page => page.content.map(row => ({ id: row.id, name: row.softwareName })))} close={close} />}
      </>}
    </div>
  </Modal>;
}

function SearchResults({ title, term, path, run, close }: {
  title: string; term: string; path: string; run: () => Promise<{ id: string; name: string }[]>; close: () => void;
}) {
  const query = useQuery({ queryKey: ['search', path, term], queryFn: run });
  return <section className="space-y-1"><h3 className="text-sm font-semibold">{title}</h3>
    <QueryContent query={query}>{rows => rows.length ? <ul>
      {rows.map(row => <li key={row.id}><Link to={`${path}/${row.id}`} onClick={close} className="flex min-h-11 items-center rounded-md px-2 py-1.5 text-sm text-primary hover:bg-muted [overflow-wrap:anywhere] sm:min-h-8">{row.name}</Link></li>)}
    </ul> : <p className="text-sm text-muted-foreground">No matches</p>}</QueryContent>
  </section>;
}
