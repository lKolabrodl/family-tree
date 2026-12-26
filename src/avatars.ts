import {ageInYears, type Person} from './tree.ts';

const ANGEL_AVATAR = 'angel.svg';
const neutral = ['female-08.svg', 'male-03.svg', 'female-18.svg', 'male-29.svg'];

export function portraitSource(person: Person, failedPhoto?: string) {
  const illustration = avatarFile(person);
  const photo = illustration !== ANGEL_AVATAR && person.avatar !== failedPhoto ? person.avatar : undefined;
  return {photo, src: photo ?? '/assets/avatars/' + illustration};
}

export function avatarFile(person: Person): string {
  if (person.birthDate && person.deathDate) {
    const age = ageInYears(person);
    if (age !== undefined && age < 6) return ANGEL_AVATAR;
  }

  // djb2. Фильтры, порядок анкет и положение в дереве на выбор не влияют.
  let hash = 5381;
  for (const char of person.id) {
    hash = (hash * 33 + char.charCodeAt(0)) | 0;
  }
  const seed = Math.abs(hash);
  if (!person.gender) return neutral[seed % neutral.length];
  return person.gender + '-' + String(1 + seed % 30).padStart(2, '0') + '.svg';
}
