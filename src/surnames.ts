import type {Branch, Person, Tree} from './tree.ts';

// Сравниваем формы фамилии, сохраняя написание в анкете и в ID.
export const surnameKey = (name?: string): string =>
  (name ?? '')
    .trim()
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/(ов|ев|ин|ын)а(?=-|$)/g, '$1')
    .replace(/(ск|цк)ая(?=-|$)/g, '$1ий')
    .replace(/(ая|ой)(?=-|$)/g, 'ый');

export const surnameHue = (index: number) => (165 + index * 222.492236) % 360;

export type SurnameGroup = {index: number; name: string; members: Person[]};

export function surnameGroups(people: Tree['people']): SurnameGroup[] {
  const records = Object.values(people);
  const married = new Set<string>();
  for (const {father, mother} of records) {
    if (!father || !mother) continue;
    const husband = surnameKey(people[father]?.lastName);
    if (husband && husband === surnameKey(people[mother]?.lastName)) married.add(mother);
  }

  const groups = new Map<string, SurnameGroup>();
  for (const p of records) {
    // Если у матери фамилия мужа, её цвет берём по отцу. Явная девичья фамилия точнее.
    const paternal = married.has(p.id) && p.father ? people[p.father]?.lastName : undefined;
    const name = p.maidenName ?? paternal ?? p.lastName ?? '';
    const key = surnameKey(name) || '#' + p.id;
    const group: SurnameGroup = groups.get(key) ?? {index: p.surnameIndex ?? groups.size, name, members: []};
    if (name.length < group.name.length) group.name = name;
    group.members.push(p);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function surnameNumbers(people: Tree['people']) {
  const byPerson = new Map<string, number>();
  for (const {index, members} of surnameGroups(people)) {
    for (const person of members) {
      byPerson.set(person.id, index);
    }
  }
  return byPerson;
}

// Сохраняем путь от каждого совпадения до человека, чьё дерево открыто.
export function filterBranch(branch: Branch, selected: ReadonlySet<number>): Branch {
  if (!selected.size) return branch;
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
