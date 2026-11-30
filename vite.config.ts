import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import mdx from '@mdx-js/rollup';
import remarkGfm from 'remark-gfm';

// Two pages:
// - index.html: the site (homepage, manual, Insights). `npm run build` also renders every site address to
//   its own HTML file (cli/prerender.ts).
// - app.html: the Mod Toolkit and Dynasty, served at /toolkit and /dynasty (vercel.json does the same on
//   the live site).
const APP_PATHS = /^\/(toolkit|dynasty(\/s\/[A-Za-z0-9_-]{12}|\/sample)?)\/?(\?.*)?$/;

/** The dev server's version of vercel.json's rewrites. */
function devRoutes(): Plugin {
  return {
    name: 'dev-routes',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? '/';
        if (APP_PATHS.test(url)) req.url = '/app.html';
        else if (/^\/(manual|insights)(\/[\w-]*)*\/?(\?.*)?$/.test(url)) req.url = '/index.html';
        next();
      });
    },
  };
}

// This build's ID (the commit on Vercel, else the time), in the app and in /version.json: an open app checks the
// file and offers a reload when a newer build is live (src/ui/update.tsx).
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 12) || Date.now().toString(36);
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) }); },
  };
}

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [{ enforce: 'pre', ...mdx({ remarkPlugins: [remarkGfm] }) }, react({ include: /\.(mdx|tsx?)$/ }), devRoutes(), versionFile()],
  build: {
    target: 'es2022',
    rollupOptions: { input: { site: 'index.html', app: 'app.html' } },
  },
});
