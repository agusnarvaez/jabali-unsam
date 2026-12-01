/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  // The game and the admin panel (admin.html, no Phaser).
  input: { main: resolve(import.meta.dirname, 'index.html'), admin: resolve(import.meta.dirname, 'admin.html') },
  build: { chunkSizeWarningLimit: 2100 }, // ponytail: phaser+firebase ~2MB min (530KB gz); split vendor chunks if it grows
  test: { include: ['src/**/*.test.ts'] },
});
