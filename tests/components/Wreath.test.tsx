import {expect, test} from '@jest/globals';
import {render} from '@testing-library/react';
import {Wreath} from '../../src/components/Wreath/Wreath';

test('рисует две зеркальные ветви и скрывает украшение от скринридера', () => {
  const {container} = render(<Wreath />);
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  const branches = container.querySelectorAll('svg > g');
  expect(branches).toHaveLength(2);
  expect(branches[0]).toHaveAttribute('transform', 'scale(1 1)');
  expect(branches[1]).toHaveAttribute('transform', 'scale(-1 1)');
  expect(branches[0].childElementCount).toBeGreaterThan(1);
  expect(branches[0].childElementCount).toBe(branches[1].childElementCount);
});
