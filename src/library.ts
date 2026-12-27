import {fullName, generations, years, type Branch, type Person, type Profile, type SearchResult, type Tree} from './tree.ts';
import {kinship} from './kinship.ts';
import {filterBranch, surnameGroups, surnameKey, surnameLookup, surnameNumbers} from './surnames.ts';

const clean = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim();
const collator = new Intl.Collator('ru', {sensitivity: 'base'});

export function library(tree: Tree) {
  const {rootId, demo, surnames} = tree;
  const lookup = surnameLookup(surnames);
  const people: Tree['people'] = Object.assign(Object.create(null), tree.people);
  if (people[rootId].surnameIndex === undefined) {
    for (const [id, surnameIndex] of surnameNumbers(people, surnames)) {
      people[id] = {...people[id], surnameIndex};
    }
  }
  const total = Object.keys(people).length;
  // В фильтре у людей без фамилии один пункт, на схеме у каждого остаётся свой цвет.
  const rawGroups = surnameGroups(people, surnames);
  const groups = rawGroups.filter(group => group.name);
  const unknown = rawGroups.filter(group => !group.name);
  const unknownIndex = unknown[0]?.index;
  if (unknown.length) {
    groups.push({
      name: 'Фамилия неизвестна', aliases: ['без фамилии', 'не знаю'],
      index: unknownIndex, members: unknown.flatMap(group => group.members),
    });
  }
  groups.sort((a, b) => collator.compare(a.name, b.name));
  const allSurnames: ReadonlySet<number> = new Set(groups.map(group => group.index));
  const defaultSurnames: ReadonlySet<number> = new Set(
    groups.filter(group => lookup.get(surnameKey(group.name))?.selectedByDefault).map(group => group.index),
  );
  let index: {p: Person; text: string; keys: string[]}[] | undefined;

  function families() {
    return groups;
  }

  function variants(name?: string) {
    const entry = lookup.get(surnameKey(name));
    return entry ? [entry.name, ...entry.aliases] : [];
  }

  function search(query: string, limit = 30): SearchResult {
    index ??= Object.values(people)
      .sort(
        (a, b) =>
          collator.compare(a.lastName || '', b.lastName || '') ||
          collator.compare(a.firstName, b.firstName) ||
          a.id.localeCompare(b.id),
      )
      .map(p => {
        const fields = [fullName(p), p.maidenName, ...variants(p.lastName), ...variants(p.maidenName), p.birthDate, p.deathDate, years(p)];
        return {p, text: clean(fields.filter(Boolean).join(' ')), keys: [surnameKey(p.lastName), surnameKey(p.maidenName)]};
      });
    const words = clean(query).split(/\s+/).map(word => ({word, key: surnameKey(word)}));
    const items: Person[] = [];
    for (const {p, text, keys} of index) {
      if (!words.every(({word, key}) => text.includes(word) || keys.includes(key))) continue;
      if (items.length === limit) return {items, more: true};
      items.push(p);
    }
    return {items, more: false};
  }

  function branch(id: string, requested: number, selected?: ReadonlySet<number>): Branch {
    const focusId = id in people ? id : rootId;
    const maxDepth = generations(tree, focusId);
    const depth = selected?.size ? maxDepth : Math.min(maxDepth, Math.max(2, requested));
    const visible: Branch['people'] = Object.create(null);
    function add(id: string, remaining: number) {
      const p = (visible[id] = people[id]);
      if (remaining <= 1) return;
      if (p.father) add(p.father, remaining - 1);
      if (p.mother) add(p.mother, remaining - 1);
    }
    add(focusId, depth);
    const scope = {rootId, focusId, depth, maxDepth, demo, total, people: visible};
    if (!selected?.size) return scope;
    const indices = unknown.length && selected.has(unknownIndex) ? new Set([...selected, ...unknown.map(group => group.index)]) : selected;
    return filterBranch(scope, indices, people);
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
  const relation = (from: string, to: string) => kinship(people, from, to);
  return {branch, profile, person, relation, search, families, allSurnames, defaultSurnames, total, contact: tree.contact};
}

export type Library = ReturnType<typeof library>;
