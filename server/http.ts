import type { IncomingMessage, ServerResponse, RequestListener } from 'node:http'
import { extname, join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { baseDir, photoPath, readTree, type source } from './data.ts'

const mime: Record<string, string> = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif',
}

function error(res: ServerResponse, code: number, message: string) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify({ message }))
}

async function sendFile(res: ServerResponse, file: string) {
  const type = mime[extname(file).toLowerCase()]
  if (!type) return error(res, 404, 'Файл не найден')
  const content = await readFile(file)
  res.writeHead(200, { 'Content-Type': type })
  res.end(content)
}

type DevHandler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void
export function handler(storage: ReturnType<typeof source>, dev?: DevHandler): RequestListener {
  // Refresh on each page load. Opening a row of portraits doesn't reread the archive.
  let photos: Map<string, string> | undefined
  async function snapshot() {
    const tree = await readTree(storage)
    const next = new Map<string, string>()
    for (const p of Object.values(tree.people)) {
      if (!p.photo) continue
      next.set(p.id, p.photo)
      p.photo = '/api/photos/' + p.id
    }
    photos = next
    return tree
  }
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    if (!dev) res.setHeader('Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
    if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Только чтение')
    const path = (req.url || '/').split('?')[0]
    try {
      if (path === '/api/tree') {
        const tree = await snapshot()
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
        return res.end(JSON.stringify(tree))
      }
      const photo = /^\/api\/photos\/([a-z0-9][a-z0-9_-]{0,63})$/.exec(path)
      if (photo) {
        if (!photos) await snapshot()
        const filename = photos?.get(photo[1])
        if (!filename) return error(res, 404, 'Нет фото')
        return await sendFile(res, await photoPath(storage.dir, filename))
      }
      if (path.startsWith('/api/')) return error(res, 404, 'Нет такого метода')
      if (dev) return dev(req, res, () => error(res, 404, 'Не найдено'))
      if (path === '/' || path === '/index.html') return await sendFile(res, join(baseDir, 'dist', 'index.html'))
      if (/^\/assets\/[\w.-]+\.(js|css|woff2|svg|png|webp)$/.test(path))
        return await sendFile(res, join(baseDir, 'dist', path))
      return error(res, 404, 'Не найдено')
    } catch (e) {
      if (res.headersSent) return res.destroy()
      if (path === '/api/tree') {
        photos = undefined
        console.error('Ошибка чтения семей:', (e as Error).message)
        error(res, 500, 'Не удалось прочитать семейные файлы. Запусти npm run check:data на сервере.')
      } else error(res, 404, 'Файл не найден')
    }
  }
}
