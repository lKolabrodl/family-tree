import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readdir, readFile, rmdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test, type TestContext} from 'node:test';
import {publish} from './prepare.ts';

/** Имитирует уже опубликованный сайт в отдельном временном каталоге. */
async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'family-publish-'));
  t.after(() => rm(root, {recursive: true, force: true, maxRetries: 3}));
  const target = join(root, 'site');
  await mkdir(target);
  await writeFile(join(target, 'old.txt'), 'Прежняя версия');
  return {root, target};
}

test('До завершения сборки доступна старая версия, после публикации остаются только новые файлы', async t => {
  const {root, target} = await fixture(t);
  await publish(target, async next => {
    await writeFile(join(next, 'new.txt'), 'Новая версия');
    assert.deepEqual(await readdir(target), ['old.txt']);
  });
  assert.deepEqual(await readdir(target), ['new.txt']);
  assert.equal(await readFile(join(target, 'new.txt'), 'utf8'), 'Новая версия');
  assert.deepEqual(await readdir(root), ['site']);
});

test('Если установка новой версии сорвалась после переноса старой, прежняя папка возвращается на место', async t => {
  const {root, target} = await fixture(t);
  // Убираем только пустую папку этой сборки. Обработчик завершится успешно, а rename новой версии получит ENOENT.
  await assert.rejects(publish(target, next => rmdir(next)), {code: 'ENOENT'});
  assert.equal(await readFile(join(target, 'old.txt'), 'utf8'), 'Прежняя версия');
  assert.deepEqual(await readdir(root), ['site']);
});
