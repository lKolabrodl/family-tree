import {expect, test} from '@jest/globals';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Documents} from './Documents';

test('ищет по подписи и имени файла, в просмотре листает только найденные сканы', async () => {
  const user = userEvent.setup();
  const pages = Array.from({length: 10}, (_, i) => ({
    file: 'Лист-' + i + '.jpg', caption: i < 2 ? 'Семён ' + i : 'Выписка ' + i, url: '/' + i, thumbnail: '/thumb-' + i,
  }));
  render(<Documents pages={pages} />);
  const input = screen.getByRole('searchbox', {name: 'Поиск по документам'});
  const list = within(screen.getByRole('list'));
  await user.type(input, 'семен');
  expect(list.getAllByRole('button')).toHaveLength(2);
  await user.click(list.getByRole('button', {name: 'Семён 1'}));
  expect(screen.getByRole('dialog')).toHaveTextContent('2 / 2');
  screen.getByRole('button', {name: 'Закрыть документ'}).focus();
  await user.keyboard('{ArrowRight}');
  expect(screen.getByRole('img', {name: 'Семён 0'})).toHaveAttribute('src', '/0');
  await user.click(screen.getByRole('button', {name: 'Закрыть документ'}));
  await user.clear(input);
  await user.type(input, 'лист-5');
  expect(list.getByRole('button')).toHaveTextContent('Выписка 5');
  await user.type(input, '0');
  expect(screen.getByRole('status')).toHaveTextContent('Документы не найдены');
});
