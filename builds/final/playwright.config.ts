import { defineConfig } from '@playwright/test';
const ipad = { viewport: { width: 768, height: 954 }, hasTouch: true };
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, fullyParallel: true, workers: 4, reporter: 'list',
  globalSetup: './tests/e2e/server.ts',
  projects: [
    { name: 'webkit', use: { browserName: 'webkit', ...ipad } },
    { name: 'chromium', use: { browserName: 'chromium', ...ipad } },
  ],
});
