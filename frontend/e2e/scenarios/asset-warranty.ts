import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { button, heading, navigate, dialog, field, signIn, submitDialog, chooseMatchingOption } from '../test-support';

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
