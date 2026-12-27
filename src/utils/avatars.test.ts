import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {baseDir, mergeFamilies} from '../../scripts/data.ts';
import {avatarFile, portraitSource} from './avatars.ts';
import type {IPerson} from './tree.ts';

test('Один ID даёт один портрет независимо от имени, цвета ветви и положения в дереве', () => {
  const person: IPerson = {id: 'belov-ilya-belov', firstName: 'Илья', gender: 'male'};
  const file = avatarFile(person);
  assert.equal(file, 'male-29.svg');
  assert.equal(avatarFile({...person, firstName: 'И.', father: 'oleg', surnameIndex: 12}), file);
  assert.equal(avatarFile({...person, gender: 'female'}), 'female-29.svg');
  assert.equal(avatarFile({id: 'child', firstName: 'Анна'}), avatarFile({id: 'child', firstName: 'Иван'}));
});

test('Без указания пола портрет выбирается из нейтральной подборки по ID', () => {
  const files = ['a', 'b', 'c', 'd'].map(id => avatarFile({id, firstName: 'Саша'}));
  assert.deepEqual(files, ['female-18.svg', 'male-29.svg', 'female-08.svg', 'male-03.svg']);
});

test('Ангел отображается у детей, умерших в день рождения или до исполнения шести лет', () => {
  const child = {id: 'child', firstName: 'Саша', birthDate: '12.03.1900'};
  assert.equal(avatarFile({...child, deathDate: '12.03.1900'}), 'angel.svg');
  assert.equal(avatarFile({...child, gender: 'male', deathDate: '11.03.1906'}), 'angel.svg');
  assert.equal(avatarFile({...child, gender: 'female', deathDate: '12.02.1906'}), 'angel.svg');
  assert.equal(avatarFile({...child, deathDate: '12.03.1906'}), avatarFile(child));
  assert.equal(avatarFile({...child, deathDate: '13.03.1906'}), avatarFile(child));
  assert.equal(avatarFile({...child, deathDate: '11.03.1900'}), avatarFile(child));
});

test('У живых детей и при неполных датах сохраняется обычный портрет', () => {
  const child: IPerson = {id: 'child', firstName: 'Саша', gender: 'female'};
  const year = new Date().getFullYear() - 1;
  const birthDate = '01.01.' + year;
  const deathDate = '02.01.' + year;
  for (const dates of [
    {birthDate}, {birthYear: year}, {deathDate},
    {birthDate, deathYear: year}, {birthYear: year, deathDate}, {birthYear: year, deathYear: year},
  ]) {
    assert.equal(avatarFile({...child, ...dates}), avatarFile(child));
  }
});

test('Без фотографии и при ошибке её загрузки возвращается одна и та же иллюстрация', () => {
  const person = {id: 'child', firstName: 'Саша'};
  const illustration = {photo: undefined, src: '/assets/avatars/male-03.svg'};
  assert.deepEqual(portraitSource(person), illustration);
  assert.deepEqual(portraitSource({...person, avatar: '/old.jpg'}, '/old.jpg'), illustration);
});

test('Ошибка загрузки предыдущего снимка не мешает показать новый', () => {
  const person = {id: 'child', firstName: 'Саша', avatar: '/new.jpg'};
  assert.deepEqual(portraitSource(person, '/old.jpg'), {photo: person.avatar, src: person.avatar});
});

test('Ангел имеет приоритет над фотографией только при подтверждённом возрасте смерти до шести лет', () => {
  const person = {id: 'child', firstName: 'Саша', birthDate: '01.09.1900', avatar: '/archive/photo.webp'};
  assert.equal(portraitSource(person).src, person.avatar);
  assert.equal(portraitSource({...person, deathYear: 1901}).src, person.avatar);
  assert.equal(portraitSource({...person, deathDate: '01.09.1906'}).src, person.avatar);
  assert.deepEqual(portraitSource({...person, deathDate: '31.08.1906'}), {photo: undefined, src: '/assets/avatars/angel.svg'});
});

test('Пол задаётся в анкете. Если его нет, учитываются ссылки на отца и мать', () => {
  const children = [{id: 'f', firstName: 'Саша'}, {id: 'm', firstName: 'Женя'}];
  const {people} = mergeFamilies([
    {file: 'family.json', value: {father: 'f', mother: 'm', children: [{id: 'a', firstName: 'Саша', gender: 'female'}]}},
    {file: 'people.json', value: {children}},
  ]);
  assert.equal(people.f.gender, 'male');
  assert.equal(people.m.gender, 'female');
  assert.equal(people.a.gender, 'female');
  assert.throws(() => mergeFamilies([{file: 'invalid.json', value: {father: {...children[0], gender: 'invalid'}}}]));
});

test('Доступны 30 женских, 30 мужских портретов и ангел с прозрачным фоном', async () => {
  const dir = join(baseDir, 'assets/avatars');
  const files = new Set(await readdir(dir));
  const names = new Set(['angel.svg']);
  for (const gender of ['male', 'female'] as const) {
    const portraits = new Set(Array.from({length: 1000}, (_, i) => avatarFile({id: 'person-' + i, firstName: 'Я', gender})));
    assert.equal(portraits.size, 30);
    for (const name of portraits) {
      assert.ok(name.startsWith(gender + '-'), name);
      names.add(name);
    }
  }
  const images = new Set<string>();
  for (const name of names) {
    assert.ok(name.endsWith('.svg') && files.has(name), name);
    const pixels = await sharp(join(dir, name)).resize(64, 64).ensureAlpha().raw().toBuffer();
    assert.equal(pixels[3], 0, name);
    assert.equal(pixels[(32 * 64 + 32) * 4 + 3], 255, name);
    images.add(pixels.toString('base64'));
  }
  assert.equal(images.size, 61);
});
