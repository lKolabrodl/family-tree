import {readdir, readFile} from 'node:fs/promises';
import {join, parse} from 'node:path';
import sharp from 'sharp';
import {baseDir, mediaPath, pictures} from './data.ts';
import {photo, type IAwardEntry} from './schema.ts';
import type {imageBuilder} from './images.ts';
import type {IAward, IPicture} from '../src/utils/tree.ts';

// Общее назначение награды не подменяет личную запись из наградного листа.
const wartime = 'Вручали за храбрость, стойкость и мужество в годы войны';
/** Правила распознавания названия, имя встроенного значка без расширения и необязательная подсказка. */
const catalogue: [RegExp, string, string?][] = [
  [/^орден святого станислава (?:iii|3(?:-й)?) степени$/, 'stanislav-3'],
  [/^орден святого владимира (?:iv|4(?:-й)?) степени с мечами и бантом$/, 'vladimir-4-swords-bow'],
  [/^орден святого георгия (?:iv|4(?:-й)?) степени$/, 'george-4'],
  [/^орден святой анны (?:iv|4(?:-й)?) степени с надписью за храбрость$/, 'anna-4'],
  [/^георгиевское оружие$/, 'george-weapon'],
  [/^орден святой анны (?:iii|3(?:-й)?) степени$/, 'anna-3'],
  [/^орден святой анны (?:iii|3(?:-й)?) степени с мечами и бантом$/, 'anna-3-swords-bow'],
  [/^орден святого станислава (?:ii|2(?:-й)?) степени$/, 'stanislav-2'],
  [/^орден святого станислава (?:ii|2(?:-й)?) степени с мечами$/, 'stanislav-2-swords'],
  [/^орден отечественной войны (?:i|1) степени$/, 'war-1', wartime],
  [/^орден отечественной войны (?:ii|2) степени$/, 'war-2', wartime],
  [/^орден красной звезды$/, 'red-star', 'Вручали за заслуги в обороне СССР и обеспечении его безопасности'],
  [/^медаль ушакова$/, 'ushakov', 'Вручали за мужество и отвагу при защите страны на море'],
  [/^ветеран труда$/, 'veteran', 'Вручали за многолетний добросовестный труд'],
  [/^за отвагу$/, 'courage'],
  [/^за боевые заслуги$/, 'merit'],
  [/^за оборону ленинграда$/, 'leningrad'],
  [/^за оборону советского заполярья$/, 'arctic'],
  [/^за победу над германией(?: в великой отечественной войне.*)?$/, 'germany'],
  [/^за победу над японией$/, 'japan'],
  [/^за доблестный труд в великой отечественной войне(?: 1941.*)?$/, 'labour'],
  [/^за доблестный труд.*ленина$/, 'lenin', 'Вручали за доблестный труд к 100-летию со дня рождения В. И. Ленина'],
  [/^(?:нагрудный знак )?отличник здравоохранения(?: (?:российской федерации|россии|рф))?$/, 'healthcare-excellence'],
  [/^(?:поч[её]тное звание )?заслуженный врач (?:российской федерации|россии|рф)$/, 'honored-doctor'],
];

/** Собирает имена один раз за сборку. Браузеру не придётся запрашивать разные расширения наугад. */
async function imageIndex(folder: string) {
  const files = new Map<string, string>();
  const entries = await readdir(folder, {withFileTypes: true}).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const entry of entries) {
    if (!entry.isFile() || !photo.safeParse(entry.name).success) continue;
    const key = parse(entry.name).name;
    if (files.has(key)) throw new Error(folder + ': оставь одно изображение награды — ' + files.get(key) + ' или ' + entry.name);
    files.set(key, entry.name);
  }
  return files;
}

/** Крупные изображения из семейного архива имеют приоритет над образцами из каталога. */
export async function awardImages(dir: string) {
  const builtin = await imageIndex(join(baseDir, 'assets', 'awards', 'image'));
  const custom = await imageIndex(join(dir, 'awards', 'image'));
  return {builtin, custom};
}

/**
 * Ищет встроенный значок по названию награды. Исходное написание остаётся в карточке.
 * Для неизвестной награды сохраняет данные из анкеты без подстановки значка.
 */
function identify(award: IAward): IAward {
  // Удаляем слово «медаль» лишь у названий, где оно необязательно. «Медаль Ушакова» ищем целиком.
  const title = award.name.replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').replace(/^(?:юбилейная )?медаль (?=за |ветеран )/i, '');
  const name = title.toLowerCase();
  const entry = catalogue.find(([pattern]) => pattern.test(name));
  if (!entry) return award;
  const [, file, hint] = entry;
  return {...award, icon: '/assets/awards/' + file + '.svg', hint: award.reason ? undefined : hint ?? title};
}

/**
 * Извлекает первый маркированный список после заголовка «Награды» в истории человека.
 * Пропускает пустые строки и заканчивает чтение на ссылке в начале пункта или другом блоке текста.
 *
 * @param story Исходный Markdown. Для дат поддерживаются «· 1945» и «· 9.5.1945».
 * @returns Награды в порядке перечисления. Дата остаётся строкой в исходном написании.
 */
export function storyAwards(story: string): IAwardEntry[] {
  const lines = story.split(/\r?\n/);
  const heading = lines.findIndex(line => /^#{1,6}\s+Награды\s*$/iu.test(line));
  if (heading < 0) return [];
  const awards: IAwardEntry[] = [];
  for (const line of lines.slice(heading + 1)) {
    if (!line.trim()) continue;
    const item = /^[-*+]\s+(.+)$/.exec(line.trim());
    if (!item || item[1].startsWith('[')) break;
    // Отделяем только дату в конце строки. Остальные точки и разделители остаются частью названия.
    const [, name, date] = /^(.+?)(?:\s+·\s+(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}))?$/.exec(item[1])!;
    awards.push({name, date});
  }
  return awards;
}

/**
 * Подготавливает награды для карточки и сохраняет порядок страниц наградных листов.
 * Указанный в анкете значок имеет приоритет над встроенным каталогом.
 *
 * @param dir Корень архива с общей папкой awards.
 * @param documents Уже подготовленные сканы карточки по имени файла.
 * @param awards Записи из анкеты или списка в истории.
 * @param image Обработчик изображений текущей сборки.
 * @param images Файлы для крупного просмотра по имени значка без расширения.
 * @returns Записи с адресами значков, крупных изображений и страниц документов.
 * @throws Если файл не найден, повреждён или пользовательский значок имеет другой формат.
 */
export async function prepareAwards(
  dir: string, documents: ReadonlyMap<string, IPicture>, awards: IAwardEntry[], image: ReturnType<typeof imageBuilder>,
  images?: Awaited<ReturnType<typeof awardImages>>,
): Promise<IAward[]> {
  const {builtin, custom} = images ?? await awardImages(dir);
  const result: IAward[] = [];
  for (const {document, icon, image: file, ...entry} of awards) {
    const award: IAward = icon ? entry : identify(entry);
    const key = parse(icon ?? award.icon ?? '').name;
    if (icon) {
      const path = await mediaPath(dir, 'awards', icon);
      const bytes = await readFile(path);
      const metadata = await sharp(bytes).metadata();
      if (metadata.format !== 'svg') throw new Error(icon + ': нужен рисунок SVG');
      // Разметка из архива не вставляется в DOM.
      award.icon = 'data:image/svg+xml;base64,' + bytes.toString('base64');
    }
    const original = file ?? custom.get(key);
    const sample = builtin.get(key);
    if (original) {
      const path = await mediaPath(dir, 'awards/image', original);
      const picture = await image(path, 'large');
      award.image = picture.url;
      award.icon ??= picture.thumbnail;
    } else if (sample && !icon) {
      award.image = '/assets/awards/image/' + sample;
    }
    if (document) {
      // Один скан может подтверждать несколько наград, у каждой своя подпись.
      award.documents = pictures(document).map(page => {
        const {url, thumbnail} = documents.get(page.file)!;
        return {...page, url, thumbnail};
      });
    }
    result.push(award);
  }
  return result;
}
