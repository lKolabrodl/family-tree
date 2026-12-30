import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {App} from '../../App';
import {fetchMock, respondWith} from '../../api/load.mock';
import {anna, ivan, tree, vera} from '../../tests/fixtures';

beforeEach(() => {
  jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(850);
  jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(620);
});

afterEach(() => {
  history.replaceState(null, '', '/');
});

test('Подложка запрашивается только при открытии карты, возврат к дереву отменяет запрос', async () => {
  const user = userEvent.setup();
  respondWith({
    ...tree,
    places: {spb: {name: 'Санкт-Петербург', lat: 59.941, lon: 30.314}},
    people: {...tree.people, anna: {...anna, birthPlace: 'spb'}},
  });
  fetchMock.mockImplementationOnce((_, options) => new Promise<Response>((_, reject) => {
    options?.signal?.addEventListener('abort', () => reject(options.signal?.reason), {once: true});
  }));
  respondWith({features: []});
  render(<App />);
  const button = await screen.findByRole('button', {name: 'Карта'});
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await user.click(button);
  await screen.findByRole('region', {name: 'Карта семьи'});
  expect(fetchMock).toHaveBeenCalledTimes(3);
  const signal = fetchMock.mock.calls[1][1]?.signal;
  expect(fetchMock.mock.calls[2][1]?.signal).toBe(signal);
  expect(signal?.aborted).toBe(false);
  await user.click(screen.getByRole('button', {name: 'Древо'}));
  expect(signal?.aborted).toBe(true);
});

test('Близкие города на карте раскрываются по нажатию и снова образуют группу при отдалении', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/?view=map');
  respondWith({...tree, places: {
    spb: {name: 'Санкт-Петербург', lat: 59.941, lon: 30.314},
    pushkin: {name: 'Пушкин', lat: 59.722, lon: 30.416},
    north: {name: 'Архангельск', lat: 64.575, lon: 40.545},
  }, people: {
    anna: {...anna, residences: [{city: 'spb', to: 2019}, {city: 'pushkin', from: 2019}]},
    ivan: {...ivan, birthPlace: 'pushkin'},
    vera: {...vera, birthPlace: 'north'},
  }});
  respondWith({features: [], cities: []});
  respondWith({features: []});
  render(<App />);
  const map = within(await screen.findByRole('region', {name: 'Карта семьи'}));
  const group = /Приблизить 2 места .*Пушкин/;
  const city = 'Пушкин, 2 человека';
  const cluster = await map.findByRole('button', {name: group});
  expect(map.getByText('2')).toBe(cluster);
  await user.click(cluster);
  expect(screen.getByRole('heading', {name: '2 места рядом'})).toBeInTheDocument();
  expect(map.queryByRole('button', {name: group})).not.toBeInTheDocument();
  expect(map.getByRole('button', {name: 'Санкт-Петербург, 1 человек'})).toBeInTheDocument();
  await user.click(map.getByRole('button', {name: city}));
  expect(screen.getByText('с 2019 г.')).toBeInTheDocument();
  expect(screen.getByText('По месту рождения')).toBeInTheDocument();
  for (let i = 0; i < 4; i++) {
    await user.click(screen.getByRole('button', {name: 'Уменьшить'}));
  }
  expect(map.queryByRole('button', {name: city})).not.toBeInTheDocument();
  expect(map.getByRole('button', {name: group})).toBeInTheDocument();

  await user.click(screen.getByRole('button', {name: 'Все места'}));
  await user.type(screen.getByRole('searchbox', {name: 'Найти место'}), 'Пушкин{Enter}');
  expect(map.getByRole('button', {name: city})).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', {name: 'Все места'}));
  expect(screen.getByRole('searchbox', {name: 'Найти место'})).toHaveValue('');
  expect(map.getByRole('button', {name: group})).toBeInTheDocument();
});

test('Четыре близкие деревни раскрываются в отдельные метки, в том числе после ручного увеличения', async () => {
  const user = userEvent.setup();
  history.replaceState(null, '', '/?view=map');
  const places = {
    south: {name: 'Южная', lat: 60, lon: 30.03},
    west: {name: 'Западная', lat: 60.008, lon: 30.017},
    east: {name: 'Восточная', lat: 60.025, lon: 30.042},
    north: {name: 'Северная', lat: 60.045, lon: 30.002},
  };
  const residences = Object.keys(places).map(city => ({city}));
  respondWith({...tree, places, people: {...tree.people, anna: {...anna, residences}}});
  respondWith({features: [], cities: []});
  respondWith({features: []});
  render(<App />);
  const map = within(await screen.findByRole('region', {name: 'Карта семьи'}));
  await user.click(await map.findByRole('button', {name: /Приблизить 4 места/}));
  expect(screen.getByRole('heading', {name: '4 места рядом'})).toBeInTheDocument();
  for (const {name} of Object.values(places)) {
    expect(map.getByRole('button', {name: name + ', 1 человек'})).toBeInTheDocument();
  }

  await user.click(screen.getByRole('button', {name: 'Показать все места'}));
  for (let i = 0; i < 3; i++) {
    await user.click(screen.getByRole('button', {name: 'Увеличить'}));
  }
  await user.click(map.getByRole('button', {name: /Приблизить 2 места .*Южная/}));
  await user.click(map.getByRole('button', {name: 'Южная, 1 человек'}));
  expect(screen.getByRole('heading', {name: 'Южная'})).toBeInTheDocument();
});
