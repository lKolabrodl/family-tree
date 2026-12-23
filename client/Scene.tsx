import { memo } from 'react'
import { fullName, shortName, years, type Person } from '../shared/tree'
import type { Scene, Link } from './layout'
import { Portrait, Wreath } from './Portrait'

function Connection({ link, radius, small }: { link: Link, radius: number, small: boolean }) {
  const { a, b, child } = link
  const x = child.x, y = a.y
  const end = child.y - radius - (child.branch === 'root' ? 15 : 7)
  if (!b) {
    const start = y + (small ? 101 : 111)
    return <path className={a.branch} d={'M'+x+' '+start+'V'+end} />
  }
  return <g className={child.branch}>
    <path d={'M'+(a.x+radius+7)+' '+y+'H'+(b.x-radius-7)+' M'+x+' '+y+'V'+end} />
    <rect x={x-4.5} y={y-4.5} width={9} height={9}
      transform={'rotate(45 '+x+' '+y+')'} fill="var(--paper)" rx="1" />
  </g>
}

export const Chart = memo(function Chart({ scene, open }: { scene: Scene, open: (p: Person) => void }) {
  const { small, width, height, radius } = scene
  return <div className={'scene' + (small ? ' compact' : '')} style={{ width, height }}>
    {scene.headings.map(h =>
      <div key={h.branch} className={'branch-title '+h.branch}
        style={{ left: h.x, width: Math.max(100, h.width - (small ? 20 : 55)) }}>
        <span>{h.text}</span>
      </div>)}
    {!scene.headings.length && <div className="end-note">Предки пока не указаны</div>}
    <svg className="connections" width={width} height={height} aria-hidden="true">
      {scene.links.map(l => <Connection key={l.child.key} link={l} radius={radius} small={small} />)}
    </svg>
    {scene.nodes.map(({ x, y, person: p, branch, key }) => {
      const main = branch === 'root'
      const r = radius + (main ? 9 : 0)
      const lineWidth = small && !main ? scene.pitch - 7 : main ? Math.max(225, scene.pitch + 46) : scene.pitch - 25
      return <button key={key} type="button" className={'person '+branch}
        style={{ left: x, top: y - r, width: lineWidth }}
        aria-label={fullName(p) + ' ' + years(p)} title={fullName(p)} onClick={() => open(p)}>
        {main && <Wreath />}
        <span className="frame" style={{ width: 2*r, height: 2*r }}><Portrait person={p}/></span>
        <span className="person-name">{small && !main ?
          <><span>{p.firstName}</span><span>{p.lastName}</span></> : shortName(p)}</span>
        {years(p) && <span className="person-years">{years(p)}</span>}
      </button>
    })}
  </div>
})
