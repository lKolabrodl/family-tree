import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Layers, Printer, Search } from 'lucide-react'
import { Dialog } from './Dialog'
import { Viewport } from './Viewport'
import { Covers } from './Portrait'
import { get } from './api'
import type { Branch, Person } from '../shared/tree'
import '@fontsource-variable/lora'
import '@fontsource-variable/golos-text'
import './style.css'
import brand from './sprig.svg'

function App() {
  const [tree, data] = useState<Branch>()
  const [error, fail] = useState('')
  const [covers, setCovers] = useState(new Map<string, string>())
  const [target, setTarget] = useState(() => location.hash.slice(1))
  const [panel, show] = useState<'search' | Person | null>(null)
  const [requested, request] = useState(3)
  const first = useRef(true)
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ root: target, depth: String(requested) })
    if (first.current) params.set('reload','1')
    get<Branch>('tree?' + params, controller.signal).then(result => {
      if (controller.signal.aborted) return
      first.current = false
      data(result)
    }).catch(e => { if (!controller.signal.aborted) fail(e.message) })
    return () => controller.abort()
  }, [target, requested])
  function choose(id: string) {
    show(null)
    setTarget(id)
    location.hash = id
  }
  useEffect(() => {
    const nav = () => { setTarget(location.hash.slice(1)); show(null) }
    const key = (e: KeyboardEvent) => {
      if (!panel && e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        show('search')
      }
    }
    window.addEventListener('hashchange', nav)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('hashchange', nav)
      window.removeEventListener('keydown', key)
    }
  }, [panel])
  if (error) return <div className="notice" role="alert">
    <h2>Дерево не загрузилось</h2><p>{error}</p>
    <button className="primary" onClick={() => location.reload()}>Попробовать снова</button>
  </div>
  if (!tree) return <div className="notice" role="status">Загружаем дерево…</div>
  const { focusId: id, maxDepth: max, depth } = tree
  return <Covers.Provider value={covers}>
    <header>
      <div className="brand">
        <img width="37" height="37" src={brand} alt=""/>
        <h1>Семейное древо</h1>
        {tree.demo && <span className="sample" title="Вымышленная семья">Пример</span>}
      </div>
      <div className="tools">
        <button className="find" aria-label="Найти человека" onClick={() => show('search')}>
          <Search size={18}/><span>Найти человека</span><kbd>/</kbd>
        </button>
        <label className="depth">
          <Layers size={18} aria-hidden="true"/>
          <select aria-label="Число поколений" value={depth} disabled={max <= 2}
            onChange={e=>request(Number(e.target.value))}>
            {Array.from({ length: Math.max(1,max-1) }, (_,i) => max === 1 ? 1 : i+2).map(d=>
              <option value={d} key={d}>{d} {d===1?'поколение':d<5?'поколения':'поколений'}</option>)}
          </select>
          {max > 2 && <ChevronDown className="arrow" size={15}/>}
        </label>
        <button className="print" aria-label="Печать" onClick={() => window.print()}><Printer size={18}/><span>Печать</span></button>
      </div>
    </header>
    <Viewport key={id+'-'+depth} tree={tree} id={id} depth={depth} open={show}
      reset={() => choose(tree.rootId)} />
    {panel && <Dialog state={panel} choose={choose} close={() => show(null)}
      cover={(id, url) => setCovers(current => new Map(current).set(id, url))} />}
  </Covers.Provider>
}

createRoot(document.getElementById('root')!).render(<App />)
