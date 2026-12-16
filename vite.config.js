import { defineConfig } from 'vite';

// Relative base keeps the production build valid when it is served from a
// sub-path such as a GitHub Pages project site.
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0' },
  preview: { host: '0.0.0.0' },
});
