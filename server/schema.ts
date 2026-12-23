import { z } from 'zod'

z.config(z.locales.ru())

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/, 'Нужен id из латинских букв a–z, цифр, - или _')
const name = z.string().trim().min(1).max(120)
const year = z.int().min(1).max(9999)
const person = z.strictObject({
  id,
  firstName: name,
  lastName: name.optional(),
  patronymic: name.optional(),
  birthYear: year.optional(),
  deathYear: year.optional(),
  photo: z.string().max(200).regex(/^[\p{L}\p{N}_ -]+\.(?:[jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP]|[aA][vV][iI][fF])$/u,
    'Укажи имя файла из photos с расширением jpg, jpeg, png, webp или avif').optional(),
})
const member = z.union([id, person])
export const familySchema = z.strictObject({
  $schema: z.string().optional(),
  rootId: id.optional().describe('Кого показать при открытии. Укажи в одном файле на всё дерево.'),
  father: member.optional(),
  mother: member.optional(),
  children: z.array(member).optional(),
})
export type Family = z.infer<typeof familySchema>
export type Member = z.infer<typeof member>
export const jsonSchema = () => z.toJSONSchema(familySchema, { target: 'draft-7' })
