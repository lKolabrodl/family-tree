import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {baseDir, readTree, mediaPath} from './data.ts';
import {batches, generatedId, readJson} from './manifest.ts';
import {Library} from '../src/utils/library.ts';
import {buildArchive} from './prepare.ts';
import {schemas} from './schema.ts';

/** Создаёт две семьи с общей анкетой и обратным порядком файлов в манифесте. */
async function fixture(t: TestContext) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'pedigree-')));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  for (const folder of ['first', 'second']) {
    await mkdir(join(dir, folder, 'stories'), {recursive: true});
    await mkdir(join(dir, folder, 'photos'));
  }
  const save = (path: string, value: unknown) => writeFile(join(dir, path), JSON.stringify(value));
  const tree = () => readTree({dir});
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

test('В архив попадают только места из анкет, включая место рождения и годы проживания', async t => {
  const {dir, save, tree} = await fixture(t);
  const spb = {name: 'Санкт-Петербург', lat: 59.94, lon: 30.31};
  const pushkin = {name: 'Пушкин', lat: 59.72, lon: 30.42};
  const person = {firstName: 'Олег', lastName: 'Белов', birthYear: 1970, birthPlace: 'spb'};
  const residences = [{city: 'pushkin', from: 1989, to: 2001}];
  await save('first/oleg.json', {...person, residences});
  await assert.rejects(tree(), /placesFile/);
  await save('tree.json', {families: ['first/family.json'], placesFile: 'places.json'});
  await save('places.json', {places: {spb, pushkin, unused: {name: 'Москва', lat: 55.75, lon: 37.61}}});
  await buildArchive({dir}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  assert.deepEqual(data.places, {spb, pushkin});
  assert.equal(data.people['belov-oleg-belov'].birthPlace, 'spb');
  assert.deepEqual(data.people['belov-oleg-belov'].residences, residences);

  for (const [from, to] of [[1990, 1989], [1960, 1989]]) {
    await save('first/oleg.json', {...person, residences: [{city: 'pushkin', from, to}]});
    await assert.rejects(tree(), /годы проживания в pushkin/);
  }
  await save('places.json', {places: {spb}});
  await assert.rejects(tree(), /неизвестное место pushkin/);
  await save('places.json', {places: {spb, pushkin: {...pushkin, lat: 95}}});
  await assert.rejects(tree(), /places.json:.*lat/s);
});

test('Чтение JSON принимает BOM и различает ошибки открытия и синтаксиса', async t => {
  const {dir} = await fixture(t);
  await writeFile(join(dir, 'bom.json'), '\uFEFF{"name":"Ирина"}');
  await writeFile(join(dir, 'broken.json'), '{');
  assert.deepEqual(await readJson(dir, 'bom.json'), {name: 'Ирина'});
  await assert.rejects(readJson(dir, 'broken.json'), /broken\.json: проверь синтаксис JSON/);
  await assert.rejects(readJson(dir, 'missing.json'), /missing\.json: не удалось открыть/);
});

test('Пакетное чтение сохраняет порядок и запускает до 32 операций одновременно', async () => {
  const items = Array.from({length: 67}, (_, i) => i);
  let active = 0;
  let peak = 0;
  const result = await batches(items, async item => {
    peak = Math.max(peak, ++active);
    // Чётные элементы завершаются после нечётных. Порядок выдачи должен остаться исходным.
    if (item % 2 === 0) await new Promise<void>(resolve => setImmediate(resolve));
    else await Promise.resolve();
    active--;
    return item;
  });
  assert.deepEqual(result, items);
  assert.equal(peak, 32);
});

test('После ошибки чтения следующая группа файлов не запускается', async () => {
  const items = Array.from({length: 33}, (_, i) => i);
  const started: number[] = [];
  const result = batches(items, async item => {
    started.push(item);
    if (item === 7) throw new Error('Ошибка чтения');
    return item;
  });
  await assert.rejects(result, /Ошибка чтения/);
  assert.deepEqual(started, items.slice(0, 32));
});

test('Одинаковые буквы в разных представлениях Unicode дают один ID', () => {
  const id = (firstName: string) => generatedId('test', {firstName});
  assert.equal(id('Семён'), id('Семе\u0308н'));
  assert.equal(id('Анна  -  Мария'), 'test-anna-mariya');
  assert.throws(() => id('---'), /буквы или цифры/);
});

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
  await assert.rejects(buildArchive({dir}, join(dir, 'archive')), /belov-oleg-belov/);
  await save('first/oleg.json', {firstName: 'Олег', lastName: 'Белов', descriptionFile: 'story.md'});
  await buildArchive({dir}, join(dir, 'archive'));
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
  await buildArchive({dir}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  assert.deepEqual(new Library(data).contact, contact);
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
  await buildArchive({dir}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  assert.deepEqual(data.surnames, surnames);
  assert.equal(data.rootId, manifest.rootId);
  assert.equal(data.people[data.rootId].lastName, 'Белова');
  const lib = new Library(data);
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
  await buildArchive({dir}, join(dir, 'archive'));
  const data = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const lib = new Library(data);
  assert.deepEqual(lib.families().filter(g => lib.defaultSurnames.has(g.index)).map(g => g.name), ['Беловы', 'Орловы']);
  assert.equal(lib.allSurnames.size, 3);
  assert.equal(new Library({...data, surnames: []}).defaultSurnames.size, 0);
});
