import assert from 'node:assert/strict';
import {test} from 'node:test';
import {directoryFamily, directoryPerson, familySchema, manifest} from './schema.ts';

test('Анкета нормализует пробелы и однозначные даты, включая дату награждения', () => {
  const person = directoryPerson.parse({
    firstName: '  Анна  ', birthDate: '9.5.1920', deathDate: '29.2.2000', awards: [{name: ' Медаль ', date: '1.2.1945'}],
  });
  assert.equal(person.firstName, 'Анна');
  assert.equal(person.birthDate, '09.05.1920');
  assert.equal(person.deathDate, '29.02.2000');
  assert.deepEqual(person.awards, [{name: 'Медаль', date: '01.02.1945'}]);
  assert.equal(directoryPerson.safeParse({...person, deathDate: '29.2.1900'}).success, false);
});

test('Файл в папке семьи принимает суффикс, а в старом формате анкета требует явный ID', () => {
  const person = {firstName: 'Анна', suffix: '1950'};
  assert.ok(directoryPerson.safeParse(person).success);
  assert.equal(directoryPerson.safeParse({...person, id: 'anna'}).success, false);
  assert.equal(familySchema.safeParse({children: [person]}).success, false);
  assert.ok(familySchema.safeParse({children: [{id: 'anna', firstName: 'Анна'}]}).success);
});

test('В одном family.json можно совместить имя файла, ссылку по ID и встроенную анкету', () => {
  const family = {id: 'home', father: 'dad.json', mother: 'other-anna', children: [{firstName: 'Лев'}]};
  assert.deepEqual(directoryFamily.parse(family), family);
  assert.equal(directoryFamily.safeParse({...family, father: 'other/dad.json'}).success, false);
});

test('Манифест требует хотя бы одну семью и путь к family.json в папке первого уровня', () => {
  assert.ok(manifest.safeParse({families: ['Беловы 1/family.json']}).success);
  for (const families of [[], ['family.json'], ['a/b/family.json'], ['home/person.json']]) {
    assert.equal(manifest.safeParse({families}).success, false);
  }
});
