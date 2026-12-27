import {expect, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import {About} from './About';

test('показывает контакты автора и ссылку на исходный код проекта', () => {
  render(<About contact={{name: 'Ольга', telegram: 'family_tree', email: 'tree@example.org'}} />);

  expect(screen.getByText('Ольга')).toBeInTheDocument();
  const telegram = screen.getByRole('link', {name: /Telegram.*@family_tree/});
  expect(telegram).toHaveAttribute('href', 'https://t.me/family_tree');
  expect(telegram).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', {name: /Электронная почта/})).toHaveAttribute('href', 'mailto:tree@example.org');
  const github = screen.getByRole('link', {name: /Исходный код на GitHub/});
  expect(github).toHaveAttribute('href', 'https://github.com/lKolabrodl/family-tree');
  expect(github).toHaveAttribute('target', '_blank');
  expect(github).toHaveAttribute('rel', 'noopener noreferrer');
});
