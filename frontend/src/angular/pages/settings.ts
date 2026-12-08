import type { RoleName, RoleResponse, UserResponse } from '@/types/api';
import { formatDateTime } from '@/lib/utils';
import { action, badge, labelOf, lookupField, optional, options, read, records,
  type Column, type Editor, type Field, type PageLoader, type Section, type Workspace } from '../ui-model';

function userEditor(workspace: Workspace, roles: RoleResponse[], descriptions: Map<string, string>, row?: UserResponse): Editor {
  const fields: Field[] = [
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'off', value: row?.email, required: true, maxLength: 255 },
    lookupField('employeeId', 'Linked employee', workspace.lookups.employee(), {
      initial: row?.employeeId ? { value: row.employeeId, label: row.employeeId } : undefined,
    }),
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

export const settingsPage: PageLoader = async workspace => {
  const { session, api: { authService, userService } } = workspace;
  const user = session.user();
  const passwordEditor: Editor = {
    title: 'Change password', fields: [
      { name: 'currentPassword', label: 'Current password', required: true, type: 'password', autoComplete: 'current-password', maxLength: 128 },
      { name: 'newPassword', label: 'New password', required: true, type: 'password', minLength: 8, maxLength: 128 },
      { name: 'confirmPassword', label: 'Confirm new password', required: true, type: 'password', minLength: 8, maxLength: 128 },
    ], submit: async data => {
      const password = String(data.get('newPassword'));
      if (password !== data.get('confirmPassword')) throw new Error('The new passwords do not match.');
      await authService.changePassword(String(data.get('currentPassword')), password);
    }, done: () => session.logout().catch(() => undefined),
  };
  const sections: Section[] = [{ title: 'Account', details: [
    ['Username', user?.username], ['Email', user?.email], ['Roles', options(user?.roles ?? []).map(role => role.label).join(', ')],
    ['Last sign-in', formatDateTime(user?.lastLoginAt)],
    ['Appearance', { actions: () => [action(`Switch to ${workspace.dark() ? 'light' : 'dark'} mode`, () => workspace.toggleTheme())] }],
    ['Password', { actions: [action('Change password', () => workspace.edit(passwordEditor))] }],
  ] }];
  if (session.role('SUPER_ADMIN')) {
    const [roles, permissions] = await Promise.all([userService.getRoles(), userService.getPermissions()]);
    const descriptions = new Map(permissions.map(item => [item.code, item.description]));
    const columns: Column<UserResponse>[] = [
      { label: 'Username', show: row => row.username }, { label: 'Email', show: row => row.email },
      { label: 'Roles', show: row => row.roles.map(labelOf).join(', ') },
      { label: 'Status', show: row => badge(row.locked ? 'LOCKED' : row.enabled ? 'ACTIVE' : 'INACTIVE') },
      { label: 'Actions', show: row => ({ actions: [
        action('Edit', () => workspace.edit(userEditor(workspace, roles, descriptions, row))),
        action('Reset password', () => workspace.edit({
          title: `Reset password for ${row.username}`, label: 'Reset password', fields: [
            { name: 'newPassword', label: 'New password', required: true, type: 'password', minLength: 8, maxLength: 128 },
          ], submit: data => userService.resetPassword(row.id, String(data.get('newPassword'))),
        })),
      ] }) },
    ];
    sections.push({ title: 'User management',
      table: records(columns, (query, page) => userService.list({ page, search: query.search, role: query['role'] as RoleName | '' }), {
        search: 'Search users', filters: [{ name: 'role', label: 'Roles', items: roles.map(role => ({ value: role.name, label: labelOf(role.name) })) }],
        primaryActions: [action('Add user', () => workspace.edit(userEditor(workspace, roles, descriptions)), 'primary')],
      }),
    });
  }
  return { title: 'Settings', sections };
};
