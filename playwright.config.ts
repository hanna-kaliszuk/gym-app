import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // In CI, failures also become GitHub annotations (visible on the commit and the run page).
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
    // The question of the first launch is answered; e2e/language.spec.ts tests it.
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'language', value: 'pl' }] }] },
  },
  projects: [{ name: 'iphone-webkit', use: { ...devices['iPhone 13'] } }],
  // Production build (with its CSP), served locally.
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
