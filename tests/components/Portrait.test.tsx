import {expect, test} from '@jest/globals';
import {fireEvent, render, screen} from '@testing-library/react';
import {Portrait} from '../../src/components/Portrait/Portrait';
import {ivan} from './fixtures';

test('при ошибке заменяет фото иллюстрацией и пробует новое фото при смене адреса', () => {
  const {rerender} = render(<Portrait person={{...ivan, avatar: '/old.jpg'}} lazy />);
  const image = screen.getByAltText('');
  expect(image).toHaveAttribute('loading', 'lazy');
  expect(image).toHaveAttribute('src', '/old.jpg');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toMatch(/^\/assets\/avatars\/.+\.svg$/);

  rerender(<Portrait person={{...ivan, avatar: '/new.jpg'}} />);
  expect(image).toHaveAttribute('src', '/new.jpg');
});

test('в обзоре вписывает фото в круг заданного радиуса', () => {
  const {container} = render(<svg><Portrait person={{...ivan, avatar: '/ivan.jpg'}} radius={20} /></svg>);
  const image = container.querySelector('image');
  expect(image).toHaveAttribute('href', '/ivan.jpg');
  expect(image).toHaveAttribute('width', '36');
  expect(image).toHaveAttribute('clip-path', 'circle(50%)');
});
