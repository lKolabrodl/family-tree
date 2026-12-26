import {test} from 'node:test';
import assert from 'node:assert/strict';
import {library} from '../src/library.ts';
import {initialSelection, isStartView, requestedDepth, treeUrl} from '../src/navigation.ts';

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

test('Выбор человека открывает все его поколения, даже если предыдущую ветвь сократили вручную', () => {
  const lib = library({
    demo: true, rootId: 'p1',
    people: Object.fromEntries(Array.from({length: 10}, (_, i) => {
      const id = 'p' + (i + 1);
      return [id, {id, firstName: id, father: i < 9 ? 'p' + (i + 2) : undefined}];
    })),
  });
  const depth = (url: URL) => lib.branch(url.hash.slice(1), requestedDepth(url)).depth;
  assert.equal(depth(home), 3);
  const short = new URL('?depth=2#p1', home);
  assert.equal(depth(short), 2);
  assert.equal(depth(treeUrl(short, 'p1')), 10);
  assert.equal(depth(treeUrl(short, 'p4')), 7);
  assert.equal(depth(treeUrl(short, 'p10')), 1);
  assert.equal(depth(new URL('#p2', home)), 9);
  assert.equal(depth(new URL('?depth=4#p2', home)), 4);
  assert.equal(depth(treeUrl(short)), 3);
});

test('Переход из карточки и возврат к началу очищают только параметры дерева', () => {
  const link = new URL('?lang=ru&card=anna&depth=5#oleg', home);
  assert.equal(treeUrl(link, 'anna').href, home.href + '?lang=ru#anna');
  assert.equal(treeUrl(link).href, home.href + '?lang=ru');
  for (const query of ['?depth=5', '?card=anna', '#oleg']) {
    const url = new URL(query, home);
    assert.equal(initialSelection(archive, url).size, 0);
    assert.ok(isStartView(archive, treeUrl(url), archive.defaultSurnames));
  }
  assert.equal(initialSelection({defaultSurnames: new Set()}, home).size, 0);
});
