import type {Branch, Person, Surname, Tree} from './tree.ts';

// Сравниваем формы фамилии, сохраняя написание в анкете и в ID.
export const surnameKey = (name?: string): string =>
  (name ?? '')
    .trim()
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/(ов|ев|ин|ын)[аы](?=-|$)/g, '$1')
    .replace(/(ск|цк)(ая|ие)(?=-|$)/g, '$1ий')
    .replace(/(ая|ой)(?=-|$)/g, 'ый');

export const surnameHue = (index: number) => (165 + index * 222.492236) % 360;

export function surnameLookup(surnames: Surname[] = []) {
  const lookup = new Map<string, Surname>();
  for (const entry of surnames) {
    for (const variant of [entry.name, ...entry.aliases]) {
      const key = surnameKey(variant);
      const previous = lookup.get(key);
      if (previous && previous !== entry) {
        throw new Error('tree.json: фамилия «' + variant + '» указана в двух группах «' + previous.name + '» и «' + entry.name + '»');
      }
      lookup.set(key, entry);
    }
  }
  return lookup;
}

export type SurnameGroup = Surname & {index: number; members: Person[]};

export function matchesSurname(group: Surname, query: string) {
  const key = surnameKey(query);
  return !key || [group.name, ...group.aliases].some(name => surnameKey(name).includes(key));
}

export function surnameSections(groups: SurnameGroup[], query: string) {
  const main: SurnameGroup[] = [];
  const other: SurnameGroup[] = [];
  const searching = !!query.trim();
  for (const group of groups) {
    if (searching && !matchesSurname(group, query)) continue;
    if (!searching && group.members.length < 10) other.push(group); else main.push(group);
  }
  return {main, other};
}

export function surnameGroups(people: Tree['people'], surnames?: Surname[]): SurnameGroup[] {
  const lookup = surnameLookup(surnames);
  const familyKey = (name?: string) => {
    const key = surnameKey(name);
    return surnameKey(lookup.get(key)?.name) || key;
  };
  const records = Object.values(people);
  const married = new Set<string>();
  for (const {father, mother} of records) {
    if (!father || !mother) continue;
    const husband = familyKey(people[father]?.lastName);
    if (husband && husband === familyKey(people[mother]?.lastName)) married.add(mother);
  }

  const groups = new Map<string, SurnameGroup>();
  for (const p of records) {
    // Если у матери фамилия мужа, её цвет берём по отцу. Явная девичья фамилия точнее.
    const paternal = married.has(p.id) && p.father ? people[p.father]?.lastName : undefined;
    const name = p.maidenName ?? paternal ?? p.lastName ?? '';
    const key = familyKey(name) || '#' + p.id;
    const entry = lookup.get(key);
    const group: SurnameGroup = groups.get(key) ?? {
      index: p.surnameIndex ?? groups.size, name: entry?.name ?? name, aliases: entry?.aliases ?? [], members: [],
    };
    if (!entry && name.length < group.name.length) group.name = name;
    group.members.push(p);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function surnameNumbers(people: Tree['people'], surnames?: Surname[]) {
  const byPerson = new Map<string, number>();
  for (const {index, members} of surnameGroups(people, surnames)) {
    for (const person of members) {
      byPerson.set(person.id, index);
    }
  }
  return byPerson;
}

// Для одних предков оставляем привычное деление на отцовскую и материнскую ветви.
export function filterBranch(branch: Branch, selected: ReadonlySet<number>, archive = branch.people): Branch {
  if (!selected.size) return branch;
  const matches = Object.values(archive).filter(p => selected.has(p.surnameIndex!));
  if (matches.some(p => !(p.id in branch.people))) return familyBranch(branch, selected, archive, matches);
  const people: Tree['people'] = Object.create(null);
  let depth = 1;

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

// Идём и вверх, и вниз. Оставляем кратчайший путь до каждого совпадения.
// Если родство двух однофамильцев неизвестно, показываем их без общей линии.
function familyBranch(branch: Branch, selected: ReadonlySet<number>, archive: Tree['people'], matches: Person[]): Branch {
  const people: Tree['people'] = Object.create(null);
  const levels = new Map<string, number>();
  const previous = new Map<string, string>();
  for (const start of [branch.focusId, ...matches.map(p => p.id)]) {
    if (levels.has(start)) continue;
    const queue = [start];
    levels.set(start, 0);
    for (const id of queue) {
      const p = archive[id];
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
  for (const match of matches) {
    let id: string | undefined = match.id;
    while (id && !people[id]) {
      people[id] = archive[id];
      id = previous.get(id);
    }
  }
  const byLevel = new Map<number, string[]>();
  for (const [id, level] of levels) {
    if (!people[id]) continue;
    if (!byLevel.has(level)) byLevel.set(level, []);
    byLevel.get(level)!.push(id);
  }
  const rows = [...byLevel.keys()].sort((a, b) => a - b).map(level => byLevel.get(level)!);
  return {...branch, people, selected, rows, depth: rows.length, maxDepth: rows.length};
}
