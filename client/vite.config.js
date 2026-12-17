import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

import { presence } from './presence.js';

function enableLobby(server) {
  server.middlewares.use('/api/presence', presence());
}

export default defineConfig({
  build: {
    rollupOptions: { input: ['index.html', 'rift.html'] },
    target: 'es2022',
  },
  plugins: [
    react(),
    { name: 'active-lobbies', configureServer: enableLobby, configurePreviewServer: enableLobby },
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
});
