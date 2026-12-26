import {cp} from 'node:fs/promises';
import {join} from 'node:path';
import {baseDir, source} from './data.ts';
import {buildArchive, prepare, publish} from './prepare.ts';

const demo = process.argv.includes('--thousand');
const storage = demo ? await (await import('./thousand.ts')).thousandDemo() : source();
const output = join(baseDir, demo ? 'dist-demo' : 'dist');
const archive = join(output, 'archive');

if (process.argv.includes('--data')) {
  await buildArchive(storage, archive);
} else {
  const {build} = await import('vite');
  await publish(output, async next => {
    await build({build: {outDir: next}});
    for (const folder of ['avatars', 'awards']) {
      await cp(join(baseDir, 'assets', folder), join(next, 'assets', folder), {recursive: true});
    }
    await prepare(storage, join(next, 'archive'), archive);
  });
}
