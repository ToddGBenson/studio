import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { studioWords } from './tools/words';

// Builds to plain static files in dist/ with relative paths and stable names,
// so the output can be served from any folder (or uploaded as the Studio artifact) as-is.
export default defineConfig({
  // (studioWords: the Notebook's pronouncing dictionary, made here and shipped as assets/words.js)
  plugins: [svelte(), studioWords()],
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/studio.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 90_000 // the long old-versus-new sweeps take about 30s each when every file runs at once
  }
});
