import { defineConfig } from 'vite';

// base './' keeps every URL relative, so the same build works on
// GitHub Pages (sub-path) and in the offline bundle (localhost).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022' },
  server: { port: 5173 },
  // print.css is inlined into the downloaded report (?raw); let tests see its text.
  test: {
    testTimeout: 60000,
    css: { include: [/src\/report\/print\.css/] },
    // Playwright specs run with `npm run test:e2e`, not Vitest.
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/e2e/**']
  }
});
