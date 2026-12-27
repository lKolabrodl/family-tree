import type {Person, Tree} from './tree.ts';

type People = Tree['people'];
type Route = Map<string, {distance: number; previous?: string}>;
export type Kinship = {title: string; side?: string; path: Person[]};

// Идём по родителям обоих людей. Через общего ребёнка кровное родство не возникает.
export function kinship(people: People, from: string, to: string): Kinship | undefined {
  if (!people[from] || !people[to]) return;
  if (from === to) return {title: 'Это вы', path: [people[from]]};
  const mine = routes(people, from);
  const theirs = routes(people, to);
  let best: {id: string; up: number; down: number} | undefined;
  for (const [id, {distance: up}] of mine) {
    const down = theirs.get(id)?.distance;
    if (down === undefined) continue;
    if (!best || up + down < best.up + best.down) best = {id, up, down};
  }
  if (!best) {
    const network = routes(people, from, true);
    if (!network.has(to)) return;
    const path = trace(people, network, to);
    return {title: familyTitle(path), path};
  }
  const {id, up, down} = best;
  const path = [...trace(people, mine, id), ...trace(people, theirs, id).reverse().slice(1)];
  const side = up < 2 ? undefined : path[0].father === path[1].id ? 'По линии отца' : 'По линии матери';
  return {title: bloodTitle(path, up, down), side, path};
}

function routes(people: People, start: string, all = false): Route {
  const route: Route = new Map([[start, {distance: 0}]]);
  // Map обходит добавленные записи в порядке очереди. Повторно людей не посещаем.
  for (const [id, {distance}] of route) {
    const p = people[id];
    const next = [p.father, p.mother];
    if (all) next.push(...(p.partners ?? []), ...(p.children ?? []));
    for (const key of next) {
      if (key && people[key] && !route.has(key)) route.set(key, {distance: distance + 1, previous: id});
    }
  }
  return route;
}

function trace(people: People, route: Route, end: string): Person[] {
  const path: Person[] = [];
  for (let id: string | undefined = end; id; id = route.get(id)?.previous) {
    path.push(people[id]);
  }
  return path.reverse();
}

function byGender(person: Person, male: string, female: string, neutral: string) {
  return person.gender === 'male' ? male : person.gender === 'female' ? female : neutral;
}

function role(from: Person, to: Person) {
  if (from.father === to.id) return 'отец';
  if (from.mother === to.id) return 'мать';
  if (to.father === from.id || to.mother === from.id) return byGender(to, 'сын', 'дочь', 'ребёнок');
  return byGender(to, 'партнёр', 'партнёрша', 'пара');
}

export function stepLabel(path: Person[], index: number) {
  if (!index) return 'Вы';
  const from = path[index - 1];
  const name = role(from, path[index]);
  if (index === 1) return (['мать', 'дочь', 'партнёрша', 'пара'].includes(name) ? 'Ваша ' : 'Ваш ') + name;
  return byGender(from, 'Его ', 'Её ', '') + name;
}

function familyTitle(path: Person[]) {
  if (path.length === 2) return stepLabel(path, 1);
  const [me, middle, last] = path;
  if (path.length === 3 && me.partners?.includes(middle.id) && middle.gender) {
    const name = role(middle, last);
    return name[0].toUpperCase() + name.slice(1) + (middle.gender === 'female' ? ' вашей партнёрши' : ' вашего партнёра');
  }
  if (path.length === 3 && middle.partners?.includes(last.id)) {
    const name = byGender(last, 'Партнёр', 'Партнёрша', 'Пара');
    if (me.father === middle.id) return name + ' вашего отца';
    if (me.mother === middle.id) return name + ' вашей матери';
    if (middle.father === me.id || middle.mother === me.id) {
      return name + byGender(middle, ' вашего сына', ' вашей дочери', ' вашего ребёнка');
    }
  }
  return 'Связь через семью';
}

function bloodTitle(path: Person[], up: number, down: number) {
  const me = path[0];
  const person = path[path.length - 1];
  const male = down === 0 ? path[up - 1].father === person.id : person.gender === 'male';
  const female = down === 0 ? !male : person.gender === 'female';
  const title = (m: string, f: string, neutral = m + ' или ' + f) => {
    if (male) return 'Ваш ' + m;
    if (female) return 'Ваша ' + f;
    return neutral[0].toUpperCase() + neutral.slice(1);
  };
  if (up === 1 && down === 0) return title('отец', 'мать');
  if (up === 0 && down === 1) return title('сын', 'дочь', 'Ваш ребёнок');
  if (!up || !down) {
    const depth = up + down;
    if (depth > 6) return (up ? 'Предок' : 'Потомок') + ' в ' + depth + '-м поколении';
    const prefix = 'пра'.repeat(depth - 2);
    return up ? title(prefix + 'дедушка', prefix + 'бабушка') : title(prefix + 'внук', prefix + 'внучка');
  }
  if (up === 1 && down === 1) {
    if (me.father && person.father && me.father !== person.father) return title('единоутробный брат', 'единоутробная сестра', 'Общая мать');
    if (me.mother && person.mother && me.mother !== person.mother) return title('единокровный брат', 'единокровная сестра', 'Общий отец');
    return title('брат', 'сестра');
  }
  const degree = Math.min(up, down);
  const gap = Math.abs(up - down);
  const prefix = ['', '', 'двоюродн', 'троюродн', 'четвероюродн', 'пятиюродн', 'шестиюродн'][gap >= 2 ? degree + 1 : degree];
  if (prefix === undefined || gap > 5) return 'Родство через общего предка';
  const m = prefix ? prefix + 'ый ' : '';
  const f = prefix ? prefix + 'ая ' : '';
  if (up === down) return title(m + 'брат', f + 'сестра');
  if (gap >= 2) {
    const pra = 'пра'.repeat(gap - 2);
    return up > down ? title(m + pra + 'дедушка', f + pra + 'бабушка') : title(m + pra + 'внук', f + pra + 'внучка');
  }
  if (up > down) return title(m + 'дядя', f + 'тётя');
  return title(m + 'племянник', f + 'племянница');
}
