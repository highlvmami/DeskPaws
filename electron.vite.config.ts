import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const root = fileURLToPath(new URL('.', import.meta.url));

const alias = {
  '@core': resolve(root, 'src/core'),
  '@world': resolve(root, 'src/world'),
};

/**
 * Production CSP is strict (see the <meta> tag in each index.html).
 * The Vite dev server needs inline scripts (React refresh preamble) and a websocket
 * for HMR, so only during `npm run dev` we relax it.
 */
function devCsp(): Plugin {
  return {
    name: 'deskpaws-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(
        /<meta http-equiv="Content-Security-Policy"[^>]*>/,
        `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://localhost:* http://localhost:*">`,
      );
    },
  };
}

export default defineConfig({
  main: {
    resolve: { alias },
    build: {
      rollupOptions: {
        input: {
          index: resolve(root, 'src/main/index.ts'),
          win32: resolve(root, 'src/main/win32/worker.ts'),
        },
      },
    },
  },
  preload: {
    resolve: { alias },
    build: {
      // Sandboxed preloads can only require('electron'): bundle everything, one file per entry.
      isolatedEntries: true,
      externalizeDeps: false,
      rollupOptions: {
        input: {
          control: resolve(root, 'src/preload/control.ts'),
          overlay: resolve(root, 'src/preload/overlay.ts'),
          dock: resolve(root, 'src/preload/dock.ts'),
        },
        // Sandboxed preloads must be CommonJS.
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: resolve(root, 'src'),
    resolve: { alias },
    plugins: [react(), devCsp()],
    build: {
      rollupOptions: {
        input: {
          ui: resolve(root, 'src/ui/index.html'),
          overlay: resolve(root, 'src/overlay/index.html'),
          dock: resolve(root, 'src/dock/index.html'),
        },
      },
    },
  },
});
