import { defineConfig, devices } from '@playwright/test';

const external = process.env.E2E_BASE_URL;

/**
 * Critical-journey E2E. Without E2E_BASE_URL it boots the whole stack itself:
 * API on embedded PostgreSQL (fresh + seeded) and the Next.js dev server.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: external ?? 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    channel: process.env.PW_CHANNEL,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external
    ? undefined
    : [
        {
          command: 'pnpm --filter api dev:e2e',
          url: 'http://localhost:3001/api/health',
          timeout: 300_000,
          reuseExistingServer: !process.env.CI,
          cwd: '../..',
          stdout: 'ignore',
        },
        {
          // Production build: pages are precompiled, so timings reflect real usage (no dev-compile stalls).
          command: 'pnpm --filter web build && pnpm --filter web start',
          url: 'http://localhost:3000/login',
          timeout: 480_000,
          reuseExistingServer: !process.env.CI,
          cwd: '../..',
        },
      ],
});
