import { mkdirSync, writeFileSync } from 'node:fs';

const apiBaseUrl = (process.env.ASSETFLOW_API_BASE_URL || process.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
if (!/^\/(?![\/\\])/.test(apiBaseUrl)) {
  const url = new URL(apiBaseUrl);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('The public API URL must be an HTTP(S) URL or a same-origin path.');
  }
}

const globals = { apiBaseUrl };
mkdirSync(new URL('../public/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/runtime-config.js', import.meta.url),
  `window.assetflowConfig = ${JSON.stringify(globals)};\n`);
