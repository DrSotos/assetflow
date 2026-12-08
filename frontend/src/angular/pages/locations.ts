import type { LocationResponse } from '@/types/api';
import { optional, read, type Editor, type Field } from '../forms/editor-model';
import { action, records, type Column, type PageLoader } from '../ui-model';
import type { Workspace } from '../workspace';

function locationEditor(workspace: Workspace, row?: LocationResponse): Editor {
  const api = workspace.api.locationService;
  const fields: Field[] = [
    { name: 'name', label: 'Name', value: row?.name, required: true, maxLength: 120 },
    { name: 'building', label: 'Building', value: row?.building, maxLength: 120 },
    { name: 'floor', label: 'Floor', value: row?.floor, maxLength: 50 },
    { name: 'officeAddress', label: 'Office address', value: row?.officeAddress, maxLength: 500 },
    { name: 'description', label: 'Description', value: row?.description, type: 'textarea', maxLength: 2000 },
  ];
  return { title: row ? 'Edit location' : 'Add location', fields, submit: data => {
    const payload = { name: read(data, 'name'), building: optional(data, 'building'), floor: optional(data, 'floor'),
      officeAddress: optional(data, 'officeAddress'), description: optional(data, 'description') };
    return row ? api.update(row.id, payload) : api.create(payload);
  } };
}

export const locationsPage: PageLoader = workspace => {
  const writable = workspace.session.has('LOCATION_WRITE');
  const columns: Column<LocationResponse>[] = [
    { label: 'Location', show: row => row.name }, { label: 'Building', show: row => row.building ?? '—' },
    { label: 'Floor', show: row => row.floor ?? '—' }, { label: 'Address', show: row => row.officeAddress ?? '—' },
    { label: 'Description', show: row => row.description ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', show: row => ({ actions: [action('Edit', () => workspace.edit(locationEditor(workspace, row)))] }) });
  return {
    title: 'Locations',
    actions: writable ? [action('Add location', () => workspace.edit(locationEditor(workspace)), 'primary')] : [],
    table: records(columns, (query, page) => workspace.api.locationService.list({ page, search: query.search }), { search: 'Search locations' }),
  };
};
