import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

import { presence } from './presence.js';
import { admin } from './admin.js';

export default defineConfig(({ mode }) => {
  // The admin API reads server-only variables, so load every key, not just VITE_ ones.
  const api = admin({ env: { ...process.env, ...loadEnv(mode, process.cwd(), '') } });
  function enableApi(server) {
    server.middlewares.use('/api/presence', presence());
    server.middlewares.use('/api/admin/login', api.login);
    server.middlewares.use('/api/admin/logout', api.logout);
    server.middlewares.use('/api/admin/stats', api.stats);
  }
  return {
    build: {
      rollupOptions: { input: ['index.html', 'rift.html'] },
      target: 'es2022',
    },
    plugins: [
      react(),
      { name: 'local-api', configureServer: enableApi, configurePreviewServer: enableApi },
      {
        name: 'browser-node-env',
        // Resolve environment reads left by Vite 3 after esbuild minifies the SDK.
        generateBundle(_, bundle) {
          for (const item of Object.values(bundle)) {
            if (item.type === 'chunk') {
              item.code = item.code.replaceAll('process.env.NODE_ENV', '"production"');
            }
          }
        },
      },
    ],
  };
});
