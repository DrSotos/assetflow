import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { button, field, heading, signInAfterRateLimit, submitDialog } from '../test-support';

test('workforce dashboard follows an employee returning from leave in another tab', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/dashboard');
  await signInAfterRateLimit(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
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
      await page.getByRole('link', { name: `View ${total} ${name}`, exact: true }).click();
      await expect(page.getByLabel('Workforce view')).toHaveValue(view);
      await expect(page.getByText(total ? new RegExp(` · ${total} records$`) : 'No records found')).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Workforce view')).toHaveValue(view);
    }
    await page.getByLabel('Workforce view').selectOption('ALL');
    await expect(page.getByText(new RegExp(` · ${updated.totalEmployees} records$`))).toBeVisible();
    await page.goto('/employees');
    await expect(page.getByLabel('Workforce view')).toHaveValue('CURRENT');
  } finally { await profile.close(); }
});
