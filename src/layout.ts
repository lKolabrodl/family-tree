import type {Tree, Person} from './tree.ts';
import {surnameHue, surnameNumbers} from './surnames.ts';
import type {CSSProperties} from 'react';

type Branch = 'father' | 'mother' | 'root';
export type Point = {x: number; y: number};
export type Node = Point & {person: Person; branch: Branch; key: string; hue?: number};
export type Link = {a: Node; b?: Node; child: Node};
export type Heading = {text: string; branch: Branch; x: number; width: number};

export {generations} from './tree.ts';

export function familyStyle(hue?: number): CSSProperties {
  if (hue === undefined) return {'--wire': '#a7aca6', '--tint': '#eeeee9', '--accent': '#636c66'} as CSSProperties;
  return {'--hue': hue} as CSSProperties;
}

// Give each terminal ancestor one column. Missing branches take no space.
// The same ancestor on two paths has two positions but only one profile.
export function layout(tree: Tree & {selected?: ReadonlySet<number>}, id: string, depth: number, small: boolean) {
  const nodes: Node[] = [],
    links: Link[] = [],
    headings: Heading[] = [];
  const pitch = small ? 106 : 272;
  const gap = small ? 174 : 205;
  const radius = small ? 32 : 49;
  const top = small ? 92 : 115;
  const height = top + (depth - 1) * gap + (small ? 124 : 143);
  let cols = 0;
  const root = tree.people[id];
  let surnames: Map<string, number> | undefined;
  function add(p: Person, row: number, branch: Branch, key: string): Node {
    const index = p.surnameIndex ?? (surnames ??= surnameNumbers(tree.people)).get(p.id)!;
    const hue = tree.selected && !tree.selected.has(index) ? undefined : surnameHue(index);
    const parents: Node[] = [];
    if (row > 0) {
      for (const role of ['father', 'mother'] as const) {
        const target = p[role];
        if (!target || !tree.people[target]) continue;
        const start = cols;
        parents.push(add(tree.people[target], row - 1, branch === 'root' ? role : branch, key + role[0]));
        if (branch === 'root') {
          headings.push({
            branch: role,
            x: ((start + cols) * pitch) / 2,
            width: (cols - start) * pitch,
            text: role === 'father' ? 'По отцу' : 'По матери',
          });
        }
      }
    }
    const x = parents.length ? (parents[0].x + parents.at(-1)!.x) / 2 : (++cols - 0.5) * pitch;
    const child = {person: p, x, y: top + gap * row, branch, key, hue};
    if (parents.length) links.push({a: parents[0], b: parents[1], child});
    nodes.push(child);
    return child;
  }
  add(root, depth - 1, 'root', 'r');
  return {nodes, links, headings, width: cols * pitch, radius, height, pitch, small};
}

export type Scene = ReturnType<typeof layout>;
