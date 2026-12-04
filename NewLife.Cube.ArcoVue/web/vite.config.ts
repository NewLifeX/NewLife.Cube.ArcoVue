import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import AutoImport from 'unplugin-auto-import/vite';
import { resolve } from 'path';

export default defineConfig({
  plugins: [
    vue(),
    AutoImport({
      imports: ['vue', 'vue-router', 'pinia'],
      dts: 'src/auto-imports.d.ts',
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
    // 同 vitest.config.ts：保证 pinia / vue 只有一份实例，否则共享包里的 store 拿不到活动 Pinia
    dedupe: ['vue', 'vue-router', 'pinia'],
  },
  server: {
    port: 5183,
    proxy: {
      '/Admin': { target: 'http://localhost:7116', changeOrigin: true },
      '/Cube': { target: 'http://localhost:7116', changeOrigin: true },
      '/Ai': { target: 'http://localhost:7116', changeOrigin: true },
      '/Sso': { target: 'http://localhost:7116', changeOrigin: true },
      '/api': { target: 'http://localhost:7116', changeOrigin: true },
    },
  },
  build: {
    outDir: '../wwwroot',
    emptyOutDir: true,
  },
});
