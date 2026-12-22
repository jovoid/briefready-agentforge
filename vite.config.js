import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Production pages may not open any network connection (connect-src 'none'),
 * so the browser itself guarantees that pasted text is never sent anywhere.
 * Build only: the dev server needs a socket for live reload.
 */
const lockDownNetwork = {
  name: 'lock-down-network',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; connect-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'",
      },
    },
  ],
};

export default defineConfig({
  // Relative asset paths, so the static build works from any host or sub-path.
  base: './',
  plugins: [react(), tailwindcss(), lockDownNetwork],
  test: { environment: 'node', include: ['src/tests/**/*.test.{ts,js}'] },
});
