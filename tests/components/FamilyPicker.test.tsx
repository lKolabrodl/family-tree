import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {FamilyPicker} from '../../src/components/FamilyPicker/FamilyPicker';
import {archive} from './fixtures';

test('сохраняет выбор при поиске и применяет его только после подтверждения', async () => {
  const apply = jest.fn();
  const selected = new Set<number>();
  render(<FamilyPicker archive={archive} selected={selected} apply={apply} choose={jest.fn()} />);
  await userEvent.click(screen.getByRole('button', {name: /Остальное/}));
  await userEvent.click(screen.getByRole('checkbox', {name: 'Белов'}));
  const input = screen.getByRole('searchbox');
  await userEvent.type(input, 'Серов');
  expect(screen.getByRole('status')).toHaveTextContent('Фамилия не найдена');
  await userEvent.clear(input);
  await userEvent.type(input, 'Белова');
  expect(screen.getByRole('checkbox', {name: 'Белов'})).toBeChecked();
  expect(selected.size).toBe(0);
  expect(apply).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', {name: 'Показать · 2'}));
  expect(apply).toHaveBeenCalledWith(new Set([archive.person('ivan')!.surnameIndex]));
});

test('при снятии всех галочек показывает весь архив', async () => {
  const apply = jest.fn();
  render(<FamilyPicker archive={archive} selected={archive.allSurnames} apply={apply} choose={jest.fn()} />);
  await userEvent.click(screen.getByRole('button', {name: 'Снять галочки'}));
  await userEvent.click(screen.getByRole('button', {name: 'Показать · 3'}));
  expect(apply).toHaveBeenCalledWith(archive.allSurnames);
});

test('раскрывает состав семьи и открывает дерево родственника', async () => {
  const choose = jest.fn();
  render(<FamilyPicker archive={archive} selected={new Set()} apply={jest.fn()} choose={choose} />);
  await userEvent.type(screen.getByRole('searchbox'), 'Орл');
  const members = screen.getByRole('button', {name: 'Состав семьи — Орлова, 1'});
  await userEvent.click(members);
  expect(members).toHaveAttribute('aria-expanded', 'true');
  await userEvent.click(screen.getByRole('button', {name: 'Вера Орлова'}));
  expect(choose).toHaveBeenCalledWith('vera');
});
