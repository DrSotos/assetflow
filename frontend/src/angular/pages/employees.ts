import { employmentStatuses } from '@/lib/domain';
import { formatDate } from '@/lib/utils';
import type { AssignmentResponse, EmployeeResponse, EmploymentStatus, LicenseAssignmentResponse } from '@/types/api';
import type { EmployeePayload, WorkforceView } from '../api/employee-api';
import { action, badge, link, options, records, type Action, type Column, type PageLoader, type Section } from '../ui-model';
import { allOptions } from '../forms/lookups';
import { lookupField, optional, read, type Editor, type Field } from '../forms/editor-model';
import type { Workspace } from '../workspace';
import { assignmentColumns } from './assignments';
import { offboardingSections } from './offboarding';
import { reportProblem, requestResource } from './requests';

function employeeEditor(workspace: Workspace, row?: EmployeeResponse): Editor {
  const { lookups, api: { employeeService } } = workspace;
  const fields: Field[] = [
    { name: 'employeeCode', label: 'Employee code', required: true, value: row?.employeeCode, maxLength: 50 },
    { name: 'jobTitle', label: 'Job title', required: true, value: row?.jobTitle, maxLength: 120 },
    { name: 'firstName', label: 'First name', required: true, value: row?.firstName, maxLength: 100 },
    { name: 'lastName', label: 'Last name', required: true, value: row?.lastName, maxLength: 100 },
    { name: 'workEmail', label: 'Work email', required: true, type: 'email', value: row?.workEmail, maxLength: 255 },
    { name: 'phoneNumber', label: 'Phone number', value: row?.phoneNumber, maxLength: 30 },
    lookupField('departmentId', 'Department', lookups.department, {
      required: true, initial: row ? { value: row.departmentId, label: row.departmentName } : undefined,
    }),
    lookupField('officeLocationId', 'Office location', lookups.location, {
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

const employeeColumns: Column<EmployeeResponse>[] = [
  { label: 'Employee', show: row => link(row.fullName, '/employees/' + row.id, row.employeeCode) },
  { label: 'Work email', compact: 'detail', show: row => row.workEmail },
  { label: 'Department', show: row => row.departmentName },
  { label: 'Job title', compact: 'detail', show: row => row.jobTitle },
  { label: 'Assets', compact: 'detail', show: row => row.assignedAssetCount },
  { label: 'Status', show: row => badge(row.employmentStatus) },
  { label: 'Departure date', compact: 'detail', show: row => row.terminatedAt ? formatDate(row.terminatedAt) : null },
  { label: 'Actions', compact: 'wide-only', show: row => link('View profile', '/employees/' + row.id, undefined, 'View ' + row.fullName) },
];

const workforceViews: { value: WorkforceView; label: string }[] = [
  { value: 'CURRENT', label: 'Current workforce' }, { value: 'ACTIVE', label: 'Active' },
  { value: 'ON_LEAVE', label: 'On leave' }, { value: 'INACTIVE', label: 'Inactive / History' },
  { value: 'ALL', label: 'All records' },
];

export const employeesPage: PageLoader = async (workspace, _, params) => {
  const { session } = workspace;
  const departments = session.has('DEPARTMENT_READ') ? await allOptions(workspace.lookups.department) : null;
  const departureAccess = session.has('OFFBOARDING_MANAGE') || session.has('OFFBOARDING_QUEUE');
  const requested = params.get('workforce') ?? params.get('status');
  const workforce = workforceViews.find(view => view.value === requested)?.value ?? 'CURRENT';
  return {
    title: 'Employees', description: 'Manage the employee directory and review equipment allocations.',
    actions: [
      ...(session.has('EMPLOYEE_WRITE') ? [action('Add employee', () => workspace.edit(employeeEditor(workspace)), 'primary')] : []),
      ...(departureAccess ? [{ label: 'Completed / History', to: '/offboarding/history' }] : []),
    ],
    headerFilters: [{ label: 'Workforce view', value: workforce, items: workforceViews, change: value => {
      void workspace.router.navigate(['/employees'], {
        queryParams: { workforce: value, status: null, page: null }, queryParamsHandling: 'merge',
      });
    } }],
    table: records(employeeColumns, (query, page) => workspace.api.employeeService.list({
      page, search: query.search, workforce, departmentId: query['departmentId'],
      openOffboarding: departureAccess && query['openOffboarding'] === 'true' ? true : undefined,
    }), {
      routeState: true, poll: 30_000, search: 'Search employees', filters: [
        ...(departments ? [{ name: 'departmentId', label: 'Departments', items: departments }] : []),
        ...(departureAccess ? [{ name: 'openOffboarding', label: 'Offboarding', items: [{ value: 'true', label: 'Open departures' }] }] : []),
      ],
    }),
  };
};

function profile(self: boolean): PageLoader {
  return async (workspace, id) => {
    const { session, api: { employeeService, offboardingService } } = workspace;
    const employeeId = self ? session.user()?.employeeId : id;
    if (!employeeId) return {
      title: 'My equipment', empty: 'No employee profile linked',
      emptyDescription: 'Your account needs an employee profile to display assigned equipment.',
    };
    const mayReview = !self && (session.has('OFFBOARDING_MANAGE') || session.has('OFFBOARDING_QUEUE'));
    const [row, assets, checklist] = await Promise.all([
      employeeService.getById(employeeId), employeeService.getAssets(employeeId),
      mayReview ? offboardingService.review(employeeId) : null,
    ]);
    const actions: Action[] = [];
    if (self && session.has('REQUEST_SUBMIT')) actions.push(requestResource(workspace));
    if (!self && session.has('EMPLOYEE_EDIT')) actions.push(action('Edit employee', () => workspace.edit(employeeEditor(workspace, row))));
    if (!self && session.has('EMPLOYEE_LEAVE') && (!checklist?.departureDate || checklist.cancelledAt || checklist.departureDate > checklist.businessDate)) {
      actions.push(action('Change status', () => workspace.edit({
        title: 'Change employment status',
        message: session.has('OFFBOARDING_MANAGE') ? 'To end employment, choose Start offboarding on the employee profile.' : undefined,
        fields: [{ name: 'status', label: 'Employment status', required: true,
          value: row.employmentStatus === 'INACTIVE' ? 'ACTIVE' : row.employmentStatus, items: options(['ACTIVE', 'ON_LEAVE']) }],
        submit: data => employeeService.updateStatus(employeeId, read(data, 'status') as EmploymentStatus, null),
      })));
    }
    const sections: Section[] = checklist ? offboardingSections(workspace, checklist, row.employmentStatus !== 'INACTIVE', false, row.employeeCode) : [];
    sections.push({
      title: 'Assigned equipment', actions: self && session.has('REQUEST_SUBMIT') ? [reportProblem(workspace, assets)] : [],
      list: assets.map(asset => ({ id: asset.id, title: link(`${asset.assetTag} · ${asset.name}`, '/assets/' + asset.id), detail: badge(asset.status) })),
    });
    if (session.has('ASSIGNMENT_READ') || self) {
      const columns = assignmentColumns.filter(column => column.label !== 'Employee').map(column =>
        self && column.label === 'Asset' ? { ...column, show: (item: AssignmentResponse) => `${item.assetTag} · ${item.assetName}` } : column);
      sections.push({ title: 'Assignment history', table: records(columns, (_, page) => employeeService.getAssignments(employeeId, page)) });
    }
    if (session.has('LICENSE_READ') || self) {
      const columns: Column<LicenseAssignmentResponse>[] = [
        { label: 'Software', show: item => session.has('LICENSE_READ') ? link(item.softwareName, '/licenses/' + item.licenseId) : item.softwareName },
        { label: 'Vendor', show: item => item.softwareVendor },
        { label: 'Allocated', show: item => formatDate(item.assignedAt) },
        { label: 'Status', show: item => badge(item.status) },
      ];
      sections.push({ title: 'Software licenses', table: records(columns, (_, page) => employeeService.getLicenses(employeeId, page)) });
    }
    return {
      layout: 'profile', title: self ? 'My equipment' : row.fullName, description: self ? row.fullName : row.employeeCode,
      back: self ? undefined : { label: '← Back to employees', to: '/employees' }, actions, sections,
      details: [
        ['Work email', row.workEmail], ['Phone number', row.phoneNumber], ['Job title', row.jobTitle], ['Department', row.departmentName],
        ['Office location', row.officeLocationName], ['Hire date', formatDate(row.hireDate)], ['Status', badge(row.employmentStatus)],
        ['Termination date', formatDate(row.terminatedAt)],
      ],
    };
  };
}

export const employeePage = profile(false);
export const equipmentPage = profile(true);
