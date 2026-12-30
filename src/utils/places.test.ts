import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {IPerson} from './tree.ts';
import {clusterPlaces, collectPlaces, countResidents, hasPlace, periodLabel, residences} from './places.ts';

const cities = {
  spb: {name: 'Санкт-Петербург', lat: 59.941, lon: 30.314},
  pushkin: {name: 'Пушкин', lat: 59.722, lon: 30.416},
  moscow: {name: 'Москва', lat: 55.754, lon: 37.614},
};
const anna: IPerson = {id: 'anna', firstName: 'Анна', birthYear: 1985, birthPlace: 'spb'};
const ivan: IPerson = {id: 'ivan', firstName: 'Иван', birthPlace: 'pushkin'};

test('Без периодов берём место рождения, без города пропускаем анкету', () => {
  const expected = [{city: 'spb', from: 1985, to: undefined}];
  assert.deepEqual(residences(anna), expected);
  assert.deepEqual(residences({...anna, residences: []}), expected);
  const unknown = {...anna, birthPlace: undefined};
  assert.equal(hasPlace(unknown), false);
  assert.deepEqual(collectPlaces(cities, [unknown]), []);
});

test('Повторные периоды хранятся в одной строке. Город рождения не дописывается к явному списку', () => {
  const ilya = {id: 'ilya', firstName: 'Илья', birthPlace: 'moscow', residences: [
    {city: 'spb', from: 2020}, {city: 'pushkin', from: 2005, to: 2020}, {city: 'spb', to: 2005},
  ]};
  const places = collectPlaces(cities, [anna, ivan, ilya]);
  assert.deepEqual(places.map(p => [p.id, p.residents.length]), [['spb', 2], ['pushkin', 2]]);
  assert.equal(countResidents(places), 3);
  const resident = places[0].residents.find(p => p.person === ilya)!;
  assert.deepEqual(resident.periods.map(periodLabel), ['по 2005 г.', 'с 2020 г.']);
});

test('Петербург и Пушкин разделяются при приближении и снова объединяются при отдалении', () => {
  const places = collectPlaces(cities, [anna, ivan]);
  const project = (scale: number) => clusterPlaces(places, p => p.id === 'spb' ? {x: 0, y: 0} : {x: 5 * scale, y: 16 * scale});
  assert.deepEqual(project(1), [{x: 2.5, y: 8, places}]);
  assert.deepEqual(project(4).map(c => c.places), [[places[0]], [places[1]]]);
  assert.deepEqual(project(1)[0].places, places);
  assert.equal(project(0).length, 1);
});

test('Круглые метки по диагонали объединяются только при пересечении', () => {
  const places = collectPlaces(cities, [anna, ivan]);
  const groups = (offset: number) => clusterPlaces(places, p => p.id === 'spb' ? {x: 0, y: 0} : {x: offset, y: offset});
  assert.equal(groups(32).length, 2);
  assert.equal(groups(30).length, 1);
});

test('После объединения проверяем, помещается ли рядом с третьим городом более широкая общая метка', () => {
  const places = collectPlaces(cities, [anna, ivan, {id: 'olga', firstName: 'Ольга', birthPlace: 'moscow'}]);
  const positions = new Map([['spb', 0], ['pushkin', 65], ['moscow', 10]]);
  const groups = clusterPlaces(places, p => ({x: positions.get(p.id)!, y: 0}));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].x, 25);
  assert.equal(groups[0].places.length, 3);
});
