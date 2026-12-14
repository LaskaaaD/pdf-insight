import { defineConfig, devices } from '@playwright/test';

// Test dymny publicznego demo z prawdziwym modelem AI (kosztuje wywołania API).
// Uruchamiany ręcznie: npx playwright test --config playwright.prod.config.ts
export default defineConfig({
  testDir: 'e2e',
  testMatch: 'production.smoke.ts',
  timeout: 120_000,
  use: { baseURL: process.env.DEMO_URL ?? 'https://laskaaad.github.io/pdf-insight/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
