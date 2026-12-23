import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { baseDir, readTree, mediaPath } from '../server/data.ts'
import { generatedId } from '../server/manifest.ts'
import { library } from '../server/library.ts'
import { schemas } from '../server/schema.ts'
import { thousandDemo } from '../server/thousand.ts'

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(),'pedigree-'))
  t.after(() => rm(dir,{recursive:true,force:true,maxRetries:3}))
  for (const folder of ['first','second']) {
    await mkdir(join(dir,folder,'stories'),{recursive:true})
    await mkdir(join(dir,folder,'photos'))
  }
  const save = (path:string, value:unknown) => writeFile(join(dir,path),JSON.stringify(value))
  const tree = () => readTree({dir,demo:false})
  await save('tree.json',{families:['second/family.json','first/family.json'],rootId:'belov-anna-belova'})
  await save('first/family.json',{id:'belov',father:'oleg.json',children:[{firstName:'Анна',lastName:'Белова'}]})
  await save('first/oleg.json',{firstName:'Олег',lastName:'Белов',descriptionFile:'story.md',avatar:'avatar.jpg'})
  await save('second/family.json',{id:'older',father:{firstName:'Лев',descriptionFile:'story.md'},children:['belov-oleg-belov']})
  return {dir,save,tree}
}

test('Семьи читаются по списку в tree.json. Ссылки работают в любом порядке, файлы лежат в папке владельца',async t=>{
  const {dir,save,tree} = await fixture(t)
  await save('ignored.json',{broken:true})
  await writeFile(join(dir,'first/stories/story.md'),'Олег')
  await writeFile(join(dir,'second/stories/story.md'),'Лев')
  await writeFile(join(dir,'second/photos/avatar.jpg'),'unrelated')
  const archive = await tree()
  assert.equal(archive.rootId,'belov-anna-belova')
  assert.equal(Object.keys(archive.people).length,3)
  assert.equal(archive.people[archive.rootId].father,'belov-oleg-belov')
  assert.equal(archive.people['belov-oleg-belov'].father,'older-lev')
  const lib = library(archive,dir)
  assert.equal((await lib.profile('belov-oleg-belov'))?.story,'Олег')
  assert.equal((await lib.profile('older-lev'))?.story,'Лев')
  await assert.rejects(mediaPath(dir,'photos','avatar.jpg',lib.folder('belov-oleg-belov')))
})

test('У семьи уникальный ID. Повтор пути и исчезнувшие ссылки считаются ошибкой',async t=>{
  const {tree,save} = await fixture(t)
  await save('second/family.json',{id:'belov',children:['belov-oleg-belov']})
  await assert.rejects(tree(),/ID семьи belov/)
  await save('second/family.json',{id:'older',children:['missing']})
  await assert.rejects(tree(),/нет анкеты для missing/)
  await save('tree.json',{families:['first/family.json','first/family.json']})
  await assert.rejects(tree(),/дважды/)
  await save('tree.json',{families:['../first/family.json']})
  await assert.rejects(tree(),/tree.json/)
  await save('tree.json',{families:['first/family.json']})
  await save('first/family.json',{id:'abc',father:'../oleg.json'})
  await assert.rejects(tree(),/family.json/)
})

test('Одинаковые имена требуют суффикса. Переименование файла не меняет ID',async t=>{
  const {tree,save} = await fixture(t)
  const anna={firstName:'Анна',lastName:'Белова'}
  await save('first/family.json',{id:'belov',father:'other.json',children:[anna,anna]})
  await save('first/other.json',{firstName:'Олег',lastName:'Белов'})
  await assert.rejects(tree(),/suffix/)
  await save('first/family.json',{id:'belov',father:'other.json',children:[anna,{...anna,suffix:'1990'}]})
  const archive=await tree()
  assert.deepEqual(archive.people['belov-oleg-belov'].children,['belov-anna-belova','belov-anna-belova-1990'])
  assert.equal(generatedId('a',{firstName:'Анна-Мария',lastName:'Соловьёва'}),'a-anna-mariya-solovyova')
})

test('Схемы JSON для всех точек входа совпадают с кодом',async()=>{
  for (const [file,schema] of Object.entries(schemas()))
    assert.deepEqual(JSON.parse(await readFile(join(baseDir,file),'utf8')),schema)
})

test('Большой пример содержит 500 папок и 1000 связанных анкет в 10 поколениях',async t=>{
  const dir = await mkdtemp(join(tmpdir(),'big-family-'))
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:3}))
  const storage=await thousandDemo(join(dir,'sample'))
  const tree=await readTree(storage)
  const lib=library(tree,storage.dir)
  assert.equal(new Set(Object.values(tree.people).map(p=>p.folder)).size,500)
  assert.equal(Object.keys(tree.people).length,1000)
  assert.equal(Object.keys(lib.branch(tree.rootId,3).people).length,7)
  const full=lib.branch(tree.rootId,10)
  assert.equal(full.depth,10)
  assert.equal(Object.keys(full.people).length,1000)
  assert.equal(full.people['belov-oleg-belov'].father,'family-002-lev-belov')
})
