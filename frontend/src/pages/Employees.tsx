import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { Details, QueryContent, Section, SmallList } from '@/components/Detail';
import { allOptions, departmentLookup, locationLookup, lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, SearchBox, optional, options, read, useListState, type Column, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { EmptyState, StatusBadge } from '@/components/ui/Feedback';
import { employmentStatuses } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import { employeeService, type EmployeePayload } from '@/services/domainServices';
import type { AssignmentResponse, EmployeeResponse, EmploymentStatus, LicenseAssignmentResponse } from '@/types/api';
import { assignmentColumns } from './Assets';
import { OffboardingProfile, useOffboarding } from './Offboarding';
import { ReportProblemButton, RequestResourceButton } from './Requests';

const employeeColumns: Column<EmployeeResponse>[] = [
  { label: 'Employee', render: row => <><Link className="font-medium text-primary hover:underline" to={`/employees/${row.id}`}>{row.fullName}</Link><div className="text-xs text-muted-foreground">{row.employeeCode}</div></> },
  { label: 'Work email', compact: 'detail', render: row => row.workEmail },
  { label: 'Department', render: row => row.departmentName },
  { label: 'Job title', compact: 'detail', render: row => row.jobTitle },
  { label: 'Assets', compact: 'detail', render: row => row.assignedAssetCount },
  { label: 'Status', render: row => <StatusBadge value={row.employmentStatus} /> },
  { label: 'Actions', compact: 'wide-only', render: row => <Link className="text-sm font-medium text-primary hover:underline" aria-label={`View ${row.fullName}`} to={`/employees/${row.id}`}>View profile</Link> },
];

function employeeEditor(row?: EmployeeResponse): Editor {
  const fields: Field[] = [
    { name: 'employeeCode', label: 'Employee code', required: true, value: row?.employeeCode, maxLength: 50 },
    { name: 'jobTitle', label: 'Job title', required: true, value: row?.jobTitle, maxLength: 120 },
    { name: 'firstName', label: 'First name', required: true, value: row?.firstName, maxLength: 100 },
    { name: 'lastName', label: 'Last name', required: true, value: row?.lastName, maxLength: 100 },
    { name: 'workEmail', label: 'Work email', required: true, type: 'email', value: row?.workEmail, maxLength: 255 },
    { name: 'phoneNumber', label: 'Phone number', value: row?.phoneNumber, maxLength: 30 },
    lookupField('departmentId', 'Department', 'departments', departmentLookup, {
      required: true, initial: row ? { value: row.departmentId, label: row.departmentName } : undefined,
    }),
    lookupField('officeLocationId', 'Office location', 'locations', locationLookup, {
      initial: row?.officeLocationId ? { value: row.officeLocationId, label: row.officeLocationName ?? row.officeLocationId } : undefined,
    }),
    { name: 'hireDate', label: 'Hire date', required: true, type: 'date', value: row?.hireDate },
  ];
  if (!row) fields.push({ name: 'employmentStatus', label: 'Employment status', required: true, items: options(employmentStatuses), value: 'ACTIVE' });
  return { title: row ? 'Edit employee' : 'Add employee', fields, submit: data => {
    const payload: EmployeePayload = {
      employeeCode: read(data, 'employeeCode'), jobTitle: read(data, 'jobTitle'), firstName: read(data, 'firstName'), lastName: read(data, 'lastName'),
      workEmail: read(data, 'workEmail'), phoneNumber: optional(data, 'phoneNumber'), departmentId: read(data, 'departmentId'),
      officeLocationId: optional(data, 'officeLocationId'), hireDate: read(data, 'hireDate'),
      employmentStatus: row?.employmentStatus ?? read(data, 'employmentStatus') as EmploymentStatus,
    };
    return row ? employeeService.update(row.id, payload) : employeeService.create(payload);
  } };
}

export function Employees() {
  const { hasPermission } = useAuth();
  const state = useListState();
  const [status, setStatus] = useState<EmploymentStatus | ''>('');
  const [departmentId, setDepartment] = useState('');
  const [creating, setCreating] = useState(false);
  const departments = useQuery({ queryKey: ['departments', 'options'], queryFn: () => allOptions(departmentLookup), enabled: hasPermission('DEPARTMENT_READ') });
  const params = { page: state.page, search: state.search, status, departmentId };
  const query = useQuery({ queryKey: ['employees', params], queryFn: () => employeeService.list(params) });
  return <>
    <PageHeader title="Employees" description="Manage the employee directory and review equipment allocations."
      actions={hasPermission('EMPLOYEE_WRITE') && <AddButton onClick={() => setCreating(true)}>Add employee</AddButton>} />
    <Records query={query} columns={employeeColumns} onPageChange={state.setPage}
      toolbar={<SearchBox value={state.search} onSearch={state.onSearch} label="Search employees" />}
      filterCount={[status, departmentId].filter(Boolean).length} onClearFilters={() => { setStatus(''); setDepartment(''); state.setPage(0); }} filters={<>
      {departments.data && <Filter label="Departments" value={departmentId} items={departments.data} onChange={value => { setDepartment(value); state.setPage(0); }} />}
      <Filter label="Statuses" value={status} items={options(employmentStatuses)} onChange={value => { setStatus(value as EmploymentStatus | ''); state.setPage(0); }} />
    </>} />
    {creating && <EditorDialog editor={employeeEditor()} close={() => setCreating(false)} />}
  </>;
}

export function EmployeeDetail({ self = false }: { self?: boolean }) {
  const { id } = useParams();
  const { user } = useAuth();
  const employeeId = self ? user?.employeeId : id;
  if (!employeeId) return <><PageHeader title="My equipment" /><EmptyState title="No employee profile linked" description="Your account needs an employee profile to display assigned equipment." /></>;
  return <EmployeeProfile key={employeeId} id={employeeId} self={self} />;
}

function EmployeeProfile({ id, self }: { id: string; self: boolean }) {
  const auth = useAuth();
  const [assignmentPage, setAssignmentPage] = useState(0);
  const [licensePage, setLicensePage] = useState(0);
  const [action, setAction] = useState<'edit' | 'status'>();
  const showOffboarding = !self && (auth.hasPermission('OFFBOARDING_MANAGE') || auth.hasPermission('OFFBOARDING_QUEUE'));
  const offboarding = useOffboarding(id, showOffboarding);
  const employee = useQuery({ queryKey: ['employee', id], queryFn: () => employeeService.getById(id),
    refetchInterval: showOffboarding ? 30_000 : false });
  const assets = useQuery({ queryKey: ['employee', id, 'assets'], queryFn: () => employeeService.getAssets(id) });
  const canReadAssignments = auth.hasPermission('ASSIGNMENT_READ') || self;
  const canReadLicenses = auth.hasPermission('LICENSE_READ') || self;
  const assignments = useQuery({ queryKey: ['employee', id, 'assignments', assignmentPage], queryFn: () => employeeService.getAssignments(id, assignmentPage), enabled: canReadAssignments });
  const licenses = useQuery({ queryKey: ['employee', id, 'licenses', licensePage], queryFn: () => employeeService.getLicenses(id, licensePage), enabled: canReadLicenses });
  const licenseColumns: Column<LicenseAssignmentResponse>[] = [
    { label: 'Software', render: row => auth.hasPermission('LICENSE_READ') ? <Link className="text-primary hover:underline" to={`/licenses/${row.licenseId}`}>{row.softwareName}</Link> : row.softwareName },
    { label: 'Vendor', render: row => row.softwareVendor },
    { label: 'Allocated', render: row => formatDate(row.assignedAt) },
    { label: 'Status', render: row => <StatusBadge value={row.status} /> },
  ];
  return <QueryContent query={employee}>{row => <div className="space-y-6">
    {!self && <Link className="text-sm text-primary hover:underline" to="/employees">← Back to employees</Link>}
    <PageHeader title={self ? 'My equipment' : row.fullName} description={self ? row.fullName : row.employeeCode}
      actions={self ? (auth.hasPermission('REQUEST_SUBMIT') && <RequestResourceButton />) : <>
        {auth.hasPermission('EMPLOYEE_EDIT') && <Button variant="outline" onClick={() => setAction('edit')}>Edit employee</Button>}
        {auth.hasPermission('EMPLOYEE_LEAVE') && (!offboarding.data?.departureDate || offboarding.data.cancelledAt
          || offboarding.data.departureDate > offboarding.data.businessDate)
          && <Button variant="outline" onClick={() => setAction('status')}>Change status</Button>}
      </>} />
    <Details entries={[
      ['Work email', row.workEmail], ['Phone number', row.phoneNumber], ['Job title', row.jobTitle], ['Department', row.departmentName],
      ['Office location', row.officeLocationName], ['Hire date', formatDate(row.hireDate)], ['Status', <StatusBadge value={row.employmentStatus} />],
      ['Termination date', formatDate(row.terminatedAt)],
    ]} />
    {showOffboarding && <QueryContent query={offboarding}>{checklist =>
      <OffboardingProfile checklist={checklist} mayStart={row.employmentStatus !== 'INACTIVE'} />
    }</QueryContent>}
    <Section title="Assigned equipment"><QueryContent query={assets}>{items => <>
      {self && auth.hasPermission('REQUEST_SUBMIT') && <ReportProblemButton assets={items} />}
      <SmallList items={items.map(asset => ({
      id: asset.id, title: <Link className="text-primary hover:underline" to={`/assets/${asset.id}`}>{asset.assetTag} · {asset.name}</Link>, detail: <StatusBadge value={asset.status} />,
    }))} />
    </>}</QueryContent></Section>
    {canReadAssignments && <Section title="Assignment history"><Records query={assignments} columns={assignmentColumns.filter(column => column.label !== 'Employee').map(column =>
      self && column.label === 'Asset' ? { ...column, render: (record: AssignmentResponse) => `${record.assetTag} · ${record.assetName}` } : column)} onPageChange={setAssignmentPage} /></Section>}
    {canReadLicenses && <Section title="Software licenses"><Records query={licenses} columns={licenseColumns} onPageChange={setLicensePage} /></Section>}
    {action && <EditorDialog close={() => setAction(undefined)} editor={action === 'edit' ? employeeEditor(row) : {
      title: 'Change employment status', fields: [
        { name: 'status', label: 'Employment status', required: true, value: row.employmentStatus === 'INACTIVE' ? 'ACTIVE' : row.employmentStatus, items: options(['ACTIVE', 'ON_LEAVE']) },
      ], submit: data => employeeService.updateStatus(id, read(data, 'status') as EmploymentStatus, null),
    }} />}
  </div>}</QueryContent>;
}
