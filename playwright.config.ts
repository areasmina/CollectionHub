import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// Screen checks: the real app in a real browser at phone, tablet and desktop sizes, with Scryfall / EDHREC mocked
// (e2e/mock.ts), so they run offline and give the same result every time. `npm run test:screens`.
// Chromium preinstalled in Claude's cloud sessions (a link to whichever version is installed there).
const local = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => existsSync(p));
const launchOptions = local ? { executablePath: local } : {};

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  reporter: [['list']],
  // The first-run tour (src/lib/tour.ts) starts switched off in every check, so its card never covers the page under
  // test; e2e/os-tour.spec.ts clears it to test the tour itself.
  // Card lists open in STACKS since Dec 4. The checks written before that were written for GRID, so they start there
  // (with the one-time GRID -> STACKS move marked done); e2e/stacks-default.spec.ts clears these to test the new default.
  use: {
    baseURL: 'http://localhost:4173',
    serviceWorkers: 'block',
    colorScheme: 'dark',
    launchOptions,
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4173',
          localStorage: [
            { name: 'ch:tutorial', value: 'off' },
            { name: 'ch:cardview', value: 'grid' },
            { name: 'ch:cardview:stacks', value: '1' },
            { name: 'ch:collview', value: 'grid' },
          ],
        },
      ],
    },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, hasTouch: true, launchOptions } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 }, launchOptions } },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true, timeout: 180_000 },
});
