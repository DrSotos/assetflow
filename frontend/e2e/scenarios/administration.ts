import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { button, heading, navigate, dialog, field, signIn, submitDialog, chooseMatchingOption } from '../test-support';

test('organization changes, user administration and audit records are saved', async ({ page }) => {
  const id = randomUUID().slice(0, 8);
  const department = `QA Department ${id}`;
  const location = `QA Location ${id}`;
  const username = `qa.${id}`;

  await page.goto('/');
  await signIn(page, 'admin');

  await navigate(page, 'Departments');
  await button(page, 'Add department').click();
  await field(page, 'Department code').fill(`QA-${id}`);
  await field(page, 'Name').fill(department);
  await field(page, 'Description').fill('Initial QA description');
  await submitDialog(page);
  await expect(page.getByRole('cell', { name: department, exact: true })).toBeVisible();
  await page.getByRole('row').filter({ hasText: department }).getByRole('button', { name: 'Edit', exact: true }).click();
  await chooseMatchingOption(page, 'Manager', /Elena Papadopoulou/);
  await field(page, 'Description').fill('Updated QA description');
  await submitDialog(page);

  await navigate(page, 'Locations');
  await button(page, 'Add location').click();
  await field(page, 'Name').fill(location);
  await field(page, 'Floor').fill('1');
  await submitDialog(page);
  const locationRow = page.getByRole('row').filter({ hasText: location });
  await locationRow.getByRole('button', { name: 'Edit', exact: true }).click();
  await field(page, 'Building').fill('QA Building');
  await field(page, 'Floor').fill('2');
  await submitDialog(page);
  await expect(locationRow).toContainText('QA Building');

  await navigate(page, 'Settings');
  await button(page, 'Change password').click();
  await expect(field(page, 'Current password')).toHaveAttribute('autocomplete', 'current-password');
  await expect(field(page, 'New password')).toHaveAttribute('autocomplete', 'new-password');
  await expect(field(page, 'Confirm new password')).toHaveAttribute('autocomplete', 'new-password');
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await button(page, 'Add user').click();
  await field(page, 'Username').fill(username);
  await field(page, 'Initial password').fill('QATestInitial!2026');
  await field(page, 'Email').fill(`${username}@example.test`);
  const employeeRole = dialog(page).getByRole('group', { name: 'Roles' }).getByRole('checkbox', { name: 'Employee', exact: true });
  await employeeRole.press('Space');
  await expect(employeeRole).toBeChecked();
  expect(await dialog(page).locator('label[for]').evaluateAll(labels => labels.every(label => (label as HTMLLabelElement).control !== null))).toBe(true);
  await submitDialog(page);
  await page.getByRole('row').filter({ hasText: username }).getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(employeeRole).toBeChecked();
  expect(await dialog(page).locator('label[for]').evaluateAll(labels => labels.every(label => (label as HTMLLabelElement).control !== null))).toBe(true);
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('row').filter({ hasText: username }).getByRole('button', { name: 'Reset password' }).click();
  await field(page, 'New password').fill('QATestReset!2026');
  await submitDialog(page, 'Reset password');

  await navigate(page, 'Audit log');
  for (const [event, before, after] of [
    [`Updated location ${location}`, { floor: '1' }, { floor: '2', building: 'QA Building' }],
    [`Updated department ${department}`, { description: 'Initial QA description', managerName: null },
      { description: 'Updated QA description', managerName: 'Elena Papadopoulou' }],
  ] as const) {
    await button(page, event).click();
    const snapshots = dialog(page).locator('pre');
    await expect(snapshots).toHaveCount(2);
    expect(JSON.parse(await snapshots.nth(0).innerText())).toMatchObject(before);
    expect(JSON.parse(await snapshots.nth(1).innerText())).toMatchObject(after);
    await dialog(page).getByRole('button', { name: 'Close modal' }).click();
  }
  await button(page, `Administrator reset password for user ${username}`).click();
  await expect(dialog(page)).toContainText('USER_PASSWORD_RESET');
  await dialog(page).getByRole('button', { name: 'Close modal' }).click();

  await button(page, 'Sign out').click();
  await signIn(page, username, 'QATestReset!2026');
  await expect(heading(page, 'My equipment')).toBeVisible();
});
