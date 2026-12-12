import { defineConfig } from '@playwright/test';

const composeOrigin = process.env.ASSETFLOW_E2E_BASE_URL;
const origin = composeOrigin ?? 'http://127.0.0.1:15173';

export default defineConfig({
  testDir: './e2e',
  // Numbered specs run in order against one seeded API and a shared sign-in rate limit.
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: origin,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
    trace: 'retain-on-failure',
  },
  webServer: composeOrigin ? undefined : {
    command: 'npm run dev -- --host 127.0.0.1 --port 15173',
    url: origin,
    env: { ASSETFLOW_API_PROXY_TARGET: 'http://127.0.0.1:18080', ASSETFLOW_API_BASE_URL: '/api/v1' },
    timeout: 120_000,
  },
});
