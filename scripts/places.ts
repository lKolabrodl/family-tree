import type {IPlace} from '../src/utils/tree.ts';
import type {IArchive} from './data.ts';
import {geography} from './schema.ts';

/** Проверяет ссылки после чтения всех анкет. В сборку попадают только упомянутые города. */
export function attachPlaces(archive: IArchive, file?: string, value?: unknown): void {
  const parsed = geography.safeParse(file ? value : {places: {}});
  if (!parsed.success) throw new Error(file + ': ' + parsed.error.message);
  const known = new Map(Object.entries(parsed.data.places));
  const used: Record<string, IPlace> = Object.create(null);
  for (const {id, birthPlace, residences = [], birthYear, deathYear} of Object.values(archive.people)) {
    const cities = residences.map(entry => entry.city);
    if (birthPlace) cities.push(birthPlace);
    for (const city of cities) {
      if (!file) throw new Error('tree.json: для города ' + city + ' у ' + id + ' укажи placesFile');
      const place = known.get(city);
      if (!place) throw new Error(file + ': неизвестное место ' + city + ' у ' + id);
      used[city] = place;
    }
    for (const {city, from, to} of residences) {
      const outside = [from, to].some(year => year !== undefined && (year < (birthYear ?? 1) || year > (deathYear ?? 9999)));
      if (outside || (from !== undefined && to !== undefined && from > to)) {
        throw new Error(id + ': проверь годы проживания в ' + city + ' и даты жизни');
      }
    }
  }
  if (Object.keys(used).length) archive.places = used;
}
