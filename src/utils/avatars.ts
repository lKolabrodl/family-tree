import type {IPerson} from './tree.ts';
import {ageInYears} from './date.ts';

const ANGEL_AVATAR = 'angel.svg';
const NEUTRAL_AVATARS = ['female-08.svg', 'male-03.svg', 'female-18.svg', 'male-29.svg'];

/**
 * Выбирает фотографию или иллюстрацию для портрета в дереве и карточке.
 * Ангел имеет приоритет даже перед фотографией из анкеты.
 *
 * @param person Анкета человека.
 * @param failedPhoto Адрес снимка, который не удалось загрузить. Новый адрес можно пробовать сразу.
 * @returns В `src` лежит адрес изображения. Для иллюстрации поле `photo` равно `undefined`.
 */
export function portraitSource(person: IPerson, failedPhoto?: string) {
  const illustration = avatarFile(person);
  const photo = illustration !== ANGEL_AVATAR && person.avatar !== failedPhoto ? person.avatar : undefined;
  return {photo, src: photo ?? '/assets/avatars/' + illustration};
}

/**
 * Выбирает иллюстрацию по ID и полу человека. Порядок анкет, фильтры
 * и положение в дереве на выбор не влияют.
 *
 * @param person Анкета человека. Если пол неизвестен, используется нейтральная подборка.
 * @returns Имя SVG-файла без пути, например `female-08.svg`.
 */
export function avatarFile(person: IPerson): string {
  // По одним годам нельзя точно определить, наступил ли шестой день рождения.
  if (person.birthDate && person.deathDate) {
    const age = ageInYears(person);
    if (age !== undefined && age < 6) return ANGEL_AVATAR;
  }

  // В djb2 оставляем младшие 32 бита после каждого шага, чтобы не терять точность на длинных ID.
  let hash = 5381;
  for (const char of person.id) {
    hash = (hash * 33 + char.charCodeAt(0)) | 0;
  }
  const seed = Math.abs(hash);
  if (!person.gender) return NEUTRAL_AVATARS[seed % NEUTRAL_AVATARS.length];

  // В каждой серии файлы пронумерованы от 01 до 30.
  return person.gender + '-' + String(1 + seed % 30).padStart(2, '0') + '.svg';
}
