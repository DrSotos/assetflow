import { expect, test } from '@playwright/test';
import { button, heading, dialog, signInAfterRateLimit } from '../test-support';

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
