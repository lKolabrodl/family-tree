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
import {surnameKey, surnameNumbers} from '../src/surnames.ts';
import {lifeDates, treeLabel, years} from '../src/tree.ts';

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

test('Подсказка на дереве показывает количество наград только для награждённых', () => {
  const person = {...b, birthYear: 1925};
  assert.equal(treeLabel(a), 'Ира');
  assert.equal(treeLabel(person), 'Борис 1925');
  assert.equal(treeLabel({...person, awardCount: 1}), 'Борис 1925 · 1 награда');
  assert.equal(treeLabel({...person, awardCount: 4}), 'Борис 1925 · 4 награды');
  assert.equal(treeLabel({...person, awardCount: 11}), 'Борис 1925 · 11 наград');
});

test('Полные даты дают годы для дерева и поиска, можно указать только одну из них', () => {
  const tree = merge({children: [
    {...a, birthDate: '29.02.2000', deathDate: '12.03.2020'},
    {...b, birthYear: 1925, deathDate: '15.07.2005'},
    {...c, birthDate: '01.01.1980'},
    {id: 'd', firstName: 'Иван', deathDate: '17.05.1903'},
  ]});
  assert.equal(years(tree.people.a), '2000 – 2020');
  assert.equal(years(tree.people.b), '1925 – 2005');
  assert.equal(years(tree.people.c), '1980');
  assert.equal(tree.people.d.birthYear, undefined);
  assert.equal(tree.people.d.deathYear, 1903);
  const lib = library(tree);
  assert.equal(lib.search('2000').items[0].id, 'a');
  assert.equal(lib.search('15.07.2005').items[0].id, 'b');
});

test('Возраст в карточке считается на день смерти или на текущую местную дату', () => {
  const person = {...a, birthDate: '12.11.2000'};
  const deceased = merge({children: [{...person, deathDate: '5.12.2020'}]}).people.a;
  assert.equal(lifeDates(deceased), '12.11.2000 – 05.12.2020 (20 лет)');
  assert.equal(lifeDates({...person, deathDate: '11.11.2020'}), '12.11.2000 – 11.11.2020 (19 лет)');
  assert.equal(lifeDates({...person, deathDate: '12.11.2000'}), '12.11.2000 – 12.11.2000 (меньше года)');
  assert.equal(lifeDates(person, new Date(2022, 10, 11)), '12.11.2000 (21 год)');
  assert.equal(lifeDates(person, new Date(2022, 10, 12)), '12.11.2000 (22 года)');
  assert.equal(lifeDates(person, new Date(2012, 0, 1)), '12.11.2000 (11 лет)');
});

test('При неполных датах карточка показывает известные годы и пропускает неизвестный возраст', () => {
  assert.equal(lifeDates({...a, birthYear: 1917, deathYear: 2004}), '1917 – 2004 (87 лет)');
  assert.equal(lifeDates({...a, birthYear: 1996}, new Date(2026, 8, 1)), '1996 (30 лет)');
  assert.equal(lifeDates({...a, birthDate: '22.08.1940', deathYear: 2011}), '22.08.1940 – 2011 (71 год)');
  assert.equal(lifeDates({...a, deathYear: 2004}), '? – 2004');
  assert.equal(lifeDates(a), '');
});

test('Без даты смерти не показываем расчётный возраст от 100 лет, но сохраняем известный возраст на момент смерти', () => {
  const today = new Date(2026, 8, 7);
  assert.equal(lifeDates({...a, birthYear: 1794}, today), '1794');
  assert.equal(lifeDates({...a, birthDate: '07.09.1926'}, today), '07.09.1926');
  assert.equal(lifeDates({...a, birthDate: '08.09.1926'}, today), '08.09.1926 (99 лет)');
  assert.equal(lifeDates({...a, birthYear: 1900, deathYear: 2003}, today), '1900 – 2003 (103 года)');
});

test('Невозможные даты, несовпадение годов и смерть раньше рождения отклоняются', () => {
  for (const extra of [
    {birthDate: '29.02.1900'},
    {birthDate: '31.04.2001'},
    {birthDate: '1.1.01'},
    {deathDate: '10.05.0000'},
    {birthYear: 1990, birthDate: '01.02.1991'},
    {deathYear: 2020, deathDate: '11.11.2021'},
    {birthDate: '10.10.1999', deathYear: 1998},
    {birthDate: '01.09.1944', deathDate: '31.08.1944'},
  ]) {
    assert.throws(() => merge({children: [{...a, ...extra}]}), /0.json/);
  }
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

test('Цвет Орловых доходит до дочери, взявшей фамилию Белова, и не переходит к её детям', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tree-colors-'));
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 3}));
  const families = [
    {
      father: {id: 'oleg', firstName: 'Олег', lastName: 'Белов'},
      mother: {id: 'irina', firstName: 'Ирина', lastName: 'Белова'},
      children: [{id: 'anna', firstName: 'Анна', lastName: 'Белова'}],
    },
    {father: {id: 'ivan', firstName: 'Иван', lastName: 'Орлов'}, children: ['irina']},
    {father: {id: 'lev', firstName: 'Лев', lastName: 'Белов'}, children: ['oleg']},
  ];
  for (const [i, family] of families.entries()) {
    await writeFile(join(dir, i + '.json'), JSON.stringify(family));
  }
  await buildArchive({dir, demo: true}, join(dir, 'archive'));
  const tree = JSON.parse(await readFile(join(dir, 'archive/tree.json'), 'utf8'));
  const lib = library(tree);
  const colors = (id: string, depth: number, small: boolean) => {
    const branch = lib.branch(id, depth);
    const scene = layout(branch, id, branch.depth, small);
    return Object.fromEntries(scene.nodes.map(node => [node.person.id, node.hue]));
  };
  const full = colors('anna', 3, false);
  assert.equal(full.ivan, full.irina);
  assert.notEqual(full.irina, full.anna);
  assert.equal(full.anna, full.oleg);
  assert.equal(full.oleg, full.lev);
  assert.equal(colors('anna', 2, true).irina, full.ivan);
  assert.equal(colors('irina', 2, false).irina, full.ivan);
  assert.equal(tree.people.irina.lastName, 'Белова');
});

test('Явная девичья фамилия важнее предположения по отцу, поиск работает по обеим фамилиям', () => {
  const tree = merge(
    {father: {...b, lastName: 'Белов'}, mother: {...a, lastName: 'Белова', maidenName: 'Волкова'}, children: [c]},
    {father: {id: 'f', firstName: 'Иван', lastName: 'Орлов'}, children: ['a']},
    {children: [{id: 'v', firstName: 'Пётр', lastName: 'Волков'}]},
  );
  const colors = surnameNumbers(tree.people);
  assert.equal(colors.get('a'), colors.get('v'));
  assert.notEqual(colors.get('a'), colors.get('f'));
  assert.notEqual(colors.get('a'), colors.get('b'));
  const lib = library(tree);
  assert.equal(lib.search('Ира Волкова').items[0].id, 'a');
  assert.equal(lib.search('Ира Белова').items[0].id, 'a');
});

test('Мужская и женская формы фамилии получают один цвет', () => {
  assert.equal(surnameKey(' Семёнова '), surnameKey('СЕМЕНОВ'));
  assert.equal(surnameKey('Чернышевская-Соколова'), surnameKey('Чернышевский-Соколов'));
  assert.equal(surnameKey('Толстая'), surnameKey('Толстой'));
  assert.equal(surnameKey('Фомина'), surnameKey('Фомин'));
  assert.notEqual(surnameKey('Фомина'), surnameKey('Фоминова'));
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
