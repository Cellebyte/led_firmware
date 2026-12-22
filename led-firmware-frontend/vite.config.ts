import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { loadEnv } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import mockBackend from './mock/plugin.ts';

// The API does not send CORS headers, so the browser has to reach it through the dev server.
function deviceProxy(mode: string) {
  if (mode !== 'development') return undefined;
  const { LED_DEVICE_URL: target } = loadEnv(mode, import.meta.dirname, 'LED_');
  if (!target) {
    throw new Error('Set LED_DEVICE_URL=http://<device> in .env.local or run "npm run dev:mock".');
  }
  return { '/api/v1': { target, changeOrigin: true } };
}

export default defineConfig(({ mode }) => ({
  plugins: [vue(), ...(mode === 'mock' ? [mockBackend()] : [])],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        // Bootstrap 5.3 still relies on @import and the global Sass functions.
        quietDeps: true,
        silenceDeprecations: ['import'],
      },
    },
  },
  server: {
    port: 8181,
    proxy: deviceProxy(mode),
  },
}));
