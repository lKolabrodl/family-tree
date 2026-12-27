import {readFile, realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {surnameLookup} from '../src/utils/surnames.ts';
import {directoryPerson, directoryFamily, manifest, type IDirectoryPerson, type IFamily, type IMember} from './schema.ts';

const rus = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
const latin = 'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya'.split(' ');

/**
 * Преобразует часть имени в допустимый фрагмент ID.
 * Одинаковые буквы с разным представлением в Unicode сначала приводятся к форме NFC.
 */
function slug(value: string) {
  return [...value.toLowerCase().normalize('NFC')]
    .map(c => {
      const n = rus.indexOf(c);
      if (n >= 0) return c === 'ь' || c === 'ъ' ? '' : latin[n];
      if (/[a-z0-9]/.test(c)) return c;
      // Буквы вне таблицы сохраняем по коду Unicode, чтобы имя из другого алфавита не исчезло.
      if (/\p{L}/u.test(c)) return 'u' + c.codePointAt(0)!.toString(16);
      return '-';
    })
    .join('')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Формирует постоянную ссылку на анкету из данных человека и семьи.
 * Переименование файла или изменение отчества не меняет ID.
 *
 * @param family ID семьи, в которой определена анкета.
 * @param p Анкета из папки семьи. Для тёзок можно указать разные suffix.
 * @returns Части ID через дефис в порядке «семья, имя, фамилия, суффикс».
 * @throws Если имя или указанную фамилию нельзя преобразовать в непустую часть ID.
 */
export function generatedId(family: string, p: IDirectoryPerson) {
  const name = slug(p.firstName);
  const last = p.lastName && slug(p.lastName);
  if (!name || (p.lastName && !last)) throw new Error('В имени и фамилии для ID нужны буквы или цифры');
  return [family, name, last, p.suffix].filter(Boolean).join('-');
}

/** Запись для mergeFamilies с исходным путём и папкой, где нужно искать материалы семьи. */
export type IInput = {file: string; value: unknown; folder?: string};

/**
 * Читает локальный JSON в UTF-8. Проверку структуры выполняет вызывающий код.
 *
 * @param dir Абсолютный путь к корню архива после realpath.
 * @param file Проверенный относительный путь к файлу внутри архива.
 * @returns Разобранное значение до проверки по схеме.
 * @throws При ошибке открытия или разбора добавляет к сообщению имя исходного файла.
 */
export async function readJson(dir: string, file: string): Promise<unknown> {
  const path = join(dir, file);
  let content: string;
  try {
    if ((await realpath(path)) !== path) throw new Error();
    content = await readFile(path, 'utf8');
  } catch {
    throw new Error(file + ': не удалось открыть локальный файл');
  }
  try {
    // Некоторые редакторы добавляют в начало файла маркер UTF-8 BOM, который JSON.parse не принимает.
    return JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(file + ': проверь синтаксис JSON. ' + (error as Error).message);
  }
}

/**
 * Выполняет операции группами по 32 элемента, ограничивая число одновременных чтений за один вызов.
 *
 * @param all Элементы в порядке, который нужно сохранить.
 * @param read Асинхронная обработка одного элемента.
 * @returns Результаты в порядке входного массива независимо от времени завершения операций.
 * @throws При ошибке передаёт её вызывающему коду и не запускает следующие группы.
 */
export async function batches<T, R>(all: T[], read: (item: T) => Promise<R>) {
  const output: R[] = [];
  for (let i = 0; i < all.length; i += 32) {
    output.push(...(await Promise.all(all.slice(i, i + 32).map(read))));
  }
  return output;
}

/**
 * Читает tree.json, перечисленные в нём семьи и их анкеты. Заменяет имена файлов анкет
 * объектами с вычисленным ID, сохраняя ссылки на людей из других семей.
 *
 * @param dir Абсолютный путь к корню архива после realpath.
 * @returns Семьи для объединения, начальный ID, настройки фамилий и словарь источников анкет для команды ids.
 * @throws При неверной структуре, повторном пути, совпадающих ID семей или анкет.
 */
export async function readManifest(dir: string) {
  const root = manifest.safeParse(await readJson(dir, 'tree.json'));
  if (!root.success) throw new Error('tree.json: ' + root.error.message);
  surnameLookup(root.data.surnames);
  const paths = root.data.families;
  if (new Set(paths).size !== paths.length) throw new Error('tree.json: одна семья указана дважды');
  const sources = await batches(paths, async file => {
    const parsed = directoryFamily.safeParse(await readJson(dir, file));
    if (!parsed.success) throw new Error(file + ': ' + parsed.error.message);
    return {file, data: parsed.data, folder: file.split('/')[0]};
  });
  const families = new Map<string, string>();
  for (const {file, data} of sources) {
    const previous = families.get(data.id);
    if (previous) throw new Error(file + ': ID семьи ' + data.id + ' уже используется в ' + previous);
    families.set(data.id, file);
  }

  const definitions = new Map<string, string>();
  const files: IInput[] = await batches(sources, async ({file, folder, data}) => {
    /** Различает ссылку по ID, имя файла анкеты и анкету, записанную прямо в family.json. */
    async function member(item: string | IDirectoryPerson): Promise<IMember> {
      // Существование ссылки проверит mergeFamilies. Так команда ids работает и при устаревших ссылках.
      if (typeof item === 'string' && !item.endsWith('.json')) return item;
      const origin = typeof item === 'string' ? folder + '/' + item : file;
      if (typeof item === 'string') {
        const parsed = directoryPerson.safeParse(await readJson(dir, origin));
        if (!parsed.success) throw new Error(origin + ': ' + parsed.error.message);
        item = parsed.data;
      }
      const id = generatedId(data.id, item);
      const previous = definitions.get(id);
      if (previous)
        throw new Error(
          origin +
            ': совпал ID ' +
            id +
            ' с анкетой в ' +
            previous +
            '. Для тёзок укажи разные suffix, для ссылки используй ID.',
        );
      definitions.set(id, origin);
      // Суффикс уже вошёл в ID, а адрес схемы нужен только редактору исходного файла.
      const {$schema, suffix, ...person} = item;
      return {id, ...person};
    }
    const value: IFamily = {};
    if (data.father) value.father = await member(data.father);
    if (data.mother) value.mother = await member(data.mother);
    if (data.children) value.children = await batches(data.children, member);
    return {file, folder, value};
  });
  return {files, rootId: root.data.rootId, surnames: root.data.surnames, placesFile: root.data.placesFile, definitions};
}
