import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Library} from './library.ts';
import {layout} from './layout.ts';
import {filterBranch, matchesSurname, surnameGroups, surnameHue, surnameKey, surnameLookup, surnameNumbers, surnameSections} from './surnames.ts';
import {mergeFamilies} from '../../scripts/data.ts';

const archive = new Library({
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

test('Мужская и женская формы фамилии дают одинаковый ключ', () => {
  assert.equal(surnameKey(' Семёнова '), surnameKey('СЕМЕНОВ'));
  assert.equal(surnameKey('Чернышевская-Соколова'), surnameKey('Чернышевский-Соколов'));
  assert.equal(surnameKey('Толстая'), surnameKey('Толстой'));
  assert.equal(surnameKey('Фомина'), surnameKey('Фомин'));
  assert.notEqual(surnameKey('Фомина'), surnameKey('Фоминова'));
  assert.equal(surnameKey(), '');
});

test('Повтор варианта внутри группы допустим, а совпадение двух групп вызывает ошибку', () => {
  const entry = {name: 'Белов', aliases: ['Белова', 'Семёновы']};
  const lookup = surnameLookup([entry]);
  assert.equal(lookup.get(surnameKey('Белова')), entry);
  assert.equal(lookup.get(surnameKey('Семенов')), entry);
  assert.throws(() => surnameLookup([entry, {name: 'Семенова', aliases: []}]), /«Белов» и «Семенова»/);
});

test('Словарь объединяет разные написания, сохраняя исходные фамилии и индекс архива', () => {
  const people = {
    a: {id: 'a', firstName: 'Алексей', lastName: 'Петров', surnameIndex: 17},
    b: {id: 'b', firstName: 'Мария', lastName: 'Петренко', surnameIndex: 17},
  };
  const entries = [{name: 'Петровы', aliases: ['Петренко']}];
  const groups = surnameGroups(people, entries);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].name, 'Петровы');
  assert.deepEqual(groups[0].members.map(p => p.lastName), ['Петров', 'Петренко']);
  assert.deepEqual(surnameNumbers(people, entries), new Map([['a', 17], ['b', 17]]));
});

test('Для боковой ветви фильтр сохраняет короткий путь через партнёра и пропускает остальных родственников', () => {
  const lib = new Library({
    rootId: 'me',
    people: {
      me: {id: 'me', firstName: 'Алексей', partners: ['wife'], children: ['son']},
      wife: {id: 'wife', firstName: 'Вера', partners: ['me'], children: ['son'], mother: 'mother'},
      son: {id: 'son', firstName: 'Олег', father: 'me', mother: 'wife'},
      mother: {id: 'mother', firstName: 'Ирина', lastName: 'Орлова', children: ['wife']},
    },
  });
  const group = lib.families().find(item => item.name === 'Орлова')!;
  const view = lib.branch('me', 2, new Set([group.index]));
  assert.deepEqual(view.rows, [['mother'], ['me', 'wife']]);
  assert.equal(view.depth, 2);
  assert.equal(view.people.son, undefined);
  assert.equal(lib.person('son')?.firstName, 'Олег');
});

test('В выборе доступны все фамилии архива, включая родню вне текущей ветви', () => {
  assert.equal(archive.families().length, 5);
  assert.deepEqual(family('Белов').members.map(p => p.id), ['anna', 'oleg', 'lev']);
  assert.deepEqual(family('Орлова').members.map(p => p.id), ['irina', 'ivan', 'pavel']);
  assert.deepEqual(family('Соколов').members.map(p => p.id), ['nina']);
  assert.equal(family('Крылова').members[0].id, 'eva');
});

test('Фильтр объединяет анкеты без фамилии, сохраняя имена и учитывая девичью фамилию', () => {
  const lib = new Library({
    rootId: 'son', people: {
      son: {id: 'son', firstName: 'Илья', lastName: 'Белов', father: 'dad', mother: 'mom'},
      dad: {id: 'dad', firstName: 'Пётр'},
      mom: {id: 'mom', firstName: 'Мария', maidenName: 'Орлова'},
      other: {id: 'other', firstName: 'Вера'},
    },
  });
  const group = lib.families().find(g => matchesSurname(g, 'не знаю'))!;
  assert.equal(group.name, 'Фамилия неизвестна');
  assert.deepEqual(group.members.map(p => p.id), ['dad', 'other']);
  assert.ok(group.members.every(p => p.lastName === undefined));
  assert.notEqual(lib.person('dad')?.surnameIndex, lib.person('other')?.surnameIndex);
  assert.equal(lib.allSurnames.size, lib.families().length);
  const view = lib.branch('son', 2, new Set([group.index]));
  assert.ok(view.people.dad && view.people.other);
  assert.equal(view.people.mom, undefined);
  assert.equal(lib.families().length, 3);
});

test('«Показать всё» включает людей без фамилии и отдельные семьи, обычный фильтр остаётся независимым', () => {
  const view = archive.branch('anna', 2, archive.allSurnames);
  const scene = layout(view, view.focusId, view.depth, false);
  assert.equal(scene.nodes.length, archive.total);
  assert.equal(scene.nodes.filter(n => n.key === 'unknown').length, 1);
  assert.ok(scene.nodes.some(n => n.key === 'eva'));
  const filtered = archive.branch('anna', 2, new Set([family('Белов').index]));
  assert.equal(filtered.people.unknown, undefined);
  assert.equal(filtered.people.eva, undefined);
});

test('В «Остальное» попадают фамилии с 1–9 анкетами, а поиск сразу показывает их по имени и вариантам', () => {
  const small = {...family('Белов'), members: Array(9).fill(archive.person('anna')), aliases: ['Северные']};
  const large = {...family('Орлов'), members: Array(10).fill(archive.person('ivan'))};
  const single = family('Соколова');
  const groups = [small, large, single];
  assert.deepEqual(surnameSections(groups, '  '), {main: [large], other: [small, single]});
  assert.deepEqual(surnameSections(groups, 'белова'), {main: [small], other: []});
  assert.deepEqual(surnameSections(groups, 'север'), {main: [small], other: []});
  assert.deepEqual(surnameSections(groups, 'нет такой'), {main: [], other: []});
  assert.deepEqual(surnameSections([large], ''), {main: [large], other: []});
});

test('Обычные формы фамилии работают в поиске даже без словаря', () => {
  for (const query of ['Белов', 'Белова', 'Беловы']) {
    assert.deepEqual(archive.search(query + ' Олег').items.map(p => p.id), ['oleg']);
    assert.ok(matchesSurname(family('Белов'), query));
  }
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

test('От выбранного человека видны и родители, и дети с той же фамилией, независимо от глубины предков', () => {
  const tree = mergeFamilies([
    {file: 'a', value: {
      father: {id: 'dad', firstName: 'Олег', lastName: 'Король'},
      mother: {id: 'mom', firstName: 'Ирина', lastName: 'Фомина'},
      children: [{id: 'son', firstName: 'Лев', lastName: 'Король'}],
    }},
    {file: 'b', value: {father: {id: 'grandpa', firstName: 'Яков', lastName: 'Король'}, children: ['dad']}},
  ], 'dad');
  const lib = new Library({...tree, surnames: [
    {name: 'Король', aliases: ['Короли']},
    {name: 'Фомины', aliases: ['Фомин', 'Фомина']},
  ]});
  const group = lib.families().find(g => matchesSurname(g, 'короли'))!;
  const other = lib.families().find(g => matchesSurname(g, 'Фомин'))!;
  assert.equal(group.name, 'Король');
  assert.equal(other.name, 'Фомины');
  assert.equal(lib.search('короли').items.length, 3);
  assert.equal(lib.search('Фомины').items[0].lastName, 'Фомина');
  for (const small of [true, false]) {
    const filtered = lib.branch('', 2, new Set([group.index]));
    assert.equal(filtered.focusId, 'dad');
    assert.equal(filtered.rootId, 'dad');
    assert.equal(filtered.depth, 3);
    const scene = layout(filtered, filtered.focusId, filtered.depth, small);
    assert.deepEqual(scene.nodes.map(n => n.person.id), ['grandpa', 'dad', 'son']);
    assert.equal(new Set(scene.nodes.map(n => n.x)).size, 1);
    assert.ok(scene.links.every(({a, child}) => a.y < child.y));
    assert.equal(scene.links.length, 2);
    const both = lib.branch('', 2, new Set([group.index, other.index]));
    const family = layout(both, both.focusId, both.depth, small);
    assert.equal(family.nodes.length, 4);
    assert.equal(family.couples.length, 1);
    assert.deepEqual(family.couples[0].children.map(n => n.key), ['son']);
    assert.ok(!family.links.some(l => l.child.person.id === 'son'));
  }
  const partner = lib.branch('', 2, new Set([other.index]));
  assert.deepEqual(Object.keys(partner.people).sort(), ['dad', 'mom']);
  const pairs = layout(partner, 'dad', partner.depth, true).couples;
  assert.equal(pairs.length, 1);
  assert.deepEqual(pairs[0].children, []);
  assert.deepEqual(Object.keys(lib.branch('', 2, new Set()).people), ['dad', 'grandpa']);
});

test('Супруги стоят рядом, а место пары среди братьев определяется годом рождения мужа', () => {
  const person = (id: string, birthYear?: number) => ({id, firstName: id, lastName: 'Белов', birthYear});
  const lib = new Library(mergeFamilies([
    {file: 'parents', value: {father: person('parent'), children: [person('younger', 1912), person('middle', 1907), person('older', 1899)]}},
    {file: 'first', value: {father: 'older', mother: person('wife')}},
    {file: 'second', value: {father: 'middle', mother: person('spouse', 1895), children: [person('child', 1937)]}},
  ], 'child'));
  for (const focus of ['child', 'parent', 'wife']) {
    const view = lib.branch(focus, 3, lib.allSurnames);
    for (const small of [true, false]) {
      const scene = layout(view, view.focusId, view.depth, small);
      const row = scene.nodes.filter(n => n.row === 1).sort((a, b) => a.x - b.x);
      assert.deepEqual(row.map(n => n.key), ['older', 'wife', 'middle', 'spouse', 'younger']);
      assert.equal(scene.couples.length, 2);
      assert.ok(scene.couples.every(pair => pair.adjacent && pair.b.x - pair.a.x === scene.pitch));
    }
  }
});

test('Дети двух братьев идут в порядке ветвей, даже если у младшего брата дети старше', () => {
  const person = (id: string, birthYear?: number) => ({id, firstName: id, lastName: 'Белов', birthYear});
  const lib = new Library(mergeFamilies([
    {file: 'grandparent', value: {father: person('grandpa'), children: [person('older', 1950), person('younger', 1955)]}},
    {file: 'left', value: {father: 'older', children: [person('unknown'), person('late', 1985)]}},
    {file: 'right', value: {father: 'younger', children: [person('second', 1984), person('first', 1980)]}},
    {file: 'next', value: {father: 'second', children: [person('baby')]}},
  ]));
  for (const focus of ['first', 'grandpa', 'older', 'baby']) {
    const view = lib.branch(focus, 3, lib.allSurnames);
    for (const small of [true, false]) {
      const {nodes} = layout(view, focus, view.depth, small);
      const order = nodes.sort((a, b) => a.row - b.row || a.x - b.x).map(n => n.key);
      assert.deepEqual(order, ['grandpa', 'older', 'younger', 'late', 'unknown', 'first', 'second', 'baby']);
      const x = (id: string) => nodes.find(n => n.key === id)!.x;
      assert.equal(x('older'), (x('late') + x('unknown')) / 2);
      assert.equal(x('younger'), (x('first') + x('second')) / 2);
      assert.equal(x('baby'), x('second'));
    }
  }
});

test('Супруги из разных ветвей стоят на их границе, а дети соседних семей не пересекают их линии', () => {
  const person = (id: string, birthYear?: number) => ({id, firstName: id, lastName: 'Белов', birthYear});
  const lib = new Library(mergeFamilies([
    {file: 'grandparents', value: {father: person('ancestor'), children: [person('a', 1910), person('b', 1920)]}},
    {file: 'a', value: {father: 'a', children: [person('uncle', 1940)]}},
    {file: 'b', value: {father: 'b', children: [person('mother', 1950)]}},
    {file: 'c', value: {father: person('other'), children: [person('father', 1935)]}},
    {file: 'cousin', value: {father: 'uncle', children: [person('cousin', 1980)]}},
    {file: 'sons', value: {father: 'father', mother: person('wife'), children: [person('son', 1970), person('brother', 1975)]}},
    {file: 'daughters', value: {mother: 'mother', children: [person('daughter', 1971), person('sister', 1972)]}},
    {file: 'couple', value: {father: 'son', mother: 'daughter', children: [person('child')]}},
  ]));
  const view = lib.branch('son', 3, lib.allSurnames);
  const {links, couples} = layout(view, view.focusId, view.depth, false);
  assert.ok(couples.every(pair => pair.adjacent));
  const lines = [
    ...links.map(({a, child}) => ({x: a.x, child})),
    ...couples.flatMap(({a, b, children}) => children.map(child => ({x: (a.x + b.x) / 2, child}))),
  ];
  for (const {x, child} of lines) {
    for (const other of lines) {
      if (child.row === other.child.row && x < other.x) assert.ok(child.x < other.child.x, child.key + ' / ' + other.child.key);
    }
  }
});

test('Если предки известны только с одной стороны, другая ветвь остаётся над своими детьми', () => {
  const person = (id: string) => ({id, firstName: id, lastName: 'Белов'});
  const lib = new Library(mergeFamilies([
    {file: 'son', value: {father: person('dad'), mother: person('mom'), children: [person('son')]}},
    {file: 'dad', value: {father: person('a'), mother: person('b'), children: ['dad']}},
    {file: 'mom', value: {father: person('c'), mother: person('d'), children: ['mom']}},
    {file: 'a', value: {father: person('first'), children: ['a']}},
    {file: 'b', value: {father: person('second'), children: ['b']}},
  ]));
  const view = lib.branch('dad', 3, lib.allSurnames);
  const {nodes} = layout(view, 'dad', view.depth, false);
  const grandparents = nodes.filter(n => n.row === 1).sort((a, b) => a.x - b.x);
  assert.deepEqual(grandparents.map(n => n.key), ['a', 'b', 'c', 'd']);
});

test('У общих детей одна развилка на пару, а у ребёнка с одним видимым родителем отдельная линия', () => {
  const person = (id: string) => ({id, firstName: id, lastName: 'Белов'});
  const lib = new Library(mergeFamilies([
    {file: 'a', value: {father: person('dad'), mother: person('mom'), children: [person('son'), person('daughter')]}},
    {file: 'b', value: {father: 'son', children: [person('grandchild')]}},
    {file: 'c', value: {father: 'dad', mother: person('other'), children: [person('sibling')]}},
  ], 'son'));
  const view = lib.branch('son', 2, new Set(lib.families().map(group => group.index)));
  for (const small of [true, false]) {
    const scene = layout(view, view.focusId, view.depth, small);
    assert.deepEqual(scene.links.map(({a, child}) => [a.key, child.key]), [['son', 'grandchild']]);
    assert.equal(scene.couples.length, 2);
    assert.ok(scene.couples.every(pair => pair.adjacent));
    assert.equal(new Set(scene.nodes.map(node => node.key)).size, scene.nodes.length);
    const families = scene.couples.map(({a, b, children}) => [[a.key, b.key].sort(), children.map(n => n.key).sort()]);
    assert.deepEqual(new Set(families), new Set([
      [['dad', 'mom'], ['daughter', 'son']],
      [['dad', 'other'], ['sibling']],
    ]));
  }
});

test('Видны братья, сёстры, боковые ветви и отдельные однофамильцы без выдуманных связей', () => {
  const tree = mergeFamilies([
    {file: 'a', value: {
      mother: {id: 'mother', firstName: 'Ирина', lastName: 'Орлова'},
      children: [{id: 'sister', firstName: 'Вера', lastName: 'Белова'}, {id: 'brother', firstName: 'Илья', lastName: 'Белов'}],
    }},
    {file: 'b', value: {father: 'brother', children: [{id: 'nephew', firstName: 'Лев', lastName: 'Белов'}]}},
    {file: 'c', value: {children: [{id: 'separate', firstName: 'Ольга', lastName: 'Белова'}]}},
  ]);
  const lib = new Library(tree);
  const belov = lib.families().find(g => matchesSurname(g, 'Беловы'))!;
  const view = lib.branch('sister', 2, new Set([belov.index]));
  const scene = layout(view, view.focusId, view.depth, false);
  const members = scene.nodes.filter(node => node.hue === surnameHue(belov.index));
  assert.deepEqual(members.map(n => n.person.id).sort(), ['brother', 'nephew', 'separate', 'sister']);
  assert.equal(scene.nodes.find(n => n.person.id === 'mother')?.hue, undefined);
  assert.equal(scene.links.length, 3);
  assert.ok(scene.links.every(l => l.a.person.id !== 'separate' && l.child.person.id !== 'separate'));
  assert.equal(new Set(scene.nodes.map(n => n.x + ',' + n.y)).size, 5);
});
