import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is ONE html file with everything inlined, so it opens from disk and from Game Vibes.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2023', outDir: 'dist', chunkSizeWarningLimit: 4000, modulePreload: { polyfill: false } },
  // One worker: this machine runs other people's work at the same time.
  test: { include: ['tests/**/*.test.ts'], maxWorkers: 1, testTimeout: 120_000 },
});
