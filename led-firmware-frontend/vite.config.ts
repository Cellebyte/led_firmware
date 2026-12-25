import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { loadEnv } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import mockBackend from './mock/plugin.ts';

const getDevice = (mode: string) => (
  mode === 'development' ? loadEnv(mode, import.meta.dirname, 'LED_').LED_DEVICE_URL : undefined
);

// The API does not send CORS headers, so the browser has to reach it through the dev server.
function deviceProxy(mode: string) {
  const target = getDevice(mode);
  return target ? { '/api/v1': { target, changeOrigin: true } } : undefined;
}

const isSimulated = (mode: string) => mode === 'mock' || (mode === 'development' && !getDevice(mode));

export default defineConfig(({ mode }) => ({
  plugins: [vue(), ...(isSimulated(mode) ? [mockBackend()] : [])],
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
