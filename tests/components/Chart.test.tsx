import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Chart} from '../../src/components/Chart/Chart';
import {layout} from '../../src/layout';
import {ivan, tree} from './fixtures';

test('разделяет ветви родителей, выделяет корень и открывает выбранную карточку', async () => {
  const open = jest.fn();
  render(<Chart scene={layout(tree, 'anna', 2, false)} scale={1} open={open} />);
  expect(screen.getByText('По отцу')).toBeInTheDocument();
  expect(screen.getByText('По матери')).toBeInTheDocument();
  expect(screen.getByRole('button', {name: 'Анна Белова 1985'})).toHaveAttribute('data-focus', 'true');
  const father = screen.getByRole('button', {name: 'Иван Белов 1950 – 2020 · 2 награды'});
  expect(father).toHaveAttribute('data-focus', 'false');
  await userEvent.click(father);
  expect(open).toHaveBeenCalledWith(ivan);
});

test('сообщает об отсутствии предков для единственной анкеты', () => {
  render(<Chart scene={layout(tree, 'vera', 1, true)} scale={1} open={jest.fn()} />);
  expect(screen.getByText('Предки пока не указаны')).toBeInTheDocument();
  expect(screen.getByRole('button')).toHaveAccessibleName('Вера Орлова');
});
