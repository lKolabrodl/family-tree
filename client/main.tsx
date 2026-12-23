import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { ChevronDown, Layers, Printer, Search } from 'lucide-react'
import { Dialog } from './Dialog'
import { Viewport } from './Viewport'
import { generations } from './layout'
import type { Person, Tree } from '../shared/tree'
import '@fontsource-variable/lora'
import '@fontsource-variable/golos-text'
import './style.css'
import brand from './sprig.svg'

function FamilyTree({ tree }: { tree: Tree }) {
  const fromHash = () => {
    const value = location.hash.slice(1)
    return Object.hasOwn(tree.people, value) ? value : tree.rootId
  }
  const [id, selectId] = useState(fromHash)
  const [panel, show] = useState<'search' | Person | null>(null)
  const [requested, request] = useState(3)
  const max = generations(tree, id)
  const depth = Math.min(requested, max)
  function choose(p: Person) {
    selectId(p.id)
    location.hash = p.id
  }
  useEffect(() => {
    const nav = () => { selectId(fromHash()); show(null) }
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
  return <>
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
      reset={() => choose(tree.people[tree.rootId])} />
    {panel && <Dialog state={panel} tree={tree} choose={choose} close={() => show(null)}/>}
  </>
}

function App() {
  const [tree, data] = useState<Tree>()
  const [error, fail] = useState('')
  useEffect(() => {
    fetch('/api/tree', { cache: 'no-store' }).then(async r => {
      const obj = await r.json()
      if (!r.ok) throw new Error(obj.message)
      data(obj)
    }).catch(err => fail(err.message || 'Проверь соединение с сервером'))
  }, [])
  if (error) return <div className="notice" role="alert">
    <h2>Дерево не загрузилось</h2><p>{error}</p>
    <button className="primary" onClick={() => location.reload()}>Попробовать снова</button>
  </div>
  if (!tree) return <div className="notice" role="status">Загружаем дерево…</div>
  return <FamilyTree tree={tree}/>
}

createRoot(document.getElementById('root')!).render(<App />)
