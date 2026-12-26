import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Finder} from '../../src/components/Finder/Finder';
import {library} from '../../src/library';
import {archive, tree} from './fixtures';

test('находит человека по году и выбирает первый результат по Enter', async () => {
  const choose = jest.fn();
  render(<Finder archive={archive} choose={choose} />);
  const input = screen.getByRole('searchbox', {name: 'Поиск по семье'});
  await userEvent.type(input, '1950{Enter}');
  expect(screen.getByRole('button')).toHaveAccessibleName(/Иван Белов/);
  expect(choose).toHaveBeenCalledWith('ivan');
});

test('показывает сообщение при пустой выдаче и игнорирует Enter', async () => {
  const choose = jest.fn();
  render(<Finder archive={archive} choose={choose} />);
  await userEvent.type(screen.getByRole('searchbox'), 'Пётр{Enter}');
  expect(screen.getByText(/Никого не нашли/)).toBeInTheDocument();
  expect(choose).not.toHaveBeenCalled();
});

test('добавляет результаты по 30 и сбрасывает лимит при изменении запроса', async () => {
  const choose = jest.fn();
  const people = Array.from({length: 31}, (_, i) => ({id: String(i), firstName: 'Имя' + String(i).padStart(2, '0')}));
  const data = library({...tree, rootId: '0', people: Object.fromEntries(people.map(p => [p.id, p]))});
  render(<Finder archive={data} choose={choose} />);
  expect(screen.queryByRole('button', {name: 'Имя30'})).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Показать ещё'}));
  await userEvent.click(screen.getByRole('button', {name: 'Имя30'}));
  expect(choose).toHaveBeenCalledWith('30');

  await userEvent.type(screen.getByRole('searchbox'), 'Имя');
  expect(screen.queryByRole('button', {name: 'Имя30'})).not.toBeInTheDocument();
  expect(screen.getByRole('button', {name: 'Показать ещё'})).toBeInTheDocument();
});
