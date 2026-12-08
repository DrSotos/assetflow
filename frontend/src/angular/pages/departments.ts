import type { DepartmentResponse } from '@/types/api';
import { lookupField, optional, read, type Editor } from '../forms/editor-model';
import { action, records, type Column, type PageLoader } from '../ui-model';
import type { Workspace } from '../workspace';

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
