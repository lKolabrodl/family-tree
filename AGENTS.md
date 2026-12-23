# Стиль кода

## React

- В каждом файле с React-компонентом явно импортируй `React` по умолчанию. Хуки и другие именованные импорты указывай в той же строке, например `import React, {useEffect, useRef} from 'react';`. Если именованных импортов нет, пиши `import React from 'react';`.
- В классовых React-компонентах располагай объявленные методы жизненного цикла в порядке `componentDidMount` → `componentDidUpdate` → `componentWillUnmount`.
- Явно указывай тип функционального компонента, например `export const ComponentName: React.FC<IComponentProps> = () => { ... };`.
- Называй интерфейсы props с префиксом `I`, например `IButtonProps`.
- Все поля в `interface` должны быть `readonly`.
- Комментарии к полям `interface` пиши в конце строки в таком формате.

  ```ts
  readonly eastPanelEnabled: boolean; // *Разрешена ли панель локаций конфигом атласа и настройками модуля.*
  ```

- Не комментируй очевидные поля с `open`, `opened` или `visible`, если комментарий только повторяет смысл имени.
- Если props немного и строка остаётся читаемой, деструктурируй их в параметрах компонента, например `const Line: React.FC<IVizelProps> = ({cfg, onVizelPropertiesChanged}) => {`.
- Если компонент принимает объект `props` и деструктурирует его внутри тела, делай это в самом начале, до хуков и остального кода. После деструктуризации оставляй пустую строку.

  ```tsx
  const Line: React.FC<IVizelProps> = (props) => {
    const {cfg, onVizelPropertiesChanged} = props;

    // Остальной код компонента.
  };
  ```

- Для `useState` всегда явно указывай тип через generic, например `const [loadingCount, setLoadingCount] = useState<number>(0);`.
- Объявляй `useState` в верхней части компонента, до производных значений и `useMemo`/`useEffect`.
- Имена внутренних функций React-компонента начинай с `_`, например `const _toggleOpen = (event: React.MouseEvent<HTMLDivElement>): void => { ... };`.
- Вынесенные функции и подкомпоненты размещай ниже основного компонента.
- Если `return` React-компонента содержит JSX больше чем на 3 строки, всегда оборачивай его в круглые скобки.

## Компактная запись

- Можно немного выходить за желаемую длину строки, если код становится компактнее и понятнее.
- Если JSX-тег с props помещается в читаемую строку, пиши его в одну строку, например `<button {...props} className={cn('DIT-Button', variant, size, className)}>`.
- Кнопку с коротким текстом тоже пиши в одну строку, если она остаётся читаемой. Пример — `<Button size="small" onClick={onApply}>Применить</Button>`.
- Если импорт помещается в читаемую строку, пиши его в одну строку, например `import {AutoCubesService, AutoDimensionsService, KoobDataService} from 'bi-internal/services';`.
- Если вызов функции с объектом помещается в читаемую строку, пиши его в одну строку, например `this._updateModel({error: null, loading: false, members: resultMembers, count: resultMembers.length});`.
- Короткие обработчики пиши сокращённо, например `onChange={e => onChange?.(e.target.checked)}`.
- Если callback содержит только одну простую операцию, пиши его в одну строку, например `filled.forEach(member => memberByValue[String(member.value)] = member);`.
- Если функция содержит только один простой вызов, пиши тело в одну строку, например `const checkAll = (): void => setItemsSelected(members?.filter(isFilterDimensionMember) ?? []);`.
- Если короткий `if` сразу возвращает значение, пиши его в одну строку, например `if (preparedLabel) return preparedLabel;`.
- Если короткий `if/else` содержит по одному простому вызову, пиши ветки в одну строку, например `if (visible) cancel(); else open();`.

## Условия и циклы

- Для сравнений на равенство и неравенство всегда используй строгие операторы `===` и `!==`. Не используй `==` и `!=`, в том числе для проверки `null`. Если нужно исключить `null` и `undefined`, проверяй оба значения явно, например `if (value !== null && value !== undefined) { ... }`.
- Для проверки наличия свойства используй оператор `in` вместо `Object.prototype.hasOwnProperty.call`, например `if (!('onClickDataPoint' in rawCfg)) return;`.
- Циклы `for` всегда пиши с фигурными скобками, даже если тело состоит из одной строки.

  ```ts
  for (let page = 1; page <= totalPages; page++) {
    items.push(page);
  }
  ```
