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
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const departmentList = await page.request.get('/api/v1/departments', { headers, params: { search: department } });
  expect(departmentList.ok()).toBe(true);
  const departmentId = (await departmentList.json()).content[0].id;
  const fixture = await page.request.post('/api/v1/employees', {
    headers, data: { employeeCode: `LINK-${id}`, firstName: 'Linked', lastName: `Fixture-${id}`,
      workEmail: `link-${id}@example.test`, departmentId, jobTitle: 'QA', hireDate: '2025-01-15' },
  });
  expect(fixture.status()).toBe(201);
  const employee = await fixture.json();
  await button(page, 'Change password').click();
  await expect(field(page, 'Current password')).toHaveAttribute('autocomplete', 'current-password');
  await expect(field(page, 'New password')).toHaveAttribute('autocomplete', 'new-password');
  await expect(field(page, 'Confirm new password')).toHaveAttribute('autocomplete', 'new-password');
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await button(page, 'Add user').click();
  await field(page, 'Username').fill(username);
  await field(page, 'Initial password').fill('QATestInitial!2026');
  await field(page, 'Email').fill(`${username}@example.test`);
  await dialog(page).getByLabel('Search linked employee options').fill(employee.employeeCode);
  await chooseMatchingOption(page, 'Linked employee', new RegExp(employee.employeeCode));
  const employeeRole = dialog(page).getByRole('group', { name: 'Roles' }).getByRole('checkbox', { name: 'Employee', exact: true });
  await employeeRole.press('Space');
  await expect(employeeRole).toBeChecked();
  await expect(field(page, 'Linked employee')).toHaveValue(employee.id);
  await expect(field(page, 'Linked employee').locator('option:checked')).toHaveText(new RegExp(employee.employeeCode));
  expect(await dialog(page).locator('label[for]').evaluateAll(labels => labels.every(label => (label as HTMLLabelElement).control !== null))).toBe(true);
  await submitDialog(page);
  await page.getByRole('row').filter({ hasText: username }).getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(employeeRole).toBeChecked();
  await expect(field(page, 'Linked employee')).toBeEnabled();
  await expect(field(page, 'Linked employee')).toHaveValue(employee.id);
  await expect(field(page, 'Linked employee').locator('option:checked')).toHaveText(new RegExp(employee.employeeCode));
  expect(await dialog(page).locator('label[for]').evaluateAll(labels => labels.every(label => (label as HTMLLabelElement).control !== null))).toBe(true);
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await button(page, 'Add user').click();
  const eligibleSearch = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/v1/users/linkable-employees' && url.searchParams.get('search') === employee.employeeCode;
  });
  await dialog(page).getByLabel('Search linked employee options').fill(employee.employeeCode);
  expect((await eligibleSearch).ok()).toBe(true);
  await expect(field(page, 'Linked employee')).toBeEnabled();
  await expect(field(page, 'Linked employee').locator(`option[value="${employee.id}"]`)).toHaveCount(0);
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
