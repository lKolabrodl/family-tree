import React, {useState} from 'react';
import {ChevronDown, Search, UsersRound} from 'lucide-react';
import type {Library} from '../../library';
import {familyStyle} from '../../layout';
import {matchesSurname, surnameHue} from '../../surnames';
import {Row} from '../Row/Row';
import './FamilyPicker.scss';

interface IFamilyPickerProps {
  readonly archive: Library;
  readonly selected: ReadonlySet<number>;
  readonly apply: (indices: ReadonlySet<number>) => void;
  readonly choose: (id: string) => void; // *Открывает дерево выбранного родственника.*
}

export const FamilyPicker: React.FC<IFamilyPickerProps> = ({archive, selected, apply, choose}) => {
  const [query, setQuery] = useState<string>('');
  const [draft, setDraft] = useState<ReadonlySet<number>>(selected);
  const [expanded, setExpanded] = useState<number | null>(null);
  const groups = archive.families();
  const matches = groups.filter(group => matchesSurname(group, query));
  const allChecked = draft.size === archive.allSurnames.size;
  const selection = draft.size ? draft : archive.allSurnames;
  const count = groups.reduce((sum, group) => sum + (selection.has(group.index) ? group.members.length : 0), 0);

  const _toggle = (index: number): void => {
    const next = new Set(draft);
    if (next.has(index)) next.delete(index); else next.add(index);
    setDraft(next);
  };

  return (
    <div className="family-picker">
      <h2 id="modal-title">Семьи по фамилии</h2>
      <label className="field">
        <Search size={18} />
        <input type="search" aria-label="Поиск фамилии" placeholder="Введите фамилию" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <p>Нажми на число рядом с фамилией, чтобы увидеть список родных. Если снять все галочки, на дереве будут все семьи.</p>
      <button className="family-show-all" onClick={() => apply(archive.allSurnames)}>
        <UsersRound size={18} aria-hidden="true" />
        Показать всё · {archive.total}
      </button>
      <div className="family-list" key={query}>
        {matches.map(({name, index, members}) => {
          const opened = expanded === index;
          const checked = draft.has(index);
          return (
            <div className="family-option" key={index}>
              <div className="family-line" data-selected={checked} style={familyStyle(surnameHue(index))}>
                <label>
                  <input type="checkbox" checked={checked} onChange={() => _toggle(index)} />
                  <i aria-hidden="true" />
                  {name}
                </label>
                <button
                  className="family-members"
                  aria-expanded={opened}
                  aria-label={'Состав семьи — ' + name + ', ' + members.length}
                  onClick={() => setExpanded(opened ? null : index)}
                >
                  {members.length}
                  <ChevronDown size={16} />
                </button>
              </div>
              {opened && members.map(p => <Row key={p.id} p={p} search onClick={() => choose(p.id)} />)}
            </div>
          );
        })}
        {!matches.length && <p role="status">{groups.length ? 'Фамилия не найдена' : 'В анкетах пока нет фамилий'}</p>}
      </div>
      <div className="family-actions">
        {allChecked ? (
          <button onClick={() => setDraft(new Set())}>Снять галочки</button>
        ) : (
          <button onClick={() => apply(archive.allSurnames)}>Без фильтра</button>
        )}
        <button className="primary" onClick={() => apply(selection)}>Показать · {count}</button>
      </div>
    </div>
  );
};
