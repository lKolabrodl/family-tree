import { useMemo } from 'react'
import { fullName, shortName, years, type Person } from '../shared/tree'
import type { Scene } from './layout'

type Props = {
  scene: Scene, depth: number, w: number, h: number, width: number, height: number,
  x: number, y: number, open: (person: Person) => void
}

// In a deep pedigree each generation has roughly twice as many positions as
// the previous one. Measure actual neighbours, including any incomplete branches.
function positions(scene: Scene) {
  const rows = new Map<number, typeof scene.nodes>()
  for (const node of scene.nodes) {
    const row = node.key.length
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row)!.push(node)
  }
  return [...rows.values()].flatMap(row => row.map((node,i) => {
    const gap = Math.min(node.x - (row[i-1]?.x ?? -node.x),
      (row[i+1]?.x ?? (2 * scene.width - node.x)) - node.x)
    return { node, center: node.x / scene.width - .5, gap: gap / scene.width }
  }))
}

export function Overview({ scene, depth, w, h, width, height, x, y, open }: Props) {
  const all = useMemo(() => positions(scene), [scene])
  const edge = (level: number) => height * Math.pow(level / depth, depth >= 8 ? 1.35 : 1)
  const projected = new Map<string,{cx:number,cy:number,r:number,end:number}>()
  const labels = []
  const wires = [0.35,0.7,1.15].map(stroke => ({stroke,father:'',mother:'',root:''}))
  for (const {node,center,gap} of all) {
    const { branch, key, person: p } = node
    const level = depth - key.length
    const row = edge(level+1) - edge(level)
    const slot = gap * width
    const label = slot >= 100 && row >= 52
    const dates = label && row >= 101 && years(p)
    const textHeight = label ? dates ? 40 : 22 : 0
    const cx = w/2 + x + width*center
    const cy = (h-height)/2 + y + edge(level) + (row-textHeight)/2
    const r = Math.max(.37, Math.min(slot*.32, (row-textHeight)*.33, branch === 'root' ? 45 : 37))
    projected.set(key,{cx,cy,r,end:cy+r+textHeight})
    if (cx < -130 || cx > w+130 || cy < -100 || cy > h+100) continue
    const name = shortName(p)
    const text = label ? (slot >= name.length*8.6+12 ? name : p.firstName) : ''
    const initials = (p.firstName[0] + (p.lastName?.[0] || '')).toUpperCase()
    const size = Math.min(17, row * .19, slot / (text.length * .63 + 1))
    const title = fullName(p) + ' ' + years(p)
    labels.push(<g key={key} className={'mark '+branch} transform={'translate('+cx+' '+cy+')'}
      role="button" aria-label={title} tabIndex={r >= 9 ? 0 : -1}
      onClick={() => open(p)} onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(p) }
      }}>
      <title>{title}</title>
      <circle r={r} fill={r < 9 ? 'var(--accent)' : 'var(--tint)'}
        stroke={r >= 9 ? 'var(--wire)' : 'none'} strokeWidth={1.3}/>
      {r >= 9 && (p.avatar ?
        <image href={p.avatar} x={2-r} y={2-r} width={2*r-4} height={2*r-4} clipPath="circle(50%)" preserveAspectRatio="xMidYMid slice"/> :
        <text dominantBaseline="central" fontSize={Math.min(23,r*.9)} fill="var(--accent)">{initials}</text>)}
      {label && <text y={r+size+2} fontSize={size} fill="var(--ink)">{text}</text>}
      {dates && <text className="lifespan" y={r+34} fontSize={12} fill="var(--dim)">{dates}</text>}
      <circle className="hit" r={Math.max(r,Math.min(14,slot/2))} fill="transparent"/>
    </g>)
  }
  for (const {a,b,child} of scene.links) {
    const bottom = projected.get(child.key)!
    for (const parent of [a,b]) {
      if (!parent) continue
      const top = projected.get(parent.key)!
      if (top.end>h || bottom.cy<0 || Math.min(top.cx,bottom.cx)>w || Math.max(top.cx,bottom.cx)<0) continue
      const stop = bottom.cy - bottom.r
      const middle = (top.end + stop)/2
      wires[top.r < 1 ? 0 : top.r < 2.5 ? 1 : 2][parent.branch] +=
        'M'+top.cx+' '+top.end+'C'+top.cx+' '+middle+' '+bottom.cx+' '+middle+' '+bottom.cx+' '+stop
    }
  }
  return <svg className="overview" width="100%" height="100%" viewBox={'0 0 '+w+' '+h}
    aria-label={'Дерево предков, '+scene.nodes.length+' человек'}>
    {wires.map(group => <g key={group.stroke} fill="none" strokeWidth={group.stroke} strokeLinecap="round" pointerEvents="none">
      <path className="father" stroke="var(--wire)" d={group.father}/>
      <path className="mother" stroke="var(--wire)" d={group.mother}/>
    </g>)}
    {labels}
  </svg>
}
