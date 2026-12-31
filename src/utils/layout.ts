import type {ITree, IPerson} from './tree.ts';
import {reduceCrossings} from './crossings.ts';
import {surnameHue, surnameNumbers} from './surnames.ts';
import type {CSSProperties} from 'react';

/** Роль портрета на схеме. В дереве предков вся ветвь наследует сторону первого родителя. */
type IBranch = 'father' | 'mother' | 'root' | 'relative';

/** Координаты точки относительно левого верхнего угла. */
export type IPoint = {x: number; y: number};

/** Одно положение анкеты на схеме. После расчёта x и y задают центр портрета в пикселях. */
export type INode = IPoint & {
  person: IPerson; // *Анкета, общая для всех появлений человека на схеме.*
  branch: IBranch; // *Ветвь предков, корень или участник общей семейной схемы.*
  key: string; // *Путь от корня в дереве предков или ID человека в готовых рядах.*
  row: number; // *Номер поколения сверху, начиная с нуля.*
  hue?: number; // *Оттенок фамилии в градусах. Для связующего родственника вне фильтра отсутствует.*
};

/** Связь ребёнка с одним или двумя родителями. Для общих детей пары в готовых рядах используется ICouple. */
export type ILink = {a: INode; b?: INode; child: INode};

/** Пара и её общие видимые дети до определения порядка портретов слева направо. */
type IPair = {a: INode; b: INode; children: INode[]};

/** Пара слева направо. Флаг adjacent позволяет провести прямую линию между соседними портретами. */
export type ICouple = IPair & {adjacent: boolean};

/** Заголовок родительской ветви. Поле x задаёт центр, а width — ширину всех её колонок. */
export type IHeading = {text: string; branch: IBranch; x: number; width: number};

export {generations} from './tree.ts';

/**
 * Подбирает CSS-переменные для портрета и линий родства.
 *
 * @param hue Оттенок фамилии в градусах. Ноль является допустимым оттенком.
 * @returns Цвет фамилии или нейтральные цвета для человека вне выбранных фамилий.
 */
export function familyStyle(hue?: number): CSSProperties {
  if (hue === undefined) return {'--wire': '#a7aca6', '--tint': '#eeeee9', '--accent': '#636c66'} as CSSProperties;
  return {'--hue': hue} as CSSProperties;
}

/**
 * Рассчитывает расположение портретов и связи для основного дерева и его уменьшенного обзора.
 * Координаты заданы в пикселях до масштабирования и перемещения схемы.
 *
 * Без `tree.rows` обходит предков от выбранного человека вверх. Каждая ветвь заканчивается
 * отдельной колонкой, поэтому общий предок может появиться в нескольких местах.
 * При наличии `tree.rows` поколения уже определены. Внутри них функция распределяет
 * родственников по горизонтали, стараясь сохранить соседство супругов и порядок ветвей.
 *
 * @param tree Видимые анкеты и необязательные параметры фильтра. В `rows` перечислены ID по поколениям сверху вниз.
 * @param id ID человека в фокусе. В режиме предков с него начинается обход.
 * @param depth Число отображаемых поколений, включая выбранного человека. Для готовых рядов равно `tree.rows.length`.
 * @param small Включает компактные размеры портретов и интервалов для узкого экрана.
 * @returns Размеры сцены, шаг колонок, радиус портретов, узлы, связи, пары и заголовки ветвей.
 */
export function layout(tree: ITree & {selected?: ReadonlySet<number>; rows?: string[][]}, id: string, depth: number, small: boolean) {
  const nodes: INode[] = [],
    links: ILink[] = [],
    headings: IHeading[] = [];
  const couples: ICouple[] = [];
  // В готовых рядах над портретами нет заголовков, зато между рядами нужно место для развилок к детям.
  const pitch = small ? (tree.rows ? 128 : 106) : 272;
  const gap = tree.rows ? (small ? 193 : 233) : (small ? 174 : 205);
  const radius = small ? 32 : 49;
  const top = tree.rows ? (small ? 64 : 86) : (small ? 92 : 115);
  const height = top + (depth - 1) * gap + (small ? 124 : 143);
  let cols = 0;
  const root = tree.people[id];
  let surnames: Map<string, number> | undefined;

  /** Сохраняет цвет фамилии из архива, даже если на схеме видна только часть семьи. */
  function color(p: IPerson): number | undefined {
    // Для дерева без готовых индексов вычисляем их один раз при первом обращении.
    const index = p.surnameIndex ?? (surnames ??= surnameNumbers(tree.people, tree.surnames)).get(p.id)!;
    return tree.selected && !tree.selected.has(index) ? undefined : surnameHue(index);
  }

  /** Сначала размещает предков, затем ставит ребёнка под центром видимой пары или единственным родителем. */
  function add(p: IPerson, row: number, branch: IBranch, key: string): INode {
    const parents: INode[] = [];
    if (row > 0) {
      for (const role of ['father', 'mother'] as const) {
        const target = p[role];
        if (!target || !tree.people[target]) continue;
        // Разница счётчиков до и после обхода даёт ширину всей ветви, включая дальних предков.
        const start = cols;
        // Буквы f и m кодируют путь. Два пути к одной анкете получат разные ключи.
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
    // Новую колонку занимает только узел без видимых родителей. Пропущенная ветвь места не требует.
    const x = parents.length ? (parents[0].x + parents.at(-1)!.x) / 2 : (++cols - 0.5) * pitch;
    const child = {person: p, x, y: top + gap * row, branch, key, row, hue: color(p)};
    if (parents.length) links.push({a: parents[0], b: parents[1], child});
    nodes.push(child);
    return child;
  }

  if (tree.rows) {
    // Сначала создаём все узлы, чтобы ссылки на партнёров работали при любом порядке ID в ряду.
    const positions = new Map<string, INode>();
    for (const [row, ids] of tree.rows.entries()) {
      for (const key of ids) {
        const person = tree.people[key];
        // Увеличенный портрет корня помещается в готовом ряду, только если в нём нет соседей.
        const branch = key === id && ids.length === 1 ? 'root' : 'relative';
        const node: INode = {person, x: 0, y: top + gap * row, row, branch, key, hue: color(person)};
        positions.set(key, node);
        nodes.push(node);
      }
    }
    const pairs = new Map<string, IPair>();
    const partnersById = new Map<string, string[]>();

    /** Регистрирует пару один раз, даже если на неё указывают оба партнёра и несколько детей. */
    function pair(left: INode, right: INode): IPair {
      // Координаты ещё неизвестны. Для ключа упорядочиваем ID, после раскладки — сами портреты.
      const [a, b] = left.key < right.key ? [left, right] : [right, left];
      const key = a.key + ':' + b.key;
      const existing = pairs.get(key);
      if (existing) return existing;
      const couple: IPair = {a, b, children: []};
      pairs.set(key, couple);
      for (const [person, partner] of [[a, b], [b, a]]) {
        if (!partnersById.has(person.key)) partnersById.set(person.key, []);
        partnersById.get(person.key)!.push(partner.key);
      }
      return couple;
    }

    const parents: IRelatives = new Map();
    for (const child of nodes) {
      const {father, mother, partners} = child.person;
      const dad = father && positions.get(father);
      const mom = mother && positions.get(mother);
      // Выравнивание работает с соседними рядами. Линии могут пересекать и несколько поколений.
      parents.set(child, [dad, mom].filter((p): p is INode => !!p && p.row === child.row - 1));
      // Если оба родителя в одном ряду, все их дети получают общую развилку вместо отдельных линий.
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
      // Допуск в один пиксель учитывает дробные координаты после выравнивания.
      couples.push({a: left, b: right, children, adjacent: right.x - left.x <= pitch + 1});
    }
  } else add(root, depth - 1, 'root', 'r');
  return {nodes, links, couples, headings, width: cols * pitch, radius, height, pitch, small, filtered: !!tree.selected, focusId: id};
}

/** Один человек или цепочка партнёров, которые перемещаются вместе. Год задаёт порядок при равных позициях. */
export type IHousehold = {members: INode[]; year: number};
/** Родители или дети узла в соседнем ряду. */
export type IRelatives = Map<INode, INode[]>;

/**
 * Объединяет семьи одного ряда, если их потомки входят в одну ветвь следующего ряда.
 * Так ветви, которые сходятся через несколько поколений, остаются рядом и выше по дереву.
 *
 * @param households Семьи текущего ряда.
 * @param descendants Уже объединённые ветви ряда ниже.
 * @param parents Родители каждого потомка в текущем ряду.
 * @returns Группы семей, которые нужно разместить рядом.
 */
function groupBranches(households: IHousehold[], descendants: IHousehold[][], parents: IRelatives): IHousehold[][] {
  const groups = new Map<INode, Set<IHousehold>>();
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
      // Переносим меньшую группу в большую, чтобы обновить меньше ссылок в словаре.
      if (group.size > joined.size) [group, joined] = [joined, group];
      for (const household of group) {
        joined.add(household);
        for (const member of household.members) {
          groups.set(member, joined);
        }
      }
    }
  }
  // У всех участников объединённой ветви одна ссылка на Set. Оставляем каждую ветвь один раз.
  return Array.from(new Set(groups.values()), group => [...group]);
}

/** Возвращает среднюю координату или заданную опорную позицию, если родственников нет. */
function average(xs: number[], fallback = 0): number {
  return xs.length ? xs.reduce((sum, x) => sum + x, 0) / xs.length : fallback;
}

/**
 * Уточняет порядок семей в одной ветви по положению их родителей.
 * Меняет порядок семей и партнёров на месте. Возвращает центр ветви и год для сортировки среди соседних ветвей.
 */
function orderBranch(households: IHousehold[], parents: IRelatives) {
  households.sort((a, b) => a.members[0].x - b.members[0].x);
  const anchored = households.flatMap((household, index) => {
    const origins = household.members.map(n => parents.get(n)!).filter(ps => ps.length).map(ps => average(ps.map(p => p.x)));
    if (!origins.length) return [];
    // Разворачиваем всю цепочку партнёров, если её края идут в обратном порядке относительно родительских ветвей.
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

/**
 * Расставляет портреты в готовых рядах. Сначала определяет порядок семей в каждом поколении,
 * затем распределяет свободное место и переводит координаты из колонок в пиксели.
 *
 * @param rows ID людей по поколениям, от верхнего ряда к нижнему.
 * @param positions Узлы по ID. Функция записывает в них итоговые координаты x.
 * @param partners Видимые партнёры в том же ряду для каждого ID.
 * @param parents Родители узлов в соседнем ряду выше.
 * @param pitch Расстояние между центрами соседних колонок в пикселях.
 * @returns Число колонок в самом широком ряду.
 */
function placeRows(rows: string[][], positions: Map<string, INode>, partners: Map<string, string[]>, parents: IRelatives, pitch: number): number {
  const children: IRelatives = new Map();
  for (const [child, relatives] of parents) {
    for (const parent of relatives) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(child);
    }
  }

  // Снизу вверх намечаем порядок по детям. В levels храним ряды, внутри них ветви, внутри ветвей семьи.
  const levels: IHousehold[][][] = [];
  for (let row = rows.length - 1; row >= 0; row--) {
    const households = partnerChains(rows[row], partners).map(ids => {
      const members = ids.map(id => positions.get(id)!);
      const lead = members.find(n => n.person.gender === 'male') ?? members[0];
      // В паре сначала ставим мужа слева. Более длинную цепочку нельзя переставлять по одному человеку.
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

  reduceCrossings(ordered, parents, children, partners);
  const cols = Math.max(...rows.map(ids => ids.length));
  // Самый широкий ряд заполняет все колонки. От него идём в обе стороны, каждый раз
  // выравнивая новый ряд по уже зафиксированным координатам соседнего поколения.
  const widest = rows.findIndex(ids => ids.length === cols);
  for (let row = widest; row >= 0; row--) {
    alignRow(ordered[row], children, cols);
  }
  for (let row = widest + 1; row < rows.length; row++) {
    alignRow(ordered[row], parents, cols);
  }
  for (const node of positions.values()) {
    // Номер колонки начинается с нуля, а центр первого портрета отстоит от края на половину шага.
    node.x = (node.x + 0.5) * pitch;
  }
  return cols;
}

/**
 * Назначает временные координаты с шагом в одну колонку и центром в нуле.
 * Так можно сравнивать позиции людей в рядах разной длины до окончательного выравнивания.
 */
function setOrder(households: IHousehold[], size: number): void {
  let x = (1 - size) / 2;
  for (const {members} of households) {
    for (const node of members) {
      node.x = x++;
    }
  }
}

/**
 * Сдвигает семьи по горизонтали к их родственникам, сохраняя порядок и расстояние
 * не менее одной колонки между соседними портретами. Внутри семьи шаг остаётся ровно в одну колонку.
 *
 * @param households Семьи ряда в порядке слева направо. Координаты их узлов меняются на месте.
 * @param relatives Дети при движении вверх от самого широкого ряда или родители при движении вниз.
 * @param cols Доступная ширина в колонках.
 */
function alignRow(households: IHousehold[], relatives: IRelatives, cols: number): void {
  const nodes = households.flatMap(h => h.members);
  const space = cols - nodes.length;
  const blocks: {start: number; shift: number; weight: number}[] = [];
  let start = 0;
  for (const {members} of households) {
    // При плотной расстановке участник семьи занимает колонку start + i.
    // Каждая связь даёт желаемый сдвиг до родственника. Без связей выбираем середину свободного места.
    const offsets = members.flatMap((n, i) => (relatives.get(n) ?? []).map(r => r.x - start - i));
    const block = {start, shift: average(offsets, space / 2), weight: offsets.length || 1};
    // Сдвиги слева направо должны не убывать, иначе между соседями останется меньше колонки.
    // Объединяем конфликтующие блоки, учитывая вес каждой связи, и снова проверяем левого соседа.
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
    // Один сдвиг для всего блока сохраняет интервалы. Ограничиваем его свободным местом по краям ряда.
    const shift = Math.min(space, Math.max(0, block.shift));
    const end = blocks[i + 1]?.start ?? nodes.length;
    for (let j = block.start; j < end; j++) {
      nodes[j].x = j + shift;
    }
  }
}

/**
 * Собирает цепочки партнёров для совместного перемещения внутри поколения.
 * Человек без партнёров образует отдельную цепочку из одного элемента.
 *
 * @param ids ID всех людей одного ряда.
 * @param partners Связи партнёров в этом ряду в обоих направлениях.
 * @returns Цепочки, в которых каждый ID встречается ровно один раз.
 */
function partnerChains(ids: string[], partners: Map<string, string[]>): string[][] {
  const degree = (id: string) => partners.get(id)?.length ?? 0;
  const used = new Set<string>();
  const chains: string[][] = [];
  // С края цепочки можно пройти через обоих партнёров человека с двумя браками.
  // Повторный проход по всем ID охватывает и замкнутые цепочки, у которых нет краёв.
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

/** Готовая схема с общими для основного дерева и обзора координатами, размерами и связями. */
export type IScene = ReturnType<typeof layout>;
