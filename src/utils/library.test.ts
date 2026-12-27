import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {ITree} from './tree.ts';
import {Library} from './library.ts';

const tree: ITree = {
  rootId: 'anna',
  surnames: [{name: 'Белов', aliases: ['Белый'], selectedByDefault: true}],
  people: {
    anna: {id: 'anna', firstName: 'Анна', lastName: 'Белова', father: 'ivan', mother: 'vera', birthYear: 1993},
    alex: {id: 'alex', firstName: 'Алексей', lastName: 'Белов', father: 'ivan', mother: 'vera', gender: 'male'},
    ivan: {id: 'ivan', firstName: 'Иван', lastName: 'Белов', children: ['anna', 'alex'], partners: ['vera']},
    vera: {id: 'vera', firstName: 'Вера', lastName: 'Орлова', mother: 'zoe', children: ['anna', 'alex'], partners: ['ivan']},
    zoe: {id: 'zoe', firstName: 'Зоя', lastName: 'Соловьёва', children: ['vera']},
  },
};

test('Архив назначает индексы фамилий, сохраняя исходные анкеты без изменений', () => {
  const source = structuredClone(tree);
  const archive = new Library(source);
  assert.deepEqual(source, tree);
  assert.equal(archive.total, 5);
  assert.equal(archive.allSurnames.size, 3);
  const group = archive.families().find(item => item.name === 'Белов')!;
  assert.deepEqual(archive.defaultSurnames, new Set([group.index]));
  assert.equal(archive.person('anna')?.surnameIndex, group.index);
  assert.equal(archive.person('constructor'), undefined);
});

test('При неизвестном ID ветка начинается с корня, а глубина ограничена числом поколений', () => {
  const archive = new Library(tree);
  const branch = archive.branch('missing', 2);
  assert.equal(branch.focusId, 'anna');
  assert.equal(branch.depth, 2);
  assert.equal(branch.maxDepth, 3);
  assert.deepEqual(Object.keys(branch.people).sort(), ['anna', 'ivan', 'vera']);
  assert.equal(archive.branch('anna', 99).depth, 3);
  assert.equal(archive.branch('ivan', 2).depth, 1);
});

test('Фильтр фамилий не ограничивает поиск, родство и следующие вызовы branch', () => {
  const archive = new Library(tree);
  const filtered = archive.branch('anna', 2, archive.defaultSurnames);
  assert.equal(filtered.people.zoe, undefined);
  assert.equal(archive.search('соловьева').items[0].id, 'zoe');
  assert.deepEqual(archive.relation('anna', 'zoe')?.path.map(p => p.id), ['anna', 'vera', 'zoe']);
  assert.equal(archive.branch('anna', 3).people.zoe, archive.person('zoe'));
});

test('Карточка собирает ближайших родственников без повторов и исключает самого человека', () => {
  const archive = new Library(tree);
  const profile = archive.profile('anna');
  assert.deepEqual(profile.parents.map(p => p.id), ['ivan', 'vera']);
  assert.deepEqual(profile.siblings.map(p => p.id), ['alex']);
  assert.deepEqual(archive.profile('ivan').children.map(p => p.id), ['anna', 'alex']);
  assert.deepEqual(archive.profile('ivan').partners.map(p => p.id), ['vera']);
  assert.deepEqual(profile.photos, []);
});

test('Поиск учитывает варианты фамилии и год и сообщает, если есть ещё совпадения', () => {
  const archive = new Library(tree);
  const result = archive.search('  БЕЛЫЙ   1993 анна ');
  assert.deepEqual(result.items.map(p => p.id), ['anna']);
  const limited = archive.search('Белов', 2);
  const full = archive.search('Белов', 3);
  assert.equal(limited.more, true);
  assert.equal(full.more, false);
  assert.deepEqual(limited.items, full.items.slice(0, 2));
});

test('У каждого экземпляра свой поисковый индекс даже при одинаковых ID', () => {
  const first = new Library(tree);
  const second = new Library({rootId: 'anna', people: {anna: {id: 'anna', firstName: 'Мария'}}});
  assert.equal(first.search('Анна').items.length, 1);
  assert.equal(second.search('Анна').items.length, 0);
  assert.equal(second.search('Мария').items[0].id, 'anna');
  assert.equal(first.search('Мария').items.length, 0);
});
