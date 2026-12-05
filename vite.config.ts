import { defineConfig } from 'vitest/config';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Stamps a build id into the service worker so every deploy invalidates the old cache.
function stampServiceWorker() {
  const id = Date.now().toString(36);
  return {
    name: 'stamp-sw',
    apply: 'build' as const,
    closeBundle() {
      const p = resolve('dist', 'service-worker.js');
      if (existsSync(p)) writeFileSync(p, readFileSync(p, 'utf8').replace('__BUILD_ID__', id));
    },
  };
}

export default defineConfig({
  base: './', // relative paths: works on GitHub Pages sub-paths, in Capacitor and offline
  plugins: [stampServiceWorker()],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500, sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
