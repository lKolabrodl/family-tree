/**
 * Описывает форматы исходных данных. Скрипты проверяют записи через Zod,
 * а редактор получает JSON Schema из тех же описаний через команду npm run schema.
 *
 * @module schema
 */
import {z} from 'zod';
import {isoDate} from '../src/utils/date.ts';

z.config(z.locales.ru());

const id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,383}$/, 'Начни id с буквы a–z или цифры. Дальше можно использовать и знаки - или _.');
const name = z.string().trim().min(1).max(120);

/** Контакты для окна «О проекте». Имя Telegram хранится без начального символа @. */
export const siteContact = z.strictObject({
  name,
  telegram: z.string().regex(/^[a-zA-Z0-9_]+$/, 'Укажи имя пользователя Telegram без @'),
  email: z.email(),
});
const year = z.int().min(1).max(9999);
const calendarDate = z.iso.date();
// Выражение проверяет форму записи. Дополняем день и месяц нулями до проверки календаря,
// чтобы одинаково принимать 9.5.1945 и 09.05.1945 и отклонять невозможные даты.
const date = z
  .string()
  .regex(/^(0?[1-9]|[12]\d|3[01])\.(0?[1-9]|1[012])\.(?!0000)\d{4}$/, 'Укажи дату в формате ДД.ММ.ГГГГ')
  .overwrite(value => value.replace(/\b\d(?=\.)/g, '0$&'))
  .refine(value => calendarDate.safeParse(isoDate(value)).success, 'Проверь, существует ли такая дата');
// В анкете храним имя без пути. Папку определяем по типу материала и семье владельца.
export const photo = z
  .string()
  .max(200)
  .regex(
    /^[\p{L}\p{N}_ -]+\.(?:[jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP]|[aA][vV][iI][fF])$/u,
    'Укажи имя файла без пути с расширением jpg, jpeg, png, webp или avif',
  );
const picture = z.union([
  photo,
  z.strictObject({ file: photo, caption: z.string().trim().min(1).max(500).optional()}),
]);
/** Награда с необязательным значком, ссылкой и одной или несколькими страницами документа. */
const award = z.strictObject({
  name: z.string().trim().min(1).describe('Название награды'),
  reason: z.string().trim().min(1).optional().describe('За что вручена награда. Текст подсказки.'),
  date: z.union([date, year]).optional().describe('Дата награждения в формате ДД.ММ.ГГГГ или год числом'),
  icon: z.string().max(200).regex(/^[\p{L}\p{N}_ -]+\.[sS][vV][gG]$/u).optional().describe('Имя SVG-файла в общей папке awards'),
  image: photo.optional().describe('Крупное изображение из awards/image. Если имя совпадает с именем значка до расширения, файл подбирается автоматически.'),
  document: z.union([picture, z.array(picture).min(1)]).optional()
    .describe('Наградной лист из documents этой семьи. Имя файла, объект с file и caption или массив страниц.'),
  documentLabel: z.string().trim().min(1).max(40).optional().describe('Подпись кнопки документа, например «Приказ» или «Книга памяти».'),
  link: z.url({protocol: /^https?$/}).optional().describe('Ссылка на наградной лист или запись в архиве (https или http).'),
});
/** Данные награды до преобразования имён файлов в адреса опубликованных изображений. */
export type IAwardEntry = z.infer<typeof award>;

/** Общие поля анкеты с явным ID. Для анкет в папках ID вычисляется после чтения файла. */
const person = z.strictObject({
  id: id.describe('Уникальный id человека. В других семьях укажи только эту строку.'),
  firstName: name.describe('Имя'),
  gender: z.enum(['male', 'female']).optional().describe('Пол для выбора портрета без фотографии. male — мужской, female — женский.'),
  lastName: name.optional().describe('Фамилия'),
  maidenName: name.optional().describe('Девичья фамилия для цвета ветви и поиска. Не меняет ID.'),
  patronymic: name.optional().describe('Отчество'),
  birthDate: date.optional().describe('Дата рождения в формате ДД.ММ.ГГГГ'),
  deathDate: date.optional().describe('Дата смерти в формате ДД.ММ.ГГГГ'),
  birthYear: year.optional().describe('Год рождения, если полная дата неизвестна'),
  deathYear: year.optional().describe('Год смерти, если полная дата неизвестна'),
  birthPlace: id.optional().describe('ID места рождения. Если список мест проживания пуст, на карте будет это место.'),
  residences: z.array(z.strictObject({
    city: id.describe('ID населённого пункта в справочнике мест'),
    from: year.optional().describe('Первый год проживания, если известен'),
    to: year.optional().describe('Последний год проживания, если известен'),
  })).optional().describe('Города и годы проживания. Для возвращения в тот же город добавь ещё один период.'),
  description: z.string().trim().min(1).optional().describe('Описание. Можно использовать Markdown.'),
  awards: z.array(award).optional().describe('Награды в порядке отображения в карточке.'),
  descriptionFile: z
    .string()
    .max(200)
    .regex(/^[\p{L}\p{N}_ -]+\.[mM][dD]$/u, 'Укажи имя файла .md из stories')
    .optional()
    .describe('Файл в папке stories, например anna.md'),
  avatar: photo.optional().describe('Аватар на дереве и в карточке. Имя файла из photos, например anna.jpg'),
  photo: photo.optional().describe('Старое название поля avatar. Для новых анкет используй avatar.'),
  photos: z
    .array(picture)
    .optional()
    .describe('Фотографии из папки photos. Укажи имена файлов или объекты с file и caption.'),
  documents: z
    .array(picture)
    .optional()
    .describe('Сканы из папки documents. Укажи имена файлов или объекты с file и caption. Страницы из наград добавляются автоматически.'),
});
const member = z.union([id, person]);

/**
 * Семья с полными анкетами или ссылками по ID. В этот формат также переводятся семьи из манифеста.
 * Существование ссылок и непротиворечивость родства проверяются при объединении всех семей.
 */
export const familySchema = z.strictObject({
  $schema: z.string().optional(),
  rootId: id.optional().describe('Кого показать при открытии. Укажи в одном файле на всё дерево.'),
  father: member.optional().describe('Отец. Укажи анкету или id.'),
  mother: member.optional().describe('Мать. Укажи анкету или id.'),
  children: z.array(member).optional().describe('Дети. В одном списке можно сочетать анкеты и ссылки по id.'),
});

/** Семья после проверки структуры полей. */
export type IFamily = z.infer<typeof familySchema>;
/** Анкета участника семьи или ID анкеты, объявленной в другом месте. */
export type IMember = z.infer<typeof member>;
/** Исходная анкета с ID до добавления обратных связей. */
export type IEntry = z.infer<typeof person>;

/** Возвращает JSON Schema Draft 7 для семейных файлов с явными ID. */
export const jsonSchema = () => z.toJSONSchema(familySchema, {target: 'draft-7'});

const file = z.string().regex(/^[\p{L}\p{N}_ -]+\.json$/u);

/** Общий справочник мест. Анкеты содержат только ID городов и годы проживания. */
export const geography = z.strictObject({
  $schema: z.string().optional(),
  places: z.record(id, z.strictObject({
    name,
    region: name.optional().describe('Область или страна для различения одноимённых мест'),
    lat: z.number().min(-85.05112878).max(85.05112878).describe('Широта в пределах проекции карты'),
    lon: z.number().min(-180).max(180).describe('Долгота'),
  })),
});

/** Анкета в папке семьи. Вместо ручного ID можно задать суффикс для различения тёзок. */
export const directoryPerson = person.omit({id: true}).extend({
  $schema: z.string().optional(),
  suffix: id.max(48).optional().describe('Чтобы отличить тёзок, добавь суффикс, например "1950".'),
});
// ID не содержит точек, поэтому имя файла с расширением .json однозначно отличается от ссылки на человека.
const link = z.union([id, file, directoryPerson]).describe('Имя файла анкеты, сама анкета или ID человека из другой семьи.');

/** Содержимое family.json с ID семьи и тремя допустимыми способами указать каждого участника. */
export const directoryFamily = z.strictObject({
  $schema: z.string().optional(),
  id: id.max(64).describe('Уникальный ID семьи, например belov.'),
  father: link.optional(),
  mother: link.optional(),
  children: z.array(link).optional(),
});
/** Содержимое tree.json со списком семей, необязательным корнем и настройками фамилий. */
export const manifest = z.strictObject({
  $schema: z.string().optional(),
  placesFile: z.string().regex(/^[\p{L}\p{N}_ -]+(?:\.[\p{L}\p{N}_-]+)*\.json$/u).optional().describe('Справочник городов рядом с tree.json'),
  rootId: id.optional().describe('ID человека, с которого начинается дерево. По умолчанию первый ребёнок.'),
  surnames: z.array(z.strictObject({
    name: name.describe('Название семьи в фильтре, например Беловы.'),
    aliases: z.array(name).min(1).describe('Варианты фамилии для объединения и поиска, например Белов и Белова.'),
    selectedByDefault: z.boolean().optional().describe('Выбирать эту семью при открытии главной страницы.'),
  })).optional().describe('Общие названия и варианты фамилий. Не меняют ФИО и ID.'),
  families: z.array(z.string().regex(/^[\p{L}\p{N}_ -]+\/family\.json$/u, 'Укажи путь вида belov/family.json')).min(1),
});
/** Проверенная анкета из папки семьи до генерации ID. */
export type IDirectoryPerson = z.infer<typeof directoryPerson>;

/**
 * Готовит схемы для редактора по именам файлов в каталоге schemas.
 * Проверки, требующие чтения других анкет или файлов, выполняются только при загрузке архива.
 */
export const schemas = () => ({
  'family.schema.json': jsonSchema(),
  'tree.schema.json': z.toJSONSchema(manifest, {target: 'draft-7'}),
  'directory-family.schema.json': z.toJSONSchema(directoryFamily, {target: 'draft-7'}),
  'person.schema.json': z.toJSONSchema(directoryPerson, {target: 'draft-7'}),
  'places.schema.json': z.toJSONSchema(geography, {target: 'draft-7'}),
});
