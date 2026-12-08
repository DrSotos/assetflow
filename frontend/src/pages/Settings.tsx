import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { useTheme } from '@/app/ThemeContext';
import { Details, Section } from '@/components/Detail';
import { employeeLookup, lookupField } from '@/components/Lookup';
import { AddButton, EditorDialog, Filter, PageHeader, Records, SearchBox, optional, options, read, useListState, type Column, type Editor, type Field } from '@/components/Records';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Feedback';
import { formatDateTime } from '@/lib/utils';
import { extractErrorMessage } from '@/services/apiClient';
import { authService, userService } from '@/services/domainServices';
import type { RoleName, RoleResponse, UserResponse } from '@/types/api';

export function Settings() {
  const { user, hasRole, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [changing, setChanging] = useState(false);
  const passwordEditor: Editor = {
    title: 'Change password', fields: [
      { name: 'currentPassword', label: 'Current password', required: true, type: 'password', autoComplete: 'current-password', maxLength: 128 },
      { name: 'newPassword', label: 'New password', required: true, type: 'password', minLength: 8, maxLength: 128 },
      { name: 'confirmPassword', label: 'Confirm new password', required: true, type: 'password', minLength: 8, maxLength: 128 },
    ], submit: async data => {
      const password = String(data.get('newPassword'));
      if (password !== data.get('confirmPassword')) throw new Error('The new passwords do not match.');
      await authService.changePassword(String(data.get('currentPassword')), password);
    },
  };
  return <div className="space-y-6">
    <PageHeader title="Settings" />
    <Section title="Account">
      <Details entries={[['Username', user?.username], ['Email', user?.email], ['Roles', options(user?.roles ?? []).map(role => role.label).join(', ')],
        ['Last sign-in', formatDateTime(user?.lastLoginAt)],
        ['Appearance', <Button variant="outline" onClick={toggleTheme}>Switch to {theme === 'light' ? 'dark' : 'light'} mode</Button>],
        ['Password', <Button variant="outline" onClick={() => setChanging(true)}>Change password</Button>]]} />
    </Section>
    {hasRole('SUPER_ADMIN') && <UserSettings />}
    {changing && <EditorDialog editor={passwordEditor} close={() => setChanging(false)} onSaved={() => {
      void logout().catch(() => undefined).finally(() => navigate('/login', { replace: true }));
    }} />}
  </div>;
}

function userEditor(roles: RoleResponse[], descriptions: Map<string, string>, row?: UserResponse): Editor {
  const fields: Field[] = [
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'off', value: row?.email, required: true, maxLength: 255 },
    lookupField('employeeId', 'Linked employee', 'employees', employeeLookup(), {
      initial: row?.employeeId ? { value: row.employeeId, label: row.employeeId } : undefined,
    }),
    { name: 'roles', label: 'Roles', renderGroup: () => <div className="space-y-3">
      {roles.map(role => <div key={role.name} className="rounded-md border p-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="roles" value={role.name} defaultChecked={row?.roles.includes(role.name)} />
          {options([role.name])[0].label}
        </label>
        <details className="mt-1 text-sm text-muted-foreground">
          <summary className="cursor-pointer">View permissions for {options([role.name])[0].label}</summary>
          {role.name === 'EMPLOYEE' && <p className="mt-1">{role.description}</p>}
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {[...role.permissions].sort().map(code => <li key={code}>{descriptions.get(code) ?? options([code])[0].label}</li>)}
          </ul>
        </details>
      </div>)}
    </div> },
    { name: 'enabled', label: 'Enabled', type: 'checkbox', value: String(row?.enabled ?? true) },
  ];
  if (row) fields.push({ name: 'locked', label: 'Locked', type: 'checkbox', value: String(row.locked) });
  else fields.unshift({ name: 'username', label: 'Username', autoComplete: 'off', required: true, maxLength: 50 },
    { name: 'password', label: 'Initial password', required: true, type: 'password', minLength: 8, maxLength: 128 });
  return { title: row ? 'Edit user' : 'Add user', fields, submit: async data => {
    const selectedRoles = data.getAll('roles') as RoleName[];
    if (!selectedRoles.length) throw new Error('Select at least one role.');
    const payload = { email: read(data, 'email'), employeeId: optional(data, 'employeeId'), enabled: data.has('enabled'), roles: selectedRoles };
    return row ? userService.update(row.id, { ...payload, locked: data.has('locked') }) :
      userService.create({ ...payload, username: read(data, 'username'), password: String(data.get('password')) });
  } };
}

function UserSettings() {
  const state = useListState();
  const [role, setRole] = useState<RoleName | ''>('');
  const [editor, setEditor] = useState<Editor>();
  const roles = useQuery({ queryKey: ['roles'], queryFn: userService.getRoles });
  const permissions = useQuery({ queryKey: ['permissions'], queryFn: userService.getPermissions });
  const descriptions = new Map(permissions.data?.map(item => [item.code, item.description]));
  const rolesReady = Boolean(roles.data && permissions.data);
  const params = { page: state.page, search: state.search, role };
  const query = useQuery({ queryKey: ['users', params], queryFn: () => userService.list(params) });
  const columns: Column<UserResponse>[] = [
    { label: 'Username', render: row => row.username }, { label: 'Email', render: row => row.email },
    { label: 'Roles', render: row => options(row.roles).map(item => item.label).join(', ') },
    { label: 'Status', render: row => <StatusBadge value={row.locked ? 'LOCKED' : row.enabled ? 'ACTIVE' : 'INACTIVE'} /> },
    { label: 'Actions', render: row => <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={!rolesReady} onClick={() => setEditor(userEditor(roles.data ?? [], descriptions, row))}>Edit</Button>
      <Button size="sm" variant="outline" onClick={() => setEditor({
        title: `Reset password for ${row.username}`, label: 'Reset password', fields: [
          { name: 'newPassword', label: 'New password', required: true, type: 'password', minLength: 8, maxLength: 128 },
        ], submit: data => userService.resetPassword(row.id, String(data.get('newPassword'))),
      })}>Reset password</Button>
    </div> },
  ];
  return <Section title="User management">
    {roles.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(roles.error)} <Button variant="outline" size="sm" onClick={() => roles.refetch()}>Retry roles</Button></p>}
    {permissions.isError && <p role="alert" className="text-sm text-destructive">{extractErrorMessage(permissions.error)} <Button variant="outline" size="sm" onClick={() => permissions.refetch()}>Retry permissions</Button></p>}
    <Records query={query} columns={columns} onPageChange={state.setPage} toolbar={<>
      <SearchBox value={state.search} onSearch={state.onSearch} label="Search users" />
      {roles.data && <><Filter label="Roles" value={role} items={options(roles.data.map(item => item.name))}
        onChange={value => { setRole(value as RoleName | ''); state.setPage(0); }} />
        <div className="ml-auto">{rolesReady && <AddButton onClick={() => setEditor(userEditor(roles.data, descriptions))}>Add user</AddButton>}</div></>}
    </>} />
    {editor && <EditorDialog editor={editor} close={() => setEditor(undefined)} />}
  </Section>;
}
