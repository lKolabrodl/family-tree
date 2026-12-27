import {expect, jest, test} from '@jest/globals';
import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Card} from './Card';
import {Library} from '../../utils/library';
import {fetchMock, respondWith} from '../../api/load.mock';
import {anna, archive, ivan, profile, tree, vera} from '../../tests/fixtures';

test('показывает мужа и жену в разделе родных и в подписи о родстве', () => {
  const data = new Library({...tree, people: {
    anna,
    ivan: {...ivan, gender: 'male', partners: ['vera']},
    vera: {...vera, gender: 'female', partners: ['ivan']},
  }});
  const props = {archive: data, choose: jest.fn(), follow: jest.fn(), identify: jest.fn()};
  const {rerender} = render(<Card {...props} p={ivan} me={vera} />);
  expect(screen.getByRole('heading', {name: 'Жена'})).toBeInTheDocument();
  expect(screen.getByText('Ваш муж')).toBeInTheDocument();
  rerender(<Card {...props} p={vera} me={ivan} />);
  expect(screen.getByRole('heading', {name: 'Муж'})).toBeInTheDocument();
  expect(screen.getByText('Ваша жена')).toBeInTheDocument();
});

test('различает переход к родственнику и открытие дерева выбранного человека', async () => {
  const choose = jest.fn();
  const follow = jest.fn();
  render(<Card p={anna} archive={archive} choose={choose} follow={follow} identify={jest.fn()} />);
  expect(screen.getByRole('heading', {name: 'Анна Белова'})).toBeInTheDocument();
  expect(screen.getByRole('heading', {name: 'Родители'})).toBeInTheDocument();
  expect(screen.queryByRole('group', {name: 'Разделы карточки'})).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: /Иван Белов/}));
  expect(follow).toHaveBeenCalledWith(archive.person('ivan'));
  await userEvent.click(screen.getByRole('button', {name: 'Показать дерево'}));
  expect(choose).toHaveBeenCalledWith('anna');
});

test('загружает разделы и открывает фото из истории на нужном снимке альбома', async () => {
  const detail = {photos: profile.photos, story: '![Дом](at%20home.jpg)', awards: [{name: 'Диплом'}]};
  respondWith(detail);
  render(<Card p={{...anna, detail: '/anna.json'}} archive={archive} choose={jest.fn()} follow={jest.fn()} identify={jest.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('Загружаем данные карточки');
  expect(fetchMock).toHaveBeenCalledWith('/anna.json', {signal: expect.any(AbortSignal)});
  await userEvent.click(await screen.findByRole('button', {name: 'История'}));
  await userEvent.click(await screen.findByRole('button', {name: 'Увеличить фото Дом'}));
  const viewer = screen.getByRole('dialog', {name: 'Просмотр фотографий'});
  expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/home.jpg');
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть фото'}));
  await userEvent.click(screen.getByRole('button', {name: 'Фото'}));
  expect(screen.getByRole('button', {name: 'Фото 2', pressed: true})).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Награды'}));
  expect(screen.getByRole('list', {name: 'Награды'})).toHaveTextContent('Диплом');
});

test('открывает документы из истории и списка без пустой вкладки фото', async () => {
  const user = userEvent.setup();
  respondWith({photos: [], documents: profile.photos, story: '![Выписка](at%20home.jpg)'});
  render(<Card p={{...anna, detail: '/anna.json'}} archive={archive} choose={jest.fn()} follow={jest.fn()} identify={jest.fn()} />);
  const tab = await screen.findByRole('button', {name: 'Документы'});
  expect(tab).toHaveTextContent('Документы3');
  expect(screen.queryByRole('button', {name: 'Фото'})).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', {name: 'История'}));
  await user.click(await screen.findByRole('button', {name: 'Открыть документ Выписка'}));
  expect(screen.getByRole('dialog', {name: 'Документы'})).toHaveTextContent('2 / 3');
  expect(screen.getByRole('img', {name: 'Дома'})).toHaveAttribute('src', '/home.jpg');
  await user.click(screen.getByRole('button', {name: 'Закрыть документ'}));
  await user.click(tab);
  await user.click(screen.getByRole('button', {name: 'lake.jpg'}));
  expect(screen.getByRole('dialog')).toHaveTextContent('3 / 3');
  await user.click(screen.getByRole('button', {name: 'Следующая страница'}));
  expect(screen.getByRole('img', {name: 'В парке'})).toHaveAttribute('src', '/park.jpg');
});

test('при ошибке загрузки оставляет доступными родственников', async () => {
  fetchMock.mockRejectedValueOnce(new Error('Нет данных'));
  render(<Card p={{...anna, detail: '/anna.json'}} archive={archive} choose={jest.fn()} follow={jest.fn()} identify={jest.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Нет данных');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByRole('button', {name: 'Вера Орлова'})).toBeEnabled();
});
