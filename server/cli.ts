import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { album, baseDir, defaultDir, mediaPath, readTree, source } from './data.ts'
import { jsonSchema, type Family } from './schema.ts'

async function run() {
  const cmd = process.argv[2]
  if (cmd === 'schema') {
    return writeFile(join(baseDir, 'family.schema.json'), JSON.stringify(jsonSchema(), null, 2) + '\n')
  }
  if (cmd === 'init') {
    if (process.env.DATA_DIR) throw new Error('init:data создаёт локальную папку data. Сначала убери DATA_DIR.')
    if (existsSync(defaultDir)) throw new Error('Папка data уже существует. Файлы не изменены.')
    const start: Family = {
      $schema: '../family.schema.json',
      rootId: 'me',
      father: { id: 'father', firstName: 'Папа' },
      mother: { id: 'mother', firstName: 'Мама' },
      children: [{ id: 'me', firstName: 'Я' }],
    }
    await mkdir(defaultDir)
    await mkdir(join(defaultDir, 'photos'))
    await mkdir(join(defaultDir, 'stories'))
    await writeFile(join(defaultDir, 'family.json'), JSON.stringify(start, null, 2) + '\n', { flag: 'wx' })
    console.log('Готово. Заполни data/family.json, затем перезапусти сервер.')
    return
  }
  const storage = source()
  const { people, rootId } = await readTree(storage)
  const missing: string[] = []
  for (const p of Object.values(people)) {
    for (const {file} of album(p)) {
      try { await mediaPath(storage.dir, 'photos', file) }
      catch { missing.push(p.id + ': проверь файл photos/' + file) }
    }
    if (p.descriptionFile) {
      try { await mediaPath(storage.dir, 'stories', p.descriptionFile) }
      catch { missing.push(p.id + ': проверь файл stories/' + p.descriptionFile) }
    }
  }
  if (missing.length) throw new Error(missing.join('\n'))
  console.log(storage.demo ? 'Пример' : 'Семейные файлы', '· анкет', Object.keys(people).length, '· начало', rootId)
}

run().catch(e => { console.error(e.message); process.exitCode = 1 })
