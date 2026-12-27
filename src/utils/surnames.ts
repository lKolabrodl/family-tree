import type {IBranch, IPerson, ISurname, ITree} from './tree.ts';

/**
 * Приводит распространённые формы фамилии к общему ключу для поиска и группировки.
 * Исходное написание в анкете сохраняется. Например, «Семёнова» и «Семеновы» дают ключ «семенов».
 *
 * @param name Фамилия, вариант из словаря или поисковый запрос.
 * @returns Ключ в нижнем регистре или пустая строка, если фамилия не задана.
 */
export const surnameKey = (name?: string): string =>
  (name ?? '')
    .trim()
    .toLowerCase()
    .replaceAll('ё', 'е')
    // Проверяем окончание перед дефисом или концом строки, чтобы обработать обе части двойной фамилии.
    .replace(/(ов|ев|ин|ын)[аы](?=-|$)/g, '$1')
    .replace(/(ск|цк)(ая|ие)(?=-|$)/g, '$1ий')
    .replace(/(ая|ой)(?=-|$)/g, 'ый');

/**
 * Переводит индекс фамилии в оттенок для схемы и фильтра.
 * Шаг по цветовому кругу разносит соседние индексы по разным участкам палитры.
 *
 * @param index Неотрицательный индекс группы во всём архиве.
 * @returns Оттенок в градусах от 0 включительно до 360 исключительно.
 */
export const surnameHue = (index: number): number => (165 + index * 222.492236) % 360;

/**
 * Строит словарь для поиска группы по основной фамилии и любому её варианту.
 *
 * @param surnames Настройки фамилий из tree.json.
 * @returns Соответствие между ключами из `surnameKey` и исходными записями словаря.
 * @throws Если после приведения к общей форме одна фамилия попала в разные группы.
 */
export function surnameLookup(surnames: ISurname[] = []): Map<string, ISurname> {
  const lookup = new Map<string, ISurname>();
  for (const entry of surnames) {
    for (const variant of [entry.name, ...entry.aliases]) {
      const key = surnameKey(variant);
      const previous = lookup.get(key);
      // Несколько вариантов внутри одной записи могут дать один ключ, например «Белов» и «Белова».
      if (previous && previous !== entry) {
        throw new Error('tree.json: фамилия «' + variant + '» указана в двух группах «' + previous.name + '» и «' + entry.name + '»');
      }
      lookup.set(key, entry);
    }
  }
  return lookup;
}

/** Группа фамилии с индексом для фильтра и анкетами, отнесёнными к этой группе. */
export type ISurnameGroup = ISurname & {index: number; members: IPerson[]};

/** Проверяет вхождение запроса в название или варианты фамилии. Пустой запрос подходит любой группе. */
export function matchesSurname(group: ISurname, query: string): boolean {
  const key = surnameKey(query);
  return !key || [group.name, ...group.aliases].some(name => surnameKey(name).includes(key));
}

/**
 * Распределяет фамилии между основным списком и разделом «Остальное», сохраняя порядок групп.
 *
 * @param groups Группы в порядке отображения.
 * @param query Строка поиска. При непустом запросе все совпадения попадают в основной список.
 * @returns Без запроса в `main` остаются группы от десяти анкет, остальные попадают в `other`.
 */
export function surnameSections(groups: ISurnameGroup[], query: string) {
  const main: ISurnameGroup[] = [];
  const other: ISurnameGroup[] = [];
  const searching = !!query.trim();
  for (const group of groups) {
    if (searching && !matchesSurname(group, query)) continue;
    if (!searching && group.members.length < 10) other.push(group); else main.push(group);
  }
  return {main, other};
}

/**
 * Группирует анкеты по фамилии для фильтра и окраски дерева.
 * Девичья фамилия имеет приоритет. Если родители ребёнка носят одну фамилию,
 * для матери без указанной девичьей фамилии используется фамилия её отца, когда она известна.
 *
 * @param people Анкеты по ID. Для определения родительских связей нужен полный архив.
 * @param surnames Словарь, объединяющий варианты фамилий под общим названием.
 * @returns Группы в порядке первого появления. Каждый человек без известной фамилии получает отдельную группу.
 */
export function surnameGroups(people: ITree['people'], surnames?: ISurname[]): ISurnameGroup[] {
  const lookup = surnameLookup(surnames);
  // Варианты из словаря могут отличаться сильнее, чем окончания. Сравниваем по основному названию.
  const familyKey = (name?: string) => {
    const key = surnameKey(name);
    return surnameKey(lookup.get(key)?.name) || key;
  };
  const records = Object.values(people);
  const married = new Set<string>();
  // Сначала проверяем всех детей. Тогда выбор группы матери не зависит от порядка анкет в архиве.
  for (const {father, mother} of records) {
    if (!father || !mother) continue;
    const husband = familyKey(people[father]?.lastName);
    if (husband && husband === familyKey(people[mother]?.lastName)) married.add(mother);
  }

  const groups = new Map<string, ISurnameGroup>();
  for (const p of records) {
    const paternal = married.has(p.id) && p.father ? people[p.father]?.lastName : undefined;
    const name = p.maidenName ?? paternal ?? p.lastName ?? '';
    // Отсутствие фамилии не означает принадлежность к одной семье. Общий пункт фильтра создаёт Library.
    const key = familyKey(name) || '#' + p.id;
    const entry = lookup.get(key);
    const group: ISurnameGroup = groups.get(key) ?? {
      index: p.surnameIndex ?? groups.size, name: entry?.name ?? name, aliases: entry?.aliases ?? [], members: [],
    };
    // Без заданного заголовка предпочитаем короткую форму, например «Белов» при наличии «Белова».
    if (!entry && name.length < group.name.length) group.name = name;
    group.members.push(p);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * Связывает ID каждого человека с индексом его фамилии.
 * Индексы рассчитываются до фильтрации, чтобы цвет ветви сохранялся при смене видимой части дерева.
 *
 * @param people Анкеты, для которых нужны индексы.
 * @param surnames Настройки объединения фамилий из архива.
 * @returns Словарь индексов по ID без изменения исходных анкет.
 */
export function surnameNumbers(people: ITree['people'], surnames?: ISurname[]): Map<string, number> {
  const byPerson = new Map<string, number>();
  for (const {index, members} of surnameGroups(people, surnames)) {
    for (const person of members) {
      byPerson.set(person.id, index);
    }
  }
  return byPerson;
}

/**
 * Оставляет на схеме выбранные фамилии и людей, через которых проходят связи с ними.
 * Пока все совпадения находятся среди предков, сохраняет деление на отцовскую и материнскую ветви.
 * Для боковых родственников, потомков и отдельных семей строит ряды поколений.
 *
 * @param branch Исходная ветвь с выбранным человеком и его предками.
 * @param selected Индексы фамилий во всём архиве.
 * @param archive Область поиска. По умолчанию поиск ограничен анкетами исходной ветви.
 * @returns Отфильтрованная ветвь. При пустом выборе или отсутствии совпадений возвращает исходную ветвь.
 */
export function filterBranch(branch: IBranch, selected: ReadonlySet<number>, archive = branch.people): IBranch {
  if (!selected.size) return branch;
  const matches = Object.values(archive).filter(p => selected.has(p.surnameIndex!));
  if (matches.some(p => !(p.id in branch.people))) return familyBranch(branch, selected, archive, matches);
  const people: ITree['people'] = Object.create(null);
  let depth = 1;

  // Сначала проверяем обе родительские ветви. Если хотя бы в одной есть совпадение,
  // текущий человек нужен для связи с ним, даже когда его фамилия не выбрана.
  const visit = (id: string, level: number): boolean => {
    const person = branch.people[id];
    if (!person || level > branch.depth) return false;
    const father = person.father && visit(person.father, level + 1);
    const mother = person.mother && visit(person.mother, level + 1);
    if (!father && !mother && !selected.has(person.surnameIndex!)) return false;
    people[id] = person;
    depth = Math.max(depth, level);
    return true;
  };

  if (!visit(branch.focusId, 1)) return branch;
  return {...branch, people, depth, selected};
}

/**
 * Строит семейную схему, когда совпадения выходят за пределы прямых предков.
 * Обход в ширину находит кратчайший путь до каждого совпадения через родителей, детей и партнёров.
 *
 * @param branch Ветвь, задающая точку начала обхода.
 * @param selected Индексы фамилий для выделения на схеме.
 * @param archive Анкеты со связями, по которым разрешено проходить.
 * @param matches Люди, чьи фамилии выбраны в фильтре.
 * @returns Анкеты на найденных путях и ряды поколений в порядке от старших к младшим.
 */
function familyBranch(branch: IBranch, selected: ReadonlySet<number>, archive: ITree['people'], matches: IPerson[]): IBranch {
  const people: ITree['people'] = Object.create(null);
  const levels = new Map<string, number>();
  const previous = new Map<string, string>();
  // Сначала обходим семью выбранного человека. Для несвязанных однофамильцев
  // начинаем отдельный обход с нулевого уровня, не добавляя вымышленных связей.
  for (const start of [branch.focusId, ...matches.map(p => p.id)]) {
    if (levels.has(start)) continue;
    const queue = [start];
    levels.set(start, 0);
    for (const id of queue) {
      const p = archive[id];
      // Первый визит фиксирует кратчайший путь. Смещение уровня зависит от родства.
      // Родители на ряд выше, дети на ряд ниже, партнёры в том же ряду.
      const visit = (target: string | undefined, offset: number) => {
        if (!target || !archive[target] || levels.has(target)) return;
        previous.set(target, id);
        levels.set(target, levels.get(id)! + offset);
        queue.push(target);
      };
      visit(p.father, -1);
      visit(p.mother, -1);
      for (const child of p.children ?? []) {
        visit(child, 1);
      }
      for (const partner of p.partners ?? []) {
        visit(partner, 0);
      }
    }
  }
  // Идём от совпадений по обратным ссылкам. Если путь уже встретился, его продолжение тоже сохранено.
  for (const match of matches) {
    let id: string | undefined = match.id;
    while (id && !people[id]) {
      people[id] = archive[id];
      id = previous.get(id);
    }
  }
  // Уровни предков могут быть отрицательными. После сортировки первый видимый ряд получит индекс 0.
  const byLevel = new Map<number, string[]>();
  for (const [id, level] of levels) {
    if (!people[id]) continue;
    if (!byLevel.has(level)) byLevel.set(level, []);
    byLevel.get(level)!.push(id);
  }
  const rows = [...byLevel.keys()].sort((a, b) => a - b).map(level => byLevel.get(level)!);
  return {...branch, people, selected, rows, depth: rows.length, maxDepth: rows.length};
}
