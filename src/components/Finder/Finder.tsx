import React, {useState} from 'react';
import {Search} from 'lucide-react';
import type {ILibrary} from '../../utils/library';
import {Row} from '../Row/Row';
import './Finder.scss';

interface IFinderProps {
  readonly archive: ILibrary;
  readonly choose: (id: string) => void;
  readonly title?: string;
}

export const Finder: React.FC<IFinderProps> = ({choose, archive, title = 'Выбрать человека'}) => {
  const [query, setQuery] = useState<string>('');
  const [limit, setLimit] = useState<number>(30);
  const found = archive.search(query, limit);

  return (
    <>
      <h2 id="modal-title">{title}</h2>
      <label className="field">
        <Search size={18} />
        <input
          type="search"
          autoFocus
          aria-label="Поиск по семье"
          placeholder="Имя, фамилия или год"
          value={query}
          maxLength={400}
          autoComplete="off"
          onChange={e => {
            setQuery(e.target.value);
            setLimit(30);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && found.items[0]) choose(found.items[0].id);
          }}
        />
      </label>
      <div className="results" key={query}>
        {found.items.map(p => (
          <Row key={p.id} p={p} search onClick={() => choose(p.id)} />
        ))}
        {found.more && (
          <button className="more" onClick={() => setLimit(limit + 30)}>Показать ещё</button>
        )}
        {!found.items.length && <p className="not-found">Никого не нашли. Попробуй другую фамилию или год.</p>}
      </div>
    </>
  );
};
