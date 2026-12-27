import React, {lazy, Suspense, useState, useEffect} from 'react';
import {MapPin, TreeDeciduous} from 'lucide-react';
import {fullName, type IPerson, type IDetail} from '../../utils/tree';
import {lifeDates} from '../../utils/date';
import {get} from '../../api/load';
import type {ILibrary} from '../../utils/library';
import {Row} from '../Row/Row';
import {Finder} from '../Finder/Finder';
import {Relationship} from './Relationship';
import {ShareCard} from './ShareCard';
import {Portrait} from '../Portrait/Portrait';
import {Album} from '../Album/Album';
import {Documents, DocumentViewer} from '../Documents/Documents';
import {AwardBadges, AwardList} from '../Awards/Awards';
import {Lightbox} from '../Lightbox/Lightbox';
import './Card.scss';

interface ICardProps {
  readonly p: IPerson;
  readonly archive: ILibrary;
  readonly me?: IPerson;
  readonly showMap?: () => void; // *Показывает города человека на карте.*
  readonly identify: (id?: string) => void; // *Выбирает человека для расчёта родства или сбрасывает выбор.*
  readonly choose: (id: string) => void; // *Показывает дерево выбранного человека.*
  readonly follow: (person: IPerson) => void; // *Открывает карточку родственника без смены корня дерева.*
}

export const Card: React.FC<ICardProps> = ({p, archive, choose, follow, me, identify, showMap}) => {
  const [findingMe, setFindingMe] = useState<boolean>(false);
  const [index, select] = useState<number>(0);
  const [expanded, expand] = useState<boolean>(false);
  const [documentIndex, setDocumentIndex] = useState<number | null>(null);
  const [extra, setExtra] = useState<IDetail>();
  const [error, fail] = useState<string>('');
  const [tab, view] = useState<string>('Родные');
  const detail = {...archive.profile(p.id), ...extra};
  const documents = detail.documents ?? [];
  const compact = tab === 'Фото' || tab === 'Документы';
  const awards = detail.awards ?? [];
  const dates = lifeDates(p);

  const _enlarge = (i: number): void => {
    select(i);
    expand(true);
  };

  useEffect(() => {
    if (!p.detail) return;
    const controller = new AbortController();
    get<IDetail>(p.detail, controller.signal)
      .then(setExtra)
      .catch(e => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [p.detail]);

  const _identify = (id?: string): void => {
    identify(id);
    setFindingMe(false);
  };

  if (findingMe) {
    return (
      <>
        <Finder archive={archive} title="Кто вы в дереве?" choose={_identify} />
        <div className="identity-actions">
          <button onClick={() => setFindingMe(false)}>Назад</button>
          {me && <button onClick={() => _identify()}>Сбросить выбор</button>}
        </div>
      </>
    );
  }

  const tabs = ['Родные'];
  if (detail.story) tabs.push('История');
  if (detail.photos.length) tabs.push('Фото');
  if (documents.length) tabs.push('Документы');
  if (awards.length) tabs.push('Награды');
  const groups: [string, IPerson[]][] = [
    ['Родители', detail.parents],
    ['Братья и сёстры', detail.siblings],
    [spouseHeading(detail.partners), detail.partners],
    ['Дети', detail.children],
  ];

  return (
    <>
      <div className={compact ? 'profile compact-profile' : 'profile'}>
        <Portrait person={p} />
        <h2 id="modal-title">{fullName(p)}</h2>
        {!compact && p.maidenName && <p>Девичья фамилия — {p.maidenName}</p>}
        {dates && <p className="profile-dates">{dates}</p>}
        {!compact && p.birthPlace && archive.places?.[p.birthPlace] && <p>Место рождения — {archive.places[p.birthPlace].name}</p>}
        {!compact && showMap && (
          <button className="profile-map" onClick={showMap}><MapPin size={16} />Показать на карте</button>
        )}
        {awards.length > 0 && <AwardBadges awards={awards} />}
      </div>
      <div className="profile-actions">
        <button className="primary" onClick={() => choose(p.id)}><TreeDeciduous size={19} />Показать дерево</button>
        <ShareCard p={p} />
      </div>
      {!compact && (
        <Relationship key={me?.id} p={p} me={me} archive={archive} markSelf={() => _identify(p.id)} findSelf={() => setFindingMe(true)} />
      )}
      {error && (
        <p role="alert" className="not-found">{error}</p>
      )}
      {p.detail && !extra && !error && (
        <p className="not-found" role="status">Загружаем данные карточки…</p>
      )}
      {tabs.length > 1 && (
        <div className="tabs" role="group" aria-label="Разделы карточки">
          {tabs.map(name => (
            <button key={name} aria-label={name} onClick={() => view(name)} aria-pressed={tab === name}>
              {name}
              {name === 'Фото' && <small>{detail.photos.length}</small>}
              {name === 'Документы' && <small>{documents.length}</small>}
              {name === 'Награды' && <small>{awards.length}</small>}
            </button>
          ))}
        </div>
      )}
      {tab === 'Родные' && (
        <>
          {groups.map(
            ([name, members]) =>
              members.length > 0 && (
                <section key={name}>
                  <h3>{name}</h3>
                  {members.map(m => (
                    <Row key={m.id} p={m} onClick={() => follow(m)} />
                  ))}
                </section>
              ),
          )}
          {!groups.some(([, members]) => members.length) && <p className="not-found">Родственники пока не указаны.</p>}
        </>
      )}
      {tab === 'История' && (
        <Suspense fallback={<p role="status">Загружаем историю…</p>}>
          <Story profile={detail} enlarge={_enlarge} openDocument={setDocumentIndex} />
        </Suspense>
      )}
      {tab === 'Фото' && <Album profile={detail} index={index} select={select} enlarge={_enlarge} />}
      {tab === 'Документы' && <Documents pages={documents} />}
      {tab === 'Награды' && <AwardList awards={awards} />}
      {expanded && <Lightbox profile={detail} index={index} select={select} close={() => expand(false)} />}
      {documentIndex !== null && <DocumentViewer pages={documents} initialIndex={documentIndex} close={() => setDocumentIndex(null)} />}
    </>
  );
};

function spouseHeading(spouses: IPerson[]): string {
  if (spouses.length !== 1) return 'Супруги';
  if (spouses[0].gender === 'male') return 'Муж';
  if (spouses[0].gender === 'female') return 'Жена';
  return 'Пара';
}

const Story = lazy(() => import('../Story/Story'));
