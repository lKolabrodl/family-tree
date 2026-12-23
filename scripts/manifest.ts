import {readFile, realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {surnameLookup} from '../src/surnames.ts';
import {directoryPerson, directoryFamily, manifest, type DirectoryPerson, type Family, type Member} from './schema.ts';

const rus = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
const latin = 'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch - y - e yu ya'.split(' ');
function slug(value: string) {
  return [...value.toLowerCase().normalize('NFC')]
    .map(c => {
      const n = rus.indexOf(c);
      if (n >= 0) return c === 'ь' || c === 'ъ' ? '' : latin[n];
      if (/[a-z0-9]/.test(c)) return c;
      if (/\p{L}/u.test(c)) return 'u' + c.codePointAt(0)!.toString(16);
      return '-';
    })
    .join('')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function generatedId(family: string, p: DirectoryPerson) {
  const name = slug(p.firstName);
  const last = p.lastName && slug(p.lastName);
  if (!name || (p.lastName && !last)) throw new Error('В имени и фамилии для ID нужны буквы или цифры');
  return [family, name, last, p.suffix].filter(Boolean).join('-');
}

export type Input = {file: string; value: unknown; folder?: string};

export async function readJson(dir: string, file: string): Promise<unknown> {
  const path = join(dir, file);
  let content: string;
  try {
    if ((await realpath(path)) !== path) throw new Error();
    content = await readFile(path, 'utf8');
  } catch {
    throw new Error(file + ': не удалось открыть локальный файл');
  }
  try {
    return JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(file + ': проверь синтаксис JSON. ' + (error as Error).message);
  }
}

export async function batches<T, R>(all: T[], read: (item: T) => Promise<R>) {
  const output: R[] = [];
  for (let i = 0; i < all.length; i += 32) {
    output.push(...(await Promise.all(all.slice(i, i + 32).map(read))));
  }
  return output;
}

export async function readManifest(dir: string) {
  const root = manifest.safeParse(await readJson(dir, 'tree.json'));
  if (!root.success) throw new Error('tree.json: ' + root.error.message);
  surnameLookup(root.data.surnames);
  const paths = root.data.families;
  if (new Set(paths).size !== paths.length) throw new Error('tree.json: одна семья указана дважды');
  const sources = await batches(paths, async file => {
    const parsed = directoryFamily.safeParse(await readJson(dir, file));
    if (!parsed.success) throw new Error(file + ': ' + parsed.error.message);
    return {file, data: parsed.data, folder: file.split('/')[0]};
  });
  const families = new Map<string, string>();
  for (const {file, data} of sources) {
    const previous = families.get(data.id);
    if (previous) throw new Error(file + ': ID семьи ' + data.id + ' уже используется в ' + previous);
    families.set(data.id, file);
  }

  const definitions = new Map<string, string>();
  const files: Input[] = await batches(sources, async ({file, folder, data}) => {
    async function member(item: string | DirectoryPerson): Promise<Member> {
      if (typeof item === 'string' && !item.endsWith('.json')) return item;
      const origin = typeof item === 'string' ? folder + '/' + item : file;
      if (typeof item === 'string') {
        const parsed = directoryPerson.safeParse(await readJson(dir, origin));
        if (!parsed.success) throw new Error(origin + ': ' + parsed.error.message);
        item = parsed.data;
      }
      const id = generatedId(data.id, item);
      const previous = definitions.get(id);
      if (previous)
        throw new Error(
          origin +
            ': совпал ID ' +
            id +
            ' с анкетой в ' +
            previous +
            '. Для тёзок укажи разные suffix, для ссылки используй ID.',
        );
      definitions.set(id, origin);
      const {$schema, suffix, ...person} = item;
      return {id, ...person};
    }
    const value: Family = {};
    if (data.father) value.father = await member(data.father);
    if (data.mother) value.mother = await member(data.mother);
    if (data.children) value.children = await batches(data.children, member);
    return {file, folder, value};
  });
  return {files, rootId: root.data.rootId, surnames: root.data.surnames, definitions};
}
