import { readFile } from 'node:fs/promises'
import { album, mediaPath, readTree, type Archive, type RecordPerson, type source } from './data.ts'
import { fullName, generations, years, type Branch, type Person, type Profile, type SearchResult } from '../shared/tree.ts'

const clean = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim()
const collator = new Intl.Collator('ru', { sensitivity: 'base' })
const pageSize = 30

function summary(p: RecordPerson): Person {
  const { id, firstName, lastName, patronymic, birthYear, deathYear } = p
  const result: Person = { id, firstName, lastName, patronymic, birthYear, deathYear }
  if (p.avatar || p.photo) result.avatar = '/api/avatars/' + id
  return result
}

export function library(tree: Archive, dir: string) {
  const { people, rootId, demo } = tree
  const total = Object.keys(people).length
  let index: { p: RecordPerson, text: string }[] | undefined
  function search(query: string, offset: number): SearchResult {
    index ??= Object.values(people)
      .sort((a,b) => collator.compare(a.lastName || '', b.lastName || '') ||
        collator.compare(a.firstName, b.firstName) || a.id.localeCompare(b.id))
      .map(p => ({ p, text: clean(fullName(p) + ' ' + years(p)) }))
    const words = clean(query).split(/\s+/)
    const items: Person[] = []
    for (const { p, text } of index) {
      if (!words.every(w => text.includes(w))) continue
      if (offset-- > 0) continue
      if (items.length === pageSize) return { items, more: true }
      items.push(summary(p))
    }
    return { items, more: false }
  }

  function branch(id: string, requested: number): Branch {
    const focusId = Object.hasOwn(people, id) ? id : rootId
    const maxDepth = generations(tree, focusId)
    const depth = Math.min(maxDepth, Math.max(2, requested))
    const visible: Branch['people'] = Object.create(null)
    function add(id: string, remaining: number) {
      const p = people[id]
      const node = visible[id] ??= summary(p)
      if (remaining <= 1) return
      for (const role of ['father', 'mother'] as const) {
        const parent = p[role]
        if (parent) {
          node[role] = parent
          add(parent, remaining - 1)
        }
      }
    }
    add(focusId, depth)
    return { rootId, focusId, depth, maxDepth, demo, total, people: visible }
  }

  async function profile(id: string): Promise<Profile | undefined> {
    const p = people[id]
    if (!p) return
    const parents = [p.father, p.mother].filter((v): v is string => !!v)
    const siblings = new Set(parents.flatMap(key => people[key].children))
    siblings.delete(id)
    const member = (key: string) => summary(people[key])
    const result: Profile = {
      person: summary(p), parents: parents.map(member), siblings: [...siblings].map(member),
      children: p.children.map(member), partners: p.partners.map(member),
      photos: album(p).map((photo, i) => {
        const thumbnail = '/api/photos/' + id + '/' + i
        return { ...photo, thumbnail, url: thumbnail + '?size=large' }
      }),
      story: p.description,
    }
    if (p.descriptionFile) {
      try {
        const file = await mediaPath(dir, 'stories', p.descriptionFile, p.folder)
        const text = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '').trim()
        result.story = [p.description, text].filter(Boolean).join('\n\n')
      } catch {
        result.storyMissing = true
      }
    }
    return result
  }

  function photo(id: string, i?: number) {
    const person = people[id]
    if (!person) return
    if (i === undefined) return person.avatar ?? person.photo
    return album(person)[i]?.file
  }
  return { branch, profile, search, photo, folder: (id: string) => people[id]?.folder }
}

// Application reloads rebuild the index. Branches, profiles, photos and searches
// share the latest snapshot, including concurrent requests during a refresh.
export function openLibrary(storage: ReturnType<typeof source>) {
  let current: ReturnType<typeof library> | undefined
  let loading: Promise<ReturnType<typeof library>> | undefined
  return async (refresh = false) => {
    if (loading) return loading
    if (current && !refresh) return current
    current = undefined
    loading = readTree(storage).then(tree => library(tree, storage.dir))
    try { return current = await loading }
    finally { loading = undefined }
  }
}
