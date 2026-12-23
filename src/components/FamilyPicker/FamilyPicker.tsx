import React, {useMemo, useState} from 'react';
import {ChevronDown, Search} from 'lucide-react';
import type {Library} from '../../library';
import {familyStyle} from '../../layout';
import {surnameHue, surnameKey} from '../../surnames';
import {Row} from '../Row/Row';
import './FamilyPicker.scss';

interface IFamilyPickerProps {
  readonly archive: Library;
  readonly id: string; // *Человек, чьи предки показаны на дереве.*
  readonly selected: ReadonlySet<number>;
  readonly apply: (indices: ReadonlySet<number>) => void;
  readonly choose: (id: string) => void; // *Открывает дерево выбранного родственника.*
}

export const FamilyPicker: React.FC<IFamilyPickerProps> = ({archive, id, selected, apply, choose}) => {
  const [query, setQuery] = useState<string>('');
  const [draft, setDraft] = useState<ReadonlySet<number>>(selected);
  const [expanded, setExpanded] = useState<number | null>(null);
  const ancestors = useMemo(() => archive.branch(id, 10).people, [archive, id]);
  const groups = useMemo(
    () => archive.families().map(group => ({...group, inTree: group.members.some(person => person.id in ancestors)})),
    [archive, ancestors],
  );
  const term = surnameKey(query);
  const matches = groups.filter(group => surnameKey(group.name).includes(term));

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
      <div className="family-list" key={query}>
        {[true, false].map(inTree => {
          const items = matches.filter(group => group.inTree === inTree);
          if (!items.length) return null;
          return (
            <section key={String(inTree)}>
              <h3>{inTree ? 'На этом дереве' : 'В других ветвях'}</h3>
              {!inTree && <p>Раскрой фамилию и выбери человека, чтобы открыть его дерево.</p>}
              {items.map(({name, index, members}) => {
                const opened = expanded === index;
                const checked = draft.has(index);
                const _expand = (): void => setExpanded(opened ? null : index);
                return (
                  <div className="family-option" key={index}>
                    <div className="family-line" data-selected={checked} style={familyStyle(surnameHue(index))}>
                      {inTree ? (
                        <label>
                          <input type="checkbox" checked={checked} onChange={() => _toggle(index)} />
                          <i aria-hidden="true" />
                          {name}
                        </label>
                      ) : (
                        <button className="other-family" onClick={_expand} aria-expanded={opened}><i aria-hidden="true" />{name}</button>
                      )}
                      <button
                        className="family-members"
                        aria-expanded={opened}
                        aria-label={'Состав семьи — ' + name + ', ' + members.length}
                        onClick={_expand}
                      >
                        {members.length}
                        <ChevronDown size={16} />
                      </button>
                    </div>
                    {opened && members.map(p => <Row key={p.id} p={p} search onClick={() => choose(p.id)} />)}
                  </div>
                );
              })}
            </section>
          );
        })}
        {!matches.length && <p role="status">{groups.length ? 'Фамилия не найдена' : 'В анкетах пока нет фамилий'}</p>}
      </div>
      <div className="family-actions">
        <button disabled={!draft.size && !selected.size} onClick={() => apply(new Set())}>Все семьи</button>
        <button className="primary" onClick={() => apply(draft)}>Показать{draft.size ? ' · ' + draft.size : ''}</button>
      </div>
    </div>
  );
};
