import { expect, test } from '@playwright/test';
import { button, heading, navigate, signIn } from '../test-support';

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
