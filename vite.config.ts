import { existsSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import type { Connect, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

/**
 * Mirrors Cloudflare Pages pretty-URL directory resolution in `vite dev` and `vite preview`
 * so clean subpath links without a trailing slash (e.g. `/gardenleave/schedule`) resolve
 * to `<subpath>/index.html` while preserving query strings.
 */
function cleanDirectoryIndexPlugin(): Plugin {
  const createMiddleware = (baseDir: string): Connect.NextHandleFunction => {
    return (req, res, next) => {
      if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
        return next();
      }
      const [rawPath, query] = req.url.split('?');
      if (rawPath === '/gardenleave/schedule' || rawPath === '/gardenleave/schedule/') {
        res.statusCode = 301;
        res.setHeader('Location', `/gardenleave/${query ? `?${query}` : ''}`);
        res.end();
        return;
      }
      if (!rawPath || rawPath.endsWith('/') || rawPath.includes('.')) {
        return next();
      }
      const candidate = resolve(baseDir, `.${rawPath}/index.html`);
      if (existsSync(candidate)) {
        req.url = `${rawPath}/index.html${query ? `?${query}` : ''}`;
      }
      next();
    };
  };

  return {
    name: 'clean-directory-index',
    configureServer(server) {
      server.middlewares.use(createMiddleware(rootDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware(resolve(rootDir, 'dist')));
    },
  };
}

/**
 * Multi-page build: each HTML entry maps to a URL subpath on Cloudflare Pages.
 *   index.html                      -> /
 *   home/index.html                 -> /home/
 *   work/index.html                 -> /work/
 *   gardenleave/index.html          -> /gardenleave/
 *   gardenleave/tierlist/index.html -> /gardenleave/tierlist/
 *   tiers/index.html                -> /tiers/
 */
export default defineConfig({
  appType: 'mpa',
  base: '/',
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8788',
        changeOrigin: false,
      },
    },
  },
  plugins: [cleanDirectoryIndexPlugin(), react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rolldownOptions: {
      input: {
        landing: resolve(rootDir, 'index.html'),
        home: resolve(rootDir, 'home/index.html'),
        work: resolve(rootDir, 'work/index.html'),
        gardenleave: resolve(rootDir, 'gardenleave/index.html'),
        gardenleaveTierlist: resolve(rootDir, 'gardenleave/tierlist/index.html'),
        tiers: resolve(rootDir, 'tiers/index.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'icons',
              test: /node_modules\/lucide-react/,
            },
          ],
        },
      },
    },
  },
});
