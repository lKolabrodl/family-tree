import Markdown from 'react-markdown'
import type { Profile } from '../shared/tree'

export default function Story({ profile }: { profile: Profile }) {
  const photos = new Map(profile.photos.map(item => [item.file, item]))
  return <article className="story">
    <Markdown skipHtml components={{
      img: ({ src, alt }) => {
        let file = String(src || '')
        try { file = decodeURIComponent(file) } catch { return null }
        const item = photos.get(file)
        if (!item) return alt ? <em>{alt}</em> : null
        return <img loading="lazy" src={item.url} alt={alt || item.caption || ''}/>
      },
      a: ({ href, children }) => /^https?:\/\//i.test(href || '')
        ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
        : <>{children}</>,
    }}>{profile.story}</Markdown>
    {profile.storyMissing && <p role="alert">Не удалось прочитать файл с историей. Проверь папку stories.</p>}
  </article>
}
