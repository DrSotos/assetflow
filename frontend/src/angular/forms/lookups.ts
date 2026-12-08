import { Injectable, inject } from '@angular/core';
import type { AssetStatus, PageResponse } from '@/types/api';
import { DomainApi } from '../api/domain-api';
import type { Option } from '../ui-model';

export type Lookup = (search: string, page: number) => Promise<PageResponse<{ id: string; label: string }>>;

function display<T extends { id: string }>(result: PageResponse<T>, label: (row: T) => string) {
  return { ...result, content: result.content.map(row => ({ id: row.id, label: label(row) })) };
}

@Injectable({ providedIn: 'root' })
export class Lookups {
  private readonly api = inject(DomainApi);
  asset = (status?: AssetStatus): Lookup => (search, page) =>
    this.api.assetService.list({ search, page, status }).then(result => display(result, row => `${row.assetTag} · ${row.name}`));
  employee = (active = false): Lookup => (search, page) =>
    this.api.employeeService.list({ search, page, status: active ? 'ACTIVE' : undefined, assignable: active || undefined })
      .then(result => display(result, row => `${row.fullName} · ${row.employeeCode}`));
  department: Lookup = (search, page) => this.api.departmentService.list({ search, page }).then(result => display(result, row => row.name));
  location: Lookup = (search, page) => this.api.locationService.list({ search, page }).then(result => display(result, row => row.name));
  technician: Lookup = (search, page) => this.api.maintenanceService.technicians(search, page).then(result => display(result, row => row.username));
  availableLicense: Lookup = (search, page) => this.api.licenseService.list({ search, page, available: true })
    .then(result => display(result, row => `${row.softwareName} (${row.availableSeats} available)`));
}

export async function allOptions(load: Lookup): Promise<Option[]> {
  const first = await load('', 0);
  const remaining = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) },
    (_, index) => load('', index + 1)));
  return [first, ...remaining].flatMap(page => page.content.map(row => ({ value: row.id, label: row.label })));
}
