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
    const parents: Relatives = new Map();
    for (const child of nodes) {
      const {father, mother, partners} = child.person;
      const dad = father && positions.get(father);
      const mom = mother && positions.get(mother);
      parents.set(child, [dad, mom].filter((p): p is Node => !!p && p.row === child.row - 1));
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
    cols = placeRows(tree.rows, positions, partnersById, parents, pitch);
    for (const {a, b, children} of pairs.values()) {
      const [left, right] = a.x < b.x ? [a, b] : [b, a];
      couples.push({a: left, b: right, children, adjacent: right.x - left.x <= pitch + 1});
    }
  } else add(root, depth - 1, 'root', 'r');
  return {nodes, links, couples, headings, width: cols * pitch, radius, height, pitch, small, filtered: !!tree.selected, focusId: id};
}

type Household = {members: Node[]; year: number};
type Relatives = Map<Node, Node[]>;

// Если две ветви сходятся у потомков, оставляем их рядом и в этом ряду.
// Одна семья может соединять сразу несколько таких ветвей.
function groupBranches(households: Household[], descendants: Household[][], parents: Relatives) {
  const groups = new Map<Node, Set<Household>>();
  for (const household of households) {
    const group = new Set([household]);
    for (const member of household.members) {
      groups.set(member, group);
    }
  }
  for (const branch of descendants) {
    const ancestors = branch.flatMap(h => h.members.flatMap(n => parents.get(n)!));
    if (ancestors.length < 2) continue;
    let joined = groups.get(ancestors[0])!;
    for (const parent of ancestors) {
      let group = groups.get(parent)!;
      if (group === joined) continue;
      if (group.size > joined.size) [group, joined] = [joined, group];
      for (const household of group) {
        joined.add(household);
        for (const member of household.members) {
          groups.set(member, joined);
        }
      }
    }
  }
  return Array.from(new Set(groups.values()), group => [...group]);
}

function average(xs: number[], fallback = 0) {
  return xs.length ? xs.reduce((sum, x) => sum + x, 0) / xs.length : fallback;
}

// Супругов из разных ветвей ставим в том же порядке, что и их родителей.
function orderBranch(households: Household[], parents: Relatives) {
  households.sort((a, b) => a.members[0].x - b.members[0].x);
  const anchored = households.flatMap((household, index) => {
    const origins = household.members.map(n => parents.get(n)!).filter(ps => ps.length).map(ps => average(ps.map(p => p.x)));
    if (!origins.length) return [];
    if (origins[0] > origins.at(-1)!) household.members.reverse();
    return [{index, household, target: average(origins)}];
  });
  if (!anchored.length) {
    const target = average(households.flatMap(h => h.members.map(n => n.x)));
    return {target, year: households[0].year, households};
  }

  // Семьи без видимых родителей сохраняют места, найденные по детям.
  const slots = anchored.map(f => f.index);
  anchored.sort((a, b) => a.target - b.target);
  anchored.forEach((f, i) => households[slots[i]] = f.household);
  return {target: average(anchored.map(f => f.target)), year: anchored[0].household.year, households};
}

function placeRows(rows: string[][], positions: Map<string, Node>, partners: Map<string, string[]>, parents: Relatives, pitch: number) {
  const children: Relatives = new Map();
  for (const [child, relatives] of parents) {
    for (const parent of relatives) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(child);
    }
  }

  // Снизу вверх намечаем порядок по детям для ветвей без видимых родителей.
  const levels: Household[][][] = [];
  for (let row = rows.length - 1; row >= 0; row--) {
    const households = partnerChains(rows[row], partners).map(ids => {
      const members = ids.map(id => positions.get(id)!);
      const lead = members.find(n => n.person.gender === 'male') ?? members[0];
      if (members.length === 2 && lead === members[1]) members.reverse();
      const target = average(members.flatMap(n => children.get(n) ?? []).map(n => n.x));
      return {members, year: lead.person.birthYear ?? Infinity, target};
    });
    levels[row] = groupBranches(households, levels[row + 1] ?? [], parents);
    households.sort((a, b) => a.target - b.target || a.year - b.year);
    setOrder(households, rows[row].length);
  }

  // Сверху вниз расставляем семьи по родителям, при равенстве — по старшинству.
  const ordered = levels.map((branches, row) => {
    const groups = branches.map(branch => orderBranch(branch, parents));
    groups.sort((a, b) => a.target - b.target || a.year - b.year);
    const households = groups.flatMap(group => group.households);
    setOrder(households, rows[row].length);
    return households;
  });

  const cols = Math.max(...rows.map(ids => ids.length));
  const widest = rows.findIndex(ids => ids.length === cols);
  for (let row = widest; row >= 0; row--) {
    alignRow(ordered[row], children, cols);
  }
  for (let row = widest + 1; row < rows.length; row++) {
    alignRow(ordered[row], parents, cols);
  }
  for (const node of positions.values()) {
    node.x = (node.x + 0.5) * pitch;
  }
  return cols;
}

function setOrder(households: Household[], size: number) {
  let x = (1 - size) / 2;
  for (const {members} of households) {
    for (const node of members) {
      node.x = x++;
    }
  }
}

// От самого широкого ряда выравниваем соседние поколения по их родным.
// Сдвиги вправо от плотной расстановки не должны убывать, иначе портреты
// наложатся. При конфликте сдвигаем соседние семьи вместе на среднее расстояние.
function alignRow(households: Household[], relatives: Relatives, cols: number) {
  const nodes = households.flatMap(h => h.members);
  const space = cols - nodes.length;
  const blocks: {start: number; shift: number; weight: number}[] = [];
  let start = 0;
  for (const {members} of households) {
    const offsets = members.flatMap((n, i) => (relatives.get(n) ?? []).map(r => r.x - start - i));
    const block = {start, shift: average(offsets, space / 2), weight: offsets.length || 1};
    while (blocks.length && blocks.at(-1)!.shift > block.shift) {
      const left = blocks.pop()!;
      block.start = left.start;
      block.shift = (left.shift * left.weight + block.shift * block.weight) / (left.weight + block.weight);
      block.weight += left.weight;
    }
    blocks.push(block);
    start += members.length;
  }
  for (const [i, block] of blocks.entries()) {
    const shift = Math.min(space, Math.max(0, block.shift));
    const end = blocks[i + 1]?.start ?? nodes.length;
    for (let j = block.start; j < end; j++) {
      nodes[j].x = j + shift;
    }
  }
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

export type Scene = ReturnType<typeof layout>;
