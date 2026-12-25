import React from 'react';
import {ChevronDown, Info, Layers, ListFilter, Printer, Search, UsersRound, X} from 'lucide-react';
import type {SurnameGroup} from '../../surnames';
import brand from '../../sprig.svg';
import './Header.scss';

interface IHeaderProps {
  readonly demo: boolean;
  readonly depth: number;
  readonly max: number; // *Сколько поколений известно для выбранного человека.*
  readonly onSearch: () => void;
  readonly onAbout?: () => void; // *Открывает сведения о создателе древа и его контакты.*
  readonly onDepthChange: (depth: number) => void;
  readonly onFamilies: () => void;
  readonly selected: SurnameGroup[];
  readonly allCount?: number; // *Число анкет при просмотре всего архива, включая людей без фамилии.*
  readonly onClear: () => void;
}

export const Header: React.FC<IHeaderProps> = props => {
  const {demo, depth, max, onAbout, onSearch, onDepthChange, onFamilies, selected, allCount, onClear} = props;

  const count = allCount ?? selected.reduce((sum, group) => sum + group.members.length, 0);

  return (
    <header>
      <div className="brand">
        <img width="37" height="37" src={brand} alt="" />
        <h1>Семейное древо</h1>
        {onAbout && (
          <button type="button" className="icon about-button" aria-label="О проекте" title="О проекте" aria-haspopup="dialog" onClick={onAbout}>
            <Info aria-hidden="true" />
          </button>
        )}
        {demo && (
          <span className="sample" title="Вымышленная семья">Пример</span>
        )}
      </div>
      <div className="tools">
        <button className="find" aria-label="Найти человека" onClick={onSearch}>
          <Search size={18} />
          <span>Найти человека</span>
          <kbd>/</kbd>
        </button>
        <div className={'family-filter' + (count ? ' active' : '')}>
          <button onClick={onFamilies} aria-haspopup="dialog" aria-label="Фамилии" title="Выбрать семьи по фамилии">
            <ListFilter size={18} />
            <span>Фамилии</span>
            {selected.length > 1 && <b>{selected.length}</b>}
          </button>
          {count > 0 && !allCount && (
            <button onClick={onClear} aria-label="Сбросить выбор фамилий" title="Показать все семьи"><X size={16} /></button>
          )}
        </div>
        {count ? (
          <div className="family-summary" role="status" title={allCount ? 'Все люди в архиве' : selected.map(group => group.name).join(', ')}>
            <UsersRound size={18} aria-hidden="true" />
            <span>{allCount ? 'Все' : selected.length === 1 ? selected[0].name : 'Выбрано'}</span>
            <b>{count}</b>
          </div>
        ) : (
          <label className="depth">
            <Layers size={18} aria-hidden="true" />
            <select aria-label="Число поколений" value={depth} disabled={max <= 2} onChange={e => onDepthChange(Number(e.target.value))}>
              {Array.from({length: Math.max(1, max - 1)}, (_, i) => (max === 1 ? 1 : i + 2)).map(d => (
                <option value={d} key={d}>
                  {d} {d === 1 ? 'поколение' : d < 5 ? 'поколения' : 'поколений'}
                </option>
              ))}
            </select>
            {max > 2 && <ChevronDown className="arrow" size={15} />}
          </label>
        )}
        <button className="print" aria-label="Печать" onClick={() => window.print()}>
          <Printer size={18} />
          <span>Печать</span>
        </button>
      </div>
    </header>
  );
};
