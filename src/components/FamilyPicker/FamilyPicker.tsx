import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, Folder, Search, UsersRound} from 'lucide-react';
import type {ILibrary} from '../../utils/library';
import {familyStyle} from '../../utils/layout';
import {surnameHue, surnameSections, type ISurnameGroup} from '../../utils/surnames';
import {Row} from '../Row/Row';
import './FamilyPicker.scss';

interface IFamilyPickerProps {
  readonly archive: ILibrary;
  readonly selected: ReadonlySet<number>;
  readonly apply: (indices: ReadonlySet<number>) => void;
  readonly choose: (id: string) => void; // *Открывает дерево выбранного родственника.*
}

export const FamilyPicker: React.FC<IFamilyPickerProps> = ({archive, selected, apply, choose}) => {
  const [query, setQuery] = useState<string>('');
  const [draft, setDraft] = useState<ReadonlySet<number>>(selected);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [otherOpen, setOtherOpen] = useState<boolean>(false);
  const otherButton = useRef<HTMLButtonElement>(null);
  const groups = archive.families();
  const {main, other} = surnameSections(groups, query);
  const otherChecked = other.filter(group => draft.has(group.index)).length;
  const allChecked = draft.size === archive.allSurnames.size;
  const selection = draft.size ? draft : archive.allSurnames;
  const count = groups.reduce((sum, group) => sum + (selection.has(group.index) ? group.members.length : 0), 0);

  useEffect(() => {
    if (otherOpen) otherButton.current?.scrollIntoView({block: 'start'});
  }, [otherOpen]);

  const _toggle = (index: number): void => {
    const next = new Set(draft);
    if (next.has(index)) next.delete(index); else next.add(index);
    setDraft(next);
  };

  const _renderGroup = ({name, index, members}: ISurnameGroup): React.ReactElement => {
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
  };

  return (
    <div className="family-picker">
      <h2 id="modal-title">Семьи по фамилии</h2>
      <label className="field">
        <Search size={18} />
        <input type="search" aria-label="Поиск фамилии" placeholder="Введите фамилию" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <p>Нажми на число, чтобы увидеть родных. Без галочек на дереве видны все семьи.</p>
      <button className="family-show-all" onClick={() => apply(archive.allSurnames)}>
        <UsersRound size={18} aria-hidden="true" />
        Показать всё · {archive.total}
      </button>
      <div className="family-list" key={query}>
        {main.map(_renderGroup)}
        {other.length > 0 && (
          <>
            <button
              ref={otherButton}
              className="family-other"
              aria-expanded={otherOpen}
              data-selected={otherChecked > 0}
              onClick={() => setOtherOpen(!otherOpen)}
            >
              <Folder size={18} aria-hidden="true" />
              Остальное
              <span>{otherChecked ? `Выбрано ${otherChecked} из ${other.length}` : surnameCount(other.length)}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {otherOpen && <div className="family-nested" role="group" aria-label="Остальное">{other.map(_renderGroup)}</div>}
          </>
        )}
        {!main.length && !other.length && <p role="status">{groups.length ? 'Фамилия не найдена' : 'В анкетах пока нет фамилий'}</p>}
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

const plural = new Intl.PluralRules('ru');

function surnameCount(count: number) {
  const form = plural.select(count);
  return count + ' ' + (form === 'one' ? 'фамилия' : form === 'few' ? 'фамилии' : 'фамилий');
}
