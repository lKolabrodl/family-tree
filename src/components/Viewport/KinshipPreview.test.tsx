import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {archive, ivan, tree, vera} from '../../tests/fixtures';
import {Library} from '../../utils/library';
import {Viewport} from './Viewport';

const props = {tree: archive.branch('anna', 2), archive, id: 'anna', depth: 2, open: jest.fn(), showReset: false, reset: jest.fn()};

async function showRelation(target: Element) {
  expect(fireEvent.contextMenu(target, {button: 2})).toBe(false);
  await userEvent.click(screen.getByRole('menuitem', {name: 'Показать связь'}));
  return screen.getByRole('region', {name: 'Связь на дереве'});
}

test('по правому клику показывает меню выбранного человека и открывает его карточку', async () => {
  const user = userEvent.setup();
  render(<Viewport {...props} />);
  const father = screen.getByRole('button', {name: /Иван Белов/});
  const mother = screen.getByRole('button', {name: /Вера Орлова/});
  await user.pointer({target: father, keys: '[MouseRight]'});
  const menu = screen.getByRole('menu', {name: 'Иван Белов'});
  expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
  expect(props.open).not.toHaveBeenCalled();
  await user.pointer({target: mother, keys: '[MouseRight]'});
  expect(screen.getByRole('menu', {name: 'Вера Орлова'})).toBeInTheDocument();
  await user.click(screen.getByRole('menuitem', {name: 'Показать карточку'}));
  expect(props.open).toHaveBeenCalledTimes(1);
  expect(props.open).toHaveBeenCalledWith(archive.person('vera'));
  expect(screen.queryByRole('menu')).toBeNull();
  expect(fireEvent.contextMenu(screen.getByRole('region', {name: 'Дерево предков'}))).toBe(true);
});

test('оставляет связь после ухода мыши и клика по цепочке, а первый клик по другому портрету только закрывает связь', async () => {
  const user = userEvent.setup();
  const {container} = render(<Viewport {...props} />);
  const father = screen.getByRole('button', {name: /Иван Белов/});
  const mother = screen.getByRole('button', {name: /Вера Орлова/});
  const tip = await showRelation(mother);
  expect(screen.queryByRole('menu')).toBeNull();
  await user.hover(father);
  await user.click(within(tip).getByText('Мать'));
  expect(tip).toHaveTextContent(/Начало пути.*Анна Белова.*Вера Орлова/);
  expect(mother).toHaveAttribute('aria-describedby', tip.id);
  expect(father).toHaveAttribute('data-path', 'false');
  expect(mother).toHaveAttribute('data-path', 'true');
  expect(container.querySelectorAll('path[data-path="true"]')).toHaveLength(1);
  await user.click(father);
  expect(tip).not.toBeInTheDocument();
  expect(container.querySelector('[data-path]')).toBeNull();
  expect(props.open).not.toHaveBeenCalled();
  await user.click(father);
  expect(props.open).toHaveBeenCalledWith(archive.person('ivan'));
});

test('учитывает «Это я» и людей вне видимой ветви, закрывает связь по крестику', async () => {
  const oleg = {id: 'oleg', firstName: 'Олег'};
  const data = new Library({...tree, people: {...tree.people, ivan: {...ivan, father: 'oleg'}, oleg}});
  render(<Viewport {...props} tree={data.branch('ivan', 2)} archive={data} id="ivan" me={data.person('anna')} />);
  const grandpa = screen.getByRole('button', {name: 'Олег'});
  expect(screen.queryByRole('button', {name: /Анна Белова/})).toBeNull();
  const tip = await showRelation(grandpa);
  expect(tip).toHaveTextContent(/Ваш дедушка.*По линии отца/);
  expect(screen.getByRole('list', {name: 'Цепочка родства'})).toHaveTextContent(/Вы.*Анна Белова.*Ваш отец.*Иван Белов.*Олег/);
  await userEvent.click(screen.getByRole('button', {name: 'Скрыть связь'}));
  expect(tip).not.toBeInTheDocument();
  expect(grandpa).toHaveFocus();
});

test('если предок виден в двух ветвях, проводит путь к портрету под курсором', async () => {
  const oleg = {id: 'oleg', firstName: 'Олег'};
  const people = {...tree.people, ivan: {...ivan, father: 'oleg'}, vera: {...vera, father: 'oleg'}, oleg};
  const data = new Library({...tree, people});
  render(<Viewport {...props} tree={data.branch('anna', 3)} archive={data} depth={3} />);
  const [left, right] = screen.getAllByRole('button', {name: 'Олег'});
  const tip = await showRelation(right);
  expect(tip).toHaveTextContent(/Дедушка.*По линии матери.*Анна Белова.*Вера Орлова.*Олег/);
  expect(left).toHaveAttribute('data-path', 'false');
  expect(right).toHaveAttribute('data-path', 'true');
});

test('сохраняет путь при перетаскивании и масштабировании, закрывает по клику вне дерева', async () => {
  const user = userEvent.setup();
  render(<Viewport {...props} />);
  const target = screen.getByRole('button', {name: /Иван Белов/});
  const tip = await showRelation(target);
  fireEvent.wheel(target, {deltaY: -120});
  await user.pointer([
    {target, keys: '[MouseLeft>]', coords: {x: 10, y: 10}},
    {target, coords: {x: 70, y: 10}},
    {target, keys: '[/MouseLeft]'},
  ]);
  expect(tip).toBeInTheDocument();
  expect(props.open).not.toHaveBeenCalled();
  await user.click(document.body);
  expect(tip).not.toBeInTheDocument();
});

test('открывает меню с клавиатуры и возвращает фокус по Escape', async () => {
  const user = userEvent.setup();
  render(<Viewport {...props} />);
  const target = screen.getByRole('button', {name: /Иван Белов/});
  target.focus();
  await user.keyboard('{Shift>}{F10}{/Shift}');
  expect(screen.getByRole('menuitem', {name: 'Показать карточку'})).toHaveFocus();
  await user.keyboard('{ArrowDown}{Enter}');
  expect(screen.getByRole('region', {name: 'Связь на дереве'})).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(target).toHaveFocus();
  await user.keyboard('{ContextMenu}{Escape}');
  expect(screen.queryByRole('menu')).toBeNull();
  expect(target).toHaveFocus();
});

test('в SVG-обзоре переключается на другого человека и сообщает об отсутствии связи', async () => {
  const others = Array.from({length: 21}, (_, i) => ({id: String(i), firstName: 'Имя' + i, lastName: 'Белов'}));
  const data = new Library({...tree, people: {...tree.people, ...Object.fromEntries(others.map(p => [p.id, p]))}});
  render(<Viewport {...props} tree={data.branch('anna', 2, data.allSurnames)} archive={data} />);
  const overview = screen.getByLabelText('Дерево по фамилиям, 24 человек');
  const father = within(overview).getByRole('button', {name: /Иван Белов/});
  const first = await showRelation(father);
  expect(first).toHaveTextContent(/Отец.*Анна Белова.*Иван Белов/);
  expect(father).toHaveAttribute('data-path', 'true');
  const second = await showRelation(within(overview).getByRole('button', {name: 'Имя1 Белов'}));
  expect(first).not.toBeInTheDocument();
  expect(second).toHaveTextContent('Связь пока не найдена');
  expect(overview.querySelector('[data-path]')).toBeNull();
  await userEvent.click(overview);
  expect(second).not.toBeInTheDocument();
});
