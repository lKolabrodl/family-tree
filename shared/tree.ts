export type Person = {
  id: string
  firstName: string
  lastName?: string
  patronymic?: string
  birthYear?: number
  deathYear?: number
  photo?: string
  father?: string
  mother?: string
  children: string[]
  partners: string[]
}

export type Tree = {
  demo: boolean
  rootId: string
  people: Record<string, Person>
}

export const fullName = (p: Person) =>
  [p.firstName, p.patronymic, p.lastName].filter(Boolean).join(' ')

export const shortName = (p: Person) =>
  [p.firstName, p.lastName].filter(Boolean).join(' ')

export function years(p: Person) {
  if (p.deathYear) return (p.birthYear ?? '?') + ' – ' + p.deathYear
  return p.birthYear ? String(p.birthYear) : ''
}
