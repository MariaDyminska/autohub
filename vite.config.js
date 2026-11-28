import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Клієнтська частина лежить у папці client, зібрані файли — у dist.
// У режимі розробки запити /api перенаправляються на Express-сервер.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
