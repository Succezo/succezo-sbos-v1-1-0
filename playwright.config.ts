import fs from 'fs';
import { defineConfig, devices } from '@playwright/test';

const E2E_PORT = Number(process.env.PLAYWRIGHT_E2E_PORT || 3101);
const E2E_BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${E2E_PORT}`;
export const E2E_AUTH_TOKEN =
  process.env.PLAYWRIGHT_E2E_AUTH_TOKEN || 'playwright-booking-e2e-secret-token-2026';

// Prefer preinstalled headless Chromium binary when available in container/CI sandboxes
const CANDIDATE_EXECUTABLES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter((p): p is string => Boolean(p));

const resolvedExecutablePath = CANDIDATE_EXECUTABLES.find((p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
});

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 45000,
  expect: {
    timeout: 12000,
  },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
    launchOptions: resolvedExecutablePath
      ? {
          executablePath: resolvedExecutablePath,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        }
      : {
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'node scripts/run-isolated.mjs ' + JSON.stringify(JSON.stringify({ PORT: String(E2E_PORT), NODE_ENV: 'test', PLAYWRIGHT_E2E_AUTH_TOKEN: E2E_AUTH_TOKEN })) + ' server.ts',
    url: `${E2E_BASE_URL}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 60000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
