export type Person = {
  id: string;
  firstName: string;
  lastName?: string;
  maidenName?: string;
  patronymic?: string;
  birthYear?: number;
  deathYear?: number;
  avatar?: string;
  father?: string;
  mother?: string;
  surnameIndex?: number;
  children?: string[];
  partners?: string[];
  detail?: string;
};

export type Tree = {
  demo: boolean;
  rootId: string;
  people: Record<string, Person>;
};

export type Branch = Tree & {focusId: string; depth: number; maxDepth: number; total: number; selected?: ReadonlySet<number>};
export type SearchResult = {items: Person[]; more: boolean};
export type Picture = {file: string; caption?: string; thumbnail: string; url: string};
export type Detail = {story?: string; photos: Picture[]};
export type Profile = Detail & {
  person: Person;
  parents: Person[];
  siblings: Person[];
  partners: Person[];
  children: Person[];
};

export function generations(tree: Tree, id: string, cap = 10): number {
  const {father, mother} = tree.people[id];
  if (cap === 1 || !(father || mother)) return 1;
  return 1 + Math.max(father ? generations(tree, father, cap - 1) : 0, mother ? generations(tree, mother, cap - 1) : 0);
}

export const fullName = (p: Person) => [p.firstName, p.patronymic, p.lastName].filter(Boolean).join(' ');

export const shortName = (p: Person) => [p.firstName, p.lastName].filter(Boolean).join(' ');

export function years(p: Person) {
  if (p.deathYear) return (p.birthYear ?? '?') + ' – ' + p.deathYear;
  return p.birthYear ? String(p.birthYear) : '';
}
