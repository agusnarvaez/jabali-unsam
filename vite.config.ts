/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  build: { chunkSizeWarningLimit: 2100 }, // ponytail: phaser+firebase ~2MB min (530KB gz); split vendor chunks if it grows
  test: { include: ['src/**/*.test.ts'] },
});
