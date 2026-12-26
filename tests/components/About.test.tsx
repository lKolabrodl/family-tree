import {expect, test} from '@jest/globals';
import {render, screen} from '@testing-library/react';
import {About} from '../../src/components/About/About';

test('показывает автора и ссылки для связи', () => {
  render(<About contact={{name: 'Ольга', telegram: 'family_tree', email: 'tree@example.org'}} />);

  expect(screen.getByText('Ольга')).toBeInTheDocument();
  const telegram = screen.getByRole('link', {name: /Telegram.*@family_tree/});
  expect(telegram).toHaveAttribute('href', 'https://t.me/family_tree');
  expect(telegram).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', {name: /Электронная почта/})).toHaveAttribute('href', 'mailto:tree@example.org');
});
