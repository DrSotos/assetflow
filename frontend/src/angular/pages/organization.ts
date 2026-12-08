import type { DepartmentResponse, LocationResponse } from '@/types/api';
import { action, lookupField, optional, read, records, type Column, type Editor, type Field, type PageLoader, type Workspace } from '../ui-model';

function departmentEditor(workspace: Workspace, row?: DepartmentResponse): Editor {
  const api = workspace.api.departmentService;
  return {
    title: row ? 'Edit department' : 'Add department', fields: [
      { name: 'code', label: 'Department code', required: true, value: row?.code, maxLength: 50 },
      { name: 'name', label: 'Name', required: true, value: row?.name, maxLength: 120 },
      lookupField('managerId', 'Manager', workspace.lookups.employee(), {
        initial: row?.managerId ? { value: row.managerId, label: row.managerName ?? row.managerId } : undefined,
      }),
      { name: 'description', label: 'Description', value: row?.description, type: 'textarea', maxLength: 2000 },
    ], submit: data => {
      const payload = { code: read(data, 'code'), name: read(data, 'name'), managerId: optional(data, 'managerId'), description: optional(data, 'description') };
      return row ? api.update(row.id, payload) : api.create(payload);
    },
  };
}

export const departmentsPage: PageLoader = workspace => {
  const writable = workspace.session.has('DEPARTMENT_WRITE');
  const columns: Column<DepartmentResponse>[] = [
    { label: 'Code', show: row => row.code }, { label: 'Department', show: row => row.name },
    { label: 'Manager', show: row => row.managerName ?? '—' }, { label: 'Employees', show: row => row.employeeCount },
    { label: 'Description', show: row => row.description ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', show: row => ({ actions: [action('Edit', () => workspace.edit(departmentEditor(workspace, row)))] }) });
  return {
    title: 'Departments',
    actions: writable ? [action('Add department', () => workspace.edit(departmentEditor(workspace)), 'primary')] : [],
    table: records(columns, (query, page) => workspace.api.departmentService.list({ page, search: query.search }), { search: 'Search departments' }),
  };
};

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
