import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ZoomControls} from '../../src/components/ZoomControls/ZoomControls';

test('округляет масштаб до процентов, меняет его в обе стороны и вписывает дерево', async () => {
  const zoom = jest.fn();
  const fit = jest.fn();
  render(<ZoomControls showReset={false} reset={jest.fn()} zoom={zoom} scale={1.236} fit={fit} />);
  expect(screen.getByText('124%')).toBeInTheDocument();
  expect(screen.queryByRole('button', {name: 'К началу'})).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Увеличить'}));
  await userEvent.click(screen.getByRole('button', {name: 'Уменьшить'}));
  expect(zoom).toHaveBeenNthCalledWith(1, 1.25);
  expect(zoom).toHaveBeenNthCalledWith(2, 0.8);
  await userEvent.click(screen.getByRole('button', {name: 'Показать целиком'}));
  expect(fit).toHaveBeenCalledTimes(1);
});

test('возврат к началу восстанавливает исходное дерево', async () => {
  const reset = jest.fn();
  render(<ZoomControls showReset reset={reset} zoom={jest.fn()} scale={1} fit={jest.fn()} />);
  await userEvent.click(screen.getByRole('button', {name: 'К началу'}));
  expect(reset).toHaveBeenCalledTimes(1);
});
