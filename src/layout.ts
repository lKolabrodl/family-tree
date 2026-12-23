import {familyNumbers, type Tree, type Person} from './tree.ts';
import type {CSSProperties} from 'react';

type Branch = 'father' | 'mother' | 'root';
export type Point = {x: number; y: number};
export type Node = Point & {person: Person; branch: Branch; key: string; hue?: number};
export type Link = {a: Node; b?: Node; child: Node};
export type Heading = {text: string; branch: Branch; x: number; width: number};

export {generations} from './tree.ts';

export function familyStyle(hue?: number): CSSProperties {
  return {'--hue': hue} as CSSProperties;
}

// Give each terminal ancestor one column. Missing branches take no space.
// The same ancestor on two paths has two positions but only one profile.
export function layout(tree: Tree, id: string, depth: number, small: boolean) {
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
  const families = root.parentFamily === undefined ? familyNumbers(tree.people) : undefined;
  function add(p: Person, row: number, branch: Branch, key: string, hue?: number): Node {
    const parents: Node[] = [];
    if (row > 0) {
      const family = p.parentFamily ?? families?.get(p.id);
      // Step around the colour wheel by the golden angle to separate neighbouring families.
      const parentHue = family === undefined ? undefined : (165 + family * 222.492236) % 360;
      if (branch === 'root') hue = parentHue;
      for (const role of ['father', 'mother'] as const) {
        const target = p[role];
        if (!target) continue;
        const start = cols;
        parents.push(add(tree.people[target], row - 1, branch === 'root' ? role : branch, key + role[0], parentHue));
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
