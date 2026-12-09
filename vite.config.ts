import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// Relative base so the build works on GitHub Pages under any repo path.
export default defineConfig({
  base: './',
  plugins: [preact()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'happy-dom',
  },
});
