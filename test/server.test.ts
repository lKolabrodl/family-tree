import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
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
  const bytes = await readFile(join(exampleDir,'belov','photos','anna.webp'))
  await writeFile(join(dir,'photos','test.webp'),bytes)
  await put('Анна')
  const tree = await get('/api/tree')
  assert.match(tree.headers.get('cache-control')||'', /no-store/)
  const obj = await tree.json()
  assert.equal(obj.demo, false)
  assert.equal(obj.people.me.firstName, 'Анна')
  assert.equal(obj.people.me.avatar, '/api/avatars/me')
  assert.deepEqual((await (await get('/api/people/me')).json()).photos, [])
  const photo = await get(obj.people.me.avatar)
  assert.equal(photo.headers.get('content-type'), 'image/webp')
  const thumb = await sharp(Buffer.from(await photo.arrayBuffer())).metadata()
  assert.equal(thumb.width, 288)
  assert.equal(thumb.height, 288)
  assert.equal(thumb.exif, undefined)
  const big = await get(obj.people.me.avatar + '?size=large')
  assert.equal((await sharp(Buffer.from(await big.arrayBuffer())).metadata()).width, 512)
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

test('История и альбом доступны в карточке. Аватар отделён от фотографий', async t => {
  const { dir, get } = await fixture(t)
  await mkdir(join(dir, 'stories'))
  await mkdir(join(dir, 'photos'))
  const story = join(dir, 'stories', 'Про Анну.md')
  const photo = await readFile(join(exampleDir, 'belov', 'photos', 'anna.webp'))
  await writeFile(join(dir, 'photos', 'Анна.webp'), photo)
  await writeFile(join(dir, 'home.json'), JSON.stringify({children: [{
    id: 'a', firstName: 'Анна', description: 'Вступление', descriptionFile: 'Про Анну.md',
    avatar: 'portrait.webp', photos: [{file:'Анна.webp', caption:'На даче'}, 'other.jpg'],
  }]}))
  const branch = await (await get('/api/tree')).text()
  assert.doesNotMatch(branch, /Вступление|На даче|Про Анну|other.jpg/)
  assert.equal((await (await get('/api/people/a')).json()).storyMissing, true)
  await writeFile(story, '# Лето\n\n![Анна](Анна.webp)')
  const result = await (await get('/api/people/a')).json()
  assert.equal(result.story, 'Вступление\n\n# Лето\n\n![Анна](Анна.webp)')
  assert.equal(result.photos.length, 2)
  assert.equal(result.photos[0].caption, 'На даче')
  assert.equal(result.person.avatar, '/api/avatars/a')
  assert.equal(result.photos[0].thumbnail, '/api/photos/a/0')
  assert.equal(result.photos[1].file, 'other.jpg')
  assert.equal((await get(result.photos[0].url)).status, 200)
  assert.equal((await get('/api/avatars/a')).status, 404)
  assert.equal((await get('/api/photos/a/2')).status, 404)
  assert.equal((await get('/api/people/missing')).status, 404)
  assert.equal((await get('/stories/Про%20Анну.md')).status, 404)
  await writeFile(story, 'Новая версия')
  assert.match((await (await get('/api/people/a')).json()).story, /Новая версия/)
})

test('Поиск и переходы по ветвям используют снимок данных до обновления страницы', async t => {
  const {dir,get} = await fixture(t)
  const update = (firstName: string) => writeFile(join(dir, 'one.json'),
    JSON.stringify({mother:{id:'m',firstName}, children:[{id:'a',firstName:'Анна'}]}))
  await update('Вера')
  await get('/api/tree?reload=1')
  await update('Нина')
  const branch = await (await get('/api/tree?root=m')).json()
  assert.equal(branch.people.m.firstName, 'Вера')
  assert.equal((await (await get('/api/search?q=Вера')).json()).items.length, 1)
  assert.equal((await get('/api/search?offset=-1')).status, 400)
  assert.equal((await get('/api/tree?depth=NaN')).status, 400)
  assert.equal((await (await get('/api/tree?reload=1&root=m')).json()).people.m.firstName, 'Нина')
})
