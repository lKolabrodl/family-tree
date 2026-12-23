import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react'
import { fullName, type Profile } from '../shared/tree'

type Props = { profile: Profile, index: number, select: (index: number) => void }
type Enlarge = (index: number) => void

function Slide({ profile, index, select, enlarge }: Props & { enlarge?: Enlarge }) {
  const { photos, person } = profile
  const current = photos[index]
  const [failed, setFailed] = useState('')
  const touch = useRef<{x: number, y: number} | null>(null)
  const step = (direction: number) => select((index + direction + photos.length) % photos.length)
  function swipe(e: TouchEvent) {
    const start = touch.current
    touch.current = null
    if (!start || e.touches.length || !e.changedTouches.length) return
    const { clientX, clientY } = e.changedTouches[0]
    const dx = clientX - start.x
    if (Math.abs(dx) > Math.max(40, Math.abs(clientY - start.y) * 1.5)) step(dx < 0 ? 1 : -1)
  }
  const image = <img key={current.url} src={current.url} draggable={false}
    alt={current.caption || fullName(person)} onError={() => setFailed(current.url)}/>
  return <>
    <div className="slide" onTouchStart={e => {
      touch.current = e.touches.length === 1 ? { x:e.touches[0].clientX, y:e.touches[0].clientY } : null
    }} onTouchEnd={swipe} onTouchCancel={() => { touch.current = null }}>
      {failed === current.url ? <p>Фото не загрузилось</p> : enlarge ?
        <button className="enlarge" aria-label="Увеличить фото" onClick={() => enlarge(index)}>
          {image}<Maximize2 size={17}/>
        </button> : image}
      {photos.length > 1 && <>
        <button className="icon prev" aria-label="Предыдущее фото" onClick={() => step(-1)}><ChevronLeft/></button>
        <button className="icon next" aria-label="Следующее фото" onClick={() => step(1)}><ChevronRight/></button>
      </>}
    </div>
    <div className="caption" aria-live="polite">
      <span>{current.caption || fullName(person)}</span><small>{index+1} / {photos.length}</small>
    </div>
  </>
}

function arrows(e: KeyboardEvent, { index, select, profile }: Props) {
  const n = profile.photos.length
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  e.stopPropagation()
  select((index + (e.key === 'ArrowLeft' ? -1 : 1) + n) % n)
}

export function Album(props: Props & { enlarge: Enlarge }) {
  const { profile, index, select } = props
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [index])
  return <div className="album" onKeyDown={e => arrows(e,props)}>
    <Slide {...props}/>
    {profile.photos.length > 1 && <div className="strip">
      {profile.photos.map((item, i) => <button key={item.thumbnail} onClick={() => select(i)}
        ref={i === index ? active : null} aria-pressed={i === index} aria-label={'Фото ' + (i+1)}>
        <img loading="lazy" src={item.thumbnail} alt=""/>
      </button>)}
    </div>}
  </div>
}

export function Lightbox({ close, ...props }: Props & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="lightbox" aria-label="Просмотр фотографий"
    onKeyDown={e => arrows(e, props)} onCancel={e => { e.preventDefault(); e.stopPropagation(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <button className="icon dismiss" aria-label="Закрыть фото" onClick={close}><X/></button>
    <Slide {...props}/>
  </dialog>
}
