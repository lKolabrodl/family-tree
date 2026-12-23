import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { handler } from '../server/http.ts'
import { exampleDir } from '../server/data.ts'

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(),'family-tree-'))
  const server = createServer(handler({dir,demo:false}))
  server.listen(0, '127.0.0.1')
  await once(server,'listening')
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  t.after(async () => {
    server.close()
    await rm(dir, { recursive:true, force:true })
  })
  const base = 'http://127.0.0.1:' + addr.port
  return { dir, get: (path: string, method='GET') => fetch(base+path,{method}) }
}

test('После правки JSON дерево меняется без пересборки. Исходные файлы и запись недоступны', async t => {
  const {dir,get} = await fixture(t)
  const put = (firstName: string) => writeFile(join(dir,'home.json'),
    JSON.stringify({ children: [{id:'me',firstName,photo:'test.webp'}] }))
  await mkdir(join(dir,'photos'))
  const bytes = await readFile(join(exampleDir,'photos','anna.webp'))
  await writeFile(join(dir,'photos','test.webp'),bytes)
  await put('Анна')
  const tree = await get('/api/tree')
  assert.match(tree.headers.get('cache-control')||'', /no-store/)
  const obj = await tree.json()
  assert.equal(obj.demo, false)
  assert.equal(obj.people.me.firstName, 'Анна')
  assert.equal(obj.people.me.photo, '/api/photos/me')
  const photo = await get(obj.people.me.photo)
  assert.equal(photo.headers.get('content-type'), 'image/webp')
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), bytes)
  await put('Нина')
  assert.equal((await (await get('/api/tree')).json()).people.me.firstName, 'Нина')
  for (const path of ['/data/home.json','/home.json','/photos/test.webp','/api/photos/unknown','/.env','/package.json']) {
    assert.equal((await get(path)).status, 404)
  }
  assert.equal((await get('/api/tree','POST')).status, 405)
})

test('При ошибке в личном файле нет подмены примером и раскрытия текста в HTTP', async t => {
  const {dir,get} = await fixture(t)
  await writeFile(join(dir,'private.json'), '{"mother":"missing"}')
  const res = await get('/api/tree')
  assert.equal(res.status, 500)
  const body = await res.text()
  assert.doesNotMatch(body,/private\.json|missing|anna/)
  assert.match(body,/check:data/)
})
