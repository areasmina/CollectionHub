import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// The big-collection speed test (tidy-up step 9, Dec 2): `npm run test:speed`. Not part of CI (timings depend on the
// machine); run it by hand before and after a change that could make big binders slower, and compare.
const local = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => existsSync(p));
const launchOptions = local ? { executablePath: local } : {};

export default defineConfig({
  testDir: '.',
  timeout: 600_000,
  expect: { timeout: 120_000 },
  workers: 1, // one at a time, so runs don't slow each other down
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    serviceWorkers: 'block',
    colorScheme: 'dark',
    launchOptions,
    // the new-user tour (Dec 2) would cover the page: switched off, as in the browser checks
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'ch:tutorial', value: 'off' }] }] },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } }, // with the CPU slowed 4x, roughly a mid-range Android phone
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true, timeout: 180_000, cwd: '..' },
});
