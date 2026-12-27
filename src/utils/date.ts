import type {IPerson} from './tree.ts';

const ageFormat = new Intl.NumberFormat('ru', {style: 'unit', unit: 'year', unitDisplay: 'long'});

/** Переводит дату из ДД.ММ.ГГГГ в ГГГГ-ММ-ДД для проверки и сравнения без привязки к часовому поясу. */
export const isoDate = (date: string): string => date.split('.').reverse().join('-');

/**
 * Заполняет годы рождения и смерти в анкете по полным датам и проверяет их согласованность.
 *
 * @param person Анкета после проверки формата дат. Функция изменяет её на месте.
 * @param file Имя исходного файла для сообщения об ошибке.
 * @throws Если год расходится с полной датой или смерть указана раньше рождения.
 */
export function normalizeDates(person: IPerson, file: string): void {
  for (const [date, year] of [['birthDate', 'birthYear'], ['deathDate', 'deathYear']] as const) {
    const value = person[date];
    if (!value) continue;
    const yyyy = Number(value.slice(-4));
    if (person[year] !== undefined && person[year] !== yyyy) {
      throw new Error(file + ': у ' + person.id + ' не совпадают ' + year + ' и ' + date);
    }
    person[year] = yyyy;
  }

  const {birthYear, deathYear, birthDate, deathDate} = person;
  if (birthYear && deathYear && deathYear < birthYear) throw new Error(file + ': у ' + person.id + ' год смерти раньше года рождения');
  // При совпадении годов порядок событий можно проверить только по двум полным датам.
  if (birthDate && deathDate && isoDate(deathDate) < isoDate(birthDate)) {
    throw new Error(file + ': у ' + person.id + ' дата смерти раньше даты рождения');
  }
}

/**
 * Возвращает годы жизни для дерева и поиска, например «1925 – 2005».
 * Если известен только год смерти, ставит «?» вместо года рождения.
 * Если оба года неизвестны, возвращает пустую строку.
 */
export function years(person: IPerson): string {
  if (person.deathYear) return (person.birthYear ?? '?') + ' – ' + person.deathYear;
  return person.birthYear ? String(person.birthYear) : '';
}

/** Кодирует месяц и день числом ММДД, чтобы сравнивать даты внутри года. */
function monthDay(date: string): number {
  const [day, month] = date.split('.').map(Number);
  return month * 100 + day;
}

/**
 * Считает полные годы на день смерти или на текущую дату.
 * Если точных дат недостаточно, использует разницу календарных лет.
 *
 * @param person Анкета с датами или годами жизни.
 * @param today Местная дата расчёта, если смерть в анкете не указана.
 * @returns Возраст в годах или `undefined`, если неизвестен год рождения или возраст отрицательный.
 */
export function ageInYears(person: IPerson, today = new Date()): number | undefined {
  const {birthDate, birthYear, deathDate, deathYear} = person;
  if (!birthDate && !birthYear) return;
  const start = birthYear ?? Number(birthDate?.slice(-4));
  const end = deathYear ?? (deathDate ? Number(deathDate.slice(-4)) : today.getFullYear());
  let age = end - start;

  // Если известен только год смерти, нельзя определить, успел ли наступить день рождения.
  if (birthDate && (deathDate || !deathYear)) {
    const until = deathDate ? monthDay(deathDate) : (today.getMonth() + 1) * 100 + today.getDate();
    if (until < monthDay(birthDate)) age--;
  }
  return age >= 0 ? age : undefined;
}

/**
 * Формирует строку дат и возраста для карточки человека, например «1917 – 2004 (87 лет)».
 * Для каждой даты показывает год, если день и месяц неизвестны.
 *
 * @param person Анкета человека.
 * @param today Местная дата для расчёта возраста, если смерть в анкете не указана.
 * @returns Подпись для карточки или пустая строка, если нет ни одной даты или года.
 */
export function lifeDates(person: IPerson, today = new Date()): string {
  const birth = person.birthDate ?? person.birthYear;
  const death = person.deathDate ?? person.deathYear;
  if (!birth) return death ? '? – ' + death : '';
  const dates = death ? birth + ' – ' + death : String(birth);
  const age = ageInYears(person, today);
  // В старых анкетах дата смерти часто отсутствует. С 100 лет показываем только возраст на момент смерти.
  if (age === undefined || (!death && age >= 100)) return dates;
  return dates + ' (' + (age === 0 ? 'меньше года' : ageFormat.format(age)) + ')';
}
