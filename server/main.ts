import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { baseDir, source } from './data.ts'
import { handler } from './http.ts'

const dev = process.argv.includes('--dev')
const host = dev ? '127.0.0.1' : (process.env.HOST || '127.0.0.1')
const port = Number(process.env.PORT || (dev ? 5173 : 3000))
if (!dev && !existsSync(join(baseDir, 'dist', 'index.html'))) {
  console.error('Сначала собери приложение командой npm run build')
  process.exit(1)
}

const storage = source()
const server = createServer()
const vite = dev ? await (await import('vite')).createServer({
  server: { middlewareMode: true, ws: { server } },
}) : undefined

server.on('request', handler(storage, vite?.middlewares))
server.listen(port, host, () => {
  console.log('Семейное древо · http://' + host + ':' + port)
  console.log(storage.demo ? 'Демонстрационные данные' : 'Семейные данные из ' + storage.dir)
})
