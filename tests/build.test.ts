import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import {buildArchive} from '../scripts/prepare.ts';
import {library} from '../src/library.ts';

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'family-tree-'));
  const dir = join(root, 'source'),
    output = join(root, 'dist');
  await mkdir(dir);
  const build = () => buildArchive({dir, demo: false}, join(output, 'archive'));
  t.after(() => rm(root, {recursive: true, force: true, maxRetries: 3}));
  const get = (path: string) => readFile(join(output, path));
  const tree = async () => JSON.parse((await get('/archive/tree.json')).toString());
  return {dir, build, get, tree};
}

test('Дерево и фото работают без исходников', async t => {
  const {dir, build, get, tree} = await fixture(t);
  await mkdir(join(dir, 'photos'));
  const bytes = await sharp({create: {width: 512, height: 512, channels: 3, background: '#69c'}})
    .webp()
    .toBuffer();
  await writeFile(join(dir, 'photos', 'test.webp'), bytes);
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'me', firstName: 'Анна', photo: 'test.webp'}]}));
  await build();
  await rm(dir, {recursive: true});
  const obj = await tree();
  assert.equal(obj.demo, false);
  assert.equal(obj.people.me.firstName, 'Анна');
  assert.equal(obj.people.me.detail, undefined);
  const photo = await get(obj.people.me.avatar);
  const thumb = await sharp(photo).metadata();
  assert.equal(thumb.width, 288);
  assert.equal(thumb.height, 288);
  assert.equal(thumb.exif, undefined);
  assert.equal(thumb.format, 'webp');
  await assert.rejects(get('/home.json'), {code: 'ENOENT'});
});

test('Изменения видны после пересборки. Ошибка исходных данных сохраняет прежний результат', async t => {
  const {dir, build, tree} = await fixture(t);
  const put = (name: string) =>
    writeFile(
      join(dir, 'home.json'),
      JSON.stringify({
        mother: {id: 'm', firstName: name},
        father: {id: 'f', firstName: 'Павел'},
        children: [
          {id: 'a', firstName: 'Анна', gender: 'female', birthDate: '08.02.1922', deathDate: '11.12.1998'},
          {id: 'b', firstName: 'Лев'},
        ],
      }),
    );
  await put('Вера');
  await build();
  await put('Нина');
  const lib = library(await tree());
  assert.equal(lib.profile('a').person.gender, 'female');
  assert.equal(lib.profile('a').person.birthDate, '08.02.1922');
  assert.equal(lib.profile('a').person.deathDate, '11.12.1998');
  assert.equal(lib.profile('f').person.gender, 'male');
  assert.equal(lib.search('Вера').items.length, 1);
  assert.equal(lib.branch('m', 3).people.m.firstName, 'Вера');
  assert.equal(lib.branch('constructor', 3).focusId, 'a');
  assert.deepEqual(
    lib.profile('a').siblings.map(p => p.id),
    ['b'],
  );
  assert.deepEqual(
    lib.profile('m').partners.map(p => p.id),
    ['f'],
  );
  assert.deepEqual(
    lib.profile('f').children.map(p => p.id),
    ['a', 'b'],
  );
  await build();
  assert.equal((await tree()).people.m.firstName, 'Нина');
  await writeFile(join(dir, 'home.json'), '{"mother":"missing"}');
  await assert.rejects(build(), /нет анкеты/);
  assert.equal((await tree()).people.m.firstName, 'Нина');
});

test('Сборка отделяет истории и альбомы, удаляет старые файлы и не выдаёт оригиналы', async t => {
  const {dir, build, get, tree} = await fixture(t);
  await mkdir(join(dir, 'stories'));
  await mkdir(join(dir, 'photos'));
  const story = join(dir, 'stories', 'Про Анну.md');
  const photo = await sharp({create: {width: 512, height: 512, channels: 3, background: '#69c'}})
    .webp()
    .toBuffer();
  await writeFile(join(dir, 'photos', 'Анна.webp'), photo);
  await writeFile(
    join(dir, 'home.json'),
    JSON.stringify({
      children: [
        {
          id: 'a',
          firstName: 'Анна',
          description: 'Вступление',
          descriptionFile: 'Про Анну.md',
          avatar: 'Анна.webp',
          photos: [{file: 'Анна.webp', caption: 'На даче'}],
        },
      ],
    }),
  );
  await assert.rejects(build(), /a:/);
  await writeFile(story, '# Лето\n\n![Анна](Анна.webp)');
  await build();
  const data = await tree();
  assert.doesNotMatch(JSON.stringify(data), /Вступление|На даче|Про Анну|Анна.webp/);
  const {avatar, detail} = data.people.a;
  const result = JSON.parse((await get(detail)).toString());
  assert.equal(result.story, 'Вступление\n\n# Лето\n\n![Анна](Анна.webp)');
  assert.equal(result.photos[0].caption, 'На даче');
  assert.equal(result.photos[0].thumbnail, avatar);
  const big = await get(result.photos[0].url);
  assert.equal((await sharp(big).metadata()).width, 512);
  await writeFile(story, 'Новая версия');
  await build();
  assert.equal((await tree()).people.a.avatar, avatar);
  await assert.rejects(get(detail), {code: 'ENOENT'});
  const updated = JSON.parse((await get((await tree()).people.a.detail)).toString());
  assert.match(updated.story, /Новая версия/);
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'a', firstName: 'Анна'}]}));
  await build();
  await assert.rejects(get(avatar), {code: 'ENOENT'});
  await assert.rejects(get(result.photos[0].url), {code: 'ENOENT'});
});
