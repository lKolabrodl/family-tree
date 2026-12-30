import {test, type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import {buildArchive} from './prepare.ts';
import {Library} from '../src/utils/library.ts';

/** Создаёт отдельные папки исходников и результата, чтобы проверить повторную сборку на тех же файлах. */
async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'family-tree-'));
  const dir = join(root, 'source'),
    output = join(root, 'dist');
  await mkdir(dir);
  const build = () => buildArchive({dir}, join(output, 'archive'));
  t.after(() => rm(root, {recursive: true, force: true, maxRetries: 3}));
  const get = (path: string) => readFile(join(output, path));
  const tree = async () => JSON.parse((await get('/archive/tree.json')).toString());
  return {dir, build, get, tree};
}

test('Сборка сохраняет порядок анкет между группами и меняет адрес только обновлённой карточки', async t => {
  const {dir, build, tree} = await fixture(t);
  // Девять анкет занимают две полные группы по четыре и одну неполную.
  const children = Array.from({length: 9}, (_, i) => ({
    id: 'p' + (9 - i), firstName: 'Анна', description: 'История ' + i,
  }));
  const save = () => writeFile(join(dir, 'home.json'), JSON.stringify({children}));
  await save();
  await build();
  const before = await tree();
  assert.deepEqual(Object.keys(before.people), children.map(p => p.id));

  children[4].description = 'Обновлённая история';
  await save();
  await build();
  const after = await tree();
  const changed = Object.keys(after.people).filter(id => before.people[id].detail !== after.people[id].detail);
  assert.deepEqual(changed, [children[4].id]);
});

test('Карточка получает награды из списка в истории, без ссылок и других разделов', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const description = 'Биография\r\n### Награды\r\n\r\n- Медаль «За отвагу» · 01.05.1945\r\n- Орден\r\n- [Архив](file)\r\n### Источники\r\n- Документ';
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'p', firstName: 'Иван', description}]}));
  await build();
  const person = (await tree()).people.p;
  const detail = JSON.parse((await get(person.detail)).toString());
  const {image, ...medal} = detail.awards[0];
  assert.match(image, /^\/assets\/awards\/image\/courage\./);
  assert.deepEqual(medal, {name: 'Медаль «За отвагу»', date: '01.05.1945', icon: '/assets/awards/courage.svg', hint: 'За отвагу'});
  assert.deepEqual(detail.awards.slice(1), [{name: 'Орден'}]);
  assert.equal(detail.story, description);
  assert.equal(person.awardCount, 2);
  assert.equal(person.awards, undefined);
});

test('Анкета имеет приоритет над историей, а степени ордена получают разные значки', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const description = '### Награды\n- Медаль Ушакова';
  const awards = [
    {name: 'Орден Отечественной войны II степени', reason: 'Личная запись'},
    {name: 'Орден Отечественной войны I степени'},
    {name: 'Орден Отечественной войны'},
  ];
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [
    {id: 'p', firstName: 'Иван', description, awards},
    {id: 'q', firstName: 'Анна', description, awards: []},
    {id: 'r', firstName: 'Пётр'},
  ]}));
  await build();
  const {people} = await tree();
  const detail = JSON.parse((await get(people.p.detail)).toString());
  const {image, ...order} = detail.awards[0];
  assert.match(image, /^\/assets\/awards\/image\/war-2\./);
  assert.deepEqual(order, {...awards[0], icon: '/assets/awards/war-2.svg'});
  assert.equal(detail.awards[1].icon, '/assets/awards/war-1.svg');
  assert.deepEqual(detail.awards[2], awards[2]);
  assert.equal(detail.awards.length, 3);
  assert.equal(people.p.awardCount, 3);
  assert.equal('awardCount' in people.q, false);
  assert.equal('awardCount' in people.r, false);
  assert.equal(JSON.parse((await get(people.q.detail)).toString()).awards, undefined);
});

test('Каталог различает награды по названию, стране, степени и отличительным признакам', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const cases: [string, string?][] = [
    ['Орден Святого Станислава 3-й степени', 'stanislav-3'],
    ['Орден Святого Владимира 4-й степени с мечами и бантом', 'vladimir-4-swords-bow'],
    ['Орден Святого Георгия 4-й степени', 'george-4'],
    ['Орден Святой Анны 4-й степени с надписью «За храбрость»', 'anna-4'],
    ['Георгиевское оружие', 'george-weapon'],
    ['Орден Святой Анны 3-й степени', 'anna-3'],
    ['Орден Святой Анны 3-й степени с мечами и бантом', 'anna-3-swords-bow'],
    ['Орден Святого Станислава 2-й степени', 'stanislav-2'],
    ['Орден Святого Станислава 2-й степени с мечами', 'stanislav-2-swords'],
    ['Орден Святого Станислава III степени', 'stanislav-3'],
    ['Орден Святого Владимира IV степени с мечами и бантом', 'vladimir-4-swords-bow'],
    ['Орден Святой Анны III степени', 'anna-3'],
    ['Орден Святой Анны III степени с мечами и бантом', 'anna-3-swords-bow'],
    ['Орден Святого Георгия IV степени', 'george-4'],
    ['Орден Святого Станислава II степени', 'stanislav-2'],
    ['Орден Святого Станислава II степени с мечами', 'stanislav-2-swords'],
    ['Георгиевский крест 4-й степени'],
    ['Орден Святого Георгия III степени'],
    ['Орден Святой Анны IV степени'],
    ['Орден Святого Станислава II степени с короной'],
    ['Орден Святого Станислава III степени с мечами и бантом'],
    ['Орден Святого Владимира IV степени с бантом'],
    ['Орден Святой Анны III степени с мечами'],
    ['Нагрудный знак «Отличник здравоохранения»', 'healthcare-excellence'],
    ['Отличник здравоохранения', 'healthcare-excellence'],
    ['Почётное звание «Заслуженный врач Российской Федерации»', 'honored-doctor'],
    ['Почетное звание «Заслуженный врач РФ»', 'honored-doctor'],
    ['Заслуженный врач России', 'honored-doctor'],
    ['Отличник здравоохранения СССР'],
    ['Заслуженный врач РСФСР'],
    ['Заслуженный работник здравоохранения Российской Федерации'],
  ];
  const awards = cases.map(([name]) => ({name, reason: 'Личная запись', link: 'https://example.org/archive'}));
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'p', firstName: 'Иван', awards}]}));
  await build();
  const detail = JSON.parse((await get((await tree()).people.p.detail)).toString());
  for (const [i, award] of awards.entries()) {
    const icon = cases[i][1];
    const {image, ...item} = detail.awards[i];
    assert.deepEqual(item, icon ? {...award, icon: '/assets/awards/' + icon + '.svg'} : award);
    if (icon) assert.ok(image.startsWith('/assets/awards/image/' + icon + '.')); else assert.equal(image, undefined);
  }
  for (const icon of new Set(cases.map(([, icon]) => icon))) {
    if (!icon) continue;
    const svg = await readFile(new URL('../assets/awards/' + icon + '.svg', import.meta.url));
    assert.equal((await sharp(svg).metadata()).format, 'svg', icon);
  }
});

test('Награды работают без фото и истории, значок SVG берётся только из папки awards', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const save = (icon: string) => writeFile(join(dir, 'home.json'), JSON.stringify({
    children: [{id: 'a', firstName: 'Анна', awards: [{name: 'Диплом', reason: 'За вклад в краеведение', date: 2011, icon}]}],
  }));
  await save('../other.svg');
  await assert.rejects(build());
  await save('Знак.svg');
  await assert.rejects(build(), /a:/);
  await mkdir(join(dir, 'awards'));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle r="8" cx="16" cy="16"/></svg>';
  await writeFile(join(dir, 'awards', 'Знак.svg'), svg);
  await build();
  const detail = JSON.parse((await get((await tree()).people.a.detail)).toString());
  assert.deepEqual(detail.awards, [{name: 'Диплом', date: 2011, reason: 'За вклад в краеведение', icon: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')}]);
  assert.deepEqual(detail.photos, []);
  await assert.rejects(get('/awards/Знак.svg'), {code: 'ENOENT'});
});

test('Для награды берётся одноимённый снимок, а явно указанное изображение имеет приоритет', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const folder = join(dir, 'awards', 'image');
  await mkdir(folder, {recursive: true});
  await writeFile(join(dir, 'awards', 'Знак.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle r="8" cx="16" cy="16"/></svg>');
  const awards = [
    {name: 'Диплом', icon: 'Знак.svg'},
    {name: 'Медаль «За отвагу»'},
    {name: 'Медаль «За отвагу»', image: 'Знак.PNG'},
    {name: 'Личная награда', image: 'courage.jpg'},
  ];
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'p', firstName: 'Иван', awards}]}));
  await assert.rejects(build(), /Знак.PNG/);
  await sharp({create: {width: 550, height: 900, channels: 3, background: '#abc'}}).png().toFile(join(folder, 'Знак.PNG'));
  await sharp({create: {width: 450, height: 780, channels: 3, background: '#def'}}).jpeg().toFile(join(folder, 'courage.jpg'));
  await build();
  const detail = JSON.parse((await get((await tree()).people.p.detail)).toString());
  const [custom, standard, explicit, single] = detail.awards;
  assert.match(custom.icon, /^data:image\/svg\+xml/);
  assert.equal((await sharp(await get(custom.image)).metadata()).height, 900);
  assert.equal(standard.icon, '/assets/awards/courage.svg');
  assert.equal((await sharp(await get(standard.image)).metadata()).height, 780);
  assert.equal(explicit.image, custom.image);
  assert.equal(explicit.icon, standard.icon);
  assert.equal(single.image, standard.image);
  assert.notEqual(single.icon, single.image);
  assert.deepEqual(detail.photos, []);
});

test('Карточка с одними документами сохраняет качество скана и порядок страниц без повторов', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const file = 'Метрика 1910.png';
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{
    id: 'a', firstName: 'Анна', documents: [file, 'оборот.jpg', {file, caption: 'Запись о рождении'}],
  }]}));
  await mkdir(join(dir, 'documents'));
  await sharp({create: {width: 350, height: 3000, channels: 3, background: '#fff'}}).png().toFile(join(dir, 'documents', file));
  await assert.rejects(build(), /оборот.jpg/);
  await sharp({create: {width: 500, height: 700, channels: 3, background: '#faf'}}).jpeg().toFile(join(dir, 'documents', 'оборот.jpg'));
  await build();
  const person = (await tree()).people.a;
  assert.equal(person.documents, undefined);
  const detail = JSON.parse((await get(person.detail)).toString());
  assert.deepEqual(detail.photos, []);
  assert.equal(detail.documents.length, 2);
  const [front, back] = detail.documents;
  assert.equal(front.caption, 'Запись о рождении');
  assert.equal(back.file, 'оборот.jpg');
  assert.equal((await sharp(await get(front.url)).metadata()).height, 3000);
  assert.equal((await sharp(await get(front.thumbnail)).metadata()).height, 288);
});

test('Старые наградные листы из photos дополняют документы без повторов и сохраняют подписи наград', async t => {
  const {dir, build, get, tree} = await fixture(t);
  const home = join(dir, 'home');
  await mkdir(join(home, 'photos'), {recursive: true});
  await writeFile(join(dir, 'tree.json'), JSON.stringify({families: ['home/family.json']}));
  await writeFile(join(home, 'family.json'), JSON.stringify({id: 'home', children: ['ivan.json']}));
  const file = 'Приказ 1.png';
  const link = 'https://example.org/archive/?id=45#page=2';
  const awards = [
    {name: 'Медаль «За отвагу»', documentLabel: 'Наградной лист', document: [{file, caption: 'Лист 2'}, 'оборот.jpg'], link},
    {name: 'Снимок', document: file},
    {name: 'Ссылка', link},
  ];
  const documents = [{file, caption: 'Приказ'}];
  await writeFile(join(home, 'ivan.json'), JSON.stringify({firstName: 'Иван', photos: [file, 'оборот.jpg'], documents, awards}));
  await assert.rejects(build(), /home-ivan/);
  await sharp({create: {width: 350, height: 2500, channels: 3, background: '#fff'}}).png().toFile(join(home, 'photos', file));
  await sharp({create: {width: 350, height: 710, channels: 3, background: '#faf'}}).jpeg().toFile(join(home, 'photos', 'оборот.jpg'));
  await build();
  const person = (await tree()).people['home-ivan'];
  const detail = JSON.parse((await get(person.detail)).toString());
  const [first, second, third] = detail.awards;
  assert.equal(first.icon, '/assets/awards/courage.svg');
  assert.equal(first.link, link);
  assert.equal(first.documentLabel, 'Наградной лист');
  assert.equal(first.documents[0].caption, 'Лист 2');
  assert.equal(first.documents[1].file, 'оборот.jpg');
  assert.equal(first.documents[0].url, second.documents[0].url);
  assert.notEqual(first.documents[0].url, first.documents[0].thumbnail);
  const scan = await sharp(await get(first.documents[0].url)).metadata();
  assert.equal(scan.format, 'webp');
  assert.equal(scan.height, 2500);
  assert.equal(scan.width, 350);
  assert.deepEqual(third, awards[2]);
  assert.deepEqual(detail.photos, []);
  assert.deepEqual(detail.documents, [{...first.documents[0], caption: 'Приказ'}, first.documents[1]]);
  assert.equal(person.awards, undefined);
});

test('Наградной лист не допускает выхода из photos и ссылок с небезопасными схемами', async t => {
  const {dir, build} = await fixture(t);
  for (const fields of [{document: '../other.jpg'}, {image: '../other.jpg'}, {image: 'https://example.org/a.jpg'}, {document: 'x.svg'}, {link: 'javascript:alert(1)'}, {link: 'file:///path'}, {link: '/path'}]) {
    const awards = [{name: 'Медаль', ...fields}];
    await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'ivan', firstName: 'Иван', awards}]}));
    await assert.rejects(build());
  }
});

test('Дерево и фото работают без исходников', async t => {
  const {dir, build, get, tree} = await fixture(t);
  await mkdir(join(dir, 'photos'));
  const bytes = await sharp({create: {width: 512, height: 512, channels: 3, background: '#69c'}})
    .webp()
    .toBuffer();
  await writeFile(join(dir, 'photos', 'test.webp'), bytes);
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'me', firstName: 'Анна', photo: 'test.webp'}]}));
  await build();
  await rm(dir, {recursive: true});
  const obj = await tree();
  assert.equal(obj.people.me.firstName, 'Анна');
  assert.equal(obj.people.me.detail, undefined);
  const photo = await get(obj.people.me.avatar);
  const thumb = await sharp(photo).metadata();
  assert.equal(thumb.width, 288);
  assert.equal(thumb.height, 288);
  assert.equal(thumb.exif, undefined);
  assert.equal(thumb.format, 'webp');
  await assert.rejects(get('/home.json'), {code: 'ENOENT'});
});

test('Изменения видны после пересборки. Ошибка исходных данных сохраняет прежний результат', async t => {
  const {dir, build, tree} = await fixture(t);
  const put = (name: string) =>
    writeFile(
      join(dir, 'home.json'),
      JSON.stringify({
        mother: {id: 'm', firstName: name},
        father: {id: 'f', firstName: 'Павел'},
        children: [
          {id: 'a', firstName: 'Анна', gender: 'female', birthDate: '08.02.1922', deathDate: '11.12.1998'},
          {id: 'b', firstName: 'Лев'},
        ],
      }),
    );
  await put('Вера');
  await build();
  await put('Нина');
  const lib = new Library(await tree());
  assert.equal(lib.profile('a').person.gender, 'female');
  assert.equal(lib.profile('a').person.birthDate, '08.02.1922');
  assert.equal(lib.profile('a').person.deathDate, '11.12.1998');
  assert.equal(lib.profile('f').person.gender, 'male');
  assert.equal(lib.search('Вера').items.length, 1);
  assert.equal(lib.branch('m', 3).people.m.firstName, 'Вера');
  assert.equal(lib.branch('constructor', 3).focusId, 'a');
  assert.deepEqual(
    lib.profile('a').siblings.map(p => p.id),
    ['b'],
  );
  assert.deepEqual(
    lib.profile('m').partners.map(p => p.id),
    ['f'],
  );
  assert.deepEqual(
    lib.profile('f').children.map(p => p.id),
    ['a', 'b'],
  );
  await build();
  assert.equal((await tree()).people.m.firstName, 'Нина');
  await writeFile(join(dir, 'home.json'), '{"mother":"missing"}');
  await assert.rejects(build(), /нет анкеты/);
  assert.equal((await tree()).people.m.firstName, 'Нина');
});

test('Сборка отделяет истории и альбомы, удаляет старые файлы и не выдаёт оригиналы', async t => {
  const {dir, build, get, tree} = await fixture(t);
  await mkdir(join(dir, 'stories'));
  await mkdir(join(dir, 'photos'));
  const story = join(dir, 'stories', 'Про Анну.md');
  const photo = await sharp({create: {width: 512, height: 512, channels: 3, background: '#69c'}})
    .webp()
    .toBuffer();
  await writeFile(join(dir, 'photos', 'Анна.webp'), photo);
  await writeFile(
    join(dir, 'home.json'),
    JSON.stringify({
      children: [
        {
          id: 'a',
          firstName: 'Анна',
          description: 'Вступление',
          descriptionFile: 'Про Анну.md',
          avatar: 'Анна.webp',
          photos: [{file: 'Анна.webp', caption: 'На даче'}],
        },
      ],
    }),
  );
  await assert.rejects(build(), /a:/);
  await writeFile(story, '# Лето\n\n![Анна](Анна.webp)');
  await build();
  const data = await tree();
  assert.doesNotMatch(JSON.stringify(data), /Вступление|На даче|Про Анну|Анна.webp/);
  const {avatar, detail} = data.people.a;
  const result = JSON.parse((await get(detail)).toString());
  assert.equal(result.story, 'Вступление\n\n# Лето\n\n![Анна](Анна.webp)');
  assert.equal(result.photos[0].caption, 'На даче');
  assert.equal(result.photos[0].thumbnail, avatar);
  const big = await get(result.photos[0].url);
  assert.equal((await sharp(big).metadata()).width, 512);
  await writeFile(story, 'Новая версия');
  await build();
  assert.equal((await tree()).people.a.avatar, avatar);
  await assert.rejects(get(detail), {code: 'ENOENT'});
  const updated = JSON.parse((await get((await tree()).people.a.detail)).toString());
  assert.match(updated.story, /Новая версия/);
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{id: 'a', firstName: 'Анна'}]}));
  await build();
  await assert.rejects(get(avatar), {code: 'ENOENT'});
  await assert.rejects(get(result.photos[0].url), {code: 'ENOENT'});
});
