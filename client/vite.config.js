import { readFile } from 'node:fs/promises';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

import { lobbyFromEnv } from './lobbyServer.js';
import { admin } from './admin.js';

export default defineConfig(({ mode }) => {
  // The admin API reads server-only variables, so load every key, not just VITE_ ones.
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') };
  const api = admin({ env });
  const lobby = lobbyFromEnv(env);
  function enableApi(server) {
    server.middlewares.use('/api/lobby', lobby.handle);
    // Local browser tests only: serves the two devnet test keypairs when TEST_WALLETS=1.
    if (env.TEST_WALLETS === '1')
      server.middlewares.use('/api/test-wallet', async (req, res) => {
        const n = req.url.replace(/\D/g, '');
        if (!['1', '2'].includes(n)) return res.writeHead(404).end();
        res.setHeader('Content-Type', 'application/json');
        res.end(await readFile(`../solana/target/deploy/devtest${n}-keypair.json`, 'utf8'));
      });
    server.middlewares.use('/api/admin/login', api.login);
    server.middlewares.use('/api/admin/logout', api.logout);
    server.middlewares.use('/api/admin/stats', api.stats);
  }
  return {
    // Local browser tests only. False on every real build, so that code is removed.
    define: { __TEST_WALLETS__: JSON.stringify(env.VITE_TEST_WALLETS === 'true') },
    build: {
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
