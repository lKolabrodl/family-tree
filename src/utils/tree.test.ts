import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fullName, generations, MAX_GENERATIONS, shortName, treeLabel, type IPerson, type ITree} from './tree.ts';

const anna: IPerson = {id: 'anna', firstName: 'Анна'};

test('Полное имя включает отчество, а короткая подпись сохраняет только имя и фамилию', () => {
  const person = {...anna, patronymic: 'Ивановна', lastName: 'Белова', maidenName: 'Орлова'};
  assert.equal(fullName(person), 'Анна Ивановна Белова');
  assert.equal(shortName(person), 'Анна Белова');
  assert.equal(fullName({...anna, lastName: 'Белова'}), 'Анна Белова');
  assert.equal(fullName({...anna, patronymic: 'Ивановна'}), 'Анна Ивановна');
  assert.equal(shortName(anna), 'Анна');
});

test('Глубина определяется самой длинной ветвью и включает выбранного человека', () => {
  const tree: ITree = {
    rootId: 'anna',
    people: {
      anna: {...anna, father: 'dad', mother: 'mom'},
      dad: {id: 'dad', firstName: 'Иван'},
      mom: {id: 'mom', firstName: 'Вера', mother: 'grandma'},
      grandma: {id: 'grandma', firstName: 'Ирина'},
    },
  };
  assert.equal(generations(tree, 'anna'), 3);
  assert.equal(generations(tree, 'mom'), 2);
  assert.equal(generations(tree, 'dad'), 1);
  assert.equal(generations(tree, 'anna', 1), 1);
  assert.equal(generations(tree, 'anna', 2), 2);
});

test('Обход ограничивает длинную линию предков заданным числом поколений', () => {
  const people: ITree['people'] = {};
  for (let i = 0; i <= MAX_GENERATIONS; i++) {
    const id = 'p' + i;
    people[id] = {id, firstName: id, father: i < MAX_GENERATIONS ? 'p' + (i + 1) : undefined};
  }
  const tree = {rootId: 'p0', people};
  assert.equal(generations(tree, 'p0'), MAX_GENERATIONS);
  assert.equal(generations(tree, 'p0', 3), 3);
});

test('Подсказка на дереве показывает количество наград только для награждённых', () => {
  const person = {id: 'b', firstName: 'Борис', birthYear: 1925};
  assert.equal(treeLabel(anna), 'Анна');
  assert.equal(treeLabel(person), 'Борис 1925');
  assert.equal(treeLabel({...person, awardCount: 0}), 'Борис 1925');
  assert.equal(treeLabel({...person, awardCount: 1}), 'Борис 1925 · 1 награда');
  assert.equal(treeLabel({...person, awardCount: 4}), 'Борис 1925 · 4 награды');
  assert.equal(treeLabel({...person, awardCount: 11}), 'Борис 1925 · 11 наград');
  assert.equal(treeLabel({...person, deathYear: 2005, awardCount: 21}), 'Борис 1925 – 2005 · 21 награда');
});
