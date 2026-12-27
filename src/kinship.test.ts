import assert from 'node:assert/strict';
import test from 'node:test';
import {kinship, stepLabel} from './kinship.ts';
import type {Person, Tree} from './tree.ts';

function person(id: string, gender?: Person['gender'], father?: string, mother?: string): Person {
  return {id, firstName: id, gender, father, mother};
}

const people: Tree['people'] = {
  me: person('me', 'female', 'dad', 'mom'),
  mom: {...person('mom', 'female', 'grandpa', 'grandma'), partners: ['dad'], children: ['me']},
  dad: {...person('dad', 'male'), partners: ['mom'], children: ['me']},
  grandpa: person('grandpa', 'male', 'great'),
  grandma: person('grandma', 'female'),
  great: person('great', 'male'),
  brother: person('brother', 'male', 'dad', 'mom'),
  uncle: person('uncle', 'male', 'grandpa', 'grandma'),
  cousin: person('cousin', 'female', 'uncle'),
  baby: person('baby', 'male', undefined, 'cousin'),
  other: person('other'),
};
const find = (from: string, to: string) => kinship(people, from, to);

test('определяет прямое родство в обе стороны, включая предков без указанного пола', () => {
  assert.equal(find('me', 'me')?.title, 'Это вы');
  assert.equal(find('me', 'dad')?.title, 'Ваш отец');
  assert.equal(find('me', 'mom')?.title, 'Ваша мать');
  assert.equal(find('mom', 'me')?.title, 'Ваша дочь');
  assert.equal(find('me', 'grandma')?.title, 'Ваша бабушка');
  assert.equal(find('me', 'great')?.title, 'Ваш прадедушка');
  assert.equal(find('great', 'me')?.title, 'Ваша правнучка');
  assert.equal(find('baby', 'grandma')?.side, 'По линии матери');
  assert.equal(find('cousin', 'grandma')?.side, 'По линии отца');
  assert.equal(find('me', 'mom')?.side, undefined);
});

test('выбирает ближайшего общего предка и восстанавливает путь от выбранного человека', () => {
  assert.equal(find('me', 'brother')?.title, 'Ваш брат');
  assert.equal(find('me', 'uncle')?.title, 'Ваш дядя');
  assert.equal(find('uncle', 'me')?.title, 'Ваша племянница');
  const cousin = find('me', 'cousin')!;
  assert.equal(cousin.title, 'Ваша двоюродная сестра');
  assert.equal(cousin.side, 'По линии матери');
  assert.deepEqual(cousin.path.map(p => p.id), ['me', 'mom', 'grandpa', 'uncle', 'cousin']);
  assert.equal(find('me', 'baby')?.title, 'Ваш двоюродный племянник');
  assert.equal(find('baby', 'me')?.title, 'Ваша двоюродная тётя');
  assert.equal(find('baby', 'mom')?.title, 'Ваша двоюродная бабушка');
  assert.equal(find('mom', 'baby')?.title, 'Ваш двоюродный внук');
  assert.deepEqual(cousin.path.map((_, i) => stepLabel(cousin.path, i)), ['Вы', 'Ваша мать', 'Её отец', 'Его сын', 'Его дочь']);
});

test('различает общих родителей и неполные данные', () => {
  const check = (child: Person) => kinship({...people, child}, 'me', 'child')?.title;
  assert.equal(check(person('child', 'male', 'dad', 'other')), 'Ваш единокровный брат');
  assert.equal(check(person('child', 'female', 'other', 'mom')), 'Ваша единоутробная сестра');
  assert.equal(check(person('child', 'female', 'dad')), 'Ваша сестра');
  assert.equal(check(person('child', undefined, 'dad')), 'Брат или сестра');
});

test('называет мужа и жену в карточках и цепочках родства', () => {
  assert.equal(find('mom', 'dad')?.title, 'Ваш муж');
  assert.equal(find('dad', 'mom')?.title, 'Ваша жена');
  assert.deepEqual(find('dad', 'grandpa')?.path.map(p => p.id), ['dad', 'mom', 'grandpa']);
  assert.equal(find('dad', 'grandpa')?.title, 'Отец вашей жены');
  const family = {
    ...people,
    dad: {...people.dad, mother: 'other'},
    other: {...people.other, children: ['dad']},
    grandpa: {...people.grandpa, children: ['mom']},
  };
  assert.equal(kinship(family, 'mom', 'other')?.title, 'Мать вашего мужа');
  const wife = kinship(family, 'other', 'mom')!;
  const husband = kinship(family, 'grandpa', 'dad')!;
  assert.equal(wife.title, 'Жена вашего сына');
  assert.equal(husband.title, 'Муж вашей дочери');
  assert.equal(stepLabel(wife.path, 2), 'Его жена');
  assert.equal(stepLabel(husband.path, 2), 'Её муж');
});

test('отличает детей от людей без известной связи', () => {
  assert.equal(find('mom', 'me')?.title, 'Ваша дочь');
  assert.equal(find('me', 'other'), undefined);
  assert.equal(find('missing', 'me'), undefined);
});
