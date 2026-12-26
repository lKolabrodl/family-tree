import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Viewport} from '../../src/components/Viewport/Viewport';
import {archive, tree} from './fixtures';
import {library} from '../../src/library';

const branch = archive.branch('anna', 2);

test('управляет масштабом с клавиатуры, колесом и кнопками', async () => {
  render(<Viewport tree={branch} id="anna" depth={2} open={jest.fn()} showReset={false} reset={jest.fn()} />);
  const region = screen.getByRole('region', {name: 'Дерево предков'});
  const scale = screen.getByRole('status');
  expect(scale).toHaveTextContent('100%');
  fireEvent.keyDown(region, {key: '+'});
  expect(scale).toHaveTextContent('120%');
  fireEvent.keyDown(region, {key: '0'});
  expect(scale).toHaveTextContent('100%');
  fireEvent.wheel(region, {deltaY: -100});
  expect(scale).toHaveTextContent('122%');
  await userEvent.click(screen.getByRole('button', {name: 'Показать целиком'}));
  expect(scale).toHaveTextContent('100%');
});

test('после перетаскивания не открывает карточку до нового нажатия', async () => {
  const user = userEvent.setup();
  const open = jest.fn();
  render(<Viewport tree={branch} id="anna" depth={2} open={open} showReset={false} reset={jest.fn()} />);
  const target = screen.getByRole('button', {name: /Анна Белова/});
  await user.pointer([
    {target, keys: '[MouseLeft>]', coords: {x: 10, y: 20}},
    {target, coords: {x: 60, y: 20}},
    {target, keys: '[/MouseLeft]'},
  ]);
  expect(open).not.toHaveBeenCalled();
  await user.click(target);
  expect(open).toHaveBeenCalledWith(branch.people.anna);
});

test('для 24 человек включает SVG-обзор и открывает анкеты из него', () => {
  const open = jest.fn();
  const people = Array.from({length: 24}, (_, i) => ({id: String(i), firstName: 'Имя' + i, lastName: 'Белов'}));
  const data = library({...tree, rootId: '0', people: Object.fromEntries(people.map(p => [p.id, p]))});
  const filtered = data.branch('0', 1, data.allSurnames);
  render(<Viewport tree={filtered} id="0" depth={filtered.depth} open={open} showReset reset={jest.fn()} />);
  expect(screen.getByLabelText('Дерево по фамилиям, 24 человек')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', {name: 'Имя5 Белов'}));
  expect(open).toHaveBeenCalledWith(data.person('5'));
});
