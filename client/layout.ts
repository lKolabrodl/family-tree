import type { Tree, Person } from '../shared/tree'

type Branch = 'father' | 'mother' | 'root'
export type Point = { x: number, y: number }
export type Node = Point & { person: Person, branch: Branch, key: string }
export type Link = { a: Node, b?: Node, child: Node }
export type Heading = { text: string, branch: Branch, x: number, width: number }

export function generations(tree: Tree, id: string, cap = 6): number {
  const { father, mother } = tree.people[id]
  if (cap === 1 || !(father || mother)) return 1
  return 1 + Math.max(father ? generations(tree, father, cap - 1) : 0,
    mother ? generations(tree, mother, cap - 1) : 0)
}

// Give each terminal ancestor one column. Missing branches take no space.
// The same ancestor on two paths has two positions but only one profile.
export function layout(tree: Tree, id: string, depth: number, small: boolean) {
  const nodes: Node[] = [], links: Link[] = [], headings: Heading[] = []
  const pitch = small ? 106 : 272
  const gap = small ? 174 : 205
  const radius = small ? 32 : 49
  const top = small ? 92 : 115
  const height = top + (depth - 1) * gap + (small ? 124 : 143)
  let cols = 0
  function add(p: Person, row: number, branch: Branch, key: string): Node {
    const parents: Node[] = []
    if (row > 0) {
      for (const role of ['father', 'mother'] as const) {
        const target = p[role]
        if (!target) continue
        const start = cols
        parents.push(add(tree.people[target], row - 1, branch === 'root' ? role : branch, key + role[0]))
        if (branch === 'root') {
          headings.push({
            branch: role,
            x: (start + cols) * pitch / 2,
            width: (cols - start) * pitch,
            text: role === 'father' ? 'По отцу' : 'По матери',
          })
        }
      }
    }
    const x = parents.length ? (parents[0].x + parents.at(-1)!.x) / 2 : (++cols - 0.5) * pitch
    const child = { person: p, x, y: top + gap * row, branch, key }
    if (parents.length) links.push({ a: parents[0], b: parents[1], child })
    nodes.push(child)
    return child
  }
  add(tree.people[id], depth - 1, 'root', 'r')
  return { nodes, links, headings, width: cols * pitch, radius, height, pitch, small }
}

export type Scene = ReturnType<typeof layout>
