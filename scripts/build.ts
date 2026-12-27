/**
 * Собирает локальный сайт в dist. С параметром --data обновляет только dist/archive,
 * сохраняя собранный интерфейс. Обе команды сначала готовят результат во временной папке.
 *
 * @module build
 */
import {cp} from 'node:fs/promises';
import {join} from 'node:path';
import {baseDir, source} from './data.ts';
import {buildArchive, prepare, publish} from './prepare.ts';

const storage = source();
const output = join(baseDir, 'dist');
const archive = join(output, 'archive');

if (process.argv.includes('--data')) {
  await buildArchive(storage, archive);
} else {
  const {build} = await import('vite');
  await publish(output, async next => {
    await build({build: {outDir: next}});
    await cp(join(baseDir, 'node_modules', 'leaflet', 'LICENSE'), join(next, 'assets', 'leaflet-license.txt'));
    // Пути к портретам и наградам формируются из данных. Vite не видит их среди статических импортов.
    for (const folder of ['avatars', 'awards']) {
      await cp(join(baseDir, 'assets', folder), join(next, 'assets', folder), {recursive: true});
    }
    // До замены dist старый архив доступен для повторного использования обработанных снимков.
    await prepare(storage, join(next, 'archive'), archive);
  });
}
