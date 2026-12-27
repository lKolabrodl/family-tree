import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_GENERATIONS} from './tree.ts';
import {Library} from './library.ts';
import {initialSelection, isStartView, requestedDepth, treeUrl, viewUrl} from './navigation.ts';

const archive = {defaultSurnames: new Set([1, 4])};
const home = new URL('https://example.org/tree/');

test('Переход к человеку сохраняет исходный URL и повторяющиеся параметры страницы', () => {
  const original = '?tag=a&card=ivan&tag=b&depth=4#ivan';
  const current = new URL(original, home);
  const next = treeUrl(current, 'anna');
  assert.equal(current.href, home.href + original);
  assert.equal(next.href, home.href + '?tag=a&tag=b#anna');
});

test('Карта сохраняет корень и глубину дерева, общая карта сбрасывает выбор человека', () => {
  const start = new URL('?depth=4&card=anna#ivan', home);
  const personal = viewUrl(start, true, 'anna');
  assert.equal(personal.href, home.href + '?depth=4&view=map&person=anna#ivan');
  assert.equal(viewUrl(personal, true).href, home.href + '?depth=4&view=map#ivan');
  assert.equal(viewUrl(personal, false).href, home.href + '?depth=4#ivan');
  assert.equal(treeUrl(personal, 'anna').href, home.href + '#anna');
});

test('Явная глубина имеет приоритет на обеих границах допустимого диапазона', () => {
  assert.equal(requestedDepth(new URL('?depth=2#anna', home)), 2);
  assert.equal(requestedDepth(new URL('?depth=' + MAX_GENERATIONS, home)), MAX_GENERATIONS);
});

test('При некорректной глубине начальная страница и личное дерево используют свои значения по умолчанию', () => {
  for (const value of ['', 'abc', '2.5', '-1', '1', String(MAX_GENERATIONS + 1)]) {
    const url = new URL('?depth=' + value, home);
    assert.equal(requestedDepth(url), 3, url.href);
    url.hash = 'anna';
    assert.equal(requestedDepth(url), MAX_GENERATIONS, url.href);
  }
});

test('Прямая ссылка на карточку сбрасывает фильтр, а открытие карточки поверх дерева сохраняет его вид', () => {
  const card = new URL('?card=anna', home);
  assert.equal(initialSelection(archive, card).size, 0);
  assert.ok(isStartView(archive, card, archive.defaultSurnames));
  assert.equal(isStartView(archive, card, new Set()), false);
  assert.equal(isStartView(archive, new URL('?depth=3', home), archive.defaultSurnames), false);
});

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
  const lib = new Library({
    rootId: 'p1',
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
