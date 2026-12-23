import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildArchive} from '../scripts/prepare.ts';
import {album, baseDir, mergeFamilies, readTree} from '../scripts/data.ts';
import {jsonSchema} from '../scripts/schema.ts';
import {generations, layout} from '../src/layout.ts';
import {library} from '../src/library.ts';

const a = {id: 'a', firstName: 'Ира'};
const b = {id: 'b', firstName: 'Борис'};
const c = {id: 'c', firstName: 'Вера'};
const merge = (...items: unknown[]) => mergeFamilies(items.map((value, i) => ({file: i + '.json', value})));

test('Порядок файлов не влияет на ссылки. Отчество, фото и обе даты необязательны', () => {
  const f1 = {mother: a, children: ['c'], rootId: 'c'};
  const f2 = {father: b, children: ['a', c]};
  const tree = merge(f1, f2);
  assert.deepEqual(tree.people.c, {...c, father: 'b', mother: 'a', children: [], partners: []});
  assert.equal(tree.rootId, 'c');
  assert.deepEqual(tree, merge(f2, f1));
});

test('Половина семьи может быть пока неизвестна', () => {
  const tree = merge({children: [a]});
  assert.equal(tree.rootId, 'a');
  assert.equal(generations(tree, 'a'), 1);
  assert.equal(layout(tree, 'a', 1, true).nodes.length, 1);
});

test('Родитель может встретиться в нескольких семьях', () => {
  const tree = merge(
    {father: b, mother: a, children: [c]},
    {father: 'b', mother: {id: 'd', firstName: 'Ева'}, children: [{id: 'e', firstName: 'Лев'}]},
  );
  assert.deepEqual(tree.people.b.children, ['c', 'e']);
  assert.deepEqual(tree.people.b.partners, ['a', 'd']);
  assert.equal(tree.people.c.mother, 'a');
});

test('Один предок по двум ветвям занимает два места, анкета остаётся одна', () => {
  const tree = merge({father: b, mother: a, children: [c]}, {father: {id: 'z', firstName: 'Иван'}, children: ['a', 'b']});
  const nodes = layout(tree, 'c', 3, false).nodes;
  const repeated = nodes.filter(node => node.person.id === 'z');
  assert.equal(repeated.length, 2);
  assert.notEqual(repeated[0].key, repeated[1].key);
  assert.notEqual(repeated[0].x, repeated[1].x);
  assert.equal(repeated[0].person, repeated[1].person);
  assert.equal(typeof repeated[0].hue, 'number');
  assert.equal(repeated[0].hue, repeated[1].hue);
  assert.notEqual(repeated[0].hue, nodes.find(n => n.person.id === 'a')?.hue);
});

test('У каждой пары свой оттенок, который сохраняется при смене глубины и переходе к родителю', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tree-colors-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  const person = (id: number) => ({id: 'p' + id, firstName: 'Имя' + id});
  for (let i = 1; i <= 7; i++) {
    const family = {father: person(i * 2), mother: person(i * 2 + 1), children: [i === 1 ? person(i) : 'p' + i]};
    await writeFile(join(dir, i + '.json'), JSON.stringify(family));
  }
  await buildArchive({dir, demo: true}, join(dir, 'archive'));
  const tree = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const lib = library(tree);
  function colors(id: string, depth: number, small: boolean) {
    const branch = lib.branch(id, depth);
    const scene = layout(branch, id, branch.depth, small);
    const result = new Map<string, number>();
    for (const {a, b, child} of scene.links) {
      assert.ok(a.hue !== undefined && a.hue >= 0 && a.hue < 360);
      assert.equal(a.hue, b?.hue);
      if (child.branch === 'root') assert.equal(child.hue, a.hue);
      result.set(child.person.id, a.hue);
    }
    return result;
  }
  const full = colors(tree.rootId, 4, false);
  assert.equal(new Set(full.values()).size, 7);
  for (const branch of [colors(tree.rootId, 3, true), colors('p2', 3, false)]) {
    assert.equal(branch.size, 3);
    for (const [id, hue] of branch) {
      assert.equal(hue, full.get(id));
    }
  }
});

test('Проверка на дубликаты в одном и разных файлах', () => {
  assert.throws(() => merge({father: b, children: ['b']}), /дважды/);
  assert.throws(() => merge({father: b}, {children: [b]}), /уже есть/);
  assert.throws(() => merge({father: b, children: [a]}, {father: c, children: ['a']}), /другой родитель/);
});

test('Отсутствующие анкеты, конфликт rootId, циклы и пустые файлы', () => {
  assert.throws(() => merge({mother: 'gone', children: [a]}), /нет анкеты/);
  assert.throws(() => merge({mother: a, rootId: 'no'}), /rootId/);
  assert.throws(() => merge({mother: a, rootId: 'a'}, {father: b, rootId: 'b'}), /rootId/);
  assert.throws(() => merge({mother: a, children: [b]}, {father: 'b', children: ['a']}), /Цикл/);
  assert.throws(() => merge({}), /не указаны/);
  assert.throws(() => merge(), /Нет семей/);
});

test('Неверные имена полей и годы с указанием файла', () => {
  for (const extra of [
    {surname: 'X'},
    {birthYear: '1980'},
    {firstName: '  '},
    {birthYear: 2010, deathYear: 2001},
    {birthYear: -100},
    {id: '../a'},
  ]) {
    assert.throws(() => merge({father: {...b, ...extra}}), /0.json/);
  }
});

test('Портреты берутся только из локальной папки photos', () => {
  for (const photo of ['https://example.org/a.jpg', '../a.jpg', 'a.svg', 'C:\\a.jpg', 'a.png.exe']) {
    assert.throws(() => merge({mother: {...a, photo}}));
  }
  assert.equal(merge({mother: {...a, photo: 'Ирина 1987.JPG'}}).people.a.photo, 'Ирина 1987.JPG');
});

test('JSON Schema редактора соответствует текущему формату', async () => {
  const saved = JSON.parse(await readFile(join(baseDir, 'schemas', 'family.schema.json'), 'utf8'));
  assert.deepEqual(saved, jsonSchema());
});

test('Файлы историй и дополнительных фотографий ограничены локальными именами', async () => {
  for (const descriptionFile of ['../memo.md', 'a/b.md', 'text.txt', 'https://example.org/a.md']) {
    assert.throws(() => merge({mother: {...a, descriptionFile}}));
  }
  for (const photo of ['../photo.jpg', {file: '../x.jpg'}, 'a.svg', {file: 'a.png', caption: ''}]) {
    assert.throws(() => merge({mother: {...a, photos: [photo]}}));
  }
  const p = merge({mother: {...a, photos: ['первое.jpg', 'семья.webp']}}).people.a;
  assert.equal(p.avatar, undefined);
  assert.deepEqual(
    album(p).map(item => item.file),
    ['первое.jpg', 'семья.webp'],
  );
});

test('Для 10 000 человек видны до 10 поколений и до 30 результатов на странице поиска', () => {
  const person = (i: number) => ({id: 'p' + i, firstName: 'Пётр', lastName: 'Тестов' + i});
  const families = Array.from({length: 5000}, (_, index) => {
    const n = index + 1;
    return {
      father: person(2 * n),
      mother: n < 5000 ? person(2 * n + 1) : undefined,
      children: [n === 1 ? person(1) : 'p' + n],
    };
  });
  const tree = merge(...families);
  assert.equal(Object.keys(tree.people).length, 10000);
  const lib = library(tree);
  const first = lib.branch('p1', 3);
  assert.equal(Object.keys(first.people).length, 7);
  assert.equal(first.maxDepth, 10);
  assert.equal(Object.keys(lib.branch('p1', 6).people).length, 63);
  assert.equal(Object.keys(lib.branch('p1', 999).people).length, 1023);
  assert.equal(lib.branch('p10000', 6).depth, 1);
  assert.equal(lib.search('петр Тестов10000').items[0].id, 'p10000');
  assert.equal(lib.search('').items.length, 30);
  assert.equal(lib.search('').more, true);
  assert.equal(lib.search('', 10000).more, false);
  assert.equal(lib.search('', 60).items.length, 60);
});

test('В дереве по манифесту учитываются только перечисленные семьи', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tree-empty-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  await writeFile(join(dir, 'tree.json'), JSON.stringify({families: ['missing/family.json']}));
  await writeFile(join(dir, 'other.json'), JSON.stringify({children: [a]}));
  await assert.rejects(readTree({dir, demo: false}), /missing/);
});
