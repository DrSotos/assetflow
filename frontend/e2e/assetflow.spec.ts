import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Request } from '@playwright/test';

const demoPassword = 'AssetFlowDev!2026';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const navigate = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main navigation' })
  .getByRole('link', { name, exact: true }).click();
const dialog = (page: Page) => page.getByRole('dialog');
const field = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true });

async function signIn(page: Page, username: string, password = demoPassword) {
  await page.getByLabel('Username or email').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in').click();
}

async function signInAfterRateLimit(target: Page, username: string) {
  // All browser tests share the same gateway IP and the API's 60-second auth window.
  await expect.poll(async () => {
    const completed = target.waitForResponse(response => response.url().endsWith('/api/v1/auth/login')
      && response.request().method() === 'POST');
    await signIn(target, username);
    const response = await completed;
    if (response.status() !== 429) expect(response.status()).toBe(200);
    return response.status();
  }, { timeout: 65_000, intervals: [1_000, 3_000, 5_000] }).toBe(200);
}

async function submitDialog(page: Page, label = 'Save changes') {
  await dialog(page).getByRole('button', { name: label, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

async function chooseMatchingOption(page: Page, name: string, match: RegExp) {
  const select = field(page, name);
  const option = select.getByRole('option', { name: match });
  await expect(option).toBeAttached();
  const value = await option.getAttribute('value');
  if (!value) throw new Error(`The ${name} option has no identifier`);
  await select.selectOption(value);
}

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

test('two tabs share one successful refresh and sign-out returns to sign-in', async ({ page, context }) => {
  await page.goto('/dashboard');
  await expect(heading(page, 'Sign in')).toBeVisible();

  await signIn(page, 'admin', 'IncorrectPassword');
  await expect(page.getByRole('alert')).toHaveText('Invalid username/email or password');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();

  const secondTab = await context.newPage();
  await secondTab.goto('/dashboard');
  await expect(secondTab.getByText('Total assets', { exact: true })).toBeVisible();

  let refreshRequests = 0;
  const unauthorizedRequests: string[] = [];
  for (const tab of [page, secondTab]) {
    tab.on('response', response => {
      if (response.status() === 401) unauthorizedRequests.push(response.url());
    });
    await tab.route('**/api/v1/auth/refresh', route => {
      refreshRequests++;
      return route.continue();
    });
  }

  const previousRefreshToken = await page.evaluate(() => {
    const expiredPayload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
    localStorage.setItem('assetflow_access_token', `header.${expiredPayload}.signature`);
    return localStorage.getItem('assetflow_refresh_token');
  });
  await Promise.all([page.reload(), secondTab.reload()]);
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
  await expect(secondTab.getByText('Total assets', { exact: true })).toBeVisible();
  expect(refreshRequests).toBe(1);
  expect(unauthorizedRequests).toEqual([]);
  const rotatedRefreshToken = await page.evaluate(() => localStorage.getItem('assetflow_refresh_token'));
  expect(rotatedRefreshToken).toBeTruthy();
  expect(rotatedRefreshToken).not.toBe(previousRefreshToken);

  await page.evaluate(() => localStorage.setItem('assetflow_access_token', 'invalid-test-session'));
  const rejectedProfile = page.waitForResponse(response =>
    response.url().endsWith('/api/v1/auth/me') && response.status() === 401);
  await page.reload();
  await rejectedProfile;
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
  expect(refreshRequests).toBe(2);
  await secondTab.close();

  const pendingProfile = Promise.withResolvers<void>();
  await page.route('**/api/v1/auth/me', async route => {
    await pendingProfile.promise;
    await route.continue();
  }, { times: 1 });
  await page.goto('/dashboard?source=session#inventory');
  try {
    await expect(button(page, 'Sign in')).toBeEnabled({ timeout: 10_000 });
  } finally {
    pendingProfile.resolve();
  }
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\?source=session#inventory$/);

  await button(page, 'Sign out').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('assetflow_refresh_token'))).toBeNull();
  await page.goto('/dashboard');
  await expect(heading(page, 'Sign in')).toBeVisible();
});

test('manual sign-in works while an old session refresh is still pending', async ({ page }) => {
  await page.addInitScript(() => {
    const expiredPayload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
    localStorage.setItem('assetflow_access_token', `header.${expiredPayload}.signature`);
    localStorage.setItem('assetflow_refresh_token', 'previous-test-session');
  });
  const pendingRefresh = Promise.withResolvers<void>();
  await page.route('**/api/v1/auth/refresh', async route => {
    await pendingRefresh.promise;
    await route.fulfill({ status: 401, json: { message: 'Previous session has expired' } });
  });
  const refreshStarted = page.waitForRequest(request => request.url().endsWith('/api/v1/auth/refresh'));
  await page.goto('/assets');
  await refreshStarted;
  try {
    await expect(button(page, 'Sign in')).toBeEnabled({ timeout: 10_000 });
    await signIn(page, 'admin');
    await expect(heading(page, 'Assets')).toBeVisible();
    const refreshFinished = page.waitForResponse(response => response.url().endsWith('/api/v1/auth/refresh'));
    pendingRefresh.resolve();
    await refreshFinished;
    await navigate(page, 'Dashboard');
    await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('assetflow_refresh_token'))).not.toBe('previous-test-session');
  } finally {
    pendingRefresh.resolve();
  }
});

test('employee self-service and API permissions also hold on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await signIn(page, 'employee');
  await expect(page).toHaveURL(/\/my-equipment$/);
  await expect(heading(page, 'My equipment')).toBeVisible();
  await expect(heading(page, 'Assigned equipment')).toBeVisible();

  await page.goto('/assets');
  await expect(heading(page, 'Access restricted')).toBeVisible();
  await button(page, 'Toggle navigation').click();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation.getByRole('link', { name: 'Assets', exact: true })).toHaveCount(0);
  await navigate(page, 'My equipment');
  await expect(heading(page, 'My equipment')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const status = await page.evaluate(async () => {
    const accessToken = localStorage.getItem('assetflow_access_token');
    const response = await fetch('/api/v1/users', { headers: { Authorization: `Bearer ${accessToken}` } });
    return response.status;
  });
  expect(status).toBe(403);
});

test('sign-in restores an allowed destination with its query and fragment', async ({ page }) => {
  await page.goto('/settings?from=bookmark#account');
  await signIn(page, 'employee');
  await expect(page).toHaveURL(/\/settings\?from=bookmark#account$/);
  await expect(heading(page, 'Settings')).toBeVisible();
});

test('workspace keeps navigation, records and forms usable from mobile to wide desktop', async ({ page, browser }) => {
  const expectNoPageOverflow = async () => {
    await expect.poll(() => page.evaluate(() =>
      Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth
    )).toBeLessThanOrEqual(1);
  };
  const menuToggle = button(page, 'Toggle navigation');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(heading(page, 'Sign in')).toBeVisible();
  await expectNoPageOverflow();
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
  await expectNoPageOverflow();

  await menuToggle.click();
  const navigationDrawer = page.getByRole('dialog', { name: 'Navigation' });
  await expect(navigationDrawer.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(navigationDrawer).toBeHidden();
  await expect(menuToggle).toBeFocused();

  for (const [link, title] of [
    ['Employees', 'Employees'], ['Assignments', 'Assignments'], ['Maintenance', 'Maintenance'],
    ['Software licenses', 'Software licenses'], ['Departments', 'Departments'], ['Locations', 'Locations'],
    ['Reports', 'Reports'], ['Audit log', 'Audit log'], ['Settings', 'Settings'], ['Assets', 'Assets'],
  ] as const) {
    await menuToggle.click();
    await navigate(page, link);
    await expect(navigationDrawer).toBeHidden();
    await expect(heading(page, title)).toBeVisible();
    await expect(page.getByRole('status', { name: /Loading records|Loading/ })).toHaveCount(0);
    await expectNoPageOverflow();
  }

  const mobileSort = page.getByRole('combobox', { name: 'Sort records' });
  await expect(mobileSort).toBeVisible();
  const filters = page.getByRole('button', { name: /^Filters/ });
  const assetStatus = page.getByRole('combobox', { name: 'Statuses' });
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(assetStatus).toBeHidden();
  await filters.click();
  await assetStatus.selectOption('AVAILABLE');
  await expect(filters).toHaveText('Filters (1)');
  await filters.click();
  await expect(assetStatus).toBeHidden();
  await filters.click();
  await button(page, 'Clear filters').click();
  await expect(assetStatus).toHaveValue('');
  await filters.click();
  await mobileSort.selectOption('assetTag,desc');
  await expect(mobileSort).toHaveValue('assetTag,desc');
  const assetRow = page.getByRole('row').nth(1);
  await expect(assetRow.getByText('Asset tag', { exact: true })).toBeVisible();
  await expect(assetRow.getByRole('link')).toBeVisible();
  await expect(assetRow.getByText('Manufacturer', { exact: true })).toBeHidden();
  await assetRow.getByRole('button', { name: 'More details' }).click();
  await expect(assetRow.getByText('Manufacturer', { exact: true })).toBeVisible();
  await assetRow.getByRole('button', { name: 'Fewer details' }).click();
  await expect(assetRow.getByText('Manufacturer', { exact: true })).toBeHidden();

  for (const { width, height } of [
    { width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 },
    { width: 768, height: 1024 }, { width: 1024, height: 768 },
    { width: 1440, height: 900 }, { width: 2560, height: 1440 },
  ]) {
    await page.setViewportSize({ width, height });
    await expectNoPageOverflow();
    if (width < 1024) await expect(menuToggle).toBeVisible();
    else {
      await expect(menuToggle).toBeHidden();
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
      if (width >= 1440) {
        await expect(page.getByRole('columnheader', { name: 'Asset tag' })).toBeVisible();
        await expect(mobileSort).toBeHidden();
      }
    }

    await button(page, 'Add asset').click();
    const form = page.getByRole('dialog', { name: 'Add asset' });
    await expect(form).toBeVisible();
    const save = form.getByRole('button', { name: 'Save changes', exact: true });
    await expect(save).toBeInViewport();
    await form.getByLabel('Notes', { exact: true }).scrollIntoViewIfNeeded();
    await expect(save).toBeInViewport();
    await expect(form.getByRole('heading', { name: 'Add asset' })).toBeInViewport();
    await expectNoPageOverflow();
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
  }

  const touch = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const phone = await touch.newPage();
    await phone.goto(new URL('/assets', page.url()).href);
    await expect.poll(() => phone.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    await button(phone, 'Add asset').tap();
    const addAsset = phone.getByRole('dialog', { name: 'Add asset' });
    await expect(addAsset.getByLabel('Asset tag')).not.toBeFocused();
    await phone.setViewportSize({ width: 390, height: 420 });
    await expect(addAsset.getByRole('button', { name: 'Save changes' })).toBeInViewport();
    await addAsset.getByRole('button', { name: 'Close modal' }).tap();
    await expect(addAsset).toBeHidden();
  } finally {
    await touch.close();
  }
});

test('equipment, maintenance, licensing and reporting persist through the API', async ({ page }) => {
  const id = randomUUID().slice(0, 8);
  const employee = `QA Tester-${id}`;
  const asset = `QA Laptop ${id}`;
  const assetTag = `QA-${id}`.toUpperCase();
  const maintenanceRecord = `QA Repair ${id}`;
  const license = `QA Software ${id}`;
  const assetRow = () => page.getByRole('row').filter({ hasText: assetTag });

  await page.goto('/');
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();

  await test.step('create and edit the employee and equipment', async () => {
    await navigate(page, 'Employees');
    await button(page, 'Add employee').click();
    await field(page, 'Employee code').fill(`EMP-${id}`);
    await field(page, 'First name').fill('QA');
    await field(page, 'Last name').fill(`Tester-${id}`);
    await field(page, 'Job title').fill('Analyst');
    await field(page, 'Work email').fill(`qa-${id}@example.test`);
    await chooseMatchingOption(page, 'Department', /^Engineering$/);
    await field(page, 'Hire date').fill('2025-01-15');
    await submitDialog(page);
    await page.getByRole('link', { name: employee, exact: true }).click();
    await button(page, 'Edit employee').click();
    await field(page, 'Job title').fill('Inventory analyst');
    await submitDialog(page);
    await expect(page.getByText('Inventory analyst', { exact: true })).toBeVisible();

    await navigate(page, 'Assets');
    await button(page, 'Add asset').click();
    await field(page, 'Asset tag').fill(assetTag);
    await field(page, 'Name').fill(asset);
    await chooseMatchingOption(page, 'Category', /^Laptops$/);
    await field(page, 'Manufacturer').fill('QA Vendor');
    await field(page, 'Model').fill('QA Model');
    await submitDialog(page);
    await page.getByRole('link', { name: asset, exact: true }).click();
    await button(page, 'Edit asset').click();
    await field(page, 'Serial number').fill(`SN-${id}`);
    await submitDialog(page);
    await page.reload();
    await expect(page.getByText(`SN-${id}`, { exact: true })).toBeVisible();
  });

  await test.step('assign, transfer and return the asset', async () => {
    await navigate(page, 'Assignments');
    await button(page, 'Assign equipment').click();
    await chooseMatchingOption(page, 'Available asset', new RegExp(assetTag));
    const employeeSearch = dialog(page).getByLabel('Search employee options');
    const searchTerm = `EMP-${id}`;
    const lookupRequests: string[] = [];
    const recordLookup = (request: Request) => {
      const url = new URL(request.url());
      const search = url.searchParams.get('search');
      if (url.pathname.endsWith('/api/v1/employees') && search) lookupRequests.push(search);
    };
    page.on('request', recordLookup);
    const lookup = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.pathname.endsWith('/api/v1/employees') && url.searchParams.get('search') === searchTerm;
    });
    await employeeSearch.pressSequentially(searchTerm, { delay: 25 });
    expect((await lookup).ok()).toBe(true);
    page.off('request', recordLookup);
    expect(lookupRequests).toEqual([searchTerm]);
    await chooseMatchingOption(page, 'Employee', new RegExp(employee));
    await employeeSearch.press('Enter');
    await expect(dialog(page).getByRole('region', { name: 'Review assignment' })).toHaveCount(0);
    await dialog(page).getByRole('button', { name: 'Review assignment' }).click();
    await expect(dialog(page).getByRole('region', { name: 'Review assignment' })).toContainText(employee);
    await page.route(url => url.pathname === '/api/v1/assignments', async route => {
      if (route.request().method() !== 'POST') { await route.continue(); return; }
      await route.fulfill({ status: 422, json: { message: 'The asset is temporarily unavailable' } });
    }, { times: 1 });
    await dialog(page).getByRole('button', { name: 'Assign equipment', exact: true }).click();
    await expect(dialog(page).getByRole('alert')).toHaveText('The asset is temporarily unavailable');
    await submitDialog(page, 'Assign equipment');
    await expect(assetRow()).toContainText(employee);
    await assetRow().getByRole('button', { name: 'Transfer', exact: true }).click();
    await chooseMatchingOption(page, 'New employee', /Elena Papadopoulou/);
    await submitDialog(page, 'Confirm transfer');
    await page.reload();
    await expect(assetRow()).toContainText('Elena Papadopoulou');
    await expect(assetRow()).toHaveCount(1);
    await assetRow().getByRole('button', { name: 'Return', exact: true }).click();
    await field(page, 'Return condition').selectOption('GOOD');
    await submitDialog(page, 'Confirm return');
    await page.getByRole('link', { name: 'View history', exact: true }).click();
    await expect(heading(page, 'Assignment history')).toBeVisible();
    await page.reload();
    await expect(assetRow()).toHaveCount(2);
    await expect(assetRow().filter({ hasText: employee }).getByText('TRANSFERRED', { exact: true })).toBeVisible();
    await expect(assetRow().filter({ hasText: 'Elena Papadopoulou' }).getByText('RETURNED', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Active assignments', exact: true }).click();
    await page.getByLabel('Assignment view').selectOption('all');
    await expect(assetRow()).toHaveCount(2);
    await expect(assetRow().filter({ hasText: employee }).getByText('TRANSFERRED', { exact: true })).toBeVisible();
    await expect(assetRow().filter({ hasText: 'Elena Papadopoulou' }).getByText('RETURNED', { exact: true })).toBeVisible();
  });

  await test.step('report and complete maintenance', async () => {
    await navigate(page, 'Maintenance');
    await button(page, 'Report issue').click();
    await chooseMatchingOption(page, 'Asset', new RegExp(assetTag));
    await field(page, 'Issue title').fill(maintenanceRecord);
    await field(page, 'Description').fill('Verify the complete repair workflow');
    await submitDialog(page);
    await page.getByRole('link', { name: maintenanceRecord, exact: true }).click();
    await button(page, 'Start repair').click();
    await submitDialog(page, 'Start repair');
    await button(page, 'Complete repair').click();
    await field(page, 'Post-repair condition').selectOption('GOOD');
    await submitDialog(page, 'Complete repair');
    await expect(page.getByText('COMPLETED', { exact: true })).toBeVisible();
  });

  await test.step('refresh eligible employees and seat counts after allocation and revocation', async () => {
    const initialKey = `QA-FIXTURE-${id}`;
    const replacementKey = `QA-REPLACEMENT-${id}`;
    await navigate(page, 'Software licenses');
    await button(page, 'Add license').click();
    await field(page, 'Software').fill(license);
    await field(page, 'Vendor').fill('QA Vendor');
    await expect(field(page, 'License key')).toHaveAttribute('type', 'text');
    await expect(field(page, 'License key')).toHaveCSS('-webkit-text-security', 'disc');
    await field(page, 'License key').fill(initialKey);
    await field(page, 'Purchased seats').fill('2');
    await field(page, 'Purchase date').fill('2025-01-15');
    await submitDialog(page);
    await page.getByRole('link', { name: license, exact: true }).click();
    await expect(page.getByText(initialKey, { exact: true })).toHaveCount(0);
    await button(page, 'Reveal key').click();
    await expect(page.getByText(initialKey, { exact: true })).toBeVisible();
    await button(page, 'Hide key').click();
    await button(page, 'Edit license').click();
    await expect(field(page, 'Replacement key')).toHaveAttribute('type', 'text');
    await expect(field(page, 'Replacement key')).toHaveCSS('-webkit-text-security', 'disc');
    await expect(field(page, 'Replacement key')).toHaveValue('');
    await field(page, 'Replacement key').fill(replacementKey);
    await submitDialog(page);
    await page.reload();
    await expect(page.getByText(replacementKey, { exact: true })).toHaveCount(0);
    await button(page, 'Reveal key').click();
    await expect(page.getByText(replacementKey, { exact: true })).toBeVisible();
    await button(page, 'Hide key').click();
    await button(page, 'Allocate seat').click();
    await chooseMatchingOption(page, 'Employee', new RegExp(employee));
    await submitDialog(page, 'Allocate seat');
    await expect(page.getByText(/^1 allocated .* 1 available$/)).toBeVisible();

    await button(page, 'Allocate seat').click();
    const employeeSelect = field(page, 'Employee');
    await expect(employeeSelect).toBeEnabled();
    await expect(employeeSelect.getByRole('option', { name: new RegExp(employee) })).toHaveCount(0);
    const employeeSearch = dialog(page).getByLabel('Search employee options');
    const filtered = page.waitForResponse(response => {
      const { pathname, searchParams } = new URL(response.url());
      return pathname.endsWith('/eligible-employees') && searchParams.get('search') === `EMP-${id}`;
    });
    await employeeSearch.fill(`EMP-${id}`);
    const filteredResponse = await filtered;
    expect(filteredResponse.ok()).toBe(true);
    expect((await filteredResponse.json()).content).toEqual([]);
    await employeeSearch.clear();
    await chooseMatchingOption(page, 'Employee', /Elena Papadopoulou/);
    await submitDialog(page, 'Allocate seat');
    await expect(page.getByText(/^2 allocated .* 0 available$/)).toBeVisible();
    await expect(button(page, 'Allocate seat')).toHaveCount(0);

    await page.getByRole('row').filter({ hasText: employee }).getByRole('button', { name: 'Revoke seat' }).click();
    await submitDialog(page, 'Revoke seat');
    await expect(page.getByText(/^1 allocated .* 1 available$/)).toBeVisible();
    await expect(page.getByText('REVOKED', { exact: true })).toBeVisible();
    await button(page, 'Allocate seat').click();
    await chooseMatchingOption(page, 'Employee', new RegExp(employee));
    await expect(field(page, 'Employee').getByRole('option', { name: /Elena Papadopoulou/ })).toHaveCount(0);
    await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  });

  await test.step('read the report and download the real CSV', async () => {
    await navigate(page, 'Reports');
    await expect(page.getByText('Asset purchase value', { exact: true })).toBeVisible();
    const download = page.waitForEvent('download');
    await button(page, 'Export CSV').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('asset-breakdown.csv');
    const csv = await readFile(await file.path(), 'utf8');
    expect(csv).toMatch(/^Dimension,Label,Count/);
    expect(csv).toContain('Category,Laptops,');
  });

  await test.step('clear the maintenance notifications', async () => {
    await page.getByRole('link', { name: /^Notifications/ }).click();
    await expect(heading(page, 'Notifications')).toBeVisible();
    await expect(button(page, 'Mark all as read')).toBeEnabled();
    await button(page, 'Mark all as read').click();
    await expect(button(page, 'Mark all as read')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Mark as read', exact: true })).toHaveCount(0);
  });
});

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


test('new employee workflows support keyboard use across phone, tablet and desktop', async ({ page, browser }) => {
  test.setTimeout(150_000);
  const expectFit = async (target: Page) => expect.poll(() => target.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');
  await signInAfterRateLimit(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const id = randomUUID().slice(0, 8);
  const apiGet = async (path: string) => {
    const response = await page.request.get(`/api/v1${path}`, { headers });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const apiPost = async (path: string, data: object) => {
    const response = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(response.status(), await response.text()).toBe(201);
    return response.json();
  };
  const department = (await apiGet('/departments')).content[0];
  const category = (await apiGet('/asset-categories')).find((category: { code: string }) => category.code === 'LAPTOP');
  const employee = await apiPost('/employees', {
    employeeCode: `WORKFLOW-${id}`, firstName: 'Workflow', lastName: id, workEmail: `workflow-${id}@example.test`,
    departmentId: department.id, jobTitle: 'QA', hireDate: '2025-01-15',
  });
  const username = `workflow-${id}`;
  await apiPost('/users', { username, email: employee.workEmail, password: demoPassword,
    employeeId: employee.id, roles: ['EMPLOYEE'], enabled: true });
  const assetTag = `WORKFLOW-${id}`;
  const asset = await apiPost('/assets', { assetTag, name: 'Workflow laptop', categoryId: category.id,
    manufacturer: 'Fixture', model: 'QA', condition: 'GOOD' });
  await apiPost('/assignments', { employeeId: employee.id, assetId: asset.id,
    assignmentDate: '2025-01-16', expectedReturnDate: '2025-01-17' });

  const phone = await browser.newPage({ viewport: { width: 360, height: 740 } });
  try {
    await phone.goto('/my-equipment');
    await signInAfterRateLimit(phone, username);
    const reportButton = button(phone, 'Report a problem');
    await reportButton.focus();
    await phone.keyboard.press('Enter');
    await expect(field(phone, 'Assigned equipment')).toBeFocused();
    await chooseMatchingOption(phone, 'Assigned equipment', new RegExp(asset.assetTag));
    await expectFit(phone);
    await phone.keyboard.press('Escape');
    await expect(reportButton).toBeFocused();
    await phone.keyboard.press('Enter');
    await chooseMatchingOption(phone, 'Assigned equipment', new RegExp(asset.assetTag));
    const title = `Workflow problem ${id}`;
    await field(phone, 'Problem title').fill(title);
    await field(phone, 'Describe the problem').fill('Sometimes stops charging.');
    await submitDialog(phone, 'Submit report');
    await expect(heading(phone, title)).toBeVisible();
    await expect(phone.getByText('PENDING', { exact: true })).toBeVisible();
    await expectFit(phone);

    const profileUrl = `/employees/${employee.id}`;
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto(profileUrl);
    const start = button(page, 'Start offboarding');
    await start.focus();
    await page.keyboard.press('Enter');
    await expect(field(page, 'Departure date')).toBeFocused();
    const tomorrow = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await field(page, 'Departure date').fill(tomorrow);
    await button(page, 'Review offboarding').click();
    await expect(dialog(page).getByRole('region', { name: 'Review offboarding' })).toBeVisible();
    await expectFit(page);
    await submitDialog(page, 'Schedule offboarding');
    await expect(page.getByText('SCHEDULED', { exact: true })).toBeVisible();
    await button(page, 'Cancel offboarding').click();
    await submitDialog(page, 'Cancel offboarding');
    await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard');
    await page.getByRole('link', { name: /view \d+ overdue returns/i }).click();
    await expect(page.getByLabel('Assignment view')).toHaveValue('overdue');
    const dueRow = page.getByRole('row').filter({ hasText: assetTag });
    await dueRow.getByRole('button', { name: 'Extend due date', exact: true }).click();
    await field(page, 'New return date').fill(tomorrow);
    await field(page, 'Reason for extension').fill('Keep equipment for a field assignment.');
    await submitDialog(page, 'Save new return date');
    await expect(dueRow).toHaveCount(0);

    await navigate(page, 'IT requests');
    await page.getByRole('link', { name: title, exact: true }).click();
    await button(page, 'Accept report').click();
    await submitDialog(page, 'Accept report');
    await expect(page.getByRole('link', { name: 'View maintenance ticket', exact: true })).toBeVisible();
    await expectFit(page);

    const software = `Workflow software ${id}`;
    const license = await apiPost('/licenses', {
      softwareName: software, softwareVendor: 'Fixture', licenseType: 'SUBSCRIPTION',
      totalPurchasedSeats: 1, purchaseDate: '2025-01-15',
    });
    await phone.goto('/requests');
    await button(phone, 'Request equipment or software').click();
    await field(phone, 'Request type').selectOption('SOFTWARE');
    await field(phone, 'What do you need?').fill(software);
    await field(phone, 'Reason and requirements').fill('Needed for fixture work.');
    await submitDialog(phone, 'Submit request');
    await expect(heading(phone, software)).toBeVisible();

    await page.goto(new URL(phone.url()).pathname);
    await button(page, 'Approve request').click();
    await field(page, 'Reason').fill('Approved for fixture work.');
    await submitDialog(page, 'Approve request');
    await expect(page.getByText('APPROVED', { exact: true })).toBeVisible();
    expect((await apiGet(`/licenses/${license.id}`)).allocatedSeats).toBe(0);
    await button(page, 'Fulfill request').click();
    await dialog(page).getByLabel('Search available license seat options').fill(software);
    await chooseMatchingOption(page, 'Available license seat', new RegExp(software));
    await dialog(page).getByRole('button', { name: 'Review fulfillment', exact: true }).click();
    await submitDialog(page, 'Allocate seat');
    await expect(page.getByText('FULFILLED', { exact: true })).toBeVisible();
    expect((await apiGet(`/licenses/${license.id}`)).allocatedSeats).toBe(1);
  } finally {
    await phone.close();
  }
});

test('workspace keeps role-specific workflows and global search available', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/assignments');
  await signInAfterRateLimit(page, 'it.admin');
  await expect(button(page, 'Assign equipment')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Offboarding' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Audit log' })).toHaveCount(0);
  await button(page, 'Search workspace').click();
  const search = dialog(page).getByRole('textbox', { name: 'Search workspace' });
  await search.fill('Elena');
  await search.press('Enter');
  await dialog(page).getByRole('link', { name: /Elena Papadopoulou/ }).click();
  await expect(heading(page, 'Elena Papadopoulou')).toBeVisible();
  await expect(button(page, 'Start offboarding')).toHaveCount(0);

  const profile = page.url();
  await button(page, 'Sign out').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  await page.goto(profile);
  await signInAfterRateLimit(page, 'hr');
  await expect(button(page, 'Start offboarding')).toBeVisible();
  await expect(button(page, 'Change status')).toBeVisible();
  await page.goto('/assignments');
  await expect(heading(page, 'Assignments')).toBeVisible();
  await expect(button(page, 'Assign equipment')).toHaveCount(0);

  await button(page, 'Sign out').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  await page.goto('/maintenance');
  await signInAfterRateLimit(page, 'tech');
  await expect(button(page, 'Report issue')).toBeVisible();
  await page.getByRole('link', { name: 'USB-C DisplayPort intermittent flicker', exact: true }).click();
  await expect(button(page, 'Complete repair')).toBeVisible();
  await expect(button(page, 'Edit issue')).toHaveCount(0);
  await page.goto('/offboarding');
  await expect(heading(page, 'Access restricted')).toBeVisible();
});
