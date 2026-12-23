import {fullName, generations, years, type Branch, type Person, type Profile, type SearchResult, type Tree} from './tree.ts';
import {surnameGroups, surnameNumbers, type SurnameGroup} from './surnames.ts';

const clean = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim();
const collator = new Intl.Collator('ru', {sensitivity: 'base'});

export function library(tree: Tree) {
  const {rootId, demo} = tree;
  const people: Tree['people'] = Object.assign(Object.create(null), tree.people);
  if (people[rootId].surnameIndex === undefined) {
    for (const [id, surnameIndex] of surnameNumbers(people)) {
      people[id] = {...people[id], surnameIndex};
    }
  }
  const total = Object.keys(people).length;
  let index: {p: Person; text: string}[] | undefined;
  let groups: SurnameGroup[] | undefined;

  function families() {
    groups ??= surnameGroups(people).filter(group => group.name).sort((a, b) => collator.compare(a.name, b.name));
    return groups;
  }

  function search(query: string, limit = 30): SearchResult {
    index ??= Object.values(people)
      .sort(
        (a, b) =>
          collator.compare(a.lastName || '', b.lastName || '') ||
          collator.compare(a.firstName, b.firstName) ||
          a.id.localeCompare(b.id),
      )
      .map(p => ({p, text: clean([fullName(p), p.maidenName, p.birthDate, p.deathDate, years(p)].filter(Boolean).join(' '))}));
    const words = clean(query).split(/\s+/);
    const items: Person[] = [];
    for (const {p, text} of index) {
      if (!words.every(w => text.includes(w))) continue;
      if (items.length === limit) return {items, more: true};
      items.push(p);
    }
    return {items, more: false};
  }

  function branch(id: string, requested: number): Branch {
    const focusId = id in people ? id : rootId;
    const maxDepth = generations(tree, focusId);
    const depth = Math.min(maxDepth, Math.max(2, requested));
    const visible: Branch['people'] = Object.create(null);
    function add(id: string, remaining: number) {
      const p = (visible[id] = people[id]);
      if (remaining <= 1) return;
      if (p.father) add(p.father, remaining - 1);
      if (p.mother) add(p.mother, remaining - 1);
    }
    add(focusId, depth);
    return {rootId, focusId, depth, maxDepth, demo, total, people: visible};
  }

  function profile(id: string): Profile {
    const person = people[id];
    const parents = [person.father, person.mother].filter((key): key is string => !!key);
    const siblings = new Set(parents.flatMap(key => people[key].children ?? []));
    siblings.delete(id);
    const member = (key: string) => people[key];
    return {
      person,
      parents: parents.map(member),
      siblings: [...siblings].map(member),
      children: (person.children ?? []).map(member),
      partners: (person.partners ?? []).map(member),
      photos: [],
    };
  }
  const person = (id: string): Person | undefined => people[id];
  return {branch, profile, person, search, families};
}

export type Library = ReturnType<typeof library>;
