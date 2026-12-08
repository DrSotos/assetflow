import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { expect, test, type Request } from '@playwright/test';
import { button, heading, navigate, dialog, field, signIn, submitDialog, chooseMatchingOption } from '../test-support';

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
