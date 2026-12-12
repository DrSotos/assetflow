import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectFit, button, dialog, field, heading, signInAfterRateLimit, submitDialog } from './test-support';

test('offboarding shows failed, scheduled, canceled and completed outcomes on repeat visits', async ({ page }) => {
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8);
  const employeeName = `Departure Fixture-${suffix}`;
  const notes = 'Synthetic note for HR only';
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/dashboard');
  await signInAfterRateLimit(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('assetflow_access_token'));
  const headers = { Authorization: `Bearer ${token}` };
  const departments = await page.request.get('/api/v1/departments', { headers });
  expect(departments.ok()).toBe(true);
  const department = (await departments.json()).content[0];
  const response = await page.request.post('/api/v1/employees', {
    headers, data: { employeeCode: `DEPART-${suffix}`, firstName: 'Departure', lastName: `Fixture-${suffix}`,
      workEmail: `departure-${suffix}@example.test`, departmentId: department.id, jobTitle: 'QA', hireDate: '2025-01-15' },
  });
  expect(response.status()).toBe(201);
  const employee = await response.json();
  const profile = `/employees/${employee.id}`;
  const review = await page.request.get(`/api/v1${profile}/offboarding`, { headers });
  expect(review.ok()).toBe(true);
  const { businessDate } = await review.json();
  const future = new Date(Date.parse(businessDate) + 2 * 86_400_000).toISOString().slice(0, 10);
  const history = page.getByRole('link', { name: 'Completed / History', exact: true });

  await page.goto(profile);
  await button(page, 'Change status').click();
  await expect(dialog(page)).toContainText('choose Start offboarding');
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await button(page, 'Start offboarding').click();
  await field(page, 'Departure date').fill('2024-01-01');
  await field(page, 'Departure type').selectOption('DISMISSAL');
  await field(page, 'Departure notes').fill(notes);
  await button(page, 'Review offboarding').click();
  await expectFit(page);
  await button(page, 'Schedule offboarding').click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Departure date cannot precede the hire date');
  await expect(page.getByRole('link', { name: /^View in (queue|history)$/ })).toHaveCount(0);
  const failed = await page.request.get(`/api/v1${profile}/offboarding`, { headers });
  expect((await failed.json()).id).toBeUndefined();
  await button(page, 'Back to edit').click();
  await expect(field(page, 'Departure date')).toHaveValue('2024-01-01');
  await expect(field(page, 'Departure type')).toHaveValue('DISMISSAL');
  await expect(field(page, 'Departure notes')).toHaveValue(notes);

  await field(page, 'Departure date').fill(future);
  await button(page, 'Review offboarding').click();
  await submitDialog(page, 'Schedule offboarding');
  await expect(page.getByText('Offboarding scheduled. See the departure date', { exact: false })).toBeVisible();
  await expect(page.getByText('SCHEDULED', { exact: true })).toBeVisible();
  await expect(page.getByText(notes, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View in queue' }).click();
  await expect(page).toHaveURL('/offboarding?employeeId=' + employee.id);
  await expect(heading(page, employeeName)).toBeVisible();
  await page.goto(profile);
  await page.reload();
  await expect(page.getByText('SCHEDULED', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/dashboard');
  const overview = await page.request.get('/api/v1/dashboard/overview', { headers });
  const count = (await overview.json()).openOffboardings;
  await page.getByRole('link', { name: `View ${count} open departure${count === 1 ? '' : 's'}`, exact: true }).click();
  await expect(page).toHaveURL(/openOffboarding=true/);
  await expect(page.getByRole('link', { name: employeeName, exact: true }).first()).toBeVisible();
  await page.goto('/offboarding');
  await expect(heading(page, employeeName)).toBeVisible();
  await expectFit(page);
  await page.goto(profile);
  await button(page, 'Cancel offboarding').click();
  await submitDialog(page, 'Cancel offboarding');
  await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();
  await history.click();
  await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();
  await page.goto('/offboarding');
  await expect(heading(page, 'Offboarding queue')).toBeVisible();
  await expect(heading(page, employeeName)).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(profile);
  await button(page, 'Start offboarding').click();
  await field(page, 'Departure date').fill(businessDate);
  await field(page, 'Departure type').selectOption('RESIGNATION');
  await button(page, 'Review offboarding').click();
  await submitDialog(page, 'Schedule offboarding');
  await expect(page.getByText('Offboarding completed. There were no outstanding items', { exact: false })).toBeVisible();
  await expect(page.getByText('COMPLETED', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'View in history' }).click();
  await expect(page).toHaveURL('/offboarding/history?employeeId=' + employee.id);
  await expect(page.getByText('COMPLETED', { exact: true })).toBeVisible();
  await expect(page.getByText('CANCELLED', { exact: true })).toBeVisible();
  await expectFit(page);
  await page.reload();
  await expect(page.getByText('COMPLETED', { exact: true })).toBeVisible();
  await page.goto('/offboarding');
  await expect(heading(page, 'Offboarding queue')).toBeVisible();
  await expect(heading(page, employeeName)).toHaveCount(0);
});

test('workforce dashboard follows an employee returning from leave in another tab', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/dashboard');
  await signInAfterRateLimit(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Assets by status' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Search workspace' });
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);
  await page.getByRole('link', { name: 'Pending requests', exact: true }).click();
  await expect(page.getByLabel('Request status', { exact: true })).toHaveValue('PENDING');
  await button(page, 'Remove Request status filter, Pending').click();
  await expect(page.getByLabel('Request status', { exact: true })).toHaveValue('');
  await page.goto('/dashboard');
  const headers = { Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('assetflow_access_token'))}` };
  const groups = await page.request.get('/api/v1/departments', { headers });
  expect(groups.ok()).toBe(true);
  const departmentId = (await groups.json()).content[0].id;
  const suffix = randomUUID().slice(0, 8);
  const created = await page.request.post('/api/v1/employees', {
    headers, data: { employeeCode: `WORKFORCE-${suffix}`, firstName: 'Workforce', lastName: suffix,
      jobTitle: 'QA', workEmail: `workforce-${suffix}@example.test`, departmentId,
      hireDate: '2025-01-15', employmentStatus: 'ON_LEAVE' },
  });
  expect(created.status()).toBe(201);
  const employee = await created.json();
  const baseline = await page.request.get('/api/v1/dashboard/overview', { headers });
  const { activeEmployees } = await baseline.json();
  const profile = await page.context().newPage();
  try {
    await profile.goto(`/employees/${employee.id}`);
    await expect(heading(profile, employee.fullName)).toBeVisible();
    const before = page.getByRole('link', { name: `View ${activeEmployees} active employees`, exact: true });
    await expect(before).toBeVisible();
    await button(profile, 'Change status').click();
    await field(profile, 'Employment status').selectOption('ACTIVE');
    await submitDialog(profile);
    const current = await page.request.get(`/api/v1/employees/${employee.id}`, { headers });
    expect((await current.json()).employmentStatus).toBe('ACTIVE');
    const listing = await page.request.get('/api/v1/employees?status=ACTIVE&size=1', { headers });
    expect((await listing.json()).totalElements).toBe(activeEmployees + 1);
    const overview = await page.request.get('/api/v1/dashboard/overview', { headers });
    expect((await overview.json()).activeEmployees).toBe(activeEmployees + 1);
    await expect(page.getByRole('link', { name: `View ${activeEmployees + 1} active employees`, exact: true }))
      .toBeVisible({ timeout: 8_000 });
    const updated = await overview.json();
    for (const [view, name, total] of [
      ['CURRENT', 'current employees', updated.currentWorkforce],
      ['ACTIVE', 'active employees', updated.activeEmployees],
      ['ON_LEAVE', 'employees on leave', updated.employeesOnLeave],
      ['INACTIVE', 'inactive employees', updated.inactiveEmployees],
    ]) {
      await page.goto('/dashboard');
      await page.getByRole('link', { name: `View ${total} ${total === 1 ? String(name).replace('employees', 'employee') : name}`, exact: true }).click();
      await expect(page.getByLabel('Workforce view')).toHaveValue(view);
      await expect(page.getByText(total ? new RegExp(` · ${total} records$`) : 'No records found')).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Workforce view')).toHaveValue(view);
    }
    await page.getByLabel('Workforce view').selectOption('ALL');
    await expect(page.getByText(new RegExp(` · ${updated.totalEmployees} records$`))).toBeVisible();
    await page.goto('/employees');
    await expect(page.getByLabel('Workforce view')).toHaveValue('CURRENT');

    await page.goto('/resource-planning');
    await expect(heading(page, 'Resource planning')).toBeVisible();
    const from = page.getByLabel('Forecast from');
    const through = page.getByLabel('Forecast through');
    const start = await from.inputValue();
    const day = (offset: number) => new Date(Date.parse(start) + offset * 86_400_000).toISOString().slice(0, 10);
    const category = await page.request.get('/api/v1/asset-categories', { headers });
    const laptopCategory = (await category.json()).find((item: { code: string }) => item.code === 'LAPTOP');
    const assetTag = `PLAN-${suffix.toUpperCase()}`;
    const asset = await page.request.post('/api/v1/assets', {
      headers, data: { assetTag, name: 'Planning fixture laptop', categoryId: laptopCategory.id,
        manufacturer: 'Fixture', model: 'QA', condition: 'GOOD' },
    });
    expect(asset.status()).toBe(201);
    const assigned = await page.request.post('/api/v1/assignments', {
      headers, data: { assetId: (await asset.json()).id, employeeId: employee.id, expectedReturnDate: day(5) },
    });
    expect(assigned.status()).toBe(201);
    await page.reload();
    const release = page.getByText(assetTag + ' · Planning fixture laptop', { exact: true });
    await expect(release).toBeVisible();

    const applied = page.getByText('Applied forecast', { exact: false });
    const initial = await applied.innerText();
    await through.fill(day(-1));
    await expect(through).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toContainText('on or after');
    await button(page, 'Apply dates').click();
    await expect(release).toBeVisible();
    await expect(applied).toHaveText(initial);
    await button(page, 'Undo edits').click();
    await expect(page.locator('#range-error')).toHaveCount(0);
    await through.fill(day(366));
    await expect(page.getByRole('alert')).toContainText('366 days');
    await through.fill(day(10));
    await expect(page.locator('#range-error')).toHaveCount(0);
    await expect(applied).toHaveText(initial);
    await button(page, 'Switch to dark mode').click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const plan = await page.request.get('/api/v1/resource-planning', { headers });
    const stock = (await plan.json()).resources.sharedAvailability;
    await page.getByRole('link', { name: `View available equipment (${stock.equipment})` }).click();
    await expect(page).toHaveURL('/assets?status=AVAILABLE');
    await expect(page.getByText(stock.equipment ? new RegExp(` · ${stock.equipment} records$`) : 'No records found')).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: 'View licenses with available seats' }).click();
    await expect(page).toHaveURL('/licenses?available=true');
    await expect(page.getByLabel('Seat availability', { exact: true })).toHaveValue('true');
    await page.goBack();
    await button(page, 'Switch to light mode').click();
    for (const width of [360, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expectFit(page);
      await expect(heading(page, 'Workforce today')).toBeVisible();
      await expect(heading(page, 'Requested but unfulfilled')).toBeVisible();
    }

    await page.getByLabel('Departments', { exact: true }).selectOption(departmentId);
    await expect(page).toHaveURL(new RegExp(`departmentId=${departmentId}`));
    await expect(page.getByText('The shared stock pool is shown under all departments.')).toBeVisible();
    await expect(release).toBeVisible();
    await through.fill(day(2));
    await button(page, 'Apply dates').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`to=${day(2)}`));
    await expect(release).toHaveCount(0);
    await page.reload();
    await expect(through).toHaveValue(day(2));
  } finally { await profile.close(); }
});
