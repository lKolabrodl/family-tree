import {expect, jest, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Slide} from '../../src/components/Slide/Slide';
import {profile} from './fixtures';

test('листит по кругу и подставляет имя человека при отсутствии подписи', async () => {
  const select = jest.fn();
  render(<Slide profile={profile} index={2} select={select} />);
  expect(screen.getByRole('img', {name: 'Анна Белова'})).toHaveAttribute('src', '/lake.jpg');
  expect(screen.getByText('3 / 3')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', {name: 'Следующее фото'}));
  expect(select).toHaveBeenLastCalledWith(0);
  await userEvent.click(screen.getByRole('button', {name: 'Предыдущее фото'}));
  expect(select).toHaveBeenLastCalledWith(1);
});

test('после ошибки загрузки показывает следующий снимок', () => {
  const select = jest.fn();
  const {rerender} = render(<Slide profile={profile} index={0} select={select} />);
  fireEvent.error(screen.getByRole('img'));
  expect(screen.getByText('Фото не загрузилось')).toBeInTheDocument();

  rerender(<Slide profile={profile} index={1} select={select} />);
  expect(screen.getByRole('img', {name: 'Дома'})).toHaveAttribute('src', '/home.jpg');
  expect(screen.queryByText('Фото не загрузилось')).not.toBeInTheDocument();
});

test('различает горизонтальный свайп и вертикальную прокрутку', () => {
  const select = jest.fn();
  render(<Slide profile={profile} index={0} select={select} />);
  const image = screen.getByRole('img');
  const swipe = (clientX: number, clientY: number) => {
    fireEvent.touchStart(image, {touches: [{clientX: 100, clientY: 100}]});
    fireEvent.touchEnd(image, {touches: [], changedTouches: [{clientX, clientY}]});
  };
  swipe(40, 200);
  fireEvent.touchStart(image, {touches: [{clientX: 100, clientY: 100}]});
  fireEvent.touchCancel(image);
  fireEvent.touchEnd(image, {touches: [], changedTouches: [{clientX: 0, clientY: 100}]});
  expect(select).not.toHaveBeenCalled();
  swipe(40, 105);
  expect(select).toHaveBeenLastCalledWith(1);
  swipe(160, 105);
  expect(select).toHaveBeenLastCalledWith(2);
});
