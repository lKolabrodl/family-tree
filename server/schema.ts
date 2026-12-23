import { z } from 'zod'

z.config(z.locales.ru())

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, 'Начни id с буквы a–z или цифры. Дальше можно использовать и знаки - или _. Длина до 64 символов.')
const name = z.string().trim().min(1).max(120)
const year = z.int().min(1).max(9999)
const photo = z.string().max(200).regex(/^[\p{L}\p{N}_ -]+\.(?:[jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP]|[aA][vV][iI][fF])$/u,
  'Укажи имя файла из photos с расширением jpg, jpeg, png, webp или avif')
const picture = z.union([photo, z.strictObject({
  file: photo,
  caption: z.string().trim().min(1).max(500).optional(),
})])
const person = z.strictObject({
  id: id.describe('Уникальный id человека. В других семьях укажи только эту строку.'),
  firstName: name.describe('Имя'),
  lastName: name.optional().describe('Фамилия'),
  patronymic: name.optional().describe('Отчество'),
  birthYear: year.optional().describe('Год рождения'),
  deathYear: year.optional().describe('Год смерти'),
  description: z.string().trim().min(1).optional().describe('Описание. Можно использовать Markdown.'),
  descriptionFile: z.string().max(200).regex(/^[\p{L}\p{N}_ -]+\.[mM][dD]$/u, 'Укажи имя файла .md из stories')
    .optional().describe('Файл в папке stories, например anna.md'),
  photo: photo.optional().describe('Портрет на дереве. Имя файла из photos, например anna.jpg'),
  photos: z.array(picture).optional().describe('Фотографии из photos. Укажи имена файлов или объекты с file и caption.'),
})
const member = z.union([id, person])
export const familySchema = z.strictObject({
  $schema: z.string().optional(),
  rootId: id.optional().describe('Кого показать при открытии. Укажи в одном файле на всё дерево.'),
  father: member.optional().describe('Отец. Укажи анкету или id.'),
  mother: member.optional().describe('Мать. Укажи анкету или id.'),
  children: z.array(member).optional().describe('Дети. В одном списке можно сочетать анкеты и ссылки по id.'),
})
export type Family = z.infer<typeof familySchema>
export type Member = z.infer<typeof member>
export type Entry = z.infer<typeof person>
export const jsonSchema = () => z.toJSONSchema(familySchema, { target: 'draft-7' })
