import {test} from 'node:test';
import assert from 'node:assert/strict';
import {library} from '../src/library.ts';
import {layout} from '../src/layout.ts';
import {filterBranch, surnameHue, surnameKey} from '../src/surnames.ts';

const archive = library({
  demo: true,
  rootId: 'anna',
  people: {
    anna: {id: 'anna', firstName: 'Анна', lastName: 'Белова', father: 'oleg', mother: 'irina'},
    oleg: {id: 'oleg', firstName: 'Олег', lastName: 'Белов', father: 'lev'},
    lev: {id: 'lev', firstName: 'Лев', lastName: 'Белов'},
    irina: {id: 'irina', firstName: 'Ирина', lastName: 'Белова', father: 'ivan', mother: 'nina'},
    ivan: {id: 'ivan', firstName: 'Иван', lastName: 'Орлов'},
    nina: {id: 'nina', firstName: 'Нина', lastName: 'Орлова', maidenName: 'Соколова'},
    pavel: {id: 'pavel', firstName: 'Павел', lastName: 'Орлов'},
    eva: {id: 'eva', firstName: 'Ева', lastName: 'Крылова'},
    unknown: {id: 'unknown', firstName: 'Николай'},
  },
});

const branch = archive.branch('anna', 3);
const family = (name: string) => archive.families().find(group => surnameKey(group.name) === surnameKey(name))!;

test('В выборе доступны все фамилии архива, включая родню вне текущей ветви', () => {
  assert.equal(archive.families().length, 4);
  assert.deepEqual(family('Белов').members.map(p => p.id), ['anna', 'oleg', 'lev']);
  assert.deepEqual(family('Орлова').members.map(p => p.id), ['irina', 'ivan', 'pavel']);
  assert.deepEqual(family('Соколов').members.map(p => p.id), ['nina']);
  assert.equal(family('Крылова').members[0].id, 'eva');
});

test('Фильтр оставляет только выбранную ветвь и путь к ней, сохраняя цвет фамилии', () => {
  const index = family('Орлов').index;
  const filtered = filterBranch(branch, new Set([index]));
  assert.deepEqual(Object.keys(filtered.people).sort(), ['anna', 'irina', 'ivan']);
  for (const small of [false, true]) {
    const scene = layout(filtered, filtered.focusId, filtered.depth, small);
    assert.equal(scene.links.length, 2);
    assert.deepEqual(scene.headings.map(h => h.branch), ['mother']);
    assert.deepEqual(scene.nodes.map(n => n.hue), [surnameHue(index), surnameHue(index), undefined]);
  }
});

test('Несколько фамилий объединяются без потери промежуточных родственников, сброс возвращает все ветви', () => {
  const selected = new Set([family('Белов').index, family('Соколова').index]);
  const filtered = filterBranch(branch, selected);
  assert.deepEqual(Object.keys(filtered.people).sort(), ['anna', 'irina', 'lev', 'nina', 'oleg']);
  assert.equal(filtered.depth, 3);
  const scene = layout(filtered, 'anna', 3, false);
  assert.equal(scene.nodes.find(node => node.person.id === 'irina')?.hue, undefined);
  assert.equal(scene.links.length, 3);
  assert.equal(filterBranch(branch, new Set()), branch);
  assert.equal(Object.keys(branch.people).length, 6);
  assert.equal(archive.profile('irina').parents.length, 2);
});

test('Фамилия в другом дереве не оставляет пустой экран', () => {
  const selected = new Set([family('Крылова').index]);
  assert.equal(filterBranch(branch, selected), branch);
  const own = filterBranch(archive.branch('eva', 3), selected);
  assert.equal(own.depth, 1);
  assert.equal(layout(own, 'eva', own.depth, false).nodes[0].person.id, 'eva');
});
