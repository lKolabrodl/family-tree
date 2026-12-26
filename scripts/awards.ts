import {readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {mediaPath, pictures} from './data.ts';
import type {AwardEntry} from './schema.ts';
import type {imageBuilder} from './images.ts';
import type {Award} from '../src/tree.ts';

// Общее назначение награды не подменяет личную запись из наградного листа.
const wartime = 'Вручали за храбрость, стойкость и мужество в годы войны';
const catalogue: [RegExp, string, string?][] = [
  [/^орден святого станислава (?:iii|3(?:-й)?) степени$/, 'stanislav-3'],
  [/^орден святого владимира (?:iv|4(?:-й)?) степени с мечами и бантом$/, 'vladimir-4-swords-bow'],
  [/^орден святого георгия (?:iv|4(?:-й)?) степени$/, 'george-4'],
  [/^орден святой анны (?:iv|4(?:-й)?) степени с надписью за храбрость$/, 'anna-4'],
  [/^георгиевское оружие$/, 'george-weapon'],
  [/^орден святой анны (?:iii|3(?:-й)?) степени с мечами и бантом$/, 'anna-3-swords-bow'],
  [/^орден святого станислава (?:ii|2(?:-й)?) степени с мечами$/, 'stanislav-2-swords'],
  [/^орден отечественной войны (?:i|1) степени$/, 'war-1', wartime],
  [/^орден отечественной войны (?:ii|2) степени$/, 'war-2', wartime],
  [/^орден красной звезды$/, 'red-star', 'Вручали за заслуги в обороне СССР и обеспечении его безопасности'],
  [/^медаль ушакова$/, 'ushakov', 'Вручали за мужество и отвагу при защите страны на море'],
  [/^ветеран труда$/, 'veteran', 'Вручали за многолетний добросовестный труд'],
  [/^за отвагу$/, 'courage'],
  [/^за боевые заслуги$/, 'merit'],
  [/^за оборону ленинграда$/, 'leningrad'],
  [/^за оборону советского заполярья$/, 'arctic'],
  [/^за победу над германией(?: в великой отечественной войне.*)?$/, 'germany'],
  [/^за победу над японией$/, 'japan'],
  [/^за доблестный труд в великой отечественной войне(?: 1941.*)?$/, 'labour'],
  [/^за доблестный труд.*ленина$/, 'lenin', 'Вручали за доблестный труд к 100-летию со дня рождения В. И. Ленина'],
];

function identify(award: Award): Award {
  const title = award.name.replace(/[«»"“”]/g, '').replace(/\s+/g, ' ').replace(/^(?:юбилейная )?медаль (?=за |ветеран )/i, '');
  const name = title.toLowerCase();
  const entry = catalogue.find(([pattern]) => pattern.test(name));
  if (!entry) return award;
  const [, file, hint] = entry;
  return {...award, icon: '/assets/awards/' + file + '.svg', hint: award.reason ? undefined : hint ?? title};
}

// Берём только обычный список сразу под заголовком. Оставляем фотографии,
// ссылки на документы и остальной текст в исходной истории.
export function storyAwards(story: string): AwardEntry[] {
  const lines = story.split(/\r?\n/);
  const heading = lines.findIndex(line => /^#{1,6}\s+Награды\s*$/iu.test(line));
  if (heading < 0) return [];
  const awards: AwardEntry[] = [];
  for (const line of lines.slice(heading + 1)) {
    if (!line.trim()) continue;
    const item = /^[-*+]\s+(.+)$/.exec(line.trim());
    if (!item || item[1].startsWith('[')) break;
    const [, name, date] = /^(.+?)(?:\s+·\s+(\d{1,2}\.\d{1,2}\.\d{4}|\d{4}))?$/.exec(item[1])!;
    awards.push({name, date});
  }
  return awards;
}

export async function prepareAwards(dir: string, folder: string | undefined, awards: AwardEntry[], image: ReturnType<typeof imageBuilder>): Promise<Award[]> {
  const result: Award[] = [];
  for (const {document, ...entry} of awards) {
    const award: Award = entry;
    if (document) {
      award.documents = [];
      for (const page of pictures(document)) {
        const path = await mediaPath(dir, 'photos', page.file, folder);
        award.documents.push({...page, ...await image(path, 'document')});
      }
    }
    if (!award.icon) {
      result.push(identify(award));
      continue;
    }
    const path = await mediaPath(dir, 'awards', award.icon);
    const bytes = await readFile(path);
    const metadata = await sharp(bytes).metadata();
    if (metadata.format !== 'svg') throw new Error(award.icon + ': нужен рисунок SVG');
    // Отображаем через img. Разметка из архива не вставляется в DOM.
    result.push({...award, icon: 'data:image/svg+xml;base64,' + bytes.toString('base64')});
  }
  return result;
}
