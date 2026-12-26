import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialSelection, isStartView, treeUrl} from '../src/navigation.ts';

const archive = {defaultSurnames: new Set([1, 4])};
const home = new URL('https://example.org/tree/');

test('«К началу» возвращает исходные фамилии, в том числе из личного дерева корневого человека', () => {
  const person = treeUrl(home, 'root');
  assert.equal(person.hash, '#root');
  assert.equal(initialSelection(archive, person).size, 0);
  assert.equal(isStartView(archive, person, new Set()), false);
  const start = treeUrl(person);
  assert.equal(start.href, home.href);
  assert.deepEqual(initialSelection(archive, start), archive.defaultSurnames);
  assert.ok(isStartView(archive, start, new Set([4, 1])));
  assert.equal(isStartView(archive, start, new Set([1, 3])), false);
});

test('Выбор человека сохраняет глубину, возврат к началу очищает только параметры дерева', () => {
  const link = new URL('?lang=ru&card=anna&depth=5#oleg', home);
  assert.equal(treeUrl(link, 'anna').href, home.href + '?lang=ru&depth=5#anna');
  assert.equal(treeUrl(link).href, home.href + '?lang=ru');
  for (const query of ['?depth=5', '?card=anna', '#oleg']) {
    const url = new URL(query, home);
    assert.equal(initialSelection(archive, url).size, 0);
    assert.ok(isStartView(archive, treeUrl(url), archive.defaultSurnames));
  }
  assert.equal(initialSelection({defaultSurnames: new Set()}, home).size, 0);
});
