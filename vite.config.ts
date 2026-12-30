import { mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

function lightBake(): Plugin {
  return {
    name: 'light-bake',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__bakeLight/', (req, res) => {
        const room = (req.url ?? '').replace(/^\//, '');
        if (req.method !== 'POST' || !/^(hall|cinema|street|beyond|window|parlour)$/.test(room)) { res.statusCode = 400; res.end(); return; }
        const parts: Buffer[] = [];
        req.on('data', (b: Buffer) => parts.push(b));
        req.on('end', () => {
          mkdirSync('public/lightmaps', { recursive: true });
          writeFileSync(`public/lightmaps/${room}.${room === 'window' || room === 'parlour' ? 'webp' : 'bin'}`, Buffer.concat(parts));
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [lightBake()],
  server: { hmr: false },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { output: { advancedChunks: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } },
  },
  test: { environment: 'node', testTimeout: 30_000, include: ['tests/**/*.test.ts'] },
});
