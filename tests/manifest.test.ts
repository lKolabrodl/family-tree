import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {baseDir, readTree, mediaPath} from '../scripts/data.ts';
import {generatedId} from '../scripts/manifest.ts';
import {library} from '../src/library.ts';
import {buildArchive} from '../scripts/prepare.ts';
import {schemas} from '../scripts/schema.ts';
import {thousandDemo} from '../scripts/thousand.ts';

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'pedigree-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  for (const folder of ['first', 'second']) {
    await mkdir(join(dir, folder, 'stories'), {recursive: true});
    await mkdir(join(dir, folder, 'photos'));
  }
  const save = (path: string, value: unknown) => writeFile(join(dir, path), JSON.stringify(value));
  const tree = () => readTree({dir, demo: false});
  await save('tree.json', {families: ['second/family.json', 'first/family.json'], rootId: 'belov-anna-belova'});
  await save('first/family.json', {id: 'belov', father: 'oleg.json', children: [{firstName: 'Анна', lastName: 'Белова'}]});
  await save('first/oleg.json', {firstName: 'Олег', lastName: 'Белов', descriptionFile: 'story.md', avatar: 'avatar.jpg'});
  await save('second/family.json', {
    id: 'older',
    father: {firstName: 'Лев', descriptionFile: 'story.md'},
    children: ['belov-oleg-belov'],
  });
  return {dir, save, tree};
}

test('Семьи читаются по списку в tree.json. Ссылки работают в любом порядке, файлы лежат в папке владельца', async t => {
  const {dir, save, tree} = await fixture(t);
  await save('ignored.json', {broken: true});
  await writeFile(join(dir, 'first/stories/story.md'), 'Олег');
  await writeFile(join(dir, 'second/stories/story.md'), 'Лев');
  await writeFile(join(dir, 'second/photos/avatar.jpg'), 'unrelated');
  const archive = await tree();
  assert.equal(archive.rootId, 'belov-anna-belova');
  assert.equal(Object.keys(archive.people).length, 3);
  assert.equal(archive.people[archive.rootId].father, 'belov-oleg-belov');
  assert.equal(archive.people['belov-oleg-belov'].father, 'older-lev');
  await assert.rejects(mediaPath(dir, 'photos', 'avatar.jpg', archive.people['belov-oleg-belov'].folder));
  await assert.rejects(buildArchive({dir, demo: false}, join(dir, 'archive')), /belov-oleg-belov/);
  await save('first/oleg.json', {firstName: 'Олег', lastName: 'Белов', descriptionFile: 'story.md'});
  await buildArchive({dir, demo: false}, join(dir, 'archive'));
  const {people} = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const story = async (id: string) => JSON.parse(await readFile(join(dir, people[id].detail), 'utf8')).story;
  assert.equal(await story('belov-oleg-belov'), 'Олег');
  assert.equal(await story('older-lev'), 'Лев');
});

test('Контакты создателя необязательны, проверяются и попадают в опубликованное дерево', async t => {
  const {dir, save, tree} = await fixture(t);
  assert.equal((await tree()).contact, undefined);
  await save('tree.json', {families: ['first/family.json']});
  await save('first/oleg.json', {firstName: 'Олег', lastName: 'Белов'});
  const contact = {name: 'Анна Белова', telegram: 'example_user', email: 'anna@example.org'};
  await save('site-contact.json', contact);
  await buildArchive({dir, demo: false}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  assert.deepEqual(library(data).contact, contact);
  await save('site-contact.json', {...contact, telegram: 'https://example.org'});
  await assert.rejects(tree(), /site-contact\.json/);
  await save('site-contact.json', {...contact, email: 'нет почты'});
  await assert.rejects(tree(), /site-contact\.json/);
});

test('У семьи уникальный ID. Повтор пути и исчезнувшие ссылки считаются ошибкой', async t => {
  const {tree, save} = await fixture(t);
  await save('second/family.json', {id: 'belov', children: ['belov-oleg-belov']});
  await assert.rejects(tree(), /ID семьи belov/);
  await save('second/family.json', {id: 'older', children: ['missing']});
  await assert.rejects(tree(), /нет анкеты для missing/);
  await save('tree.json', {families: ['first/family.json', 'first/family.json']});
  await assert.rejects(tree(), /дважды/);
  await save('tree.json', {families: ['../first/family.json']});
  await assert.rejects(tree(), /tree.json/);
  await save('tree.json', {families: ['first/family.json']});
  await save('first/family.json', {id: 'abc', father: '../oleg.json'});
  await assert.rejects(tree(), /family.json/);
});

test('Одинаковые имена требуют суффикса. Переименование файла не меняет ID', async t => {
  const {tree, save} = await fixture(t);
  const anna = {firstName: 'Анна', lastName: 'Белова'};
  await save('first/family.json', {id: 'belov', father: 'other.json', children: [anna, anna]});
  await save('first/other.json', {firstName: 'Олег', lastName: 'Белов'});
  await assert.rejects(tree(), /suffix/);
  await save('first/family.json', {id: 'belov', father: 'other.json', children: [anna, {...anna, suffix: '1990'}]});
  const archive = await tree();
  assert.deepEqual(archive.people['belov-oleg-belov'].children, ['belov-anna-belova', 'belov-anna-belova-1990']);
  assert.equal(generatedId('a', {firstName: 'Анна-Мария', lastName: 'Соловьёва'}), 'a-anna-mariya-solovyova');
});

test('Схемы JSON для всех точек входа совпадают с кодом', async () => {
  for (const [file, schema] of Object.entries(schemas())) {
    assert.deepEqual(JSON.parse(await readFile(join(baseDir, 'schemas', file), 'utf8')), schema);
  }
});

test('Словарь фамилий из tree.json доходит до обеих форм поиска и не изменяет ID и анкеты', async t => {
  const {dir, save, tree} = await fixture(t);
  const surnames = [{name: 'Беловы', aliases: ['Белов', 'Белова', 'Беловых']}];
  const manifest = {families: ['first/family.json'], rootId: 'belov-anna-belova', surnames};
  await save('tree.json', manifest);
  await save('first/oleg.json', {firstName: 'Олег', lastName: 'Белов'});
  await buildArchive({dir, demo: false}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  assert.deepEqual(data.surnames, surnames);
  assert.equal(data.rootId, manifest.rootId);
  assert.equal(data.people[data.rootId].lastName, 'Белова');
  const lib = library(data);
  assert.deepEqual(lib.families().map(g => g.name), ['Беловы']);
  for (const query of ['Белов', 'БЕЛОВА', 'беловы', 'Беловых']) {
    assert.equal(lib.search(query).items.length, 2);
  }
  assert.equal(lib.search('Анна Беловых').items[0].id, data.rootId);
  await save('tree.json', {...manifest, surnames: [...surnames, {name: 'Другая', aliases: ['Белова']}]});
  await assert.rejects(tree(), /двух группах/);
  await save('tree.json', {...manifest, surnames: [{name: 'Беловы', aliases: ['  ']}]});
  await assert.rejects(tree(), /tree.json/);
});

test('Начальный фильтр выбирает две отмеченные семьи и оставляет остальные доступными', async t => {
  const {dir, save} = await fixture(t);
  await save('tree.json', {families: ['first/family.json'], surnames: [
    {name: 'Беловы', aliases: ['Белов'], selectedByDefault: true},
    {name: 'Орловы', aliases: ['Орлов'], selectedByDefault: true},
    {name: 'Соколовы', aliases: ['Соколов']},
  ]});
  await save('first/family.json', {id: 'home', children: [
    {firstName: 'Иван', lastName: 'Соколов'},
    {firstName: 'Ирина', lastName: 'Орлова'},
    {firstName: 'Илья', lastName: 'Белов'},
  ]});
  await buildArchive({dir, demo: false}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const lib = library(data);
  assert.deepEqual(lib.families().filter(g => lib.defaultSurnames.has(g.index)).map(g => g.name), ['Беловы', 'Орловы']);
  assert.equal(lib.allSurnames.size, 3);
  assert.equal(library({...data, surnames: []}).defaultSurnames.size, 0);
});

test('Большой пример содержит 500 папок и 1000 связанных анкет в 10 поколениях', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'big-family-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  const storage = await thousandDemo(join(dir, 'sample'), false);
  const tree = await readTree(storage);
  await buildArchive(storage, join(dir, 'archive'));
  const snapshot = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const lib = library(snapshot);
  assert.equal(new Set(Object.values(tree.people).map(p => p.folder)).size, 500);
  assert.equal(Object.keys(tree.people).length, 1000);
  assert.equal(Object.keys(lib.branch(tree.rootId, 3).people).length, 7);
  const full = lib.branch(tree.rootId, 10);
  assert.equal(full.depth, 10);
  assert.ok(Object.values(full.people).every(p => Number.isInteger(p.surnameIndex)));
  const anna = full.people[tree.rootId];
  const oleg = full.people[anna.father!];
  assert.equal(anna.surnameIndex, oleg.surnameIndex);
  assert.equal(oleg.surnameIndex, full.people[oleg.father!].surnameIndex);
  assert.notEqual(anna.surnameIndex, full.people[anna.mother!].surnameIndex);
  assert.equal(Object.keys(full.people).length, 1000);
  assert.equal(full.people['belov-oleg-belov'].father, 'family-002-lev-belov');
});
