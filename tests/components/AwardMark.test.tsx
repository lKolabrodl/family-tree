import {expect, test} from '@jest/globals';
import {render} from '@testing-library/react';
import {AwardMark} from '../../src/components/AwardMark/AwardMark';

test('при радиусе от 20 пикселей заменяет точку медалью', () => {
  const {container, rerender} = render(<AwardMark radius={19} />);
  const mark = container.querySelector('svg');
  expect(mark).toHaveAttribute('aria-hidden', 'true');
  expect(mark).toHaveAttribute('viewBox', '0 0 36 36');
  expect(container.querySelector('path')).toBeNull();

  rerender(<AwardMark radius={20} />);
  expect(mark).toHaveAttribute('viewBox', '0 0 40 48');
  expect(container.querySelector('path')).toBeInTheDocument();
});
