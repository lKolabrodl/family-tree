import React from 'react';
import {ChevronDown, Layers, ListFilter, Printer, Search, X} from 'lucide-react';
import brand from '../../sprig.svg';
import './Header.scss';

interface IHeaderProps {
  readonly demo: boolean;
  readonly depth: number;
  readonly max: number; // *Сколько поколений известно для выбранного человека.*
  readonly onSearch: () => void;
  readonly onDepthChange: (depth: number) => void;
  readonly onFamilies: () => void;
  readonly selected: number; // *Число выбранных фамилий.*
  readonly onClear: () => void;
}

export const Header: React.FC<IHeaderProps> = ({demo, depth, max, onSearch, onDepthChange, onFamilies, selected, onClear}) => {
  return (
    <header>
      <div className="brand">
        <img width="37" height="37" src={brand} alt="" />
        <h1>Семейное древо</h1>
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
        <div className={'family-filter' + (selected ? ' active' : '')}>
          <button onClick={onFamilies} aria-haspopup="dialog" aria-label="Фамилии" title="Выбрать семьи по фамилии">
            <ListFilter size={18} />
            <span>Фамилии</span>
            {selected > 0 && <b>{selected}</b>}
          </button>
          {selected > 0 && (
            <button onClick={onClear} aria-label="Сбросить выбор фамилий" title="Все семьи"><X size={16} /></button>
          )}
        </div>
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
        <button className="print" aria-label="Печать" onClick={() => window.print()}>
          <Printer size={18} />
          <span>Печать</span>
        </button>
      </div>
    </header>
  );
};
