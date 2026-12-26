import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import {Overview} from '../../src/components/Overview/Overview';
import {layout} from '../../src/layout';
import {ivan, tree, vera} from './fixtures';

const props = {scene: layout(tree, 'anna', 2, false), depth: 2, w: 800, h: 500, width: 800, height: 500, x: 0, y: 0};

test('открывает карточки по клику, пробелу и Enter', () => {
  const open = jest.fn();
  render(<Overview {...props} open={open} />);
  expect(screen.getByLabelText('Дерево предков, 3 человек')).toBeInTheDocument();
  const father = screen.getByRole('button', {name: /Иван Белов/});
  const mother = screen.getByRole('button', {name: 'Вера Орлова'});
  expect(father).toHaveAttribute('tabindex', '0');
  fireEvent.keyDown(father, {key: 'ArrowLeft'});
  expect(open).not.toHaveBeenCalled();
  fireEvent.keyDown(father, {key: 'Enter'});
  fireEvent.keyDown(mother, {key: ' '});
  fireEvent.click(father);
  expect(open.mock.calls).toEqual([[ivan], [vera], [ivan]]);
});

test('при уменьшении убирает маленькие портреты из порядка фокуса и отсекает невидимые узлы', () => {
  const open = jest.fn();
  const {rerender} = render(<Overview {...props} width={30} height={30} open={open} />);
  expect(screen.getByRole('button', {name: /Анна Белова/})).toHaveAttribute('tabindex', '-1');
  expect(screen.queryByText('1985')).not.toBeInTheDocument();
  rerender(<Overview {...props} x={1000} open={open} />);
  expect(screen.queryAllByRole('button')).toHaveLength(0);
});
