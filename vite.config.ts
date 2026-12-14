import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serwuje aplikację pod /<nazwa-repo>/; workflow ustawia BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
});

declare const process: { env: Record<string, string | undefined> };
