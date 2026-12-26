import type {Tree, Person} from './tree.ts';
import {surnameHue, surnameNumbers} from './surnames.ts';
import type {CSSProperties} from 'react';

type Branch = 'father' | 'mother' | 'root' | 'relative';
export type Point = {x: number; y: number};
export type Node = Point & {person: Person; branch: Branch; key: string; row: number; hue?: number};
export type Link = {a: Node; b?: Node; child: Node};
type Pair = {a: Node; b: Node; children: Node[]};
export type Couple = Pair & {adjacent: boolean};
export type Heading = {text: string; branch: Branch; x: number; width: number};

export {generations} from './tree.ts';

export function familyStyle(hue?: number): CSSProperties {
  if (hue === undefined) return {'--wire': '#a7aca6', '--tint': '#eeeee9', '--accent': '#636c66'} as CSSProperties;
  return {'--hue': hue} as CSSProperties;
}

// Give each terminal ancestor one column. Missing branches take no space.
// The same ancestor on two paths has two positions but only one profile.
export function layout(tree: Tree & {selected?: ReadonlySet<number>; rows?: string[][]}, id: string, depth: number, small: boolean) {
  const nodes: Node[] = [],
    links: Link[] = [],
    headings: Heading[] = [];
  const couples: Couple[] = [];
  const pitch = small ? (tree.rows ? 128 : 106) : 272;
  const gap = tree.rows ? (small ? 193 : 233) : (small ? 174 : 205);
  const radius = small ? 32 : 49;
  const top = tree.rows ? (small ? 64 : 86) : (small ? 92 : 115);
  const height = top + (depth - 1) * gap + (small ? 124 : 143);
  let cols = 0;
  const root = tree.people[id];
  let surnames: Map<string, number> | undefined;
  function color(p: Person) {
    const index = p.surnameIndex ?? (surnames ??= surnameNumbers(tree.people, tree.surnames)).get(p.id)!;
    return tree.selected && !tree.selected.has(index) ? undefined : surnameHue(index);
  }
  function add(p: Person, row: number, branch: Branch, key: string): Node {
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
    const child = {person: p, x, y: top + gap * row, branch, key, row, hue: color(p)};
    if (parents.length) links.push({a: parents[0], b: parents[1], child});
    nodes.push(child);
    return child;
  }
  if (tree.rows) {
    const positions = new Map<string, Node>();
    for (const [row, ids] of tree.rows.entries()) {
      for (const key of ids) {
        const person = tree.people[key];
        const branch = key === id && ids.length === 1 ? 'root' : 'relative';
        const node: Node = {person, x: 0, y: top + gap * row, row, branch, key, hue: color(person)};
        positions.set(key, node);
        nodes.push(node);
      }
    }
    const pairs = new Map<string, Pair>();
    const partnersById = new Map<string, string[]>();
    function pair(left: Node, right: Node) {
      const [a, b] = left.key < right.key ? [left, right] : [right, left];
      const key = a.key + ':' + b.key;
      const existing = pairs.get(key);
      if (existing) return existing;
      const couple: Pair = {a, b, children: []};
      pairs.set(key, couple);
      for (const [person, partner] of [[a, b], [b, a]]) {
        if (!partnersById.has(person.key)) partnersById.set(person.key, []);
        partnersById.get(person.key)!.push(partner.key);
      }
      return couple;
    }
    for (const child of nodes) {
      const {father, mother, partners} = child.person;
      const dad = father && positions.get(father);
      const mom = mother && positions.get(mother);
      if (dad && mom && dad.row === mom.row && dad.row < child.row) {
        pair(dad, mom).children.push(child);
      } else {
        for (const parent of [dad, mom]) {
          if (parent && parent.row < child.row) links.push({a: parent, child});
        }
      }
      for (const key of partners ?? []) {
        const partner = positions.get(key);
        if (partner && partner.row === child.row && partner !== child) pair(child, partner);
      }
    }
    cols = placeRows(tree.rows, positions, partnersById, positions.get(id)?.row ?? 0, pitch);
    for (const {a, b, children} of pairs.values()) {
      const [left, right] = a.x < b.x ? [a, b] : [b, a];
      couples.push({a: left, b: right, children, adjacent: right.x - left.x <= pitch + 1});
    }
  } else add(root, depth - 1, 'root', 'r');
  return {nodes, links, couples, headings, width: cols * pitch, radius, height, pitch, small, filtered: !!tree.selected, focusId: id};
}

// Начинаем с поколения выбранного человека. Соседние поколения выравниваем
// по родителям или детям, оставляя не меньше одного места на каждый портрет.
function placeRows(rows: string[][], positions: Map<string, Node>, partners: Map<string, string[]>, start: number, pitch: number) {
  let left = 0, right = 0;
  const place = (row: number) => {
    const ids = rows[row];
    const targets = new Map<string, number>();
    for (const id of ids) {
      const p = positions.get(id)!.person;
      const relatives = row < start ? p.children ?? [] : [p.father, p.mother];
      const xs: number[] = [];
      for (const key of relatives) {
        const node = key && positions.get(key);
        if (node && node.row === row + Math.sign(start - row)) xs.push(node.x);
      }
      if (xs.length) targets.set(id, xs.reduce((sum, x) => sum + x, 0) / xs.length);
    }
    const order = orderRow(ids, positions, partners, targets);
    const center = order.reduce((sum, id) => sum + (targets.get(id) ?? 0), 0) / order.length;
    const first = center - (order.length - 1) / 2;
    for (const [i, id] of order.entries()) {
      positions.get(id)!.x = first + i;
    }
    left = Math.min(left, first);
    right = Math.max(right, first + order.length - 1);
  };
  for (let row = start; row >= 0; row--) {
    place(row);
  }
  for (let row = start + 1; row < rows.length; row++) {
    place(row);
  }
  for (const node of positions.values()) {
    node.x = (node.x - left + 0.5) * pitch;
  }
  return right - left + 1;
}

// Супругов перемещаем вместе. Если браков два, начинаем с края цепочки,
// чтобы общий супруг оказался посередине.
function partnerChains(ids: string[], partners: Map<string, string[]>) {
  const degree = (id: string) => partners.get(id)?.length ?? 0;
  const used = new Set<string>();
  const chains: string[][] = [];
  for (const start of [...ids.filter(id => degree(id) <= 1), ...ids]) {
    if (used.has(start)) continue;
    const members: string[] = [];
    let current: string | undefined = start;
    while (current !== undefined) {
      used.add(current);
      members.push(current);
      current = partners.get(current)?.find(id => !used.has(id));
    }
    chains.push(members);
  }
  return chains;
}

function orderRow(ids: string[], positions: Map<string, Node>, partners: Map<string, string[]>, targets: Map<string, number>) {
  const families = new Map<string, {members: string[]; year: number; target?: number}[]>();
  const hasParents = (p: Person) => (p.father && positions.has(p.father)) || (p.mother && positions.has(p.mother));
  for (const members of partnerChains(ids, partners)) {
    const people = members.map(id => positions.get(id)!.person);
    const lead = people.find(p => p.gender === 'male') ?? people[0];
    if (members.length === 2 && lead === people[1]) members.reverse();
    const year = lead.birthYear ?? Infinity;
    const target = targets.get(lead.id) ?? members.map(id => targets.get(id)).find(x => x !== undefined);
    const origin = hasParents(lead) ? lead : people.find(hasParents);
    const key = origin ? [origin.father, origin.mother].join(':') : lead.id;
    if (!families.has(key)) families.set(key, []);
    families.get(key)!.push({members, year, target});
  }

  // Ветви выравниваем по соседнему поколению, внутри семьи сортируем по старшинству.
  const branches = [...families.values()].map(group => {
    const xs = group.flatMap(pair => pair.target === undefined ? [] : [pair.target]);
    const target = xs.length ? xs.reduce((sum, x) => sum + x, 0) / xs.length : 0;
    group.sort((a, b) => a.year - b.year);
    return {target, year: group[0].year, members: group.flatMap(pair => pair.members)};
  });
  return branches.sort((a, b) => a.target - b.target || a.year - b.year).flatMap(branch => branch.members);
}

export type Scene = ReturnType<typeof layout>;
