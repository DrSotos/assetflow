import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { expect, type Page } from '@playwright/test';

function developmentPassword(): string {
  const env = resolve(import.meta.dirname, '../../.env');
  const password = process.env.ASSETFLOW_DEMO_PASSWORD
    || (existsSync(env) && parseEnv(readFileSync(env, 'utf8')).ASSETFLOW_DEMO_PASSWORD);
  if (!password) throw new Error('Set ASSETFLOW_DEMO_PASSWORD for the disposable test database');
  return password;
}

export const demoPassword = developmentPassword();

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
export const navigate = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main navigation' })
  .getByRole('link', { name, exact: true }).click();
export const dialog = (page: Page) => page.getByRole('dialog');
export const field = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true });

export async function signIn(page: Page, username: string, password = demoPassword) {
  await page.getByLabel('Username or email').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign in').click();
}

export async function signInAfterRateLimit(target: Page, username: string) {
  // All browser tests share the same gateway IP and the API's 60-second auth window.
  await expect.poll(async () => {
    const completed = target.waitForResponse(response => response.url().endsWith('/api/v1/auth/login')
      && response.request().method() === 'POST');
    await signIn(target, username);
    const response = await completed;
    if (response.status() !== 429) expect(response.status()).toBe(200);
    return response.status();
  }, { timeout: 65_000, intervals: [1_000, 3_000, 5_000] }).toBe(200);
}

export async function submitDialog(page: Page, label = 'Save changes') {
  await dialog(page).getByRole('button', { name: label, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

export async function chooseMatchingOption(page: Page, name: string, match: RegExp) {
  const select = field(page, name);
  const option = select.getByRole('option', { name: match });
  await expect(option).toBeAttached();
  const value = await option.getAttribute('value');
  if (!value) throw new Error(`The ${name} option has no identifier`);
  await select.selectOption(value);
}

export async function expectFit(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth
  )).toBeLessThanOrEqual(1);
}
