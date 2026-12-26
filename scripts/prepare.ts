import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {album, mediaPath, readTree, type source} from './data.ts';
import {digest, imageBuilder} from './images.ts';
import {prepareAwards, storyAwards} from './awards.ts';
import type {Award, Person, Picture, Tree} from '../src/tree.ts';
import {surnameNumbers} from '../src/surnames.ts';

// Build beside the current output. A failed import must leave the previous site usable.
export async function publish(target: string, build: (next: string) => Promise<void>) {
  const parent = dirname(target);
  await mkdir(parent, {recursive: true});
  const temp = await mkdtemp(join(parent, '.family-build-'));
  const next = join(temp, 'next'),
    previous = join(temp, 'previous');
  await mkdir(next);
  try {
    await build(next);
  } catch (error) {
    await rm(temp, {recursive: true, force: true});
    throw error;
  }
  let moved = false;
  try {
    await rename(target, previous);
    moved = true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') {
      await rm(temp, {recursive: true, force: true, maxRetries: 3});
      throw e;
    }
  }
  try {
    await rename(next, target);
  } catch (e) {
    if (moved) await rename(previous, target);
    await rm(temp, {recursive: true, force: true, maxRetries: 3});
    throw e;
  }
  await rm(temp, {recursive: true, force: true, maxRetries: 3});
}

export async function prepare(storage: ReturnType<typeof source>, output: string, previous: string) {
  const archive = await readTree(storage);
  const numbers = surnameNumbers(archive.people, archive.surnames);
  const tree: Tree = {rootId: archive.rootId, demo: archive.demo, surnames: archive.surnames, contact: archive.contact, people: Object.create(null)};
  await mkdir(join(output, 'media'), {recursive: true});
  await mkdir(join(output, 'profiles'), {recursive: true});
  const image = imageBuilder(join(output, 'media'), join(previous, 'media'));
  const records = Object.values(archive.people);
  // Bound concurrent image decodes and retain source order in the output.
  for (let i = 0; i < records.length; i += 4) {
    const batch = records.slice(i, i + 4);
    const results = await Promise.allSettled(
      batch.map(async p => {
        const {id, firstName, lastName, patronymic, birthYear, deathYear, father, mother} = p;
        const person: Person = {
          id,
          firstName,
          gender: p.gender,
          lastName,
          maidenName: p.maidenName,
          patronymic,
          birthDate: p.birthDate,
          deathDate: p.deathDate,
          birthYear,
          deathYear,
          father,
          mother,
          surnameIndex: numbers.get(id),
        };
        if (p.children.length) person.children = p.children;
        if (p.partners.length) person.partners = p.partners;
        const avatar = p.avatar ?? p.photo;
        const photos: Picture[] = [];
        let story = p.description;
        let awards: Award[] | undefined;
        try {
          if (p.descriptionFile) {
            const path = await mediaPath(storage.dir, 'stories', p.descriptionFile, p.folder);
            const markdown = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
            story = [story, markdown].filter(Boolean).join('\n\n');
          }
          const entries = p.awards ?? storyAwards(story ?? '');
          if (entries.length) awards = await prepareAwards(storage.dir, p.folder, entries, image);
          if (awards?.length) person.awardCount = awards.length;
          for (const item of album(p)) {
            const path = await mediaPath(storage.dir, 'photos', item.file, p.folder);
            const urls = await image(path, 'large');
            if (item.file === avatar) person.avatar = urls.thumbnail;
            photos.push({...item, ...urls});
          }
          if (avatar && !person.avatar) {
            const path = await mediaPath(storage.dir, 'photos', avatar, p.folder);
            person.avatar = (await image(path, 'thumb')).thumbnail;
          }
        } catch (e) {
          throw new Error(id + ': ' + (e as Error).message);
        }
        if (story || photos.length || awards) {
          const json = JSON.stringify({story, photos, awards});
          const file = digest(json) + '.json';
          await writeFile(join(output, 'profiles', file), json);
          person.detail = '/archive/profiles/' + file;
        }
        return person;
      }),
    );
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
      tree.people[result.value.id] = result.value;
    }
  }
  const json = JSON.stringify(tree);
  await writeFile(join(output, 'tree.json'), json);
  console.log(storage.demo ? 'Пример' : 'Семейные файлы', '· анкет', records.length);
}

export const buildArchive = (storage: ReturnType<typeof source>, target: string) =>
  publish(target, next => prepare(storage, next, target));
