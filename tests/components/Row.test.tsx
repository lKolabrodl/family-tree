import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Row} from '../../src/components/Row/Row';
import {ivan, vera} from './fixtures';

test('показывает полное имя с годами жизни и передаёт нажатие', async () => {
  const onClick = jest.fn();
  render(<Row p={{...ivan, patronymic: 'Олегович'}} onClick={onClick} />);
  await userEvent.click(screen.getByRole('button', {name: 'Иван Олегович Белов 1950 – 2020'}));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('для человека без дат в поиске показывает только имя', () => {
  render(<Row p={vera} search onClick={jest.fn()} />);
  expect(screen.getByRole('button')).toHaveAccessibleName('Вера Орлова');
});
