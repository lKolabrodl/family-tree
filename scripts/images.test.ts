import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, join} from 'node:path';
import {test, type TestContext} from 'node:test';
import sharp from 'sharp';
import {digest, imageBuilder} from './images.ts';

/** Готовит разделённые каталоги media для проверки преобразования и повторного использования изображений. */
async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'family-images-'));
  t.after(() => rm(root, {recursive: true, force: true, maxRetries: 3}));
  const output = join(root, 'next');
  const previous = join(root, 'previous');
  await mkdir(output);
  await mkdir(previous);
  const image = imageBuilder(output, previous);
  // Передаём Sharp байты, чтобы его кеш не удерживал открытые файлы при очистке папки в Windows.
  const metadata = async (url: string) => sharp(await readFile(join(output, basename(url)))).metadata();
  return {root, output, previous, image, metadata};
}

test('Альбом и документ используют одну миниатюру и разные пределы разрешения', async t => {
  const {root, output, image, metadata} = await fixture(t);
  const file = join(root, 'scan.png');
  await sharp({create: {width: 4608, height: 576, channels: 3, background: '#387'}}).png().toFile(file);
  const [photo, scan, portrait] = await Promise.all([image(file, 'large'), image(file, 'document'), image(file, 'thumb')]);
  assert.equal(photo.thumbnail, scan.thumbnail);
  assert.equal(portrait.url, photo.thumbnail);
  assert.equal((await readdir(output)).length, 3);
  for (const [url, width, height] of [[photo.thumbnail, 288, 288], [photo.url, 2048, 256], [scan.url, 4096, 512]] as const) {
    const info = await metadata(url);
    assert.deepEqual([info.format, info.width, info.height], ['webp', width, height]);
  }
});

test('При повороте по EXIF сохраняются пропорции маленького снимка без увеличения', async t => {
  const {root, image, metadata} = await fixture(t);
  const file = join(root, 'portrait.jpg');
  await sharp({create: {width: 80, height: 40, channels: 3, background: '#837'}})
    .withMetadata({orientation: 6}).jpeg().toFile(file);
  const result = await image(file, 'large');
  const info = await metadata(result.url);
  assert.deepEqual([info.width, info.height], [40, 80]);
});

test('Одинаковые файлы с разными именами получают одну копию миниатюры из предыдущей сборки', async t => {
  const {root, output, previous, image} = await fixture(t);
  const original = await sharp({create: {width: 40, height: 40, channels: 3, background: '#abc'}}).png().toBuffer();
  // Другой цвет позволяет отличить копирование готового файла от повторного преобразования исходника.
  const cached = await sharp({create: {width: 40, height: 40, channels: 3, background: '#f80'}}).webp().toBuffer();
  const name = digest(original) + '-thumb.webp';
  await writeFile(join(previous, name), cached);
  const files = ['first.png', 'second.png'].map(file => join(root, file));
  await Promise.all(files.map(file => writeFile(file, original)));
  const [first, second] = await Promise.all(files.map(file => image(file, 'thumb')));
  assert.deepEqual(first, second);
  assert.equal(first.url, '/archive/media/' + name);
  assert.deepEqual(await readdir(output), [name]);
  assert.deepEqual(await readFile(join(output, name)), cached);
});
