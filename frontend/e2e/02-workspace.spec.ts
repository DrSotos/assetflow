import { expect, test } from '@playwright/test';
import { expectFit, button, heading, navigate, signIn } from './test-support';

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
  const menuToggle = button(page, 'Toggle navigation');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(heading(page, 'Sign in')).toBeVisible();
  await expectFit(page);
  await signIn(page, 'admin');
  await expect(heading(page, 'Dashboard')).toBeVisible();
  await expect(page.getByText('Total assets', { exact: true })).toBeVisible();
  await expectFit(page);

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
    await expectFit(page);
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
    await expectFit(page);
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
    await expectFit(page);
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
