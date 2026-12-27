import {expect, test} from '@jest/globals';
import {render} from '@testing-library/react';
import {Connection, CoupleConnection} from './Connection';
import type {INode} from '../../utils/layout';
import {anna, ivan, vera} from '../../tests/fixtures';

const a: INode = {key: 'a', person: ivan, x: 50, y: 50, row: 0, branch: 'father'};
const b: INode = {key: 'b', person: vera, x: 250, y: 50, row: 0, branch: 'mother'};
const child: INode = {key: 'c', person: anna, x: 150, y: 300, row: 1, branch: 'root'};
const project = ({x, y}: INode) => ({cx: x, cy: y, r: 20, end: y + 100});

test('линию от одного родителя ведёт от подписи до верхнего края узла ребёнка', () => {
  const {container} = render(<svg><Connection link={{a, child}} radius={20} small={false} /></svg>);
  expect(container.querySelector('path')?.getAttribute('d')).toMatch(/^M50 167C.* 150 265$/);
  expect(container.querySelector('rect')).toBeNull();
});

test('соединяет двух родителей и отмечает точку ответвления к ребёнку', () => {
  const {container} = render(<svg><Connection link={{a, b, child}} radius={20} small /></svg>);
  expect(container.querySelector('path')).toHaveAttribute('d', 'M77 50H223 M150 50V265');
  expect(container.querySelector('rect')).toHaveAttribute('transform', 'rotate(45 150 50)');
});

test('для соседних супругов ведёт общую линию к детям', () => {
  const pair = {a, b, adjacent: true, children: [child]};
  const {container} = render(<svg><CoupleConnection pair={pair} project={project} /></svg>);
  const paths = container.querySelectorAll('path');
  expect(paths[0]).toHaveAttribute('d', 'M76 50H224M150 50V150');
  expect(paths[2]).toHaveAttribute('d', 'M150 150V265');
});

test('выделяет только нужную половину развилки и отличает пару от связи через ребёнка', () => {
  const pair = {a, b, adjacent: true, children: [child]};
  const renderPath = (steps: INode[]) => (
    <svg><CoupleConnection pair={pair} project={project} steps={new Map(steps.map((node, i) => [node, i]))} /></svg>
  );
  const {container, rerender} = render(renderPath([child, b]));
  const highlight = () => container.querySelector('.path-overlay')?.getAttribute('d');
  expect(highlight()).toBe('M224 50H150M150 50V150');
  rerender(renderPath([a, b]));
  expect(highlight()).toBe('M76 50H224');
  rerender(renderPath([a, child, b]));
  expect(highlight()).toBe('M76 50H224M150 50V150');
});

test('в обзоре обходит промежуточные портреты сверху, а подписи снизу', () => {
  const pair = {a, b, adjacent: false, children: [child]};
  const {container} = render(<svg><CoupleConnection pair={pair} project={project} overview /></svg>);
  const paths = container.querySelectorAll('path');
  expect(paths[0].getAttribute('d')).toMatch(/^M50 50V25H250V50M50 150C.*M250 150C/);
  expect(paths[1]).toHaveAttribute('d', 'M150 215V280');
});
