import {expect, jest, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Story} from './Story';
import {profile} from '../../tests/fixtures';

test('открывает фотографию из альбома по имени файла из Markdown', async () => {
  const enlarge = jest.fn();
  const story = '## Лето\n\n![Наш дом](at%20home.jpg) ![Нет снимка](unknown.jpg)';
  render(<Story profile={{...profile, story}} enlarge={enlarge} openDocument={jest.fn()} />);

  expect(screen.getByRole('heading', {name: 'Лето'})).toBeInTheDocument();
  expect(screen.getByRole('img', {name: 'Наш дом'})).toHaveAttribute('src', '/home.jpg');
  expect(screen.getByText('Нет снимка')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Увеличить фото Наш дом'}));
  expect(enlarge).toHaveBeenCalledWith(1);
});

test('берёт подпись из альбома и пропускает некорректно закодированный путь', () => {
  const story = '![](park.jpg) ![Ошибка](%FF.jpg)';
  render(<Story profile={{...profile, story}} enlarge={jest.fn()} openDocument={jest.fn()} />);
  expect(screen.getByRole('button')).toHaveAccessibleName('Увеличить фото В парке');
  expect(screen.queryByText('Ошибка')).not.toBeInTheDocument();
});

test('оставляет ссылки HTTP(S), пропускает HTML и выводит текст локальных ссылок', () => {
  const story = '[Архив](https://example.org) [Файл](file.txt) <img src="/extra.jpg">';
  render(<Story profile={{...profile, story}} enlarge={jest.fn()} openDocument={jest.fn()} />);

  expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.org');
  expect(screen.getByRole('article')).toHaveTextContent('Файл');
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
