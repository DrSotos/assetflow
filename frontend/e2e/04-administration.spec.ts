import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { button, heading, navigate, dialog, field, signIn, submitDialog, chooseMatchingOption } from './test-support';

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
  // Locate this run's records even if other activity pushes them off the first page.
  const auditSearch = page.getByRole('textbox', { name: 'Search audit log' });
  await auditSearch.fill(id);
  await auditSearch.press('Enter');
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

test('asset audits show warranty and notes changes and equipment links restore the list URL', async ({ page }) => {
  test.setTimeout(120_000);
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const assetTag = `QA-AUDIT-${suffix}`;
  const assetName = `QA Responsive ${suffix}`;
  const initial = { warrantyExpirationDate: '2026-12-07', notes: 'Original warranty notes' };
  const updated = { warrantyExpirationDate: '2026-12-21', notes: 'Updated warranty notes' };
  const cleared = { warrantyExpirationDate: null, notes: null };
  await page.goto('/');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const categories = await page.request.get('/api/v1/asset-categories', { headers });
  expect(categories.ok()).toBe(true);
  const laptop = (await categories.json()).find((category: { name: string }) => category.name === 'Laptops');
  const equipment = { categoryId: laptop.id, condition: 'GOOD', manufacturer: 'QA Vendor', model: 'QA Model' };
  const created = await page.request.post('/api/v1/assets', {
    headers, data: { ...equipment, assetTag, name: assetName, ...initial },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  const searchAssets = async (term: string) => {
    const searchBox = page.getByRole('textbox', { name: 'Search assets' });
    await searchBox.fill(term);
    await searchBox.press('Enter');
  };
  const backToEquipment = () => page.getByRole('link', { name: 'Back to equipment' }).click();
  const openAsset = () => page.getByRole('link', { name: assetName, exact: true }).click();
  const expectAudit = async (count: number, before: typeof initial | typeof cleared, after: typeof updated | typeof cleared) => {
    await navigate(page, 'Audit log');
    const search = page.getByRole('textbox', { name: 'Search audit log' });
    await search.fill(assetTag);
    await search.press('Enter');
    const events = page.getByRole('button', { name: `Updated asset ${assetTag}`, exact: true });
    await expect(events).toHaveCount(count);
    await events.first().click();
    const snapshots = dialog(page).locator('pre');
    await expect(snapshots).toHaveCount(2);
    expect(JSON.parse(await snapshots.nth(0).innerText())).toMatchObject(before);
    expect(JSON.parse(await snapshots.nth(1).innerText())).toMatchObject(after);
    await dialog(page).getByRole('button', { name: 'Close modal' }).click();
  };
  const editValues = async (warranty: string, notes: string) => {
    await button(page, 'Edit asset').click();
    await field(page, 'Warranty expiration').fill(warranty);
    await field(page, 'Notes').fill(notes);
    await submitDialog(page);
  };

  await test.step('retain a search across detail refresh and Back to equipment', async () => {
    await navigate(page, 'Assets');
    await searchAssets('QA Responsive');
    await expect(page.getByRole('link', { name: assetName, exact: true })).toBeVisible();
    const listUrl = page.url();
    await openAsset();
    await page.reload();
    await expect(heading(page, assetName)).toBeVisible();
    await backToEquipment();
    await expect(page).toHaveURL(listUrl);
    await expect(page.getByRole('textbox', { name: 'Search assets' })).toHaveValue('QA Responsive');
    await expect(page.getByRole('link', { name: assetName, exact: true })).toBeVisible();
  });

  await test.step('audit an edit, clearing both values and adding both values', async () => {
    await openAsset();
    await editValues(updated.warrantyExpirationDate, updated.notes);
    await expectAudit(1, initial, updated);
    await page.goto(`/assets/${id}`);
    await editValues('', '');
    await expectAudit(2, updated, cleared);
    await page.goto(`/assets/${id}`);
    await editValues(initial.warrantyExpirationDate, initial.notes);
    await expectAudit(3, cleared, initial);
  });

  await test.step('preserve a filtered and sorted later page and reset it on explicit filter or search changes', async () => {
    const prefix = `QA Paged ${suffix}`;
    const fixtures = await Promise.all(Array.from({ length: 21 }, (_, index) => {
      const number = String(index + 1).padStart(2, '0');
      return page.request.post('/api/v1/assets', {
        headers, data: { ...equipment, assetTag: `QA-PAGE-${suffix}-${number}`, name: `${prefix} ${number}` },
      });
    }));
    expect(fixtures.map(response => response.status())).toEqual(Array(21).fill(201));
    await navigate(page, 'Assets');
    await searchAssets(prefix);
    await page.getByRole('combobox', { name: 'Categories' }).selectOption(laptop.code);
    await page.getByRole('combobox', { name: 'Statuses' }).selectOption('AVAILABLE');
    const tagHeader = page.getByRole('columnheader', { name: 'Asset tag', exact: true });
    const sortByTag = tagHeader.getByRole('button');
    await sortByTag.click();
    await expect(tagHeader).toHaveAttribute('aria-sort', 'ascending');
    await sortByTag.click();
    await expect(tagHeader).toHaveAttribute('aria-sort', 'descending');
    await button(page, 'Next').click();
    await expect(page.getByText(/Page 2 of 2/)).toBeVisible();
    const listUrl = page.url();
    expect(Object.fromEntries(new URL(listUrl).searchParams)).toEqual({
      search: prefix, category: laptop.code, status: 'AVAILABLE', sort: 'assetTag,desc', page: '1',
    });
    const result = () => page.getByRole('link', { name: `${prefix} 01`, exact: true });
    await page.reload();
    await expect(result()).toBeVisible();
    await result().click();
    await page.goBack();
    await expect(page).toHaveURL(listUrl);
    await expect(result()).toBeVisible();
    await page.getByRole('link', { name: `View ${prefix} 01`, exact: true }).click();
    await backToEquipment();
    await expect(page).toHaveURL(listUrl);
    await expect(result()).toBeVisible();
    await page.getByRole('combobox', { name: 'Conditions' }).selectOption('GOOD');
    await expect(page).not.toHaveURL(/(?:\?|&)page=/);
    await button(page, 'Next').click();
    await expect(page.getByText(/Page 2 of 2/)).toBeVisible();
    await searchAssets('QA Responsive');
    await expect(page).not.toHaveURL(/(?:\?|&)page=/);
    await expect(page.getByRole('link', { name: assetName, exact: true })).toBeVisible();
  });

  await test.step('return to the default list from a direct detail link', async () => {
    await page.goto(`/assets/${id}`);
    await backToEquipment();
    await expect(page).toHaveURL(/\/assets$/);
    await expect(page.getByRole('textbox', { name: 'Search assets' })).toHaveValue('');
  });
});
