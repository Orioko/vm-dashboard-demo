import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const API_PORT = Number(process.env.API_PORT ?? 4000);

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? '/vm-dashboard-demo/' : '/',
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: false },
      '/ws': { target: `ws://127.0.0.1:${API_PORT}`, ws: true },
    },
  },
  test: {
    environment: 'node',
  },
}));
