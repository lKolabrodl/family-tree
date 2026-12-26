export type Person = {
  id: string;
  firstName: string;
  gender?: 'female' | 'male';
  lastName?: string;
  maidenName?: string;
  patronymic?: string;
  birthDate?: string;
  deathDate?: string;
  birthYear?: number;
  deathYear?: number;
  avatar?: string;
  father?: string;
  mother?: string;
  surnameIndex?: number;
  children?: string[];
  partners?: string[];
  awardCount?: number;
  detail?: string;
};

export type Surname = {name: string; aliases: string[]; selectedByDefault?: boolean};
export type SiteContact = {name: string; telegram: string; email: string};

export type Tree = {
  demo: boolean;
  rootId: string;
  surnames?: Surname[];
  contact?: SiteContact;
  people: Record<string, Person>;
};

export type Branch = Tree & {
  focusId: string;
  depth: number;
  maxDepth: number;
  total: number;
  selected?: ReadonlySet<number>;
  rows?: string[][];
};
export type SearchResult = {items: Person[]; more: boolean};
export type Picture = {file: string; caption?: string; thumbnail: string; url: string};
export type Award = {
  name: string;
  reason?: string;
  date?: number | string;
  icon?: string;
  hint?: string;
  documents?: Picture[];
  documentLabel?: string;
  link?: string;
};
export type Detail = {story?: string; photos: Picture[]; awards?: Award[]};
export type Profile = Detail & {
  person: Person;
  parents: Person[];
  siblings: Person[];
  partners: Person[];
  children: Person[];
};

export const MAX_GENERATIONS = 10;

export function generations(tree: Tree, id: string, cap = MAX_GENERATIONS): number {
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

const awardPlural = new Intl.PluralRules('ru');

export function treeLabel(p: Person): string {
  const label = [fullName(p), years(p)].filter(Boolean).join(' ');
  if (!p.awardCount) return label;
  const form = awardPlural.select(p.awardCount);
  const noun = form === 'one' ? 'награда' : form === 'few' ? 'награды' : 'наград';
  return label + ' · ' + p.awardCount + ' ' + noun;
}

const ageFormat = new Intl.NumberFormat('ru', {style: 'unit', unit: 'year', unitDisplay: 'long'});

function monthDay(date: string): number {
  const [day, month] = date.split('.').map(Number);
  return month * 100 + day;
}

export function ageInYears(p: Person, today = new Date()): number | undefined {
  if (!p.birthDate && !p.birthYear) return;
  const start = p.birthYear ?? Number(p.birthDate?.slice(-4));
  const end = p.deathYear ?? (p.deathDate ? Number(p.deathDate.slice(-4)) : today.getFullYear());
  let age = end - start;
  if (p.birthDate && (p.deathDate || !p.deathYear)) {
    const until = p.deathDate ? monthDay(p.deathDate) : (today.getMonth() + 1) * 100 + today.getDate();
    if (until < monthDay(p.birthDate)) age--;
  }
  return age >= 0 ? age : undefined;
}

export function lifeDates(p: Person, today = new Date()): string {
  const birth = p.birthDate ?? p.birthYear;
  const death = p.deathDate ?? p.deathYear;
  if (!birth) return death ? '? – ' + death : '';
  const dates = death ? birth + ' – ' + death : String(birth);
  const age = ageInYears(p, today);
  // У исторических персон часто известен только год рождения.
  if (age === undefined || (!death && age >= 100)) return dates;
  return dates + ' (' + (age === 0 ? 'меньше года' : ageFormat.format(age)) + ')';
}
