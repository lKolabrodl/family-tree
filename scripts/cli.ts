/**
 * Команды для работы с исходным семейным архивом. При ошибке печатает сообщение в stderr
 * и устанавливает код завершения 1, чтобы проверку можно было включить в сборку.
 *
 * @module cli
 */
import {mkdir, realpath, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {baseDir, defaultDir, documentPath, mediaLists, mediaPath, readTree, source} from './data.ts';
import {schemas} from './schema.ts';
import {readManifest} from './manifest.ts';

/**
 * Записывает JSON с отступами и завершающим переводом строки.
 * Флаг wx защищает существующие анкеты от перезаписи. Для обновления схем явно передаётся w.
 */
const save = (path: string, value: unknown, flag = 'wx') => writeFile(path, JSON.stringify(value, null, 2) + '\n', {flag});

/**
 * Выполняет команду из первого аргумента скрипта.
 * Команда schema обновляет схемы редактора, init создаёт исходные файлы первой семьи,
 * ids выводит идентификаторы, check проверяет дерево и наличие материалов.
 */
async function run() {
  const cmd = process.argv[2];
  if (cmd === 'schema') {
    for (const [file, schema] of Object.entries(schemas())) {
      await save(join(baseDir, 'schemas', file), schema, 'w');
    }
    return;
  }
  if (cmd === 'init') {
    if (process.env.DATA_DIR) throw new Error('init:data создаёт локальную папку data. Сначала убери DATA_DIR.');
    if (existsSync(defaultDir)) throw new Error('Папка data уже существует. Файлы не изменены.');
    const home = join(defaultDir, 'home');
    await mkdir(defaultDir);
    await mkdir(home);
    await mkdir(join(home, 'photos'));
    await mkdir(join(home, 'documents'));
    await mkdir(join(home, 'stories'));
    await save(join(defaultDir, 'tree.json'), {$schema: '../schemas/tree.schema.json', families: ['home/family.json']});
    await save(join(home, 'family.json'), {
      $schema: '../../schemas/directory-family.schema.json',
      id: 'home',
      father: 'father.json',
      mother: 'mother.json',
      children: ['me.json'],
    });
    for (const [file, firstName, gender] of [
      ['father', 'Папа', 'male'],
      ['mother', 'Мама', 'female'],
      ['me', 'Я'],
    ]) {
      await save(join(home, file + '.json'), {$schema: '../../schemas/person.schema.json', firstName, gender});
    }
    console.log('Готово. Заполни анкеты в data/home, проверь ID командой npm run ids и запусти npm run dev.');
    return;
  }
  const storage = source();
  if (cmd === 'ids' && existsSync(join(storage.dir, 'tree.json'))) {
    // После переименования человека ссылки и rootId могут устареть. Для вывода новых ID
    // достаточно прочитать определения анкет без проверки связей между семьями.
    const {definitions} = await readManifest(await realpath(storage.dir));
    for (const [id, file] of [...definitions].sort((a, b) => a[1].localeCompare(b[1]))) {
      console.log(file + '  ' + id);
    }
    return;
  }
  const {people, rootId} = await readTree(storage);
  if (cmd === 'ids') {
    for (const p of Object.values(people)) {
      console.log(p.id + '  ' + [p.firstName, p.lastName].filter(Boolean).join(' '));
    }
    return;
  }
  // Собираем ошибки всех анкет, чтобы за один запуск показать весь список недостающих материалов.
  const missing: string[] = [];
  for (const p of Object.values(people)) {
    const {photos, documents} = mediaLists(p);
    const files = new Set(photos.map(item => item.file));
    const avatar = p.avatar ?? p.photo;
    if (avatar) files.add(avatar);
    for (const {file} of documents) {
      try {
        await documentPath(storage.dir, file, p.folder);
      } catch {
        missing.push(p.id + ': проверь файл ' + join(p.folder ?? '', 'documents', file));
      }
    }
    for (const {icon, image} of p.awards ?? []) {
      for (const [folder, file] of [['awards', icon], ['awards/image', image]] as const) {
        if (!file) continue;
        try {
          await mediaPath(storage.dir, folder, file);
        } catch {
          missing.push(p.id + ': проверь файл ' + join(folder, file));
        }
      }
    }
    for (const file of files) {
      try {
        await mediaPath(storage.dir, 'photos', file, p.folder);
      } catch {
        missing.push(p.id + ': проверь файл ' + join(p.folder ?? '', 'photos', file));
      }
    }
    if (p.descriptionFile) {
      try {
        await mediaPath(storage.dir, 'stories', p.descriptionFile, p.folder);
      } catch {
        missing.push(p.id + ': проверь файл ' + join(p.folder ?? '', 'stories', p.descriptionFile));
      }
    }
  }
  if (missing.length) throw new Error(missing.join('\n'));
  console.log('Семейные файлы · анкет', Object.keys(people).length, '· начало', rootId);
}

run().catch(e => {
  console.error(e.message);
  process.exitCode = 1;
});
