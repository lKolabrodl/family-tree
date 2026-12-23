import { readFile, readdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { familySchema, type Entry, type Family, type Member } from './schema.ts'
import type { Tree } from '../shared/tree.ts'

export type RecordPerson = Entry & { father?: string, mother?: string, children: string[], partners: string[] }
export type Archive = Omit<Tree, 'people'> & { people: Record<string, RecordPerson> }

export const baseDir = fileURLToPath(new URL('../', import.meta.url))
export const defaultDir = join(baseDir, 'data')
export const exampleDir = join(baseDir, 'example')

export function source() {
  if (process.env.DATA_DIR) return { dir: resolve(process.env.DATA_DIR), demo: false }
  if (existsSync(defaultDir)) return { dir: defaultDir, demo: false }
  return { dir: exampleDir, demo: true }
}

type Input = { file: string, value: unknown }
type FamilyRecord = { file: string, data: Family, members: Member[] }
const personId = (entry: Member) => typeof entry === 'string' ? entry : entry.id
const addUnique = (ids: string[], id: string) => { if (!ids.includes(id)) ids.push(id) }

function checkCycles(people: Tree['people']) {
  const done = new Set<string>()
  const path = new Set<string>()
  function visit(id: string) {
    if (done.has(id)) return
    if (path.has(id)) throw new Error('Цикл в родословной: ' + [...path, id].join(' → '))
    path.add(id)
    const { father, mother } = people[id]
    if (father) visit(father)
    if (mother) visit(mother)
    path.delete(id)
    done.add(id)
  }
  for (const id of Object.keys(people)) visit(id)
}

export function mergeFamilies(inputs: Input[], demo = false): Archive {
  const people: Archive['people'] = Object.create(null)
  const definedIn = new Map<string, string>()
  const families: FamilyRecord[] = []
  let rootId: string | undefined
  let firstChild: string | undefined
  // Collect definitions first so references work in either file order.
  for (const { file, value } of inputs) {
    const parsed = familySchema.safeParse(value)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const at = issue.path.join('.') || 'семья'
      const detail = issue.code === 'invalid_union'
        ? issue.errors.flat().find(e => e.path.length > 0 || e.code === 'unrecognized_keys')
        : undefined
      if (detail) throw new Error(file + ' → ' + [at, ...detail.path].join('.') + ': ' + detail.message)
      throw new Error(file + ' → ' + at + ': ' + issue.message)
    }
    const data = parsed.data
    if (data.rootId) {
      if (rootId) throw new Error(file + ': оставь rootId только в одном файле')
      rootId = data.rootId
    }
    if (data.children?.length) firstChild ??= personId(data.children[0])
    const members = [data.father, data.mother, ...(data.children ?? [])]
      .filter((p): p is Member => p !== undefined)
    if (!members.length) throw new Error(file + ': не указаны члены семьи')
    const used = new Set<string>()
    for (const m of members) {
      const id = personId(m)
      if (used.has(id)) throw new Error(file + ': человек ' + id + ' указан дважды в одной семье')
      used.add(id)
      if (typeof m === 'string') continue
      if (definedIn.has(id)) throw new Error(file + ': анкета ' + id + ' уже есть в ' + definedIn.get(id) + '. Используй ссылку по id.')
      if (m.deathYear && m.birthYear && m.deathYear < m.birthYear)
        throw new Error(file + ': у ' + id + ' год смерти раньше года рождения')
      definedIn.set(id, file)
      people[id] = { ...m, children: [], partners: [] }
    }
    families.push({ file, data, members })
  }

  for (const { file, data, members } of families) {
    for (const m of members) {
      if (!people[personId(m)]) throw new Error(file + ': нет анкеты для ' + personId(m))
    }
    if (data.father && data.mother) {
      const f = personId(data.father), m = personId(data.mother)
      addUnique(people[f].partners, m)
      addUnique(people[m].partners, f)
    }
    for (const child of data.children ?? []) {
      const p = people[personId(child)]
      for (const role of ['father', 'mother'] as const) {
        if (!data[role]) continue
        const id = personId(data[role])
        if (p[role] && p[role] !== id)
          throw new Error(file + ': для ' + p.id + ' уже задан другой родитель (' + role + ')')
        p[role] = id
        addUnique(people[id].children, p.id)
      }
    }
  }
  rootId ??= firstChild ?? Object.keys(people)[0]
  if (!rootId) throw new Error('Нет семей. Добавь хотя бы один файл .json')
  if (!people[rootId]) throw new Error('Нет анкеты для rootId ' + rootId)
  checkCycles(people)
  return { people, rootId, demo }
}

export async function readTree({ dir, demo }: ReturnType<typeof source>): Promise<Archive> {
  const entries = await readdir(dir, { withFileTypes: true })
  const names = entries.filter(e => e.isFile() && e.name.endsWith('.json')).map(e => e.name).sort()
  const files: Input[] = []
  async function parse(file: string) {
    const content = await readFile(join(dir, file), 'utf8')
    try {
      return { file, value: JSON.parse(content.replace(/^\uFEFF/, '')) as unknown }
    } catch (error) {
      throw new Error(file + ': проверь синтаксис JSON. ' + (error as Error).message)
    }
  }
  for (let i = 0; i < names.length; i += 48) {
    files.push(...await Promise.all(names.slice(i, i + 48).map(parse)))
  }
  return mergeFamilies(files, demo)
}

export async function mediaPath(dir: string, folder: 'photos' | 'stories', name: string) {
  const root = join(await realpath(dir), folder)
  const real = await realpath(join(root, name))
  if (dirname(real) !== root || basename(real) !== name || !(await stat(real)).isFile()) {
    throw new Error('Нужен обычный файл в папке ' + folder)
  }
  return real
}

export function album(p: RecordPerson) {
  const items = (p.photos ?? []).map(item => typeof item === 'string' ? { file: item } : item)
  const unique = new Map(items.map(item => [item.file, item]))
  if (!p.photo) return [...unique.values()]
  const cover = unique.get(p.photo) ?? { file: p.photo }
  unique.delete(p.photo)
  return [cover, ...unique.values()]
}
