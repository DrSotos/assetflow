import { expect, test } from '@playwright/test';
import { button, heading, navigate, signIn } from '../test-support';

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
