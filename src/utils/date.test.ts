import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ageInYears, isoDate, lifeDates, normalizeDates, years} from './date.ts';

const a = {id: 'a', firstName: 'Ира'};

test('Полные даты дают годы для дерева и сравнимые строки в формате ISO', () => {
  const person = {...a, birthDate: '31.12.1999', deathDate: '01.01.2000'};
  assert.equal(isoDate(person.deathDate), '2000-01-01');
  normalizeDates(person, 'family.json');
  assert.equal(years(person), '1999 – 2000');
});

test('Если нет года рождения, в дереве остаётся год смерти или пустая строка', () => {
  assert.equal(years({...a, deathYear: 2000}), '? – 2000');
  assert.equal(years(a), '');
});

test('При конфликте дат ошибка указывает файл и анкету', () => {
  const person = {...a, birthDate: '01.09.1944'};
  assert.throws(() => normalizeDates({...person, birthYear: 1943}, 'a.json'), /a\.json: у a не совпадают birthYear и birthDate/);
  assert.throws(() => normalizeDates({...person, deathDate: '31.08.1944'}, 'a.json'), /a\.json: у a дата смерти раньше даты рождения/);
});

test('Для родившихся 29 февраля в невисокосном году возраст меняется 1 марта', () => {
  const person = {...a, birthDate: '29.02.2000'};
  assert.equal(ageInYears(person, new Date(2023, 1, 28)), 22);
  assert.equal(ageInYears(person, new Date(2023, 2, 1)), 23);
  assert.equal(ageInYears(person, new Date(2024, 1, 29)), 24);
});

test('Возраст неизвестен без года рождения и до дня рождения', () => {
  const today = new Date(2020, 0, 1);
  assert.equal(ageInYears(a, today), undefined);
  assert.equal(ageInYears({...a, birthDate: '02.01.2020'}, today), undefined);
  assert.equal(ageInYears({...a, birthDate: '01.01.2020'}, today), 0);
});

test('Возраст в карточке считается на день смерти или на текущую местную дату', () => {
  const person = {...a, birthDate: '12.11.2000'};
  const deceased = {...person, deathDate: '05.12.2020'};
  assert.equal(lifeDates(deceased), '12.11.2000 – 05.12.2020 (20 лет)');
  assert.equal(lifeDates({...person, deathDate: '11.11.2020'}), '12.11.2000 – 11.11.2020 (19 лет)');
  assert.equal(lifeDates({...person, deathDate: '12.11.2000'}), '12.11.2000 – 12.11.2000 (меньше года)');
  assert.equal(lifeDates(person, new Date(2022, 10, 11)), '12.11.2000 (21 год)');
  assert.equal(lifeDates(person, new Date(2022, 10, 12)), '12.11.2000 (22 года)');
  assert.equal(lifeDates(person, new Date(2012, 0, 1)), '12.11.2000 (11 лет)');
});

test('При неполных датах карточка показывает известные годы и пропускает неизвестный возраст', () => {
  assert.equal(lifeDates({...a, birthYear: 1917, deathYear: 2004}), '1917 – 2004 (87 лет)');
  assert.equal(lifeDates({...a, birthYear: 1996}, new Date(2026, 8, 1)), '1996 (30 лет)');
  assert.equal(lifeDates({...a, birthDate: '22.08.1940', deathYear: 2011}), '22.08.1940 – 2011 (71 год)');
  assert.equal(lifeDates({...a, deathYear: 2004}), '? – 2004');
  assert.equal(lifeDates(a), '');
});

test('Без даты смерти не показываем расчётный возраст от 100 лет, но сохраняем известный возраст на момент смерти', () => {
  const today = new Date(2026, 8, 7);
  assert.equal(lifeDates({...a, birthYear: 1794}, today), '1794');
  assert.equal(lifeDates({...a, birthDate: '07.09.1926'}, today), '07.09.1926');
  assert.equal(lifeDates({...a, birthDate: '08.09.1926'}, today), '08.09.1926 (99 лет)');
  assert.equal(lifeDates({...a, birthYear: 1900, deathYear: 2003}, today), '1900 – 2003 (103 года)');
});
