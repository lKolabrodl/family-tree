import type {Person} from './tree.ts';

const neutral = ['female-08.svg', 'male-03.svg', 'female-18.svg', 'male-29.svg'];

export function avatarFile(person: Person): string {
  // djb2. Фильтры, порядок анкет и положение в дереве на выбор не влияют.
  let hash = 5381;
  for (const char of person.id) {
    hash = (hash * 33 + char.charCodeAt(0)) | 0;
  }
  const seed = Math.abs(hash);
  if (!person.gender) return neutral[seed % neutral.length];
  return person.gender + '-' + String(1 + seed % 30).padStart(2, '0') + '.svg';
}
