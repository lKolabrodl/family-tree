import type {ILibrary} from './library.ts';
import {MAX_GENERATIONS} from './tree.ts';

type IDefaults = Pick<ILibrary, 'defaultSurnames'>;

/**
 * Создаёт адрес для перехода к человеку или возврата к началу дерева.
 *
 * @param current Текущий адрес страницы. Исходный объект остаётся без изменений.
 * @param personId ID человека для размещения в центре дерева. Без ID открывается начальный вид.
 * @returns Новый URL без параметров карты, карточки и глубины. Остальные параметры сохраняются.
 */
export function treeUrl(current: URL, personId?: string): URL {
  const next = viewUrl(current, false);
  next.searchParams.delete('depth');
  next.hash = personId ?? '';
  return next;
}

/** При смене режима сохраняем корень и глубину дерева, чтобы к ним можно было вернуться. */
export function viewUrl(current: URL, map: boolean, personId?: string): URL {
  const next = new URL(current);
  next.searchParams.delete('card');
  if (map) next.searchParams.set('view', 'map');
  else if (next.searchParams.get('view') === 'map') next.searchParams.delete('view');
  if (map && personId) next.searchParams.set('person', personId);
  else if (map || current.searchParams.get('view') === 'map') next.searchParams.delete('person');
  return next;
}

/**
 * Определяет запрошенное число поколений по параметру `depth`.
 * Если он отсутствует или выходит за допустимые пределы, для начального вида
 * запрашивает три поколения, а для ссылки на человека — максимальную глубину.
 *
 * @param url Адрес дерева с необязательным ID человека после `#`.
 * @returns Глубина до учёта числа известных поколений в выбранной ветке.
 */
export function requestedDepth(url: URL): number {
  const depth = Number(url.searchParams.get('depth'));
  if (Number.isInteger(depth) && depth >= 2 && depth <= MAX_GENERATIONS) return depth;
  return url.hash ? MAX_GENERATIONS : 3;
}

/**
 * Выбирает фильтр фамилий при загрузке страницы или переходе к другой ветке.
 * Прямые ссылки на человека, карточку или заданную глубину открываются без фильтра.
 *
 * @param archive Архив с настройками начального выбора фамилий.
 * @param url Адрес открываемой страницы.
 * @returns Индексы выбранных фамилий или пустое множество для дерева без фильтра.
 */
export function initialSelection(archive: IDefaults, url: URL): ReadonlySet<number> {
  if (url.hash || url.searchParams.has('depth') || url.searchParams.has('card')) return new Set();
  return archive.defaultSurnames;
}

/**
 * Проверяет, совпадает ли текущий вид дерева с начальным, чтобы скрыть кнопку «К началу».
 *
 * @param archive Архив с настройками начального выбора фамилий.
 * @param url Текущий адрес страницы.
 * @param selected Индексы активных фамилий. Порядок выбора не влияет на результат.
 */
export function isStartView(archive: IDefaults, url: URL, selected: ReadonlySet<number>): boolean {
  // Карточка открывается поверх дерева, поэтому сам по себе параметр card не меняет вид за ней.
  if (url.hash || url.searchParams.has('depth')) return false;
  const defaults = archive.defaultSurnames;
  return selected.size === defaults.size && [...selected].every(index => defaults.has(index));
}
