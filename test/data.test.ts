import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { baseDir, exampleDir, mergeFamilies, readTree } from '../server/data.ts'
import { jsonSchema } from '../server/schema.ts'
import { generations, layout } from '../client/layout.ts'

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

test('В демонстрационном дереве 20 человек и четыре поколения прямых предков вместе с Анной', async () => {
  const tree = await readTree({dir:exampleDir,demo:true})
  assert.equal(Object.keys(tree.people).length, 20)
  assert.equal(generations(tree,tree.rootId),4)
  assert.equal(layout(tree,'anna',3,false).nodes.length,7)
  assert.equal(layout(tree,'anna',4,false).nodes.length,15)
  assert.equal(tree.people.anna.mother,'irina')
  assert.equal(tree.people.irina.father,'ivan')
  assert.deepEqual(tree.people.ivan.children, ['irina','pavel'])
})
