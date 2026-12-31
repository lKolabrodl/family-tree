import type {IHousehold, INode, IRelatives} from './layout.ts';

type IRow = IHousehold[];
type IEnd = {here: number; there: number};

/**
 * Уточняет исходный порядок семей до выравнивания столбцов. Принимает только перестановки,
 * которые уменьшают общее число пересечений между соседними поколениями.
 * Меняет временные координаты и порядок на схеме, не затрагивая анкеты и исходные ряды.
 */
export function reduceCrossings(rows: IRow[], parents: IRelatives, children: IRelatives, partners: Map<string, string[]>): void {
  if (!crossings(rows, parents, 1)) return;

  const owner = new Map<string, IHousehold>();
  const neighbours = new Map<IHousehold, Set<IHousehold>>();
  for (const family of rows.flat()) {
    neighbours.set(family, new Set());
    for (const node of family.members) {
      owner.set(node.key, family);
    }
  }
  const fixed = new Set<number>();
  for (const node of parents.keys()) {
    const family = owner.get(node.key)!;
    // У человека с несколькими браками не все связи помещаются в одну цепочку.
    // Не раздвигаем такие семьи при перестановке остальных поколений.
    if (partners.get(node.key)?.some(id => owner.get(id) !== family)) fixed.add(node.row);
    for (const id of [node.person.father, node.person.mother]) {
      const parent = id && owner.get(id);
      // Связь через поколение тоже удерживает родственников в одной ветви.
      if (!parent || parent.members[0].row >= node.row) continue;
      neighbours.get(parent)!.add(family);
      neighbours.get(family)!.add(parent);
    }
  }

  const movable = rows.filter((_, i) => !fixed.has(i));
  const sweep = [...movable, ...movable.slice().reverse()];
  // Обычно достаточно одного прохода в обе стороны. Ограничиваем их число для больших деревьев.
  function refine(): void {
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const row of sweep) {
        if (reorder(row, parents, children)) changed = true;
      }
      if (!changed) break;
    }
  }

  refine();
  let score = crossings(rows, parents);
  if (!score) return;
  // Перенос одной семьи может ухудшить рисунок, хотя перенос всей ветви сразу его улучшает.
  for (let pass = 0; pass < 4; pass++) {
    const previous = score;
    for (const branch of branches(neighbours)) {
      const affected = movable.filter(row => row.some(h => branch.has(h)) && row.some(h => !branch.has(h)));
      if (!affected.length) continue;
      const parts = affected.map(row => ({inside: row.filter(h => branch.has(h)), outside: row.filter(h => !branch.has(h))}));
      // Пробуем поставить ветвь слева и справа, сохраняя внутренний порядок обеих частей.
      let best = affected.map(row => row.slice());
      for (const left of [true, false]) {
        const trial = parts.map(p => left ? p.inside.concat(p.outside) : p.outside.concat(p.inside));
        affected.forEach((row, i) => place(row, trial[i]));
        const next = crossings(rows, parents, score);
        if (!next) return;
        if (next < score) {
          best = trial;
          score = next;
        }
      }
      affected.forEach((row, i) => place(row, best[i]));
    }
    if (score === previous) break;
    refine();
    score = crossings(rows, parents);
    if (!score) return;
  }
}

/** У общих детей пары одна точка начала линии посередине между родителями. */
function origin(nodes: INode[]): number {
  return nodes.length === 2 ? (nodes[0].x + nodes[1].x) / 2 : nodes[0].x;
}

/** Читаем детей слева направо. Каждая инверсия их родительских точек даёт одно пересечение. */
function crossings(rows: IRow[], parents: IRelatives, limit = Infinity): number {
  let count = 0;
  for (const row of rows) {
    const sorted: number[] = [];
    for (const {members} of row) {
      for (const child of members) {
        const from = parents.get(child)!;
        if (!from.length) continue;
        const x = origin(from);
        let i = sorted.length;
        while (i > 0 && sorted[i - 1] > x) {
          if (++count >= limit) return limit;
          sorted[i] = sorted[i - 1];
          i--;
        }
        sorted[i] = x;
      }
    }
  }
  return count;
}

/** Сколько пересечений исчезнет, если поменять соседние семьи местами или развернуть одну семью. */
function gain(left: IEnd[], right: IEnd[]): number {
  let result = 0;
  for (let i = 0; i < left.length; i++) {
    const a = left[i];
    for (let j = left === right ? i + 1 : 0; j < right.length; j++) {
      const b = right[j];
      // Для разных семей все точки первой находятся слева от второй. Внутри одной
      // семьи учитываем порядок участников цепочки и общие развилки.
      const order = left === right ? b.here - a.here : 1;
      result += Math.sign(order * (a.there - b.there));
    }
  }
  return result;
}

/** Сравниваем места для семьи по связям и сверху, и снизу, не пересчитывая всё дерево на каждом шаге. */
function reorder(row: IRow, parents: IRelatives, children: IRelatives): boolean {
  const items = row.map(family => {
    const up: IEnd[] = [], down: IEnd[] = [];
    for (const member of family.members) {
      const from = parents.get(member)!;
      if (from.length) up.push({here: member.x, there: origin(from)});
      for (const child of children.get(member) ?? []) {
        const pair = parents.get(child)!;
        if (member === pair[0]) down.push({here: origin(pair), there: child.x});
      }
    }
    return {family, up, down};
  });
  let changed = false;
  for (const item of items.slice()) {
    const {family, up, down} = item;
    if (family.members.length > 1 && gain(up, up) + gain(down, down) > 0) {
      family.members.reverse();
      changed = true;
    }
    const start = items.indexOf(item);
    let best = start, saved = 0;
    for (const step of [-1, 1]) {
      let total = 0;
      for (let i = start + step; i >= 0 && i < items.length; i += step) {
        total += step * (gain(up, items[i].up) + gain(down, items[i].down));
        if (total > saved || (total === saved && Math.abs(i - start) < Math.abs(best - start))) {
          best = i;
          saved = total;
        }
      }
    }
    if (best !== start) {
      items.splice(start, 1);
      items.splice(best, 0, item);
      changed = true;
    }
  }
  if (changed) place(row, items.map(item => item.family));
  return changed;
}

/** Все семьи по одну сторону от узла родства. Достаточно проверить меньшую часть с обеих сторон ряда. */
function* branches(neighbours: Map<IHousehold, Set<IHousehold>>) {
  for (const [root, relatives] of neighbours) {
    for (const first of relatives) {
      const branch = new Set([first]);
      for (const family of branch) {
        for (const next of neighbours.get(family)!) {
          if (next !== root) branch.add(next);
        }
        if (branch.size > neighbours.size / 2) break;
      }
      if (branch.size > 1 && branch.size <= neighbours.size / 2) yield branch;
    }
  }
}

/** После перестановки для проверки пересечений достаточно номеров колонок. */
function place(row: IRow, order: IRow): void {
  let x = 0;
  for (const [i, family] of order.entries()) {
    row[i] = family;
    for (const member of family.members) {
      member.x = x++;
    }
  }
}
