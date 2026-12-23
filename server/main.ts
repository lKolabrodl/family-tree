import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { baseDir, source } from './data.ts'
import { handler } from './http.ts'

const dev = process.argv.includes('--dev')
const largeDemo = process.argv.includes('--thousand')
const host = dev || largeDemo ? '127.0.0.1' : (process.env.HOST || '127.0.0.1')
const port = Number(process.env.PORT || (largeDemo ? 49318 : dev ? 5173 : 3000))
if (!dev && !existsSync(join(baseDir, 'dist', 'index.html'))) {
  console.error('Сначала собери приложение командой npm run build')
  process.exit(1)
}

const storage = largeDemo ? await (await import('./thousand.ts')).thousandDemo() : source()
const server = createServer()
const vite = dev ? await (await import('vite')).createServer({
  server: { middlewareMode: true, ws: { server } },
}) : undefined

server.on('request', handler(storage, vite?.middlewares))
server.listen(port, host, () => {
  console.log('Семейное древо · http://' + host + ':' + port + (largeDemo ? '/?depth=10' : ''))
  console.log(storage.demo ? 'Демонстрационные данные' : 'Семейные данные из ' + storage.dir)
})
