import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4179';
export default defineConfig({
  testDir: './tests/browser',
  snapshotPathTemplate: '{testDir}/reference/{arg}{ext}',
  use: { baseURL, serviceWorkers: 'block' },
  webServer: { command: 'vite --host 127.0.0.1 --port 4179 --strictPort', url: baseURL },
});
