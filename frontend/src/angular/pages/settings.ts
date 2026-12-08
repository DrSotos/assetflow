import { formatDateTime } from '@/lib/utils';
import type { Editor } from '../forms/editor-model';
import { action, options, type PageLoader, type Section } from '../ui-model';
import { userManagement } from './user-management';

export const settingsPage: PageLoader = async workspace => {
  const { session, api: { authService } } = workspace;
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
  if (session.role('SUPER_ADMIN')) sections.push(await userManagement(workspace));
  return { title: 'Settings', sections };
};
