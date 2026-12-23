import type { IncomingMessage, ServerResponse, RequestListener } from 'node:http'
import { extname, join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { baseDir, type source } from './data.ts'
import { openLibrary } from './library.ts'
import { imageStore } from './images.ts'

const mime: Record<string, string> = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif',
}

function json(res: ServerResponse, content: unknown, code = 200) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(content))
}

function error(res: ServerResponse, code: number, message: string) {
  json(res, { message }, code)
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
  const load = openLibrary(storage)
  const image = imageStore(storage.dir)
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Frame-Options', 'DENY')
    if (!dev) res.setHeader('Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
    if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Только чтение')
    const [path, query] = (req.url || '/').split('?', 2)
    const params = new URLSearchParams(query)
    try {
      if (path === '/api/tree') {
        const depth = Number(params.get('depth') || 3)
        if (!Number.isInteger(depth) || depth < 1) return error(res, 400, 'Проверь число поколений')
        const lib = await load(!query || params.has('reload'))
        return json(res, lib.branch(params.get('root') || '', depth))
      }
      if (path === '/api/search') {
        const q = params.get('q') || ''
        const offset = Number(params.get('offset') || 0)
        if (q.length > 400 || !Number.isSafeInteger(offset) || offset < 0)
          return error(res, 400, 'Проверь параметры поиска')
        return json(res, (await load()).search(q, offset))
      }
      const person = /^\/api\/people\/([a-z0-9][a-z0-9_-]{0,383})$/.exec(path)
      if (person) {
        const data = await (await load()).profile(person[1])
        return data ? json(res, data) : error(res, 404, 'Нет анкеты')
      }
      const avatar = /^\/api\/avatars\/([a-z0-9][a-z0-9_-]{0,383})$/.exec(path)
      const photo = /^\/api\/photos\/([a-z0-9][a-z0-9_-]{0,383})\/(\d{1,8})$/.exec(path)
      if (avatar || photo) {
        const lib = await load()
        const filename = avatar ? lib.photo(avatar[1]) : lib.photo(photo![1], Number(photo![2]))
        if (!filename) return error(res, 404, 'Нет фото')
        const data = await image(filename, params.get('size') === 'large', lib.folder((avatar ?? photo)![1]))
        res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': data.length })
        return res.end(data)
      }
      if (path.startsWith('/api/')) return error(res, 404, 'Нет такого метода')
      if (dev) return dev(req, res, () => error(res, 404, 'Не найдено'))
      if (path === '/' || path === '/index.html') return await sendFile(res, join(baseDir, 'dist', 'index.html'))
      if (/^\/assets\/[\w.-]+\.(js|css|woff2|svg|png|webp)$/.test(path))
        return await sendFile(res, join(baseDir, 'dist', path))
      return error(res, 404, 'Не найдено')
    } catch (e) {
      if (res.headersSent) return res.destroy()
      if (path === '/api/tree' || path === '/api/search' || path.startsWith('/api/people/')) {
        console.error('Ошибка чтения семей:', (e as Error).message)
        error(res, 500, 'Не удалось прочитать семейные файлы. Запусти npm run check:data на сервере.')
      } else error(res, 404, 'Файл не найден')
    }
  }
}
