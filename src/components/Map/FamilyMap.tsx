import React, {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, ChevronRight, MapPin, Search, X} from 'lucide-react';
import type {ILibrary} from '../../utils/library';
import {collectPlaces, countResidents, periodLabel, personCount, placeCount, type IMapPlace, type IResident} from '../../utils/places';
import {fullName, shortName, type IPerson, type IPlace} from '../../utils/tree';
import {Portrait} from '../Portrait/Portrait';
import {Atlas} from './Atlas';
import './FamilyMap.scss';

interface IFamilyMapProps {
  readonly archive: ILibrary;
  readonly places: Record<string, IPlace>;
  readonly selected: ReadonlySet<number>; // *Фамилии из фильтра дерева. Без фильтра виден весь архив.*
  readonly person?: IPerson; // *Показываем только места проживания выбранного человека.*
  readonly open: (person: IPerson) => void;
  readonly overview: () => void;
  readonly showAll: () => void;
}

const FamilyMap: React.FC<IFamilyMapProps> = props => {
  const {archive, places, selected, person, open, overview, showAll} = props;

  const [active, setActive] = useState<string>();
  const [group, setGroup] = useState<IMapPlace[]>();
  const [query, setQuery] = useState<string>('');
  const points = useMemo(() => {
    if (person) return collectPlaces(places, [person]);
    const families = archive.families().filter(group => !selected.size || selected.has(group.index));
    const result = collectPlaces(places, families.flatMap(group => group.members));
    result.sort((a, b) => b.residents.length - a.residents.length || a.name.localeCompare(b.name, 'ru'));
    return result;
  }, [archive, places, selected, person]);
  const total = countResidents(points);
  const current = points.find(point => point.id === active);
  const filtered = group ?? points.filter(p => normalize([p.name, p.region].join(' ')).includes(normalize(query)));

  useEffect(() => {
    setActive(undefined);
    setGroup(undefined);
    setQuery('');
  }, [points]);

  const _expand = (items?: IMapPlace[]): void => {
    setActive(undefined);
    setGroup(items);
    setQuery('');
  };

  const _back = (): void => {
    _expand();
    if (person) overview();
  };

  return (
    <main className="family-map">
      <Atlas points={points} current={current} select={setActive} group={group} expand={_expand} />
      <aside className="map-panel" aria-label="Семейные места">
        {person || current || group ? (
          <button className="map-back" onClick={_back}><ArrowLeft size={17} />Все места</button>
        ) : (
          <>
            <div className="map-heading">
              <h2>Места семьи</h2>
              <p>{placeCount(points.length)} · {personCount(total)}</p>
            </div>
            {!!points.length && (
              <label className="place-search">
                <Search size={17} />
                <input
                  type="search" aria-label="Найти место" placeholder="Город или область" value={query}
                  onChange={e => setQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && filtered[0]) setActive(filtered[0].id);
                  }}
                />
                {query && <button aria-label="Очистить поиск мест" onClick={() => setQuery('')}><X size={16} /></button>}
              </label>
            )}
          </>
        )}
        <div className="map-list" key={person?.id ?? active ?? query}>
          {person ? (
            <PersonalPlaces person={person} points={group ?? points} open={open} active={active} select={setActive} />
          ) : current ? (
            <Residents point={current} open={open} />
          ) : (
            <>
              {group && (
                <div className="map-heading">
                  <h2>{placeCount(group.length)} рядом</h2>
                  <p>{personCount(countResidents(group))}</p>
                </div>
              )}
              {filtered.map(point => (
                <button className="place-entry" key={point.id} onClick={() => setActive(point.id)}>
                  <span className="place-info">
                    <strong>{point.name}</strong>
                    <small>{personCount(point.residents.length)}</small>
                  </span>
                  <span className="place-portraits">
                    {point.residents.slice(0, 3).map(({person: p}) => <Portrait key={p.id} person={p} lazy />)}
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
              {!points.length ? (
                <div className="map-empty">
                  <p>У выбранных родственников пока не указаны места.</p>
                  <button className="primary" onClick={showAll}>Все фамилии</button>
                </div>
              ) : !filtered.length && <p className="map-empty" role="status">Такого места в архиве пока нет.</p>}
            </>
          )}
        </div>
      </aside>
    </main>
  );
};

export default FamilyMap;

const normalize = (text: string): string => text.trim().toLowerCase().replaceAll('ё', 'е');

interface IResidentsProps {
  readonly point: IMapPlace;
  readonly open: (person: IPerson) => void;
}

const Residents: React.FC<IResidentsProps> = ({point, open}) => {
  return (
    <>
      <div className="map-heading">
        <h2>{point.name}</h2>
        <p>{[point.region, personCount(point.residents.length)].filter(Boolean).join(' · ')}</p>
      </div>
      {point.residents.map(({person, periods}) => (
        <button key={person.id} className="place-entry" onClick={() => open(person)} title={fullName(person)}>
          <Portrait person={person} lazy />
          <span className="place-info">
            <strong>{shortName(person)}</strong>
            <Periods resident={{person, periods}} />
          </span>
          <ChevronRight size={17} />
        </button>
      ))}
    </>
  );
};

interface IPersonalPlacesProps {
  readonly person: IPerson;
  readonly points: IMapPlace[];
  readonly active?: string;
  readonly select: (id: string) => void;
  readonly open: (p: IPerson) => void;
}

const PersonalPlaces: React.FC<IPersonalPlacesProps> = ({person, points, active, select, open}) => {
  return (
    <>
      <button className="place-entry map-person" onClick={() => open(person)}>
        <Portrait person={person} />
        <span className="place-info"><strong>{fullName(person)}</strong><small>Открыть карточку</small></span>
        <ChevronRight size={17} />
      </button>
      {points.map(point => (
        <button key={point.id} className="place-entry" aria-pressed={point.id === active} onClick={() => select(point.id)}>
          <MapPin size={20} />
          <span className="place-info">
            <strong>{point.name}</strong>
            <Periods resident={point.residents[0]} />
          </span>
        </button>
      ))}
    </>
  );
};

interface IPeriodsProps {
  readonly resident: IResident;
}

const Periods: React.FC<IPeriodsProps> = ({resident}) => {
  const {person, periods} = resident;

  if (!person.residences?.length) return <small>По месту рождения</small>;
  return <small>{periods.map(periodLabel).join(', ')}</small>;
};
