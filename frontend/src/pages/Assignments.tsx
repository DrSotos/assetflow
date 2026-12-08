import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { assetLookup, employeeLookup, lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, optional, options, read, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { formatDate } from '@/lib/utils';
import { assetConditions } from '@/lib/domain';
import { assignmentService } from '@/services/domainServices';
import type { AssetCondition, AssignmentResponse } from '@/types/api';
import { assignmentColumns } from './Assets';

const lists = { active: 'listActive', overdue: 'listOverdue', history: 'listHistory', all: 'listAll' } as const;
type List = keyof typeof lists;

export function assignmentEditor(action: 'assign' | 'return' | 'transfer',
  row?: Pick<AssignmentResponse, 'id' | 'assetName' | 'employeeId' | 'employeeName'> & { assetTag?: string }): Editor {
  const employee = lookupField(action === 'transfer' ? 'targetEmployeeId' : 'employeeId', action === 'transfer' ? 'New employee' : 'Employee',
    'active-employees', employeeLookup(true), { required: true, exclude: row?.employeeId, waitForOptions: true });
  const expected: Field = { name: 'expectedReturnDate', label: 'Expected return date', type: 'date' };
  const assignmentsNotes: Field = { name: 'assignmentNotes', label: 'Assignment notes', type: 'textarea', maxLength: 2000 };
  const returnNotes: Field = { name: 'returnNotes', label: 'Return notes', type: 'textarea', maxLength: 2000 };
  const returnCondition: Field = { name: 'returnCondition', label: 'Return condition', items: options(assetConditions) };

  if (action === 'return' && row) return {
    title: 'Return equipment', message: `${[row.assetTag, row.assetName, row.employeeName].filter(Boolean).join(' · ')}`, label: 'Confirm return',
    fields: [{ name: 'actualReturnDate', label: 'Return date', type: 'date' }, { ...returnCondition, required: true }, returnNotes],
    submit: data => assignmentService.returnAsset(row.id, {
      actualReturnDate: optional(data, 'actualReturnDate') ?? undefined,
      returnCondition: read(data, 'returnCondition') as AssetCondition, returnNotes: optional(data, 'returnNotes'),
    }),
  };
  if (action === 'transfer' && row) return {
    title: 'Transfer equipment', message: `${[row.assetTag, row.assetName, row.employeeName].filter(Boolean).join(' · ')}`, label: 'Confirm transfer',
    fields: [employee, { name: 'transferDate', label: 'Transfer date', type: 'date' }, expected, returnCondition, returnNotes, assignmentsNotes],
    submit: data => assignmentService.transfer(row.id, {
      targetEmployeeId: read(data, 'targetEmployeeId'), transferDate: optional(data, 'transferDate') ?? undefined,
      expectedReturnDate: optional(data, 'expectedReturnDate'), returnCondition: optional(data, 'returnCondition') as AssetCondition | null ?? undefined,
      returnNotes: optional(data, 'returnNotes'), assignmentNotes: optional(data, 'assignmentNotes'),
    }),
  };
  return {
    title: 'Assign equipment', label: 'Assign equipment', review: true,
    fields: [lookupField('assetId', 'Available asset', 'available-assets', assetLookup('AVAILABLE'), { required: true, waitForOptions: true }),
      employee, { name: 'assignmentDate', label: 'Assignment date', type: 'date' }, expected, assignmentsNotes],
    validate: data => {
      const start = read(data, 'assignmentDate');
      const end = read(data, 'expectedReturnDate');
      return start && end && end < start ? 'The expected return date must be on or after the assignment date.' : undefined;
    },
    submit: data => assignmentService.assign({
      assetId: read(data, 'assetId'), employeeId: read(data, 'employeeId'),
      assignmentDate: optional(data, 'assignmentDate') ?? undefined,
      expectedReturnDate: optional(data, 'expectedReturnDate'), assignmentNotes: optional(data, 'assignmentNotes'),
    }),
  };
}

export function Assignments({ history = false }: { history?: boolean }) {
  const { hasPermission } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = params.get('view');
  const mode: List = history ? 'history' : view === 'overdue' || view === 'history' || view === 'all' ? view : 'active';
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<Editor>();
  const writable = hasPermission('EQUIPMENT_ASSIGN');
  const query = useQuery({ queryKey: ['assignments', mode, page], queryFn: () => assignmentService[lists[mode]](page),
    refetchInterval: mode === 'overdue' ? 30_000 : false });
  const columns = [...assignmentColumns];
  if (writable && mode !== 'history') columns.push({ label: 'Actions', render: row => row.status === 'ACTIVE' && <div className="flex flex-wrap gap-2">
    <Button size="sm" variant="outline" onClick={() => setEditor(assignmentEditor('return', row))}>Return</Button>
    <Button size="sm" variant="outline" onClick={() => setEditor(assignmentEditor('transfer', row))}>Transfer</Button>
    {row.expectedReturnDate && <Button size="sm" variant="outline" onClick={() => setEditor({
      title: 'Extend return date', label: 'Save new return date',
      message: `Current return date: ${formatDate(row.expectedReturnDate)}`,
      fields: [
        { name: 'expectedReturnDate', label: 'New return date', type: 'date', required: true },
        { name: 'reason', label: 'Reason for extension', type: 'textarea', required: true, maxLength: 2000 },
      ],
      submit: data => assignmentService.extend(row.id, read(data, 'expectedReturnDate'), read(data, 'reason')),
    })}>Extend due date</Button>}
  </div> });
  return <>
    <PageHeader title={history ? 'Assignment history' : 'Assignments'} description={history ? 'Review returned and transferred equipment.' : 'Issue, return and transfer equipment.'}
      actions={<>
        <Link className="inline-flex h-9 items-center rounded-md border bg-card px-4 text-sm font-medium hover:bg-muted" to={history ? '/assignments' : '/assignments/history'}>
          {history ? 'Active assignments' : 'View history'}
        </Link>
        {!history && writable && <AddButton onClick={() => setEditor(assignmentEditor('assign'))}>Assign equipment</AddButton>}
      </>} />
    <Records query={query} columns={columns} onPageChange={setPage} toolbar={!history &&
      <Filter label="Assignment view" value={mode} all={false} items={[
        { value: 'active', label: 'Active assignments' }, { value: 'overdue', label: 'Overdue' }, { value: 'history', label: 'History' }, { value: 'all', label: 'All assignments' },
      ]} onChange={value => { setParams(value === 'active' ? {} : { view: value }); setPage(0); }} />
    } />
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} onSaved={() => setPage(0)} />}
  </>;
}
