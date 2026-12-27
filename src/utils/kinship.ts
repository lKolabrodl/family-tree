import type {IPerson, ITree} from './tree.ts';

type IPeople = ITree['people'];

/** Для каждого достижимого человека хранит число шагов от начала пути и ID предыдущего человека. */
type IRoute = Map<string, {distance: number; previous?: string}>;

/** Данные для заголовка и цепочки родства в карточке человека. */
export type IKinship = {
  title: string; // *Название родства с точки зрения выбранного человека.*
  side?: string; // *Линия отца или матери, если общий предок выше родителей.*
  path: IPerson[]; // *Путь от выбранного человека до открытой анкеты включительно.*
};

/**
 * Определяет родство двух людей. Сначала ищет общего предка, затем проверяет связи через семью.
 *
 * @param people Все анкеты архива по ID, включая людей за пределами видимой ветки.
 * @param from ID человека в начале пути.
 * @param to ID человека, чья карточка открыта.
 * @param personal Использовать ли обращение «вы», если пользователь отметил себя в дереве.
 * @returns Название родства и путь между людьми или `undefined`, если анкета или связь не найдена.
 */
export function kinship(people: IPeople, from: string, to: string, personal = true): IKinship | undefined {
  if (!people[from] || !people[to]) return;
  if (from === to) return {title: personal ? 'Это вы' : 'Начало дерева', path: [people[from]]};

  // Сначала идём только к родителям. Общий ребёнок сам по себе не означает кровного родства.
  const mine = routes(people, from);
  const theirs = routes(people, to);
  let best: {id: string; up: number; down: number} | undefined;
  for (const [id, {distance: up}] of mine) {
    const down = theirs.get(id)?.distance;
    if (down === undefined) continue;
    // Сравниваем весь путь через предка. При равной длине сохраняем первого найденного.
    if (!best || up + down < best.up + best.down) best = {id, up, down};
  }

  if (!best) {
    const network = routes(people, from, true);
    if (!network.has(to)) return;
    const path = trace(people, network, to);
    return {title: familyTitle(path, personal), path};
  }

  const {id, up} = best;
  // Оба пути заканчиваются общим предком. Второй разворачиваем и пропускаем повтор предка.
  const path = [...trace(people, mine, id), ...trace(people, theirs, id).reverse().slice(1)];
  return bloodRelation(path, up, personal);
}

/** Называет родство для известного пути через общего предка с индексом up. */
export function bloodRelation(path: IPerson[], up: number, personal: boolean): IKinship {
  // Для бабушек, дедушек и более дальних предков линию определяет первый шаг от выбранного человека.
  const side = up < 2 ? undefined : path[0].father === path[1].id ? 'По линии отца' : 'По линии матери';
  return {title: bloodTitle(path, up, path.length - 1 - up, personal), side, path};
}

/**
 * Находит кратчайшие пути обходом в ширину. Сам стартовый человек входит в результат
 * с расстоянием ноль, поэтому один из двух людей может быть предком другого.
 *
 * @param people Анкеты по ID.
 * @param start ID человека, от которого начинается обход.
 * @param all Если включено, разрешает переходы к партнёрам и детям помимо родителей.
 */
function routes(people: IPeople, start: string, all = false): IRoute {
  const route: IRoute = new Map([[start, {distance: 0}]]);
  // Итератор Map видит добавленные записи в порядке вставки. Так каждое расстояние
  // обрабатывается до следующего, а проверка route.has исключает повторный обход и циклы.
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

/** Восстанавливает путь от начала обхода до `end` по обратным ссылкам `previous`. */
function trace(people: IPeople, route: IRoute, end: string): IPerson[] {
  const path: IPerson[] = [];
  for (let id: string | undefined = end; id; id = route.get(id)?.previous) {
    path.push(people[id]);
  }
  return path.reverse();
}

/** Выбирает форму подписи по полу из анкеты, включая нейтральную форму для неполных данных. */
function byGender(person: IPerson, male: string, female: string, neutral: string): string {
  switch (person.gender) {
    case 'male': return male;
    case 'female': return female;
    default: return neutral;
  }
}

/** Называет связь между двумя соседними людьми в порядке следования по пути. */
function role(from: IPerson, to: IPerson): string {
  if (from.father === to.id) return 'отец';
  if (from.mother === to.id) return 'мать';
  if (to.father === from.id || to.mother === from.id) return byGender(to, 'сын', 'дочь', 'ребёнок');
  return byGender(to, 'муж', 'жена', 'пара');
}

/**
 * Формирует подпись одного шага цепочки родства, например «Вы», «Ваша мать», «Её отец».
 *
 * @param path Путь, который вернула функция `kinship`.
 * @param index Позиция человека в пути, начиная с нуля.
 * @param personal Начинается ли путь с человека, который отметил себя в дереве.
 */
export function stepLabel(path: IPerson[], index: number, personal = true): string {
  if (!index) return personal ? 'Вы' : 'Начало пути';
  const from = path[index - 1];
  const name = role(from, path[index]);
  if (index === 1 && personal) return (['мать', 'дочь', 'жена', 'пара'].includes(name) ? 'Ваша ' : 'Ваш ') + name;
  // «Его» и «Её» относятся к предыдущему человеку в цепочке.
  return byGender(from, 'Его ', 'Её ', '') + name;
}

/** Даёт краткое название семейной связи без известного общего предка. */
function familyTitle(path: IPerson[], personal: boolean): string {
  if (path.length === 2) return personal ? stepLabel(path, 1) : capitalize(role(path[0], path[1]));
  const [me, middle, last] = path;
  const male = personal ? ' вашего ' : ' ';
  const female = personal ? ' вашей ' : ' ';
  // Положение партнёра меняет смысл двух шагов, например «Отец вашей жены» и «Жена вашего отца».
  if (path.length === 3 && me.partners?.includes(middle.id) && middle.gender) {
    return capitalize(role(middle, last)) + (middle.gender === 'female' ? female + 'жены' : male + 'мужа');
  }
  if (path.length === 3 && middle.partners?.includes(last.id)) {
    const name = byGender(last, 'Муж', 'Жена', 'Пара');
    if (me.father === middle.id) return name + male + 'отца';
    if (me.mother === middle.id) return name + female + 'матери';
    if (middle.father === me.id || middle.mother === me.id) {
      return name + byGender(middle, male + 'сына', female + 'дочери', male + 'ребёнка');
    }
  }
  return 'Связь через семью';
}

function capitalize(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * Определяет название кровного родства по положению общего предка в пути.
 *
 * @param path Путь от выбранного человека через общего предка к родственнику.
 * @param up Число шагов вверх до общего предка.
 * @param down Число шагов вниз от общего предка до родственника.
 * @param personal Использовать ли обращение «вы».
 */
function bloodTitle(path: IPerson[], up: number, down: number, personal: boolean): string {
  const me = path[0];
  const person = path[path.length - 1];
  // Для прямого предка достаточно знать, указан ли он отцом или матерью на последнем шаге.
  const male = down === 0 ? path[up - 1].father === person.id : person.gender === 'male';
  const female = down === 0 ? !male : person.gender === 'female';
  const title = (m: string, f: string, neutral = m + ' или ' + f) => {
    if (male) return personal ? 'Ваш ' + m : capitalize(m);
    if (female) return personal ? 'Ваша ' + f : capitalize(f);
    return capitalize(neutral);
  };
  if (up === 1 && down === 0) return title('отец', 'мать');
  if (up === 0 && down === 1) return title('сын', 'дочь', personal ? 'Ваш ребёнок' : 'Ребёнок');
  if (!up || !down) {
    const depth = up + down;
    if (depth > 6) return (up ? 'Предок' : 'Потомок') + ' в ' + depth + '-м поколении';
    const prefix = 'пра'.repeat(depth - 2);
    return up ? title(prefix + 'дедушка', prefix + 'бабушка') : title(prefix + 'внук', prefix + 'внучка');
  }
  if (up === 1 && down === 1) {
    // Уточняем родство только при известных разных родителях. Пустое поле ничего не доказывает.
    if (me.father && person.father && me.father !== person.father) return title('единоутробный брат', 'единоутробная сестра', 'Общая мать');
    if (me.mother && person.mother && me.mother !== person.mother) return title('единокровный брат', 'единокровная сестра', 'Общий отец');
    return title('брат', 'сестра');
  }

  // Короткая часть пути задаёт степень бокового родства, разность длин — разницу поколений.
  const degree = Math.min(up, down);
  const gap = Math.abs(up - down);
  // При разнице в два поколения и больше счёт сдвигается на одну ступень.
  // Например, брат бабушки (три шага вверх и один вниз) — двоюродный дедушка.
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
