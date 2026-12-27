import {years} from './date.ts';

/**
 * Краткая анкета в архиве дерева. Связи с родственниками хранятся по ID,
 * поэтому одна анкета может встречаться в нескольких ветвях.
 * Фотографии и биография загружаются отдельно при открытии карточки.
 */
export type IPerson = {
  id: string; // *Уникальный ключ анкеты в словаре people.*
  firstName: string;
  gender?: 'female' | 'male';
  lastName?: string;
  maidenName?: string; // *Девичья фамилия для поиска и определения родовой ветви.*
  patronymic?: string;
  birthDate?: string; // *Дата рождения в формате ДД.ММ.ГГГГ.*
  deathDate?: string; // *Дата смерти в формате ДД.ММ.ГГГГ.*
  birthYear?: number; // *Год из полной даты рождения или отдельное значение из анкеты.*
  deathYear?: number; // *Год из полной даты смерти или отдельное значение из анкеты.*
  avatar?: string; // *Адрес миниатюры для портрета.*
  father?: string;
  mother?: string;
  surnameIndex?: number; // *Индекс фамилии во всём архиве для фильтра и цвета ветви.*
  children?: string[];
  partners?: string[];
  birthPlace?: string; // *ID города рождения в справочнике мест.*
  residences?: IResidence[]; // *Периоды проживания. При пустом списке используем место рождения.*
  awardCount?: number; // *Число наград для подписи до загрузки карточки.*
  detail?: string; // *Адрес JSON-файла с дополнительными данными карточки.*
};

/** Координаты центра населённого пункта и подпись для карты. */
export type IPlace = {name: string; region?: string; lat: number; lon: number};
export type IResidence = {city: string; from?: number; to?: number};

/** Настройки одной фамилии из tree.json. */
export type ISurname = {
  name: string; // *Заголовок группы в фильтре.*
  aliases: string[]; // *Другие написания, которые объединяются с основной фамилией.*
  selectedByDefault?: boolean; // *Включать ли группу при открытии начального вида.*
};

/** Контакты создателя дерева для окна «О проекте». */
export type ISiteContact = {name: string; telegram: string; email: string};

/** Данные дерева, доступные сразу после загрузки архива. */
export type ITree = {
  rootId: string; // *ID человека, с которого открывается дерево по умолчанию.*
  places?: Record<string, IPlace>; // *Только места, на которые ссылаются анкеты.*
  surnames?: ISurname[]; // *Словарь фамилий, их вариантов и начальных настроек фильтра.*
  contact?: ISiteContact;
  people: Record<string, IPerson>; // *Анкеты по ID. В видимой ветви остаётся только часть архива.*
};

/**
 * Часть дерева для отображения. Корень архива сохраняется при переходе к другому человеку.
 * Поле rows появляется, когда для показа родственников нужны боковые ветви или потомки.
 */
export type IBranch = ITree & {
  focusId: string; // *ID человека, для которого построена ветвь.*
  depth: number; // *Число отображаемых поколений.*
  maxDepth: number; // *Максимальная глубина для текущего представления.*
  total: number; // *Число анкет во всём архиве до фильтрации.*
  selected?: ReadonlySet<number>; // *Индексы выбранных фамилий для окраски портретов и линий.*
  rows?: string[][]; // *ID людей по поколениям сверху вниз. Порядок внутри ряда уточняет layout.*
};

/** Результаты поиска. Флаг more означает, что за пределами списка есть ещё совпадения. */
export type ISearchResult = {items: IPerson[]; more: boolean};

/** Снимок или скан документа с миниатюрой и ссылкой на изображение для просмотра. */
export type IPicture = {file: string; caption?: string; thumbnail: string; url: string};

/** Награда в карточке человека с описанием и подтверждающими документами. */
export type IAward = {
  name: string;
  reason?: string;
  date?: number | string; // *Год числом или полная дата награждения строкой.*
  icon?: string; // *Маленький значок в карточке и в списке наград.*
  image?: string; // *Отдельное изображение для просмотра крупным планом.*
  hint?: string;
  documents?: IPicture[];
  documentLabel?: string;
  link?: string;
};

/** Дополнительные данные, которые карточка запрашивает по адресу из IPerson.detail. */
export type IDetail = {story?: string; photos: IPicture[]; documents?: IPicture[]; awards?: IAward[]};

/** Данные карточки с полными анкетами ближайших родственников вместо их ID. */
export type IProfile = IDetail & {
  person: IPerson;
  parents: IPerson[];
  siblings: IPerson[]; // *Братья и сёстры хотя бы по одному общему родителю.*
  partners: IPerson[];
  children: IPerson[];
};

/** Верхняя граница глубины для дерева прямых предков и параметра depth в URL. */
export const MAX_GENERATIONS = 10;

/**
 * Считает поколения по самой длинной линии предков. Сам человек занимает первое поколение.
 * Например, если известны только человек, его мать и дедушка по матери, глубина равна трём.
 *
 * @param tree Дерево с проверенными ссылками на родителей.
 * @param id ID человека, от которого начинается обход.
 * @param cap Максимальное число поколений, включая начальное. Ожидается целое число от единицы.
 * @returns Глубина более длинной из двух родительских ветвей с учётом ограничения.
 */
export function generations(tree: ITree, id: string, cap = MAX_GENERATIONS): number {
  const {father, mother} = tree.people[id];
  // Последнее доступное поколение уже занято текущим человеком.
  if (cap === 1 || !(father || mother)) return 1;
  // Родители занимают один ряд. Их ветви расходуют оставшуюся глубину независимо друг от друга.
  return 1 + Math.max(father ? generations(tree, father, cap - 1) : 0, mother ? generations(tree, mother, cap - 1) : 0);
}

/** Собирает имя, отчество и фамилию для карточки и поиска, пропуская отсутствующие части. */
export const fullName = (p: IPerson): string => [p.firstName, p.patronymic, p.lastName].filter(Boolean).join(' ');

/** Возвращает имя и фамилию для подписи портрета. Если фамилия неизвестна, оставляет только имя. */
export const shortName = (p: IPerson): string => [p.firstName, p.lastName].filter(Boolean).join(' ');

const awardPlural = new Intl.PluralRules('ru');

/**
 * Формирует подсказку и доступное имя кнопки с портретом.
 *
 * @param p Краткая анкета с известными годами жизни и числом наград.
 * @returns Полное имя, годы жизни и число наград, если они есть.
 */
export function treeLabel(p: IPerson): string {
  const label = [fullName(p), years(p)].filter(Boolean).join(' ');
  if (!p.awardCount) return label;
  // В русском языке форма зависит и от десятков. Например, «11 наград», но «21 награда».
  const form = awardPlural.select(p.awardCount);
  const noun = form === 'one' ? 'награда' : form === 'few' ? 'награды' : 'наград';
  return label + ' · ' + p.awardCount + ' ' + noun;
}
