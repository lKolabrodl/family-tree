import {fullName, generations, type IBranch, type IPerson, type IProfile, type ISearchResult, type ITree} from './tree.ts';
import {kinship, type IKinship} from './kinship.ts';
import {filterBranch, surnameGroups, surnameKey, surnameLookup, surnameNumbers, type ISurnameGroup} from './surnames.ts';
import {years} from './date.ts';

type ISearchEntry = {person: IPerson; text: string; keys: string[]};

const clean = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim();
const collator = new Intl.Collator('ru', {sensitivity: 'base'});

/**
 * Хранит полное семейное дерево и готовит данные для поиска, карточек и схемы.
 * Каждый экземпляр работает со своим архивом. Выбор ветки не ограничивает поиск и расчёт родства.
 */
export class Library {
  /** Число людей во всём архиве. */
  public readonly total: number;
  /** Контакты создателя дерева, если они указаны в архиве. */
  public readonly contact: ITree['contact'];
  public readonly places: ITree['places'];
  /** Индексы всех пунктов фильтра фамилий. */
  public readonly allSurnames: ReadonlySet<number>;
  /** Индексы фамилий, выбранных при первом открытии дерева. */
  public readonly defaultSurnames: ReadonlySet<number>;

  private readonly tree: ITree;
  private readonly lookup: ReturnType<typeof surnameLookup>;
  private readonly groups: ISurnameGroup[];
  private readonly unknownIndices: number[];
  private index?: ISearchEntry[];

  /** Принимает загруженное дерево с проверенными связями между анкетами. */
  public constructor(tree: ITree) {
    const {rootId, surnames} = tree;
    this.lookup = surnameLookup(surnames);

    // У словаря без прототипа даже «constructor» можно использовать как ID человека.
    const people: ITree['people'] = Object.assign(Object.create(null), tree.people);
    if (people[rootId].surnameIndex === undefined) {
      for (const [id, surnameIndex] of surnameNumbers(people, surnames)) {
        people[id] = {...people[id], surnameIndex};
      }
    }
    this.tree = {...tree, people};
    this.total = Object.keys(people).length;
    this.contact = tree.contact;
    this.places = tree.places;

    // В фильтре у людей без фамилии один пункт, на схеме у каждого остаётся свой цвет.
    const groups = surnameGroups(people, surnames);
    this.groups = groups.filter(group => group.name);
    const unknown = groups.filter(group => !group.name);
    this.unknownIndices = unknown.map(group => group.index);
    if (unknown.length) {
      this.groups.push({
        name: 'Фамилия неизвестна', aliases: ['без фамилии', 'не знаю'],
        index: unknown[0].index, members: unknown.flatMap(group => group.members),
      });
    }
    this.groups.sort((a, b) => collator.compare(a.name, b.name));
    this.allSurnames = new Set(this.groups.map(group => group.index));
    this.defaultSurnames = new Set(
      this.groups.filter(group => this.lookup.get(surnameKey(group.name))?.selectedByDefault).map(group => group.index),
    );
  }

  /** Возвращает анкету по ID или `undefined`, если человека нет в архиве. */
  public person(id: string): IPerson | undefined {
    return this.tree.people[id];
  }

  /** Возвращает группы людей для фильтра фамилий в алфавитном порядке. */
  public families(): ISurnameGroup[] {
    return this.groups;
  }

  /**
   * Собирает ближайших родственников для карточки человека с известным ID.
   * Фотографии и историю жизни карточка загружает отдельно.
   */
  public profile(id: string): IProfile {
    const {people} = this.tree;
    const person = people[id];
    const parents = [person.father, person.mother].filter((key): key is string => !!key);
    // Родные братья и сёстры встречаются в списках детей обоих родителей.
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

  /**
   * Определяет родство с точки зрения выбранного человека.
   *
   * @param from ID человека, от которого строится путь.
   * @param to ID родственника, для которого нужно определить степень родства.
   * @param personal Начинается ли путь с человека, который отметил себя в дереве.
   * @returns Название родства и путь между людьми или `undefined`, если связь неизвестна.
   */
  public relation(from: string, to: string, personal = true): IKinship | undefined {
    return kinship(this.tree.people, from, to, personal);
  }

  /**
   * Ищет людей по имени, вариантам фамилии и датам жизни во всём архиве.
   *
   * @param query Все слова запроса должны встретиться в данных одного человека.
   * @param limit Максимальное число анкет в ответе.
   * @returns Найденные анкеты и признак `more`, если за пределами списка есть ещё совпадения.
   */
  public search(query: string, limit = 30): ISearchResult {
    // Собираем индекс один раз при первом поиске, чтобы не замедлять открытие дерева.
    this.index ??= this.buildSearchIndex();
    const words = clean(query).split(/\s+/).map(word => ({word, key: surnameKey(word)}));
    const items: IPerson[] = [];
    for (const {person, text, keys} of this.index) {
      if (!words.every(({word, key}) => text.includes(word) || keys.includes(key))) continue;
      if (items.length === limit) return {items, more: true};
      items.push(person);
    }
    return {items, more: false};
  }

  /**
   * Собирает видимую часть дерева для выбранного человека.
   *
   * @param id ID человека в центре схемы. Для неизвестного ID используется корень дерева.
   * @param requested Число поколений вместе с выбранным человеком.
   * @param selected Индексы фамилий. При активном фильтре учитываются все доступные поколения
   * и родственники за пределами прямой линии предков.
   */
  public branch(id: string, requested: number, selected?: ReadonlySet<number>): IBranch {
    const {people, rootId} = this.tree;
    const focusId = id in people ? id : rootId;
    const maxDepth = generations(this.tree, focusId);
    const depth = selected?.size ? maxDepth : Math.min(maxDepth, Math.max(2, requested));
    const visible: IBranch['people'] = Object.create(null);
    function add(id: string, remaining: number) {
      const person = people[id];
      visible[id] = person;
      if (remaining <= 1) return;
      if (person.father) add(person.father, remaining - 1);
      if (person.mother) add(person.mother, remaining - 1);
    }
    add(focusId, depth);
    const scope = {rootId, focusId, depth, maxDepth, total: this.total, people: visible};
    if (!selected?.size) return scope;

    // Общий пункт «Фамилия неизвестна» представляет все отдельные группы без фамилии.
    const indices = this.unknownIndices.length && selected.has(this.unknownIndices[0])
      ? new Set([...selected, ...this.unknownIndices])
      : selected;
    return filterBranch(scope, indices, people);
  }

  private variants(name?: string): string[] {
    const entry = this.lookup.get(surnameKey(name));
    return entry ? [entry.name, ...entry.aliases] : [];
  }

  private buildSearchIndex(): ISearchEntry[] {
    return Object.values(this.tree.people)
      .sort((a, b) =>
        collator.compare(a.lastName || '', b.lastName || '') ||
        collator.compare(a.firstName, b.firstName) ||
        a.id.localeCompare(b.id),
      )
      .map(person => {
        const {lastName, maidenName, birthDate, deathDate} = person;
        const fields = [fullName(person), maidenName, ...this.variants(lastName), ...this.variants(maidenName), birthDate, deathDate, years(person)];
        return {person, text: clean(fields.filter(Boolean).join(' ')), keys: [surnameKey(lastName), surnameKey(maidenName)]};
      });
  }
}

/** Публичные методы и свойства архива, которыми пользуются компоненты. */
export type ILibrary = Pick<Library, keyof Library>;
