import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Album} from '../../src/components/Album/Album';
import {profile} from './fixtures';

test('выделяет текущую миниатюру и позволяет выбрать другой снимок или увеличить текущий', async () => {
  const select = jest.fn();
  const enlarge = jest.fn();
  render(<Album profile={profile} index={1} select={select} enlarge={enlarge} />);

  expect(screen.getByRole('button', {name: 'Фото 2', pressed: true})).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Увеличить фото'}));
  expect(enlarge).toHaveBeenCalledWith(1);
  await userEvent.click(screen.getByRole('button', {name: 'Фото 3', pressed: false}));
  expect(select).toHaveBeenCalledWith(2);
});

test('стрелка влево на первом фото переводит к последнему', async () => {
  const select = jest.fn();
  render(<Album profile={profile} index={0} select={select} enlarge={jest.fn()} />);
  screen.getByRole('button', {name: 'Фото 1'}).focus();
  await userEvent.keyboard('{ArrowLeft}');
  expect(select).toHaveBeenCalledWith(2);
});

test('для одного снимка скрывает миниатюры и кнопки перелистывания', () => {
  render(<Album profile={{...profile, photos: [profile.photos[0]]}} index={0} select={jest.fn()} enlarge={jest.fn()} />);
  expect(screen.getByRole('button')).toHaveAccessibleName('Увеличить фото');
});
