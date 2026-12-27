import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {documentPath, mediaLists, mediaPath, readTree, type source} from './data.ts';
import {digest, imageBuilder} from './images.ts';
import {awardImages, prepareAwards, storyAwards} from './awards.ts';
import type {IAward, IPerson, IPicture, ITree} from '../src/utils/tree.ts';
import {surnameNumbers} from '../src/utils/surnames.ts';

/**
 * Готовит результат рядом с целевой папкой и заменяет её после успешной сборки.
 * Если установка новой версии завершается ошибкой, пытается вернуть предыдущую папку на место.
 *
 * @param target Папка публикации. При полной сборке это dist, при обновлении данных — каталог архива.
 * @param build Заполняет пустой временный каталог. До завершения функции прежняя версия доступна по target.
 * @throws Передаёт ошибку сборки или операции с каталогами вызывающему коду.
 */
export async function publish(target: string, build: (next: string) => Promise<void>) {
  const parent = dirname(target);
  await mkdir(parent, {recursive: true});
  // Соседние каталоги находятся на одном диске, поэтому для замены достаточно переименований.
  const temp = await mkdtemp(join(parent, '.family-build-'));
  const next = join(temp, 'next'),
    previous = join(temp, 'previous');
  await mkdir(next);
  try {
    await build(next);
  } catch (error) {
    await rm(temp, {recursive: true, force: true});
    throw error;
  }
  let moved = false;
  try {
    await rename(target, previous);
    moved = true;
  } catch (e) {
    // При первой сборке старой версии ещё нет. Остальные ошибки переноса прерывают публикацию.
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
      await rm(temp, {recursive: true, force: true, maxRetries: 3});
      throw e;
    }
  }
  try {
    await rename(next, target);
  } catch (e) {
    // Сначала возвращаем предыдущую версию. Если это не удалось, она останется во временной папке.
    if (moved) await rename(previous, target);
    await rm(temp, {recursive: true, force: true, maxRetries: 3});
    throw e;
  }
  await rm(temp, {recursive: true, force: true, maxRetries: 3});
}

/**
 * Готовит архив для браузера. В tree.json попадают краткие анкеты и связи,
 * в profiles — данные карточек, в media — обработанные фотографии и сканы.
 *
 * @param storage Каталог с исходными анкетами и материалами семей.
 * @param output Каталог новой версии архива, отдельный от предыдущей сборки.
 * @param previous Каталог старой версии для повторного использования WebP. Может отсутствовать.
 * @throws При недоступном или повреждённом материале добавляет к ошибке ID владельца анкеты.
 */
export async function prepare(storage: ReturnType<typeof source>, output: string, previous: string) {
  const archive = await readTree(storage);
  const numbers = surnameNumbers(archive.people, archive.surnames);
  const tree: ITree = {rootId: archive.rootId, surnames: archive.surnames, contact: archive.contact, places: archive.places, people: Object.create(null)};
  await mkdir(join(output, 'media'), {recursive: true});
  await mkdir(join(output, 'profiles'), {recursive: true});
  const image = imageBuilder(join(output, 'media'), join(previous, 'media'));
  const illustrations = await awardImages(storage.dir);
  const records = Object.values(archive.people);
  // Одновременно обрабатываем до четырёх анкет, чтобы ограничить расход памяти на декодирование.
  // allSettled ждёт и остальные записи при ошибке, иначе удаление временной папки может прервать запись файлов.
  for (let i = 0; i < records.length; i += 4) {
    const batch = records.slice(i, i + 4);
    const results = await Promise.allSettled(
      batch.map(async p => {
        // Перечисляем поля явно, чтобы исходные пути и содержимое карточек не попали в общий индекс.
        const {id, firstName, lastName, patronymic, birthYear, deathYear, father, mother} = p;
        const person: IPerson = {
          id,
          firstName,
          gender: p.gender,
          lastName,
          maidenName: p.maidenName,
          patronymic,
          birthDate: p.birthDate,
          deathDate: p.deathDate,
          birthYear,
          deathYear,
          birthPlace: p.birthPlace,
          residences: p.residences,
          father,
          mother,
          surnameIndex: numbers.get(id),
        };
        if (p.children.length) person.children = p.children;
        if (p.partners.length) person.partners = p.partners;
        const avatar = p.avatar ?? p.photo;
        const photos: IPicture[] = [];
        const documents = new Map<string, IPicture>();
        const lists = mediaLists(p);
        let story = p.description;
        let awards: IAward[] | undefined;
        try {
          if (p.descriptionFile) {
            const path = await mediaPath(storage.dir, 'stories', p.descriptionFile, p.folder);
            const markdown = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
            story = [story, markdown].filter(Boolean).join('\n\n');
          }
          for (const page of lists.documents) {
            const path = await documentPath(storage.dir, page.file, p.folder);
            documents.set(page.file, {...page, ...await image(path, 'document')});
          }
          // Явный пустой массив отключает автоматический поиск наград в тексте истории.
          const entries = p.awards ?? storyAwards(story ?? '');
          if (entries.length) awards = await prepareAwards(storage.dir, documents, entries, image, illustrations);
          if (awards?.length) person.awardCount = awards.length;
          for (const item of lists.photos) {
            const path = await mediaPath(storage.dir, 'photos', item.file, p.folder);
            const urls = await image(path, 'large');
            if (item.file === avatar) person.avatar = urls.thumbnail;
            photos.push({...item, ...urls});
          }
          if (avatar && !person.avatar) {
            // Для портрета вне альбома достаточно миниатюры. Полноразмерное фото не публикуем.
            const path = await mediaPath(storage.dir, 'photos', avatar, p.folder);
            person.avatar = (await image(path, 'thumb')).thumbnail;
          }
        } catch (e) {
          throw new Error(id + ': ' + (e as Error).message);
        }
        if (story || photos.length || documents.size || awards) {
          // Адрес карточки меняется вместе с её содержимым, поэтому браузер может кешировать прежние файлы.
          const json = JSON.stringify({story, photos, documents: documents.size ? [...documents.values()] : undefined, awards});
          const file = digest(json) + '.json';
          await writeFile(join(output, 'profiles', file), json);
          person.detail = '/archive/profiles/' + file;
        }
        return person;
      }),
    );
    // Порядок анкет определяет исходный массив, даже если обработка фотографий завершилась в другом порядке.
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
      tree.people[result.value.id] = result.value;
    }
  }
  const json = JSON.stringify(tree);
  await writeFile(join(output, 'tree.json'), json);
  console.log('Семейные файлы · анкет', records.length);
}

/** Обновляет только каталог архива, используя его предыдущую версию как источник готовых изображений. */
export const buildArchive = (storage: ReturnType<typeof source>, target: string) =>
  publish(target, next => prepare(storage, next, target));
