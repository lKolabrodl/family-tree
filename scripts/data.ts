import {readdir, realpath, stat} from 'node:fs/promises';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {familySchema, siteContact, type IAwardEntry, type IEntry, type IFamily, type IMember} from './schema.ts';
import {batches, readJson, readManifest, type IInput} from './manifest.ts';
import type {ITree} from '../src/utils/tree.ts';
import {attachPlaces} from './places.ts';
import {normalizeDates} from '../src/utils/date.ts';

/** Анкета после объединения семей. Связи содержат ID, а пути к файлам ещё относятся к исходному архиву. */
export type IRecordPerson = IEntry & {
  folder?: string; // *Папка семьи, в которой определена анкета, даже если на неё ссылаются другие семьи.*
  father?: string;
  mother?: string;
  children: string[];
  partners: string[];
};

/** Дерево до публикации с исходными анкетами, именами медиафайлов и связями в обе стороны. */
export type IArchive = Omit<ITree, 'people'> & {people: Record<string, IRecordPerson>};

/** Корень проекта, вычисленный относительно скрипта независимо от рабочей папки процесса. */
export const baseDir = fileURLToPath(new URL('../', import.meta.url));
/** Локальный архив, который также используется командой init:data. */
export const defaultDir = join(baseDir, 'data');

/**
 * Выбирает каталог анкет для сборки и проверок.
 * Относительный DATA_DIR отсчитывается от рабочей папки процесса. Без него используется data в проекте.
 */
export function source() {
  return {dir: process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : defaultDir};
}

/** Проверенная семья и все её участники в порядке «отец, мать, дети» для второго прохода. */
type IFamilyRecord = {file: string; data: IFamily; members: IMember[]};

/** Извлекает ID из полной анкеты или возвращает готовую ссылку. */
const personId = (entry: IMember) => (typeof entry === 'string' ? entry : entry.id);

/** Сохраняет порядок первого появления родственников при повторных ссылках на одну связь. */
const addUnique = (ids: string[], id: string) => {
  if (!ids.includes(id)) ids.push(id);
};

/**
 * Проверяет все линии предков, включая семьи, не связанные с корнем дерева.
 *
 * @param people Анкеты после проверки существования всех ссылок на родителей.
 * @throws Если человек оказывается собственным предком. Сообщение содержит цепочку ID.
 */
function checkCycles(people: ITree['people']) {
  // Общий предок в разных ветвях допустим. Цикл возникает лишь при возврате
  // в текущую цепочку path. В done попадают уже проверенные ветви целиком.
  const done = new Set<string>();
  const path = new Set<string>();
  function visit(id: string) {
    if (done.has(id)) return;
    if (path.has(id)) throw new Error('Цикл в родословной: ' + [...path, id].join(' → '));
    path.add(id);
    const {father, mother} = people[id];
    if (father) visit(father);
    if (mother) visit(mother);
    path.delete(id);
    done.add(id);
  }
  for (const id of Object.keys(people)) {
    visit(id);
  }
}

/**
 * Объединяет семейные записи в архив и строит обратные связи от родителей к детям и между партнёрами.
 * Анкета определяется один раз, но её ID можно использовать в других семьях в любом порядке.
 *
 * @param inputs Содержимое семейных файлов с именами источников для диагностики.
 * @param initialId Корень из tree.json. Без явно заданного корня выбирается первый ребёнок,
 * а если детей нет, первая доступная анкета.
 * @returns Архив с проверенными датами, ссылками и списками родственников.
 * @throws При неверном формате, дубликатах анкет, противоречивых связях или цикле в родословной.
 */
export function mergeFamilies(inputs: IInput[], initialId?: string): IArchive {
  // ID из архива, включая «constructor», должны обозначать только реальные анкеты.
  const people: IArchive['people'] = Object.create(null);
  const definedIn = new Map<string, string>();
  const families: IFamilyRecord[] = [];
  let rootId = initialId;
  let firstChild: string | undefined;
  // Первый проход собирает определения. Файл со ссылкой может встретиться раньше самой анкеты.
  for (const {file, value, folder} of inputs) {
    const parsed = familySchema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const at = issue.path.join('.') || 'семья';
      // Участник семьи может быть ссылкой или объектом. Для ошибки в анкете показываем
      // конкретное поле, например children.0.birthDate, вместо общей ошибки выбора формата.
      const detail =
        issue.code === 'invalid_union'
          ? issue.errors.flat().find(e => e.path.length > 0 || e.code === 'unrecognized_keys')
          : undefined;
      if (detail) throw new Error(file + ' → ' + [at, ...detail.path].join('.') + ': ' + detail.message);
      throw new Error(file + ' → ' + at + ': ' + issue.message);
    }
    const data = parsed.data;
    if (data.rootId) {
      if (rootId) throw new Error(file + ': оставь rootId только в одном файле');
      rootId = data.rootId;
    }
    if (data.children?.length) firstChild ??= personId(data.children[0]);
    const members = [data.father, data.mother, ...(data.children ?? [])].filter((p): p is IMember => p !== undefined);
    if (!members.length) throw new Error(file + ': не указаны члены семьи');
    const used = new Set<string>();
    for (const m of members) {
      const id = personId(m);
      if (used.has(id)) throw new Error(file + ': человек ' + id + ' указан дважды в одной семье');
      used.add(id);
      if (typeof m === 'string') continue;
      if (definedIn.has(id)) throw new Error(file + ': анкета ' + id + ' уже есть в ' + definedIn.get(id) + '. Используй ссылку по id.');
      definedIn.set(id, file);
      people[id] = {...m, children: [], partners: []};
      normalizeDates(people[id], file);
      if (folder) people[id].folder = folder;
    }
    families.push({file, data, members});
  }

  // Во втором проходе все ID уже известны. Здесь можно проверить ссылки и заполнить обе стороны связи.
  for (const {file, data, members} of families) {
    for (const m of members) {
      if (!people[personId(m)]) throw new Error(file + ': нет анкеты для ' + personId(m));
    }
    // Роль в семье подсказывает пол только при отсутствии явного значения в анкете.
    if (data.father) people[personId(data.father)].gender ??= 'male';
    if (data.mother) people[personId(data.mother)].gender ??= 'female';
    if (data.father && data.mother) {
      const f = personId(data.father),
        m = personId(data.mother);
      addUnique(people[f].partners, m);
      addUnique(people[m].partners, f);
    }
    for (const child of data.children ?? []) {
      const p = people[personId(child)];
      for (const role of ['father', 'mother'] as const) {
        if (!data[role]) continue;
        const id = personId(data[role]);
        if (p[role] && p[role] !== id) throw new Error(file + ': для ' + p.id + ' уже задан другой родитель (' + role + ')');
        p[role] = id;
        addUnique(people[id].children, p.id);
      }
    }
  }
  rootId ??= firstChild ?? Object.keys(people)[0];
  if (!rootId) throw new Error('Нет семей. Добавь хотя бы один файл .json');
  if (!people[rootId]) throw new Error('Нет анкеты для rootId ' + rootId);
  checkCycles(people);
  return {people, rootId};
}

/**
 * Читает исходный архив в одном из двух форматов.
 * При наличии tree.json загружает перечисленные семьи и необязательные контакты.
 * В старом формате каждый JSON-файл непосредственно в корне считается отдельной семьёй.
 *
 * @param storage Каталог с исходными данными, выбранный функцией `source`.
 * @returns Объединённое дерево с настройками фамилий и контактами, если они заданы.
 */
export async function readTree({dir}: ReturnType<typeof source>): Promise<IArchive> {
  const root = await realpath(dir);
  const entries = await readdir(root, {withFileTypes: true});
  if (entries.some(file => file.name === 'tree.json')) {
    const {files, rootId, surnames, placesFile} = await readManifest(root);
    const archive: IArchive = {...mergeFamilies(files, rootId), surnames};
    attachPlaces(archive, placesFile, placesFile ? await readJson(root, placesFile) : undefined);
    if (entries.some(file => file.name === 'site-contact.json')) {
      const contact = siteContact.safeParse(await readJson(root, 'site-contact.json'));
      if (!contact.success) throw new Error('site-contact.json: ' + contact.error.message);
      archive.contact = contact.data;
    }
    return archive;
  }
  // В старом формате нет списка семей. Сортировка делает выбор первого ребёнка воспроизводимым.
  const names = entries
    .filter(e => e.isFile() && e.name.endsWith('.json'))
    .map(e => e.name)
    .sort();
  const files = await batches(names, async file => ({file, value: await readJson(root, file)}));
  return mergeFamilies(files);
}

/**
 * Находит обычный файл в указанной папке архива и проверяет его фактическое расположение.
 *
 * @param dir Корень исходного архива.
 * @param folder Вид материалов. Общие значки лежат в awards, фотографии и истории — в папке семьи.
 * @param name Имя файла, прошедшее проверку схемы.
 * @param familyDir Папка владельца анкеты. Пустая строка означает корень архива.
 * @returns Абсолютный путь к существующему файлу.
 * @throws Если файл отсутствует, находится вне ожидаемой папки или имеет другое имя.
 */
export async function mediaPath(dir: string, folder: 'photos' | 'documents' | 'stories' | 'awards' | 'awards/image', name: string, familyDir = '') {
  const root = join(await realpath(dir), familyDir, folder);
  // Сравниваем путь после раскрытия ссылок, чтобы подмена файла ссылкой не сменила источник.
  const real = await realpath(join(root, name));
  if (dirname(real) !== root || basename(real) !== name || !(await stat(real)).isFile()) {
    throw new Error('Нужен обычный файл в папке ' + folder);
  }
  return real;
}

/** Старые архивы хранят наградные листы и другие сканы вместе с фотографиями. */
export async function documentPath(dir: string, name: string, familyDir?: string) {
  try {
    return await mediaPath(dir, 'documents', name, familyDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return mediaPath(dir, 'photos', name, familyDir);
  }
}

/**
 * Первое упоминание файла задаёт порядок, последнее в том же списке — подпись.
 * Страницы наград дополняют список документов и не дублируются в фотоальбоме.
 */
export function mediaLists(p: IRecordPerson) {
  const photos = new Map(pictures(p.photos).map(item => [item.file, item]));
  const documents = new Map(pictures(p.documents).map(item => [item.file, item]));
  for (const award of p.awards ?? []) {
    for (const page of pictures(award.document)) {
      if (!documents.has(page.file)) documents.set(page.file, page);
    }
  }
  for (const file of documents.keys()) {
    photos.delete(file);
  }
  return {photos: [...photos.values()], documents: [...documents.values()]};
}

/**
 * Приводит запись о снимке, массив страниц или одиночное имя файла к одному формату.
 *
 * @param input Содержимое поля photos, documents или document. Отсутствующее поле даёт пустой список.
 * @returns Объекты с именем файла и необязательной подписью в исходном порядке.
 */
export function pictures(input: IAwardEntry['document']) {
  const list = input === undefined ? [] : Array.isArray(input) ? input : [input];
  return list.map(item => typeof item === 'string' ? {file: item} : item);
}
