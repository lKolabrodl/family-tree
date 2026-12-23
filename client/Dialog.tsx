import { lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, Search, TreeDeciduous, X } from 'lucide-react'
import { fullName, years, type Person, type Picture, type Profile, type SearchResult } from '../shared/tree'
import { Covers, Portrait } from './Portrait'
import { get } from './api'

const Story = lazy(() => import('./Story'))
type Props = {
  state: 'search' | Person
  choose: (id: string) => void
  close: () => void
  cover: (id: string, url: string) => void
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

function Album({ p, photos, cover }: { p: Person, photos: Picture[], cover: Props['cover'] }) {
  const selected = useContext(Covers).get(p.id) ?? p.photo
  const [index, setIndex] = useState(() => Math.max(0, photos.findIndex(item => item.thumbnail === selected)))
  const [failed, setFailed] = useState('')
  const current = photos[index]
  const active = selected === current.thumbnail
  const step = (delta: number) => setIndex(i => (i + delta + photos.length) % photos.length)
  return <div className="album" onKeyDown={e => {
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  }}>
    <div className="slide">
      {failed === current.url ? <p>Фото не загрузилось</p> :
        <img key={current.url} src={current.url} alt={current.caption || fullName(p)}
          onError={() => setFailed(current.url)}/>}
      {photos.length > 1 && <>
        <button className="icon prev" aria-label="Предыдущее фото" onClick={() => step(-1)}><ChevronLeft/></button>
        <button className="icon next" aria-label="Следующее фото" onClick={() => step(1)}><ChevronRight/></button>
      </>}
    </div>
    <div className="caption" aria-live="polite">
      <span>{current.caption || fullName(p)}</span><small>{index+1} / {photos.length}</small>
    </div>
    {photos.length > 1 && <>
      <div className="strip">
        {photos.map((item, i) => <button key={item.thumbnail} onClick={() => setIndex(i)}
          aria-pressed={i === index} aria-label={'Фото ' + (i+1)}>
          <img loading="lazy" src={item.thumbnail} alt=""/>
          {selected === item.thumbnail && <Check size={14}/>}
        </button>)}
      </div>
      <button className="more" disabled={active || failed === current.url}
        onClick={() => cover(p.id, current.thumbnail)}>
        {active ? <><Check size={16}/>Портрет на дереве</> : 'Выбрать для дерева'}
      </button>
      <p className="hint">Выбор действует до обновления страницы.</p>
    </>}
  </div>
}

function Card({ p, choose, follow, cover }: {
  p: Person, choose: Props['choose'], follow: (p: Person) => void, cover: Props['cover']
}) {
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
      {detail?.photos.length ? <button className="open-photo" aria-label="Открыть фотографии"
        onClick={() => view('Фото')}><Portrait person={p}/></button> : <Portrait person={p}/>}
      <h2 id="modal-title">{fullName(p)}</h2>
      {years(p) && <p>{p.birthYear && !p.deathYear ? 'Год рождения '+p.birthYear : years(p)}</p>}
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
      <Story profile={detail}/>
    </Suspense>}
    {tab === 'Фото' && detail && <Album p={p} photos={detail.photos} cover={cover}/>}
  </>
}

export function Dialog({ state, choose, close, cover }: Props) {
  const [current, setCurrent] = useState(state)
  return <Modal key={current === 'search' ? 'search-panel' : current.id} close={close}>
    {current === 'search' ? <Finder choose={choose}/> :
      <Card p={current} follow={setCurrent} choose={choose} cover={cover}/>}
  </Modal>
}
