import type { RoleName, RoleResponse, UserResponse } from '@/types/api';
import { extractErrorMessage } from '../api/api-client';
import { lookupField, optional, read, type Editor, type Field } from '../forms/editor-model';
import { action, badge, labelOf, records, type Column, type Option, type Section } from '../ui-model';
import type { Workspace } from '../workspace';

function userEditor(workspace: Workspace, roles: RoleResponse[], descriptions: Map<string, string>, row?: UserResponse,
  initial?: Option): Editor {
  const fields: Field[] = [
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'off', value: row?.email, required: true, maxLength: 255 },
    {
      ...lookupField('employeeId', 'Linked employee', (search, page) =>
        workspace.api.userService.linkableEmployees(search, page, row?.id), { initial, waitForOptions: true }),
      help: 'Employees linked to another account are excluded.',
    },
    { name: 'roles', label: 'Roles', roles: roles.map(role => ({
      value: role.name, label: labelOf(role.name), checked: row?.roles.includes(role.name) ?? false,
      description: role.description, permissions: [...role.permissions].sort().map(code => descriptions.get(code) ?? labelOf(code)),
    })) },
    { name: 'enabled', label: 'Enabled', type: 'checkbox', value: row?.enabled ?? true },
  ];
  if (row) fields.push({ name: 'locked', label: 'Locked', type: 'checkbox', value: row.locked });
  else fields.unshift({ name: 'username', label: 'Username', autoComplete: 'off', required: true, maxLength: 50 },
    { name: 'password', label: 'Initial password', required: true, type: 'password', minLength: 8, maxLength: 128 });
  return { title: row ? 'Edit user' : 'Add user', fields, submit: async data => {
    const selectedRoles = data.getAll('roles') as RoleName[];
    if (!selectedRoles.length) throw new Error('Select at least one role.');
    const payload = { email: read(data, 'email'), employeeId: optional(data, 'employeeId'), enabled: data.has('enabled'), roles: selectedRoles };
    return row ? workspace.api.userService.update(row.id, { ...payload, locked: data.has('locked') }) :
      workspace.api.userService.create({ ...payload, username: read(data, 'username'), password: String(data.get('password')) });
  } };
}

export async function userManagement(workspace: Workspace): Promise<Section> {
  const { userService } = workspace.api;
  const [roles, permissions] = await Promise.all([userService.getRoles(), userService.getPermissions()]);
  const descriptions = new Map(permissions.map(item => [item.code, item.description]));
  const editUser = async (row: UserResponse) => {
    try {
      const employee = row.employeeId ? await workspace.api.employeeService.getById(row.employeeId) : undefined;
      const initial = employee ? { value: employee.id, label: `${employee.fullName} · ${employee.employeeCode}` } : undefined;
      workspace.edit(userEditor(workspace, roles, descriptions, row, initial));
    } catch (error) {
      workspace.notify(extractErrorMessage(error, 'Could not load the linked employee. Try editing the user again.'), true);
    }
  };
  const columns: Column<UserResponse>[] = [
    { label: 'Username', show: row => row.username }, { label: 'Email', show: row => row.email },
    { label: 'Roles', show: row => row.roles.map(labelOf).join(', ') },
    { label: 'Status', show: row => badge(row.locked ? 'LOCKED' : row.enabled ? 'ACTIVE' : 'INACTIVE') },
    { label: 'Actions', show: row => ({ actions: [
      action('Edit', () => editUser(row)),
      action('Reset password', () => workspace.edit({
        title: `Reset password for ${row.username}`, label: 'Reset password', fields: [
          { name: 'newPassword', label: 'New password', required: true, type: 'password', minLength: 8, maxLength: 128 },
        ], submit: data => userService.resetPassword(row.id, String(data.get('newPassword'))),
      })),
    ] }) },
  ];
  return { title: 'User management',
    table: records(columns, (query, page) => userService.list({ page, search: query.search, role: query['role'] as RoleName | '' }), {
      search: 'Search users', filters: [{ name: 'role', label: 'Roles', items: roles.map(role => ({ value: role.name, label: labelOf(role.name) })) }],
      primaryActions: [action('Add user', () => workspace.edit(userEditor(workspace, roles, descriptions)), 'primary')],
    }),
  };
}
