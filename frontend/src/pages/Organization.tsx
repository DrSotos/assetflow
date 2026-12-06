import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/app/AuthContext';
import { employeeLookup, lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, PageHeader, Records, SearchBox, optional, read, useListState, type Column, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { departmentService, locationService } from '@/services/domainServices';
import type { DepartmentResponse, LocationResponse } from '@/types/api';

function departmentEditor(row?: DepartmentResponse): Editor {
  return {
    title: row ? 'Edit department' : 'Add department', fields: [
      { name: 'code', label: 'Department code', required: true, value: row?.code, maxLength: 50 },
      { name: 'name', label: 'Name', required: true, value: row?.name, maxLength: 120 },
      lookupField('managerId', 'Manager', 'employees', employeeLookup(), {
        initial: row?.managerId ? { value: row.managerId, label: row.managerName ?? row.managerId } : undefined,
      }),
      { name: 'description', label: 'Description', value: row?.description, type: 'textarea', maxLength: 2000 },
    ], submit: data => {
      const payload = { code: read(data, 'code'), name: read(data, 'name'), managerId: optional(data, 'managerId'), description: optional(data, 'description') };
      return row ? departmentService.update(row.id, payload) : departmentService.create(payload);
    },
  };
}

export function Departments() {
  const { hasPermission } = useAuth();
  const state = useListState();
  const [editor, setEditor] = useState<Editor>();
  const params = { search: state.search, page: state.page };
  const query = useQuery({ queryKey: ['departments', params], queryFn: () => departmentService.list(params) });
  const writable = hasPermission('DEPARTMENT_WRITE');
  const columns: Column<DepartmentResponse>[] = [
    { label: 'Code', render: row => row.code }, { label: 'Department', render: row => row.name },
    { label: 'Manager', render: row => row.managerName ?? '—' }, { label: 'Employees', render: row => row.employeeCount },
    { label: 'Description', render: row => row.description ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', render: row => <Button size="sm" variant="outline" onClick={() => setEditor(departmentEditor(row))}>Edit</Button> });
  return <>
    <PageHeader title="Departments" actions={writable && <AddButton onClick={() => setEditor(departmentEditor())}>Add department</AddButton>} />
    <Records query={query} columns={columns} onPageChange={state.setPage} toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search departments" />} />
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </>;
}

function locationEditor(row?: LocationResponse): Editor {
  const fields: Field[] = [
    { name: 'name', label: 'Name', value: row?.name, required: true, maxLength: 120 },
    { name: 'building', label: 'Building', value: row?.building, maxLength: 120 },
    { name: 'floor', label: 'Floor', value: row?.floor, maxLength: 50 },
    { name: 'officeAddress', label: 'Office address', value: row?.officeAddress, maxLength: 500 },
    { name: 'description', label: 'Description', value: row?.description, type: 'textarea', maxLength: 2000 },
  ];
  return { title: row ? 'Edit location' : 'Add location', fields, submit: data => {
    const payload = {
      name: read(data, 'name'), building: optional(data, 'building'), floor: optional(data, 'floor'),
      officeAddress: optional(data, 'officeAddress'), description: optional(data, 'description'),
    };
    return row ? locationService.update(row.id, payload) : locationService.create(payload);
  } };
}

export function Locations() {
  const { hasPermission } = useAuth();
  const state = useListState();
  const [editor, setEditor] = useState<Editor>();
  const params = { search: state.search, page: state.page };
  const query = useQuery({ queryKey: ['locations', params], queryFn: () => locationService.list(params) });
  const writable = hasPermission('LOCATION_WRITE');
  const columns: Column<LocationResponse>[] = [
    { label: 'Location', render: row => row.name }, { label: 'Building', render: row => row.building ?? '—' },
    { label: 'Floor', render: row => row.floor ?? '—' }, { label: 'Address', render: row => row.officeAddress ?? '—' },
    { label: 'Description', render: row => row.description ?? '—' },
  ];
  if (writable) columns.push({ label: 'Actions', render: row => <Button size="sm" variant="outline" onClick={() => setEditor(locationEditor(row))}>Edit</Button> });
  return <>
    <PageHeader title="Locations" actions={writable && <AddButton onClick={() => setEditor(locationEditor())}>Add location</AddButton>} />
    <Records query={query} columns={columns} onPageChange={state.setPage} toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search locations" />} />
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </>;
}
