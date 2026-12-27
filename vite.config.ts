import {join} from 'node:path';
import {defineConfig, normalizePath, type Plugin} from 'vite';
import react from '@vitejs/plugin-react';
import {baseDir, source} from './scripts/data.ts';
import {buildArchive} from './scripts/prepare.ts';

function watchArchive(): Plugin {
  const storage = source();
  const dir = normalizePath(storage.dir) + '/';
  const awardImages = normalizePath(join(baseDir, 'assets', 'awards', 'image')) + '/';
  const output = join(baseDir, '.family-dev');
  const build = () => buildArchive(storage, join(output, 'archive'));
  return {
    name: 'family-data',
    async configureServer(server) {
      await build();
      // Use Vite's file middleware so new content hashes work without re-indexing publicDir.
      server.middlewares.use((request, _, next) => {
        if (request.url?.startsWith('/archive/')) request.url = '/.family-dev' + request.url;
        next();
      });
      let timer: NodeJS.Timeout;
      let queue = Promise.resolve();
      server.watcher.add(storage.dir);
      server.watcher.on('all', (_, path) => {
        const file = normalizePath(path);
        if (!file.startsWith(dir) && !file.startsWith(awardImages)) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          queue = queue
            .then(build)
            .then(() => {
              server.ws.send({type: 'full-reload'});
            })
            .catch(e => {
              console.error(e.message);
              server.ws.send({type: 'error', err: {message: e.message, stack: ''}});
            });
        }, 150);
      });
    },
  };
}

export default defineConfig(({command, isPreview}) => ({
  plugins: [react(), command === 'serve' && !isPreview && watchArchive()],
  publicDir: false,
  appType: 'mpa',
  server: {
    host: '127.0.0.1',
    watch: {ignored: ['**/.family-dev/**', '**/.family-build-*/**']},
    fs: {allow: ['index.html', 'src', 'assets/avatars', 'assets/awards', 'assets/icons', 'assets/map', 'node_modules', '.family-dev/archive']},
  },
  preview: {host: '127.0.0.1'},
}));
