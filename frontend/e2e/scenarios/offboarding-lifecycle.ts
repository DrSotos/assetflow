import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { button, dialog, field, heading, signInAfterRateLimit, submitDialog } from '../test-support';

test('offboarding shows failed, scheduled, canceled and completed outcomes on repeat visits', async ({ page }) => {
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8);
  const employeeName = `Departure Fixture-${suffix}`;
  const notes = 'Synthetic note for HR only';
  const fit = () => expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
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
  await fit();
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
  await fit();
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
  await fit();
  await page.reload();
  await expect(page.getByText('COMPLETED', { exact: true })).toBeVisible();
  await page.goto('/offboarding');
  await expect(heading(page, 'Offboarding queue')).toBeVisible();
  await expect(heading(page, employeeName)).toHaveCount(0);
});
