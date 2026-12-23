import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Maximize, Minus, Plus, Undo2 } from 'lucide-react'
import type { Person, Tree } from '../shared/tree'
import { Chart } from './Scene'
import { Overview } from './Overview'
import { layout, type Point } from './layout'

const home = { x: 0, y: 0, k: 1 }
type Camera = typeof home
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))
const midpoint = (a: Point, b: Point) => ({ x: (a.x+b.x)/2, y: (a.y+b.y)/2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y)

type Props = {
  tree: Tree, id: string, depth: number, open: (p: Person) => void, reset: () => void
}

export function Viewport({ tree, id, depth, open, reset }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ w: window.innerWidth, h: window.innerHeight - 155 })
  const [view, set] = useState<Camera>(home)
  const [dragging, drag] = useState(false)
  const pointers = useRef(new Map<number, Point>())
  const moved = useRef(false)
  const start = useRef<Point>({ x: 0, y: 0 })
  const small = size.w <= 680
  const scene = useMemo(() => layout(tree, id, depth, small), [tree, id, depth, small])
  const dense = scene.nodes.length >= 24
  const fitX = (size.w - (small ? 8 : 42)) / scene.width
  const fit = dense ? fitX : Math.min(fitX, (size.h - 14) / scene.height, small ? 1.19 : 1.36)
  const chartHeight = (k: number) => dense
    ? Math.min((size.h-10)*k, depth*180)
    : scene.height*fit*k
  const scale = Math.max(.015, fit) * view.k

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width && height) {
        resize({ w: width, h: height })
        set(home)
      }
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  function limit(v: Camera) {
    return {
      k: v.k,
      x: clamp(v.x, Math.max(0, (scene.width * v.k * fit - size.w) / 2 + 42)),
      y: clamp(v.y, Math.max(0, (chartHeight(v.k) - size.h) / 2 + 42)),
    }
  }
  function zoom(factor: number, point?: Point) {
    const rect = box.current!.getBoundingClientRect()
    const x = point ? point.x - rect.left - rect.width/2 : 0
    const y = point ? point.y - rect.top - rect.height/2 : 0
    set(v => {
      const max = dense ? 290 * scene.width / scene.pitch / size.w : 2.75/fit
      const k = Math.min(Math.max(3, max), Math.max(.6, v.k * factor))
      return limit({ k, x: x + (v.x-x)*k/v.k, y: y + (v.y-y)*chartHeight(k)/chartHeight(v.k) })
    })
  }
  function pan(dx: number, dy: number) {
    set(v => limit({ ...v, x: v.x+dx, y: v.y+dy }))
  }
  useEffect(() => {
    const element = box.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      zoom(Math.exp(-clamp(e.deltaY, 120)*.002), { x: e.clientX, y: e.clientY })
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [size.w, size.h, scene.width, scene.height])

  function release(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    if (!pointers.current.size) drag(false)
  }
  return <main>
    <div className={'view'+(dragging ? ' dragging' : '')} ref={box} role="region"
      aria-label="Дерево предков" tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') pan(60,0)
        else if (e.key === 'ArrowRight') pan(-60,0)
        else if (e.key === 'ArrowUp') pan(0,60)
        else if (e.key === 'ArrowDown') pan(0,-60)
        else if (e.key === '+' || e.key === '=') zoom(1.2)
        else if (e.key === '-') zoom(1/1.2)
        else if (e.key === '0') set(home)
        else return
        e.preventDefault()
      }}
      onPointerDown={e => {
        if (e.button !== 0) return
        const point = { x: e.clientX, y: e.clientY }
        if (!pointers.current.size) { start.current = point; moved.current = false }
        else moved.current = true
        pointers.current.set(e.pointerId, point)
        const target = (e.target as Element).closest('button, [role=button]') ?? e.currentTarget
        target.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        const list = pointers.current
        const before = list.get(e.pointerId)
        if (!before) return
        const pt = { x: e.clientX, y: e.clientY }
        if (!moved.current && distance(start.current, pt) < 5) return
        moved.current = true
        drag(true)
        list.set(e.pointerId, pt)
        const other = Array.from(list).find(([key]) => key !== e.pointerId)?.[1]
        if (other) {
          const prev = distance(before, other)
          if (prev > 3) zoom(distance(pt, other)/prev, midpoint(before, other))
          pan((pt.x - before.x)/2, (pt.y - before.y)/2)
        } else pan(pt.x-before.x, pt.y-before.y)
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onClickCapture={e => { if (moved.current && e.detail) e.stopPropagation() }}>
      {dense ? <Overview scene={scene} depth={depth} w={size.w} h={size.h}
        x={view.x} y={view.y} width={scene.width * fit * view.k} height={chartHeight(view.k)} open={open}/> :
      <div className="sheet" style={{
        '--print-scale': Math.min(1000 / scene.width, 680 / scene.height, 1.4),
        transform: 'translate('+view.x+'px,'+view.y+'px) scale('+scale+') translate(-50%,-50%)',
      } as React.CSSProperties}>
        <Chart scene={scene} open={open} />
      </div>}
    </div>
    <footer>
      {id !== tree.rootId && <button className="back" onClick={reset}><Undo2 size={17}/>К началу</button>}
      <div className="zoom" role="group" aria-label="Масштаб">
        <button className="icon" title="Уменьшить" aria-label="Уменьшить" onClick={() => zoom(1/1.25)}><Minus /></button>
        <output>{Math.round(view.k*100)}%</output>
        <button className="icon" title="Увеличить" aria-label="Увеличить" onClick={() => zoom(1.25)}><Plus /></button>
        <i/>
        <button className="icon" title="Показать целиком" aria-label="Показать целиком" onClick={() => set(home)}><Maximize /></button>
      </div>
    </footer>
  </main>
}
