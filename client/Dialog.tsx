import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronRight, Copy, Search, TreeDeciduous, X } from 'lucide-react'
import { fullName, years, type Person, type Profile, type SearchResult } from '../shared/tree'
import { Portrait } from './Portrait'
import { Album, Lightbox } from './Album'
import { get } from './api'

const Story = lazy(() => import('./Story'))
type Props = {
  state: 'search' | Person
  choose: (id: string) => void
  close: () => void
}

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
    <Portrait person={p} lazy/>
    <span>{fullName(p)}{years(p) && <small>{years(p)}</small>}</span>
    {search ? <ArrowRight/> : <ChevronRight/>}
  </button>
}

function Finder({ choose }: Pick<Props, 'choose'>) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [found, update] = useState<SearchResult>()
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(true)
  const enter = useRef(false)
  const select = useRef(choose)
  select.current = choose
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, offset: String(offset) })
        const result = await get<SearchResult>('search?' + params, controller.signal)
        if (controller.signal.aborted) return
        if (enter.current && result.items[0]) select.current(result.items[0].id)
        enter.current = false
        update(prev => offset && prev
          ? { items: [...prev.items, ...result.items], more: result.more } : result)
      } catch (e) {
        if (!controller.signal.aborted) fail((e as Error).message)
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }, query && !offset ? 160 : 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query, offset])
  return <>
    <h2 id="modal-title">Выбрать человека</h2>
    <label className="field"><Search size={18}/>
      <input type="search" aria-label="Поиск по семье" placeholder="Имя, фамилия или год"
        value={query} maxLength={400} autoComplete="off"
        onChange={e => {
          enter.current = false
          setQuery(e.target.value)
          setOffset(0)
          update(undefined)
          fail('')
          setBusy(true)
        }}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          if (found?.items[0]) choose(found.items[0].id)
          else if (busy) enter.current = true
        }} />
    </label>
    <div className="results" key={query} aria-busy={busy}>
      {found?.items.map(p => <Row key={p.id} p={p} search onClick={() => choose(p.id)}/>)}
      {found?.more && !error && <button className="more" disabled={busy}
        onClick={() => { setBusy(true); setOffset(found.items.length) }}>Показать ещё</button>}
      {busy && !found && <p className="not-found" role="status">Ищем…</p>}
      {error && <p role="alert">{error}</p>}
      {found && !found.items.length && <p className="not-found">Никого не нашли. Попробуй другую фамилию или год.</p>}
    </div>
  </>
}

function CopyId({id}: {id:string}) {
  const [copied, done] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => done(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    try { await navigator.clipboard.writeText(id); done(true) }
    catch { if (ref.current) window.getSelection()?.selectAllChildren(ref.current) }
  }
  return <button className="copy-id" onClick={copy} aria-label="Скопировать ID" title="Скопировать ID для ссылки в JSON">
    {copied ? <><Check size={14}/>ID скопирован</> : <><Copy size={14}/><span ref={ref}>{id}</span></>}
  </button>
}

function Card({ p, choose, follow }: {
  p: Person, choose: Props['choose'], follow: (p: Person) => void
}) {
  const [index, select] = useState(0)
  const [expanded, expand] = useState(false)
  function enlarge(i: number) { select(i); expand(true) }
  const [detail, setDetail] = useState<Profile>()
  const [error, fail] = useState('')
  const [tab, view] = useState('Родные')
  useEffect(() => {
    const controller = new AbortController()
    get<Profile>('people/' + p.id, controller.signal).then(setDetail)
      .catch(e => { if (!controller.signal.aborted) fail(e.message) })
    return () => controller.abort()
  }, [p.id])
  const tabs = ['Родные']
  if (detail?.story || detail?.storyMissing) tabs.push('История')
  if (detail?.photos.length) tabs.push('Фото')
  const groups: [string, Person[]][] = detail ? [
    ['Родители', detail.parents], ['Братья и сёстры', detail.siblings],
    ['Пара', detail.partners], ['Дети', detail.children],
  ] : []
  return <>
    <div className={tab === 'Фото' ? 'profile compact-profile' : 'profile'}>
      <Portrait person={p}/>
      <h2 id="modal-title">{fullName(p)}</h2>
      {years(p) && <p>{p.birthYear && !p.deathYear ? 'Год рождения '+p.birthYear : years(p)}</p>}
      {tab !== 'Фото' && <CopyId id={p.id}/>}
      <button className="primary" onClick={() => choose(p.id)}><TreeDeciduous size={19} />Показать дерево</button>
    </div>
    {error && <p role="alert" className="not-found">{error}</p>}
    {!detail && !error && <p className="not-found" role="status">Загружаем карточку…</p>}
    {detail && tabs.length > 1 && <div className="tabs" role="group" aria-label="Разделы карточки">
      {tabs.map(name => <button key={name} aria-label={name} onClick={() => view(name)} aria-pressed={tab === name}>
        {name}{name === 'Фото' && <small>{detail.photos.length}</small>}
      </button>)}
    </div>}
    {tab === 'Родные' && detail && <>
      {groups.map(([name, members]) => members.length > 0 && <section key={name}>
        <h3>{name}</h3>
        {members.map(m => <Row key={m.id} p={m} onClick={() => follow(m)}/>)}
      </section>)}
      {!groups.some(([,members]) => members.length) && <p className="not-found">Родственники пока не указаны.</p>}
    </>}
    {tab === 'История' && detail && <Suspense fallback={<p role="status">Загружаем историю…</p>}>
      <Story profile={detail} enlarge={enlarge}/>
    </Suspense>}
    {tab === 'Фото' && detail && <Album profile={detail} index={index} select={select} enlarge={enlarge}/>}
    {expanded && detail && <Lightbox profile={detail} index={index} select={select} close={() => expand(false)}/>}
  </>
}

export function Dialog({ state, choose, close }: Props) {
  const [current, setCurrent] = useState(state)
  return <Modal key={current === 'search' ? 'search-panel' : current.id} close={close}>
    {current === 'search' ? <Finder choose={choose}/> :
      <Card p={current} follow={setCurrent} choose={choose}/>}
  </Modal>
}
