import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronRight, Search, TreeDeciduous, X } from 'lucide-react'
import { fullName, years, type Person, type Tree } from '../shared/tree'
import { Portrait } from './Portrait'

type Panel = 'search' | Person
type Props = { state: Panel, tree: Tree, choose: (p: Person) => void, close: () => void }

function Modal({ children, close }: { children: ReactNode, close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    d.querySelector('input')?.focus()
    return () => d.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="panel">
      <button className="dismiss icon" aria-label="Закрыть" onClick={close}><X /></button>
      {children}
    </div>
  </dialog>
}

function Row({ p, onClick, search = false }: { p: Person, onClick: () => void, search?: boolean }) {
  return <button className="row" onClick={onClick}>
    <Portrait person={p} />
    <span>{fullName(p)}{years(p) && <small>{years(p)}</small>}</span>
    {search ? <ArrowRight/> : <ChevronRight/>}
  </button>
}

const clean = (s: string) => s.toLocaleLowerCase('ru').replaceAll('ё','е').trim()
export function Dialog({ state, tree, choose, close }: Props) {
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<Panel>(state)
  const { people } = tree
  const select = (p: Person) => { choose(p); close() }
  if (current === 'search') {
    const words = clean(query).split(/\s+/)
    const found = Object.values(people)
      .filter(p => words.every(w => clean(fullName(p)+' '+years(p)).includes(w)))
      .sort((a,b) => (a.lastName||'').localeCompare(b.lastName||'', 'ru') ||
        a.firstName.localeCompare(b.firstName, 'ru'))
    return <Modal close={close}>
      <h2 id="modal-title">Выбрать человека</h2>
      <label className="field"><Search size={18}/>
        <input type="search" aria-label="Поиск по семье" placeholder="Имя, фамилия или год"
          value={query} onChange={e=>setQuery(e.target.value)} autoComplete="off"
          onKeyDown={e=>{ if (e.key === 'Enter' && found[0]) select(found[0]) }} />
      </label>
      <div className="results" key={query}>
        {found.map(p => <Row key={p.id} p={p} search onClick={() => select(p)}/>)}
        {!found.length && <p className="not-found">Никого не нашли. Попробуй другую фамилию или год.</p>}
      </div>
    </Modal>
  }
  const p = current
  const parents = [p.father,p.mother].filter((id): id is string => !!id)
  const siblings = [...new Set(parents.flatMap(id => people[id].children))].filter(id=>id!==p.id)
  const groups: [string, string[]][] = [
    ['Родители', parents], ['Братья и сёстры', siblings],
    ['Пара', p.partners], ['Дети', p.children],
  ]
  return <Modal key={p.id} close={close}>
    <div className="profile">
      <Portrait person={p}/>
      <h2 id="modal-title">{fullName(p)}</h2>
      {years(p) && <p>{p.birthYear && !p.deathYear ? 'Год рождения '+p.birthYear : years(p)}</p>}
      <button className="primary" onClick={() => select(p)}><TreeDeciduous size={19} />Показать дерево</button>
    </div>
    {groups.map(([name,ids]) => ids.length > 0 && <section key={name}>
      <h3>{name}</h3>
      {ids.map(id => <Row key={id} p={people[id]} onClick={() => setCurrent(people[id])}/>)}
    </section>)}
  </Modal>
}
