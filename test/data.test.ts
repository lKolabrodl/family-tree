import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { baseDir, exampleDir, mergeFamilies, readTree } from '../server/data.ts'
import { jsonSchema } from '../server/schema.ts'
import { generations, layout } from '../client/layout.ts'
import { library } from '../server/library.ts'

const a = { id: 'a', firstName: 'Ира' }
const b = { id: 'b', firstName: 'Борис' }
const c = { id: 'c', firstName: 'Вера' }
const merge = (...items: unknown[]) => mergeFamilies(items.map((value,i)=>({file: i+'.json', value})))

test('Порядок файлов не влияет на ссылки. Отчество, фото и обе даты необязательны', () => {
  const f1 = { mother: a, children: ['c'], rootId: 'c' }
  const f2 = { father: b, children: ['a', c] }
  const tree = merge(f1,f2)
  assert.deepEqual(tree.people.c, { ...c, father: 'b', mother: 'a', children: [], partners: [] })
  assert.equal(tree.rootId, 'c')
  assert.deepEqual(tree, merge(f2,f1))
})

test('Половина семьи может быть пока неизвестна', () => {
  const tree = merge({ children: [a] })
  assert.equal(tree.rootId, 'a')
  assert.equal(generations(tree, 'a'), 1)
  assert.equal(layout(tree,'a',1,true).nodes.length, 1)
})

test('Родитель может встретиться в нескольких семьях', () => {
  const tree = merge({ father: b, mother: a, children: [c] },
    { father: 'b', mother: {id:'d',firstName:'Ева'}, children: [{id:'e',firstName:'Лев'}] })
  assert.deepEqual(tree.people.b.children, ['c','e'])
  assert.deepEqual(tree.people.b.partners, ['a','d'])
  assert.equal(tree.people.c.mother, 'a')
})

test('Один предок по двум ветвям занимает два места, анкета остаётся одна', () => {
  const tree = merge({ father: b, mother: a, children: [c] },
    { father: { id: 'z', firstName: 'Иван' }, children: ['a','b'] })
  const nodes = layout(tree, 'c', 3, false).nodes
  const repeated = nodes.filter(node => node.person.id === 'z')
  assert.equal(repeated.length, 2)
  assert.notEqual(repeated[0].key, repeated[1].key)
  assert.notEqual(repeated[0].x, repeated[1].x)
  assert.equal(repeated[0].person, repeated[1].person)
})

test('Проверка на дубликаты в одном и разных файлах', () => {
  assert.throws(() => merge({father:b, children:['b']}), /дважды/)
  assert.throws(() => merge({father:b}, {children:[b]}), /уже есть/)
  assert.throws(() => merge({father:b, children:[a]}, {father:c, children:['a']}), /другой родитель/)
})

test('Отсутствующие анкеты, конфликт rootId, циклы и пустые файлы', () => {
  assert.throws(() => merge({mother:'gone',children:[a]}), /нет анкеты/)
  assert.throws(() => merge({mother:a,rootId:'no'}), /rootId/)
  assert.throws(() => merge({mother:a,rootId:'a'}, {father:b, rootId:'b'}), /rootId/)
  assert.throws(() => merge({mother:a,children:[b]}, {father:'b',children:['a']}), /Цикл/)
  assert.throws(() => merge({}), /не указаны/)
  assert.throws(() => merge(), /Нет семей/)
})

test('Неверные имена полей и годы с указанием файла', () => {
  for (const extra of [{surname:'X'}, {birthYear:'1980'}, {firstName:'  '},
    {birthYear:2010, deathYear:2001}, {birthYear:-100}, {id:'../a'}]) {
    assert.throws(() => merge({father:{...b,...extra}}), /0.json/)
  }
})

test('Портреты берутся только из локальной папки photos', () => {
  for (const photo of ['https://example.org/a.jpg','../a.jpg','a.svg','C:\\a.jpg','a.png.exe']) {
    assert.throws(() => merge({mother:{...a,photo}}))
  }
  assert.equal(merge({ mother:{...a,photo:'Ирина 1987.JPG'} }).people.a.photo, 'Ирина 1987.JPG')
})

test('JSON Schema редактора соответствует текущему формату', async () => {
  const saved = JSON.parse(await readFile(join(baseDir, 'family.schema.json'),'utf8'))
  assert.deepEqual(saved, jsonSchema())
})

test('Файлы историй и дополнительных фотографий ограничены локальными именами', async () => {
  for (const descriptionFile of ['../memo.md', 'a/b.md', 'text.txt', 'https://example.org/a.md']) {
    assert.throws(() => merge({ mother: { ...a, descriptionFile } }))
  }
  for (const photo of ['../photo.jpg', {file:'../x.jpg'}, 'a.svg', {file:'a.png',caption:''}]) {
    assert.throws(() => merge({ mother: { ...a, photos:[photo] } }))
  }
  const lib = library(merge({mother:{...a,photos:['первое.jpg','семья.webp']}}), '')
  assert.equal(lib.photo('a'),undefined)
  assert.equal((await lib.profile('a'))?.person.avatar,undefined)
  assert.equal(lib.photo('a',0),'первое.jpg')
  assert.equal((await lib.profile('a'))?.photos[1].thumbnail,'/api/photos/a/1')
})

test('Для 10 000 человек видны до 10 поколений и до 30 результатов на странице поиска', () => {
  const person = (i: number) => ({id:'p'+i, firstName:'Пётр', lastName:'Тестов'+i})
  const families = Array.from({length:5000}, (_, index) => {
    const n = index + 1
    return { father:person(2*n), mother:n < 5000 ? person(2*n+1) : undefined,
      children:[n === 1 ? person(1) : 'p'+n] }
  })
  const tree = merge(...families)
  assert.equal(Object.keys(tree.people).length,10000)
  const lib = library(tree,'')
  const first = lib.branch('p1',3)
  assert.equal(Object.keys(first.people).length,7)
  assert.equal(first.maxDepth,10)
  assert.equal(Object.keys(lib.branch('p1',6).people).length,63)
  assert.equal(Object.keys(lib.branch('p1',999).people).length,1023)
  assert.equal(lib.branch('p10000',6).depth,1)
  assert.equal(lib.search('петр Тестов10000',0).items[0].id,'p10000')
  assert.equal(lib.search('',0).items.length,30)
  assert.equal(lib.search('',0).more,true)
  assert.equal(lib.search('',9999).more,false)
  assert.equal(lib.search('',9999).items.length,1)
})

test('В демонстрационном дереве 20 человек и четыре поколения прямых предков вместе с Анной', async () => {
  const tree = await readTree({dir:exampleDir,demo:true})
  assert.equal(Object.keys(tree.people).length, 20)
  assert.equal(generations(tree,tree.rootId),4)
  assert.equal(tree.rootId,'belov-anna-belova')
  assert.equal(layout(tree,tree.rootId,3,false).nodes.length,7)
  assert.equal(layout(tree,tree.rootId,4,false).nodes.length,15)
  assert.equal(tree.people[tree.rootId].mother,'belov-irina-orlova')
  assert.equal(tree.people['belov-irina-orlova'].father,'orlov-sokolova-ivan-orlov')
  assert.deepEqual(tree.people['orlov-sokolova-ivan-orlov'].children, ['belov-irina-orlova','orlov-sokolova-pavel-orlov'])
})
