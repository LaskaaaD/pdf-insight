/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serwuje aplikację pod /<nazwa-repo>/; workflow ustawia BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  // Testy E2E (Playwright) mają osobny runner.
  test: { include: ['tests/**/*.test.ts'] },
});

declare const process: { env: Record<string, string | undefined> };
