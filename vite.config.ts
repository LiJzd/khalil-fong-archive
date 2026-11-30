import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  server: {
    host: '127.0.0.1',
    port: 5200,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 5200,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
