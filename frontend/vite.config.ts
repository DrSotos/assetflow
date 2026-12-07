import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { productionAlias, productionOrigin } from './vercel';

const apiProxy = {
  '/api': {
    target: process.env.ASSETFLOW_API_PROXY_TARGET ?? 'http://localhost:8080',
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), {
    name: 'assetflow-production-redirect',
    apply: 'build',
    transformIndexHtml: () => process.env.VERCEL_ENV === 'production' ? [{
      tag: 'script',
      injectTo: 'head-prepend',
      children: `if (${productionAlias}.test(location.hostname)) {
        location.replace(${JSON.stringify(productionOrigin)} + location.pathname + location.search + location.hash);
      }`,
    }] : [],
  }],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: { proxy: apiProxy },
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
