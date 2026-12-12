import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectFit, demoPassword, button, heading, navigate, dialog, field, signInAfterRateLimit, submitDialog, chooseMatchingOption } from './test-support';

test('new employee workflows support keyboard use across phone, tablet and desktop', async ({ page, browser }) => {
  test.setTimeout(150_000);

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
    await field(page, 'Departure type').selectOption('END_OF_CONTRACT');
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
    const { overdueAssignments } = await apiGet('/dashboard/overview');
    expect(overdueAssignments).toBeGreaterThan(0);
    await page.getByRole('link', {
      name: `View ${overdueAssignments} overdue return${overdueAssignments === 1 ? '' : 's'}`, exact: true,
    }).click();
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
    await expect(page.getByText('Delivery is pending with IT. IT must allocate a software seat.')).toBeVisible();
    expect((await apiGet(`/licenses/${license.id}`)).allocatedSeats).toBe(0);
    await button(page, 'Fulfill request').click();
    await dialog(page).getByLabel('Search available license seat options').fill(software);
    await chooseMatchingOption(page, 'Available license seat', new RegExp(software));
    await dialog(page).getByRole('button', { name: 'Review fulfillment', exact: true }).click();
    await submitDialog(page, 'Allocate seat');
    await expect(page.getByText('FULFILLED', { exact: true })).toBeVisible();
    await expect(page.getByText('IT completed delivery. No further action is required.')).toBeVisible();
    expect((await apiGet(`/licenses/${license.id}`)).allocatedSeats).toBe(1);

    await page.goto(profileUrl);
    const { businessDate } = await apiGet(`/employees/${employee.id}/offboarding`);
    await button(page, 'Start offboarding').click();
    await field(page, 'Departure date').fill(businessDate);
    await field(page, 'Departure type').selectOption('RESIGNATION');
    await button(page, 'Review offboarding').click();
    await submitDialog(page, 'Schedule offboarding');
    await expect(page.getByText('IN PROGRESS', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'View in queue' }).click();
    await expect(page).toHaveURL('/offboarding?employeeId=' + employee.id);
    await expect(heading(page, employee.fullName)).toBeVisible();
    await page.reload();
    await expect(heading(page, employee.fullName)).toBeVisible();
    await expect(page.getByRole('link', { name: software, exact: true })).toBeVisible();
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
  await page.goto('/resource-planning');
  await expect(heading(page, 'Available now')).toBeVisible();
  await expect(heading(page, 'Scheduled departures')).toHaveCount(0);
  await button(page, 'Sign out').click();
  await expect(heading(page, 'Sign in')).toBeVisible();
  await page.goto(profile);
  await signInAfterRateLimit(page, 'hr');
  await expect(button(page, 'Start offboarding')).toBeVisible();
  await expect(button(page, 'Change status')).toBeVisible();
  await page.goto('/assignments');
  await expect(heading(page, 'Assignments')).toBeVisible();
  await expect(button(page, 'Assign equipment')).toHaveCount(0);
  await page.goto('/resource-planning');
  await expect(heading(page, 'Scheduled departures')).toBeVisible();
  await expect(heading(page, 'Available now')).toHaveCount(0);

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
  await page.goto('/resource-planning');
  await expect(heading(page, 'Access restricted')).toBeVisible();
});
