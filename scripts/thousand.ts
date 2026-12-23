import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {baseDir, defaultDir} from './data.ts';
import {batches, generatedId} from './manifest.ts';
import type {DirectoryPerson, DirectoryFamily} from './schema.ts';

const men =
  'Александр Алексей Андрей Антон Аркадий Борис Василий Виктор Владимир Гавриил Глеб Григорий Дмитрий Егор Ефим Иван Игнат Илья Кирилл Константин Леонид Макар Матвей Михаил Назар Николай Павел Пётр Роман Семён Степан Тимофей Фёдор Яков'.split(
    ' ',
  );
const women =
  'Агата Александра Анастасия Анна Антонина Валентина Варвара Вера Галина Дарья Евдокия Екатерина Елена Елизавета Клавдия Ксения Лидия Любовь Мария Марфа Надежда Наталья Нина Ольга Полина Раиса Софья Таисия Татьяна Ульяна Фаина Юлия'.split(
    ' ',
  );
const surnames =
  'Алексеев Антонов Архипов Афанасьев Баранов Беляев Богданов Борисов Быков Васильев Виноградов Волков Воронов Гаврилов Голубев Горюнов Громов Давыдов Данилов Демидов Дмитриев Дорофеев Ершов Жданов Жуков Зайцев Захаров Зимин Зотов Иванов Ильин Карпов Козлов Колесников Коновалов Котов Крылов Кузнецов Куликов Лапин Лебедев Логинов Лукин Макаров Максимов Маслов Медведев Мельников Миронов Морозов Назаров Никитин Новиков Орлов Павлов Панов Петров Попов Романов Рыбаков Семёнов Сергеев Сидоров Смирнов Соловьёв Степанов Титов Трофимов Фёдоров Фомин Фролов Цветков Чернов Чистяков Шилов Щербаков Юдин Яковлев'.split(
    ' ',
  );
const roots = [
  ['anna', 'Анна', 'Белов', 1996],
  ['oleg', 'Олег', 'Белов', 1970],
  ['irina', 'Ирина', 'Орлов', 1972],
  ['lev', 'Лев', 'Белов', 1944],
  ['vera', 'Вера', 'Морозов', 1947],
  ['ivan', 'Иван', 'Орлов', 1946],
  ['nina', 'Нина', 'Соколов', 1949],
] as const;

function patronymic(name: string, female: boolean) {
  if (name === 'Илья') return female ? 'Ильинична' : 'Ильич';
  const base = name === 'Лев' ? 'Льв' : name === 'Пётр' ? 'Петр' : name === 'Павел' ? 'Павл' : name;
  const soft = /[ий]$/.test(base);
  return base.replace(/й$/, '') + (soft ? 'е' : 'о') + (female ? 'вна' : 'вич');
}

// Number 2n is the father of n, 2n+1 is the mother. Every entry belongs to
// a single connected tree. Store each person's details in exactly one file.
export function thousandFamilies() {
  let seed = 173;
  function pick(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  const people: DirectoryPerson[] = [];
  const lineage: string[] = [];
  for (let i = 1; i <= 1000; i++) {
    const known = roots[i - 1];
    const female = i % 2 === 1;
    const child = Math.floor(i / 2);
    const group = female ? women : men;
    const firstName = known?.[1] ?? group[pick(group.length)];
    lineage[i] = known?.[2] ?? (female ? surnames[pick(surnames.length)] : lineage[child]);
    const birthYear = known?.[3] ?? people[child].birthYear! - (female ? 21 : 23) - pick(11);
    const p: DirectoryPerson = {
      firstName,
      lastName: lineage[i] + (female ? 'а' : ''),
      birthYear,
    };
    if (known) p.avatar = known[0] + '.webp';
    if (birthYear < 1930) p.deathYear = birthYear + 52 + pick(37);
    people[i] = p;
  }
  people[4].deathYear = 2017;
  people[6].deathYear = 2021;
  people[1].photos = [
    {file: 'oleg.webp', caption: 'Папа Анны, Олег Белов'},
    {file: 'irina.webp', caption: 'Мама Анны, Ирина Орлова'},
    {file: 'nina.webp', caption: 'Бабушка Нина Соколова'},
  ];
  people[1].description = 'Анна собирает семейный архив. В этом примере у неё **999 предков**.';
  const familyId = (i: number) => (i === 1 ? 'belov' : 'family-' + String(i).padStart(3, '0'));
  const families = [];
  for (let i = 1; i <= 500; i++) {
    people[i].patronymic = patronymic(people[2 * i].firstName, i % 2 === 1);
    const id = familyId(i);
    const child = i === 1 ? 'anna.json' : generatedId(familyId(Math.floor(i / 2)), people[i]);
    const family: DirectoryFamily = {
      $schema: '../../schemas/directory-family.schema.json',
      id,
      father: 'father.json',
      mother: people[2 * i + 1] ? 'mother.json' : undefined,
      children: [child],
    };
    const members: Record<string, DirectoryPerson> = {'father.json': people[2 * i]};
    if (people[2 * i + 1]) members['mother.json'] = people[2 * i + 1];
    if (i === 1) members['anna.json'] = people[1];
    families.push({family, members});
  }
  return {families, rootId: generatedId('belov', people[1])};
}

export async function thousandDemo(dir = join(baseDir, 'demo-1000'), withPhotos = true) {
  if (existsSync(join(dir, 'tree.json'))) return {dir, demo: true};
  await mkdir(dir);
  const save = (path: string, value: unknown) => writeFile(path, JSON.stringify(value, null, 2) + '\n', {flag: 'wx'});
  const {families, rootId} = thousandFamilies();
  await batches(families, async ({family, members}) => {
    const path = join(dir, family.id);
    await mkdir(path);
    await save(join(path, 'family.json'), family);
    const files = new Set<string>();
    for (const [file, p] of Object.entries(members)) {
      if (!withPhotos) {
        delete p.avatar;
        delete p.photos;
      }
      await save(join(path, file), {$schema: '../../schemas/person.schema.json', ...p});
      if (p.avatar) files.add(p.avatar);
      for (const item of p.photos ?? []) {
        files.add(typeof item === 'string' ? item : item.file);
      }
    }
    if (files.size) await mkdir(join(path, 'photos'));
    for (const name of files) {
      const owner = ['lev.webp', 'vera.webp'].includes(name)
        ? 'belov-morozova'
        : ['ivan.webp', 'nina.webp'].includes(name)
          ? 'orlov-sokolova'
          : 'belov';
      await copyFile(join(defaultDir, owner, 'photos', name), join(path, 'photos', name));
    }
  });
  await save(join(dir, 'tree.json'), {
    $schema: '../schemas/tree.schema.json',
    rootId,
    families: families.map(f => f.family.id + '/family.json'),
  });
  return {dir, demo: true};
}
