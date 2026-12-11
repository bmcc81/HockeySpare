import { defineConfig } from '@playwright/test';

const PORT = Number(process.env['E2E_PORT'] ?? 4211);
const chromePath = process.env['E2E_CHROME_PATH'];

/**
 * Browser tests run against `ng serve` with every /api call mocked in the
 * tests themselves, so no API or database is needed.
 * Uses the installed Google Chrome (no browser download); set E2E_CHROME_PATH
 * to point at a different Chrome/Chromium binary.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    launchOptions: chromePath
      ? { executablePath: chromePath, args: ['--no-sandbox'] }
      : undefined,
    channel: chromePath ? undefined : 'chrome',
  },
  webServer: {
    command: `npx ng serve --configuration development --port ${PORT} --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
