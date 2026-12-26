import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Header} from '../../src/components/Header/Header';
import {archive} from './fixtures';

const props = {
  demo: false, max: 5, depth: 2, selected: [],
  onSearch: jest.fn(), onFamilies: jest.fn(), onDepthChange: jest.fn(), onClear: jest.fn(),
};

test('переключает поколения и открывает поиск, фильтр, контакты и печать', async () => {
  const onAbout = jest.fn();
  const print = jest.spyOn(window, 'print').mockImplementation(() => {});
  render(<Header {...props} demo onAbout={onAbout} />);
  expect(screen.getByText('Пример')).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByRole('combobox', {name: 'Число поколений'}), '5 поколений');
  expect(props.onDepthChange).toHaveBeenCalledWith(5);

  await userEvent.click(screen.getByRole('button', {name: 'О проекте'}));
  await userEvent.click(screen.getByRole('button', {name: 'Найти человека'}));
  await userEvent.click(screen.getByRole('button', {name: 'Фамилии'}));
  await userEvent.click(screen.getByRole('button', {name: 'Печать'}));
  expect(onAbout).toHaveBeenCalledTimes(1);
  expect(props.onSearch).toHaveBeenCalledTimes(1);
  expect(props.onFamilies).toHaveBeenCalledTimes(1);
  expect(print).toHaveBeenCalledTimes(1);
});

test('для одного поколения блокирует выбор глубины и скрывает необязательные элементы', () => {
  render(<Header {...props} max={1} depth={1} />);
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.getByRole('option')).toHaveTextContent('1 поколение');
  expect(screen.queryByText('Пример')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', {name: 'О проекте'})).not.toBeInTheDocument();
});

test('при фильтрации показывает число людей, а для всего архива скрывает сброс', async () => {
  const groups = archive.families();
  const {rerender} = render(<Header {...props} selected={[groups[0]]} />);
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent(/Белов\s*2/);
  await userEvent.click(screen.getByRole('button', {name: 'Сбросить выбор фамилий'}));
  expect(props.onClear).toHaveBeenCalledTimes(1);

  rerender(<Header {...props} selected={groups} allCount={3} />);
  expect(screen.getByRole('status')).toHaveTextContent(/Все\s*3/);
  expect(screen.queryByRole('button', {name: 'Сбросить выбор фамилий'})).not.toBeInTheDocument();
});
