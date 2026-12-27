import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test, type TestContext} from 'node:test';
import {promisify} from 'node:util';
import {baseDir} from './data.ts';

const execute = promisify(execFile);

/** Запускает CLI в отдельном процессе с собственным DATA_DIR, сохраняя настройки и архив пользователя. */
async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'family-cli-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  const save = (file: string, value: unknown) => writeFile(join(dir, file), JSON.stringify(value));
  const run = (command: string) => execute(process.execPath, [join(baseDir, 'scripts', 'cli.ts'), command], {
    cwd: dir, env: {...process.env, DATA_DIR: dir}, encoding: 'utf8',
  });
  return {dir, save, run};
}

test('ids печатает новые ID при устаревших ссылках, а check сообщает о пропущенной анкете', async t => {
  const {dir, save, run} = await fixture(t);
  await mkdir(join(dir, 'home'));
  await save('tree.json', {rootId: 'old', families: ['home/family.json']});
  await save('home/family.json', {id: 'home', father: 'missing', children: ['anna.json']});
  await save('home/anna.json', {firstName: 'Анна', lastName: 'Белова'});

  const {stdout} = await run('ids');
  assert.equal(stdout.trim(), 'home/anna.json  home-anna-belova');
  await assert.rejects(run('check'), {code: 1, stderr: /нет анкеты для missing/});
});

test('check перечисляет все недостающие материалы и один раз сообщает о повторяющемся снимке', async t => {
  const {save, run} = await fixture(t);
  await save('family.json', {children: [{
    id: 'a', firstName: 'Анна', avatar: 'portrait.jpg', photos: ['portrait.jpg'], descriptionFile: 'story.md',
    documents: ['book.png', 'scan.png'],
    awards: [{name: 'Медаль', icon: 'icon.svg', image: 'medal.jpg', document: 'scan.png'}],
  }]});
  await assert.rejects(run('check'), error => {
    assert.ok(error instanceof Error && 'stderr' in error);
    const stderr = String(error.stderr);
    for (const file of ['portrait.jpg', 'story.md', 'icon.svg', 'medal.jpg', 'scan.png', 'book.png']) {
      assert.equal(stderr.split(file).length - 1, 1, stderr);
    }
    return true;
  });
});

test('init отказывается создавать локальные анкеты при заданном DATA_DIR', async t => {
  const {dir, run} = await fixture(t);
  await assert.rejects(run('init'), {code: 1, stderr: /DATA_DIR/});
  assert.deepEqual(await readdir(dir), []);
});
