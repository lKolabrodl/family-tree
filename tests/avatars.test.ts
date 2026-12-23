import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {baseDir, mergeFamilies} from '../scripts/data.ts';
import {avatarFile} from '../src/avatars.ts';
import type {Person} from '../src/tree.ts';

test('Один ID даёт один портрет независимо от имени, цвета ветви и положения в дереве', () => {
  const person: Person = {id: 'belov-ilya-belov', firstName: 'Илья', gender: 'male'};
  const file = avatarFile(person);
  assert.equal(file, 'male-29.svg');
  assert.equal(avatarFile({...person, firstName: 'И.', father: 'oleg', surnameIndex: 12}), file);
  assert.equal(avatarFile({...person, gender: 'female'}), 'female-29.svg');
  assert.equal(avatarFile({id: 'child', firstName: 'Анна'}), avatarFile({id: 'child', firstName: 'Иван'}));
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

test('Доступны 30 женских и 30 мужских SVG с прозрачным фоном', async () => {
  const dir = join(baseDir, 'assets/avatars');
  const files = new Set(await readdir(dir));
  const images = new Set<string>();
  for (const gender of ['male', 'female'] as const) {
    const names = new Set(Array.from({length: 1000}, (_, i) => avatarFile({id: 'person-' + i, firstName: 'Я', gender})));
    assert.equal(names.size, 30);
    for (const name of names) {
      assert.ok(name.startsWith(gender + '-') && name.endsWith('.svg') && files.has(name), name);
      const pixels = await sharp(join(dir, name)).resize(64, 64).ensureAlpha().raw().toBuffer();
      assert.equal(pixels[3], 0, name);
      assert.equal(pixels[(32 * 64 + 32) * 4 + 3], 255, name);
      images.add(pixels.toString('base64'));
    }
  }
  assert.equal(images.size, 60);
});
