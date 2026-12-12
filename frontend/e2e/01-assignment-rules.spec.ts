import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { button, heading, navigate, dialog, field, signIn, submitDialog, chooseMatchingOption } from './test-support';

async function openAssignmentPicker(page: Page) {
  await navigate(page, 'Assignments');
  await button(page, 'Assign equipment').click();
}

async function expectPickerAfterMutation(page: Page, lookup: 'employees' | 'assets', status: string,
    label: string, id: string, selectable: boolean) {
  const isLookup = (url: URL) => url.pathname === `/api/v1/${lookup}` && url.searchParams.get('status') === status;
  const requestStarted = Promise.withResolvers<void>();
  const allowResponse = Promise.withResolvers<void>();
  const routeFinished = Promise.withResolvers<void>();
  let started = false;
  await page.route(isLookup, async route => {
    started = true;
    requestStarted.resolve();
    try {
      await allowResponse.promise;
      await route.continue();
    } finally {
      routeFinished.resolve();
    }
  }, { times: 1 });
  try {
    await openAssignmentPicker(page);
    await requestStarted.promise;
    const select = field(page, label);
    const option = select.locator(`option[value="${id}"]`);
    await expect(select).toBeDisabled({ timeout: 1_000 });
    await expect(option).toHaveCount(0);
    await expect(dialog(page).getByRole('button', { name: 'Review assignment' })).toBeDisabled();
    allowResponse.resolve();
    await expect(select).toBeEnabled();
    await expect(option).toHaveCount(selectable ? 1 : 0);
    if (selectable) {
      await select.selectOption(id);
      await expect(select).toHaveValue(id);
    }
    await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  } finally {
    allowResponse.resolve();
    if (started) await routeFinished.promise;
    await page.unroute(isLookup);
  }
}

test('assignment picker refreshes employee eligibility after going on leave and returning', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const department = await page.request.get('/api/v1/departments', { headers });
  const suffix = randomUUID().slice(0, 8);
  const created = await page.request.post('/api/v1/employees', { headers, data: {
    employeeCode: `PICKER-${suffix}`, firstName: 'Picker', lastName: `Employee-${suffix}`, jobTitle: 'QA Tester',
    workEmail: `picker-${suffix}@example.test`, departmentId: (await department.json()).content[0].id,
    hireDate: '2025-01-15', employmentStatus: 'ACTIVE',
  } });
  expect(created.status()).toBe(201);
  const employee = await created.json();

  await openAssignmentPicker(page);
  await chooseMatchingOption(page, 'Employee', new RegExp(suffix));
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();

  for (const [status, selectable] of [['ON_LEAVE', false], ['ACTIVE', true]] as const) {
    await navigate(page, 'Employees');
    await page.getByRole('link', { name: employee.fullName, exact: true }).click();
    await button(page, 'Change status').click();
    await field(page, 'Employment status').selectOption(status);
    await submitDialog(page);
    await expectPickerAfterMutation(page, 'employees', 'ACTIVE', 'Employee', employee.id, selectable);
  }
});

test('assignment picker refreshes asset eligibility when maintenance starts and ends', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const categories = await page.request.get('/api/v1/asset-categories', { headers });
  const suffix = randomUUID().slice(0, 8);
  const created = await page.request.post('/api/v1/assets', { headers, data: {
    assetTag: `PICKER-${suffix}`, name: `Picker asset ${suffix}`, categoryId: (await categories.json())[0].id,
    manufacturer: 'QA Vendor', model: 'QA Model', condition: 'GOOD',
  } });
  expect(created.status()).toBe(201);
  const asset = await created.json();

  const expectAssetStatus = async (status: 'IN REPAIR' | 'AVAILABLE') => {
    await navigate(page, 'Assets');
    const row = page.getByRole('row').filter({ hasText: asset.assetTag });
    await expect(row.getByText(status, { exact: true })).toBeVisible();
    await row.getByRole('link', { name: asset.name, exact: true }).click();
    await expect(page.locator('dd').getByText(status, { exact: true })).toBeVisible();
  };
  await expectAssetStatus('AVAILABLE');

  await openAssignmentPicker(page);
  await chooseMatchingOption(page, 'Available asset', new RegExp(asset.name));
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();

  await navigate(page, 'Maintenance');
  await button(page, 'Report issue').click();
  await chooseMatchingOption(page, 'Asset', new RegExp(asset.name));
  const issue = `Picker repair ${suffix}`;
  await field(page, 'Issue title').fill(issue);
  await field(page, 'Description').fill('Test availability during repair');
  await submitDialog(page);
  const secondIssue = `Picker follow-up ${suffix}`;
  await button(page, 'Report issue').click();
  await chooseMatchingOption(page, 'Asset', new RegExp(asset.name));
  await field(page, 'Issue title').fill(secondIssue);
  await field(page, 'Description').fill('Keep equipment in repair until this ticket closes');
  await submitDialog(page);
  await expectPickerAfterMutation(page, 'assets', 'AVAILABLE', 'Available asset', asset.id, false);

  await expectAssetStatus('IN REPAIR');

  await navigate(page, 'Maintenance');
  await page.getByRole('link', { name: issue, exact: true }).click();
  await button(page, 'Start repair').click();
  await submitDialog(page, 'Start repair');
  await button(page, 'Complete repair').click();
  await field(page, 'Post-repair condition').selectOption('GOOD');
  await submitDialog(page, 'Complete repair');
  await expectAssetStatus('IN REPAIR');
  await expectPickerAfterMutation(page, 'assets', 'AVAILABLE', 'Available asset', asset.id, false);

  await navigate(page, 'Maintenance');
  await page.getByRole('link', { name: secondIssue, exact: true }).click();
  await button(page, 'Cancel repair').click();
  await submitDialog(page, 'Cancel repair');
  await expectAssetStatus('AVAILABLE');
  await expectPickerAfterMutation(page, 'assets', 'AVAILABLE', 'Available asset', asset.id, true);
});

test('asset warranty accepts equal or later dates and rejects earlier dates on create and edit', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `Warranty QA ${suffix}`;
  const purchaseDate = '2025-03-15';
  const earlier = '2025-03-14';
  const later = '2026-03-15';
  const errorMessage = 'Warranty expiration cannot be earlier than the purchase date.';
  await page.goto('/');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const categories = await page.request.get('/api/v1/asset-categories', { headers });
  expect(categories.ok()).toBe(true);
  const laptop = (await categories.json()).find((category: { name: string }) => category.name === 'Laptops');
  const asset = {
    name, assetTag: `QA-WARRANTY-${suffix}`, categoryId: laptop.id, condition: 'GOOD',
    manufacturer: 'QA Vendor', model: 'QA Model', purchaseDate,
  };
  const assertInlineError = async () => {
    await dialog(page).getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(field(page, 'Warranty expiration')).toHaveAccessibleDescription(errorMessage);
    await expect(field(page, 'Warranty expiration')).toHaveAttribute('aria-invalid', 'true');
  };
  const rejectedCreate = await page.request.post('/api/v1/assets', {
    headers, data: { ...asset, warrantyExpirationDate: earlier },
  });
  expect(rejectedCreate.status()).toBe(422);
  expect((await rejectedCreate.json()).message).toBe(errorMessage);

  await navigate(page, 'Assets');
  await button(page, 'Add asset').click();
  await field(page, 'Asset tag').fill(asset.assetTag);
  await field(page, 'Name').fill(name);
  await chooseMatchingOption(page, 'Category', /^Laptops$/);
  await field(page, 'Manufacturer').fill(asset.manufacturer);
  await field(page, 'Model').fill(asset.model);
  await field(page, 'Purchase date').fill(purchaseDate);
  await field(page, 'Warranty expiration').fill(earlier);
  await assertInlineError();
  await field(page, 'Warranty expiration').fill(purchaseDate);
  const saved = page.waitForResponse(response => response.url().endsWith('/api/v1/assets') && response.request().method() === 'POST');
  await submitDialog(page);
  const created = await saved;
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.getByRole('link', { name, exact: true }).click();
  const rejectedEdit = await page.request.put(`/api/v1/assets/${id}`, {
    headers, data: { ...asset, warrantyExpirationDate: earlier },
  });
  expect(rejectedEdit.status()).toBe(422);
  expect((await rejectedEdit.json()).message).toBe(errorMessage);
  await button(page, 'Edit asset').click();
  await expect(field(page, 'Warranty expiration')).toHaveValue(purchaseDate);
  await field(page, 'Warranty expiration').fill(earlier);
  await assertInlineError();
  await field(page, 'Warranty expiration').fill(later);
  await submitDialog(page);
  await button(page, 'Edit asset').click();
  await expect(field(page, 'Warranty expiration')).toHaveValue(later);
  await field(page, 'Warranty expiration').fill(purchaseDate);
  await submitDialog(page);

  const validCreate = await page.request.post('/api/v1/assets', {
    headers, data: { ...asset, assetTag: `QA-VALID-${suffix}`, warrantyExpirationDate: later },
  });
  expect(validCreate.status()).toBe(201);
  expect((await validCreate.json()).warrantyExpirationDate).toBe(later);
  const optionalEdit = await page.request.put(`/api/v1/assets/${id}`, {
    headers, data: { ...asset, purchaseDate: null, warrantyExpirationDate: earlier },
  });
  expect(optionalEdit.status()).toBe(200);
});
