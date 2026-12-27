import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {IPerson, ITree} from './tree.ts';
import {familyStyle, layout, type IScene} from './layout.ts';

const person = (id: string, fields: Partial<IPerson> = {}): IPerson => ({id, firstName: id, ...fields});

function rowKeys(scene: IScene, row: number): string[] {
  return scene.nodes.filter(node => node.row === row).sort((a, b) => a.x - b.x).map(node => node.key);
}

test('Нулевой оттенок сохраняется, а для связующего родственника без оттенка задана нейтральная палитра', () => {
  assert.deepEqual(familyStyle(0), {'--hue': 0});
  assert.deepEqual(familyStyle(), {'--wire': '#a7aca6', '--tint': '#eeeee9', '--accent': '#636c66'});
});

test('Ширина заголовков зависит от числа крайних предков, а ребёнок стоит между родителями', () => {
  const tree: ITree = {
    rootId: 'me',
    people: {
      me: person('me', {father: 'dad', mother: 'mom'}),
      dad: person('dad', {father: 'grandpa', mother: 'grandma'}),
      mom: person('mom'),
      grandpa: person('grandpa'),
      grandma: person('grandma'),
    },
  };
  for (const small of [false, true]) {
    const scene = layout(tree, 'me', 3, small);
    const {pitch, nodes, headings} = scene;
    const x = (id: string) => nodes.find(node => node.person.id === id)!.x;
    assert.equal(scene.width, 3 * pitch);
    assert.deepEqual(headings.map(h => [h.branch, h.x, h.width]), [
      ['father', pitch, 2 * pitch],
      ['mother', 2.5 * pitch, pitch],
    ]);
    assert.equal(x('dad'), (x('grandpa') + x('grandma')) / 2);
    assert.equal(x('me'), (x('dad') + x('mom')) / 2);
    assert.equal(scene.links.length, 2);
    assert.equal(scene.couples.length, 0);
  }
});

test('Ограничение глубины и отсутствующий родитель не оставляют пустых колонок', () => {
  const tree: ITree = {
    rootId: 'me',
    people: {
      me: person('me', {mother: 'mom', father: 'hidden'}),
      mom: person('mom', {father: 'grandpa'}),
      grandpa: person('grandpa'),
    },
  };
  const scene = layout(tree, 'me', 2, false);
  assert.equal(scene.width, scene.pitch);
  assert.deepEqual(scene.nodes.map(node => node.person.id), ['mom', 'me']);
  assert.ok(scene.nodes.every(node => node.x === scene.width / 2));
  assert.deepEqual(scene.headings.map(h => h.branch), ['mother']);
  assert.equal(scene.links[0].b, undefined);
});

test('Дети одного родителя занимают соседние колонки по обе стороны от его центра', () => {
  const rows = [['a', 'b', 'dad', 'c', 'd'], ['younger', 'older']];
  const people = {
    a: person('a'), b: person('b'), dad: person('dad'), c: person('c'), d: person('d'),
    younger: person('younger', {father: 'dad', birthYear: 2005}),
    older: person('older', {father: 'dad', birthYear: 2000}),
  };
  for (const small of [false, true]) {
    const scene = layout({rootId: 'dad', people, rows}, 'dad', rows.length, small);
    const x = (id: string) => scene.nodes.find(node => node.key === id)!.x;
    assert.equal(scene.width, 5 * scene.pitch);
    assert.equal(x('younger') - x('older'), scene.pitch);
    assert.equal((x('older') + x('younger')) / 2, x('dad'));
    assert.deepEqual(rowKeys(scene, 1), ['older', 'younger']);
    assert.deepEqual(rows[1], ['younger', 'older']);
  }
});

test('Две пары с общим партнёром образуют одну цепочку независимо от порядка входных ID', () => {
  const people = {
    middle: person('middle', {partners: ['a', 'b']}),
    a: person('a', {partners: ['middle']}),
    b: person('b', {partners: ['middle']}),
  };
  for (const row of [['middle', 'a', 'b'], ['b', 'a', 'middle']]) {
    const scene = layout({rootId: 'middle', people, rows: [row]}, 'middle', 1, false);
    assert.equal(rowKeys(scene, 0)[1], 'middle');
    assert.equal(scene.couples.length, 2);
    assert.ok(scene.couples.every(pair => pair.adjacent && pair.a.x < pair.b.x));
  }
});

test('Замкнутая цепочка партнёров сохраняет все пары и не дублирует портреты', () => {
  const rows = [['a', 'b', 'c', 'd']];
  const people = {
    a: person('a', {partners: ['b', 'd']}),
    b: person('b', {partners: ['a', 'c']}),
    c: person('c', {partners: ['b', 'd']}),
    d: person('d', {partners: ['a', 'c']}),
  };
  const scene = layout({rootId: 'a', people, rows}, 'a', 1, true);
  assert.deepEqual(rowKeys(scene, 0).sort(), rows[0]);
  assert.equal(scene.couples.length, 4);
  const distant = scene.couples.filter(pair => !pair.adjacent);
  assert.equal(distant.length, 1);
  assert.equal(distant[0].b.x - distant[0].a.x, 3 * scene.pitch);
});

test('Родители на разных уровнях соединяются с ребёнком отдельными линиями', () => {
  const rows = [['dad'], ['mom'], ['child']];
  const people = {dad: person('dad'), mom: person('mom'), child: person('child', {father: 'dad', mother: 'mom'})};
  const scene = layout({rootId: 'child', people, rows}, 'child', rows.length, false);
  assert.equal(scene.couples.length, 0);
  assert.deepEqual(scene.links.map(link => [link.a.key, link.child.key]), [['dad', 'child'], ['mom', 'child']]);
  assert.ok(scene.links.every(link => link.a.y < link.child.y));
});
