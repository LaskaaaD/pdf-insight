import { defineConfig, devices } from '@playwright/test';

// Testy E2E na zbudowanej aplikacji. API AI jest podstawione w testach (page.route),
// więc nic nie trafia do prawdziwego modelu.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:4173/pdf-insight/', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/pdf-insight/',
    env: { BASE_PATH: '/pdf-insight/', VITE_API_URL: 'https://api.test' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
