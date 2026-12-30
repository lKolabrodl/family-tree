import type {IPerson, IPlace, IResidence} from './tree.ts';

export type IResident = {person: IPerson; periods: IResidence[]};
export type IMapPlace = IPlace & {id: string; residents: IResident[]};
type IPosition = {x: number; y: number};
export type ICluster = IPosition & {places: IMapPlace[]};

export function hasPlace(p: IPerson): boolean {
  return !!(p.residences?.length || p.birthPlace);
}

/** Явный список заменяет предположение о проживании по месту рождения. */
export function residences(p: IPerson): IResidence[] {
  if (p.residences?.length) return p.residences;
  return p.birthPlace ? [{city: p.birthPlace, from: p.birthYear, to: p.deathYear}] : [];
}

export function periodLabel({from, to}: IResidence): string {
  if (from && to) return from === to ? String(from) : from + ' – ' + to;
  if (from) return 'с ' + from + ' г.';
  if (to) return 'по ' + to + ' г.';
  return 'Годы не указаны';
}

/** На каждую пару «город — человек» приходится одна строка, даже если человек возвращался. */
export function collectPlaces(places: Record<string, IPlace>, people: IPerson[]): IMapPlace[] {
  const points = new Map<string, IMapPlace>();
  for (const person of people) {
    const byCity = new Map<string, IResidence[]>();
    for (const period of residences(person)) {
      const {city} = period;
      if (!places[city]) continue;
      let point = points.get(city);
      if (!point) {
        point = {...places[city], id: city, residents: []};
        points.set(city, point);
      }
      let periods = byCity.get(city);
      if (!periods) {
        periods = [];
        byCity.set(city, periods);
        point.residents.push({person, periods});
      }
      periods.push(period);
    }
  }
  for (const point of points.values()) {
    for (const {periods} of point.residents) {
      periods.sort((a, b) => (a.from ?? a.to ?? 0) - (b.from ?? b.to ?? 0));
    }
    point.residents.sort((a, b) => (a.periods[0].from ?? Infinity) - (b.periods[0].from ?? Infinity));
  }
  return [...points.values()];
}

/** Группируем в пикселях экрана. После объединения ещё раз проверяем новый центр и ширину общей метки. */
export function clusterPlaces(points: IMapPlace[], project: (point: IMapPlace) => IPosition): ICluster[] {
  const clusters: ICluster[] = [];
  for (const point of points) {
    const position = project(point);
    const cluster: ICluster = {x: position.x, y: position.y, places: [point]};
    for (let i = clusters.length - 1; i >= 0; i--) {
      const other = clusters[i];
      const a = cluster.places.length;
      const b = other.places.length;
      const gap = (a > 1 ? 50 : 22) + (b > 1 ? 50 : 22);
      const dx = cluster.x - other.x;
      const dy = cluster.y - other.y;
      if (Math.abs(dy) >= 44 || Math.abs(dx) >= gap) continue;
      // Две круглые метки могут поместиться по диагонали даже при пересечении их рамок.
      if (a === 1 && b === 1 && Math.hypot(dx, dy) >= gap) continue;
      cluster.x = (cluster.x * a + other.x * b) / (a + b);
      cluster.y = (cluster.y * a + other.y * b) / (a + b);
      cluster.places.unshift(...other.places);
      clusters.splice(i, 1);
      i = clusters.length;
    }
    clusters.push(cluster);
  }
  return clusters;
}

export function countResidents(points: IMapPlace[]): number {
  return new Set(points.flatMap(p => p.residents.map(r => r.person.id))).size;
}

const rules = new Intl.PluralRules('ru');
export function personCount(n: number): string {
  return n + (rules.select(n) === 'few' ? ' человека' : ' человек');
}

export function placeCount(n: number): string {
  const plural = rules.select(n);
  return n + (plural === 'one' ? ' место' : plural === 'few' ? ' места' : ' мест');
}
