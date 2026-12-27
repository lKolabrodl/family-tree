import {expect, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {AwardBadges, AwardList} from './Awards';
import {profile} from '../../tests/fixtures';

const award = {
  name: 'Медаль', date: 1980, reason: 'За труд', icon: '/assets/awards/medal.svg',
  documents: profile.photos, documentLabel: 'Грамота', link: 'https://example.org/award',
};

test('показывает основание награждения или подсказку и скрывает их по Escape и клику снаружи', async () => {
  const user = userEvent.setup();
  render(<AwardBadges awards={[award, {name: 'Орден', hint: 'Описание'}]} />);
  const medal = screen.getByRole('button', {name: 'Медаль'});
  await user.hover(medal);
  expect(medal).toHaveAccessibleDescription('За труд');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', {name: 'Орден'}));
  expect(screen.getByRole('tooltip')).toHaveTextContent('Описание');
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

test('показывает сведения о награде, источники и крупное изображение', async () => {
  render(<AwardList awards={[award, {name: 'Диплом'}]} />);
  const list = screen.getByRole('list', {name: 'Награды'});
  expect(list).toHaveTextContent('1980');
  expect(list).toHaveTextContent('За труд');
  expect(screen.getByRole('link', {name: 'Источник — Медаль'})).toHaveAttribute('href', award.link);
  expect(screen.getByRole('link', {name: 'Источники изображений'})).toHaveAttribute('href', '/assets/awards/sources.html');
  expect(screen.queryByRole('button', {name: 'Рассмотреть — Диплом'})).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', {name: 'Рассмотреть — Медаль'}));
  expect(screen.getByRole('img', {name: 'Медаль'})).toHaveAttribute('src', award.icon);
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть награду'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('в карточке и списке загружает отдельное изображение только после нажатия на значок', async () => {
  const user = userEvent.setup();
  const item = {...award, image: '/assets/awards/image/medal.jpg'};
  render(<><AwardBadges awards={[item]} /><AwardList awards={[item]} /></>);
  for (const name of ['Медаль', 'Рассмотреть — Медаль']) {
    const trigger = screen.getByRole('button', {name});
    expect(trigger.querySelector('img')).toHaveAttribute('src', award.icon);
    expect(document.querySelector('img[src="' + item.image + '"]')).toBeNull();
    await user.click(trigger);
    const large = screen.getByRole('img', {name: 'Медаль'});
    expect(large).toHaveAttribute('src', item.image);
    expect(screen.getByRole('dialog')).toHaveTextContent(award.reason);
    expect(screen.getByRole('link', {name: 'Образец из каталога'})).toHaveAttribute('href', '/assets/awards/sources.html#medal');
    fireEvent.error(large);
    expect(large).toHaveAttribute('src', award.icon);
    expect(screen.queryByRole('link', {name: 'Образец из каталога'})).not.toBeInTheDocument();
    fireEvent.error(large);
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить изображение');
    await user.click(screen.getByRole('button', {name: 'Закрыть награду'}));
  }
});

test('масштабирует документ и позволяет перелистнуть страницу с ошибкой', async () => {
  render(<AwardList awards={[award]} />);
  await userEvent.click(screen.getByRole('button', {name: 'Фото — Грамота — Медаль'}));
  const dialog = screen.getByRole('dialog', {name: 'Грамота — Медаль'});
  await userEvent.click(screen.getByRole('button', {name: 'Увеличить'}));
  const image = screen.getByRole('img', {name: 'В парке'});
  expect(image).toHaveClass('zoomed');
  fireEvent.error(image);
  expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить страницу документа');
  await userEvent.click(screen.getByRole('button', {name: 'Следующая страница'}));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('img', {name: 'Дома'})).toHaveAttribute('src', '/home.jpg');
  fireEvent.keyDown(dialog, {key: 'ArrowLeft'});
  expect(screen.getByText('1 / 3')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', {name: 'Закрыть документ'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
