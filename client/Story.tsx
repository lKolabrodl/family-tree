import Markdown from 'react-markdown'
import type { Profile } from '../shared/tree'

export default function Story({ profile, enlarge }: { profile: Profile, enlarge: (i: number) => void }) {
  const photos = new Map(profile.photos.map((item, i) => [item.file, i]))
  return <article className="story">
    <Markdown skipHtml components={{
      img: ({ src, alt }) => {
        let file = String(src || '')
        try { file = decodeURIComponent(file) } catch { return null }
        const index = photos.get(file)
        if (index === undefined) return alt ? <em>{alt}</em> : null
        const item = profile.photos[index]
        return <button className="story-photo" aria-label={'Увеличить фото ' + (alt || item.caption || '')}
          onClick={() => enlarge(index)}>
          <img loading="lazy" src={item.url} alt={alt || item.caption || ''}/>
        </button>
      },
      a: ({ href, children }) => /^https?:\/\//i.test(href || '')
        ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
        : <>{children}</>,
    }}>{profile.story}</Markdown>
    {profile.storyMissing && <p role="alert">Не удалось прочитать файл с историей. Проверь папку stories.</p>}
  </article>
}
