import {afterEach, expect, test} from '@jest/globals';
import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {App} from '../../src/components/App/App';
import {fetchMock, respondWith} from './fetch';
import {ivan, tree} from './fixtures';

afterEach(() => {
  history.replaceState(null, '', '/');
});

test('загружает дерево, открывает поиск по / и возвращается к начальной ветви', async () => {
  const user = userEvent.setup();
  respondWith(tree);
  render(<App />);
  expect(screen.getByRole('status')).toHaveTextContent('Загружаем дерево');
  expect(fetchMock).toHaveBeenCalledWith('/archive/tree.json', {signal: expect.any(AbortSignal)});
  await screen.findByRole('region', {name: 'Дерево предков'});
  await user.keyboard('/');
  expect(screen.getByRole('searchbox')).toHaveFocus();
  await user.keyboard('Вера{Enter}');
  expect(location.hash).toBe('#vera');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByText('Предки пока не указаны')).toBeInTheDocument();

  await user.click(screen.getByRole('button', {name: 'К началу'}));
  expect(location.hash).toBe('');
  expect(screen.getByRole('button', {name: /Анна Белова/})).toBeInTheDocument();
});

test('применяет фильтр к дереву и возвращает скрытую ветвь после сброса', async () => {
  const user = userEvent.setup();
  respondWith(tree);
  render(<App />);
  await user.click(await screen.findByRole('button', {name: 'Фамилии'}));
  await user.type(screen.getByRole('searchbox'), 'Белов');
  await user.click(screen.getByRole('checkbox', {name: 'Белов'}));
  await user.click(screen.getByRole('button', {name: 'Показать · 2'}));
  const region = screen.getByRole('region', {name: 'Дерево по фамилиям'});
  expect(within(region).getAllByRole('button')).toHaveLength(2);
  expect(within(region).queryByRole('button', {name: 'Вера Орлова'})).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', {name: 'Сбросить выбор фамилий'}));
  expect(screen.getByRole('button', {name: 'Вера Орлова'})).toBeInTheDocument();
});

test('сохраняет глубину в адресе и обновляет дерево при навигации браузера', async () => {
  const oleg = {id: 'oleg', firstName: 'Олег'};
  respondWith({...tree, people: {...tree.people, ivan: {...ivan, father: 'oleg'}, oleg}});
  render(<App />);
  await screen.findByRole('button', {name: 'Олег'});
  await userEvent.selectOptions(screen.getByRole('combobox'), '2');
  expect(location.search).toBe('?depth=2');
  expect(screen.queryByRole('button', {name: 'Олег'})).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', {name: /Иван Белов/}));
  expect(new URL(location.href).searchParams.get('card')).toBe('ivan');
  expect(screen.getByRole('dialog')).toHaveAccessibleName('Иван Белов');
  history.replaceState(null, '', '/#ivan');
  fireEvent(window, new PopStateEvent('popstate'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', {name: 'Олег'})).toBeInTheDocument();
  expect(screen.queryByRole('button', {name: /Анна Белова/})).not.toBeInTheDocument();
});

test('открывает карточку по прямой ссылке, меняет её при переходе к родителю и сохраняет ветвь', async () => {
  history.replaceState(null, '', '/?card=anna#anna');
  respondWith(tree);
  render(<App />);
  const card = await screen.findByRole('dialog', {name: 'Анна Белова'});
  await userEvent.click(within(card).getByRole('button', {name: 'Вера Орлова'}));
  expect(location.search).toBe('?card=vera');
  expect(screen.getByRole('dialog', {name: 'Вера Орлова'})).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть'}));
  expect(location.search).toBe('');
  expect(location.hash).toBe('#anna');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('удаляет из ссылки неизвестную карточку, сохраняя глубину дерева', async () => {
  history.replaceState(null, '', '/?depth=2&card=missing');
  respondWith(tree);
  render(<App />);
  await screen.findByRole('region');
  expect(location.search).toBe('?depth=2');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('показывает ошибку архива и предлагает повторную загрузку', async () => {
  fetchMock.mockRejectedValueOnce(new Error('Архив недоступен'));
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Архив недоступен');
  expect(screen.getByRole('button', {name: 'Попробовать снова'})).toBeEnabled();
});

test('отменяет запрос при закрытии приложения', () => {
  fetchMock.mockReturnValueOnce(new Promise(() => {}));
  const {unmount} = render(<App />);
  const signal = fetchMock.mock.lastCall![1]!.signal!;
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});
