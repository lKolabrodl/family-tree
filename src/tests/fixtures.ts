/**
 * Общие данные вымышленной семьи для тестов React-компонентов.
 * Для сценариев с другими родственниками или фотографиями создавайте копии нужных объектов,
 * чтобы изменения не влияли на соседние тесты.
 *
 * @module fixtures
 */
import {Library} from '../utils/library';
import type {IPerson, IProfile, ITree} from '../utils/tree';

/** Анна Белова — корень тестового дерева. В её анкете указаны оба родителя. */
export const anna: IPerson = {
  id: 'anna', firstName: 'Анна', lastName: 'Белова', birthYear: 1985, father: 'ivan', mother: 'vera',
};

/** Отец Анны. Годы жизни и две награды позволяют проверить подпись и значок на портрете. */
export const ivan: IPerson = {
  id: 'ivan', firstName: 'Иван', lastName: 'Белов', birthYear: 1950, deathYear: 2020, children: ['anna'], awardCount: 2,
};

/** Мать Анны. Другая фамилия и отсутствие дат нужны для проверки фильтра и кратких подписей. */
export const vera: IPerson = {id: 'vera', firstName: 'Вера', lastName: 'Орлова', children: ['anna']};

/** Два поколения одной семьи в формате ответа на запрос дерева. */
export const tree: ITree = {rootId: anna.id, people: {anna, ivan, vera}};

/** Архив для поиска, выбора фамилий и построения ветвей без загрузки данных с сервера. */
export const archive = new Library(tree);

/**
 * Карточка Анны с родственниками из архива и тремя снимками для тестов альбома.
 * Имя второго файла содержит пробел для проверки ссылок из Markdown.
 * У третьего снимка нет подписи.
 */
export const profile: IProfile = {
  ...archive.profile(anna.id),
  photos: [
    {file: 'park.jpg', caption: 'В парке', url: '/park.jpg', thumbnail: '/park-small.jpg'},
    {file: 'at home.jpg', caption: 'Дома', url: '/home.jpg', thumbnail: '/home-small.jpg'},
    {file: 'lake.jpg', url: '/lake.jpg', thumbnail: '/lake-small.jpg'},
  ],
};
